const mongoose = require('mongoose');

const INCIDENT_CATEGORIES = ['Medical', 'Security', 'Electrical', 'Cleanliness', 'Catering'];
const INCIDENT_STATUSES = [
  'Open',
  'Assigned',
  'In-Progress',
  'AI-Audit-Failed',
  'Resolved',
  'Escalated',
];

const reportSubSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    passengerName: {
      type: String,
      trim: true,
    },
    rawText: {
      type: String,
      required: true,
      trim: true,
    },
    translatedText: {
      type: String,
      required: true,
      trim: true,
    },
    originalLanguage: {
      type: String,
      default: 'English',
    },
    imageUrl: {
      type: String,
      default: null,
    },
    audioUrl: {
      type: String,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const auditHistorySubSchema = new mongoose.Schema(
  {
    verified: { type: Boolean, required: true },
    confidence: { type: Number, required: true, min: 0, max: 1 },
    remarks: { type: String, required: true },
    afterImageUrl: { type: String, required: true },
    auditedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    auditedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const incidentSchema = new mongoose.Schema(
  {
    incidentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    trainNumber: {
      type: String,
      required: [true, 'Train number is required'],
      trim: true,
      index: true,
    },
    trainName: {
      type: String,
      required: [true, 'Train name is required'],
      trim: true,
    },
    coachNumber: {
      type: String,
      required: [true, 'Coach number is required'],
      uppercase: true,
      trim: true,
    },
    pnr: {
      type: String,
      trim: true,
      default: '',
    },
    nextTargetStation: {
      type: String,
      uppercase: true,
      trim: true,
      required: true,
      index: true,
    },
    nextTargetStationDetails: {
      stationName: { type: String, default: '' },
      arrivalTime: { type: String, default: '' },
      haltMinutes: { type: Number, default: 0 },
    },
    category: {
      type: String,
      enum: INCIDENT_CATEGORIES,
      required: true,
      index: true,
    },
    subCategory: {
      type: String,
      trim: true,
      default: 'General',
    },
    severityScore: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: 3,
      index: true,
    },
    aiSummary: {
      type: String,
      required: true,
      trim: true,
    },
    originalLanguage: {
      type: String,
      default: 'English',
    },
    recommendedAction: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: INCIDENT_STATUSES,
      default: 'Open',
      index: true,
    },
    slaDeadline: {
      type: Date,
      required: true,
      index: true,
    },
    isEscalated: {
      type: Boolean,
      default: false,
      index: true,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    affectedPassengerCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    beforeImageUrl: {
      type: String,
      default: null,
    },
    afterImageUrl: {
      type: String,
      default: null,
    },
    audioUrl: {
      type: String,
      default: null,
    },
    aiResolutionAudit: {
      verified: { type: Boolean, default: null },
      confidence: { type: Number, default: null },
      remarks: { type: String, default: '' },
      auditedAt: { type: Date, default: null },
    },
    aiAuditHistory: {
      type: [auditHistorySubSchema],
      default: [],
    },
    reports: {
      type: [reportSubSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    upvotedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    rating: {
      score: { type: Number, min: 1, max: 5, default: null },
      feedback: { type: String, trim: true, default: '' },
      ratedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for 30-minute Smart Incident Clustering
incidentSchema.index({ trainNumber: 1, coachNumber: 1, category: 1, status: 1, createdAt: -1 });
// Compound index for SLA Cron Worker
incidentSchema.index({ status: 1, isEscalated: 1, slaDeadline: 1 });
// Compound index for Staff War Room Filtering
incidentSchema.index({ category: 1, nextTargetStation: 1, severityScore: -1, createdAt: -1 });

module.exports = mongoose.model('Incident', incidentSchema);
module.exports.INCIDENT_CATEGORIES = INCIDENT_CATEGORIES;
module.exports.INCIDENT_STATUSES = INCIDENT_STATUSES;
