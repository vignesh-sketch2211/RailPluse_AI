const express = require('express');
const { getAdminAnalytics } = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/overview', protect, authorize('admin'), getAdminAnalytics);

module.exports = router;
