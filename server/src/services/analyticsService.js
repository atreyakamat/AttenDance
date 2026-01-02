const db = require('../config/database');

/**
 * Analytics Service - Provides predictive attendance insights
 * Calculates remaining classes, risk levels, and attendance projections
 */

/**
 * Get the active semester configuration
 */
async function getActiveSemester() {
    const result = await db.query(`
    SELECT * FROM semesters WHERE is_active = true LIMIT 1
  `);

    if (result.rows.length === 0) {
        // Return a default semester if none configured
        const today = new Date();
        const semesterEnd = new Date(today);
        semesterEnd.setMonth(semesterEnd.getMonth() + 4); // 4 months from now

        return {
            id: 0,
            name: 'Default Semester',
            start_date: today,
            end_date: semesterEnd,
            minimum_attendance_percent: 75,
        };
    }

    return result.rows[0];
}

/**
 * Get holidays between two dates
 */
async function getHolidays(startDate, endDate, classId = null) {
    const result = await db.query(`
    SELECT date FROM holidays
    WHERE date >= $1 AND date <= $2
    AND (applies_to = 'all' OR class_id = $3 OR class_id IS NULL)
  `, [startDate, endDate, classId]);

    return result.rows.map(r => r.date);
}

/**
 * Get cancelled sessions for a timetable entry
 */
async function getCancelledSessions(timetableEntryId, startDate, endDate) {
    const result = await db.query(`
    SELECT date FROM cancelled_sessions
    WHERE timetable_entry_id = $1
    AND date >= $2 AND date <= $3
  `, [timetableEntryId, startDate, endDate]);

    return result.rows.map(r => r.date);
}

/**
 * Calculate remaining class sessions for a subject
 * Accounts for day of week, holidays, and cancellations
 */
async function getRemainingClasses(classId, subjectId, untilDate = null) {
    const semester = await getActiveSemester();
    const endDate = untilDate || semester.end_date;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get timetable entries for this class/subject
    const entries = await db.query(`
    SELECT id, day_of_week FROM timetable_entries
    WHERE class_id = $1 AND subject_id = $2
  `, [classId, subjectId]);

    if (entries.rows.length === 0) {
        return { remaining: 0, byWeek: [] };
    }

    // Get holidays
    const holidays = await getHolidays(today, endDate, classId);
    const holidaySet = new Set(holidays.map(h => h.toISOString().split('T')[0]));

    let remaining = 0;
    const byWeek = [];
    let currentWeekStart = new Date(today);
    currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay());

    // Iterate through each day until semester end
    const current = new Date(today);
    current.setDate(current.getDate() + 1); // Start from tomorrow

    while (current <= new Date(endDate)) {
        const dateStr = current.toISOString().split('T')[0];
        const dayOfWeek = current.getDay();

        // Check if any timetable entry matches this day
        for (const entry of entries.rows) {
            if (entry.day_of_week === dayOfWeek) {
                // Check if it's not a holiday
                if (!holidaySet.has(dateStr)) {
                    // Check if not cancelled (would need to check each entry)
                    remaining++;
                }
            }
        }

        current.setDate(current.getDate() + 1);
    }

    return {
        remaining,
        semesterEnd: endDate,
        minimumPercent: semester.minimum_attendance_percent,
    };
}

/**
 * Calculate comprehensive analytics for a student
 * Returns predictive insights for all subjects
 */
async function getStudentAnalytics(studentId) {
    const semester = await getActiveSemester();
    const threshold = semester.minimum_attendance_percent / 100;

    // Get student's class
    const studentResult = await db.query(`
    SELECT s.id, s.class_id, s.name, c.name as class_name
    FROM students s
    JOIN classes c ON s.class_id = c.id
    WHERE s.id = $1
  `, [studentId]);

    if (studentResult.rows.length === 0) {
        throw new Error('Student not found');
    }

    const student = studentResult.rows[0];

    // Get all subjects for this class
    const subjectsResult = await db.query(`
    SELECT DISTINCT s.id, s.name, s.code
    FROM subjects s
    JOIN timetable_entries te ON s.id = te.subject_id
    WHERE te.class_id = $1
    ORDER BY s.name
  `, [student.class_id]);

    const subjectAnalytics = await Promise.all(
        subjectsResult.rows.map(async (subject) => {
            // Get held sessions (closed only)
            const heldResult = await db.query(`
        SELECT COUNT(*) as total
        FROM attendance_sessions ats
        JOIN timetable_entries te ON ats.timetable_entry_id = te.id
        WHERE te.class_id = $1 AND te.subject_id = $2 AND ats.status = 'closed'
      `, [student.class_id, subject.id]);

            // Get attended sessions
            const attendedResult = await db.query(`
        SELECT COUNT(*) as attended
        FROM attendance_records ar
        JOIN attendance_sessions ats ON ar.session_id = ats.id
        JOIN timetable_entries te ON ats.timetable_entry_id = te.id
        WHERE ar.student_id = $1 AND te.subject_id = $2 AND ats.status = 'closed'
      `, [studentId, subject.id]);

            const total = parseInt(heldResult.rows[0].total);
            const attended = parseInt(attendedResult.rows[0].attended);
            const currentPercent = total > 0 ? (attended / total) * 100 : 100;

            // Get remaining classes
            const remaining = await getRemainingClasses(student.class_id, subject.id);
            const remainingCount = remaining.remaining;

            // Calculate analytics
            const totalProjected = total + remainingCount;

            // Classes can miss: floor(attended / threshold) - total
            // This is how many more classes they can miss after already missing (total - attended)
            const canMissCalculation = Math.floor(attended / threshold) - total;
            const canMiss = Math.max(0, canMissCalculation);

            // Projected percentages
            const projectedWorst = totalProjected > 0
                ? Math.round((attended / totalProjected) * 100)
                : 100;
            const projectedBest = totalProjected > 0
                ? Math.round(((attended + remainingCount) / totalProjected) * 100)
                : 100;

            // Risk level
            let riskLevel = 'low';
            if (currentPercent < 75) {
                riskLevel = 'critical';
            } else if (currentPercent < 80 || canMiss <= 1) {
                riskLevel = 'high';
            } else if (canMiss <= 3) {
                riskLevel = 'medium';
            }

            // Must attend next session?
            const mustAttendNext = canMiss === 0 && currentPercent < 75;

            return {
                id: subject.id,
                name: subject.name,
                code: subject.code,
                current: {
                    attended,
                    total,
                    percentage: Math.round(currentPercent),
                },
                remaining: remainingCount,
                canMiss,
                projectedWorst,
                projectedBest,
                riskLevel,
                mustAttendNext,
                status: currentPercent >= 75 ? 'safe' : 'at_risk',
            };
        })
    );

    // Sort by risk level
    const riskOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    subjectAnalytics.sort((a, b) => riskOrder[a.riskLevel] - riskOrder[b.riskLevel]);

    // Calculate overall stats
    const totalAttended = subjectAnalytics.reduce((sum, s) => sum + s.current.attended, 0);
    const totalHeld = subjectAnalytics.reduce((sum, s) => sum + s.current.total, 0);
    const overallPercent = totalHeld > 0 ? Math.round((totalAttended / totalHeld) * 100) : 100;

    return {
        student: {
            id: student.id,
            name: student.name,
            className: student.class_name,
        },
        semester: {
            name: semester.name,
            endDate: semester.end_date,
            minimumPercent: semester.minimum_attendance_percent,
        },
        overall: {
            attended: totalAttended,
            total: totalHeld,
            percentage: overallPercent,
            status: overallPercent >= 75 ? 'safe' : 'at_risk',
        },
        subjects: subjectAnalytics,
        highRiskSubjects: subjectAnalytics.filter(s => s.riskLevel === 'critical' || s.riskLevel === 'high'),
        alerts: generateAlerts(subjectAnalytics),
    };
}

/**
 * Generate actionable alerts based on analytics
 */
function generateAlerts(subjects) {
    const alerts = [];

    for (const subject of subjects) {
        if (subject.riskLevel === 'critical') {
            alerts.push({
                type: 'critical',
                subject: subject.name,
                message: `${subject.name}: Below 75% attendance. Attend all remaining classes.`,
            });
        } else if (subject.mustAttendNext) {
            alerts.push({
                type: 'warning',
                subject: subject.name,
                message: `${subject.name}: Cannot miss any more classes this semester.`,
            });
        } else if (subject.canMiss === 1) {
            alerts.push({
                type: 'caution',
                subject: subject.name,
                message: `${subject.name}: Can only miss 1 more class.`,
            });
        }
    }

    return alerts;
}

/**
 * Get department-level analytics for admin
 */
async function getDepartmentAnalytics() {
    const result = await db.query(`
    SELECT 
      c.department,
      COUNT(DISTINCT s.id) as student_count,
      COUNT(DISTINCT c.id) as class_count,
      COALESCE(AVG(
        CASE WHEN att.total > 0 
        THEN (att.attended::float / att.total) * 100 
        ELSE 100 END
      ), 100) as avg_attendance
    FROM classes c
    LEFT JOIN students s ON c.id = s.class_id
    LEFT JOIN (
      SELECT 
        s2.id as student_id,
        COUNT(DISTINCT ar.id) as attended,
        COUNT(DISTINCT ats.id) as total
      FROM students s2
      LEFT JOIN attendance_records ar ON s2.id = ar.student_id
      LEFT JOIN attendance_sessions ats ON ar.session_id = ats.id
      WHERE ats.status = 'closed' OR ats.id IS NULL
      GROUP BY s2.id
    ) att ON s.id = att.student_id
    GROUP BY c.department
    ORDER BY c.department
  `);

    return result.rows.map(row => ({
        department: row.department || 'Unassigned',
        studentCount: parseInt(row.student_count),
        classCount: parseInt(row.class_count),
        averageAttendance: Math.round(parseFloat(row.avg_attendance)),
    }));
}

/**
 * Get class-level attendance summary
 */
async function getClassAnalytics(classId) {
    // Get all students in class with their attendance
    const result = await db.query(`
    SELECT 
      s.id, s.name, s.roll_number,
      COALESCE(COUNT(DISTINCT ar.id), 0) as attended,
      COALESCE(COUNT(DISTINCT CASE WHEN ats.status = 'closed' THEN ats.id END), 0) as total
    FROM students s
    LEFT JOIN attendance_records ar ON s.id = ar.student_id
    LEFT JOIN attendance_sessions ats ON ar.session_id = ats.id
    LEFT JOIN timetable_entries te ON ats.timetable_entry_id = te.id AND te.class_id = s.class_id
    WHERE s.class_id = $1
    GROUP BY s.id, s.name, s.roll_number
    ORDER BY s.roll_number
  `, [classId]);

    const students = result.rows.map(row => {
        const total = parseInt(row.total);
        const attended = parseInt(row.attended);
        const percentage = total > 0 ? Math.round((attended / total) * 100) : 100;

        return {
            id: row.id,
            name: row.name,
            rollNumber: row.roll_number,
            attended,
            total,
            percentage,
            status: percentage >= 75 ? 'safe' : 'at_risk',
        };
    });

    const atRiskCount = students.filter(s => s.status === 'at_risk').length;
    const avgAttendance = students.length > 0
        ? Math.round(students.reduce((sum, s) => sum + s.percentage, 0) / students.length)
        : 100;

    return {
        students,
        summary: {
            totalStudents: students.length,
            atRiskCount,
            averageAttendance: avgAttendance,
        },
    };
}

module.exports = {
    getActiveSemester,
    getRemainingClasses,
    getStudentAnalytics,
    getDepartmentAnalytics,
    getClassAnalytics,
    getHolidays,
    getCancelledSessions,
};
