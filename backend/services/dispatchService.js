const crypto = require('crypto');
const TrainSchedule = require('../models/TrainSchedule');

/**
 * Converts "HH:mm" string to minutes since midnight (0 - 1439).
 */
const timeToMinutes = (hhmm) => {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

/**
 * Returns current time in IST (Asia/Kolkata) as minutes since midnight.
 */
const getCurrentIstMinutes = () => {
  const now = new Date();
  const istString = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  return timeToMinutes(istString);
};

/**
 * Predicts the next upcoming major junction where the train halts for >= 5 minutes
 * so ground staff can board and resolve the issue before departure.
 */
const predictNextMajorStation = async (trainNumber, currentStationCode = null) => {
  const schedule = await TrainSchedule.findOne({ trainNumber: String(trainNumber).trim() }).lean();
  if (!schedule) {
    const err = new Error(`Train schedule not found for trainNumber "${trainNumber}".`);
    err.statusCode = 404;
    throw err;
  }

  const stops = schedule.stops || [];
  const majorStops = stops.filter((stop) => stop.haltMinutes >= 5);

  if (majorStops.length === 0) {
    // Fallback to the final terminal stop if no intermediate halt >= 5 mins exists
    const terminal = stops[stops.length - 1];
    return {
      trainName: schedule.trainName,
      stationCode: terminal.stationCode,
      stationName: terminal.stationName,
      arrivalTime: terminal.arrivalTime,
      haltMinutes: terminal.haltMinutes,
    };
  }

  let selectedStop = null;

  // If passenger/GPS specified a current/last-passed station, pick the next major junction strictly after it
  if (currentStationCode) {
    const normalizedCode = String(currentStationCode).toUpperCase().trim();
    const currentIndex = stops.findIndex((s) => s.stationCode === normalizedCode);
    if (currentIndex !== -1) {
      selectedStop = stops.slice(currentIndex + 1).find((s) => s.haltMinutes >= 5) || null;
    }
  }

  // Otherwise match against current IST clock time along the route
  if (!selectedStop) {
    const nowMinutes = getCurrentIstMinutes();
    selectedStop = majorStops.find((stop) => timeToMinutes(stop.arrivalTime) >= nowMinutes) || majorStops[0];
  }

  return {
    trainName: schedule.trainName,
    stationCode: selectedStop.stationCode,
    stationName: selectedStop.stationName,
    arrivalTime: selectedStop.arrivalTime,
    haltMinutes: selectedStop.haltMinutes,
  };
};

/**
 * Calculates SLA deadline based on AI severityScore (1-5).
 * Higher severity = tighter SLA response window.
 */
const calculateSlaDeadline = (severityScore) => {
  const slaMinutesBySeverity = {
    5: 15, // Critical medical / fire / security emergency
    4: 25, // High urgency hazard / sanitation failure
    3: 45, // Standard AC / electrical / catering complaint
    2: 90, // Moderate cleanliness / light issue
    1: 120, // Low priority
  };

  const minutes = slaMinutesBySeverity[severityScore] || 45;
  return new Date(Date.now() + minutes * 60 * 1000);
};

/**
 * Generates a unique human-readable Incident ID, e.g., RM-2026-8492.
 */
const generateIncidentId = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  return `RM-${year}-${suffix}`;
};

module.exports = {
  predictNextMajorStation,
  calculateSlaDeadline,
  generateIncidentId,
};
