const db = require('../config/database');
const { isIpInCidr } = require('../utils/cidr');
const demoService = require('../services/demoService');

/**
 * Subnet validation middleware
 * Verifies that the request originates from the expected classroom subnet
 * 
 * In DEMO MODE, uses simulated subnet context instead of real IP
 */
const validateSubnet = async (req, res, next) => {
    try {
        const { sessionId } = req.body;

        if (!sessionId) {
            return res.status(400).json({ error: 'Session ID required' });
        }

        // Get the classroom subnet for this session
        const result = await db.query(`
      SELECT c.subnet_cidr, c.name as classroom_name
      FROM attendance_sessions s
      JOIN timetable_entries te ON s.timetable_entry_id = te.id
      JOIN classrooms c ON te.classroom_id = c.id
      WHERE s.id = $1
    `, [sessionId]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Session not found' });
        }

        const { subnet_cidr, classroom_name } = result.rows[0];

        // Get client IP - either real or simulated in demo mode
        const { clientIp, isDemoMode, demoProfile } = await getEffectiveClientIp(req);

        if (!clientIp) {
            console.warn('Could not determine client IP');
            return res.status(400).json({ error: 'Unable to verify location' });
        }

        // Validate IP against subnet
        if (!subnet_cidr) {
            // If no subnet configured, log warning but allow (for testing)
            console.warn(`No subnet configured for classroom: ${classroom_name}`);
            req.subnetValidated = true;
            req.clientIp = clientIp;
            req.isDemoMode = isDemoMode;
            return next();
        }

        const isValid = isIpInCidr(clientIp, subnet_cidr);

        if (!isValid) {
            // Log the failed attempt for security auditing
            const logMessage = isDemoMode
                ? `[DEMO] Subnet validation failed: Simulated IP ${clientIp} (${demoProfile}) not in ${subnet_cidr}`
                : `Subnet validation failed: IP ${clientIp} not in ${subnet_cidr} for classroom ${classroom_name}`;

            console.log(logMessage);

            // Log to database for admin review
            await db.query(`
        INSERT INTO subnet_validation_logs (session_id, client_ip, expected_subnet, success, created_at)
        VALUES ($1, $2, $3, false, NOW())
      `, [sessionId, clientIp, subnet_cidr]);

            // Log to audit log if demo mode
            if (isDemoMode) {
                await demoService.logAuditEvent(
                    'demo_subnet_denied',
                    'attendance_session',
                    sessionId,
                    req.user?.id,
                    clientIp,
                    { demoProfile, expectedSubnet: subnet_cidr, classroom: classroom_name }
                );
            }

            // Return informative error for demo mode, generic for production
            return res.status(403).json({
                error: isDemoMode
                    ? `Not connected to classroom network. Your current context (${demoProfile}) is not valid for this classroom.`
                    : 'Not connected to classroom network',
                isDemoMode,
                demoProfile: isDemoMode ? demoProfile : undefined,
            });
        }

        // Log successful validation
        await db.query(`
      INSERT INTO subnet_validation_logs (session_id, client_ip, expected_subnet, success, created_at)
      VALUES ($1, $2, $3, true, NOW())
    `, [sessionId, clientIp, subnet_cidr]);

        // Log to audit log if demo mode
        if (isDemoMode) {
            await demoService.logAuditEvent(
                'demo_subnet_validated',
                'attendance_session',
                sessionId,
                req.user?.id,
                clientIp,
                { demoProfile, matchedSubnet: subnet_cidr, classroom: classroom_name }
            );
        }

        req.subnetValidated = true;
        req.clientIp = clientIp;
        req.isDemoMode = isDemoMode;
        req.demoProfile = demoProfile;
        next();
    } catch (error) {
        console.error('Subnet validation error:', error);
        return res.status(500).json({ error: 'Validation failed' });
    }
};

/**
 * Get the effective client IP
 * In demo mode, returns simulated IP from the user's active demo profile
 * In production, returns the real client IP
 */
async function getEffectiveClientIp(req) {
    // Check if demo mode is enabled and user has an active demo context
    if (demoService.isDemoModeEnabled() && req.user) {
        const activeProfile = await demoService.getActiveDemoProfile(req.user.id);

        if (activeProfile) {
            const simulatedIp = demoService.getSimulatedIpForProfile(activeProfile);
            return {
                clientIp: simulatedIp,
                isDemoMode: true,
                demoProfile: activeProfile.display_name,
            };
        }
    }

    // Not in demo mode or no active profile - use real IP
    return {
        clientIp: getRealClientIp(req),
        isDemoMode: false,
        demoProfile: null,
    };
}

/**
 * Extract real client IP from request, handling various proxy configurations
 */
function getRealClientIp(req) {
    // Check various headers that proxies might set
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
        // x-forwarded-for can contain multiple IPs, take the first (client)
        return forwarded.split(',')[0].trim();
    }

    const realIp = req.headers['x-real-ip'];
    if (realIp) {
        return realIp;
    }

    // Direct connection
    return req.ip || req.connection?.remoteAddress;
}

// Alias for backwards compatibility
const getClientIp = getRealClientIp;

module.exports = {
    validateSubnet,
    getClientIp,
    getRealClientIp,
    getEffectiveClientIp,
};
