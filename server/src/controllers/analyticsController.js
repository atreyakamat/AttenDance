const analyticsService = require('../services/analyticsService');
const db = require('../config/database');

/**
 * Get comprehensive analytics for the logged-in student
 */
async function getStudentAnalytics(req, res) {
    try {
        const userId = req.user.id;

        // Get student ID
        const studentResult = await db.query(
            'SELECT id FROM students WHERE user_id = $1',
            [userId]
        );

        if (studentResult.rows.length === 0) {
            return res.status(404).json({ error: 'Student profile not found' });
        }

        const studentId = studentResult.rows[0].id;
        const analytics = await analyticsService.getStudentAnalytics(studentId);

        res.json(analytics);
    } catch (error) {
        console.error('Get student analytics error:', error);
        res.status(500).json({ error: 'Failed to load analytics' });
    }
}

/**
 * Get department-level analytics (admin only)
 */
async function getDepartmentAnalytics(req, res) {
    try {
        const analytics = await analyticsService.getDepartmentAnalytics();
        res.json({ departments: analytics });
    } catch (error) {
        console.error('Get department analytics error:', error);
        res.status(500).json({ error: 'Failed to load department analytics' });
    }
}

/**
 * Get class-level analytics (admin only)
 */
async function getClassAnalytics(req, res) {
    try {
        const { classId } = req.params;
        const analytics = await analyticsService.getClassAnalytics(parseInt(classId));
        res.json(analytics);
    } catch (error) {
        console.error('Get class analytics error:', error);
        res.status(500).json({ error: 'Failed to load class analytics' });
    }
}

/**
 * Get active semester info
 */
async function getSemesterInfo(req, res) {
    try {
        const semester = await analyticsService.getActiveSemester();
        res.json({ semester });
    } catch (error) {
        console.error('Get semester info error:', error);
        res.status(500).json({ error: 'Failed to load semester info' });
    }
}

/**
 * Create or update semester (admin only)
 */
async function upsertSemester(req, res) {
    try {
        const { name, startDate, endDate, minimumAttendancePercent, isActive } = req.body;

        if (!name || !startDate || !endDate) {
            return res.status(400).json({ error: 'Name, start date, and end date are required' });
        }

        // If setting as active, deactivate all others first
        if (isActive) {
            await db.query('UPDATE semesters SET is_active = false');
        }

        const result = await db.query(`
      INSERT INTO semesters (name, start_date, end_date, minimum_attendance_percent, is_active)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name,
          start_date = EXCLUDED.start_date,
          end_date = EXCLUDED.end_date,
          minimum_attendance_percent = EXCLUDED.minimum_attendance_percent,
          is_active = EXCLUDED.is_active
      RETURNING *
    `, [name, startDate, endDate, minimumAttendancePercent || 75, isActive || false]);

        res.json({ semester: result.rows[0] });
    } catch (error) {
        console.error('Upsert semester error:', error);
        res.status(500).json({ error: 'Failed to save semester' });
    }
}

/**
 * Get all semesters (admin only)
 */
async function getAllSemesters(req, res) {
    try {
        const result = await db.query('SELECT * FROM semesters ORDER BY start_date DESC');
        res.json({ semesters: result.rows });
    } catch (error) {
        console.error('Get all semesters error:', error);
        res.status(500).json({ error: 'Failed to load semesters' });
    }
}

/**
 * Manage holidays
 */
async function getHolidays(req, res) {
    try {
        const result = await db.query('SELECT * FROM holidays ORDER BY date');
        res.json({ holidays: result.rows });
    } catch (error) {
        console.error('Get holidays error:', error);
        res.status(500).json({ error: 'Failed to load holidays' });
    }
}

async function addHoliday(req, res) {
    try {
        const { date, name, appliesTo, department, classId } = req.body;

        if (!date || !name) {
            return res.status(400).json({ error: 'Date and name are required' });
        }

        const result = await db.query(`
      INSERT INTO holidays (date, name, applies_to, department, class_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [date, name, appliesTo || 'all', department, classId]);

        res.json({ holiday: result.rows[0] });
    } catch (error) {
        console.error('Add holiday error:', error);
        res.status(500).json({ error: 'Failed to add holiday' });
    }
}

async function deleteHoliday(req, res) {
    try {
        const { holidayId } = req.params;
        await db.query('DELETE FROM holidays WHERE id = $1', [holidayId]);
        res.json({ success: true });
    } catch (error) {
        console.error('Delete holiday error:', error);
        res.status(500).json({ error: 'Failed to delete holiday' });
    }
}

/**
 * Cancel a session
 */
async function cancelSession(req, res) {
    try {
        const { timetableEntryId, date, reason } = req.body;

        if (!timetableEntryId || !date) {
            return res.status(400).json({ error: 'Timetable entry ID and date are required' });
        }

        const result = await db.query(`
      INSERT INTO cancelled_sessions (timetable_entry_id, date, reason, cancelled_by)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (timetable_entry_id, date) DO UPDATE
      SET reason = EXCLUDED.reason
      RETURNING *
    `, [timetableEntryId, date, reason, req.user.id]);

        res.json({ cancelledSession: result.rows[0] });
    } catch (error) {
        console.error('Cancel session error:', error);
        res.status(500).json({ error: 'Failed to cancel session' });
    }
}

module.exports = {
    getStudentAnalytics,
    getDepartmentAnalytics,
    getClassAnalytics,
    getSemesterInfo,
    upsertSemester,
    getAllSemesters,
    getHolidays,
    addHoliday,
    deleteHoliday,
    cancelSession,
};
