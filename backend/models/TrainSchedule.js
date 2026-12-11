const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema(
  {
    stationCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    stationName: {
      type: String,
      required: true,
      trim: true,
    },
    arrivalTime: {
      type: String,
      required: true, // "HH:mm" in 24h IST
    },
    departureTime: {
      type: String,
      required: true,
    },
    haltMinutes: {
      type: Number,
      required: true,
      min: 0,
    },
    dayOffset: {
      type: Number,
      default: 0,
      min: 0,
    },
    distanceKm: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const trainScheduleSchema = new mongoose.Schema(
  {
    trainNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    trainName: {
      type: String,
      required: true,
      trim: true,
    },
    origin: {
      type: String,
      required: true,
      trim: true,
    },
    destination: {
      type: String,
      required: true,
      trim: true,
    },
    coaches: {
      type: [String],
      default: ['A1', 'A2', 'B1', 'B2', 'B3', 'S1', 'S2', 'S3', 'S4', 'GN1'],
    },
    stops: {
      type: [stopSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2,
        message: 'A train schedule must have at least 2 stops.',
      },
    },
  },
  {
    timestamps: true,
  }
);

trainScheduleSchema.index({ 'stops.stationCode': 1 });

module.exports = mongoose.model('TrainSchedule', trainScheduleSchema);
