import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Thread-safe persistent JSON datastore and business logic for Tuition Connect.
 */
public final class Database {

    private final Path dbPath;
    private final Map<String, String> sessions = new ConcurrentHashMap<String, String>();
    private final Map<String, OtpChallenge> otpChallenges = new ConcurrentHashMap<String, OtpChallenge>();
    private final SecureRandom secureRandom = new SecureRandom();

    private List<Map<String, Object>> users = new ArrayList<Map<String, Object>>();
    private List<Map<String, Object>> tuitions = new ArrayList<Map<String, Object>>();
    private List<Map<String, Object>> requests = new ArrayList<Map<String, Object>>();
    private List<Map<String, Object>> notifications = new ArrayList<Map<String, Object>>();
    private long idCounter = 100;

    public Database(Path dbPath) {
        this.dbPath = dbPath;
        loadOrSeed();
    }

    private synchronized void loadOrSeed() {
        try {
            if (Files.exists(dbPath)) {
                byte[] bytes = Files.readAllBytes(dbPath);
                String raw = new String(bytes, StandardCharsets.UTF_8).trim();
                if (!raw.isEmpty()) {
                    Map<String, Object> root = JsonUtil.parseObject(raw);
                    this.users = getListOfMaps(root.get("users"));
                    this.tuitions = getListOfMaps(root.get("tuitions"));
                    this.requests = getListOfMaps(root.get("requests"));
                    this.notifications = getListOfMaps(root.get("notifications"));
                    Number counter = asNumber(root.get("idCounter"));
                    if (counter != null) {
                        this.idCounter = counter.longValue();
                    }
                    return;
                }
            }
        } catch (Exception e) {
            System.err.println("Warning: Failed to read existing db.json, re-seeding: " + e.getMessage());
        }
        seedInitialData();
        save();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> getListOfMaps(Object obj) {
        List<Map<String, Object>> list = new ArrayList<Map<String, Object>>();
        if (obj instanceof List) {
            for (Object item : (List<Object>) obj) {
                if (item instanceof Map) {
                    list.add(new LinkedHashMap<String, Object>((Map<String, Object>) item));
                }
            }
        }
        return list;
    }

    private synchronized void save() {
        try {
            Path parent = dbPath.getParent();
            if (parent != null && !Files.exists(parent)) {
                Files.createDirectories(parent);
            }
            Map<String, Object> root = new LinkedHashMap<String, Object>();
            root.put("idCounter", idCounter);
            root.put("users", users);
            root.put("tuitions", tuitions);
            root.put("requests", requests);
            root.put("notifications", notifications);
            String json = JsonUtil.stringifyPretty(root);

            Path tmp = dbPath.resolveSibling(dbPath.getFileName().toString() + ".tmp");
            Files.write(tmp, json.getBytes(StandardCharsets.UTF_8));
            Files.move(tmp, dbPath, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new RuntimeException("Failed to persist database: " + e.getMessage(), e);
        }
    }

    private synchronized String nextId(String prefix) {
        idCounter++;
        return prefix + "_" + idCounter;
    }

    private void seedInitialData() {
        users.clear();
        tuitions.clear();
        requests.clear();
        notifications.clear();
        idCounter = 100;

        String now = Instant.now().toString();

        // Admin
        Map<String, Object> admin = new LinkedHashMap<String, Object>();
        admin.put("id", nextId("usr"));
        admin.put("role", "ADMIN");
        admin.put("name", "Platform Admin");
        admin.put("phone", "9000000000");
        admin.put("email", "admin@tuitionconnect.local");
        admin.put("passwordHash", hashPassword("admin123"));
        admin.put("location", "Central Hub, Hyderabad");
        admin.put("city", "Hyderabad");
        admin.put("active", Boolean.TRUE);
        admin.put("createdAt", now);
        users.add(admin);

        // Demo Parents / Students
        Map<String, Object> parent1 = new LinkedHashMap<String, Object>();
        parent1.put("id", nextId("usr"));
        parent1.put("role", "USER");
        parent1.put("name", "Priya Sharma");
        parent1.put("phone", "9876543210");
        parent1.put("email", "priya.sharma@example.com");
        parent1.put("passwordHash", hashPassword("password123"));
        parent1.put("location", "Madhapur");
        parent1.put("city", "Hyderabad");
        parent1.put("address", "Plot 42, Ayyappa Society, Madhapur, Hyderabad");
        parent1.put("active", Boolean.TRUE);
        parent1.put("createdAt", now);
        users.add(parent1);

        Map<String, Object> parent2 = new LinkedHashMap<String, Object>();
        parent2.put("id", nextId("usr"));
        parent2.put("role", "USER");
        parent2.put("name", "Rajesh Verma");
        parent2.put("phone", "9876543211");
        parent2.put("email", "rajesh.verma@example.com");
        parent2.put("passwordHash", hashPassword("password123"));
        parent2.put("location", "Kukatpally");
        parent2.put("city", "Hyderabad");
        parent2.put("address", "Flat 304, KPHB Phase 3, Kukatpally, Hyderabad");
        parent2.put("active", Boolean.TRUE);
        parent2.put("createdAt", now);
        users.add(parent2);

        Map<String, Object> parent3 = new LinkedHashMap<String, Object>();
        parent3.put("id", nextId("usr"));
        parent3.put("role", "USER");
        parent3.put("name", "Lakshmi Nair");
        parent3.put("phone", "9876543212");
        parent3.put("email", "lakshmi.nair@example.com");
        parent3.put("passwordHash", hashPassword("password123"));
        parent3.put("location", "Gachibowli");
        parent3.put("city", "Hyderabad");
        parent3.put("address", "Tower B-702, My Home Vihanga, Gachibowli, Hyderabad");
        parent3.put("active", Boolean.TRUE);
        parent3.put("createdAt", now);
        users.add(parent3);

        // Demo Tutors (100% Free)
        Map<String, Object> tutor1 = new LinkedHashMap<String, Object>();
        tutor1.put("id", nextId("usr"));
        tutor1.put("role", "TUTOR");
        tutor1.put("name", "Anil Kumar");
        tutor1.put("phone", "9123456780");
        tutor1.put("email", "anil.tutor@example.com");
        tutor1.put("passwordHash", hashPassword("password123"));
        tutor1.put("location", "Kondapur");
        tutor1.put("city", "Hyderabad");
        tutor1.put("qualifications", "B.Tech (NIT Warangal), 4 yrs CBSE/ICSE coaching");
        tutor1.put("subjects", Arrays.asList("Mathematics", "Physics"));
        tutor1.put("experienceYears", 4);
        tutor1.put("bio", "Specialized in Class 9-12 Maths & Physics with structured weekly tests.");
        tutor1.put("travelLocations", Arrays.asList("Madhapur", "Kondapur", "Hitech City", "Gachibowli"));
        tutor1.put("active", Boolean.TRUE);
        tutor1.put("createdAt", now);
        users.add(tutor1);

        Map<String, Object> tutor2 = new LinkedHashMap<String, Object>();
        tutor2.put("id", nextId("usr"));
        tutor2.put("role", "TUTOR");
        tutor2.put("name", "Sneha Reddy");
        tutor2.put("phone", "9123456781");
        tutor2.put("email", "sneha.tutor@example.com");
        tutor2.put("passwordHash", hashPassword("password123"));
        tutor2.put("location", "Miyapur");
        tutor2.put("city", "Hyderabad");
        tutor2.put("qualifications", "M.Sc Chemistry, B.Ed");
        tutor2.put("subjects", Arrays.asList("Science", "Chemistry", "Biology"));
        tutor2.put("experienceYears", 3);
        tutor2.put("bio", "Patient and concept-first approach for Classes 6-10 and Intermediate.");
        tutor2.put("travelLocations", Arrays.asList("Kukatpally", "Miyapur", "Nizampet"));
        tutor2.put("active", Boolean.TRUE);
        tutor2.put("createdAt", now);
        users.add(tutor2);

        Map<String, Object> tutor3 = new LinkedHashMap<String, Object>();
        tutor3.put("id", nextId("usr"));
        tutor3.put("role", "TUTOR");
        tutor3.put("name", "Vikram Joshi");
        tutor3.put("phone", "9123456782");
        tutor3.put("email", "vikram.tutor@example.com");
        tutor3.put("passwordHash", hashPassword("password123"));
        tutor3.put("location", "Jubilee Hills");
        tutor3.put("city", "Hyderabad");
        tutor3.put("qualifications", "M.A. English, Certified School Tutor");
        tutor3.put("subjects", Arrays.asList("English", "Social Studies", "Mathematics"));
        tutor3.put("experienceYears", 5);
        tutor3.put("bio", "Helping CBSE/ICSE students excel in English, Social, and foundational Maths.");
        tutor3.put("travelLocations", Arrays.asList("Madhapur", "Jubilee Hills", "Banjara Hills", "Gachibowli"));
        tutor3.put("active", Boolean.TRUE);
        tutor3.put("createdAt", now);
        users.add(tutor3);

        // Demo Tuitions
        Map<String, Object> t1 = new LinkedHashMap<String, Object>();
        t1.put("id", nextId("tui"));
        t1.put("userId", parent1.get("id"));
        t1.put("studentName", "Aarav Sharma");
        t1.put("studentClass", "Class 10 (CBSE)");
        t1.put("subjects", Arrays.asList("Mathematics", "Physics"));
        t1.put("monthlySalary", 6000);
        t1.put("location", "Madhapur");
        t1.put("city", "Hyderabad");
        t1.put("address", "Plot 42, Ayyappa Society, Madhapur, Hyderabad");
        t1.put("preferredTime", "5:30 PM - 7:00 PM");
        t1.put("mode", "Home Tuition");
        t1.put("daysPerWeek", 5);
        t1.put("notes", "Board exam preparation. Need conceptual clarity and regular mock tests.");
        t1.put("status", "OPEN");
        t1.put("acceptedTutorId", "");
        t1.put("acceptedRequestId", "");
        t1.put("createdAt", now);
        tuitions.add(t1);

        Map<String, Object> t2 = new LinkedHashMap<String, Object>();
        t2.put("id", nextId("tui"));
        t2.put("userId", parent2.get("id"));
        t2.put("studentName", "Diya Verma");
        t2.put("studentClass", "Class 8 (ICSE)");
        t2.put("subjects", Arrays.asList("Science", "Mathematics", "English"));
        t2.put("monthlySalary", 4500);
        t2.put("location", "Kukatpally");
        t2.put("city", "Hyderabad");
        t2.put("address", "Flat 304, KPHB Phase 3, Kukatpally, Hyderabad");
        t2.put("preferredTime", "6:00 PM - 7:30 PM");
        t2.put("mode", "Home Tuition");
        t2.put("daysPerWeek", 5);
        t2.put("notes", "Looking for a friendly tutor who can help with daily homework and science concepts.");
        t2.put("status", "OPEN");
        t2.put("acceptedTutorId", "");
        t2.put("acceptedRequestId", "");
        t2.put("createdAt", now);
        tuitions.add(t2);

        Map<String, Object> t3 = new LinkedHashMap<String, Object>();
        t3.put("id", nextId("tui"));
        t3.put("userId", parent3.get("id"));
        t3.put("studentName", "Rohan Nair");
        t3.put("studentClass", "Class 12 (MPC)");
        t3.put("subjects", Arrays.asList("Mathematics", "Physics"));
        t3.put("monthlySalary", 8000);
        t3.put("location", "Gachibowli");
        t3.put("city", "Hyderabad");
        t3.put("address", "Tower B-702, My Home Vihanga, Gachibowli, Hyderabad");
        t3.put("preferredTime", "4:30 PM - 6:00 PM");
        t3.put("mode", "Home Tuition");
        t3.put("daysPerWeek", 6);
        t3.put("notes", "JEE Mains + Board level preparation.");
        t3.put("status", "MATCHED");
        t3.put("acceptedTutorId", tutor1.get("id"));
        t3.put("acceptedRequestId", "");
        t3.put("createdAt", now);
        tuitions.add(t3);

        Map<String, Object> t4 = new LinkedHashMap<String, Object>();
        t4.put("id", nextId("tui"));
        t4.put("userId", parent1.get("id"));
        t4.put("studentName", "Ananya Sharma");
        t4.put("studentClass", "Class 6 (CBSE)");
        t4.put("subjects", Arrays.asList("English", "Mathematics"));
        t4.put("monthlySalary", 4000);
        t4.put("location", "Kondapur");
        t4.put("city", "Hyderabad");
        t4.put("address", "Near Botanical Garden Road, Kondapur, Hyderabad");
        t4.put("preferredTime", "4:00 PM - 5:15 PM");
        t4.put("mode", "Home Tuition");
        t4.put("daysPerWeek", 5);
        t4.put("notes", "Looking for strong foundation in English grammar and Maths.");
        t4.put("status", "OPEN");
        t4.put("acceptedTutorId", "");
        t4.put("acceptedRequestId", "");
        t4.put("createdAt", now);
        tuitions.add(t4);

        // Seed 1 pending request on t1 from tutor3, and 1 accepted request on t3 from tutor1
        Map<String, Object> req1 = new LinkedHashMap<String, Object>();
        req1.put("id", nextId("req"));
        req1.put("tuitionId", t1.get("id"));
        req1.put("tutorId", tutor3.get("id"));
        req1.put("userId", parent1.get("id"));
        req1.put("message", "Hi Priya, I teach CBSE Class 10 Maths around Madhapur and can start immediately at 5:30 PM.");
        req1.put("status", "PENDING");
        req1.put("createdAt", now);
        req1.put("respondedAt", "");
        requests.add(req1);

        Map<String, Object> req2 = new LinkedHashMap<String, Object>();
        req2.put("id", nextId("req"));
        req2.put("tuitionId", t3.get("id"));
        req2.put("tutorId", tutor1.get("id"));
        req2.put("userId", parent3.get("id"));
        req2.put("message", "Hello Lakshmi, I have 4 years experience teaching Class 12 MPC & JEE Physics/Maths near Gachibowli.");
        req2.put("status", "ACCEPTED");
        req2.put("createdAt", now);
        req2.put("respondedAt", now);
        requests.add(req2);
        t3.put("acceptedRequestId", req2.get("id"));

        // Seed matching notifications
        addNotificationInternal(
                str(parent1.get("id")),
                "New Tutor Request",
                "Vikram Joshi requested to teach Aarav Sharma (Class 10 (CBSE)) in Madhapur.",
                "REQUEST_RECEIVED",
                str(req1.get("id")),
                false
        );
        addNotificationInternal(
                str(tutor1.get("id")),
                "Request Accepted — Mobile Unlocked",
                "Lakshmi Nair accepted your request for Class 12 (MPC) in Gachibowli. Phone: 9876543212",
                "REQUEST_ACCEPTED",
                str(req2.get("id")),
                false
        );
    }

    private void addNotificationInternal(String userId, String title, String message, String type, String relatedId, boolean read) {
        Map<String, Object> n = new LinkedHashMap<String, Object>();
        n.put("id", nextId("ntf"));
        n.put("userId", userId);
        n.put("title", title);
        n.put("message", message);
        n.put("type", type);
        n.put("relatedId", relatedId);
        n.put("read", read);
        n.put("createdAt", Instant.now().toString());
        notifications.add(0, n);
    }

    // --- Auth ---

    public synchronized Map<String, Object> register(Map<String, Object> body) {
        String role = str(body.get("role")).toUpperCase(Locale.ROOT);
        if (!"USER".equals(role) && !"TUTOR".equals(role)) {
            throw new ApiException(400, "Role must be USER or TUTOR");
        }
        String name = str(body.get("name"));
        String phone = normalizePhone(str(body.get("phone")));
        String email = str(body.get("email"));
        String password = str(body.get("password"));
        String location = str(body.get("location"));
        String city = str(body.get("city"));

        if (name.isEmpty() || phone.length() < 10 || password.length() < 4 || location.isEmpty()) {
            throw new ApiException(400, "Name, valid 10-digit mobile number, location, and password (min 4 chars) are required");
        }
        if (findUserByPhone(phone) != null) {
            throw new ApiException(409, "An account with this mobile number already exists");
        }

        String now = Instant.now().toString();
        Map<String, Object> user = new LinkedHashMap<String, Object>();
        user.put("id", nextId("usr"));
        user.put("role", role);
        user.put("name", name);
        user.put("phone", phone);
        user.put("email", email);
        user.put("passwordHash", hashPassword(password));
        user.put("location", location);
        user.put("city", city.isEmpty() ? "Hyderabad" : city);
        user.put("active", Boolean.TRUE);
        user.put("createdAt", now);

        if ("USER".equals(role)) {
            user.put("address", str(body.get("address")));
        } else {
            user.put("qualifications", str(body.get("qualifications")));
            user.put("subjects", toStringList(body.get("subjects")));
            Number exp = asNumber(body.get("experienceYears"));
            user.put("experienceYears", exp != null ? exp.intValue() : 0);
            user.put("bio", str(body.get("bio")));
            List<String> travel = toStringList(body.get("travelLocations"));
            if (travel.isEmpty() && !location.isEmpty()) {
                travel.add(location);
            }
            user.put("travelLocations", travel);
        }

        users.add(user);
        save();

        String token = createSession(str(user.get("id")));
        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("token", token);
        res.put("user", sanitizeUser(user, true));
        return res;
    }

    public synchronized Map<String, Object> login(Map<String, Object> body) {
        String identifier = str(body.get("identifier"));
        if (identifier.isEmpty()) {
            identifier = str(body.get("phone"));
        }
        String password = str(body.get("password"));
        if (identifier.isEmpty() || password.isEmpty()) {
            throw new ApiException(400, "Phone/email and password are required");
        }

        Map<String, Object> found = findUserByIdentifier(identifier);
        if (found == null || !hashPassword(password).equals(str(found.get("passwordHash")))) {
            throw new ApiException(401, "Invalid credentials");
        }
        if (Boolean.FALSE.equals(found.get("active"))) {
            throw new ApiException(403, "This account has been deactivated by an administrator");
        }

        String token = createSession(str(found.get("id")));
        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("token", token);
        res.put("user", sanitizeUser(found, true));
        return res;
    }

    public synchronized Map<String, Object> requestPasswordOtp(Map<String, Object> body) {
        String identifier = str(body.get("identifier"));
        if (identifier.isEmpty()) {
            throw new ApiException(400, "Please enter your registered mobile number or email");
        }
        Map<String, Object> user = findUserByIdentifier(identifier);
        if (user == null) {
            throw new ApiException(404, "No registered account found with that mobile number or email");
        }
        if (Boolean.FALSE.equals(user.get("active"))) {
            throw new ApiException(403, "This account has been deactivated by an administrator");
        }

        String userId = str(user.get("id"));
        Iterator<Map.Entry<String, OtpChallenge>> it = otpChallenges.entrySet().iterator();
        while (it.hasNext()) {
            if (userId.equals(it.next().getValue().userId)) {
                it.remove();
            }
        }

        int code = 100000 + secureRandom.nextInt(900000);
        String otp = String.valueOf(code);
        String challengeId = UUID.randomUUID().toString().replace("-", "");
        long expiresAt = System.currentTimeMillis() + (10L * 60L * 1000L);
        otpChallenges.put(challengeId, new OtpChallenge(challengeId, userId, otp, expiresAt));

        String phone = str(user.get("phone"));
        String email = str(user.get("email"));
        String maskedTarget = identifier.contains("@") && !email.isEmpty()
                ? maskEmail(email)
                : maskPhone(phone);

        System.out.println("[OTP] Password reset OTP for " + str(user.get("name")) + " (" + maskedTarget + "): " + otp);

        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("challengeId", challengeId);
        res.put("maskedTarget", maskedTarget);
        res.put("otp", otp);
        res.put("expiresInMinutes", 10);
        res.put("message", "6-digit OTP sent to " + maskedTarget);
        return res;
    }

    public synchronized Map<String, Object> verifyPasswordOtp(Map<String, Object> body) {
        String challengeId = str(body.get("challengeId"));
        String otp = str(body.get("otp")).replaceAll("\\s+", "");
        if (challengeId.isEmpty() || otp.length() != 6) {
            throw new ApiException(400, "Please enter the 6-digit OTP");
        }
        OtpChallenge ch = otpChallenges.get(challengeId);
        if (ch == null || System.currentTimeMillis() > ch.expiresAtMs) {
            otpChallenges.remove(challengeId);
            throw new ApiException(400, "OTP expired or not found. Please request a new OTP.");
        }
        if (!ch.otp.equals(otp)) {
            throw new ApiException(400, "Incorrect OTP. Please check and try again.");
        }
        ch.verified = true;
        ch.resetToken = UUID.randomUUID().toString().replace("-", "");

        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("verified", Boolean.TRUE);
        res.put("resetToken", ch.resetToken);
        res.put("message", "OTP verified! Enter your new password.");
        return res;
    }

    public synchronized Map<String, Object> resetPasswordWithOtp(Map<String, Object> body) {
        String challengeId = str(body.get("challengeId"));
        String resetToken = str(body.get("resetToken"));
        String newPassword = str(body.get("newPassword"));
        String confirmPassword = str(body.get("confirmPassword"));

        OtpChallenge ch = otpChallenges.get(challengeId);
        if (ch == null || !ch.verified || resetToken.isEmpty() || !resetToken.equals(ch.resetToken)
                || System.currentTimeMillis() > ch.expiresAtMs) {
            throw new ApiException(400, "OTP verification expired. Please restart forgot password.");
        }
        if (newPassword.length() < 4) {
            throw new ApiException(400, "New password must be at least 4 characters");
        }
        if (!newPassword.equals(confirmPassword)) {
            throw new ApiException(400, "New password and confirm password do not match");
        }

        Map<String, Object> user = findById(users, ch.userId);
        if (user == null) {
            throw new ApiException(404, "User account not found");
        }

        user.put("passwordHash", hashPassword(newPassword));
        otpChallenges.remove(challengeId);
        Iterator<Map.Entry<String, String>> sit = sessions.entrySet().iterator();
        while (sit.hasNext()) {
            if (ch.userId.equals(sit.next().getValue())) {
                sit.remove();
            }
        }
        save();

        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("ok", Boolean.TRUE);
        res.put("identifier", str(user.get("phone")));
        res.put("message", "Password reset successfully! Please sign in with your new password.");
        return res;
    }

    private Map<String, Object> findUserByIdentifier(String identifier) {
        if (identifier == null || identifier.trim().isEmpty()) return null;
        String trimmed = identifier.trim();
        if (trimmed.contains("@")) {
            for (Map<String, Object> u : users) {
                if (trimmed.equalsIgnoreCase(str(u.get("email")))) {
                    return u;
                }
            }
            return null;
        }
        String normPhone = normalizePhone(trimmed);
        for (Map<String, Object> u : users) {
            if ((!normPhone.isEmpty() && normPhone.equals(normalizePhone(str(u.get("phone")))))
                    || trimmed.equalsIgnoreCase(str(u.get("email")))) {
                return u;
            }
        }
        return null;
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 4) return "your mobile";
        return "******" + phone.substring(phone.length() - 4);
    }

    private static String maskEmail(String email) {
        int at = email.indexOf('@');
        if (at <= 1) return email;
        return email.charAt(0) + "***" + email.substring(at);
    }

    public void logout(String token) {
        if (token != null) {
            sessions.remove(token);
        }
    }

    public synchronized Map<String, Object> getUserFromToken(String token) {
        if (token == null || token.isEmpty()) return null;
        String userId = sessions.get(token);
        if (userId == null) return null;
        Map<String, Object> user = findById(users, userId);
        if (user != null && Boolean.FALSE.equals(user.get("active"))) {
            return null;
        }
        return user;
    }

    private String createSession(String userId) {
        String token = UUID.randomUUID().toString().replace("-", "");
        sessions.put(token, userId);
        return token;
    }

    // --- Profile Management (Parent/User, Tutor & Admin) ---

    public synchronized Map<String, Object> updateProfile(Map<String, Object> actor, Map<String, Object> body) {
        if (actor == null) throw new ApiException(401, "Authentication required");

        if (body.containsKey("name")) {
            String name = str(body.get("name"));
            if (name.isEmpty()) throw new ApiException(400, "Name cannot be empty");
            actor.put("name", name);
        }
        if (body.containsKey("phone")) {
            String newPhone = normalizePhone(str(body.get("phone")));
            if (newPhone.length() < 10) {
                throw new ApiException(400, "Valid 10-digit mobile number is required");
            }
            Map<String, Object> existing = findUserByPhone(newPhone);
            if (existing != null && !str(existing.get("id")).equals(str(actor.get("id")))) {
                throw new ApiException(409, "Another account already uses this mobile number");
            }
            actor.put("phone", newPhone);
        }
        if (body.containsKey("email")) actor.put("email", str(body.get("email")));
        if (body.containsKey("location")) {
            String loc = str(body.get("location"));
            if (loc.isEmpty()) throw new ApiException(400, "Location cannot be empty");
            actor.put("location", loc);
        }
        if (body.containsKey("city")) actor.put("city", str(body.get("city")));

        String role = str(actor.get("role"));
        if ("USER".equals(role)) {
            if (body.containsKey("address")) actor.put("address", str(body.get("address")));
        } else if ("TUTOR".equals(role)) {
            if (body.containsKey("qualifications")) actor.put("qualifications", str(body.get("qualifications")));
            if (body.containsKey("subjects")) actor.put("subjects", toStringList(body.get("subjects")));
            if (body.containsKey("experienceYears")) {
                Number exp = asNumber(body.get("experienceYears"));
                actor.put("experienceYears", exp != null ? exp.intValue() : 0);
            }
            if (body.containsKey("bio")) actor.put("bio", str(body.get("bio")));
            if (body.containsKey("travelLocations")) {
                actor.put("travelLocations", toStringList(body.get("travelLocations")));
            }
        }

        save();
        return sanitizeUser(actor, true);
    }

    // --- Tuitions ---

    public synchronized Map<String, Object> createTuition(Map<String, Object> actor, Map<String, Object> body) {
        requireRole(actor, "USER", "ADMIN");
        String studentName = str(body.get("studentName"));
        String studentClass = str(body.get("studentClass"));
        List<String> subjects = toStringList(body.get("subjects"));
        Number salaryNum = asNumber(body.get("monthlySalary"));
        String location = str(body.get("location"));
        String city = str(body.get("city"));
        String address = str(body.get("address"));
        String preferredTime = str(body.get("preferredTime"));
        String mode = str(body.get("mode"));
        Number daysNum = asNumber(body.get("daysPerWeek"));
        String notes = str(body.get("notes"));

        if (studentClass.isEmpty() || subjects.isEmpty() || salaryNum == null || salaryNum.intValue() <= 0 || location.isEmpty()) {
            throw new ApiException(400, "Class, at least one subject, monthly budget/salary, and location are required");
        }

        Map<String, Object> tuition = new LinkedHashMap<String, Object>();
        tuition.put("id", nextId("tui"));
        tuition.put("userId", str(actor.get("id")));
        tuition.put("studentName", studentName.isEmpty() ? "Student" : studentName);
        tuition.put("studentClass", studentClass);
        tuition.put("subjects", subjects);
        tuition.put("monthlySalary", salaryNum.intValue());
        tuition.put("location", location);
        tuition.put("city", city.isEmpty() ? str(actor.get("city")) : city);
        tuition.put("address", address.isEmpty() ? str(actor.get("address")) : address);
        tuition.put("preferredTime", preferredTime.isEmpty() ? "Flexible Evening" : preferredTime);
        tuition.put("mode", mode.isEmpty() ? "Home Tuition" : mode);
        tuition.put("daysPerWeek", daysNum != null ? daysNum.intValue() : 5);
        tuition.put("notes", notes);
        tuition.put("status", "OPEN");
        tuition.put("acceptedTutorId", "");
        tuition.put("acceptedRequestId", "");
        tuition.put("createdAt", Instant.now().toString());

        tuitions.add(0, tuition);
        save();
        return enrichTuition(tuition, actor);
    }

    public synchronized List<Map<String, Object>> listTuitions(Map<String, Object> actor, Map<String, String> query) {
        String locationsRaw = str(query.get("locations"));
        String subjectFilter = str(query.get("subject")).toLowerCase(Locale.ROOT);
        String classFilter = str(query.get("studentClass")).toLowerCase(Locale.ROOT);
        String statusFilter = str(query.get("status")).toUpperCase(Locale.ROOT);
        String mineOnly = str(query.get("mine"));
        Number minSalary = parseOptionalNumber(query.get("minSalary"));

        List<String> searchLocs = new ArrayList<String>();
        if (!locationsRaw.isEmpty()) {
            for (String part : locationsRaw.split(",")) {
                String trimmed = part.trim().toLowerCase(Locale.ROOT);
                if (!trimmed.isEmpty()) {
                    searchLocs.add(trimmed);
                }
            }
        }

        List<Map<String, Object>> out = new ArrayList<Map<String, Object>>();
        for (Map<String, Object> t : tuitions) {
            if ("true".equalsIgnoreCase(mineOnly) && actor != null) {
                if (!str(actor.get("id")).equals(str(t.get("userId")))) {
                    continue;
                }
            }
            if (!statusFilter.isEmpty() && !statusFilter.equals("ALL")) {
                if (!statusFilter.equalsIgnoreCase(str(t.get("status")))) {
                    continue;
                }
            } else if (!"true".equalsIgnoreCase(mineOnly) && (actor == null || !"ADMIN".equals(str(actor.get("role"))))) {
                if (!"OPEN".equalsIgnoreCase(str(t.get("status")))) {
                    continue;
                }
            }

            if (minSalary != null) {
                Number sal = asNumber(t.get("monthlySalary"));
                if (sal == null || sal.intValue() < minSalary.intValue()) {
                    continue;
                }
            }

            if (!subjectFilter.isEmpty()) {
                boolean subMatch = false;
                for (String s : toStringList(t.get("subjects"))) {
                    if (s.toLowerCase(Locale.ROOT).contains(subjectFilter)) {
                        subMatch = true;
                        break;
                    }
                }
                if (!subMatch) continue;
            }

            if (!classFilter.isEmpty()) {
                if (!str(t.get("studentClass")).toLowerCase(Locale.ROOT).contains(classFilter)) {
                    continue;
                }
            }

            List<String> matchedLocs = new ArrayList<String>();
            if (!searchLocs.isEmpty()) {
                String haystack = (str(t.get("location")) + " " + str(t.get("city")) + " " + str(t.get("address"))).toLowerCase(Locale.ROOT);
                for (String term : searchLocs) {
                    if (haystack.contains(term)) {
                        matchedLocs.add(term);
                    }
                }
                if (matchedLocs.isEmpty()) {
                    continue;
                }
            }

            Map<String, Object> enriched = enrichTuition(t, actor);
            enriched.put("matchedLocations", matchedLocs);
            out.add(enriched);
        }
        return out;
    }

    public synchronized Map<String, Object> updateTuitionStatus(Map<String, Object> actor, String tuitionId, Map<String, Object> body) {
        if (actor == null) throw new ApiException(401, "Authentication required");
        Map<String, Object> tuition = findById(tuitions, tuitionId);
        if (tuition == null) throw new ApiException(404, "Tuition requirement not found");

        boolean isOwner = str(actor.get("id")).equals(str(tuition.get("userId")));
        boolean isAdmin = "ADMIN".equals(str(actor.get("role")));
        if (!isOwner && !isAdmin) throw new ApiException(403, "Not authorized to update this tuition");

        String newStatus = str(body.get("status")).toUpperCase(Locale.ROOT);
        if (!"OPEN".equals(newStatus) && !"CLOSED".equals(newStatus) && !"MATCHED".equals(newStatus)) {
            throw new ApiException(400, "Invalid status");
        }
        tuition.put("status", newStatus);
        save();
        return enrichTuition(tuition, actor);
    }

    // --- Requests (Zero Fees) ---

    public synchronized Map<String, Object> createRequest(Map<String, Object> actor, Map<String, Object> body) {
        requireRole(actor, "TUTOR");

        String tuitionId = str(body.get("tuitionId"));
        String message = str(body.get("message"));
        if (tuitionId.isEmpty()) {
            throw new ApiException(400, "tuitionId is required");
        }
        Map<String, Object> tuition = findById(tuitions, tuitionId);
        if (tuition == null) {
            throw new ApiException(404, "Tuition requirement not found");
        }
        if (!"OPEN".equalsIgnoreCase(str(tuition.get("status")))) {
            throw new ApiException(400, "This tuition is no longer open for requests");
        }

        String tutorId = str(actor.get("id"));
        for (Map<String, Object> r : requests) {
            if (tuitionId.equals(str(r.get("tuitionId"))) && tutorId.equals(str(r.get("tutorId")))) {
                throw new ApiException(409, "You have already sent a request for this tuition");
            }
        }

        Map<String, Object> req = new LinkedHashMap<String, Object>();
        req.put("id", nextId("req"));
        req.put("tuitionId", tuitionId);
        req.put("tutorId", tutorId);
        req.put("userId", str(tuition.get("userId")));
        req.put("message", message.isEmpty()
                ? "Hello! I am interested in teaching this tuition and can travel to " + str(tuition.get("location")) + "."
                : message);
        req.put("status", "PENDING");
        req.put("createdAt", Instant.now().toString());
        req.put("respondedAt", "");

        requests.add(0, req);

        // Notify the Parent / Student
        addNotificationInternal(
                str(tuition.get("userId")),
                "New Tutor Request",
                str(actor.get("name")) + " requested to teach " + str(tuition.get("studentName"))
                        + " (" + str(tuition.get("studentClass")) + ") in " + str(tuition.get("location")) + ".",
                "REQUEST_RECEIVED",
                str(req.get("id")),
                false
        );

        save();
        return enrichRequest(req, actor);
    }

    public synchronized List<Map<String, Object>> listRequests(Map<String, Object> actor) {
        if (actor == null) throw new ApiException(401, "Authentication required");
        String role = str(actor.get("role"));
        String actorId = str(actor.get("id"));

        List<Map<String, Object>> out = new ArrayList<Map<String, Object>>();
        for (Map<String, Object> r : requests) {
            if ("ADMIN".equals(role)
                    || ("USER".equals(role) && actorId.equals(str(r.get("userId"))))
                    || ("TUTOR".equals(role) && actorId.equals(str(r.get("tutorId"))))) {
                out.add(enrichRequest(r, actor));
            }
        }
        return out;
    }

    public synchronized Map<String, Object> respondToRequest(Map<String, Object> actor, String requestId, Map<String, Object> body) {
        if (actor == null) throw new ApiException(401, "Authentication required");
        Map<String, Object> req = findById(requests, requestId);
        if (req == null) throw new ApiException(404, "Request not found");

        boolean isOwner = str(actor.get("id")).equals(str(req.get("userId")));
        boolean isAdmin = "ADMIN".equals(str(actor.get("role")));
        if (!isOwner && !isAdmin) {
            throw new ApiException(403, "Only the tuition parent/student or admin can respond to this request");
        }
        if (!"PENDING".equalsIgnoreCase(str(req.get("status")))) {
            throw new ApiException(400, "Request has already been " + str(req.get("status")).toLowerCase(Locale.ROOT));
        }

        String action = str(body.get("action")).toUpperCase(Locale.ROOT);
        if (!"ACCEPT".equals(action) && !"REJECT".equals(action)) {
            throw new ApiException(400, "Action must be ACCEPT or REJECT");
        }

        Map<String, Object> tuition = findById(tuitions, str(req.get("tuitionId")));
        if (tuition == null) throw new ApiException(404, "Associated tuition not found");
        Map<String, Object> parent = findById(users, str(req.get("userId")));

        String now = Instant.now().toString();
        if ("REJECT".equals(action)) {
            req.put("status", "REJECTED");
            req.put("respondedAt", now);

            addNotificationInternal(
                    str(req.get("tutorId")),
                    "Request Declined",
                    (parent != null ? str(parent.get("name")) : "Parent") + " declined your request for "
                            + str(tuition.get("studentClass")) + " in " + str(tuition.get("location")) + ".",
                    "REQUEST_REJECTED",
                    str(req.get("id")),
                    false
            );
            save();
            return enrichRequest(req, actor);
        }

        // ACCEPT flow: unblock phone numbers, match tuition, reject competing pending requests, send notifications
        if (!"OPEN".equalsIgnoreCase(str(tuition.get("status")))) {
            throw new ApiException(400, "This tuition is already matched or closed");
        }

        req.put("status", "ACCEPTED");
        req.put("respondedAt", now);

        tuition.put("status", "MATCHED");
        tuition.put("acceptedTutorId", str(req.get("tutorId")));
        tuition.put("acceptedRequestId", str(req.get("id")));

        String parentName = parent != null ? str(parent.get("name")) : "Parent";
        String parentPhone = parent != null ? str(parent.get("phone")) : "";

        addNotificationInternal(
                str(req.get("tutorId")),
                "Request Accepted — Mobile Unlocked",
                parentName + " accepted your request for " + str(tuition.get("studentClass"))
                        + " in " + str(tuition.get("location")) + ". Mobile: " + parentPhone,
                "REQUEST_ACCEPTED",
                str(req.get("id")),
                false
        );

        for (Map<String, Object> other : requests) {
            if (!str(other.get("id")).equals(requestId)
                    && str(other.get("tuitionId")).equals(str(tuition.get("id")))
                    && "PENDING".equalsIgnoreCase(str(other.get("status")))) {
                other.put("status", "REJECTED");
                other.put("respondedAt", now);
                addNotificationInternal(
                        str(other.get("tutorId")),
                        "Tuition Matched",
                        "The " + str(tuition.get("studentClass")) + " tuition in " + str(tuition.get("location"))
                                + " has been matched with another tutor.",
                        "TUITION_MATCHED",
                        str(other.get("id")),
                        false
                );
            }
        }

        save();
        return enrichRequest(req, actor);
    }

    // --- Notifications ---

    public synchronized Map<String, Object> listNotifications(Map<String, Object> actor) {
        if (actor == null) throw new ApiException(401, "Authentication required");
        String actorId = str(actor.get("id"));
        List<Map<String, Object>> list = new ArrayList<Map<String, Object>>();
        int unread = 0;
        for (Map<String, Object> n : notifications) {
            if (actorId.equals(str(n.get("userId")))) {
                list.add(new LinkedHashMap<String, Object>(n));
                if (!Boolean.TRUE.equals(n.get("read"))) {
                    unread++;
                }
            }
        }
        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("notifications", list);
        res.put("unreadCount", unread);
        return res;
    }

    public synchronized Map<String, Object> markNotificationRead(Map<String, Object> actor, String notificationId) {
        if (actor == null) throw new ApiException(401, "Authentication required");
        Map<String, Object> n = findById(notifications, notificationId);
        if (n == null) throw new ApiException(404, "Notification not found");
        if (!str(actor.get("id")).equals(str(n.get("userId"))) && !"ADMIN".equals(str(actor.get("role")))) {
            throw new ApiException(403, "Forbidden");
        }
        n.put("read", Boolean.TRUE);
        save();
        return new LinkedHashMap<String, Object>(n);
    }

    public synchronized Map<String, Object> markAllNotificationsRead(Map<String, Object> actor) {
        if (actor == null) throw new ApiException(401, "Authentication required");
        String actorId = str(actor.get("id"));
        int updated = 0;
        for (Map<String, Object> n : notifications) {
            if (actorId.equals(str(n.get("userId"))) && !Boolean.TRUE.equals(n.get("read"))) {
                n.put("read", Boolean.TRUE);
                updated++;
            }
        }
        save();
        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("updated", updated);
        return res;
    }

    // --- Admin Dashboard (Free Platform Oversight) ---

    public synchronized Map<String, Object> getAdminOverview(Map<String, Object> actor) {
        requireRole(actor, "ADMIN");

        int totalParents = 0;
        int totalTutors = 0;
        int activeTutors = 0;

        List<Map<String, Object>> tutorList = new ArrayList<Map<String, Object>>();
        List<Map<String, Object>> parentList = new ArrayList<Map<String, Object>>();

        for (Map<String, Object> u : users) {
            String role = str(u.get("role"));
            if ("USER".equals(role)) {
                totalParents++;
                parentList.add(sanitizeUser(u, true));
            } else if ("TUTOR".equals(role)) {
                totalTutors++;
                if (!Boolean.FALSE.equals(u.get("active"))) {
                    activeTutors++;
                }
                tutorList.add(sanitizeUser(u, true));
            }
        }

        int openTuitions = 0;
        int matchedTuitions = 0;
        int closedTuitions = 0;
        List<Map<String, Object>> enrichedTuitions = new ArrayList<Map<String, Object>>();
        for (Map<String, Object> t : tuitions) {
            String st = str(t.get("status"));
            if ("OPEN".equalsIgnoreCase(st)) openTuitions++;
            else if ("MATCHED".equalsIgnoreCase(st)) matchedTuitions++;
            else closedTuitions++;
            enrichedTuitions.add(enrichTuition(t, actor));
        }

        int pendingRequests = 0;
        int acceptedRequests = 0;
        int rejectedRequests = 0;
        List<Map<String, Object>> enrichedRequests = new ArrayList<Map<String, Object>>();
        for (Map<String, Object> r : requests) {
            String st = str(r.get("status"));
            if ("PENDING".equalsIgnoreCase(st)) pendingRequests++;
            else if ("ACCEPTED".equalsIgnoreCase(st)) acceptedRequests++;
            else rejectedRequests++;
            enrichedRequests.add(enrichRequest(r, actor));
        }

        Map<String, Object> stats = new LinkedHashMap<String, Object>();
        stats.put("totalParents", totalParents);
        stats.put("totalTutors", totalTutors);
        stats.put("activeTutors", activeTutors);
        stats.put("totalTuitions", tuitions.size());
        stats.put("openTuitions", openTuitions);
        stats.put("matchedTuitions", matchedTuitions);
        stats.put("closedTuitions", closedTuitions);
        stats.put("totalRequests", requests.size());
        stats.put("pendingRequests", pendingRequests);
        stats.put("acceptedRequests", acceptedRequests);
        stats.put("rejectedRequests", rejectedRequests);
        stats.put("totalNotifications", notifications.size());

        Map<String, Object> res = new LinkedHashMap<String, Object>();
        res.put("stats", stats);
        res.put("tutors", tutorList);
        res.put("parents", parentList);
        res.put("tuitions", enrichedTuitions);
        res.put("requests", enrichedRequests);
        return res;
    }

    public synchronized Map<String, Object> adminUpdateUserStatus(Map<String, Object> actor, String targetUserId, Map<String, Object> body) {
        requireRole(actor, "ADMIN");
        Map<String, Object> target = findById(users, targetUserId);
        if (target == null) {
            throw new ApiException(404, "User not found");
        }
        if ("ADMIN".equals(str(target.get("role")))) {
            throw new ApiException(400, "Cannot deactivate admin account");
        }
        boolean active = Boolean.TRUE.equals(body.get("active"));
        target.put("active", active);
        save();
        return sanitizeUser(target, true);
    }

    // --- Enrichment & Privacy Masking ---

    private Map<String, Object> enrichTuition(Map<String, Object> t, Map<String, Object> actor) {
        Map<String, Object> out = new LinkedHashMap<String, Object>(t);
        Map<String, Object> owner = findById(users, str(t.get("userId")));
        out.put("parentName", owner != null ? str(owner.get("name")) : "Parent");

        String actorId = actor != null ? str(actor.get("id")) : "";
        String actorRole = actor != null ? str(actor.get("role")) : "";
        boolean isOwner = actor != null && actorId.equals(str(t.get("userId")));
        boolean isAdmin = "ADMIN".equals(actorRole);
        boolean isAcceptedTutor = actor != null && actorId.equals(str(t.get("acceptedTutorId")));

        // Strictly enforce phone & exact address privacy until parent accepts the tutor's request
        if (isOwner || isAdmin || isAcceptedTutor) {
            out.put("parentPhone", owner != null ? str(owner.get("phone")) : "");
            out.put("contactUnlocked", Boolean.TRUE);
        } else {
            out.put("parentPhone", null);
            out.put("address", "Exact address unlocked after parent accepts your request");
            out.put("contactUnlocked", Boolean.FALSE);
        }

        int reqCount = 0;
        String myReqStatus = "";
        String myReqId = "";
        for (Map<String, Object> r : requests) {
            if (str(t.get("id")).equals(str(r.get("tuitionId")))) {
                reqCount++;
                if (actor != null && actorId.equals(str(r.get("tutorId")))) {
                    myReqStatus = str(r.get("status"));
                    myReqId = str(r.get("id"));
                }
            }
        }
        out.put("requestCount", reqCount);
        out.put("myRequestStatus", myReqStatus);
        out.put("myRequestId", myReqId);
        return out;
    }

    private Map<String, Object> enrichRequest(Map<String, Object> r, Map<String, Object> actor) {
        Map<String, Object> out = new LinkedHashMap<String, Object>(r);
        Map<String, Object> tutor = findById(users, str(r.get("tutorId")));
        Map<String, Object> parent = findById(users, str(r.get("userId")));
        Map<String, Object> tuition = findById(tuitions, str(r.get("tuitionId")));

        boolean accepted = "ACCEPTED".equalsIgnoreCase(str(r.get("status")));
        boolean isAdmin = actor != null && "ADMIN".equals(str(actor.get("role")));

        if (tutor != null) {
            out.put("tutorName", str(tutor.get("name")));
            out.put("tutorQualifications", str(tutor.get("qualifications")));
            out.put("tutorSubjects", tutor.get("subjects"));
            out.put("tutorExperienceYears", tutor.get("experienceYears"));
            out.put("tutorBio", str(tutor.get("bio")));
            out.put("tutorTravelLocations", tutor.get("travelLocations"));
            out.put("tutorLocation", str(tutor.get("location")));
            if (accepted || isAdmin) {
                out.put("tutorPhone", str(tutor.get("phone")));
                out.put("tutorEmail", str(tutor.get("email")));
            } else {
                out.put("tutorPhone", null);
                out.put("tutorEmail", null);
            }
        }

        if (parent != null) {
            out.put("parentName", str(parent.get("name")));
            out.put("parentLocation", str(parent.get("location")));
            if (accepted || isAdmin) {
                out.put("parentPhone", str(parent.get("phone")));
                out.put("parentEmail", str(parent.get("email")));
                out.put("parentAddress", tuition != null && !str(tuition.get("address")).isEmpty()
                        ? str(tuition.get("address"))
                        : str(parent.get("address")));
            } else {
                out.put("parentPhone", null);
                out.put("parentEmail", null);
                out.put("parentAddress", null);
            }
        }

        if (tuition != null) {
            out.put("studentName", str(tuition.get("studentName")));
            out.put("studentClass", str(tuition.get("studentClass")));
            out.put("subjects", tuition.get("subjects"));
            out.put("monthlySalary", tuition.get("monthlySalary"));
            out.put("tuitionLocation", str(tuition.get("location")));
            out.put("tuitionCity", str(tuition.get("city")));
            out.put("preferredTime", str(tuition.get("preferredTime")));
            out.put("mode", str(tuition.get("mode")));
            out.put("tuitionStatus", str(tuition.get("status")));
        }

        out.put("contactUnlocked", accepted);
        return out;
    }

    public Map<String, Object> sanitizeUser(Map<String, Object> user, boolean includeContact) {
        Map<String, Object> out = new LinkedHashMap<String, Object>(user);
        out.remove("passwordHash");
        if (!includeContact) {
            out.remove("phone");
            out.remove("email");
            out.remove("address");
        }
        return out;
    }

    // --- Helpers ---

    private void requireRole(Map<String, Object> actor, String... allowed) {
        if (actor == null) {
            throw new ApiException(401, "Authentication required");
        }
        String role = str(actor.get("role"));
        for (String a : allowed) {
            if (a.equalsIgnoreCase(role)) return;
        }
        throw new ApiException(403, "Forbidden for role: " + role);
    }

    private Map<String, Object> findUserByPhone(String phone) {
        for (Map<String, Object> u : users) {
            if (phone.equals(normalizePhone(str(u.get("phone"))))) {
                return u;
            }
        }
        return null;
    }

    private Map<String, Object> findById(List<Map<String, Object>> list, String id) {
        if (id == null || id.isEmpty()) return null;
        for (Map<String, Object> item : list) {
            if (id.equals(str(item.get("id")))) {
                return item;
            }
        }
        return null;
    }

    private static String normalizePhone(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.length() > 10 && digits.startsWith("91")) {
            digits = digits.substring(digits.length() - 10);
        }
        return digits;
    }

    private static String hashPassword(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(("tc_salt_" + raw).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @SuppressWarnings("unchecked")
    private static List<String> toStringList(Object val) {
        List<String> list = new ArrayList<String>();
        if (val instanceof List) {
            for (Object item : (List<Object>) val) {
                String s = str(item);
                if (!s.isEmpty()) list.add(s);
            }
        } else if (val instanceof String) {
            for (String part : ((String) val).split(",")) {
                String s = part.trim();
                if (!s.isEmpty()) list.add(s);
            }
        }
        return list;
    }

    private static Number asNumber(Object val) {
        if (val instanceof Number) return (Number) val;
        if (val instanceof String) {
            try {
                return Integer.parseInt(((String) val).trim());
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private static Number parseOptionalNumber(String val) {
        if (val == null || val.trim().isEmpty()) return null;
        try {
            return Integer.parseInt(val.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String str(Object val) {
        return val == null ? "" : String.valueOf(val).trim();
    }

    public static final class ApiException extends RuntimeException {
        public final int status;

        public ApiException(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    private static final class OtpChallenge {
        final String challengeId;
        final String userId;
        final String otp;
        final long expiresAtMs;
        boolean verified = false;
        String resetToken = "";

        OtpChallenge(String challengeId, String userId, String otp, long expiresAtMs) {
            this.challengeId = challengeId;
            this.userId = userId;
            this.otp = otp;
            this.expiresAtMs = expiresAtMs;
        }
    }
}
