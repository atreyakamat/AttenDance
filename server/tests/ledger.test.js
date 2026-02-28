/**
 * Integration Tests: Immutable Ledger Service
 * 
 * Tests hash chain integrity, ledger entries, and correction workflow.
 */
const { getPool, closePool, resetDatabase, seedTestData, createTestSession, createTestRecord } = require('./helpers');

// Mock the audit service to prevent DB calls during unit-level tests
jest.mock('../src/services/auditService', () => ({
    logAttendanceEvent: jest.fn(),
    logCorrectionEvent: jest.fn(),
    logSecurityEvent: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
}));

const ledgerService = require('../src/services/ledgerService');

describe('Ledger Service', () => {
    let testData;
    let session;

    beforeAll(async () => {
        await resetDatabase();
        testData = await seedTestData();
    });

    afterAll(async () => {
        await closePool();
    });

    beforeEach(async () => {
        // Clean records and sessions between tests
        const pool = getPool();
        await pool.query('DELETE FROM attendance_corrections');
        await pool.query('DELETE FROM attendance_records');
        await pool.query('DELETE FROM attendance_sessions');

        session = await createTestSession(testData.timetableEntryId, testData.teacherId);
    });

    /**
     * Helper to create a ledger entry using a pool client (as the real API requires).
     */
    async function createEntry(sessionId, studentId, ipAddress = '192.168.1.100', opts = {}) {
        const pool = getPool();
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const entry = await ledgerService.createLedgerEntry(client, {
                sessionId,
                studentId,
                ipAddress,
                biometricConfirmed: false,
                confidenceScore: opts.confidenceScore || 0.85,
                confidenceBreakdown: opts.confidenceBreakdown || { timing: 0.9, session: 0.8 },
            });
            await client.query('COMMIT');
            return entry;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    describe('createLedgerEntry', () => {
        it('should create a record with a hash', async () => {
            const entry = await createEntry(session.id, testData.studentIds[0]);

            expect(entry).toBeDefined();
            expect(entry.record_hash).toBeDefined();
            expect(entry.record_hash).toHaveLength(64); // SHA-256 hex
            expect(entry.record_version).toBe(1);
            expect(entry.confidence_score).toBeDefined();
        });

        it('should build a hash chain across records in same session', async () => {
            const entry1 = await createEntry(session.id, testData.studentIds[0], '192.168.1.100');
            const entry2 = await createEntry(session.id, testData.studentIds[1], '192.168.1.101');

            // Verify the chain by checking the DB directly
            const pool = getPool();
            const records = await pool.query(
                `SELECT record_hash, previous_hash FROM attendance_records
                 WHERE session_id = $1 ORDER BY marked_at ASC`,
                [session.id]
            );

            expect(records.rows).toHaveLength(2);
            // First record's previous_hash should be the genesis hash
            expect(records.rows[0].previous_hash).toBe('0'.repeat(64));
            // Second record's previous_hash should be first record's hash
            expect(records.rows[1].previous_hash).toBe(records.rows[0].record_hash);
        });

        it('should handle ON CONFLICT for duplicate student in same session', async () => {
            const entry1 = await createEntry(session.id, testData.studentIds[0]);

            // The ON CONFLICT clause in createLedgerEntry does DO UPDATE SET marked_at,
            // so a second insert for the same student+session won't throw but will upsert.
            const entry2 = await createEntry(session.id, testData.studentIds[0]);

            // Both return the same record (upserted)
            expect(entry2.id).toBe(entry1.id);
        });
    });

    describe('verifySessionIntegrity', () => {
        it('should verify an intact hash chain', async () => {
            await createEntry(session.id, testData.studentIds[0]);
            await createEntry(session.id, testData.studentIds[1]);

            const integrity = await ledgerService.verifySessionIntegrity(session.id);
            expect(integrity.valid).toBe(true);
            expect(integrity.records).toBe(2);
        });

        it('should detect tampered records', async () => {
            await createEntry(session.id, testData.studentIds[0]);

            // Tamper with the record directly
            const pool = getPool();
            await pool.query(
                `UPDATE attendance_records SET record_hash = 'tampered_hash_value_not_valid_at_all_' || SUBSTRING(record_hash, 1, 27)
                 WHERE session_id = $1`,
                [session.id]
            );

            const integrity = await ledgerService.verifySessionIntegrity(session.id);
            expect(integrity.valid).toBe(false);
            expect(integrity.errors.length).toBeGreaterThan(0);
        });
    });

    describe('correction workflow', () => {
        it('should submit a correction request', async () => {
            const record = await createEntry(session.id, testData.studentIds[0]);

            const correction = await ledgerService.submitCorrection({
                originalRecordId: record.id,
                sessionId: session.id,
                studentId: testData.studentIds[0],
                correctionType: 'remove',
                reason: 'Student left early without permission',
                correctedBy: testData.teacherUserId,
                ipAddress: '127.0.0.1',
            });

            expect(correction).toBeDefined();
            expect(correction.approval_status).toBe('pending');
            expect(correction.correction_type).toBe('remove');
            expect(correction.effective_status).toBe('absent');
        });

        it('should approve a correction and update effective status', async () => {
            const record = await createEntry(session.id, testData.studentIds[0]);

            const correction = await ledgerService.submitCorrection({
                originalRecordId: record.id,
                sessionId: session.id,
                studentId: testData.studentIds[0],
                correctionType: 'remove',
                reason: 'Student left early',
                correctedBy: testData.teacherUserId,
                ipAddress: '127.0.0.1',
            });

            const processed = await ledgerService.processCorrection(
                correction.id,
                testData.adminId,
                true, // approved
                '127.0.0.1'
            );

            expect(processed.approval_status).toBe('approved');

            // Check effective status
            const effective = await ledgerService.getEffectiveStatus(session.id, testData.studentIds[0]);
            expect(effective.status).toBe('absent');
            expect(effective.source).toBe('correction');
        });

        it('should reject a correction and preserve original status', async () => {
            const record = await createEntry(session.id, testData.studentIds[0]);

            const correction = await ledgerService.submitCorrection({
                originalRecordId: record.id,
                sessionId: session.id,
                studentId: testData.studentIds[0],
                correctionType: 'remove',
                reason: 'Suspected proxy',
                correctedBy: testData.teacherUserId,
                ipAddress: '127.0.0.1',
            });

            await ledgerService.processCorrection(
                correction.id,
                testData.adminId,
                false, // rejected
                '127.0.0.1'
            );

            const effective = await ledgerService.getEffectiveStatus(session.id, testData.studentIds[0]);
            expect(effective.status).toBe('present');
            expect(effective.source).toBe('original');
        });

        it('should return record history with corrections', async () => {
            const record = await createEntry(session.id, testData.studentIds[0]);

            await ledgerService.submitCorrection({
                originalRecordId: record.id,
                sessionId: session.id,
                studentId: testData.studentIds[0],
                correctionType: 'remove',
                reason: 'Test correction',
                correctedBy: testData.teacherUserId,
                ipAddress: '127.0.0.1',
            });

            const history = await ledgerService.getRecordHistory(record.id);
            expect(history.record).toBeDefined();
            expect(history.corrections).toHaveLength(1);
        });
    });
});
