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
    console.log('='.repeat(60));

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // ============================================
        // MIGRATION TRACKING
        // ============================================
        console.log('[1/8] Creating migration tracking table...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id SERIAL PRIMARY KEY,
                version VARCHAR(50) NOT NULL UNIQUE,
                description TEXT,
                applied_at TIMESTAMP DEFAULT NOW()
            );
        `);

        // Check if Phase 3 already applied
        const existingMigration = await client.query(
            "SELECT id FROM schema_migrations WHERE version = 'phase3_v1'"
        );
        if (existingMigration.rows.length > 0) {
            console.log('Phase 3 migration already applied. Skipping.');
            await client.query('COMMIT');
            client.release();
            await pool.end();
            return;
        }

        // ============================================
        // IMMUTABLE ATTENDANCE LEDGER
        // ============================================
        console.log('[2/8] Enhancing attendance_records for immutable ledger...');
        await client.query(`
            ALTER TABLE attendance_records 
                ADD COLUMN IF NOT EXISTS record_hash VARCHAR(64),
                ADD COLUMN IF NOT EXISTS previous_hash VARCHAR(64),
                ADD COLUMN IF NOT EXISTS record_version INTEGER DEFAULT 1,
                ADD COLUMN IF NOT EXISTS confidence_score DECIMAL(5,3),
                ADD COLUMN IF NOT EXISTS confidence_breakdown JSONB,
                ADD COLUMN IF NOT EXISTS confidence_tier VARCHAR(20);
        `);

        // ============================================
        // ATTENDANCE CORRECTIONS (Append-only)
        // ============================================
        console.log('[3/8] Creating attendance corrections table...');
        await client.query(`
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
        `);

        // ============================================
        // STRUCTURED AUDIT LOG
        // ============================================
        console.log('[4/8] Creating audit log table...');
        await client.query(`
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
        `);

        // ============================================
        // DEMO SUBSYSTEM
        // ============================================
        console.log('[5/8] Creating demo subsystem tables...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS demo_sessions (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) NOT NULL,
                active_profile_id INTEGER,
                started_at TIMESTAMP DEFAULT NOW(),
                expires_at TIMESTAMP,
                is_active BOOLEAN DEFAULT true
            );
        `);

        // ============================================
        // TIMETABLE VERSIONING
        // ============================================
        console.log('[6/8] Adding timetable versioning support...');
        await client.query(`
            ALTER TABLE timetable_entries
                ADD COLUMN IF NOT EXISTS semester_id INTEGER REFERENCES semesters(id),
                ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
                ADD COLUMN IF NOT EXISTS effective_from DATE,
                ADD COLUMN IF NOT EXISTS effective_until DATE;

            ALTER TABLE attendance_sessions
                ADD COLUMN IF NOT EXISTS session_metadata JSONB,
                ADD COLUMN IF NOT EXISTS total_marked INTEGER DEFAULT 0;
        `);

        // ============================================
        // INDEXES
        // ============================================
        console.log('[7/8] Creating indexes...');
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_corrections_original ON attendance_corrections(original_record_id);
            CREATE INDEX IF NOT EXISTS idx_corrections_student ON attendance_corrections(student_id);
            CREATE INDEX IF NOT EXISTS idx_corrections_session ON attendance_corrections(session_id);
            CREATE INDEX IF NOT EXISTS idx_corrections_status ON attendance_corrections(approval_status);
            CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);
            CREATE INDEX IF NOT EXISTS idx_audit_log_user ON audit_log(user_id);
            CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
            CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log(action);
            CREATE INDEX IF NOT EXISTS idx_demo_sessions_user ON demo_sessions(user_id, is_active);
            CREATE INDEX IF NOT EXISTS idx_records_hash ON attendance_records(record_hash);
            CREATE INDEX IF NOT EXISTS idx_records_confidence ON attendance_records(confidence_tier);
            CREATE INDEX IF NOT EXISTS idx_timetable_semester ON timetable_entries(semester_id);
            CREATE INDEX IF NOT EXISTS idx_timetable_active ON timetable_entries(is_active);
        `);

        // Record migration
        await client.query(`
            INSERT INTO schema_migrations (version, description)
            VALUES ('phase3_v1', 'Phase 3: Immutable ledger, confidence scoring, audit log, demo subsystem, timetable versioning')
        `);

        await client.query('COMMIT');

        console.log('='.repeat(60));
        console.log('Phase 3 migration completed successfully!');
        console.log('='.repeat(60));
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Migration failed:', error);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate();
