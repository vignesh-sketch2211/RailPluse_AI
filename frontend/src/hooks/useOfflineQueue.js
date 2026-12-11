import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const STORAGE_KEY = 'pendingComplaints';

const readQueue = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeQueue = (items) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
};

/**
 * Converts a File/Blob to a base64 Data URI for offline localStorage persistence.
 */
export const fileToDataUri = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file for offline storage.'));
    reader.readAsDataURL(file);
  });

export const useOfflineQueue = () => {
  const { token } = useAuth();
  const { addToast } = useToast();
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [pendingComplaints, setPendingComplaints] = useState(() => readQueue());
  const [isSyncing, setIsSyncing] = useState(false);
  const syncingRef = useRef(false);

  const enqueueComplaint = useCallback((complaintPayload) => {
    const item = {
      offlineId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      queuedAt: new Date().toISOString(),
      ...complaintPayload,
    };
    const next = [...readQueue(), item];
    writeQueue(next);
    setPendingComplaints(next);
    window.dispatchEvent(new CustomEvent('railmadad:queue-updated'));
    return item;
  }, []);

  const syncPendingComplaints = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine || !token) return;
    const queue = readQueue();
    if (queue.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);

    const remaining = [];
    let syncedCount = 0;

    for (const item of queue) {
      try {
        const { data } = await api.post('/incidents', {
          trainNumber: item.trainNumber,
          coachNumber: item.coachNumber,
          pnr: item.pnr || '',
          text: item.text,
          language: item.language || 'English',
          currentStationCode: item.currentStationCode || '',
          imageDataUri: item.imageDataUri || null,
          audioDataUri: item.audioDataUri || null,
        });

        syncedCount += 1;
        addToast({
          type: 'success',
          title: `Offline Complaint Synced (${data.incident?.incidentId || 'Ticket Created'})`,
          message: data.clustered
            ? `Clustered into active incident at ${data.incident?.nextTargetStation}`
            : `Dispatched to ${data.incident?.nextTargetStationDetails?.stationName || data.incident?.nextTargetStation}`,
          duration: 6000,
        });
      } catch (err) {
        // Keep in queue only if network failure; drop if server rejected (400/422) so it doesn't poison queue
        if (!err.response) {
          remaining.push(item);
        } else {
          addToast({
            type: 'error',
            title: 'Offline Complaint Rejected on Sync',
            message: err.response?.data?.message || 'Could not process queued complaint.',
          });
        }
      }
    }

    writeQueue(remaining);
    setPendingComplaints(remaining);
    window.dispatchEvent(new CustomEvent('railmadad:queue-updated'));
    syncingRef.current = false;
    setIsSyncing(false);

    if (syncedCount > 0) {
      window.dispatchEvent(new CustomEvent('railmadad:offline-synced'));
    }
  }, [token, addToast]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      addToast({
        type: 'info',
        title: 'Network Restored',
        message:
          readQueue().length > 0
            ? `Syncing ${readQueue().length} queued complaint(s) to RailMadad Command...`
            : 'Live connection to RailMadad AI Command restored.',
      });
      syncPendingComplaints();
    };

    const handleOffline = () => {
      setIsOnline(false);
      addToast({
        type: 'warning',
        title: 'Low/No Network Detected (Tunnel Mode)',
        message: 'Complaints you submit will be saved locally and auto-synced when connectivity returns.',
        duration: 6000,
      });
    };

    const syncLocalState = () => {
      setPendingComplaints(readQueue());
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('railmadad:queue-updated', syncLocalState);

    // Attempt sync on mount if online and items exist
    if (navigator.onLine && token && readQueue().length > 0) {
      syncPendingComplaints();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('railmadad:queue-updated', syncLocalState);
    };
  }, [token, syncPendingComplaints, addToast]);

  return {
    isOnline,
    pendingComplaints,
    isSyncing,
    enqueueComplaint,
    syncPendingComplaints,
  };
};
