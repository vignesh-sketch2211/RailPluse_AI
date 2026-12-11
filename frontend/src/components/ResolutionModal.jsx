import React, { useState } from 'react';
import { X, UploadCloud, ShieldCheck, AlertOctagon, Loader2, Camera } from 'lucide-react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

const ResolutionModal = ({ incident, onClose, onResolved }) => {
  const { addToast } = useToast();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [auditError, setAuditError] = useState(null);

  if (!incident) return null;

  const handleFileSelect = (selected) => {
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      addToast({ type: 'error', title: 'Invalid File', message: 'Please upload a JPEG, PNG, or WEBP image.' });
      return;
    }
    setFile(selected);
    setAuditError(null);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    handleFileSelect(dropped);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      addToast({
        type: 'warning',
        title: 'Resolution Photo Required',
        message: 'Upload an "After" photo for AI Vision Before-vs-After verification.',
      });
      return;
    }

    setSubmitting(true);
    setAuditError(null);

    try {
      const formData = new FormData();
      formData.append('afterImage', file);

      const { data } = await api.post(`/incidents/${incident._id}/resolve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      addToast({
        type: 'success',
        title: `Verified & Resolved: ${incident.incidentId}`,
        message: `AI Vision Confidence: ${Math.round((data.audit?.confidenceScore || 0) * 100)}% — ${data.audit?.auditNotes}`,
        duration: 7000,
      });

      onResolved(data.incident);
      onClose();
    } catch (err) {
      const errData = err.response?.data;
      if (err.response?.status === 422) {
        setAuditError({
          remarks: errData?.audit?.auditNotes || errData?.message,
          confidence: errData?.audit?.confidenceScore,
        });
        if (errData?.incident) {
          onResolved(errData.incident);
        }
        addToast({
          type: 'error',
          title: 'AI Vision Audit Rejected Closure',
          message: errData?.audit?.auditNotes || 'Issue appears unresolved or image unrelated.',
          duration: 8000,
        });
      } else {
        addToast({
          type: 'error',
          title: 'Resolution Failed',
          message: errData?.message || 'Unable to process resolution request.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200">
        <div className="bg-rail-navy text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-rail-orange" />
            <div>
              <h3 className="font-bold text-base">AI Vision "Before vs. After" Closure Audit</h3>
              <p className="text-xs text-slate-300">
                {incident.incidentId} • Train {incident.trainNumber} ({incident.coachNumber}) • {incident.category}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded-lg hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm">
            <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Reported Issue Summary</p>
            <p className="text-slate-900 font-medium">{incident.aiSummary}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Before Photo */}
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <p className="text-xs font-semibold text-slate-600 uppercase mb-2">
                1. Passenger "Before" Photo
              </p>
              {incident.beforeImageUrl ? (
                <img
                  src={incident.beforeImageUrl}
                  alt="Before incident evidence"
                  className="w-full h-44 object-cover rounded-lg border border-slate-200"
                />
              ) : (
                <div className="w-full h-44 rounded-lg border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 text-xs p-4 text-center">
                  <Camera className="w-6 h-6 mb-1.5 opacity-60" />
                  No before photo attached by passenger. AI will audit your After photo against the ticket summary.
                </div>
              )}
            </div>

            {/* After Photo Upload */}
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <p className="text-xs font-semibold text-slate-600 uppercase mb-2">
                2. Staff "After" Resolution Photo *
              </p>
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                className="w-full h-44 rounded-lg border-2 border-dashed border-rail-navy/30 hover:border-rail-orange bg-white flex flex-col items-center justify-center cursor-pointer transition-colors overflow-hidden relative"
              >
                {previewUrl ? (
                  <img src={previewUrl} alt="After resolution preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center px-4">
                    <UploadCloud className="w-7 h-7 text-rail-orange mx-auto mb-1.5" />
                    <p className="text-xs font-semibold text-slate-700">Click or drag & drop After photo</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">JPEG, PNG, WEBP up to 8MB</p>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          {auditError && (
            <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 flex items-start gap-3">
              <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 space-y-1">
                <p className="font-bold text-sm">AI Vision Audit Rejected Closure (Flagged: AI-Audit-Failed)</p>
                <p>{auditError.remarks}</p>
                {auditError.confidence !== undefined && (
                  <p className="font-semibold">
                    Audit Confidence: {Math.round(auditError.confidence * 100)}%
                  </p>
                )}
                <p className="text-rose-700 pt-1">
                  Please genuinely fix the issue and upload a clear resolution photograph.
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !file}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-sm transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running AI Vision Audit...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Submit for AI Audit & Close
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ResolutionModal;
