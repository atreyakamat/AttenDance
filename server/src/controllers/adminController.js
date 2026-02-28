const db = require('../config/database');
const bcrypt = require('bcrypt');
const auditService = require('../services/auditService');
const ledgerService = require('../services/ledgerService');

const SALT_ROUNDS = 12;

/**
 * Get all classrooms
 */
async function getClassrooms(req, res) {
    try {
        const result = await db.query(
            `SELECT id, name, building, floor, capacity, created_at, updated_at
       FROM classrooms
       ORDER BY building, floor, name`
        );

        res.json({ classrooms: result.rows });
    } catch (error) {
        console.error('Get classrooms error:', error);
        res.status(500).json({ error: 'Failed to load classrooms' });
    }
}

/**
 * Get attendance logs with filters
 */
async function getAttendanceLogs(req, res) {
    try {
        const { classId, subjectId, date } = req.query;
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 200);
        const offset = (page - 1) * limit;

        let query = `
      SELECT ar.id, ar.marked_at, ar.ip_address,
             ar.confidence_score, ar.confidence_tier, ar.confidence_breakdown,
             ar.record_hash, ar.record_version,
             s.name as student_name, s.roll_number,
             sub.name as subject_name, sub.code as subject_code,
             c.name as class_name,
             cr.name as classroom_name,
             ats.created_at as session_date
      FROM attendance_records ar
      JOIN students s ON ar.student_id = s.id
      JOIN attendance_sessions ats ON ar.session_id = ats.id
      JOIN timetable_entries te ON ats.timetable_entry_id = te.id
      JOIN subjects sub ON te.subject_id = sub.id
      JOIN classes c ON te.class_id = c.id
      JOIN classrooms cr ON te.classroom_id = cr.id
      WHERE 1=1
    `;
        const params = [];
        let paramIndex = 1;

        if (classId) {
            query += ` AND te.class_id = $${paramIndex}`;
            params.push(classId);
            paramIndex++;
        }

        if (subjectId) {
            query += ` AND te.subject_id = $${paramIndex}`;
            params.push(subjectId);
            paramIndex++;
        }

        if (date) {
            query += ` AND DATE(ats.created_at) = $${paramIndex}`;
            params.push(date);
            paramIndex++;
        }

        // Count total
        const countQuery = query.replace(/SELECT .* FROM/, 'SELECT COUNT(*) as total FROM');
        const countResult = await db.query(countQuery, params);
        const total = parseInt(countResult.rows[0].total);

        // Add pagination
        query += ` ORDER BY ar.marked_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
        params.push(limit, offset);

        const result = await db.query(query, params);

        res.json({
            logs: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        console.error('Get logs error:', error);
        res.status(500).json({ error: 'Failed to load logs' });
    }
}

/**
 * Get all classes
 */
async function getClasses(req, res) {
    try {
        const result = await db.query(
            `SELECT c.id, c.name, c.year, c.section, c.department,
              COUNT(DISTINCT s.id) as student_count
       FROM classes c
       LEFT JOIN students s ON c.id = s.class_id
       GROUP BY c.id
       ORDER BY c.year, c.department, c.name`
        );

        res.json({ classes: result.rows });
    } catch (error) {
        console.error('Get classes error:', error);
        res.status(500).json({ error: 'Failed to load classes' });
    }
}

/**
 * Get all subjects
 */
async function getSubjects(req, res) {
    try {
        const result = await db.query(
            'SELECT id, name, code, credits FROM subjects ORDER BY name'
        );

        res.json({ subjects: result.rows });
    } catch (error) {
        console.error('Get subjects error:', error);
        res.status(500).json({ error: 'Failed to load subjects' });
    }
}

/**
 * Get dashboard summary for admin
 */
async function getDashboard(req, res) {
    try {
        // Get counts
        const studentsCount = await db.query('SELECT COUNT(*) as count FROM students');
        const teachersCount = await db.query('SELECT COUNT(*) as count FROM teachers');
        const classesCount = await db.query('SELECT COUNT(*) as count FROM classes');
        const subjectsCount = await db.query('SELECT COUNT(*) as count FROM subjects');

        // Get today's sessions
        const todaySessions = await db.query(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
             SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active
      FROM attendance_sessions
      WHERE DATE(created_at) = CURRENT_DATE
    `);

        // Get today's attendance records
        const todayAttendance = await db.query(`
      SELECT COUNT(*) as count
      FROM attendance_records
      WHERE DATE(marked_at) = CURRENT_DATE
    `);

        // Phase 3: Pending corrections count
        const pendingCorrections = await db.query(
            "SELECT COUNT(*) as count FROM attendance_corrections WHERE approval_status = 'pending'"
        );

        // Phase 3: Confidence distribution
        const confidenceDistribution = await db.query(`
      SELECT confidence_tier, COUNT(*) as count
      FROM attendance_records
      WHERE confidence_tier IS NOT NULL AND marked_at > NOW() - INTERVAL '7 days'
      GROUP BY confidence_tier
    `);

        // Phase 3: Recent audit events count
        const recentAuditEvents = await db.query(`
      SELECT COUNT(*) as count FROM audit_log
      WHERE created_at > NOW() - INTERVAL '24 hours'
    `);

        res.json({
            counts: {
                students: parseInt(studentsCount.rows[0].count),
                teachers: parseInt(teachersCount.rows[0].count),
                classes: parseInt(classesCount.rows[0].count),
                subjects: parseInt(subjectsCount.rows[0].count),
            },
            today: {
                sessions: todaySessions.rows[0],
                attendanceRecords: parseInt(todayAttendance.rows[0].count),
            },
            governance: {
                pendingCorrections: parseInt(pendingCorrections.rows[0].count),
                confidenceDistribution: confidenceDistribution.rows.reduce((acc, row) => {
                    acc[row.confidence_tier] = parseInt(row.count);
                    return acc;
                }, {}),
                recentAuditEvents: parseInt(recentAuditEvents.rows[0].count),
            },
        });
    } catch (error) {
        console.error('Get admin dashboard error:', error);
        res.status(500).json({ error: 'Failed to load dashboard' });
    }
}

/**
 * Import/sync data (mock implementation)
 * In production, this would interface with the actual MIS
 */
async function syncData(req, res) {
    try {
        // This is a placeholder for MIS sync
        // In a real implementation, this would:
        // 1. Connect to MIS API or database
        // 2. Fetch updated student, class, and timetable data
        // 3. Update local database

        res.json({
            success: true,
            message: 'Data sync completed',
            timestamp: new Date().toISOString(),
            // Mock sync results
            synced: {
                students: 0,
                classes: 0,
                subjects: 0,
                timetables: 0,
            },
        });
    } catch (error) {
        console.error('Sync data error:', error);
        res.status(500).json({ error: 'Failed to sync data' });
    }
}

/**
 * Create a new user (admin utility)
 */
async function createUser(req, res) {
    try {
        const { email, password, role, name, rollNumber, employeeId, classId } = req.body;

        if (!email || !password || !role || !name) {
            return res.status(400).json({ error: 'Email, password, role, and name are required' });
        }

        if (!['student', 'teacher', 'admin'].includes(role)) {
            return res.status(400).json({ error: 'Invalid role' });
        }

        // Check if email already exists
        const existingUser = await db.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
        if (existingUser.rows.length > 0) {
            return res.status(400).json({ error: 'Email already registered' });
        }

        const client = await db.getClient();
        try {
            await client.query('BEGIN');

            // Hash password
            const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

            // Create user
            const userResult = await client.query(
                `INSERT INTO users (email, password_hash, role, is_active, created_at)
         VALUES ($1, $2, $3, true, NOW())
         RETURNING id`,
                [email.toLowerCase(), passwordHash, role]
            );
            const userId = userResult.rows[0].id;

            // Create role-specific profile
            if (role === 'student') {
                if (!classId || !rollNumber) {
                    throw new Error('Class ID and roll number required for students');
                }
                await client.query(
                    `INSERT INTO students (user_id, class_id, roll_number, name, created_at)
           VALUES ($1, $2, $3, $4, NOW())`,
                    [userId, classId, rollNumber, name]
                );
            } else if (role === 'teacher') {
                await client.query(
                    `INSERT INTO teachers (user_id, employee_id, name, created_at)
           VALUES ($1, $2, $3, NOW())`,
                    [userId, employeeId || null, name]
                );
            }

            await client.query('COMMIT');

            res.json({
                success: true,
                userId,
                message: `${role} account created successfully`,
            });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Create user error:', error);
        res.status(400).json({ error: error.message || 'Failed to create user' });
    }
}

module.exports = {
    getClassrooms,
    getAttendanceLogs,
    getClasses,
    getSubjects,
    getDashboard,
    syncData,
    createUser,
};
