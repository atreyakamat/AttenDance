const express = require('express');
const router = express.Router();
const correctionController = require('../controllers/correctionController');
const { authenticate } = require('../middleware/auth');
const { adminOnly, teacherOrAdmin } = require('../middleware/roleGuard');

router.use(authenticate);

// Teacher or admin can submit corrections
router.post('/', teacherOrAdmin, correctionController.submitCorrection);

// Admin can view and process corrections
router.get('/pending', adminOnly, correctionController.getPendingCorrections);
router.get('/', adminOnly, correctionController.getCorrections);
router.put('/:correctionId/process', adminOnly, correctionController.processCorrection);

// View record history and integrity (teacher or admin)
router.get('/record/:recordId/history', teacherOrAdmin, correctionController.getRecordHistory);
router.get('/session/:sessionId/integrity', teacherOrAdmin, correctionController.verifySessionIntegrity);

module.exports = router;
