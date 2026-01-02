require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'attendance',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
});

async function migrate() {
    console.log('Running Phase 3 migrations...');

    try {
        await pool.query(`
      -- ============================================
      -- ATTENDANCE LEDGER (Immutable Records)
      -- ============================================
      
      -- Add audit metadata to attendance_records
      ALTER TABLE attendance_records 
        ADD COLUMN IF NOT EXISTS record_hash VARCHAR(64),
        ADD COLUMN IF NOT EXISTS previous_hash VARCHAR(64),
        ADD COLUMN IF NOT EXISTS record_version INTEGER DEFAULT 1;
      
      -- Attendance corrections (append-only, never modify original)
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
        created_at TIMESTAMP DEFAULT NOW(),
        approved_at TIMESTAMP
      );
      
      -- Full audit log for all sensitive operations
      CREATE TABLE IF NOT EXISTS audit_log (
        id SERIAL PRIMARY KEY,
        action VARCHAR(50) NOT NULL,
        entity_type VARCHAR(50) NOT NULL,
        entity_id INTEGER,
        user_id INTEGER REFERENCES users(id),
        ip_address VARCHAR(45),
        user_agent TEXT,
        details JSONB,
        created_at TIMESTAMP DEFAULT NOW()
      );
      
      -- ============================================
      -- DEMO SUBSYSTEM
      -- ============================================
      
      -- Demo subnet profiles for simulation
      CREATE TABLE IF NOT EXISTS demo_subnet_profiles (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) NOT NULL UNIQUE,
        display_name VARCHAR(100) NOT NULL,
        cidr VARCHAR(18) NOT NULL,
        description TEXT,
        icon VARCHAR(10),
        is_valid_classroom BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW()
      );
      
      -- Demo sessions to track demo state
      CREATE TABLE IF NOT EXISTS demo_sessions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) NOT NULL,
        active_profile_id INTEGER REFERENCES demo_subnet_profiles(id),
        started_at TIMESTAMP DEFAULT NOW(),
        expires_at TIMESTAMP,
        is_active BOOLEAN DEFAULT true
      );
      
      -- Insert default demo subnet profiles
      INSERT INTO demo_subnet_profiles (name, display_name, cidr, description, icon, is_valid_classroom)
      VALUES 
        ('classroom_101', 'Room 101 (CSE Lab)', '192.168.1.0/24', 'Computer Science Lab - Valid for CSE classes', '🏫', true),
        ('classroom_202', 'Room 202 (EE Lab)', '192.168.2.0/24', 'Electronics Lab - Valid for EE classes', '🏫', true),
        ('library', 'Central Library', '10.0.50.0/24', 'Library network - NOT valid for attendance', '📚', false),
        ('hostel', 'Student Hostel', '172.16.0.0/16', 'Hostel WiFi - NOT valid for attendance', '🏠', false),
        ('cafeteria', 'Cafeteria', '192.168.100.0/24', 'Cafeteria network - NOT valid for attendance', '🍽️', false),
        ('outside', 'Outside Campus', '0.0.0.0/0', 'External network - NOT valid for attendance', '🌍', false)
      ON CONFLICT (name) DO NOTHING;
      
      -- ============================================
      -- INDEXES
      -- ============================================
      CREATE INDEX IF NOT EXISTS idx_corrections_original ON attendance_corrections(original_record_id);
      CREATE INDEX IF NOT EXISTS idx_corrections_student ON attendance_corrections(student_id);
      CREATE INDEX IF NOT EXISTS idx_corrections_session ON attendance_corrections(session_id);
      CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);
      CREATE INDEX IF NOT EXISTS idx_audit_log_user ON audit_log(user_id);
      CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
      CREATE INDEX IF NOT EXISTS idx_demo_sessions_user ON demo_sessions(user_id, is_active);
    `);

        console.log('Phase 3 migration completed successfully!');
    } catch (error) {
        console.error('Migration failed:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

migrate();
