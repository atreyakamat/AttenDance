const demoService = require('../services/demoService');
const db = require('../config/database');

/**
 * Get demo mode status and available profiles
 */
async function getDemoStatus(req, res) {
    try {
        const userId = req.user.id;
        const status = await demoService.getDemoStatus(userId);
        const profiles = await demoService.getDemoProfiles();

        res.json({
            ...status,
            profiles,
        });
    } catch (error) {
        console.error('Get demo status error:', error);
        res.status(500).json({ error: 'Failed to get demo status' });
    }
}

/**
 * Set active demo subnet profile
 * This simulates being on a specific network for demonstration
 */
async function setDemoProfile(req, res) {
    try {
        const userId = req.user.id;
        const { profileName } = req.body;

        if (!profileName) {
            return res.status(400).json({ error: 'Profile name is required' });
        }

        if (!demoService.isDemoModeEnabled()) {
            return res.status(403).json({
                error: 'Demo mode is not enabled',
                hint: 'Set DEMO_MODE=true in server environment variables'
            });
        }

        const result = await demoService.setActiveDemoProfile(userId, profileName);

        res.json({
            success: true,
            message: `Now simulating: ${result.profile.display_name}`,
            profile: {
                name: result.profile.name,
                displayName: result.profile.display_name,
                cidr: result.profile.cidr,
                icon: result.profile.icon,
                isValidClassroom: result.profile.is_valid_classroom,
                simulatedIp: demoService.getSimulatedIpForProfile(result.profile),
            },
            token: result.token.token,
            expiresAt: result.expiresAt,
        });
    } catch (error) {
        console.error('Set demo profile error:', error);
        res.status(500).json({ error: error.message || 'Failed to set demo profile' });
    }
}

/**
 * Clear demo profile (return to real network detection)
 */
async function clearDemoProfile(req, res) {
    try {
        const userId = req.user.id;
        await demoService.clearDemoProfile(userId);

        res.json({
            success: true,
            message: 'Demo context cleared. Using real network detection.',
        });
    } catch (error) {
        console.error('Clear demo profile error:', error);
        res.status(500).json({ error: 'Failed to clear demo profile' });
    }
}

/**
 * Get all demo profiles (for admin display)
 */
async function getDemoProfiles(req, res) {
    try {
        const profiles = await demoService.getDemoProfiles();
        res.json({ profiles });
    } catch (error) {
        console.error('Get demo profiles error:', error);
        res.status(500).json({ error: 'Failed to get demo profiles' });
    }
}

/**
 * Demo workflow explanation endpoint
 * Returns step-by-step instructions for demonstrating the system
 */
async function getDemoWorkflow(req, res) {
    res.json({
        title: 'AttenDance Demo Workflow',
        description: 'Step-by-step guide to demonstrate the attendance system',
        steps: [
            {
                step: 1,
                role: 'Admin/Demonstrator',
                action: 'Enable Demo Mode',
                details: 'Go to Admin Panel → Demo Controls → Enable Demo Mode',
                outcome: 'Demo mode indicator appears in the UI',
            },
            {
                step: 2,
                role: 'Admin/Demonstrator',
                action: 'Select a Subnet Context',
                details: 'Choose "Room 101 (CSE Lab)" to simulate being in a valid classroom',
                outcome: 'System will treat you as if you\'re on the 192.168.1.0/24 network',
            },
            {
                step: 3,
                role: 'Teacher',
                action: 'Start Attendance Session',
                details: 'Login as prof.sharma@college.edu → Click "Start Attendance Session"',
                outcome: '90-second countdown begins',
            },
            {
                step: 4,
                role: 'Student (Valid Context)',
                action: 'Mark Attendance',
                details: 'With "Room 101" context active, login as student1@college.edu → Mark Attendance',
                outcome: '✅ Attendance marked successfully (subnet matches classroom)',
            },
            {
                step: 5,
                role: 'Admin/Demonstrator',
                action: 'Switch to Invalid Context',
                details: 'Change demo context to "Library" or "Hostel"',
                outcome: 'Simulates being outside the classroom',
            },
            {
                step: 6,
                role: 'Student (Invalid Context)',
                action: 'Attempt to Mark Attendance',
                details: 'Try to mark attendance with Library context',
                outcome: '❌ Denied: "Not connected to classroom network"',
            },
            {
                step: 7,
                role: 'Admin',
                action: 'View Audit Log',
                details: 'Check Admin Panel → Audit Log',
                outcome: 'See full trail: successful mark, failed attempt, context switches',
            },
        ],
        testAccounts: {
            admin: { email: 'admin@college.edu', password: 'password123' },
            teacher: { email: 'prof.sharma@college.edu', password: 'password123' },
            student: { email: 'student1@college.edu', password: 'password123' },
        },
        subnetProfiles: {
            valid: ['classroom_101', 'classroom_202'],
            invalid: ['library', 'hostel', 'cafeteria', 'outside'],
        },
    });
}

/**
 * Get audit log entries
 */
async function getAuditLog(req, res) {
    try {
        const { limit = 100, offset = 0, action, entityType } = req.query;

        let query = `
      SELECT al.*, u.email as user_email
      FROM audit_log al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
        const params = [];
        let paramCount = 0;

        if (action) {
            paramCount++;
            query += ` AND al.action = $${paramCount}`;
            params.push(action);
        }

        if (entityType) {
            paramCount++;
            query += ` AND al.entity_type = $${paramCount}`;
            params.push(entityType);
        }

        query += ` ORDER BY al.created_at DESC LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
        params.push(limit, offset);

        const result = await db.query(query, params);

        res.json({
            logs: result.rows,
            pagination: { limit: parseInt(limit), offset: parseInt(offset) },
        });
    } catch (error) {
        console.error('Get audit log error:', error);
        res.status(500).json({ error: 'Failed to get audit log' });
    }
}

module.exports = {
    getDemoStatus,
    setDemoProfile,
    clearDemoProfile,
    getDemoProfiles,
    getDemoWorkflow,
    getAuditLog,
};
