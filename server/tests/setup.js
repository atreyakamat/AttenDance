/**
 * Test setup - runs before each test file.
 * Sets test environment variables.
 */
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.DB_NAME || 'attendance_test';
process.env.JWT_SECRET = 'test-jwt-secret-key-not-for-production';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-not-for-production';
process.env.DEMO_MODE = 'false';

// Silence console in tests unless DEBUG is set
if (!process.env.DEBUG) {
    global.originalConsole = { ...console };
    console.log = jest.fn();
    console.info = jest.fn();
}

afterAll(() => {
    if (global.originalConsole) {
        Object.assign(console, global.originalConsole);
    }
});
