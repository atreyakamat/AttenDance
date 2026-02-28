/**
 * Integration Tests: Confidence Scoring Service
 * 
 * Tests the confidence calculation logic for attendance records,
 * including timing and session factors.
 */
const { calculateConfidence, getConfidenceTier } = require('../src/services/confidenceService');

describe('Confidence Scoring', () => {
    describe('calculateConfidence', () => {
        const baseContext = {
            sessionCreatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 min ago
            sessionExpiresAt: new Date(Date.now() + 25 * 60 * 1000).toISOString(), // 25 min from now
            markedAt: new Date().toISOString(),
            clientIp: '192.168.1.100',
            isDemoMode: false,
            activeStudentCount: 5,
            totalStudents: 40,
        };

        it('should return a score between 0 and 1', () => {
            const result = calculateConfidence(baseContext);
            expect(result.overall).toBeGreaterThanOrEqual(0);
            expect(result.overall).toBeLessThanOrEqual(1);
        });

        it('should include breakdown components', () => {
            const result = calculateConfidence(baseContext);
            expect(result.breakdown).toHaveProperty('timing');
            expect(result.breakdown).toHaveProperty('session');
            // All component scores should be 0-1
            expect(result.breakdown.timing.score).toBeGreaterThanOrEqual(0);
            expect(result.breakdown.timing.score).toBeLessThanOrEqual(1);
            expect(result.breakdown.session.score).toBeGreaterThanOrEqual(0);
            expect(result.breakdown.session.score).toBeLessThanOrEqual(1);
        });

        it('should include a tier', () => {
            const result = calculateConfidence(baseContext);
            expect(['high', 'medium', 'low', 'minimal']).toContain(result.tier);
        });

        it('should give high confidence for optimal conditions', () => {
            // Early marking, low load
            const result = calculateConfidence({
                ...baseContext,
                activeStudentCount: 2,
                totalStudents: 40,
            });
            expect(result.overall).toBeGreaterThanOrEqual(0.7);
        });

        it('should give lower session score for high load', () => {
            const lowLoad = calculateConfidence({
                ...baseContext,
                activeStudentCount: 2,
                totalStudents: 40,
            });
            const highLoad = calculateConfidence({
                ...baseContext,
                activeStudentCount: 38,
                totalStudents: 40,
            });
            expect(highLoad.breakdown.session.score).toBeLessThanOrEqual(lowLoad.breakdown.session.score);
        });

        it('should give lower timing score for late marking', () => {
            const earlyResult = calculateConfidence(baseContext);
            const lateResult = calculateConfidence({
                ...baseContext,
                markedAt: new Date(Date.now() + 24 * 60 * 1000).toISOString(), // very late
            });
            expect(lateResult.breakdown.timing.score).toBeLessThan(earlyResult.breakdown.timing.score);
        });
    });

    describe('getConfidenceTier', () => {
        it('should return "high" for score >= 0.85', () => {
            expect(getConfidenceTier(0.95)).toBe('high');
            expect(getConfidenceTier(0.85)).toBe('high');
        });

        it('should return "medium" for score >= 0.65', () => {
            expect(getConfidenceTier(0.84)).toBe('medium');
            expect(getConfidenceTier(0.65)).toBe('medium');
        });

        it('should return "low" for score >= 0.40', () => {
            expect(getConfidenceTier(0.64)).toBe('low');
            expect(getConfidenceTier(0.40)).toBe('low');
        });

        it('should return "minimal" for score < 0.40', () => {
            expect(getConfidenceTier(0.39)).toBe('minimal');
            expect(getConfidenceTier(0.0)).toBe('minimal');
        });
    });
});
            expect(getConfidenceTier(0.0)).toBe('minimal');
        });
    });
});
