const Incident = require('../models/Incident');

// GET /api/analytics/overview
const getAdminAnalytics = async (req, res, next) => {
  try {
    const [
      summaryAgg,
      byCategory,
      byStatus,
      byTrain,
      byStation,
      dailyTrend,
      recentEscalations,
      auditLogsAgg,
    ] = await Promise.all([
      Incident.aggregate([
        {
          $group: {
            _id: null,
            totalIncidents: { $sum: 1 },
            resolvedCount: {
              $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] },
            },
            escalatedCount: {
              $sum: { $cond: [{ $eq: ['$isEscalated', true] }, 1, 0] },
            },
            activeEscalatedCount: {
              $sum: { $cond: [{ $eq: ['$status', 'Escalated'] }, 1, 0] },
            },
            aiAuditFailedCount: {
              $sum: { $cond: [{ $eq: ['$status', 'AI-Audit-Failed'] }, 1, 0] },
            },
            slaCompliantResolvedCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'Resolved'] },
                      { $eq: ['$isEscalated', false] },
                      { $lte: ['$resolvedAt', '$slaDeadline'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            totalAffectedPassengers: { $sum: '$affectedPassengerCount' },
            avgSeverity: { $avg: '$severityScore' },
            avgResolutionMinutes: {
              $avg: {
                $cond: [
                  { $and: [{ $eq: ['$status', 'Resolved'] }, { $ne: ['$resolvedAt', null] }] },
                  { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 60000] },
                  null,
                ],
              },
            },
          },
        },
      ]),

      Incident.aggregate([
        {
          $group: {
            _id: '$category',
            count: { $sum: 1 },
            escalated: { $sum: { $cond: [{ $eq: ['$isEscalated', true] }, 1, 0] } },
            resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
            avgSeverity: { $avg: '$severityScore' },
            passengersImpacted: { $sum: '$affectedPassengerCount' },
          },
        },
        { $sort: { count: -1 } },
      ]),

      Incident.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      Incident.aggregate([
        {
          $group: {
            _id: { trainNumber: '$trainNumber', trainName: '$trainName' },
            total: { $sum: 1 },
            escalated: { $sum: { $cond: [{ $eq: ['$isEscalated', true] }, 1, 0] } },
            avgSeverity: { $avg: '$severityScore' },
            passengersImpacted: { $sum: '$affectedPassengerCount' },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 10 },
      ]),

      Incident.aggregate([
        {
          $group: {
            _id: '$nextTargetStation',
            stationName: { $first: '$nextTargetStationDetails.stationName' },
            total: { $sum: 1 },
            openOrEscalated: {
              $sum: { $cond: [{ $ne: ['$status', 'Resolved'] }, 1, 0] },
            },
            escalated: { $sum: { $cond: [{ $eq: ['$isEscalated', true] }, 1, 0] } },
          },
        },
        { $sort: { total: -1 } },
        { $limit: 10 },
      ]),

      Incident.aggregate([
        {
          $match: {
            createdAt: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } },
            total: { $sum: 1 },
            escalated: { $sum: { $cond: [{ $eq: ['$isEscalated', true] }, 1, 0] } },
            resolved: { $sum: { $cond: [{ $eq: ['$status', 'Resolved'] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      Incident.find({ status: 'Escalated' })
        .sort({ escalatedAt: -1, severityScore: -1 })
        .limit(15)
        .select(
          'incidentId trainNumber trainName coachNumber nextTargetStation category severityScore aiSummary slaDeadline escalatedAt affectedPassengerCount'
        )
        .lean(),

      Incident.aggregate([
        { $unwind: '$aiAuditHistory' },
        { $sort: { 'aiAuditHistory.auditedAt': -1 } },
        { $limit: 30 },
        {
          $lookup: {
            from: 'users',
            localField: 'aiAuditHistory.auditedBy',
            foreignField: '_id',
            as: 'staffUser',
          },
        },
        {
          $project: {
            incidentMongoId: '$_id',
            incidentId: 1,
            trainNumber: 1,
            coachNumber: 1,
            category: 1,
            beforeImageUrl: 1,
            afterImageUrl: '$aiAuditHistory.afterImageUrl',
            verified: '$aiAuditHistory.verified',
            confidence: '$aiAuditHistory.confidence',
            remarks: '$aiAuditHistory.remarks',
            auditedAt: '$aiAuditHistory.auditedAt',
            staffName: { $arrayElemAt: ['$staffUser.name', 0] },
          },
        },
      ]),
    ]);

    const rawSummary = summaryAgg[0] || {
      totalIncidents: 0,
      resolvedCount: 0,
      escalatedCount: 0,
      activeEscalatedCount: 0,
      aiAuditFailedCount: 0,
      slaCompliantResolvedCount: 0,
      totalAffectedPassengers: 0,
      avgSeverity: 0,
      avgResolutionMinutes: 0,
    };

    const slaComplianceRate =
      rawSummary.totalIncidents > 0
        ? Number(
            (
              ((rawSummary.totalIncidents - rawSummary.escalatedCount) / rawSummary.totalIncidents) *
              100
            ).toFixed(1)
          )
        : 100;

    const totalAudits = auditLogsAgg.length;
    const rejectedAudits = auditLogsAgg.filter((a) => !a.verified).length;
    const aiAuditRejectionRate =
      totalAudits > 0 ? Number(((rejectedAudits / totalAudits) * 100).toFixed(1)) : 0;

    return res.status(200).json({
      success: true,
      summary: {
        ...rawSummary,
        openCount: rawSummary.totalIncidents - rawSummary.resolvedCount,
        clusteredReportsSaved: Math.max(
          0,
          rawSummary.totalAffectedPassengers - rawSummary.totalIncidents
        ),
        slaComplianceRate,
        aiAuditRejectionRate,
        avgSeverity: Number((rawSummary.avgSeverity || 0).toFixed(2)),
        avgResolutionMinutes: Math.round(rawSummary.avgResolutionMinutes || 0),
      },
      byCategory: byCategory.map((item) => ({
        category: item._id,
        count: item.count,
        escalated: item.escalated,
        resolved: item.resolved,
        avgSeverity: Number((item.avgSeverity || 0).toFixed(1)),
        passengersImpacted: item.passengersImpacted,
      })),
      byStatus: byStatus.map((item) => ({
        status: item._id,
        count: item.count,
      })),
      byTrain: byTrain.map((item) => ({
        trainNumber: item._id.trainNumber,
        trainName: item._id.trainName,
        total: item.total,
        escalated: item.escalated,
        avgSeverity: Number((item.avgSeverity || 0).toFixed(1)),
        passengersImpacted: item.passengersImpacted,
      })),
      byStation: byStation.map((item) => ({
        stationCode: item._id,
        stationName: item.stationName || item._id,
        total: item.total,
        openOrEscalated: item.openOrEscalated,
        escalated: item.escalated,
      })),
      dailyTrend: dailyTrend.map((d) => ({
        date: d._id,
        total: d.total,
        escalated: d.escalated,
        resolved: d.resolved,
      })),
      recentEscalations,
      aiAuditLogs: auditLogsAgg,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAdminAnalytics,
};
