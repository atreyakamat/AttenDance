const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const analyticsController = require('../controllers/analyticsController');
const { authenticate } = require('../middleware/auth');
const { adminOnly, teacherOrAdmin } = require('../middleware/roleGuard');

// All routes require authentication and admin role
router.use(authenticate, adminOnly);

// Dashboard
router.get('/dashboard', adminController.getDashboard);

// Analytics
router.get('/analytics/departments', analyticsController.getDepartmentAnalytics);
router.get('/analytics/classes/:classId', analyticsController.getClassAnalytics);

// Semester management
router.get('/semesters', analyticsController.getAllSemesters);
router.post('/semesters', analyticsController.upsertSemester);
router.get('/semester/active', analyticsController.getSemesterInfo);

// Holiday management
router.get('/holidays', analyticsController.getHolidays);
router.post('/holidays', analyticsController.addHoliday);
router.delete('/holidays/:holidayId', analyticsController.deleteHoliday);

// Session cancellation
router.post('/cancel-session', analyticsController.cancelSession);

// Classrooms and subnets
router.get('/classrooms', adminController.getClassrooms);
router.put('/classrooms/:classroomId/subnet', adminController.updateClassroomSubnet);

// Classes and subjects
router.get('/classes', adminController.getClasses);
router.get('/subjects', adminController.getSubjects);

// Logs
router.get('/attendance-logs', adminController.getAttendanceLogs);
router.get('/subnet-logs', adminController.getSubnetLogs);

// Data sync
router.post('/sync', adminController.syncData);

// User management
router.post('/users', adminController.createUser);

module.exports = router;
