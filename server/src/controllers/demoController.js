const demoService = require('../services/demoService');
const db = require('../config/database');

/**
 * Get demo mode status
 */
async function getDemoStatus(req, res) {
    try {
        const userId = req.user.id;
        const status = await demoService.getDemoStatus(userId);

        res.json(status);
    } catch (error) {
        console.error('Get demo status error:', error);
        res.status(500).json({ error: 'Failed to get demo status' });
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
                role: 'Teacher',
                action: 'Start Attendance Session',
                details: 'Login as prof.sharma@college.edu → Click "Start Attendance Session"',
                outcome: '90-second countdown begins',
            },
            {
                step: 2,
                role: 'Student',
                action: 'Mark Attendance',
                details: 'Login as student1@college.edu → Mark Attendance',
                outcome: '✅ Attendance marked with confidence scoring',
            },
            {
                step: 3,
                role: 'Teacher',
                action: 'Verify Integrity',
                details: 'After session ends, click "Verify Integrity" on the completed session',
                outcome: 'See hash chain verification result',
            },
            {
                step: 4,
                role: 'Admin',
                action: 'Review Dashboard',
                details: 'Login as admin@college.edu → Check Governance tab',
                outcome: 'See corrections, confidence distribution, audit events',
            },
        ],
        testAccounts: {
            admin: { email: 'admin@college.edu', password: 'password123' },
            teacher: { email: 'prof.sharma@college.edu', password: 'password123' },
            student: { email: 'student1@college.edu', password: 'password123' },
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
    getDemoWorkflow,
    getAuditLog,
};
