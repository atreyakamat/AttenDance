const db = require('../config/database');
const sessionService = require('../services/sessionService');
const tokenService = require('../services/tokenService');
const { getClientIp } = require('../middleware/subnetValidator');

/**
 * Get student dashboard data
 * Returns subjects, attendance percentages, and status
 */
async function getDashboard(req, res) {
    try {
        const userId = req.user.id;

        // Get student info
        const studentResult = await db.query(
            `SELECT s.id, s.roll_number, s.name, s.class_id, c.name as class_name
       FROM students s
       JOIN classes c ON s.class_id = c.id
       WHERE s.user_id = $1`,
            [userId]
        );

        if (studentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Student profile not found' });
        }

        const student = studentResult.rows[0];

        // Get all subjects for the student's class from timetable
        const subjectsResult = await db.query(
            `SELECT DISTINCT s.id, s.name, s.code
       FROM subjects s
       JOIN timetable_entries te ON s.id = te.subject_id
       WHERE te.class_id = $1
       ORDER BY s.name`,
            [student.class_id]
        );

        // For each subject, calculate attendance percentage
        const subjectsWithAttendance = await Promise.all(
            subjectsResult.rows.map(async (subject) => {
                // Get total sessions for this subject (closed sessions only)
                const totalResult = await db.query(
                    `SELECT COUNT(*) as total
           FROM attendance_sessions ats
           JOIN timetable_entries te ON ats.timetable_entry_id = te.id
           WHERE te.class_id = $1 AND te.subject_id = $2 AND ats.status = 'closed'`,
                    [student.class_id, subject.id]
                );

                // Get attended sessions
                const attendedResult = await db.query(
                    `SELECT COUNT(*) as attended
           FROM attendance_records ar
           JOIN attendance_sessions ats ON ar.session_id = ats.id
           JOIN timetable_entries te ON ats.timetable_entry_id = te.id
           WHERE ar.student_id = $1 AND te.subject_id = $2 AND ats.status = 'closed'`,
                    [student.id, subject.id]
                );

                const total = parseInt(totalResult.rows[0].total);
                const attended = parseInt(attendedResult.rows[0].attended);
                const percentage = total > 0 ? Math.round((attended / total) * 100) : 100;

                // Status: safe >= 75%, at_risk < 75%
                const status = percentage >= 75 ? 'safe' : 'at_risk';

                return {
                    ...subject,
                    total,
                    attended,
                    percentage,
                    status,
                };
            })
        );

        // Check for active session
        const activeSession = await sessionService.getActiveSessionForClass(student.class_id);

        res.json({
            student: {
                id: student.id,
                name: student.name,
                rollNumber: student.roll_number,
                className: student.class_name,
            },
            subjects: subjectsWithAttendance,
            activeSession: activeSession ? {
                id: activeSession.id,
                subjectName: activeSession.subject_name,
                expiresAt: activeSession.expires_at,
            } : null,
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ error: 'Failed to load dashboard' });
    }
}

/**
 * Request one-time token for attendance marking
 */
async function requestToken(req, res) {
    try {
        const userId = req.user.id;
        const { sessionId } = req.body;

        if (!sessionId) {
            return res.status(400).json({ error: 'Session ID required' });
        }

        // Get student ID
        const studentResult = await db.query(
            'SELECT id FROM students WHERE user_id = $1',
            [userId]
        );

        if (studentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Student profile not found' });
        }

        const studentId = studentResult.rows[0].id;
        const clientIp = getClientIp(req);

        // Generate token
        const tokenData = await tokenService.generateToken(sessionId, studentId, clientIp);

        res.json({
            token: tokenData.token,
            expiresAt: tokenData.expiresAt,
            expiresIn: tokenData.duration,
        });
    } catch (error) {
        console.error('Request token error:', error);
        res.status(400).json({ error: error.message || 'Failed to generate token' });
    }
}

/**
 * Mark attendance using one-time token
 */
async function markAttendance(req, res) {
    try {
        const userId = req.user.id;
        const { token, biometricConfirmed } = req.body;

        if (!token) {
            return res.status(400).json({ error: 'Token required' });
        }

        // Get student ID
        const studentResult = await db.query(
            'SELECT id FROM students WHERE user_id = $1',
            [userId]
        );

        if (studentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Student profile not found' });
        }

        const studentId = studentResult.rows[0].id;
        const clientIp = getClientIp(req);

        // Validate and consume token
        const tokenData = await tokenService.validateAndConsumeToken(token, studentId, clientIp);

        // Create attendance record
        await db.query(
            `INSERT INTO attendance_records (session_id, student_id, marked_at, ip_address, biometric_confirmed)
       VALUES ($1, $2, NOW(), $3, $4)`,
            [tokenData.sessionId, studentId, clientIp, biometricConfirmed || false]
        );

        res.json({
            success: true,
            message: 'Attendance marked successfully',
            markedAt: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Mark attendance error:', error);
        res.status(400).json({ error: error.message || 'Failed to mark attendance' });
    }
}

/**
 * Get attendance history for the student
 */
async function getAttendanceHistory(req, res) {
    try {
        const userId = req.user.id;
        const { subjectId, limit = 50 } = req.query;

        // Get student ID
        const studentResult = await db.query(
            'SELECT id FROM students WHERE user_id = $1',
            [userId]
        );

        if (studentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Student profile not found' });
        }

        const studentId = studentResult.rows[0].id;

        let query = `
      SELECT ar.id, ar.marked_at, ar.biometric_confirmed,
             s.name as subject_name, s.code as subject_code,
             ats.created_at as session_date
      FROM attendance_records ar
      JOIN attendance_sessions ats ON ar.session_id = ats.id
      JOIN timetable_entries te ON ats.timetable_entry_id = te.id
      JOIN subjects s ON te.subject_id = s.id
      WHERE ar.student_id = $1
    `;
        const params = [studentId];

        if (subjectId) {
            query += ' AND te.subject_id = $2';
            params.push(subjectId);
        }

        query += ' ORDER BY ar.marked_at DESC LIMIT $' + (params.length + 1);
        params.push(limit);

        const result = await db.query(query, params);

        res.json({ history: result.rows });
    } catch (error) {
        console.error('Attendance history error:', error);
        res.status(500).json({ error: 'Failed to load attendance history' });
    }
}

module.exports = {
    getDashboard,
    requestToken,
    markAttendance,
    getAttendanceHistory,
};
