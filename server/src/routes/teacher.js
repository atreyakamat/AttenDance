const express = require('express');
const router = express.Router();
const teacherController = require('../controllers/teacherController');
const { authenticate } = require('../middleware/auth');
const { teacherOnly } = require('../middleware/roleGuard');

// All routes require authentication and teacher role
router.use(authenticate, teacherOnly);

// Today's classes
router.get('/today-classes', teacherController.getTodayClasses);

// Session management
router.post('/start-session', teacherController.startSession);
router.get('/session-status/:sessionId', teacherController.getSessionStatus);
router.get('/session-attendance/:sessionId', teacherController.getSessionAttendance);

module.exports = router;
