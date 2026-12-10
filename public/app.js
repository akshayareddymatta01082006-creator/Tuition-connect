(() => {
  const TOKEN_KEY = 'tc_auth_token';

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    activeTab: '',
    myTuitions: [],
    requests: [],
    notifications: [],
    unreadCount: 0,
    tutorSearch: {
      searchBy: 'location',
      locations: '',
      subject: '',
      minSalary: '',
      showAll: false
    },
    availableTuitions: [],
    adminOverview: null
  };

  const POPULAR_LOCATIONS = ['Madhapur', 'Kukatpally', 'Gachibowli', 'Kondapur', 'Miyapur', 'Jubilee Hills'];
  const POPULAR_SUBJECTS = ['Mathematics', 'Physics', 'Science', 'English', 'Chemistry', 'Biology'];
  const POPULAR_PAYMENTS = [3000, 4000, 5000, 6000, 8000];

  function isAdminRoute() {
    return window.location.pathname.replace(/\/+$/, '') === '/admin' || window.location.hash === '#/admin';
  }

  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(num) {
    const n = Number(num || 0);
    return '₹' + n.toLocaleString('en-IN');
  }

  function formatTime(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString();
    } catch (_) {
      return iso;
    }
  }

  function toast(msg, type = 'info') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast ' + (type === 'success' ? 'success' : type === 'error' ? 'error' : '');
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  function passwordFieldHtml(name, placeholder, value = '', minlength = 4) {
    return `
      <div class="password-wrap">
        <input name="${esc(name)}" type="password" required minlength="${minlength}" placeholder="${esc(placeholder)}" value="${esc(value)}" />
        <button type="button" class="password-toggle" aria-label="Show password">Show</button>
      </div>
    `;
  }

  function bindPasswordToggles(container) {
    if (!container) return;
    container.querySelectorAll('.password-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        if (!input) return;
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.textContent = showing ? 'Show' : 'Hide';
        btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      });
    });
  }

  async function api(path, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (state.token) {
      headers['Authorization'] = 'Bearer ' + state.token;
    }
    const res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch (_) {
      data = { error: text || 'Invalid server response' };
    }
    if (!res.ok) {
      const err = new Error(data.error || ('Request failed (' + res.status + ')'));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function setAuth(token, user) {
    state.token = token || '';
    state.user = user || null;
    if (state.token) {
      localStorage.setItem(TOKEN_KEY, state.token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      state.notifications = [];
      state.unreadCount = 0;
    }
    if (user) {
      if (user.role === 'USER') state.activeTab = 'tuitions';
      else if (user.role === 'TUTOR') {
        state.activeTab = 'search';
        if (!state.tutorSearch.locations && Array.isArray(user.travelLocations)) {
          state.tutorSearch.locations = user.travelLocations.join(', ');
        }
      } else if (user.role === 'ADMIN') state.activeTab = 'tuitions';
    }
  }

  // Modal helpers
  function openModal(title, htmlContent) {
    document.getElementById('modalTitle').textContent = title;
    const body = document.getElementById('modalBody');
    body.innerHTML = htmlContent;
    bindPasswordToggles(body);
    document.getElementById('modalBackdrop').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalBody').innerHTML = '';
  }

  function defaultTabForRole(role) {
    if (role === 'TUTOR') return 'search';
    return 'tuitions';
  }

  function navigateTab(tabName, pushHistory = true) {
    state.activeTab = tabName;
    if (pushHistory && window.history && window.history.pushState) {
      const base = isAdminRoute() ? '/admin' : '/';
      window.history.pushState({ tab: tabName }, '', base + '#tab=' + encodeURIComponent(tabName));
    }
    render();
  }

  function renderSubpageNav(container, currentLabel, homeLabel, homeTab) {
    const nav = document.createElement('div');
    nav.className = 'subpage-nav';
    nav.innerHTML = `
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm back-home-btn">&larr; Back to ${esc(homeLabel)}</button>
        <div class="breadcrumb">
          <span>${esc(homeLabel)}</span>
          <span>/</span>
          <strong>${esc(currentLabel)}</strong>
        </div>
      </div>
      <button type="button" class="btn btn-danger-outline btn-sm exit-portal-btn">Logout</button>
    `;
    nav.querySelector('.back-home-btn').addEventListener('click', () => navigateTab(homeTab));
    nav.querySelector('.exit-portal-btn').addEventListener('click', performLogout);
    container.prepend(nav);
  }

  async function performLogout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (_) {}
    setAuth('', null);
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, '', isAdminRoute() ? '/admin' : '/');
    }
    render();
    toast('Logged out');
  }

  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  document.getElementById('modalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modalBackdrop') closeModal();
  });
  document.getElementById('brandHome').addEventListener('click', () => {
    if (isAdminRoute() && (!state.user || state.user.role !== 'ADMIN')) {
      window.location.href = '/';
      return;
    }
    if (state.user) {
      navigateTab(defaultTabForRole(state.user.role));
      return;
    }
    render();
  });

  window.addEventListener('popstate', (e) => {
    if (!state.user) {
      render();
      return;
    }
    if (e.state && e.state.tab) {
      state.activeTab = e.state.tab;
    } else {
      const m = window.location.hash.match(/^#tab=([^&]+)/);
      state.activeTab = m ? decodeURIComponent(m[1]) : defaultTabForRole(state.user.role);
    }
    render();
  });

  // --- Auth & Forgot Password OTP Modals ---
  function showLoginModal(defaultRoleLabel = '', defaultIdentifier = '', defaultPassword = '') {
    openModal(
      defaultRoleLabel ? `Sign In — ${defaultRoleLabel}` : 'Sign In to Tuition Connect',
      `
        <form id="loginForm">
          <div class="form-group">
            <label>Mobile Number or Email</label>
            <input name="identifier" id="loginIdentifierInput" required placeholder="e.g. 9876543210 or email" value="${esc(defaultIdentifier)}" />
          </div>
          <div class="form-group">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <label>Password</label>
              <button type="button" class="link-btn" id="forgotPasswordBtn">Forgot Password?</button>
            </div>
            ${passwordFieldHtml('password', 'Enter password', defaultPassword, 1)}
          </div>
          <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:16px;">
            <button type="button" class="btn btn-outline" id="cancelLoginBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">Sign In</button>
          </div>
          <div class="modal-switch-row">
            <span>New to Tuition Connect?</span>
            <button type="button" class="link-btn" id="switchToRegUser">Register as Parent</button>
            <span>&bull;</span>
            <button type="button" class="link-btn" id="switchToRegTutor">Register as Tutor</button>
          </div>
        </form>
      `
    );
    document.getElementById('cancelLoginBtn').addEventListener('click', closeModal);
    document.getElementById('switchToRegUser').addEventListener('click', () => showRegisterModal('USER'));
    document.getElementById('switchToRegTutor').addEventListener('click', () => showRegisterModal('TUTOR'));
    document.getElementById('forgotPasswordBtn').addEventListener('click', () => {
      const currentId = document.getElementById('loginIdentifierInput').value.trim();
      showForgotPasswordModal(currentId, defaultRoleLabel);
    });
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const data = await api('/api/auth/login', {
          method: 'POST',
          body: { identifier: fd.get('identifier'), password: fd.get('password') }
        });
        setAuth(data.token, data.user);
        closeModal();
        toast('Welcome back, ' + data.user.name + '!', 'success');
        await loadPortalData();
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function showForgotPasswordModal(prefillIdentifier = '', roleLabel = '') {
    let challengeId = '';
    let resetToken = '';
    let lastIdentifier = prefillIdentifier;

    function renderStep1() {
      openModal('Forgot Password — OTP Verification', `
        <p class="hint" style="margin-top:0;">Enter your registered mobile number or email address. We will send a 6-digit OTP to verify your account.</p>
        <form id="forgotStep1Form">
          <div class="form-group">
            <label>Registered Mobile Number or Email *</label>
            <input name="identifier" required placeholder="e.g. 9876543210 or priya.sharma@example.com" value="${esc(lastIdentifier)}" />
          </div>
          <div style="display:flex; gap:10px; justify-content:space-between; margin-top:16px;">
            <button type="button" class="btn btn-outline" id="backToLoginBtn">Back to Sign In</button>
            <button type="submit" class="btn btn-primary">Send 6-Digit OTP</button>
          </div>
        </form>
      `);
      document.getElementById('backToLoginBtn').addEventListener('click', () => showLoginModal(roleLabel, lastIdentifier));
      document.getElementById('forgotStep1Form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        lastIdentifier = String(fd.get('identifier') || '').trim();
        try {
          const res = await api('/api/auth/forgot-password', {
            method: 'POST',
            body: { identifier: lastIdentifier }
          });
          challengeId = res.challengeId;
          toast(res.message, 'success');
          renderStep2(res);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    function renderStep2(otpRes) {
      openModal('Enter 6-Digit OTP', `
        <div class="otp-banner">
          <div><strong>${esc(otpRes.message)}</strong></div>
          <div style="margin-top:6px;">
            Your 6-digit verification OTP: <span class="otp-code-pill">${esc(otpRes.otp)}</span>
          </div>
          <div class="hint" style="margin-top:4px; color:#1e40af;">Valid for ${esc(otpRes.expiresInMinutes || 10)} minutes.</div>
        </div>
        <form id="forgotStep2Form">
          <div class="form-group">
            <label>Enter 6-Digit OTP *</label>
            <input name="otp" required maxlength="6" inputmode="numeric" pattern="[0-9]{6}" placeholder="Enter 6-digit code" style="letter-spacing:3px; font-weight:700; font-size:16px;" />
          </div>
          <div style="display:flex; gap:10px; justify-content:space-between; flex-wrap:wrap; margin-top:16px;">
            <button type="button" class="btn btn-outline" id="resendOtpBtn">Resend OTP</button>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-outline" id="changeTargetBtn">Change Email/Phone</button>
              <button type="submit" class="btn btn-primary">Verify OTP</button>
            </div>
          </div>
        </form>
      `);
      document.getElementById('changeTargetBtn').addEventListener('click', renderStep1);
      document.getElementById('resendOtpBtn').addEventListener('click', async () => {
        try {
          const res = await api('/api/auth/forgot-password', {
            method: 'POST',
            body: { identifier: lastIdentifier }
          });
          challengeId = res.challengeId;
          toast('New 6-digit OTP sent!', 'success');
          renderStep2(res);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
      document.getElementById('forgotStep2Form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api('/api/auth/verify-otp', {
            method: 'POST',
            body: { challengeId, otp: fd.get('otp') }
          });
          resetToken = res.resetToken;
          toast('OTP verified! Please set your new password.', 'success');
          renderStep3();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    function renderStep3() {
      openModal('Reset Password', `
        <div class="banner banner-success" style="margin-bottom:14px; padding:10px 14px;">
          <span style="font-size:13px;"><strong>OTP Verified!</strong> Enter and confirm your new password below.</span>
        </div>
        <form id="forgotStep3Form">
          <div class="form-group">
            <label>New Password *</label>
            ${passwordFieldHtml('newPassword', 'Min 4 characters', '', 4)}
          </div>
          <div class="form-group">
            <label>Confirm New Password *</label>
            ${passwordFieldHtml('confirmPassword', 'Re-enter new password', '', 4)}
          </div>
          <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:16px;">
            <button type="button" class="btn btn-outline" id="cancelResetBtn">Cancel</button>
            <button type="submit" class="btn btn-success">Reset Password</button>
          </div>
        </form>
      `);
      document.getElementById('cancelResetBtn').addEventListener('click', closeModal);
      document.getElementById('forgotStep3Form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const newPassword = String(fd.get('newPassword') || '');
        const confirmPassword = String(fd.get('confirmPassword') || '');
        if (newPassword !== confirmPassword) {
          toast('New password and confirm password do not match', 'error');
          return;
        }
        try {
          const res = await api('/api/auth/reset-password', {
            method: 'POST',
            body: { challengeId, resetToken, newPassword, confirmPassword }
          });
          toast(res.message, 'success');
          showLoginModal(roleLabel, res.identifier || lastIdentifier);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    renderStep1();
  }

  function showRegisterModal(role = 'USER') {
    const isTutor = role === 'TUTOR';
    openModal(
      isTutor ? 'Tutor Registration' : 'Parent / Student Registration',
      `
        <form id="registerForm">
          <input type="hidden" name="role" value="${esc(role)}" />
          <div class="form-grid">
            <div class="form-group">
              <label>Full Name *</label>
              <input name="name" required placeholder="${isTutor ? 'e.g. Karthik Rao' : 'e.g. Meena Kulkarni'}" />
            </div>
            <div class="form-group">
              <label>Mobile Number *</label>
              <input name="phone" required placeholder="10-digit mobile" />
              <span class="hint">${isTutor ? 'Shared with parent after request acceptance' : 'Kept private until you accept a tutor'}</span>
            </div>
            <div class="form-group">
              <label>Email</label>
              <input name="email" type="email" placeholder="optional@example.com" />
            </div>
            <div class="form-group">
              <label>Password *</label>
              ${passwordFieldHtml('password', 'Min 4 characters', '', 4)}
            </div>
            <div class="form-group">
              <label>Your Area / Location *</label>
              <input name="location" required placeholder="e.g. Madhapur" />
            </div>
            <div class="form-group">
              <label>City *</label>
              <input name="city" required value="Hyderabad" />
            </div>
            ${isTutor ? `
              <div class="form-group">
                <label>Qualifications</label>
                <input name="qualifications" placeholder="e.g. B.Tech, M.Sc Maths" />
              </div>
              <div class="form-group">
                <label>Experience (Years)</label>
                <input name="experienceYears" type="number" min="0" value="2" />
              </div>
              <div class="form-group full">
                <label>Subjects You Teach (comma separated)</label>
                <input name="subjects" placeholder="e.g. Mathematics, Physics, Science" />
              </div>
              <div class="form-group full">
                <label>Locations You Can Travel To (comma separated) *</label>
                <input name="travelLocations" required placeholder="e.g. Madhapur, Kondapur, Hitech City" />
              </div>
              <div class="form-group full">
                <label>Short Bio</label>
                <textarea name="bio" rows="2" placeholder="Teaching style, classes handled..."></textarea>
              </div>
            ` : `
              <div class="form-group full">
                <label>Full Address (Private)</label>
                <input name="address" placeholder="House/Flat No, Street, Landmark (unlocked only for accepted tutor)" />
              </div>
            `}
          </div>
          <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:14px;">
            <button type="button" class="btn btn-outline" id="cancelRegBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isTutor ? 'Create Tutor Account' : 'Create Parent Account'}</button>
          </div>
          <div class="modal-switch-row">
            <span>Already have an account?</span>
            <button type="button" class="link-btn" id="switchToLoginBtn">Sign In</button>
          </div>
        </form>
      `
    );
    document.getElementById('cancelRegBtn').addEventListener('click', closeModal);
    document.getElementById('switchToLoginBtn').addEventListener('click', () => showLoginModal(isTutor ? 'Tutor' : 'Parent / Student'));
    document.getElementById('registerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        role: fd.get('role'),
        name: fd.get('name'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        password: fd.get('password'),
        location: fd.get('location'),
        city: fd.get('city')
      };
      if (isTutor) {
        payload.qualifications = fd.get('qualifications');
        payload.experienceYears = Number(fd.get('experienceYears') || 0);
        payload.subjects = fd.get('subjects');
        payload.travelLocations = fd.get('travelLocations');
        payload.bio = fd.get('bio');
      } else {
        payload.address = fd.get('address');
      }
      try {
        const data = await api('/api/auth/register', { method: 'POST', body: payload });
        setAuth(data.token, data.user);
        closeModal();
        toast('Account created! Welcome, ' + data.user.name, 'success');
        await loadPortalData();
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  function showSendRequestModal(tuition) {
    openModal('Send Tuition Request', `
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; margin-bottom:14px;">
        <strong>${esc(tuition.studentClass)}</strong> — ${esc((tuition.subjects || []).join(', '))}<br/>
        <span class="hint">Location: ${esc(tuition.location)}, ${esc(tuition.city)} • Offered Monthly Salary: ${formatINR(tuition.monthlySalary)}/mo</span>
      </div>
      <form id="sendReqForm">
        <div class="form-group">
          <label>Message to Parent / Student</label>
          <textarea name="message" rows="3" required>Hello ${esc(tuition.parentName)}, I am interested in teaching ${esc((tuition.subjects || []).join(', '))} in ${esc(tuition.location)}. I can travel to this area comfortably.</textarea>
          <span class="hint">Parent's mobile number will be unblocked for you as soon as they accept this request.</span>
        </div>
        <div style="display:flex; gap:10px; justify-content:flex-end;">
          <button type="button" class="btn btn-outline" id="cancelReqBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">Send Request</button>
        </div>
      </form>
    `);
    document.getElementById('cancelReqBtn').addEventListener('click', closeModal);
    document.getElementById('sendReqForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/requests', {
          method: 'POST',
          body: { tuitionId: tuition.id, message: fd.get('message') }
        });
        closeModal();
        toast('Request sent! Parent has been notified.', 'success');
        await loadTutorData();
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- Data Loaders ---
  async function loadNotifications() {
    if (!state.user) return;
    const notifRes = await api('/api/notifications');
    state.notifications = notifRes.notifications || [];
    state.unreadCount = Number(notifRes.unreadCount || 0);
  }

  async function loadPortalData() {
    if (!state.user) return;
    if (state.user.role === 'USER') {
      const [tuiRes, reqRes] = await Promise.all([
        api('/api/tuitions?mine=true'),
        api('/api/requests'),
        loadNotifications()
      ]);
      state.myTuitions = tuiRes.tuitions || [];
      state.requests = reqRes.requests || [];
    } else if (state.user.role === 'TUTOR') {
      await loadTutorData();
    } else if (state.user.role === 'ADMIN') {
      const [ov] = await Promise.all([
        api('/api/admin/overview'),
        loadNotifications()
      ]);
      state.adminOverview = ov;
    }
  }

  async function loadTutorData() {
    const params = new URLSearchParams();
    if (!state.tutorSearch.showAll) {
      if (state.tutorSearch.searchBy === 'location' && state.tutorSearch.locations.trim()) {
        params.set('locations', state.tutorSearch.locations.trim());
      } else if (state.tutorSearch.searchBy === 'subject' && state.tutorSearch.subject.trim()) {
        params.set('subject', state.tutorSearch.subject.trim());
      } else if (state.tutorSearch.searchBy === 'payment' && String(state.tutorSearch.minSalary).trim()) {
        params.set('minSalary', String(state.tutorSearch.minSalary).trim());
      }
    }
    const [tuiRes, reqRes] = await Promise.all([
      api('/api/tuitions?' + params.toString()),
      api('/api/requests'),
      loadNotifications()
    ]);
    state.availableTuitions = tuiRes.tuitions || [];
    state.requests = reqRes.requests || [];
  }

  async function quickDemoLogin(identifier, password) {
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { identifier, password }
      });
      setAuth(data.token, data.user);
      toast('Signed in as ' + data.user.name + ' (' + data.user.role + ')', 'success');
      await loadPortalData();
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // --- Shared Notifications Tab ---
  function renderNotificationsTab(container) {
    container.innerHTML = `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0;">Notifications</h3>
            <span class="hint">${state.unreadCount} unread notification(s)</span>
          </div>
          ${state.unreadCount > 0 ? `<button class="btn btn-outline btn-sm" id="markAllReadBtn">Mark All Read</button>` : ''}
        </div>
        <div class="stack">
          ${state.notifications.length === 0 ? `
            <p class="hint" style="margin:0;">No notifications yet.</p>
          ` : state.notifications.map((n) => `
            <div class="notif-item ${n.read ? '' : 'unread'}">
              <div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <strong>${esc(n.title)}</strong>
                  ${n.read ? '<span class="badge badge-slate">Read</span>' : '<span class="badge badge-blue">New</span>'}
                </div>
                <div style="font-size:13.5px; margin-top:4px;">${esc(n.message)}</div>
                <div class="hint" style="margin-top:4px;">${esc(formatTime(n.createdAt))}</div>
              </div>
              ${!n.read ? `<button class="btn btn-outline btn-sm mark-read-btn" data-id="${esc(n.id)}">Mark Read</button>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const allBtn = document.getElementById('markAllReadBtn');
    if (allBtn) {
      allBtn.addEventListener('click', async () => {
        try {
          await api('/api/notifications/read-all', { method: 'POST' });
          await loadNotifications();
          render();
          toast('All notifications marked as read', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    container.querySelectorAll('.mark-read-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('/api/notifications/' + btn.dataset.id + '/read', { method: 'POST' });
          await loadNotifications();
          render();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  // --- Render Topbar ---
  function renderTopbar() {
    const el = document.getElementById('topbarActions');
    if (!state.user) {
      if (isAdminRoute()) {
        el.innerHTML = `<a class="btn btn-outline btn-sm" href="/">Public Home</a>`;
        return;
      }
      el.innerHTML = `
        <button class="btn btn-outline btn-sm" id="navLoginBtn">Sign In</button>
        <button class="btn btn-primary btn-sm" id="navRegUserBtn">Parent Registration</button>
        <button class="btn btn-success btn-sm" id="navRegTutorBtn">Tutor Registration</button>
      `;
      document.getElementById('navLoginBtn').addEventListener('click', () => showLoginModal());
      document.getElementById('navRegUserBtn').addEventListener('click', () => showRegisterModal('USER'));
      document.getElementById('navRegTutorBtn').addEventListener('click', () => showRegisterModal('TUTOR'));
      return;
    }

    const roleMap = {
      USER: { label: 'Parent / Student Portal', cls: 'badge-blue' },
      TUTOR: { label: 'Tutor Portal', cls: 'badge-green' },
      ADMIN: { label: 'Admin Portal', cls: 'badge-purple' }
    };
    const roleInfo = roleMap[state.user.role] || { label: state.user.role, cls: 'badge-slate' };

    const homeTab = defaultTabForRole(state.user.role);
    const isHomeTab = state.activeTab === homeTab;

    el.innerHTML = `
      <span class="badge ${roleInfo.cls}">${esc(roleInfo.label)}</span>
      ${!isHomeTab ? `<button class="btn btn-outline btn-sm" id="topHomeBtn">&larr; Dashboard</button>` : ''}
      <button class="btn btn-outline btn-sm notif-bell-btn" id="topNotifBtn">
        Notifications ${state.unreadCount > 0 ? `<span class="notif-count">${state.unreadCount}</span>` : ''}
      </button>
      ${state.user.role !== 'ADMIN' ? `<button class="btn btn-outline btn-sm" id="topProfileBtn">Profile</button>` : `<a class="btn btn-outline btn-sm" href="/">Public Site</a>`}
      <span style="font-size:13.5px; font-weight:600;">${esc(state.user.name)} <span class="hint">(${esc(state.user.location || '')})</span></span>
      <button class="btn btn-outline btn-sm" id="logoutBtn">Logout</button>
    `;

    const homeBtn = document.getElementById('topHomeBtn');
    if (homeBtn) homeBtn.addEventListener('click', () => navigateTab(homeTab));
    const profBtn = document.getElementById('topProfileBtn');
    if (profBtn) profBtn.addEventListener('click', () => navigateTab('profile'));
    document.getElementById('topNotifBtn').addEventListener('click', () => navigateTab('notifications'));
    document.getElementById('logoutBtn').addEventListener('click', performLogout);
  }

  // --- Private Admin Login View (/admin only) ---
  function renderPrivateAdminLogin() {
    const root = document.getElementById('appRoot');
    root.innerHTML = `
      <div class="card" style="max-width:460px; margin:36px auto;">
        <div style="display:flex; align-items:center; gap:12px; margin-bottom:14px;">
          <div class="portal-icon admin">A</div>
          <div>
            <h2 style="margin:0; font-size:20px;">Admin Portal Access</h2>
            <div class="hint">Restricted to Tuition Connect Administrator</div>
          </div>
        </div>
        ${state.user && state.user.role !== 'ADMIN' ? `
          <div class="banner banner-warning" style="margin-bottom:14px; padding:10px 14px;">
            <span style="font-size:13px;">Signed in as <strong>${esc(state.user.name)}</strong> (${esc(state.user.role)}). Please sign in with your administrator account.</span>
          </div>
        ` : ''}
        <form id="privateAdminLoginForm">
          <div class="form-group">
            <label>Admin Mobile Number or Email</label>
            <input name="identifier" id="adminIdentifierInput" required placeholder="Enter admin mobile or email" />
          </div>
          <div class="form-group">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <label>Password</label>
              <button type="button" class="link-btn" id="adminForgotBtn">Forgot Password?</button>
            </div>
            ${passwordFieldHtml('password', 'Enter admin password', '', 1)}
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%; background:#7c3aed;">Sign In to Admin Portal</button>
          <div style="margin-top:12px; text-align:center;">
            <a class="btn btn-outline btn-sm" href="/" style="width:100%;">&larr; Back to Tuition Connect Home</a>
          </div>
        </form>
      </div>
    `;
    bindPasswordToggles(root);
    document.getElementById('adminForgotBtn').addEventListener('click', () => {
      const idVal = document.getElementById('adminIdentifierInput').value.trim();
      showForgotPasswordModal(idVal, 'Admin');
    });
    document.getElementById('privateAdminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const data = await api('/api/auth/login', {
          method: 'POST',
          body: { identifier: fd.get('identifier'), password: fd.get('password') }
        });
        if (data.user.role !== 'ADMIN') {
          toast('This login is not an administrator account.', 'error');
          return;
        }
        setAuth(data.token, data.user);
        toast('Welcome, ' + data.user.name + '!', 'success');
        await loadPortalData();
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- Landing View (Public: Parent & Tutor Portals Only) ---
  function renderLanding() {
    const root = document.getElementById('appRoot');
    root.innerHTML = `
      <section class="hero">
        <h1>Tuition Connect — Home Tuition Discovery &amp; Direct Connect</h1>
        <p>
          Connect parents and students directly with local tutors in your neighborhood.
          Parents post class, subjects, monthly salary &amp; location. Tutors search the areas they can travel to and send requests.
          Mobile numbers stay private until the parent accepts a request.
        </p>
        <div class="hero-pills">
          <span class="hero-pill">1. Parent Posts Tuition Requirements</span>
          <span class="hero-pill">2. Tutor Searches Travelable Locations</span>
          <span class="hero-pill">3. Parent Accepts &rarr; Mobile Unblocked</span>
          <span class="hero-pill">4. Direct Parent &amp; Tutor Communication</span>
        </div>
      </section>

      <section class="grid-2">
        <div class="card portal-card">
          <div>
            <div class="portal-icon user">U</div>
            <h3>Parent / Student Portal</h3>
            <p>Post tuition requirements (subjects, class, monthly salary, location). Review tutor requests, receive notifications, and accept a tutor to unblock phone numbers.</p>
          </div>
          <div class="portal-actions">
            <button class="btn btn-primary" id="cardRegUser">Register</button>
            <button class="btn btn-outline" id="cardLoginUser">Sign In</button>
            <button class="btn btn-outline btn-sm" id="demoUserBtn">Demo: Priya (Parent)</button>
          </div>
        </div>

        <div class="card portal-card">
          <div>
            <div class="portal-icon tutor">T</div>
            <h3>Tutor Portal</h3>
            <p>Register with your subjects and travel locations, browse nearby tuitions, send requests, and unblock parent mobile numbers when accepted.</p>
          </div>
          <div class="portal-actions">
            <button class="btn btn-success" id="cardRegTutor">Register</button>
            <button class="btn btn-outline" id="cardLoginTutor">Sign In</button>
            <button class="btn btn-outline btn-sm" id="demoTutorBtn">Demo: Anil (Tutor)</button>
            <button class="btn btn-outline btn-sm" id="demoTutor2Btn">Demo: Sneha (Tutor)</button>
          </div>
        </div>
      </section>

      <section class="card" style="margin-top:22px;">
        <h3 style="margin-top:0;">How Tuition Connect Works</h3>
        <div class="grid-3" style="margin-top:12px;">
          <div style="background:#f8fafc; padding:14px; border-radius:10px; border:1px solid #e2e8f0;">
            <strong>Location-Based Discovery</strong>
            <p class="hint" style="margin:6px 0 0;">Tutors enter the areas they can travel to and immediately see matching tuition requirements nearby.</p>
          </div>
          <div style="background:#f8fafc; padding:14px; border-radius:10px; border:1px solid #e2e8f0;">
            <strong>Privacy Until Accepted</strong>
            <p class="hint" style="margin:6px 0 0;">Mobile numbers and exact home addresses remain masked until the parent explicitly clicks <strong>Accept Request</strong>.</p>
          </div>
          <div style="background:#f8fafc; padding:14px; border-radius:10px; border:1px solid #e2e8f0;">
            <strong>Instant Notifications</strong>
            <p class="hint" style="margin:6px 0 0;">Parents are notified on every incoming request, and tutors are notified immediately when accepted or declined.</p>
          </div>
        </div>
      </section>
    `;

    document.getElementById('cardRegUser').addEventListener('click', () => showRegisterModal('USER'));
    document.getElementById('cardLoginUser').addEventListener('click', () => showLoginModal('Parent / Student'));
    document.getElementById('demoUserBtn').addEventListener('click', () => quickDemoLogin('9876543210', 'password123'));

    document.getElementById('cardRegTutor').addEventListener('click', () => showRegisterModal('TUTOR'));
    document.getElementById('cardLoginTutor').addEventListener('click', () => showLoginModal('Tutor'));
    document.getElementById('demoTutorBtn').addEventListener('click', () => quickDemoLogin('9123456780', 'password123'));
    document.getElementById('demoTutor2Btn').addEventListener('click', () => quickDemoLogin('9123456781', 'password123'));
  }

  // --- User (Parent / Student) Portal ---
  function renderUserPortal() {
    const root = document.getElementById('appRoot');
    const pendingCount = state.requests.filter((r) => r.status === 'PENDING').length;

    root.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${state.activeTab === 'tuitions' ? 'active' : ''}" data-tab="tuitions">
          Post &amp; My Tuitions (${state.myTuitions.length})
        </button>
        <button class="tab-btn ${state.activeTab === 'requests' ? 'active' : ''}" data-tab="requests">
          Tutor Requests ${pendingCount > 0 ? `<span class="badge badge-amber">${pendingCount} New</span>` : `(${state.requests.length})`}
        </button>
        <button class="tab-btn ${state.activeTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
          Notifications ${state.unreadCount > 0 ? `<span class="badge badge-red">${state.unreadCount}</span>` : `(${state.notifications.length})`}
        </button>
        <button class="tab-btn ${state.activeTab === 'profile' ? 'active' : ''}" data-tab="profile">
          My Profile
        </button>
      </div>
      <div id="userTabContent"></div>
    `;

    root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigateTab(btn.dataset.tab));
    });

    const content = document.getElementById('userTabContent');
    if (state.activeTab === 'requests') {
      renderUserRequestsTab(content);
      renderSubpageNav(content, 'Tutor Requests', 'My Tuitions', 'tuitions');
    } else if (state.activeTab === 'notifications') {
      renderNotificationsTab(content);
      renderSubpageNav(content, 'Notifications', 'My Tuitions', 'tuitions');
    } else if (state.activeTab === 'profile') {
      renderUserProfileTab(content);
      renderSubpageNav(content, 'My Profile', 'My Tuitions', 'tuitions');
    } else {
      renderUserTuitionsTab(content);
    }
  }

  function renderUserTuitionsTab(container) {
    container.innerHTML = `
      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <h3 style="margin-top:0;">Post a New Tuition Requirement</h3>
          <form id="postTuitionForm">
            <div class="form-grid">
              <div class="form-group">
                <label>Student Name</label>
                <input name="studentName" placeholder="e.g. Aarav" />
              </div>
              <div class="form-group">
                <label>Class / Grade *</label>
                <input name="studentClass" required placeholder="e.g. Class 10 (CBSE)" />
              </div>
              <div class="form-group full">
                <label>Subjects Needed (comma separated) *</label>
                <input name="subjects" required placeholder="e.g. Mathematics, Physics, English" />
              </div>
              <div class="form-group">
                <label>Monthly Salary (₹) *</label>
                <input name="monthlySalary" type="number" min="500" step="100" required placeholder="e.g. 5500" />
              </div>
              <div class="form-group">
                <label>Days Per Week</label>
                <input name="daysPerWeek" type="number" min="1" max="7" value="5" />
              </div>
              <div class="form-group">
                <label>Location / Area *</label>
                <input name="location" required value="${esc(state.user.location || '')}" placeholder="e.g. Madhapur" />
              </div>
              <div class="form-group">
                <label>City *</label>
                <input name="city" required value="${esc(state.user.city || 'Hyderabad')}" />
              </div>
              <div class="form-group">
                <label>Preferred Timing</label>
                <input name="preferredTime" placeholder="e.g. 5:30 PM - 7:00 PM" />
              </div>
              <div class="form-group">
                <label>Mode</label>
                <select name="mode">
                  <option value="Home Tuition">Home Tuition</option>
                  <option value="Online">Online</option>
                  <option value="Both">Home / Online</option>
                </select>
              </div>
              <div class="form-group full">
                <label>Exact Address / Landmark (Private)</label>
                <input name="address" value="${esc(state.user.address || '')}" placeholder="Unblocked only after you accept a tutor's request" />
              </div>
              <div class="form-group full">
                <label>Additional Notes</label>
                <textarea name="notes" rows="2" placeholder="Exam focus, tutor preference..."></textarea>
              </div>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Post Tuition Requirement</button>
          </form>
        </div>

        <div class="stack">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h3 style="margin:0;">My Posted Tuitions</h3>
            <span class="hint">Your mobile (${esc(state.user.phone)}) stays hidden until accepted</span>
          </div>
          ${state.myTuitions.length === 0 ? `
            <div class="card"><p class="hint" style="margin:0;">You haven't posted any tuition requirements yet. Fill out the form to get requests from nearby tutors.</p></div>
          ` : state.myTuitions.map((t) => {
            const statusBadge = t.status === 'OPEN'
              ? '<span class="badge badge-blue">OPEN</span>'
              : t.status === 'MATCHED'
                ? '<span class="badge badge-green">MATCHED</span>'
                : '<span class="badge badge-slate">CLOSED</span>';
            return `
              <div class="item-card">
                <div class="item-header">
                  <div>
                    <h4 class="item-title">${esc(t.studentName)} — ${esc(t.studentClass)}</h4>
                    <div class="item-sub">${esc(t.location)}, ${esc(t.city)} • ${esc(t.mode)} • ${esc(t.preferredTime)}</div>
                  </div>
                  ${statusBadge}
                </div>
                <div class="tags" style="margin-bottom:10px;">
                  ${(t.subjects || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
                </div>
                <div class="salary-box">
                  <div><strong>${formatINR(t.monthlySalary)}</strong> <span class="hint">/ month</span></div>
                  <div class="hint">${t.requestCount || 0} tutor request(s)</div>
                </div>
                ${t.notes ? `<p class="hint" style="margin:0 0 10px;">${esc(t.notes)}</p>` : ''}
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                  ${t.requestCount > 0 ? `<button class="btn btn-outline btn-sm view-req-btn">View Requests (${t.requestCount})</button>` : ''}
                  ${t.status === 'OPEN' ? `<button class="btn btn-danger-outline btn-sm toggle-status-btn" data-id="${esc(t.id)}" data-status="CLOSED">Close Requirement</button>` : ''}
                  ${t.status === 'CLOSED' ? `<button class="btn btn-outline btn-sm toggle-status-btn" data-id="${esc(t.id)}" data-status="OPEN">Reopen</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    document.getElementById('postTuitionForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/tuitions', {
          method: 'POST',
          body: {
            studentName: fd.get('studentName'),
            studentClass: fd.get('studentClass'),
            subjects: fd.get('subjects'),
            monthlySalary: Number(fd.get('monthlySalary')),
            daysPerWeek: Number(fd.get('daysPerWeek') || 5),
            location: fd.get('location'),
            city: fd.get('city'),
            preferredTime: fd.get('preferredTime'),
            mode: fd.get('mode'),
            address: fd.get('address'),
            notes: fd.get('notes')
          }
        });
        toast('Tuition requirement posted!', 'success');
        await loadPortalData();
        renderUserPortal();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    container.querySelectorAll('.view-req-btn').forEach((b) => {
      b.addEventListener('click', () => navigateTab('requests'));
    });

    container.querySelectorAll('.toggle-status-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/api/tuitions/' + b.dataset.id + '/status', {
            method: 'PATCH',
            body: { status: b.dataset.status }
          });
          toast('Tuition status updated', 'success');
          await loadPortalData();
          renderUserPortal();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function renderUserRequestsTab(container) {
    if (state.requests.length === 0) {
      container.innerHTML = `<div class="card"><p class="hint" style="margin:0 0 12px;">No tutor requests yet. Once tutors near your location apply, they will appear here for you to accept or reject.</p><button class="btn btn-primary btn-sm" id="emptyBackToTuitionsBtn">&larr; Go to Post &amp; My Tuitions</button></div>`;
      const backBtn = document.getElementById('emptyBackToTuitionsBtn');
      if (backBtn) backBtn.addEventListener('click', () => navigateTab('tuitions'));
      return;
    }
    container.innerHTML = `
      <div class="stack">
        ${state.requests.map((r) => {
          const badge = r.status === 'ACCEPTED'
            ? '<span class="badge badge-green">ACCEPTED — PHONE UNBLOCKED</span>'
            : r.status === 'REJECTED'
              ? '<span class="badge badge-red">REJECTED</span>'
              : '<span class="badge badge-amber">PENDING YOUR APPROVAL</span>';
          return `
            <div class="item-card">
              <div class="item-header">
                <div>
                  <h4 class="item-title">${esc(r.tutorName)}</h4>
                  <div class="item-sub">
                    For <strong>${esc(r.studentClass)}</strong> (${esc(r.tuitionLocation)}) • ${formatINR(r.monthlySalary)}/mo • ${esc(r.tutorExperienceYears || 0)} yrs exp
                  </div>
                </div>
                ${badge}
              </div>
              <div style="font-size:13.5px; margin-bottom:8px;">
                <strong>Qualifications:</strong> ${esc(r.tutorQualifications || 'Not specified')}<br/>
                <strong>Can Travel To:</strong> ${esc((r.tutorTravelLocations || []).join(', '))}
              </div>
              <div class="tags" style="margin-bottom:10px;">
                ${(r.tutorSubjects || []).map((s) => `<span class="tag">${esc(s)}</span>`).join('')}
              </div>
              <div style="background:#f8fafc; border-left:3px solid #2563eb; padding:9px 12px; border-radius:6px; font-size:13.5px;">
                "${esc(r.message)}"
              </div>

              ${r.status === 'PENDING' ? `
                <div style="display:flex; gap:10px; margin-top:14px; flex-wrap:wrap;">
                  <button class="btn btn-success accept-req-btn" data-id="${esc(r.id)}">Accept Request &amp; Unblock Mobile</button>
                  <button class="btn btn-danger-outline reject-req-btn" data-id="${esc(r.id)}">Reject</button>
                </div>
              ` : r.status === 'ACCEPTED' ? `
                <div class="contact-unlocked">
                  <div>
                    <strong style="color:#065f46;">Connected! Your mobile number (${esc(r.parentPhone)}) is now unblocked for ${esc(r.tutorName)}.</strong><br/>
                    <span style="font-size:13.5px;">Tutor Mobile: <strong>${esc(r.tutorPhone)}</strong></span>
                  </div>
                  <div style="display:flex; gap:8px;">
                    <a class="btn btn-success btn-sm" href="tel:${esc(r.tutorPhone)}">Call Tutor</a>
                    <button class="btn btn-outline btn-sm copy-phone-btn" data-phone="${esc(r.tutorPhone)}">Copy Number</button>
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('.accept-req-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/api/requests/' + b.dataset.id + '/respond', {
            method: 'POST',
            body: { action: 'ACCEPT' }
          });
          toast('Request accepted! Phone numbers are now unblocked.', 'success');
          await loadPortalData();
          renderUserPortal();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.reject-req-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('/api/requests/' + b.dataset.id + '/respond', {
            method: 'POST',
            body: { action: 'REJECT' }
          });
          toast('Request rejected');
          await loadPortalData();
          renderUserPortal();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.copy-phone-btn').forEach((b) => {
      b.addEventListener('click', () => {
        navigator.clipboard && navigator.clipboard.writeText(b.dataset.phone);
        toast('Copied ' + b.dataset.phone, 'success');
      });
    });
  }

  function renderUserProfileTab(container) {
    const u = state.user;
    container.innerHTML = `
      <div class="card" style="max-width:720px;">
        <h3 style="margin-top:0;">My Parent / Student Profile</h3>
        <form id="userProfileForm">
          <div class="form-grid">
            <div class="form-group">
              <label>Full Name *</label>
              <input name="name" value="${esc(u.name || '')}" required />
            </div>
            <div class="form-group">
              <label>Mobile Number *</label>
              <input name="phone" value="${esc(u.phone || '')}" required />
            </div>
            <div class="form-group">
              <label>Email</label>
              <input name="email" type="email" value="${esc(u.email || '')}" />
            </div>
            <div class="form-group">
              <label>Area / Location *</label>
              <input name="location" value="${esc(u.location || '')}" required />
            </div>
            <div class="form-group">
              <label>City *</label>
              <input name="city" value="${esc(u.city || 'Hyderabad')}" required />
            </div>
            <div class="form-group full">
              <label>Full Address (Private until request acceptance)</label>
              <input name="address" value="${esc(u.address || '')}" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </form>
      </div>
    `;
    document.getElementById('userProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api('/api/profile', {
          method: 'PUT',
          body: {
            name: fd.get('name'),
            phone: fd.get('phone'),
            email: fd.get('email'),
            location: fd.get('location'),
            city: fd.get('city'),
            address: fd.get('address')
          }
        });
        state.user = res.user;
        toast('Profile updated successfully!', 'success');
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- Tutor Portal ---
  function renderTutorPortal() {
    const root = document.getElementById('appRoot');
    const acceptedCount = state.requests.filter((r) => r.status === 'ACCEPTED').length;

    root.innerHTML = `
      <div class="banner banner-info">
        <div>
          <strong>Tuition Connect — Tutor Portal</strong><br/>
          <span style="font-size:13px;">Search locations you can travel to and connect directly with parents once your request is accepted.</span>
        </div>
        <span class="badge badge-green">Active Tutor</span>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.activeTab === 'search' ? 'active' : ''}" data-tab="search">
          Find Tuitions by Travel Location (${state.availableTuitions.length})
        </button>
        <button class="tab-btn ${state.activeTab === 'myrequests' ? 'active' : ''}" data-tab="myrequests">
          My Requests &amp; Unblocked Contacts ${acceptedCount > 0 ? `<span class="badge badge-green">${acceptedCount} Accepted</span>` : `(${state.requests.length})`}
        </button>
        <button class="tab-btn ${state.activeTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
          Notifications ${state.unreadCount > 0 ? `<span class="badge badge-red">${state.unreadCount}</span>` : `(${state.notifications.length})`}
        </button>
        <button class="tab-btn ${state.activeTab === 'profile' ? 'active' : ''}" data-tab="profile">
          My Travel Areas &amp; Profile
        </button>
      </div>
      <div id="tutorTabContent"></div>
    `;

    root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigateTab(btn.dataset.tab));
    });

    const content = document.getElementById('tutorTabContent');
    if (state.activeTab === 'myrequests') {
      renderTutorRequestsTab(content);
      renderSubpageNav(content, 'My Requests & Unblocked Contacts', 'Tuition Search', 'search');
    } else if (state.activeTab === 'notifications') {
      renderNotificationsTab(content);
      renderSubpageNav(content, 'Notifications', 'Tuition Search', 'search');
    } else if (state.activeTab === 'profile') {
      renderTutorProfileTab(content);
      renderSubpageNav(content, 'My Travel Areas & Profile', 'Tuition Search', 'search');
    } else {
      renderTutorSearchTab(content);
    }
  }

  function renderTutorSearchTab(container) {
    const savedTravel = (state.user.travelLocations || []).join(', ');
    const by = state.tutorSearch.searchBy || 'location';

    let inputHtml = '';
    let chipsHtml = '';
    if (by === 'subject') {
      inputHtml = `
        <div class="form-group" style="margin:0;">
          <label>Subject</label>
          <input id="attrSearchInput" placeholder="e.g. Mathematics, Physics, English" value="${esc(state.tutorSearch.subject)}" />
        </div>
      `;
      chipsHtml = `
        <span class="hint">Quick select subject:</span>
        ${POPULAR_SUBJECTS.map((sub) => `<button type="button" class="chip-btn quick-attr-chip" data-val="${esc(sub)}">${esc(sub)}</button>`).join('')}
      `;
    } else if (by === 'payment') {
      inputHtml = `
        <div class="form-group" style="margin:0;">
          <label>Minimum Monthly Payment (₹)</label>
          <input id="attrSearchInput" type="number" min="0" step="500" placeholder="e.g. 5000" value="${esc(state.tutorSearch.minSalary)}" />
        </div>
      `;
      chipsHtml = `
        <span class="hint">Quick select payment:</span>
        ${POPULAR_PAYMENTS.map((amt) => `<button type="button" class="chip-btn quick-attr-chip" data-val="${amt}">${formatINR(amt)}+</button>`).join('')}
      `;
    } else {
      inputHtml = `
        <div class="form-group" style="margin:0;">
          <label>Travelable Location(s)</label>
          <input id="attrSearchInput" placeholder="e.g. Madhapur, Kukatpally, Gachibowli" value="${esc(state.tutorSearch.locations)}" />
        </div>
      `;
      chipsHtml = `
        <span class="hint">Quick add area:</span>
        ${POPULAR_LOCATIONS.map((loc) => `<button type="button" class="chip-btn quick-attr-chip" data-val="${esc(loc)}">+ ${esc(loc)}</button>`).join('')}
      `;
    }

    container.innerHTML = `
      <div class="search-panel">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
          <div>
            <h3 style="margin:0;">Search Tuitions by Any One Attribute</h3>
            <span class="hint">Choose <strong>Location</strong>, <strong>Subject</strong>, or <strong>Payment</strong> — no need to fill all three.</span>
          </div>
          ${by === 'location' && savedTravel ? `<button class="btn btn-outline btn-sm" id="useMyAreasBtn">Use My Saved Areas (${esc(savedTravel)})</button>` : ''}
        </div>

        <div class="search-attr-pills" role="tablist" aria-label="Search attribute">
          <button type="button" class="attr-pill ${by === 'location' ? 'active' : ''}" data-attr="location">Location</button>
          <button type="button" class="attr-pill ${by === 'subject' ? 'active' : ''}" data-attr="subject">Subject</button>
          <button type="button" class="attr-pill ${by === 'payment' ? 'active' : ''}" data-attr="payment">Payment</button>
        </div>

        <form id="tutorSearchForm" class="search-row">
          ${inputHtml}
          <div style="display:flex; gap:8px;">
            <button type="submit" class="btn btn-primary">Search Tuitions</button>
            <button type="button" class="btn btn-outline" id="showAllAreasBtn">Show All</button>
          </div>
        </form>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:12px;">
          ${chipsHtml}
        </div>
      </div>

      <div class="stack">
        ${state.availableTuitions.length === 0 ? `
          <div class="card">
            <p style="margin:0;">No open tuitions matched that filter right now. Try another value or click <strong>Show All</strong>.</p>
          </div>
        ` : state.availableTuitions.map((t) => {
          const alreadySent = !!t.myRequestStatus;
          return `
            <div class="item-card">
              <div class="item-header">
                <div>
                  <h4 class="item-title">${esc(t.studentClass)} — ${esc((t.subjects || []).join(', '))}</h4>
                  <div class="item-sub">
                    <strong>Location:</strong> ${esc(t.location)}, ${esc(t.city)} • ${esc(t.mode)} • ${esc(t.daysPerWeek)} days/wk (${esc(t.preferredTime)})
                  </div>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  ${(t.matchedLocations || []).map((m) => `<span class="badge badge-green">Matches: ${esc(m)}</span>`).join('')}
                  <span class="badge badge-blue">OPEN</span>
                </div>
              </div>

              <div class="salary-box">
                <div>
                  <strong style="font-size:17px;">${formatINR(t.monthlySalary)}</strong> <span class="hint">/ month</span>
                </div>
                <div class="hint">
                  Direct parent connection upon acceptance
                </div>
              </div>

              ${t.notes ? `<p style="margin:6px 0 0; font-size:13.5px; color:#334155;">${esc(t.notes)}</p>` : ''}

              <div class="contact-locked">
                Parent: <strong>${esc(t.parentName)}</strong> • Mobile number &amp; exact address stay private until parent accepts your request.
              </div>

              <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <span class="hint">${t.requestCount || 0} tutor(s) have requested so far</span>
                ${alreadySent
                  ? `<span class="badge ${t.myRequestStatus === 'ACCEPTED' ? 'badge-green' : t.myRequestStatus === 'REJECTED' ? 'badge-red' : 'badge-amber'}">Request ${esc(t.myRequestStatus)}</span>`
                  : `<button class="btn btn-primary send-req-btn" data-id="${esc(t.id)}">Send Request to Parent</button>`
                }
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('.attr-pill').forEach((pill) => {
      pill.addEventListener('click', async () => {
        state.tutorSearch.searchBy = pill.dataset.attr;
        state.tutorSearch.showAll = false;
        await loadTutorData();
        renderTutorPortal();
      });
    });

    document.getElementById('tutorSearchForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = document.getElementById('attrSearchInput').value;
      if (by === 'subject') state.tutorSearch.subject = val;
      else if (by === 'payment') state.tutorSearch.minSalary = val;
      else state.tutorSearch.locations = val;
      state.tutorSearch.showAll = false;
      await loadTutorData();
      renderTutorPortal();
    });

    document.getElementById('showAllAreasBtn').addEventListener('click', async () => {
      state.tutorSearch.locations = '';
      state.tutorSearch.subject = '';
      state.tutorSearch.minSalary = '';
      state.tutorSearch.showAll = true;
      await loadTutorData();
      renderTutorPortal();
    });

    const useAreasBtn = document.getElementById('useMyAreasBtn');
    if (useAreasBtn) {
      useAreasBtn.addEventListener('click', async () => {
        state.tutorSearch.searchBy = 'location';
        state.tutorSearch.locations = savedTravel;
        state.tutorSearch.showAll = false;
        await loadTutorData();
        renderTutorPortal();
      });
    }

    container.querySelectorAll('.quick-attr-chip').forEach((chip) => {
      chip.addEventListener('click', async () => {
        const val = chip.dataset.val;
        if (by === 'subject') {
          state.tutorSearch.subject = val;
        } else if (by === 'payment') {
          state.tutorSearch.minSalary = val;
        } else {
          const input = document.getElementById('attrSearchInput');
          const current = input.value.split(',').map((s) => s.trim()).filter(Boolean);
          if (!current.some((c) => c.toLowerCase() === val.toLowerCase())) {
            current.push(val);
          }
          state.tutorSearch.locations = current.join(', ');
        }
        state.tutorSearch.showAll = false;
        await loadTutorData();
        renderTutorPortal();
      });
    });

    container.querySelectorAll('.send-req-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tuition = state.availableTuitions.find((x) => x.id === btn.dataset.id);
        if (tuition) showSendRequestModal(tuition);
      });
    });
  }

  function renderTutorRequestsTab(container) {
    if (state.requests.length === 0) {
      container.innerHTML = `<div class="card"><p class="hint" style="margin:0 0 12px;">You haven't sent any tuition requests yet. Search for tuitions in your travel locations to apply.</p><button class="btn btn-primary btn-sm" id="emptyBackToSearchBtn">&larr; Search Tuitions</button></div>`;
      const backBtn = document.getElementById('emptyBackToSearchBtn');
      if (backBtn) backBtn.addEventListener('click', () => navigateTab('search'));
      return;
    }
    container.innerHTML = `
      <div class="stack">
        ${state.requests.map((r) => {
          const badge = r.status === 'ACCEPTED'
            ? '<span class="badge badge-green">ACCEPTED — PHONE UNBLOCKED</span>'
            : r.status === 'REJECTED'
              ? '<span class="badge badge-red">REJECTED</span>'
              : '<span class="badge badge-amber">PENDING PARENT APPROVAL</span>';
          return `
            <div class="item-card">
              <div class="item-header">
                <div>
                  <h4 class="item-title">${esc(r.studentClass)} — ${esc((r.subjects || []).join(', '))}</h4>
                  <div class="item-sub">Parent: ${esc(r.parentName)} • Location: ${esc(r.tuitionLocation)}, ${esc(r.tuitionCity)} • Salary: ${formatINR(r.monthlySalary)}/mo</div>
                </div>
                ${badge}
              </div>
              <div class="hint" style="margin-bottom:8px;">Your message: "${esc(r.message)}"</div>

              ${r.status === 'ACCEPTED' ? `
                <div class="contact-unlocked">
                  <div>
                    <strong style="color:#065f46; font-size:15px;">Parent Mobile Unblocked: ${esc(r.parentPhone)}</strong><br/>
                    <span style="font-size:13px;">Address: ${esc(r.parentAddress || r.tuitionLocation)}</span>
                  </div>
                  <div style="display:flex; gap:8px;">
                    <a class="btn btn-success btn-sm" href="tel:${esc(r.parentPhone)}">Call Parent</a>
                    <button class="btn btn-outline btn-sm copy-phone-btn" data-phone="${esc(r.parentPhone)}">Copy Mobile</button>
                  </div>
                </div>
              ` : r.status === 'PENDING' ? `
                <div class="contact-locked">Waiting for ${esc(r.parentName)} to accept your request. Once accepted, their mobile number will appear here.</div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('.copy-phone-btn').forEach((b) => {
      b.addEventListener('click', () => {
        navigator.clipboard && navigator.clipboard.writeText(b.dataset.phone);
        toast('Copied ' + b.dataset.phone, 'success');
      });
    });
  }

  function renderTutorProfileTab(container) {
    const u = state.user;
    container.innerHTML = `
      <div class="card" style="max-width:720px;">
        <h3 style="margin-top:0;">Tutor Profile &amp; Travelable Locations</h3>
        <form id="tutorProfileForm">
          <div class="form-grid">
            <div class="form-group">
              <label>Full Name *</label>
              <input name="name" value="${esc(u.name || '')}" required />
            </div>
            <div class="form-group">
              <label>Mobile Number *</label>
              <input name="phone" value="${esc(u.phone || '')}" required />
            </div>
            <div class="form-group">
              <label>Email</label>
              <input name="email" type="email" value="${esc(u.email || '')}" />
            </div>
            <div class="form-group">
              <label>Base Area / Location *</label>
              <input name="location" value="${esc(u.location || '')}" required />
            </div>
            <div class="form-group">
              <label>City *</label>
              <input name="city" value="${esc(u.city || 'Hyderabad')}" required />
            </div>
            <div class="form-group">
              <label>Experience (Years)</label>
              <input name="experienceYears" type="number" min="0" value="${esc(u.experienceYears || 0)}" />
            </div>
            <div class="form-group full">
              <label>Qualifications</label>
              <input name="qualifications" value="${esc(u.qualifications || '')}" />
            </div>
            <div class="form-group full">
              <label>Subjects Taught (comma separated)</label>
              <input name="subjects" value="${esc((u.subjects || []).join(', '))}" />
            </div>
            <div class="form-group full">
              <label>Locations You Can Travel To (comma separated)</label>
              <input name="travelLocations" value="${esc((u.travelLocations || []).join(', '))}" />
            </div>
            <div class="form-group full">
              <label>Bio</label>
              <textarea name="bio" rows="3">${esc(u.bio || '')}</textarea>
            </div>
          </div>
          <button type="submit" class="btn btn-primary">Save Profile</button>
        </form>
      </div>
    `;
    document.getElementById('tutorProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await api('/api/profile', {
          method: 'PUT',
          body: {
            name: fd.get('name'),
            phone: fd.get('phone'),
            email: fd.get('email'),
            location: fd.get('location'),
            city: fd.get('city'),
            qualifications: fd.get('qualifications'),
            experienceYears: Number(fd.get('experienceYears') || 0),
            subjects: fd.get('subjects'),
            travelLocations: fd.get('travelLocations'),
            bio: fd.get('bio')
          }
        });
        state.user = res.user;
        state.tutorSearch.locations = (res.user.travelLocations || []).join(', ');
        toast('Profile & travel locations updated!', 'success');
        await loadTutorData();
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- Admin Portal ---
  function renderAdminPortal() {
    const root = document.getElementById('appRoot');
    const data = state.adminOverview;
    if (!data) {
      root.innerHTML = '<div class="card">Loading platform overview...</div>';
      return;
    }
    const s = data.stats;

    root.innerHTML = `
      <div class="grid-4" style="margin-bottom:20px;">
        <div class="kpi-card">
          <div class="kpi-label">Parents / Students</div>
          <div class="kpi-value" style="color:#2563eb;">${s.totalParents}</div>
          <div class="kpi-sub">Registered family accounts</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Registered Tutors</div>
          <div class="kpi-value" style="color:#059669;">${s.totalTutors}</div>
          <div class="kpi-sub">${s.activeTutors} Active tutors</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tuition Posts</div>
          <div class="kpi-value">${s.totalTuitions}</div>
          <div class="kpi-sub">${s.openTuitions} Open • ${s.matchedTuitions} Matched • ${s.closedTuitions} Closed</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Connections &amp; Requests</div>
          <div class="kpi-value" style="color:#7c3aed;">${s.acceptedRequests} <span style="font-size:15px; font-weight:600; color:#64748b;">/ ${s.totalRequests}</span></div>
          <div class="kpi-sub">${s.pendingRequests} Pending • ${s.totalNotifications} Notifications</div>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.activeTab === 'tuitions' ? 'active' : ''}" data-tab="tuitions">All Tuitions (${data.tuitions.length})</button>
        <button class="tab-btn ${state.activeTab === 'tutors' ? 'active' : ''}" data-tab="tutors">Tutors Directory (${data.tutors.length})</button>
        <button class="tab-btn ${state.activeTab === 'parents' ? 'active' : ''}" data-tab="parents">Parents Directory (${data.parents.length})</button>
        <button class="tab-btn ${state.activeTab === 'requests' ? 'active' : ''}" data-tab="requests">Requests &amp; Connections (${data.requests.length})</button>
        <button class="tab-btn ${state.activeTab === 'notifications' ? 'active' : ''}" data-tab="notifications">Notifications (${state.notifications.length})</button>
      </div>

      <div id="adminTabContent"></div>
    `;

    root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => navigateTab(btn.dataset.tab));
    });

    const content = document.getElementById('adminTabContent');
    if (state.activeTab === 'tutors') {
      renderAdminTutorsTab(content, data.tutors);
      renderSubpageNav(content, 'Tutors Directory', 'All Tuitions', 'tuitions');
    } else if (state.activeTab === 'parents') {
      renderAdminParentsTab(content, data.parents);
      renderSubpageNav(content, 'Parents Directory', 'All Tuitions', 'tuitions');
    } else if (state.activeTab === 'requests') {
      renderAdminRequestsTab(content, data.requests);
      renderSubpageNav(content, 'Requests & Connections', 'All Tuitions', 'tuitions');
    } else if (state.activeTab === 'notifications') {
      renderNotificationsTab(content);
      renderSubpageNav(content, 'Notifications', 'All Tuitions', 'tuitions');
    } else {
      renderAdminTuitionsTab(content, data.tuitions);
    }
  }

  function renderAdminTuitionsTab(container, tuitions) {
    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Student &amp; Class</th>
              <th>Parent &amp; Phone</th>
              <th>Location</th>
              <th>Monthly Salary</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${tuitions.map((t) => `
              <tr>
                <td><strong>${esc(t.studentName)}</strong> (${esc(t.studentClass)})<br/><span class="hint">${esc((t.subjects || []).join(', '))}</span></td>
                <td>${esc(t.parentName)}<br/><span class="hint">${esc(t.parentPhone || '')}</span></td>
                <td>${esc(t.location)}, ${esc(t.city)}</td>
                <td>${formatINR(t.monthlySalary)} / mo</td>
                <td><span class="badge ${t.status === 'OPEN' ? 'badge-blue' : t.status === 'MATCHED' ? 'badge-green' : 'badge-slate'}">${esc(t.status)}</span></td>
                <td>
                  ${t.status === 'OPEN'
                    ? `<button class="btn btn-outline btn-sm admin-tui-btn" data-id="${esc(t.id)}" data-status="CLOSED">Close</button>`
                    : t.status === 'CLOSED'
                      ? `<button class="btn btn-outline btn-sm admin-tui-btn" data-id="${esc(t.id)}" data-status="OPEN">Reopen</button>`
                      : '<span class="hint">Matched</span>'
                  }
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.admin-tui-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('/api/tuitions/' + btn.dataset.id + '/status', {
            method: 'PATCH',
            body: { status: btn.dataset.status }
          });
          toast('Tuition status updated', 'success');
          await loadPortalData();
          renderAdminPortal();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function renderAdminTutorsTab(container, tutors) {
    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tutor</th>
              <th>Subjects &amp; Travel Areas</th>
              <th>Experience</th>
              <th>Status</th>
              <th>Admin Action</th>
            </tr>
          </thead>
          <tbody>
            ${tutors.map((t) => {
              const isActive = t.active !== false;
              return `
                <tr>
                  <td><strong>${esc(t.name)}</strong><br/><span class="hint">${esc(t.phone)} • ${esc(t.qualifications || '')}</span></td>
                  <td>
                    <div>${esc((t.subjects || []).join(', '))}</div>
                    <div class="hint">Travels: ${esc((t.travelLocations || []).join(', '))}</div>
                  </td>
                  <td>${esc(t.experienceYears || 0)} yrs</td>
                  <td>${isActive ? '<span class="badge badge-green">ACTIVE</span>' : '<span class="badge badge-red">DEACTIVATED</span>'}</td>
                  <td>
                    <button class="btn ${isActive ? 'btn-danger-outline' : 'btn-success'} btn-sm toggle-user-btn" data-id="${esc(t.id)}" data-active="${!isActive}">
                      ${isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    bindUserToggleButtons(container);
  }

  function renderAdminParentsTab(container, parents) {
    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Parent / Student</th>
              <th>Mobile &amp; Email</th>
              <th>Location</th>
              <th>Status</th>
              <th>Admin Action</th>
            </tr>
          </thead>
          <tbody>
            ${parents.map((p) => {
              const isActive = p.active !== false;
              return `
                <tr>
                  <td><strong>${esc(p.name)}</strong></td>
                  <td>${esc(p.phone)}<br/><span class="hint">${esc(p.email || '')}</span></td>
                  <td>${esc(p.location)}, ${esc(p.city)}</td>
                  <td>${isActive ? '<span class="badge badge-green">ACTIVE</span>' : '<span class="badge badge-red">DEACTIVATED</span>'}</td>
                  <td>
                    <button class="btn ${isActive ? 'btn-danger-outline' : 'btn-success'} btn-sm toggle-user-btn" data-id="${esc(p.id)}" data-active="${!isActive}">
                      ${isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
    bindUserToggleButtons(container);
  }

  function renderAdminRequestsTab(container, requests) {
    container.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tutor &rarr; Parent</th>
              <th>Tuition</th>
              <th>Phone Unblocked</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${requests.map((r) => `
              <tr>
                <td><strong>${esc(r.tutorName)}</strong> (${esc(r.tutorPhone || '')}) &rarr; ${esc(r.parentName)} (${esc(r.parentPhone || '')})</td>
                <td>${esc(r.studentClass)} • ${esc(r.tuitionLocation)} • ${formatINR(r.monthlySalary)}/mo</td>
                <td>${r.contactUnlocked ? '<span class="badge badge-green">YES</span>' : '<span class="badge badge-slate">NO</span>'}</td>
                <td><span class="badge ${r.status === 'ACCEPTED' ? 'badge-green' : r.status === 'REJECTED' ? 'badge-red' : 'badge-amber'}">${esc(r.status)}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function bindUserToggleButtons(container) {
    container.querySelectorAll('.toggle-user-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('/api/admin/users/' + btn.dataset.id + '/status', {
            method: 'POST',
            body: { active: btn.dataset.active === 'true' }
          });
          toast('Account status updated', 'success');
          await loadPortalData();
          renderAdminPortal();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  function render() {
    renderTopbar();
    if (isAdminRoute()) {
      if (!state.user || state.user.role !== 'ADMIN') {
        renderPrivateAdminLogin();
        return;
      }
      renderAdminPortal();
      return;
    }
    if (!state.user) {
      renderLanding();
      return;
    }
    if (state.user.role === 'USER') renderUserPortal();
    else if (state.user.role === 'TUTOR') renderTutorPortal();
    else if (state.user.role === 'ADMIN') renderAdminPortal();
  }

  async function init() {
    if (state.token) {
      try {
        const res = await api('/api/auth/me');
        setAuth(state.token, res.user);
        const m = window.location.hash.match(/^#tab=([^&]+)/);
        if (m) {
          state.activeTab = decodeURIComponent(m[1]);
        }
        await loadPortalData();
      } catch (_) {
        setAuth('', null);
      }
    }
    render();
  }

  init();
})();
