const cron = require('node-cron');
const Incident = require('../models/Incident');

/**
 * Starts the 1-minute SLA Escalation Worker.
 * Finds open/non-resolved tickets past slaDeadline, marks isEscalated: true,
 * updates status to 'Escalated', and emits real-time Socket.io alerts.
 */
const startSlaEscalationWorker = (io) => {
  const task = cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();

      const breachedIncidents = await Incident.find({
        status: { $nin: ['Resolved', 'Escalated'] },
        slaDeadline: { $lt: now },
      });

      if (breachedIncidents.length === 0) {
        return;
      }

      for (const incident of breachedIncidents) {
        incident.isEscalated = true;
        incident.status = 'Escalated';
        incident.escalatedAt = now;
        await incident.save();

        const populated = await Incident.findById(incident._id)
          .populate('createdBy', 'name email')
          .populate('assignedTo', 'name department assignedStationCode')
          .lean();

        if (io && populated) {
          const rooms = new Set([
            'role:admin',
            `dept:${populated.category}`,
            `incident:${populated._id}`,
          ]);
          if (populated.trainNumber) rooms.add(`train:${populated.trainNumber}`);
          const creatorId = populated.createdBy?._id || populated.createdBy;
          if (creatorId) rooms.add(`user:${creatorId}`);
          if (Array.isArray(populated.reports)) {
            for (const report of populated.reports) {
              const reporterId = report.userId?._id || report.userId;
              if (reporterId) rooms.add(`user:${reporterId}`);
            }
          }

          let emitter = io;
          for (const room of rooms) {
            emitter = emitter.to(room);
          }
          emitter.emit('incident:escalated', populated);
        }

        console.warn(
          `[SLA Cron] Escalated ${incident.incidentId} (${incident.category} | Train ${incident.trainNumber} ${incident.coachNumber} | Station ${incident.nextTargetStation})`
        );
      }
    } catch (error) {
      console.error('[SLA Cron] Error processing SLA escalations:', error.message);
    }
  });

  console.log('[SLA Cron] Worker scheduled (runs every 1 minute).');
  return task;
};

module.exports = { startSlaEscalationWorker };
