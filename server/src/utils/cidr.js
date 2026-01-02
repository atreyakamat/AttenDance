/**
 * CIDR (Classless Inter-Domain Routing) utility functions
 * Used for Wi-Fi subnet validation
 */

/**
 * Convert IP address string to 32-bit integer
 * @param {string} ip - IP address (e.g., "192.168.1.100")
 * @returns {number} 32-bit integer representation
 */
function ipToInt(ip) {
    const parts = ip.split('.');
    if (parts.length !== 4) {
        return null;
    }

    let result = 0;
    for (let i = 0; i < 4; i++) {
        const part = parseInt(parts[i], 10);
        if (isNaN(part) || part < 0 || part > 255) {
            return null;
        }
        result = (result << 8) | part;
    }

    return result >>> 0; // Convert to unsigned
}

/**
 * Parse CIDR notation into network address and mask
 * @param {string} cidr - CIDR notation (e.g., "192.168.1.0/24")
 * @returns {Object|null} { network: number, mask: number } or null if invalid
 */
function parseCidr(cidr) {
    const parts = cidr.split('/');
    if (parts.length !== 2) {
        return null;
    }

    const network = ipToInt(parts[0]);
    const prefixLength = parseInt(parts[1], 10);

    if (network === null || isNaN(prefixLength) || prefixLength < 0 || prefixLength > 32) {
        return null;
    }

    // Create mask: for /24, mask is 0xFFFFFF00
    const mask = prefixLength === 0 ? 0 : (~0 << (32 - prefixLength)) >>> 0;

    return { network, mask };
}

/**
 * Check if an IP address is within a CIDR range
 * @param {string} ip - IP address to check
 * @param {string} cidr - CIDR range (e.g., "192.168.1.0/24")
 * @returns {boolean} True if IP is within the CIDR range
 */
function isIpInCidr(ip, cidr) {
    const ipInt = ipToInt(ip);
    const cidrParsed = parseCidr(cidr);

    if (ipInt === null || cidrParsed === null) {
        return false;
    }

    // Check if (ip & mask) === (network & mask)
    return (ipInt & cidrParsed.mask) === (cidrParsed.network & cidrParsed.mask);
}

/**
 * Validate CIDR notation format
 * @param {string} cidr - CIDR string to validate
 * @returns {boolean} True if valid CIDR format
 */
function isValidCidr(cidr) {
    return parseCidr(cidr) !== null;
}

/**
 * Get the network address for a CIDR
 * @param {string} cidr - CIDR notation
 * @returns {string|null} Network address or null if invalid
 */
function getNetworkAddress(cidr) {
    const parsed = parseCidr(cidr);
    if (!parsed) return null;

    const network = parsed.network & parsed.mask;
    return [
        (network >>> 24) & 0xFF,
        (network >>> 16) & 0xFF,
        (network >>> 8) & 0xFF,
        network & 0xFF,
    ].join('.');
}

/**
 * Get the broadcast address for a CIDR
 * @param {string} cidr - CIDR notation
 * @returns {string|null} Broadcast address or null if invalid
 */
function getBroadcastAddress(cidr) {
    const parsed = parseCidr(cidr);
    if (!parsed) return null;

    const broadcast = (parsed.network & parsed.mask) | (~parsed.mask >>> 0);
    return [
        (broadcast >>> 24) & 0xFF,
        (broadcast >>> 16) & 0xFF,
        (broadcast >>> 8) & 0xFF,
        broadcast & 0xFF,
    ].join('.');
}

module.exports = {
    ipToInt,
    parseCidr,
    isIpInCidr,
    isValidCidr,
    getNetworkAddress,
    getBroadcastAddress,
};
