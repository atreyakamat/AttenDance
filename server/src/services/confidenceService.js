/**
 * Confidence Scoring Service
 * 
 * Calculates a confidence score for each attendance record based on:
 * - Timing accuracy: How close to session start the attendance was marked
 * - Session conditions: Session health, concurrent load, time remaining
 * 
 * The confidence score is metadata — it never invalidates attendance,
 * but provides institutional transparency for audit and analytics.
 * 
 * Score range: 0.0 to 1.0
 */

const config = require('../config/environment');

const WEIGHTS = config.confidence;

/**
 * Calculate overall confidence score for an attendance marking
 * 
 * @param {Object} context
 * @param {Date} context.sessionCreatedAt - When the session was created
 * @param {Date} context.sessionExpiresAt - When the session expires
 * @param {Date} context.markedAt - When attendance was marked
 * @param {string} context.clientIp - The client's IP address
 * @param {boolean} context.isDemoMode - Whether in demo mode
 * @param {number} context.activeStudentCount - Students already marked in this session
 * @param {number} context.totalStudents - Total students in the class
 * @returns {Object} Confidence breakdown
 */
function calculateConfidence(context) {
    const timing = calculateTimingScore(context);
    const session = calculateSessionScore(context);

    const overall = (
        timing.score * WEIGHTS.timingWeight +
        session.score * WEIGHTS.sessionWeight
    );

    return {
        overall: Math.round(overall * 1000) / 1000,
        breakdown: {
            timing: {
                score: timing.score,
                weight: WEIGHTS.timingWeight,
                weighted: Math.round(timing.score * WEIGHTS.timingWeight * 1000) / 1000,
                detail: timing.detail,
            },
            session: {
                score: session.score,
                weight: WEIGHTS.sessionWeight,
                weighted: Math.round(session.score * WEIGHTS.sessionWeight * 1000) / 1000,
                detail: session.detail,
            },
        },
        tier: getConfidenceTier(overall),
        isDemoMode: context.isDemoMode || false,
    };
}

/**
 * Timing Score: How promptly did the student mark attendance?
 * - Within first 30% of window: 1.0
 * - Within first 60%: 0.8
 * - Within first 80%: 0.6
 * - Last 20%: 0.4
 * - After expiry (grace): 0.2
 */
function calculateTimingScore({ sessionCreatedAt, sessionExpiresAt, markedAt }) {
    const sessionStart = new Date(sessionCreatedAt).getTime();
    const sessionEnd = new Date(sessionExpiresAt).getTime();
    const markTime = new Date(markedAt).getTime();

    const totalWindow = sessionEnd - sessionStart;
    const elapsed = markTime - sessionStart;
    const ratio = elapsed / totalWindow;

    let score, detail;

    if (ratio <= 0.3) {
        score = 1.0;
        detail = 'Marked within first 30% of session window';
    } else if (ratio <= 0.6) {
        score = 0.85;
        detail = 'Marked within first 60% of session window';
    } else if (ratio <= 0.8) {
        score = 0.65;
        detail = 'Marked within first 80% of session window';
    } else if (ratio <= 1.0) {
        score = 0.45;
        detail = 'Marked in final 20% of session window';
    } else {
        score = 0.2;
        detail = 'Marked after session window (grace period)';
    }

    return { score, detail };
}

/**
 * Session Score: How healthy was the session at time of marking?
 * Considers: remaining time, concurrent load
 */
function calculateSessionScore({ sessionExpiresAt, markedAt, activeStudentCount, totalStudents }) {
    const remaining = new Date(sessionExpiresAt).getTime() - new Date(markedAt).getTime();
    const remainingSeconds = remaining / 1000;

    let timeScore;
    if (remainingSeconds > 30) {
        timeScore = 1.0;
    } else if (remainingSeconds > 10) {
        timeScore = 0.7;
    } else if (remainingSeconds > 0) {
        timeScore = 0.4;
    } else {
        timeScore = 0.2;
    }

    // Load factor: if more than 80% of students have marked, system is handling load well
    const loadRatio = totalStudents > 0 ? (activeStudentCount / totalStudents) : 0;
    let loadScore;
    if (loadRatio < 0.5) {
        loadScore = 1.0; // Early marker, low contention
    } else if (loadRatio < 0.8) {
        loadScore = 0.9;
    } else {
        loadScore = 0.75; // High concurrency
    }

    const score = (timeScore * 0.6 + loadScore * 0.4);
    const detail = `Session health: ${remainingSeconds.toFixed(0)}s remaining, ${activeStudentCount}/${totalStudents} marked`;

    return { score: Math.round(score * 100) / 100, detail };
}

/**
 * Get human-readable confidence tier
 */
function getConfidenceTier(score) {
    if (score >= 0.85) return 'high';
    if (score >= 0.65) return 'medium';
    if (score >= 0.40) return 'low';
    return 'minimal';
}

/**
 * Get tier display properties
 */
function getTierDisplay(tier) {
    const displays = {
        high: { label: 'High Confidence', color: '#10b981', icon: '🟢' },
        medium: { label: 'Medium Confidence', color: '#f59e0b', icon: '🟡' },
        low: { label: 'Low Confidence', color: '#f97316', icon: '🟠' },
        minimal: { label: 'Minimal Confidence', color: '#ef4444', icon: '🔴' },
    };
    return displays[tier] || displays.minimal;
}

module.exports = {
    calculateConfidence,
    getConfidenceTier,
    getTierDisplay,
};
