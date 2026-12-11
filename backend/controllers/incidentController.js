const Incident = require('../models/Incident');
const { uploadBufferToCloudinary, uploadDataUriToCloudinary } = require('../config/cloudinary');
const { analyzeComplaint, verifyResolution } = require('../services/aiService');
const {
  predictNextMajorStation,
  calculateSlaDeadline,
  generateIncidentId,
} = require('../services/dispatchService');

const THIRTY_MINUTES_MS = 30 * 60 * 1000;

const emitIncidentEvent = (req, eventName, incidentPayload) => {
  const io = req.app.get('io');
  if (!io || !incidentPayload) return;

  const rooms = new Set([
    'role:admin',
    `dept:${incidentPayload.category}`,
    `incident:${incidentPayload._id}`,
  ]);

  if (incidentPayload.trainNumber) {
    rooms.add(`train:${incidentPayload.trainNumber}`);
  }

  const creatorId = incidentPayload.createdBy?._id || incidentPayload.createdBy;
  if (creatorId) {
    rooms.add(`user:${creatorId}`);
  }

  if (Array.isArray(incidentPayload.reports)) {
    for (const report of incidentPayload.reports) {
      const reporterId = report.userId?._id || report.userId;
      if (reporterId) {
        rooms.add(`user:${reporterId}`);
      }
    }
  }

  let emitter = io;
  for (const room of rooms) {
    emitter = emitter.to(room);
  }
  emitter.emit(eventName, incidentPayload);
};

/**
 * Helper to upload either Multer file buffer or base64 data URI (from Offline Queue).
 */
const resolveMediaUpload = async ({ file, dataUri, folder, resourceType }) => {
  if (file && file.buffer) {
    const uploaded = await uploadBufferToCloudinary(file.buffer, { folder, resourceType });
    return uploaded.url;
  }
  if (dataUri && typeof dataUri === 'string' && dataUri.startsWith('data:')) {
    const uploaded = await uploadDataUriToCloudinary(dataUri, { folder, resourceType });
    return uploaded.url;
  }
  return null;
};

// POST /api/incidents
const createIncident = async (req, res, next) => {
  try {
    const {
      trainNumber,
      coachNumber,
      pnr = '',
      text,
      language = req.user.preferredLanguage || 'English',
      currentStationCode = null,
      imageDataUri = null,
      audioDataUri = null,
    } = req.body;

    if (!trainNumber || !coachNumber || !text || !String(text).trim()) {
      return res.status(400).json({
        success: false,
        message: 'trainNumber, coachNumber, and complaint text are required.',
      });
    }

    const normalizedTrain = String(trainNumber).trim();
    const normalizedCoach = String(coachNumber).toUpperCase().trim();
    const cleanText = String(text).trim();

    // 1. Predict Station-Ahead Major Junction (>= 5 min halt) & validate train exists
    const stationPrediction = await predictNextMajorStation(normalizedTrain, currentStationCode);

    // 2. Upload optional media (image & audio) to Cloudinary
    const imageFile = req.files?.image?.[0] || null;
    const audioFile = req.files?.audio?.[0] || null;

    const [beforeImageUrl, audioUrl] = await Promise.all([
      resolveMediaUpload({
        file: imageFile,
        dataUri: imageDataUri,
        folder: 'railmadad-ai/before',
        resourceType: 'image',
      }),
      resolveMediaUpload({
        file: audioFile,
        dataUri: audioDataUri,
        folder: 'railmadad-ai/audio',
        resourceType: 'video', // Cloudinary handles audio under 'video' / 'auto'
      }),
    ]);

    // 3. Multimodal AI Triage & Translation
    const aiResult = await analyzeComplaint({
      text: cleanText,
      imageUrl: beforeImageUrl,
      trainNumber: normalizedTrain,
      coachNumber: normalizedCoach,
      language,
    });

    if (aiResult.isSpamOrFake) {
      return res.status(400).json({
        success: false,
        message:
          'Complaint flagged by RailMadad AI as invalid/spam or unrelated content. Please submit a genuine railway incident.',
        aiAnalysis: aiResult,
      });
    }

    // 4. Smart Incident Clustering (Duplicate Prevention within last 30 minutes)
    const clusterWindowStart = new Date(Date.now() - THIRTY_MINUTES_MS);
    const existingMaster = await Incident.findOne({
      trainNumber: normalizedTrain,
      coachNumber: normalizedCoach,
      category: aiResult.category,
      status: { $ne: 'Resolved' },
      createdAt: { $gte: clusterWindowStart },
    }).sort({ createdAt: -1 });

    const newReport = {
      userId: req.user._id,
      passengerName: req.user.name,
      rawText: cleanText,
      translatedText: aiResult.translatedEnglishText,
      originalLanguage: aiResult.detectedLanguage || language,
      imageUrl: beforeImageUrl,
      audioUrl,
      createdAt: new Date(),
    };

    if (existingMaster) {
      existingMaster.reports.push(newReport);
      existingMaster.affectedPassengerCount += 1;

      // Boost priority when multiple passengers report the same incident
      const higherSeverity = Math.max(existingMaster.severityScore, aiResult.severityScore);
      existingMaster.severityScore = Math.min(5, higherSeverity + (existingMaster.severityScore < 5 ? 1 : 0));

      const tightenedDeadline = calculateSlaDeadline(existingMaster.severityScore);
      if (tightenedDeadline.getTime() < existingMaster.slaDeadline.getTime()) {
        existingMaster.slaDeadline = tightenedDeadline;
      }

      if (!existingMaster.beforeImageUrl && beforeImageUrl) {
        existingMaster.beforeImageUrl = beforeImageUrl;
      }
      if (!existingMaster.audioUrl && audioUrl) {
        existingMaster.audioUrl = audioUrl;
      }

      await existingMaster.save();

      const populated = await Incident.findById(existingMaster._id)
        .populate('createdBy', 'name email')
        .populate('assignedTo', 'name department assignedStationCode')
        .lean();

      emitIncidentEvent(req, 'incident:clustered', populated);

      return res.status(200).json({
        success: true,
        clustered: true,
        message: `Clustered with active Master Incident ${existingMaster.incidentId} (${existingMaster.affectedPassengerCount} passengers affected). Priority boosted.`,
        incident: populated,
        aiAnalysis: aiResult,
      });
    }

    // 5. Create New Master Incident
    let incidentId = generateIncidentId();
    // Ensure uniqueness in rare collision case
    while (await Incident.exists({ incidentId })) {
      incidentId = generateIncidentId();
    }

    const slaDeadline = calculateSlaDeadline(aiResult.severityScore);

    const created = await Incident.create({
      incidentId,
      trainNumber: normalizedTrain,
      trainName: stationPrediction.trainName,
      coachNumber: normalizedCoach,
      pnr: String(pnr).trim(),
      nextTargetStation: stationPrediction.stationCode,
      nextTargetStationDetails: {
        stationName: stationPrediction.stationName,
        arrivalTime: stationPrediction.arrivalTime,
        haltMinutes: stationPrediction.haltMinutes,
      },
      category: aiResult.category,
      subCategory: aiResult.subCategory,
      severityScore: aiResult.severityScore,
      aiSummary: aiResult.summary,
      originalLanguage: aiResult.detectedLanguage || language,
      recommendedAction: aiResult.recommendedAction,
      status: 'Open',
      slaDeadline,
      isEscalated: false,
      affectedPassengerCount: 1,
      beforeImageUrl,
      audioUrl,
      reports: [newReport],
      createdBy: req.user._id,
    });

    const populated = await Incident.findById(created._id)
      .populate('createdBy', 'name email')
      .lean();

    emitIncidentEvent(req, 'incident:created', populated);

    return res.status(201).json({
      success: true,
      clustered: false,
      message: `Master Incident ${created.incidentId} created and dispatched to ${stationPrediction.stationName} (${stationPrediction.stationCode}).`,
      incident: populated,
      aiAnalysis: aiResult,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/incidents
const getIncidents = async (req, res, next) => {
  try {
    const { status, category, trainNumber, coachNumber, stationCode, mineOnly } = req.query;
    const filter = {};

    if (req.user.role === 'passenger') {
      if (trainNumber && !mineOnly) {
        // Allow passengers on a train/coach to view open incidents to upvote duplicates
        filter.trainNumber = String(trainNumber).trim();
        if (coachNumber) filter.coachNumber = String(coachNumber).toUpperCase().trim();
        filter.status = { $ne: 'Resolved' };
      } else {
        filter.$or = [{ createdBy: req.user._id }, { 'reports.userId': req.user._id }];
      }
    } else if (req.user.role === 'staff') {
      filter.category = category || req.user.department;
      if (stationCode && stationCode !== 'ALL') {
        filter.nextTargetStation = String(stationCode).toUpperCase().trim();
      } else if (!stationCode && req.user.assignedStationCode) {
        filter.nextTargetStation = req.user.assignedStationCode;
      }
      if (status && status !== 'ALL') {
        filter.status = status;
      }
    } else if (req.user.role === 'admin') {
      if (status && status !== 'ALL') filter.status = status;
      if (category && category !== 'ALL') filter.category = category;
      if (trainNumber) filter.trainNumber = String(trainNumber).trim();
      if (stationCode && stationCode !== 'ALL') {
        filter.nextTargetStation = String(stationCode).toUpperCase().trim();
      }
    }

    const incidents = await Incident.find(filter)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name department assignedStationCode')
      .populate('resolvedBy', 'name department assignedStationCode')
      .sort({ severityScore: -1, slaDeadline: 1, createdAt: -1 })
      .limit(150)
      .lean();

    return res.status(200).json({
      success: true,
      count: incidents.length,
      incidents,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/incidents/:id
const getIncidentById = async (req, res, next) => {
  try {
    const incident = await Incident.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name department assignedStationCode')
      .populate('resolvedBy', 'name department assignedStationCode')
      .lean();

    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }

    if (req.user.role === 'passenger') {
      const isReporter =
        String(incident.createdBy?._id || incident.createdBy) === String(req.user._id) ||
        incident.reports?.some((r) => String(r.userId) === String(req.user._id));
      if (!isReporter) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to view full details of this incident.',
        });
      }
    }

    return res.status(200).json({ success: true, incident });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/incidents/:id/assign
const assignIncident = async (req, res, next) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }

    if (incident.status === 'Resolved') {
      return res.status(400).json({ success: false, message: 'Incident is already resolved.' });
    }

    if (req.user.role === 'staff' && incident.category !== req.user.department) {
      return res.status(403).json({
        success: false,
        message: `Department mismatch. Ticket belongs to ${incident.category}.`,
      });
    }

    incident.assignedTo = req.user._id;
    incident.status = 'Assigned';
    await incident.save();

    const populated = await Incident.findById(incident._id)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name department assignedStationCode')
      .lean();

    emitIncidentEvent(req, 'incident:updated', populated);

    return res.status(200).json({
      success: true,
      message: `Ticket ${incident.incidentId} assigned to ${req.user.name}.`,
      incident: populated,
    });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/incidents/:id/status
const updateIncidentStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const allowedTransitions = ['Assigned', 'In-Progress'];

    if (!allowedTransitions.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Direct status updates only allow "Assigned" or "In-Progress". Use /resolve with AI photo verification to close a ticket.',
      });
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }

    if (incident.status === 'Resolved') {
      return res.status(400).json({ success: false, message: 'Resolved incidents cannot be reopened here.' });
    }

    if (!incident.assignedTo) {
      incident.assignedTo = req.user._id;
    }
    incident.status = status;
    await incident.save();

    const populated = await Incident.findById(incident._id)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name department assignedStationCode')
      .lean();

    emitIncidentEvent(req, 'incident:updated', populated);

    return res.status(200).json({
      success: true,
      incident: populated,
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/incidents/:id/resolve
const resolveIncident = async (req, res, next) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }

    if (incident.status === 'Resolved') {
      return res.status(400).json({ success: false, message: 'Incident is already resolved.' });
    }

    if (req.user.role === 'staff' && incident.category !== req.user.department) {
      return res.status(403).json({
        success: false,
        message: `Only ${incident.category} department staff or Admin can resolve this ticket.`,
      });
    }

    const afterImageFile = req.file || req.files?.afterImage?.[0] || null;
    const { afterImageDataUri = null } = req.body;

    if (!afterImageFile && !afterImageDataUri) {
      return res.status(400).json({
        success: false,
        message: 'Resolution ("After") photo is mandatory for AI Vision Closure Audit.',
      });
    }

    const afterImageUrl = await resolveMediaUpload({
      file: afterImageFile,
      dataUri: afterImageDataUri,
      folder: 'railmadad-ai/after',
      resourceType: 'image',
    });

    const audit = await verifyResolution({
      beforeImageUrl: incident.beforeImageUrl,
      afterImageUrl,
      category: incident.category,
      summary: incident.aiSummary,
    });

    const auditedAt = new Date();
    const auditRecord = {
      verified: audit.isResolved && audit.confidenceScore >= 0.65,
      confidence: audit.confidenceScore,
      remarks: audit.auditNotes,
      afterImageUrl,
      auditedBy: req.user._id,
      auditedAt,
    };

    incident.afterImageUrl = afterImageUrl;
    incident.aiResolutionAudit = {
      verified: auditRecord.verified,
      confidence: audit.confidenceScore,
      remarks: audit.auditNotes,
      auditedAt,
    };
    incident.aiAuditHistory.push(auditRecord);

    if (!auditRecord.verified) {
      incident.status = 'AI-Audit-Failed';
      await incident.save();

      const populatedFailed = await Incident.findById(incident._id)
        .populate('createdBy', 'name email')
        .populate('assignedTo', 'name department assignedStationCode')
        .lean();

      emitIncidentEvent(req, 'incident:audit_failed', populatedFailed);
      emitIncidentEvent(req, 'incident:updated', populatedFailed);

      return res.status(422).json({
        success: false,
        message: `AI Vision Audit rejected ticket closure: ${audit.auditNotes}`,
        audit,
        incident: populatedFailed,
      });
    }

    incident.status = 'Resolved';
    incident.resolvedBy = req.user._id;
    incident.resolvedAt = auditedAt;
    if (!incident.assignedTo) {
      incident.assignedTo = req.user._id;
    }

    await incident.save();

    const populatedResolved = await Incident.findById(incident._id)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name department assignedStationCode')
      .populate('resolvedBy', 'name department assignedStationCode')
      .lean();

    emitIncidentEvent(req, 'incident:resolved', populatedResolved);
    emitIncidentEvent(req, 'incident:updated', populatedResolved);

    return res.status(200).json({
      success: true,
      message: `Ticket ${incident.incidentId} verified by AI Vision Audit and marked Resolved.`,
      audit,
      incident: populatedResolved,
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/incidents/:id/upvote
const upvoteIncident = async (req, res, next) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }

    if (incident.status === 'Resolved') {
      return res.status(400).json({ success: false, message: 'Cannot upvote an already resolved incident.' });
    }

    const alreadyReporter =
      String(incident.createdBy) === String(req.user._id) ||
      incident.upvotedBy.some((id) => String(id) === String(req.user._id));

    if (alreadyReporter) {
      return res.status(409).json({
        success: false,
        message: 'You have already reported or upvoted this incident.',
      });
    }

    incident.upvotedBy.push(req.user._id);
    incident.affectedPassengerCount += 1;

    if (incident.affectedPassengerCount >= 5) {
      incident.severityScore = 5;
    } else if (incident.affectedPassengerCount >= 3 && incident.severityScore < 4) {
      incident.severityScore = 4;
    }

    await incident.save();

    const populated = await Incident.findById(incident._id)
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name department assignedStationCode')
      .lean();

    emitIncidentEvent(req, 'incident:updated', populated);

    return res.status(200).json({
      success: true,
      message: 'Upvoted active coach incident. Priority updated.',
      incident: populated,
    });
  } catch (error) {
    return next(error);
  }
};

// POST /api/incidents/:id/rate
const rateIncident = async (req, res, next) => {
  try {
    const { score, feedback = '' } = req.body;
    const numericScore = Number(score);

    if (!Number.isFinite(numericScore) || numericScore < 1 || numericScore > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating score must be between 1 and 5.',
      });
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({ success: false, message: 'Incident not found.' });
    }

    if (incident.status !== 'Resolved') {
      return res.status(400).json({
        success: false,
        message: 'You can only rate an incident after it is resolved.',
      });
    }

    const isOwner =
      String(incident.createdBy) === String(req.user._id) ||
      incident.reports.some((r) => String(r.userId) === String(req.user._id));

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: 'Only passengers who reported this incident can submit a rating.',
      });
    }

    incident.rating = {
      score: Math.round(numericScore),
      feedback: String(feedback).trim(),
      ratedAt: new Date(),
    };
    await incident.save();

    const populated = await Incident.findById(incident._id)
      .populate('createdBy', 'name email')
      .populate('resolvedBy', 'name department assignedStationCode')
      .lean();

    emitIncidentEvent(req, 'incident:updated', populated);

    return res.status(200).json({
      success: true,
      message: 'Thank you for rating the resolution!',
      incident: populated,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createIncident,
  getIncidents,
  getIncidentById,
  assignIncident,
  updateIncidentStatus,
  resolveIncident,
  upvoteIncident,
  rateIncident,
};
