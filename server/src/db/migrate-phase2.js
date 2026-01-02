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
  console.log('Running Phase 2 migrations...');

  try {
    await pool.query(`
      -- Semester configuration table
      CREATE TABLE IF NOT EXISTS semesters (
        id SERIAL PRIMARY KEY,
        name VARCHAR(50) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        is_active BOOLEAN DEFAULT false,
        minimum_attendance_percent INTEGER DEFAULT 75,
        created_at TIMESTAMP DEFAULT NOW()
      );

      -- Holidays table
      CREATE TABLE IF NOT EXISTS holidays (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        name VARCHAR(100) NOT NULL,
        applies_to VARCHAR(20) DEFAULT 'all', -- 'all', 'department', 'class'
        department VARCHAR(100),
        class_id INTEGER REFERENCES classes(id),
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(date, applies_to, department, class_id)
      );

      -- Cancelled sessions table
      CREATE TABLE IF NOT EXISTS cancelled_sessions (
        id SERIAL PRIMARY KEY,
        timetable_entry_id INTEGER REFERENCES timetable_entries(id) NOT NULL,
        date DATE NOT NULL,
        reason VARCHAR(255),
        cancelled_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(timetable_entry_id, date)
      );

      -- Timetable overrides (room changes, time changes)
      CREATE TABLE IF NOT EXISTS timetable_overrides (
        id SERIAL PRIMARY KEY,
        timetable_entry_id INTEGER REFERENCES timetable_entries(id) NOT NULL,
        date DATE NOT NULL,
        new_classroom_id INTEGER REFERENCES classrooms(id),
        new_start_time TIME,
        new_end_time TIME,
        reason VARCHAR(255),
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(timetable_entry_id, date)
      );

      -- Note: unique_session_per_day constraint is already enforced by application logic
      -- PostgreSQL doesn't support unique constraints on expressions without creating a separate column

      -- Session creation lock table (for advisory locking reference)
      CREATE TABLE IF NOT EXISTS session_locks (
        id SERIAL PRIMARY KEY,
        timetable_entry_id INTEGER NOT NULL,
        locked_at TIMESTAMP DEFAULT NOW(),
        released_at TIMESTAMP
      );

      -- Indexes for performance
      CREATE INDEX IF NOT EXISTS idx_holidays_date ON holidays(date);
      CREATE INDEX IF NOT EXISTS idx_cancelled_sessions_date ON cancelled_sessions(date);
      CREATE INDEX IF NOT EXISTS idx_cancelled_sessions_entry ON cancelled_sessions(timetable_entry_id);
      CREATE INDEX IF NOT EXISTS idx_timetable_overrides_date ON timetable_overrides(date);
      CREATE INDEX IF NOT EXISTS idx_semesters_active ON semesters(is_active);
    `);

    console.log('Phase 2 migration completed successfully!');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

migrate();
