const express = require('express');
const router = express.Router();
const demoController = require('../controllers/demoController');
const { authenticate } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// Demo mode status and profiles
router.get('/status', demoController.getDemoStatus);
router.get('/profiles', demoController.getDemoProfiles);
router.get('/workflow', demoController.getDemoWorkflow);

// Demo profile switching
router.post('/set-profile', demoController.setDemoProfile);
router.post('/clear-profile', demoController.clearDemoProfile);

// Audit log (admin only via frontend check)
router.get('/audit-log', demoController.getAuditLog);

module.exports = router;
