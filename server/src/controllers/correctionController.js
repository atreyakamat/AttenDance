/**
 * Attendance Corrections Controller
 * 
 * Manages the append-only correction workflow:
 * - Submit corrections (never modify originals)
 * - Approve/reject corrections (admin only)
 * - View correction history
 * - Verify record integrity
 */

const ledgerService = require('../services/ledgerService');
const auditService = require('../services/auditService');
const db = require('../config/database');
const { getRealClientIp } = require('../utils/ip');

/**
 * Submit a correction for an attendance record
 */
async function submitCorrection(req, res) {
    try {
        const { originalRecordId, sessionId, studentId, correctionType, reason } = req.body;

        if (!correctionType || !reason) {
            return res.status(400).json({ error: 'Correction type and reason are required' });
        }

        if (!['add', 'remove', 'excuse'].includes(correctionType)) {
            return res.status(400).json({ error: 'Invalid correction type. Must be: add, remove, or excuse' });
        }

        if (!originalRecordId && !sessionId) {
            return res.status(400).json({ error: 'Either original record ID or session ID is required' });
        }

        const correction = await ledgerService.submitCorrection({
            originalRecordId,
            sessionId,
            studentId,
            correctionType,
            reason,
            correctedBy: req.user.id,
            ipAddress: getRealClientIp(req),
        });

        res.json({
            success: true,
            correction: {
                id: correction.id,
                correctionType: correction.correction_type,
                effectiveStatus: correction.effective_status,
                approvalStatus: correction.approval_status,
                createdAt: correction.created_at,
            },
            message: 'Correction submitted for approval',
        });
    } catch (error) {
        console.error('Submit correction error:', error);
        res.status(400).json({ error: error.message || 'Failed to submit correction' });
    }
}

/**
 * Process (approve/reject) a pending correction
 */
async function processCorrection(req, res) {
    try {
        const { correctionId } = req.params;
        const { approved } = req.body;

        if (typeof approved !== 'boolean') {
            return res.status(400).json({ error: 'approved field (boolean) is required' });
        }

        const correction = await ledgerService.processCorrection(
            parseInt(correctionId),
            req.user.id,
            approved,
            getRealClientIp(req)
        );

        res.json({
            success: true,
            correction: {
                id: correction.id,
                approvalStatus: correction.approval_status,
                processedAt: correction.approved_at,
            },
            message: `Correction ${approved ? 'approved' : 'rejected'}`,
        });
    } catch (error) {
        console.error('Process correction error:', error);
        res.status(400).json({ error: error.message || 'Failed to process correction' });
    }
}

/**
 * Get pending corrections (admin view)
 */
async function getPendingCorrections(req, res) {
    try {
        const { page = 1, limit = 50 } = req.query;
        const offset = (page - 1) * limit;

        const result = await db.query(`
            SELECT ac.*, 
                   s.name as student_name, s.roll_number,
                   u.email as corrected_by_email,
                   sub.name as subject_name,
                   ats.created_at as session_date
            FROM attendance_corrections ac
            JOIN students s ON ac.student_id = s.id
            JOIN users u ON ac.corrected_by = u.id
            LEFT JOIN attendance_sessions ats ON ac.session_id = ats.id
            LEFT JOIN timetable_entries te ON ats.timetable_entry_id = te.id
            LEFT JOIN subjects sub ON te.subject_id = sub.id
            WHERE ac.approval_status = 'pending'
            ORDER BY ac.created_at DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);

        const countResult = await db.query(
            "SELECT COUNT(*) as total FROM attendance_corrections WHERE approval_status = 'pending'"
        );

        res.json({
            corrections: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total: parseInt(countResult.rows[0].total),
            },
        });
    } catch (error) {
        console.error('Get pending corrections error:', error);
        res.status(500).json({ error: 'Failed to load corrections' });
    }
}

/**
 * Get correction history for a record
 */
async function getRecordHistory(req, res) {
    try {
        const { recordId } = req.params;
        const history = await ledgerService.getRecordHistory(parseInt(recordId));

        if (!history.record) {
            return res.status(404).json({ error: 'Record not found' });
        }

        res.json(history);
    } catch (error) {
        console.error('Get record history error:', error);
        res.status(500).json({ error: 'Failed to load record history' });
    }
}

/**
 * Verify session integrity (hash chain validation)
 */
async function verifySessionIntegrity(req, res) {
    try {
        const { sessionId } = req.params;
        const integrity = await ledgerService.verifySessionIntegrity(parseInt(sessionId));

        res.json({
            sessionId: parseInt(sessionId),
            ...integrity,
        });
    } catch (error) {
        console.error('Verify integrity error:', error);
        res.status(500).json({ error: 'Failed to verify integrity' });
    }
}

/**
 * Get all corrections with filters
 */
async function getCorrections(req, res) {
    try {
        const { status, studentId, page = 1, limit = 50 } = req.query;
        const offset = (page - 1) * limit;
        const params = [];
        let paramIdx = 1;

        let query = `
            SELECT ac.*, 
                   s.name as student_name, s.roll_number,
                   u1.email as corrected_by_email,
                   u2.email as approved_by_email,
                   sub.name as subject_name
            FROM attendance_corrections ac
            JOIN students s ON ac.student_id = s.id
            JOIN users u1 ON ac.corrected_by = u1.id
            LEFT JOIN users u2 ON ac.approved_by = u2.id
            LEFT JOIN attendance_sessions ats ON ac.session_id = ats.id
            LEFT JOIN timetable_entries te ON ats.timetable_entry_id = te.id
            LEFT JOIN subjects sub ON te.subject_id = sub.id
            WHERE 1=1
        `;

        if (status) {
            query += ` AND ac.approval_status = $${paramIdx}`;
            params.push(status);
            paramIdx++;
        }

        if (studentId) {
            query += ` AND ac.student_id = $${paramIdx}`;
            params.push(studentId);
            paramIdx++;
        }

        query += ` ORDER BY ac.created_at DESC LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`;
        params.push(limit, offset);

        const result = await db.query(query, params);

        res.json({ corrections: result.rows });
    } catch (error) {
        console.error('Get corrections error:', error);
        res.status(500).json({ error: 'Failed to load corrections' });
    }
}

module.exports = {
    submitCorrection,
    processCorrection,
    getPendingCorrections,
    getRecordHistory,
    verifySessionIntegrity,
    getCorrections,
};
