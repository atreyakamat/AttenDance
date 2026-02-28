/**
 * Test Helpers - shared utilities for integration tests
 */
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const TEST_DB_CONFIG = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'attendance_test',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
};

const JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-not-for-production';

let pool;

function getPool() {
    if (!pool) {
        pool = new Pool(TEST_DB_CONFIG);
    }
    return pool;
}

async function closePool() {
    if (pool) {
        await pool.end();
        pool = null;
    }
}

/**
 * Reset the database to a clean state with required tables.
 */
async function resetDatabase() {
    const p = getPool();
    const client = await p.connect();
    try {
        await client.query('BEGIN');

        // Drop and recreate tables in correct order
        const tables = [
            'attendance_corrections', 'audit_log', 'demo_sessions',
            'one_time_tokens', 'attendance_records',
            'attendance_sessions', 'session_locks', 'cancelled_sessions',
            'timetable_overrides', 'timetable_entries', 'holidays',
            'refresh_tokens', 'students', 'teachers', 'classrooms',
            'subjects', 'classes', 'semesters', 'schema_migrations', 'users',
        ];

        for (const table of tables) {
            await client.query(`DROP TABLE IF EXISTS ${table} CASCADE`);
        }

        // Run base schema creation
        await client.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                email VARCHAR(255) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'teacher', 'student')),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS classes (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                year INTEGER NOT NULL,
                section VARCHAR(10) NOT NULL,
                department VARCHAR(100) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS subjects (
                id SERIAL PRIMARY KEY,
                name VARCHAR(200) NOT NULL,
                code VARCHAR(20) UNIQUE NOT NULL,
                credits INTEGER DEFAULT 3,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS classrooms (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                building VARCHAR(100),
                floor INTEGER,
                capacity INTEGER DEFAULT 60,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS semesters (
                id SERIAL PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                is_active BOOLEAN DEFAULT false,
                minimum_attendance_percent INTEGER DEFAULT 75,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS teachers (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                employee_id VARCHAR(50) UNIQUE NOT NULL,
                name VARCHAR(200) NOT NULL,
                department VARCHAR(100) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS students (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                class_id INTEGER REFERENCES classes(id),
                roll_number VARCHAR(50) UNIQUE NOT NULL,
                name VARCHAR(200) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS timetable_entries (
                id SERIAL PRIMARY KEY,
                class_id INTEGER REFERENCES classes(id),
                subject_id INTEGER REFERENCES subjects(id),
                teacher_id INTEGER REFERENCES teachers(id),
                classroom_id INTEGER REFERENCES classrooms(id),
                day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
                start_time TIME NOT NULL,
                end_time TIME NOT NULL,
                semester_id INTEGER REFERENCES semesters(id),
                is_active BOOLEAN DEFAULT true,
                effective_from DATE,
                effective_until DATE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS attendance_sessions (
                id SERIAL PRIMARY KEY,
                timetable_entry_id INTEGER REFERENCES timetable_entries(id),
                teacher_id INTEGER REFERENCES teachers(id),
                session_date DATE NOT NULL,
                status VARCHAR(20) DEFAULT 'active',
                expires_at TIMESTAMP NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                session_metadata JSONB DEFAULT '{}',
                total_marked INTEGER DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS attendance_records (
                id SERIAL PRIMARY KEY,
                session_id INTEGER REFERENCES attendance_sessions(id),
                student_id INTEGER REFERENCES students(id),
                status VARCHAR(20) DEFAULT 'present',
                marked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                ip_address VARCHAR(45),
                biometric_confirmed BOOLEAN DEFAULT false,
                record_hash VARCHAR(64),
                previous_hash VARCHAR(64),
                record_version INTEGER DEFAULT 1,
                confidence_score NUMERIC(5,4),
                confidence_breakdown JSONB,
                confidence_tier VARCHAR(20) DEFAULT 'medium',
                UNIQUE(session_id, student_id)
            );

            CREATE TABLE IF NOT EXISTS one_time_tokens (
                id SERIAL PRIMARY KEY,
                token VARCHAR(64) UNIQUE NOT NULL,
                session_id INTEGER REFERENCES attendance_sessions(id) NOT NULL,
                student_id INTEGER REFERENCES students(id),
                client_ip VARCHAR(45),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                expires_at TIMESTAMP NOT NULL,
                used BOOLEAN DEFAULT false,
                used_by INTEGER REFERENCES students(id),
                used_at TIMESTAMP,
                ip_address VARCHAR(45)
            );

            CREATE TABLE IF NOT EXISTS refresh_tokens (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                token VARCHAR(500) NOT NULL,
                expires_at TIMESTAMP NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS attendance_corrections (
                id SERIAL PRIMARY KEY,
                original_record_id INTEGER REFERENCES attendance_records(id),
                session_id INTEGER REFERENCES attendance_sessions(id),
                student_id INTEGER REFERENCES students(id) NOT NULL,
                correction_type VARCHAR(20) NOT NULL CHECK (correction_type IN ('add', 'remove', 'excuse')),
                reason TEXT NOT NULL,
                corrected_by INTEGER REFERENCES users(id) NOT NULL,
                approved_by INTEGER REFERENCES users(id),
                approval_status VARCHAR(20) DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
                effective_status VARCHAR(20) NOT NULL CHECK (effective_status IN ('present', 'absent', 'excused')),
                metadata JSONB,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                approved_at TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS audit_log (
                id SERIAL PRIMARY KEY,
                action VARCHAR(100) NOT NULL,
                entity_type VARCHAR(50),
                entity_id INTEGER,
                user_id INTEGER,
                ip_address VARCHAR(45),
                user_agent TEXT,
                details JSONB DEFAULT '{}',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Seed minimal test data: 1 admin, 1 teacher, 1 class, 1 subject, 1 classroom, 2 students
 */
async function seedTestData() {
    const p = getPool();
    const passwordHash = await bcrypt.hash('password123', 10);

    // Admin (id=1)
    await p.query(`INSERT INTO users (email, password_hash, role) VALUES ('admin@test.edu', $1, 'admin')`, [passwordHash]);
    // Teacher user (id=2)
    await p.query(`INSERT INTO users (email, password_hash, role) VALUES ('teacher@test.edu', $1, 'teacher')`, [passwordHash]);
    // Student users (id=3, id=4)
    await p.query(`INSERT INTO users (email, password_hash, role) VALUES ('student1@test.edu', $1, 'student')`, [passwordHash]);
    await p.query(`INSERT INTO users (email, password_hash, role) VALUES ('student2@test.edu', $1, 'student')`, [passwordHash]);

    // Class
    await p.query(`INSERT INTO classes (name, year, section, department) VALUES ('TEST-A', 2, 'A', 'Testing')`);

    // Subject
    await p.query(`INSERT INTO subjects (name, code, credits) VALUES ('Test Subject', 'TS101', 3)`);

    // Classroom
    await p.query(`INSERT INTO classrooms (name, building, floor, capacity) VALUES ('Test Room', 'Test Building', 1, 40)`);

    // Semester
    await p.query(`INSERT INTO semesters (name, start_date, end_date, is_active, minimum_attendance_percent) VALUES ('Test Semester', '2026-01-01', '2026-06-30', true, 75)`);

    // Teacher profile
    await p.query(`INSERT INTO teachers (user_id, employee_id, name, department) VALUES (2, 'TEMP001', 'Test Teacher', 'Testing')`);

    // Student profiles
    await p.query(`INSERT INTO students (user_id, class_id, roll_number, name) VALUES (3, 1, 'TEST001', 'Student One')`);
    await p.query(`INSERT INTO students (user_id, class_id, roll_number, name) VALUES (4, 1, 'TEST002', 'Student Two')`);

    // Timetable entry (Monday 09:00-10:00)
    await p.query(`
        INSERT INTO timetable_entries (class_id, subject_id, teacher_id, classroom_id, day_of_week, start_time, end_time, semester_id, is_active)
        VALUES (1, 1, 1, 1, 1, '09:00', '10:00', 1, true)
    `);

    return {
        adminId: 1,
        teacherUserId: 2,
        teacherId: 1,
        studentUserIds: [3, 4],
        studentIds: [1, 2],
        classId: 1,
        subjectId: 1,
        classroomId: 1,
        timetableEntryId: 1,
    };
}

/**
 * Generate a JWT token for testing.
 */
function generateTestToken(userId, role) {
    return jwt.sign(
        { id: userId, role },
        JWT_SECRET,
        { expiresIn: '1h' }
    );
}

/**
 * Create an attendance session directly in the DB for testing.
 */
async function createTestSession(timetableEntryId, teacherId, overrides = {}) {
    const p = getPool();
    const sessionDate = overrides.sessionDate || new Date().toISOString().split('T')[0];
    const expiresAt = overrides.expiresAt || new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const status = overrides.status || 'active';

    const result = await p.query(
        `INSERT INTO attendance_sessions (timetable_entry_id, teacher_id, session_date, status, expires_at, session_metadata, total_marked)
         VALUES ($1, $2, $3, $4, $5, '{}', 0) RETURNING *`,
        [timetableEntryId, teacherId, sessionDate, status, expiresAt]
    );
    return result.rows[0];
}

/**
 * Create a one-time token for testing.
 */
async function createTestToken(sessionId, overrides = {}) {
    const p = getPool();
    const crypto = require('crypto');
    const token = overrides.token || crypto.randomBytes(32).toString('hex');
    const expiresAt = overrides.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const result = await p.query(
        `INSERT INTO one_time_tokens (session_id, token, expires_at) VALUES ($1, $2, $3) RETURNING *`,
        [sessionId, token, expiresAt]
    );
    return result.rows[0];
}

/**
 * Create an attendance record directly for testing.
 */
async function createTestRecord(sessionId, studentId, overrides = {}) {
    const p = getPool();
    const status = overrides.status || 'present';
    const ipAddress = overrides.ipAddress || '192.168.1.100';
    const confidenceScore = overrides.confidenceScore || 0.85;
    const confidenceTier = overrides.confidenceTier || 'high';

    const result = await p.query(
        `INSERT INTO attendance_records (session_id, student_id, status, ip_address, confidence_score, confidence_tier, confidence_breakdown, record_version)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 1) RETURNING *`,
        [sessionId, studentId, status, ipAddress, confidenceScore, confidenceTier,
         JSON.stringify({ timing: 0.9, session: 0.8 })]
    );
    return result.rows[0];
}

module.exports = {
    getPool,
    closePool,
    resetDatabase,
    seedTestData,
    generateTestToken,
    createTestSession,
    createTestToken,
    createTestRecord,
    JWT_SECRET,
};
