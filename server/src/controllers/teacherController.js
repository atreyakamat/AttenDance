const db = require('../config/database');
const sessionService = require('../services/sessionService');

/**
 * Get teacher's classes for today
 */
async function getTodayClasses(req, res) {
    try {
        const userId = req.user.id;

        // Get teacher ID
        const teacherResult = await db.query(
            'SELECT id, name FROM teachers WHERE user_id = $1',
            [userId]
        );

        if (teacherResult.rows.length === 0) {
            return res.status(404).json({ error: 'Teacher profile not found' });
        }

        const teacher = teacherResult.rows[0];

        // Get current day of week (0 = Sunday, 1 = Monday, etc.)
        const dayOfWeek = new Date().getDay();

        // Get today's timetable entries for this teacher
        const classesResult = await db.query(
            `SELECT te.id, te.start_time, te.end_time,
              s.id as subject_id, s.name as subject_name, s.code as subject_code,
              c.id as class_id, c.name as class_name,
              cr.id as classroom_id, cr.name as classroom_name, cr.building
       FROM timetable_entries te
       JOIN subjects s ON te.subject_id = s.id
       JOIN classes c ON te.class_id = c.id
       JOIN classrooms cr ON te.classroom_id = cr.id
       WHERE te.teacher_id = $1 AND te.day_of_week = $2
       ORDER BY te.start_time`,
            [teacher.id, dayOfWeek]
        );

        // For each class, check if there's an active or completed session today
        const classesWithStatus = await Promise.all(
            classesResult.rows.map(async (classEntry) => {
                const sessionResult = await db.query(
                    `SELECT id, status, expires_at, created_at
           FROM attendance_sessions
           WHERE timetable_entry_id = $1 AND DATE(created_at) = CURRENT_DATE
           ORDER BY created_at DESC
           LIMIT 1`,
                    [classEntry.id]
                );

                let sessionStatus = 'not_started';
                let session = null;

                if (sessionResult.rows.length > 0) {
                    session = sessionResult.rows[0];
                    sessionStatus = session.status;

                    // Get attendance count
                    const countResult = await db.query(
                        'SELECT COUNT(*) as count FROM attendance_records WHERE session_id = $1',
                        [session.id]
                    );
                    session.attendanceCount = parseInt(countResult.rows[0].count);
                }

                return {
                    ...classEntry,
                    sessionStatus,
                    session,
                };
            })
        );

        res.json({
            teacher: { id: teacher.id, name: teacher.name },
            todayClasses: classesWithStatus,
            dayOfWeek,
        });
    } catch (error) {
        console.error('Get today classes error:', error);
        res.status(500).json({ error: 'Failed to load today\'s classes' });
    }
}

/**
 * Start an attendance session
 */
async function startSession(req, res) {
    try {
        const userId = req.user.id;
        const { timetableEntryId } = req.body;

        if (!timetableEntryId) {
            return res.status(400).json({ error: 'Timetable entry ID required' });
        }

        // Get teacher ID
        const teacherResult = await db.query(
            'SELECT id FROM teachers WHERE user_id = $1',
            [userId]
        );

        if (teacherResult.rows.length === 0) {
            return res.status(404).json({ error: 'Teacher profile not found' });
        }

        const teacherId = teacherResult.rows[0].id;

        // Create session
        const session = await sessionService.createSession(timetableEntryId, teacherId);

        res.json({
            success: true,
            session,
            message: `Attendance session started for ${session.subjectName}. Students have ${session.duration} seconds.`,
        });
    } catch (error) {
        console.error('Start session error:', error);
        res.status(400).json({ error: error.message || 'Failed to start session' });
    }
}

/**
 * Get session status
 */
async function getSessionStatus(req, res) {
    try {
        const { sessionId } = req.params;

        if (!sessionId) {
            return res.status(400).json({ error: 'Session ID required' });
        }

        const status = await sessionService.getSessionStatus(parseInt(sessionId));

        if (!status.exists) {
            return res.status(404).json({ error: 'Session not found' });
        }

        res.json(status);
    } catch (error) {
        console.error('Get session status error:', error);
        res.status(500).json({ error: 'Failed to get session status' });
    }
}

/**
 * Get attendance list for a session
 */
async function getSessionAttendance(req, res) {
    try {
        const userId = req.user.id;
        const { sessionId } = req.params;

        // Verify teacher owns this session
        const sessionResult = await db.query(
            `SELECT ats.id, ats.teacher_id
       FROM attendance_sessions ats
       JOIN teachers t ON ats.teacher_id = t.id
       WHERE ats.id = $1 AND t.user_id = $2`,
            [sessionId, userId]
        );

        if (sessionResult.rows.length === 0) {
            return res.status(403).json({ error: 'Not authorized to view this session' });
        }

        // Get attendance records
        const attendanceResult = await db.query(
            `SELECT ar.id, ar.marked_at, ar.biometric_confirmed,
              s.name as student_name, s.roll_number
       FROM attendance_records ar
       JOIN students s ON ar.student_id = s.id
       WHERE ar.session_id = $1
       ORDER BY ar.marked_at`,
            [sessionId]
        );

        res.json({
            sessionId: parseInt(sessionId),
            attendance: attendanceResult.rows,
            count: attendanceResult.rows.length,
        });
    } catch (error) {
        console.error('Get session attendance error:', error);
        res.status(500).json({ error: 'Failed to load attendance' });
    }
}

module.exports = {
    getTodayClasses,
    startSession,
    getSessionStatus,
    getSessionAttendance,
};
