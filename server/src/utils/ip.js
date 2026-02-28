/**
 * IP Address Utility Functions
 * 
 * Extracts real client IP from requests, handling proxy configurations.
 */

/**
 * Extract real client IP from request, handling various proxy configurations
 * @param {Object} req - Express request object
 * @returns {string} Client IP address
 */
function getRealClientIp(req) {
    // Check various headers that proxies might set
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
        // x-forwarded-for can contain multiple IPs, take the first (client)
        return normalizeIp(forwarded.split(',')[0].trim());
    }

    const realIp = req.headers['x-real-ip'];
    if (realIp) {
        return normalizeIp(realIp);
    }

    // Direct connection
    return normalizeIp(req.ip || req.connection?.remoteAddress || '0.0.0.0');
}

/**
 * Normalize IP address to handle IPv4-mapped IPv6 and loopback variants
 */
function normalizeIp(ip) {
    if (!ip) return '0.0.0.0';
    // Strip IPv4-mapped IPv6 prefix (::ffff:192.168.1.1 → 192.168.1.1)
    if (ip.startsWith('::ffff:')) {
        return ip.slice(7);
    }
    // Normalize IPv6 loopback to IPv4 loopback
    if (ip === '::1') {
        return '127.0.0.1';
    }
    return ip;
}

module.exports = {
    getRealClientIp,
};
