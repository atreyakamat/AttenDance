const crypto = require('crypto');
const db = require('../config/database');
const config = require('../config/environment');

/**
 * Demo Service
 * 
 * Provides demo mode functionality for demonstrations and evaluations.
 * 
 * SECURITY:
 * ---------
 * 1. Demo mode is DISABLED by default (DEMO_MODE=false)
 * 2. All demo actions are logged in audit_log
 * 3. Demo mode indicator is visible in the UI at all times
 */

// Check if demo mode is enabled
function isDemoModeEnabled() {
    return config.demo.enabled;
}

/**
 * Get demo mode status
 */
async function getDemoStatus(userId) {
    return {
        enabled: isDemoModeEnabled(),
    };
}

/**
 * Log an audit event
 */
async function logAuditEvent(action, entityType, entityId, userId, ipAddress, details = {}) {
    await db.query(`
    INSERT INTO audit_log (action, entity_type, entity_id, user_id, ip_address, details)
    VALUES ($1, $2, $3, $4, $5, $6)
  `, [action, entityType, entityId, userId, ipAddress, JSON.stringify(details)]);
}

module.exports = {
    isDemoModeEnabled,
    getDemoStatus,
    logAuditEvent,
};
