import React from 'react';
import { WifiOff, RefreshCw, CloudUpload, CheckCircle2 } from 'lucide-react';
import { useOfflineQueue } from '../hooks/useOfflineQueue';

const OfflineSyncBanner = () => {
  const { isOnline, pendingComplaints, isSyncing, syncPendingComplaints } = useOfflineQueue();

  if (isOnline && pendingComplaints.length === 0 && !isSyncing) {
    return null;
  }

  return (
    <div
      className={`w-full px-4 py-2.5 text-sm font-medium border-b transition-colors ${
        !isOnline
          ? 'bg-amber-50 border-amber-200 text-amber-900'
          : isSyncing
          ? 'bg-sky-50 border-sky-200 text-sky-900'
          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
      }`}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {!isOnline ? (
            <>
              <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Tunnel / Low-Network Mode:</strong> You are currently offline. Complaints & photos are saved locally in{' '}
                <code className="bg-amber-100 px-1.5 py-0.5 rounded text-xs">pendingComplaints</code> and will auto-sync on reconnect.
              </span>
            </>
          ) : isSyncing ? (
            <>
              <RefreshCw className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
              <span>
                Network restored! Syncing <strong>{pendingComplaints.length}</strong> queued complaint(s) with AI Triage & Station Dispatch...
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>{pendingComplaints.length}</strong> offline complaint(s) ready to sync.
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {pendingComplaints.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/80 border border-current/20">
              <CloudUpload className="w-3.5 h-3.5" />
              {pendingComplaints.length} Queued
            </span>
          )}

          {isOnline && pendingComplaints.length > 0 && !isSyncing && (
            <button
              type="button"
              onClick={syncPendingComplaints}
              className="px-3 py-1 rounded-md text-xs font-semibold bg-rail-navy text-white hover:bg-rail-indigo transition-colors"
            >
              Sync Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default OfflineSyncBanner;
