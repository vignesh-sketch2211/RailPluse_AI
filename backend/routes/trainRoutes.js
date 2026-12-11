const express = require('express');
const { getTrains, getNextMajorStation } = require('../controllers/trainController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, getTrains);
router.get('/:trainNumber/next-station', protect, getNextMajorStation);

module.exports = router;
