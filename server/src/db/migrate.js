require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'attendance',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
});

async function migrate() {
    console.log('Running database migrations...');

    try {
        // Create tables
        await pool.query(`
      -- Users table (base authentication)
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      -- Classes table
      CREATE TABLE IF NOT EXISTS classes (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        year INTEGER NOT NULL,
        section VARCHAR(10),
        department VARCHAR(100),
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Subjects table
      CREATE TABLE IF NOT EXISTS subjects (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(20) UNIQUE NOT NULL,
        credits INTEGER DEFAULT 3,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Classrooms table with subnet mapping
      CREATE TABLE IF NOT EXISTS classrooms (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) NOT NULL,
        building VARCHAR(50),
        floor INTEGER,
        subnet_cidr VARCHAR(18),  -- e.g., "192.168.1.0/24"
        capacity INTEGER,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      -- Students table
      CREATE TABLE IF NOT EXISTS students (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        class_id INTEGER REFERENCES classes(id),
        roll_number VARCHAR(20) NOT NULL,
        name VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Teachers table
      CREATE TABLE IF NOT EXISTS teachers (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        employee_id VARCHAR(20),
        name VARCHAR(100) NOT NULL,
        department VARCHAR(100),
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Timetable entries table
      CREATE TABLE IF NOT EXISTS timetable_entries (
        id SERIAL PRIMARY KEY,
        class_id INTEGER REFERENCES classes(id) NOT NULL,
        subject_id INTEGER REFERENCES subjects(id) NOT NULL,
        teacher_id INTEGER REFERENCES teachers(id) NOT NULL,
        classroom_id INTEGER REFERENCES classrooms(id) NOT NULL,
        day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Attendance sessions table
      CREATE TABLE IF NOT EXISTS attendance_sessions (
        id SERIAL PRIMARY KEY,
        timetable_entry_id INTEGER REFERENCES timetable_entries(id) NOT NULL,
        teacher_id INTEGER REFERENCES teachers(id) NOT NULL,
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'closed')),
        expires_at TIMESTAMP NOT NULL,
        closed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Attendance records table
      CREATE TABLE IF NOT EXISTS attendance_records (
        id SERIAL PRIMARY KEY,
        session_id INTEGER REFERENCES attendance_sessions(id) NOT NULL,
        student_id INTEGER REFERENCES students(id) NOT NULL,
        marked_at TIMESTAMP DEFAULT NOW(),
        ip_address VARCHAR(45),
        biometric_confirmed BOOLEAN DEFAULT false,
        UNIQUE(session_id, student_id)
      );

      -- One-time tokens table
      CREATE TABLE IF NOT EXISTS one_time_tokens (
        id SERIAL PRIMARY KEY,
        token VARCHAR(36) UNIQUE NOT NULL,
        session_id INTEGER REFERENCES attendance_sessions(id) NOT NULL,
        student_id INTEGER REFERENCES students(id) NOT NULL,
        client_ip VARCHAR(45),
        expires_at TIMESTAMP NOT NULL,
        used BOOLEAN DEFAULT false,
        used_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Refresh tokens table
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        token VARCHAR(500) NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Subnet validation logs (for security auditing)
      CREATE TABLE IF NOT EXISTS subnet_validation_logs (
        id SERIAL PRIMARY KEY,
        session_id INTEGER REFERENCES attendance_sessions(id),
        client_ip VARCHAR(45),
        expected_subnet VARCHAR(18),
        success BOOLEAN NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Create indexes for performance
      CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
      CREATE INDEX IF NOT EXISTS idx_students_user ON students(user_id);
      CREATE INDEX IF NOT EXISTS idx_teachers_user ON teachers(user_id);
      CREATE INDEX IF NOT EXISTS idx_timetable_class ON timetable_entries(class_id);
      CREATE INDEX IF NOT EXISTS idx_timetable_teacher ON timetable_entries(teacher_id);
      CREATE INDEX IF NOT EXISTS idx_timetable_day ON timetable_entries(day_of_week);
      CREATE INDEX IF NOT EXISTS idx_sessions_timetable ON attendance_sessions(timetable_entry_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_status ON attendance_sessions(status);
      CREATE INDEX IF NOT EXISTS idx_sessions_created ON attendance_sessions(created_at);
      CREATE INDEX IF NOT EXISTS idx_records_session ON attendance_records(session_id);
      CREATE INDEX IF NOT EXISTS idx_records_student ON attendance_records(student_id);
      CREATE INDEX IF NOT EXISTS idx_tokens_token ON one_time_tokens(token);
      CREATE INDEX IF NOT EXISTS idx_tokens_expires ON one_time_tokens(expires_at);
      CREATE INDEX IF NOT EXISTS idx_refresh_token ON refresh_tokens(token);
    `);

        console.log('Migration completed successfully!');
    } catch (error) {
        console.error('Migration failed:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

migrate();
