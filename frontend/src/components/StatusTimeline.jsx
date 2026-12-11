import React from 'react';
import { Check, Clock, Wrench, AlertTriangle, ShieldCheck, XOctagon } from 'lucide-react';

const STEPS = [
  { key: 'Open', label: 'AI Triaged & Dispatched' },
  { key: 'Assigned', label: 'Staff Accepted' },
  { key: 'In-Progress', label: 'Resolution Underway' },
  { key: 'Resolved', label: 'AI Verified & Closed' },
];

const StatusTimeline = ({ incident }) => {
  const { status, isEscalated, aiResolutionAudit, nextTargetStation, nextTargetStationDetails } = incident;

  const getStepIndex = () => {
    if (status === 'Resolved') return 3;
    if (status === 'In-Progress' || status === 'AI-Audit-Failed') return 2;
    if (status === 'Assigned') return 1;
    return 0;
  };

  const activeIdx = getStepIndex();

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
          Live Resolution Timeline
        </span>
        <div className="flex items-center gap-2">
          {isEscalated && status !== 'Resolved' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">
              <AlertTriangle className="w-3 h-3" />
              SLA Escalated
            </span>
          )}
          {status === 'AI-Audit-Failed' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
              <XOctagon className="w-3 h-3" />
              AI Audit Rejected Closure
            </span>
          )}
          <span className="text-[11px] font-medium text-slate-600">
            Target Halt: <strong>{nextTargetStationDetails?.stationName || nextTargetStation}</strong> ({nextTargetStationDetails?.arrivalTime || 'ETA'})
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STEPS.map((step, idx) => {
          const completed = idx < activeIdx || (idx === 3 && status === 'Resolved');
          const current = idx === activeIdx && status !== 'Resolved';

          return (
            <div
              key={step.key}
              className={`rounded-lg p-2.5 border text-xs flex items-center gap-2 ${
                completed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : current
                  ? status === 'AI-Audit-Failed' && idx === 2
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-orange-50 border-orange-300 text-rail-navy'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                  completed
                    ? 'bg-emerald-600 text-white'
                    : current
                    ? 'bg-rail-orange text-white'
                    : 'bg-slate-200 text-slate-500'
                }`}
              >
                {completed ? (
                  <Check className="w-3.5 h-3.5" />
                ) : idx === 2 ? (
                  <Wrench className="w-3 h-3" />
                ) : idx === 3 ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3 h-3" />
                )}
              </div>
              <span className="font-semibold leading-tight">{step.label}</span>
            </div>
          );
        })}
      </div>

      {aiResolutionAudit?.remarks && (
        <div
          className={`mt-2.5 text-xs px-3 py-2 rounded-lg border ${
            aiResolutionAudit.verified
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <strong>AI Vision Audit ({Math.round((aiResolutionAudit.confidence || 0) * 100)}% confidence):</strong>{' '}
          {aiResolutionAudit.remarks}
        </div>
      )}
    </div>
  );
};

export default StatusTimeline;
