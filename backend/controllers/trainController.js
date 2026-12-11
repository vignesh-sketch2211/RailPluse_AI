const TrainSchedule = require('../models/TrainSchedule');
const { predictNextMajorStation } = require('../services/dispatchService');

// GET /api/trains
const getTrains = async (req, res, next) => {
  try {
    const trains = await TrainSchedule.find({}).sort({ trainNumber: 1 }).lean();
    return res.status(200).json({
      success: true,
      count: trains.length,
      trains,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/trains/:trainNumber/next-station?currentStation=XXX
const getNextMajorStation = async (req, res, next) => {
  try {
    const { trainNumber } = req.params;
    const { currentStation } = req.query;

    const prediction = await predictNextMajorStation(trainNumber, currentStation || null);
    return res.status(200).json({
      success: true,
      prediction,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getTrains,
  getNextMajorStation,
};
