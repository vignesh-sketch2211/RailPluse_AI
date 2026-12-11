import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  Clock,
  Users,
  CheckCircle2,
  Wrench,
  Camera,
  MapPin,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import ResolutionModal from '../components/ResolutionModal';

const STATUS_FILTERS = ['ALL', 'Open', 'Assigned', 'In-Progress', 'AI-Audit-Failed', 'Escalated', 'Resolved'];
const DEPARTMENTS = ['ALL', 'Medical', 'Security', 'Electrical', 'Cleanliness', 'Catering'];

const formatSlaTimer = (slaDeadline, nowMs, status) => {
  if (status === 'Resolved') {
    return { label: 'Resolved', urgent: false, breached: false };
  }
  const diffMs = new Date(slaDeadline).getTime() - nowMs;
  if (diffMs <= 0) {
    const overdueMins = Math.abs(Math.floor(diffMs / 60000));
    return { label: `BREACHED (+${overdueMins}m)`, urgent: true, breached: true };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const label = hrs > 0 ? `${hrs}h ${pad(mins)}m ${pad(secs)}s` : `${pad(mins)}m ${pad(secs)}s`;
  return {
    label,
    urgent: diffMs < 10 * 60 * 1000, // Red under 10 mins
    breached: false,
  };
};

const StaffWarRoom = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();

  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [stationFilter, setStationFilter] = useState(user?.assignedStationCode || 'ALL');
  const [deptFilter, setDeptFilter] = useState(user?.role === 'staff' ? user.department : 'ALL');

  const [expandedReports, setExpandedReports] = useState({});
  const [resolvingIncident, setResolvingIncident] = useState(null);

  // 1-second live SLA countdown tick
  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (stationFilter) params.set('stationCode', stationFilter);
      if (user?.role === 'admin' && deptFilter !== 'ALL') params.set('category', deptFilter);

      const { data } = await api.get(`/incidents?${params.toString()}`);
      setIncidents(data.incidents || []);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Queue Load Error',
        message: err.response?.data?.message || 'Failed to fetch staff queue.',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, stationFilter, deptFilter, user?.role, addToast]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  // Real-time Socket.io war-room synchronization
  useEffect(() => {
    if (!socket) return undefined;

    const handleIncoming = (incoming, eventType) => {
      if (user?.role === 'staff' && incoming.category !== user.department) return;
      if (stationFilter !== 'ALL' && incoming.nextTargetStation !== stationFilter) return;

      setIncidents((prev) => {
        const exists = prev.some((i) => i._id === incoming._id);
        return exists ? prev.map((i) => (i._id === incoming._id ? incoming : i)) : [incoming, ...prev];
      });

      if (eventType === 'created') {
        addToast({
          type: incoming.severityScore >= 4 ? 'error' : 'info',
          title: `New Ticket: ${incoming.incidentId}`,
          message: `Train ${incoming.trainNumber} (${incoming.coachNumber}) • ${incoming.aiSummary}`,
          duration: 6000,
        });
      } else if (eventType === 'clustered') {
        addToast({
          type: 'warning',
          title: `Cluster Surge: ${incoming.incidentId}`,
          message: `${incoming.affectedPassengerCount} passengers affected! Priority boosted to Sev ${incoming.severityScore}/5.`,
        });
      }
    };

    const onCreated = (d) => handleIncoming(d, 'created');
    const onClustered = (d) => handleIncoming(d, 'clustered');
    const onUpdated = (d) => handleIncoming(d, 'updated');
    const onResolved = (d) => handleIncoming(d, 'resolved');
    const onAuditFailed = (d) => handleIncoming(d, 'audit_failed');
    const onEscalated = (d) => handleIncoming(d, 'escalated');

    socket.on('incident:created', onCreated);
    socket.on('incident:clustered', onClustered);
    socket.on('incident:updated', onUpdated);
    socket.on('incident:resolved', onResolved);
    socket.on('incident:audit_failed', onAuditFailed);
    socket.on('incident:escalated', onEscalated);

    return () => {
      socket.off('incident:created', onCreated);
      socket.off('incident:clustered', onClustered);
      socket.off('incident:updated', onUpdated);
      socket.off('incident:resolved', onResolved);
      socket.off('incident:audit_failed', onAuditFailed);
      socket.off('incident:escalated', onEscalated);
    };
  }, [socket, user, stationFilter, addToast]);

  const sortedIncidents = useMemo(() => {
    const filtered = incidents.filter((inc) => {
      if (statusFilter !== 'ALL' && inc.status !== statusFilter) return false;
      if (stationFilter !== 'ALL' && inc.nextTargetStation !== stationFilter) return false;
      if (deptFilter !== 'ALL' && inc.category !== deptFilter) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      // Unresolved first
      if (a.status === 'Resolved' && b.status !== 'Resolved') return 1;
      if (a.status !== 'Resolved' && b.status === 'Resolved') return -1;
      // Higher severityScore first
      if (b.severityScore !== a.severityScore) return b.severityScore - a.severityScore;
      // Earlier SLA deadline first
      return new Date(a.slaDeadline).getTime() - new Date(b.slaDeadline).getTime();
    });
  }, [incidents, statusFilter, stationFilter, deptFilter]);

  const handleAccept = async (id) => {
    try {
      const { data } = await api.patch(`/incidents/${id}/assign`);
      setIncidents((prev) => prev.map((i) => (i._id === id ? data.incident : i)));
      addToast({ type: 'success', title: 'Ticket Accepted', message: data.message });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Assign Failed',
        message: err.response?.data?.message || 'Could not assign ticket.',
      });
    }
  };

  const handleInProgress = async (id) => {
    try {
      const { data } = await api.patch(`/incidents/${id}/status`, { status: 'In-Progress' });
      setIncidents((prev) => prev.map((i) => (i._id === id ? data.incident : i)));
      addToast({ type: 'info', title: 'Status Updated', message: `${data.incident.incidentId} is now In-Progress.` });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err.response?.data?.message || 'Could not update status.',
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header & Controls */}
      <div className="bg-rail-navy text-white rounded-2xl p-5 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-rail-orange" />
            <h1 className="text-xl sm:text-2xl font-bold">Station & Department Command War Room</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Live severity-prioritized queue •{' '}
            {user?.role === 'staff' ? (
              <>
                Department: <strong className="text-white">{user.department}</strong> • Assigned Station:{' '}
                <strong className="text-rail-orange">{user.assignedStationCode}</strong>
              </>
            ) : (
              'Divisional Admin Command Override'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {user?.role === 'admin' && (
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 text-white border border-white/20 focus:outline-none"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d} className="text-slate-900">
                  Dept: {d}
                </option>
              ))}
            </select>
          )}

          <select
            value={stationFilter}
            onChange={(e) => setStationFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 text-white border border-white/20 focus:outline-none"
          >
            {user?.assignedStationCode && (
              <option value={user.assignedStationCode} className="text-slate-900">
                My Station ({user.assignedStationCode})
              </option>
            )}
            <option value="ALL" className="text-slate-900">
              All Stations
            </option>
            {['KPD', 'SA', 'ED', 'CBE', 'ST', 'BRC', 'KOTA', 'NDLS', 'SC', 'NGP', 'BPL'].map((st) => (
              <option key={st} value={st} className="text-slate-900">
                Station: {st}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 text-white border border-white/20 focus:outline-none"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s} className="text-slate-900">
                Status: {s}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={fetchQueue}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-rail-orange hover:bg-rail-amber text-white transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Ticket Queue */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-rail-orange" />
          <span className="text-sm font-medium">Loading War Room Queue...</span>
        </div>
      ) : sortedIncidents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="font-bold text-slate-800">All Clear!</h3>
          <p className="text-sm text-slate-500">
            No incidents match the current department/station/status filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {sortedIncidents.map((inc) => {
            const sla = formatSlaTimer(inc.slaDeadline, nowMs, inc.status);
            const isExpanded = Boolean(expandedReports[inc._id]);

            return (
              <div
                key={inc._id}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
                  inc.status === 'Escalated' || sla.breached
                    ? 'border-red-400 ring-1 ring-red-200'
                    : inc.status === 'AI-Audit-Failed'
                    ? 'border-rose-400'
                    : 'border-slate-200'
                }`}
              >
                <div className="p-5 flex flex-col lg:flex-row gap-5">
                  {/* Left: Incident Intel */}
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base text-rail-navy">{inc.incidentId}</span>

                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          inc.severityScore >= 5
                            ? 'bg-red-600 text-white'
                            : inc.severityScore === 4
                            ? 'bg-orange-500 text-white'
                            : inc.severityScore === 3
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        Severity {inc.severityScore}/5
                      </span>

                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rail-navy/10 text-rail-navy">
                        {inc.category} • {inc.subCategory}
                      </span>

                      {inc.affectedPassengerCount > 1 && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-600 text-white shadow-sm">
                          <Users className="w-3.5 h-3.5" />
                          {inc.affectedPassengerCount} Passengers Affected
                        </span>
                      )}

                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          inc.status === 'Resolved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inc.status === 'Escalated' || inc.status === 'AI-Audit-Failed'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {inc.status}
                      </span>
                    </div>

                    <div>
                      <p className="text-base font-semibold text-slate-900">{inc.aiSummary}</p>
                      {inc.recommendedAction && (
                        <p className="text-xs text-slate-600 mt-1">
                          <strong>AI Dispatch Instruction:</strong> {inc.recommendedAction}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-200">
                      <span>
                        Train: <strong className="text-slate-900">{inc.trainNumber}</strong> ({inc.trainName})
                      </span>
                      <span>
                        Coach: <strong className="text-slate-900">{inc.coachNumber}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-rail-orange" />
                        Halt:{' '}
                        <strong className="text-slate-900">
                          {inc.nextTargetStationDetails?.stationName || inc.nextTargetStation} (
                          {inc.nextTargetStation})
                        </strong>{' '}
                        @ {inc.nextTargetStationDetails?.arrivalTime || 'ETA'} (
                        {inc.nextTargetStationDetails?.haltMinutes || 5}m)
                      </span>
                      <span>
                        Language: <strong>{inc.originalLanguage}</strong>
                      </span>
                    </div>

                    {inc.status === 'AI-Audit-Failed' && inc.aiResolutionAudit?.remarks && (
                      <div className="bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-xs text-rose-900 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <strong>Previous Closure Rejected by AI Vision Audit:</strong>{' '}
                          {inc.aiResolutionAudit.remarks} (
                          {Math.round((inc.aiResolutionAudit.confidence || 0) * 100)}% confidence)
                        </div>
                      </div>
                    )}

                    {/* Clustered Passenger Sub-Reports Toggle */}
                    {inc.reports?.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReports((prev) => ({ ...prev, [inc._id]: !isExpanded }))
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rail-navy hover:text-rail-orange"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          View {inc.reports.length} Passenger Report(s)
                        </button>

                        {isExpanded && (
                          <div className="mt-2 space-y-2 border-l-2 border-rail-orange/50 pl-3">
                            {inc.reports.map((rep, idx) => (
                              <div key={rep._id || idx} className="text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                                <p className="font-semibold text-slate-800">
                                  {rep.passengerName || 'Passenger'} ({rep.originalLanguage}) •{' '}
                                  <span className="text-slate-400 font-normal">
                                    {new Date(rep.createdAt).toLocaleTimeString()}
                                  </span>
                                </p>
                                <p className="text-slate-700 mt-0.5">
                                  <strong>Translated:</strong> {rep.translatedText}
                                </p>
                                {rep.rawText !== rep.translatedText && (
                                  <p className="text-slate-500 italic mt-0.5">Original: {rep.rawText}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: SLA Countdown, Evidence Thumbnail & Staff Actions */}
                  <div className="lg:w-72 shrink-0 flex flex-col justify-between gap-3 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-5">
                    {/* SLA Countdown Badge */}
                    <div
                      className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between ${
                        inc.status === 'Resolved'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : sla.urgent
                          ? 'bg-red-50 border-red-300 text-red-700 animate-pulse'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        SLA Timer
                      </span>
                      <span className="font-mono font-bold text-sm">{sla.label}</span>
                    </div>

                    {inc.beforeImageUrl && (
                      <a
                        href={inc.beforeImageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="block rounded-xl overflow-hidden border border-slate-200 group relative"
                      >
                        <img
                          src={inc.beforeImageUrl}
                          alt="Passenger before evidence"
                          className="w-full h-28 object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-1.5 left-1.5 bg-slate-900/75 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                          Before Evidence
                        </span>
                      </a>
                    )}

                    {/* Action Buttons */}
                    {inc.status !== 'Resolved' ? (
                      <div className="space-y-2">
                        {inc.status === 'Open' || inc.status === 'Escalated' ? (
                          <button
                            type="button"
                            onClick={() => handleAccept(inc._id)}
                            className="w-full py-2 rounded-lg bg-rail-navy hover:bg-rail-indigo text-white text-xs font-semibold transition-colors"
                          >
                            Accept Ticket
                          </button>
                        ) : null}

                        {inc.status === 'Assigned' && (
                          <button
                            type="button"
                            onClick={() => handleInProgress(inc._id)}
                            className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            Mark In-Progress
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setResolvingIncident(inc)}
                          className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors inline-flex items-center justify-center gap-1.5"
                        >
                          <Camera className="w-4 h-4" />
                          Resolve with AI Photo Verification
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-center font-semibold">
                        Closed & AI Verified
                        {inc.resolvedBy?.name ? ` by ${inc.resolvedBy.name}` : ''}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AI Before vs After Resolution Modal */}
      {resolvingIncident && (
        <ResolutionModal
          incident={resolvingIncident}
          onClose={() => setResolvingIncident(null)}
          onResolved={(updated) => {
            setIncidents((prev) => prev.map((i) => (i._id === updated._id ? updated : i)));
          }}
        />
      )}
    </div>
  );
};

export default StaffWarRoom;
