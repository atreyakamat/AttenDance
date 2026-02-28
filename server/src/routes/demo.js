const express = require('express');
const router = express.Router();
const demoController = require('../controllers/demoController');
const { authenticate } = require('../middleware/auth');

// All routes require authentication
router.use(authenticate);

// Demo mode status
router.get('/status', demoController.getDemoStatus);
router.get('/workflow', demoController.getDemoWorkflow);

// Audit log (admin only via frontend check)
router.get('/audit-log', demoController.getAuditLog);

module.exports = router;
