const db = require('../config/database');
const { isValidCidr } = require('../utils/cidr');
const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

/**
 * Get all classrooms with subnet mappings
 */
async function getClassrooms(req, res) {
    try {
        const result = await db.query(
            `SELECT id, name, building, floor, subnet_cidr, created_at, updated_at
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
 * Update classroom subnet mapping
 */
async function updateClassroomSubnet(req, res) {
    try {
        const { classroomId } = req.params;
        const { subnetCidr } = req.body;

        if (subnetCidr && !isValidCidr(subnetCidr)) {
            return res.status(400).json({ error: 'Invalid CIDR format. Example: 192.168.1.0/24' });
        }

        const result = await db.query(
            `UPDATE classrooms
       SET subnet_cidr = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, name, subnet_cidr`,
            [subnetCidr || null, classroomId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Classroom not found' });
        }

        res.json({
            success: true,
            classroom: result.rows[0],
        });
    } catch (error) {
        console.error('Update subnet error:', error);
        res.status(500).json({ error: 'Failed to update subnet' });
    }
}

/**
 * Get attendance logs with filters
 */
async function getAttendanceLogs(req, res) {
    try {
        const { classId, subjectId, date, page = 1, limit = 50 } = req.query;
        const offset = (page - 1) * limit;

        let query = `
      SELECT ar.id, ar.marked_at, ar.ip_address, ar.biometric_confirmed,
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
 * Get subnet validation logs
 */
async function getSubnetLogs(req, res) {
    try {
        const { success, page = 1, limit = 50 } = req.query;
        const offset = (page - 1) * limit;

        let query = `
      SELECT svl.*, ats.id as session_id
      FROM subnet_validation_logs svl
      LEFT JOIN attendance_sessions ats ON svl.session_id = ats.id
      WHERE 1=1
    `;
        const params = [];
        let paramIndex = 1;

        if (success !== undefined) {
            query += ` AND svl.success = $${paramIndex}`;
            params.push(success === 'true');
            paramIndex++;
        }

        query += ` ORDER BY svl.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
        params.push(limit, offset);

        const result = await db.query(query, params);

        res.json({ logs: result.rows });
    } catch (error) {
        console.error('Get subnet logs error:', error);
        res.status(500).json({ error: 'Failed to load subnet logs' });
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

        // Get recent failed subnet validations
        const recentFailures = await db.query(`
      SELECT COUNT(*) as count
      FROM subnet_validation_logs
      WHERE success = false AND created_at > NOW() - INTERVAL '24 hours'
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
                failedValidations: parseInt(recentFailures.rows[0].count),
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
    updateClassroomSubnet,
    getAttendanceLogs,
    getSubnetLogs,
    getClasses,
    getSubjects,
    getDashboard,
    syncData,
    createUser,
};
