const crypto = require('crypto');
const db = require('../config/database');

/**
 * Demo Service
 * 
 * Provides simulated subnet contexts for demonstrations and evaluations.
 * 
 * HOW IT WORKS:
 * -------------
 * In production, the system reads the client's real IP address and validates
 * it against classroom subnet configurations (CIDR matching).
 * 
 * In DEMO MODE, the system allows authorized users to "pretend" they are on
 * a specific subnet without actually being there. This is essential for:
 * - Presentations to stakeholders
 * - Evaluation by committees
 * - Testing without physical network access
 * 
 * SECURITY:
 * ---------
 * 1. Demo mode is DISABLED by default (DEMO_MODE=false)
 * 2. Demo contexts are cryptographically signed with DEMO_SECRET
 * 3. Signatures expire after 5 minutes
 * 4. All demo actions are logged in audit_log
 * 5. Demo mode indicator is visible in the UI at all times
 */

// Check if demo mode is enabled
function isDemoModeEnabled() {
    return process.env.DEMO_MODE === 'true';
}

// Get the demo secret for signing
function getDemoSecret() {
    return process.env.DEMO_SECRET || 'unsafe-demo-secret-change-me';
}

/**
 * Generate a signed demo context token
 * This token proves the user is authorized to use a specific demo subnet
 */
function generateDemoContextToken(profileName, userId) {
    const timestamp = Date.now();
    const payload = `${profileName}|${userId}|${timestamp}`;
    const signature = crypto
        .createHmac('sha256', getDemoSecret())
        .update(payload)
        .digest('hex');

    return {
        profile: profileName,
        userId,
        timestamp,
        signature,
        token: Buffer.from(JSON.stringify({ profile: profileName, userId, timestamp, signature })).toString('base64'),
    };
}

/**
 * Validate a demo context token
 */
function validateDemoContextToken(token) {
    try {
        const decoded = JSON.parse(Buffer.from(token, 'base64').toString());
        const { profile, userId, timestamp, signature } = decoded;

        // Check timestamp (5 minute expiry)
        const age = Date.now() - timestamp;
        if (age > 5 * 60 * 1000) {
            return { valid: false, error: 'Demo context expired' };
        }

        // Verify signature
        const expectedSignature = crypto
            .createHmac('sha256', getDemoSecret())
            .update(`${profile}|${userId}|${timestamp}`)
            .digest('hex');

        if (signature !== expectedSignature) {
            return { valid: false, error: 'Invalid demo signature' };
        }

        return { valid: true, profile, userId };
    } catch (error) {
        return { valid: false, error: 'Invalid token format' };
    }
}

/**
 * Get all available demo subnet profiles
 */
async function getDemoProfiles() {
    const result = await db.query(`
    SELECT id, name, display_name, cidr, description, icon, is_valid_classroom
    FROM demo_subnet_profiles
    ORDER BY is_valid_classroom DESC, name
  `);
    return result.rows;
}

/**
 * Get a specific demo profile by name
 */
async function getDemoProfileByName(name) {
    const result = await db.query(
        'SELECT * FROM demo_subnet_profiles WHERE name = $1',
        [name]
    );
    return result.rows[0];
}

/**
 * Set the active demo profile for a user
 */
async function setActiveDemoProfile(userId, profileName) {
    if (!isDemoModeEnabled()) {
        throw new Error('Demo mode is not enabled');
    }

    const profile = await getDemoProfileByName(profileName);
    if (!profile) {
        throw new Error('Demo profile not found');
    }

    // Deactivate any existing demo sessions
    await db.query(
        'UPDATE demo_sessions SET is_active = false WHERE user_id = $1',
        [userId]
    );

    // Create new demo session
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    await db.query(`
    INSERT INTO demo_sessions (user_id, active_profile_id, expires_at, is_active)
    VALUES ($1, $2, $3, true)
  `, [userId, profile.id, expiresAt]);

    // Log the action
    await logAuditEvent('demo_context_switch', 'demo_session', null, userId, null, {
        profile: profileName,
        cidr: profile.cidr,
        is_valid_classroom: profile.is_valid_classroom,
    });

    return {
        profile,
        token: generateDemoContextToken(profileName, userId),
        expiresAt,
    };
}

/**
 * Get the active demo profile for a user
 */
async function getActiveDemoProfile(userId) {
    if (!isDemoModeEnabled()) {
        return null;
    }

    const result = await db.query(`
    SELECT ds.*, dsp.name, dsp.display_name, dsp.cidr, dsp.icon, dsp.is_valid_classroom
    FROM demo_sessions ds
    JOIN demo_subnet_profiles dsp ON ds.active_profile_id = dsp.id
    WHERE ds.user_id = $1 AND ds.is_active = true AND ds.expires_at > NOW()
    ORDER BY ds.started_at DESC
    LIMIT 1
  `, [userId]);

    return result.rows[0];
}

/**
 * Get simulated IP for demo mode
 * Returns an IP address within the selected demo subnet
 */
function getSimulatedIpForProfile(profile) {
    // Parse CIDR and generate an IP in that range
    const [network, prefix] = profile.cidr.split('/');
    const parts = network.split('.').map(Number);

    // Generate a random IP in the subnet (use .100 for simplicity)
    parts[3] = 100;

    return parts.join('.');
}

/**
 * Clear the active demo profile
 */
async function clearDemoProfile(userId) {
    await db.query(
        'UPDATE demo_sessions SET is_active = false WHERE user_id = $1',
        [userId]
    );
}

/**
 * Get demo mode status
 */
async function getDemoStatus(userId) {
    const enabled = isDemoModeEnabled();
    const activeProfile = enabled ? await getActiveDemoProfile(userId) : null;

    return {
        enabled,
        activeProfile: activeProfile ? {
            name: activeProfile.name,
            displayName: activeProfile.display_name,
            cidr: activeProfile.cidr,
            icon: activeProfile.icon,
            isValidClassroom: activeProfile.is_valid_classroom,
            simulatedIp: getSimulatedIpForProfile(activeProfile),
        } : null,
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
    getDemoProfiles,
    getDemoProfileByName,
    setActiveDemoProfile,
    getActiveDemoProfile,
    getSimulatedIpForProfile,
    clearDemoProfile,
    getDemoStatus,
    generateDemoContextToken,
    validateDemoContextToken,
    logAuditEvent,
};
