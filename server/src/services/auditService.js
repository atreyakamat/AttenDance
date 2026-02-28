/**
 * Structured Event Logger
 * 
 * Provides structured, timestamped event logging for:
 * - Audit trails (who did what, when, from where)
 * - Session timeline reconstruction
 * - Security event tracking
 * - Operational debugging
 * 
 * Events are both logged to stdout (structured JSON) and persisted to the audit_log table.
 */

const db = require('../config/database');
const config = require('../config/environment');

const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = LOG_LEVELS[config.logging.level] || 0;

/**
 * Structured log output
 */
function structuredLog(level, event, data = {}) {
    if (LOG_LEVELS[level] < currentLevel) return;

    const entry = {
        timestamp: new Date().toISOString(),
        level,
        event,
        service: 'attendance-server',
        env: config.appEnv,
        ...data,
    };

    if (config.logging.structured) {
        console.log(JSON.stringify(entry));
    } else {
        const prefix = `[${entry.timestamp}] [${level.toUpperCase()}]`;
        console.log(`${prefix} ${event}`, data.details ? JSON.stringify(data.details) : '');
    }
}

/**
 * Persist an audit event to the database
 */
async function persistAuditEvent(action, entityType, entityId, userId, ipAddress, userAgent, details = {}) {
    if (!config.logging.auditEnabled) return null;

    try {
        const result = await db.query(`
            INSERT INTO audit_log (action, entity_type, entity_id, user_id, ip_address, user_agent, details, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
            RETURNING id, created_at
        `, [action, entityType, entityId, userId, ipAddress, userAgent, JSON.stringify(details)]);

        return result.rows[0];
    } catch (error) {
        structuredLog('error', 'audit_persist_failed', {
            action, entityType, entityId, error: error.message,
        });
        return null;
    }
}

/**
 * Log an attendance event (session lifecycle, marking, corrections)
 */
async function logAttendanceEvent(action, { sessionId, studentId, teacherId, userId, ip, details = {} }) {
    structuredLog('info', `attendance.${action}`, {
        sessionId, studentId, teacherId, userId, ip,
        details,
    });

    return persistAuditEvent(
        action,
        'attendance',
        sessionId || null,
        userId || teacherId || studentId || null,
        ip,
        null,
        { sessionId, studentId, teacherId, ...details }
    );
}

/**
 * Log a security event (auth, token operations)
 */
async function logSecurityEvent(action, { userId, ip, userAgent, details = {} }) {
    structuredLog('warn', `security.${action}`, {
        userId, ip, details,
    });

    return persistAuditEvent(action, 'security', null, userId, ip, userAgent, details);
}

/**
 * Log a session lifecycle event
 */
async function logSessionEvent(action, { sessionId, teacherId, timetableEntryId, ip, details = {} }) {
    structuredLog('info', `session.${action}`, {
        sessionId, teacherId, timetableEntryId, details,
    });

    return persistAuditEvent(action, 'session', sessionId, teacherId, ip, null, {
        timetableEntryId, ...details,
    });
}

/**
 * Log an admin/governance event
 */
async function logAdminEvent(action, { userId, entityType, entityId, ip, details = {} }) {
    structuredLog('info', `admin.${action}`, {
        userId, entityType, entityId, details,
    });

    return persistAuditEvent(action, entityType || 'admin', entityId, userId, ip, null, details);
}

/**
 * Log a demo subsystem event
 */
async function logDemoEvent(action, { userId, ip, details = {} }) {
    structuredLog('info', `demo.${action}`, {
        userId, ip, details,
    });

    return persistAuditEvent(action, 'demo', null, userId, ip, null, details);
}

/**
 * Log a correction event (immutable ledger operations)
 */
async function logCorrectionEvent(action, { correctionId, originalRecordId, studentId, correctedBy, ip, details = {} }) {
    structuredLog('info', `correction.${action}`, {
        correctionId, originalRecordId, studentId, correctedBy, details,
    });

    return persistAuditEvent(action, 'correction', correctionId, correctedBy, ip, null, {
        originalRecordId, studentId, ...details,
    });
}

/**
 * Reconstruct timeline for a session (for debugging/auditing)
 */
async function getSessionTimeline(sessionId) {
    const result = await db.query(`
        SELECT 
            id, action, entity_type, user_id, ip_address, details, created_at
        FROM audit_log
        WHERE (entity_type = 'session' AND entity_id = $1)
           OR (entity_type = 'attendance' AND (details->>'sessionId')::int = $1)
           OR (entity_type = 'correction' AND (details->>'sessionId')::int = $1)
           OR (entity_type = 'security' AND (details->>'sessionId')::int = $1)
        ORDER BY created_at ASC
    `, [sessionId]);

    return result.rows;
}

/**
 * Get audit trail for a specific entity
 */
async function getEntityAuditTrail(entityType, entityId, limit = 100) {
    const result = await db.query(`
        SELECT 
            al.id, al.action, al.entity_type, al.entity_id, 
            al.user_id, al.ip_address, al.details, al.created_at,
            u.email as user_email
        FROM audit_log al
        LEFT JOIN users u ON al.user_id = u.id
        WHERE al.entity_type = $1 AND al.entity_id = $2
        ORDER BY al.created_at DESC
        LIMIT $3
    `, [entityType, entityId, limit]);

    return result.rows;
}

module.exports = {
    structuredLog,
    persistAuditEvent,
    logAttendanceEvent,
    logSecurityEvent,
    logSessionEvent,
    logAdminEvent,
    logDemoEvent,
    logCorrectionEvent,
    getSessionTimeline,
    getEntityAuditTrail,
    // Convenience aliases
    debug: (event, data) => structuredLog('debug', event, data),
    info: (event, data) => structuredLog('info', event, data),
    warn: (event, data) => structuredLog('warn', event, data),
    error: (event, data) => structuredLog('error', event, data),
};
