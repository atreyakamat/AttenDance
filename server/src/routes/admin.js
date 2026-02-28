const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const analyticsController = require('../controllers/analyticsController');
const correctionController = require('../controllers/correctionController');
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

// Classrooms
router.get('/classrooms', adminController.getClassrooms);

// Classes and subjects
router.get('/classes', adminController.getClasses);
router.get('/subjects', adminController.getSubjects);

// Logs
router.get('/attendance-logs', adminController.getAttendanceLogs);

// Data sync
router.post('/sync', adminController.syncData);

// User management
router.post('/users', adminController.createUser);

// Phase 3: Corrections governance
router.get('/corrections/pending', correctionController.getPendingCorrections);
router.get('/corrections', correctionController.getCorrections);
router.put('/corrections/:correctionId/process', correctionController.processCorrection);
router.get('/corrections/record/:recordId/history', correctionController.getRecordHistory);
router.get('/corrections/session/:sessionId/integrity', correctionController.verifySessionIntegrity);

module.exports = router;
