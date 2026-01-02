# AttenDance - College Attendance System

A production-grade college attendance system that eliminates proxy attendance using Wi-Fi subnet validation and time-bound sessions.

## Features

- **90-second Time-bound Sessions**: Teachers start attendance sessions that auto-expire
- **Wi-Fi Subnet Validation**: Students must be on the classroom's Wi-Fi subnet
- **One-time Tokens**: Secure, non-reusable tokens for attendance marking
- **Role-based Access**: Student, Teacher, and Admin dashboards
- **Real Authentication**: JWT-based with password hashing (bcrypt)

## Prerequisites

- Node.js 18+
- PostgreSQL 15+ (port 5435)

## Quick Start

### 1. Database Setup

Create the database in PostgreSQL:
```sql
CREATE DATABASE attendance;
```

### 2. Backend Setup

```bash
cd server

# Copy environment file
copy .env.example .env

# Install dependencies
npm install

# Run migrations
npm run migrate

# Seed test data
npm run seed

# Start server
npm run dev
```

### 3. Frontend Setup

```bash
cd client

# Install dependencies
npm install

# Start dev server
npm run dev
```

### 4. Access the Application

Open http://localhost:5173

## Test Accounts

Password for all accounts: `password123`

| Role    | Email                     | Name              |
|---------|---------------------------|-------------------|
| Admin   | admin@college.edu         | Administrator     |
| Teacher | prof.sharma@college.edu   | Dr. Anita Sharma  |
| Teacher | prof.kumar@college.edu    | Prof. Rajesh Kumar|
| Student | student1@college.edu      | Aakash Singh      |
| Student | student6@college.edu      | Anjali Nair       |

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login
- `POST /api/auth/logout` - Logout
- `POST /api/auth/refresh` - Refresh token
- `GET /api/auth/me` - Current user

### Student
- `GET /api/student/dashboard` - Dashboard with subjects and attendance
- `POST /api/student/request-token` - Request one-time attendance token
- `POST /api/student/mark-attendance` - Mark attendance with token

### Teacher
- `GET /api/teacher/today-classes` - Today's schedule
- `POST /api/teacher/start-session` - Start 90-second session
- `GET /api/teacher/session-status/:id` - Check session status

### Admin
- `GET /api/admin/dashboard` - System statistics
- `GET /api/admin/classrooms` - List classrooms with subnets
- `PUT /api/admin/classrooms/:id/subnet` - Update subnet mapping
- `GET /api/admin/attendance-logs` - View attendance records

## Architecture

```
server/
├── src/
│   ├── config/database.js       # PostgreSQL connection
│   ├── controllers/             # Route handlers
│   ├── middleware/              # Auth, roles, subnet validation
│   ├── routes/                  # API routes
│   ├── services/                # Session & token logic
│   └── utils/cidr.js            # CIDR matching
│
client/
├── src/
│   ├── contexts/AuthContext.jsx # Auth state
│   ├── pages/                   # Dashboard components
│   └── services/api.js          # Axios client
```

## Security Features

1. **Server-side Validation**: All time limits and subnet checks are on the server
2. **Token Binding**: One-time tokens are bound to session, student, and IP
3. **Immediate Invalidation**: Tokens are marked used immediately upon consumption
4. **CIDR Matching**: Proper subnet validation using bitwise operations
5. **Audit Logging**: Failed subnet validations are logged for review

## Testing the System

1. Login as a teacher (prof.sharma@college.edu)
2. If today matches a scheduled class day, click "Start Attendance Session"
3. In another browser, login as a student (student1@college.edu)
4. When on the correct subnet, the "Mark Attendance" button appears
5. Click to mark attendance within 90 seconds
6. View logs in admin panel (admin@college.edu)

## Subnet Configuration

Update classroom subnets in the Admin panel or directly:

```sql
UPDATE classrooms SET subnet_cidr = '192.168.1.0/24' WHERE name = 'Room 101';
```

For local testing, you can set `subnet_cidr = NULL` to bypass validation.
