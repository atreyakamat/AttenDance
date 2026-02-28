/**
 * Global setup for integration tests.
 * Runs once before all test suites.
 */
const { Pool } = require('pg');

module.exports = async function globalSetup() {
    const pool = new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT) || 5432,
        database: process.env.DB_NAME || 'attendance_test',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
    });

    try {
        // Verify database connectivity
        const result = await pool.query('SELECT NOW()');
        console.log(`\n✓ Test database connected at ${result.rows[0].now}`);
    } catch (error) {
        console.error('\n✗ Failed to connect to test database. Ensure attendance_test DB exists.');
        console.error('  Run: CREATE DATABASE attendance_test;');
        throw error;
    } finally {
        await pool.end();
    }
};
