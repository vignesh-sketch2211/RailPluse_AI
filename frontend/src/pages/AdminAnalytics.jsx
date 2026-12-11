import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  Layers,
  CheckCircle2,
  XOctagon,
  RefreshCw,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import api from '../api/axios';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';

const CHART_COLORS = ['#0B1F3A', '#F97316', '#0EA5E9', '#10B981', '#8B5CF6', '#EF4444'];

const AdminAnalytics = () => {
  const { socket } = useSocket();
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await api.get('/analytics/overview');
      setData(res.data);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Analytics Error',
        message: err.response?.data?.message || 'Failed to load divisional analytics.',
      });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => fetchAnalytics();

    socket.on('incident:created', refresh);
    socket.on('incident:clustered', refresh);
    socket.on('incident:updated', refresh);
    socket.on('incident:resolved', refresh);
    socket.on('incident:audit_failed', refresh);
    socket.on('incident:escalated', refresh);

    return () => {
      socket.off('incident:created', refresh);
      socket.off('incident:clustered', refresh);
      socket.off('incident:updated', refresh);
      socket.off('incident:resolved', refresh);
      socket.off('incident:audit_failed', refresh);
      socket.off('incident:escalated', refresh);
    };
  }, [socket, fetchAnalytics]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-rail-orange" />
        <span className="text-sm font-medium">Aggregating Divisional Command Telemetry...</span>
      </div>
    );
  }

  const summary = data?.summary || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-rail-navy">Divisional Admin Command Analytics</h1>
          <p className="text-sm text-slate-600">
            Real-time SLA compliance, train/station heatmaps, escalated alerts, and AI Vision audit logs.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAnalytics}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rail-navy hover:bg-rail-indigo text-white text-xs font-semibold shadow-sm"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Telemetry
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase">Master Tickets</p>
          <p className="text-2xl font-bold text-rail-navy mt-1">{summary.totalIncidents || 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">{summary.openCount || 0} active open</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            SLA Compliance
          </p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{summary.slaComplianceRate ?? 100}%</p>
          <p className="text-[11px] text-slate-500 mt-1">Non-escalated rate</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
            Active Escalated
          </p>
          <p className="text-2xl font-bold text-red-600 mt-1">{summary.activeEscalatedCount || 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">{summary.escalatedCount || 0} total breached</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <XOctagon className="w-3.5 h-3.5 text-rose-500" />
            AI Audit Rejects
          </p>
          <p className="text-2xl font-bold text-rose-600 mt-1">{summary.aiAuditRejectionRate ?? 0}%</p>
          <p className="text-[11px] text-slate-500 mt-1">{summary.aiAuditFailedCount || 0} currently flagged</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-500" />
            Avg Resolution
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{summary.avgResolutionMinutes || 0}m</p>
          <p className="text-[11px] text-slate-500 mt-1">From creation to AI close</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-purple-500" />
            Duplicates Saved
          </p>
          <p className="text-2xl font-bold text-purple-600 mt-1">{summary.clusteredReportsSaved || 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.totalAffectedPassengers || 0} passengers covered
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Distribution Bar Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-rail-navy text-sm uppercase tracking-wider mb-4">
            Incidents & Escalations by Department Category
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byCategory || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="count" name="Total Tickets" fill="#0B1F3A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="escalated" name="SLA Escalated" fill="#EF4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Breakdown Pie Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-rail-navy text-sm uppercase tracking-wider mb-4">
            Ticket Lifecycle Status Breakdown
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.byStatus || []}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                  label={({ status, count }) => `${status}: ${count}`}
                >
                  {(data?.byStatus || []).map((entry, index) => (
                    <Cell key={entry.status} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily Volume & SLA Breach Line Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-rail-navy text-sm uppercase tracking-wider mb-4">
            Daily Incident Volume vs. SLA Escalations (14 Days)
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.dailyTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="total" name="Total Reported" stroke="#0B1F3A" strokeWidth={2.5} />
                <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#10B981" strokeWidth={2.5} />
                <Line type="monotone" dataKey="escalated" name="SLA Breached" stroke="#EF4444" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Train Hotspot Heatmap Bar Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-rail-navy text-sm uppercase tracking-wider mb-4">
            Train Route Incident Heatmap
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byTrain || []} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis dataKey="trainNumber" type="category" tick={{ fontSize: 12 }} width={60} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Master Incidents" fill="#F97316" radius={[0, 6, 6, 0]} />
                <Bar dataKey="passengersImpacted" name="Total Passengers" fill="#6366F1" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Escalated Alerts */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-red-700 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            Live SLA Escalated Alerts
          </h2>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-800">
            {data?.recentEscalations?.length || 0} Active
          </span>
        </div>

        {!data?.recentEscalations?.length ? (
          <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-4 text-center">
            No active SLA escalations. All stations operating within SLA targets.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.recentEscalations.map((esc) => (
              <div
                key={esc._id}
                className="border border-red-200 bg-red-50/60 rounded-xl p-3.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-red-900">{esc.incidentId}</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                      Sev {esc.severityScore}/5
                    </span>
                    <span className="text-xs font-semibold text-red-800">{esc.category}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-800">{esc.aiSummary}</p>
                  <p className="text-[11px] text-slate-600">
                    Train {esc.trainNumber} ({esc.coachNumber}) • Station {esc.nextTargetStation} •{' '}
                    {esc.affectedPassengerCount} affected
                  </p>
                </div>
                <span className="text-[11px] font-mono font-semibold text-red-700 shrink-0">
                  {esc.escalatedAt ? new Date(esc.escalatedAt).toLocaleTimeString() : 'BREACHED'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AI Vision Before-vs-After Audit Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-rail-navy flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-rail-orange" />
            AI Vision "Before vs. After" Closure Audit Logs
          </h2>
          <span className="text-xs text-slate-500">Latest {data?.aiAuditLogs?.length || 0} audits</span>
        </div>

        {!data?.aiAuditLogs?.length ? (
          <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-4 text-center">
            No AI Vision resolution audits logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2.5 pr-4">Ticket</th>
                  <th className="py-2.5 pr-4">Category / Staff</th>
                  <th className="py-2.5 pr-4">Verdict</th>
                  <th className="py-2.5 pr-4">Confidence</th>
                  <th className="py-2.5 pr-4">AI Audit Remarks</th>
                  <th className="py-2.5 pr-4">Evidence</th>
                  <th className="py-2.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.aiAuditLogs.map((log, idx) => (
                  <tr key={`${log.incidentId}-${idx}`} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-bold text-rail-navy whitespace-nowrap">
                      {log.incidentId}
                      <div className="text-[11px] font-normal text-slate-500">
                        {log.trainNumber} • {log.coachNumber}
                      </div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-800">{log.category}</span>
                      <div className="text-[11px] text-slate-500">{log.staffName || 'Staff'}</div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold ${
                          log.verified
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {log.verified ? 'VERIFIED' : 'REJECTED'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono font-semibold">
                      {Math.round((log.confidence || 0) * 100)}%
                    </td>
                    <td className="py-3 pr-4 max-w-xs text-slate-700">{log.remarks}</td>
                    <td className="py-3 pr-4 whitespace-nowrap space-x-2">
                      {log.beforeImageUrl && (
                        <a
                          href={log.beforeImageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-sky-600 hover:underline font-medium"
                        >
                          Before <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {log.afterImageUrl && (
                        <a
                          href={log.afterImageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-emerald-600 hover:underline font-medium"
                        >
                          After <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </td>
                    <td className="py-3 text-slate-500 whitespace-nowrap">
                      {log.auditedAt ? new Date(log.auditedAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminAnalytics;
