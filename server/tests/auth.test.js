/**
 * Integration Tests: Authentication & Token Flow
 * 
 * Tests JWT auth, refresh tokens, and role-based access.
 */
const request = require('supertest');
const { getPool, closePool, resetDatabase, seedTestData, generateTestToken } = require('./helpers');

// We need to set up the app for HTTP testing
let app;

beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DB_NAME = process.env.DB_NAME || 'attendance_test';
    process.env.JWT_SECRET = 'test-jwt-secret-key-not-for-production';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-not-for-production';

    await resetDatabase();
    await seedTestData();

    // Import app after DB is set up
    app = require('../src/app');
});

afterAll(async () => {
    await closePool();
});

describe('Authentication', () => {
    describe('POST /api/auth/login', () => {
        it('should login with valid credentials', async () => {
            const res = await request(app)
                .post('/api/auth/login')
                .send({ email: 'admin@test.edu', password: 'password123' });

            expect(res.status).toBe(200);
            expect(res.body).toHaveProperty('accessToken');
            expect(res.body).toHaveProperty('refreshToken');
            expect(res.body.user).toHaveProperty('role', 'admin');
        });

        it('should reject invalid password', async () => {
            const res = await request(app)
                .post('/api/auth/login')
                .send({ email: 'admin@test.edu', password: 'wrongpassword' });

            expect(res.status).toBe(401);
        });

        it('should reject non-existent user', async () => {
            const res = await request(app)
                .post('/api/auth/login')
                .send({ email: 'nobody@test.edu', password: 'password123' });

            expect(res.status).toBe(401);
        });
    });

    describe('Role-based access', () => {
        it('should allow admin access to admin endpoints', async () => {
            const token = generateTestToken(1, 'admin');
            const res = await request(app)
                .get('/api/admin/dashboard')
                .set('Authorization', `Bearer ${token}`);

            expect(res.status).toBe(200);
        });

        it('should deny student access to admin endpoints', async () => {
            const token = generateTestToken(3, 'student');
            const res = await request(app)
                .get('/api/admin/dashboard')
                .set('Authorization', `Bearer ${token}`);

            expect(res.status).toBe(403);
        });

        it('should deny unauthenticated access', async () => {
            const res = await request(app)
                .get('/api/admin/dashboard');

            expect(res.status).toBe(401);
        });

        it('should deny access with invalid token', async () => {
            const res = await request(app)
                .get('/api/admin/dashboard')
                .set('Authorization', 'Bearer invalid-token-here');

            expect(res.status).toBe(401);
        });
    });
});

describe('Health Check', () => {
    it('should return healthy status', async () => {
        const res = await request(app).get('/api/health');

        expect(res.status).toBe(200);
        expect(res.body).toHaveProperty('status', 'ok');
        expect(res.body).toHaveProperty('version');
    });
});
