const express = require('express');
const {
  createIncident,
  getIncidents,
  getIncidentById,
  assignIncident,
  updateIncidentStatus,
  resolveIncident,
  upvoteIncident,
  rateIncident,
} = require('../controllers/incidentController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getIncidents);

router.post(
  '/',
  authorize('passenger', 'admin'),
  upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
  ]),
  createIncident
);

router.get('/:id', getIncidentById);
router.patch('/:id/assign', authorize('staff', 'admin'), assignIncident);
router.patch('/:id/status', authorize('staff', 'admin'), updateIncidentStatus);
router.post(
  '/:id/resolve',
  authorize('staff', 'admin'),
  upload.single('afterImage'),
  resolveIncident
);
router.post('/:id/upvote', authorize('passenger', 'admin'), upvoteIncident);
router.post('/:id/rate', authorize('passenger', 'admin'), rateIncident);

module.exports = router;
