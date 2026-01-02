const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const analyticsController = require('../controllers/analyticsController');
const { authenticate } = require('../middleware/auth');
const { studentOnly } = require('../middleware/roleGuard');
const { validateSubnet } = require('../middleware/subnetValidator');

// All routes require authentication and student role
router.use(authenticate, studentOnly);

// Dashboard
router.get('/dashboard', studentController.getDashboard);

// Analytics (predictive)
router.get('/analytics', analyticsController.getStudentAnalytics);

// Attendance
router.post('/request-token', validateSubnet, studentController.requestToken);
router.post('/mark-attendance', studentController.markAttendance);

// History
router.get('/history', studentController.getAttendanceHistory);

module.exports = router;
