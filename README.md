# Tuition Connect

A 3-portal Home Tuition Discovery web application (zero fees, zero commissions) built with a zero-dependency Java HTTP backend and a responsive web frontend, with persistent JSON storage (`data/db.json`).

## Features & 3 Portals

### 1. Parent / Student Portal
- Registration, login with **Show / Hide Password** toggle, **Forgot Password via 6-digit OTP verification**, and full **Profile Management** (name, mobile, email, location, city, private address).
- Post tuition requirements: student name, class, subjects, monthly salary, location/city, timings, mode, and private address.
- Real-time **Notifications** when tutors send requests.
- **Accept or Reject** tutor requests — parent mobile number & exact address stay hidden until accepted, then unblock for direct communication.

### 2. Tutor Portal
- Registration, login with **Show / Hide Password** toggle, **Forgot Password via 6-digit OTP verification**, and **Profile & Travel Areas Management** (qualifications, subjects, experience, bio, travelable locations).
- **Travel Location Search**: Enter one or more locations you can travel to (e.g., `Madhapur, Kondapur`) to view all matching open tuitions, with optional subject and salary filters.
- Send requests directly to parents.
- **Notifications** when parents accept or decline requests, and automatic **Phone Number Unblocking** upon acceptance.

### 3. Private Admin Portal (`/admin`)
- Hidden from the public home page (`/`), accessible only at `http://localhost:8080/admin` using the administrator credentials.
- Live KPI overview: Parents, Tutors, Open/Matched/Closed Tuitions, Requests & Connections, and Notifications.
- Manage tuitions (Open / Close), activate or deactivate user/tutor accounts, and audit connection logs.

## Running the Application

Double-click `start.bat` or run from PowerShell/CMD:

```powershell
javac -encoding UTF-8 -d out src\JsonUtil.java src\Database.java src\Main.java
java -cp out Main 8080
```

Then open [http://localhost:8080](http://localhost:8080).

## Demo Credentials (Pre-seeded)
- **Parent / Student:** `9876543210` / `password123`
- **Tutor:** `9123456780` / `password123` (or `9123456781` / `password123`)
- **Admin:** `9000000000` / `admin123`
