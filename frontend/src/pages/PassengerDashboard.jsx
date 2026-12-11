import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  UploadCloud,
  Send,
  TrainFront,
  MapPin,
  Users,
  ThumbsUp,
  Star,
  Loader2,
  X,
  Volume2,
  WifiOff,
  Sparkles,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { fileToDataUri, useOfflineQueue } from '../hooks/useOfflineQueue';
import StatusTimeline from '../components/StatusTimeline';

const SPEECH_LOCALE_MAP = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Malayalam: 'ml-IN',
};

const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam'];

const PassengerDashboard = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();
  const { isOnline, enqueueComplaint } = useOfflineQueue();

  const [trains, setTrains] = useState([]);
  const [selectedTrainNumber, setSelectedTrainNumber] = useState('');
  const [coachNumber, setCoachNumber] = useState('');
  const [pnr, setPnr] = useState('');
  const [currentStationCode, setCurrentStationCode] = useState('');
  const [predictedStation, setPredictedStation] = useState(null);

  const [language, setLanguage] = useState(user?.preferredLanguage || 'English');
  const [complaintText, setComplaintText] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [audioFile, setAudioFile] = useState(null);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [myIncidents, setMyIncidents] = useState([]);
  const [coachIncidents, setCoachIncidents] = useState([]);
  const [loadingIncidents, setLoadingIncidents] = useState(true);

  const [ratingDrafts, setRatingDrafts] = useState({});

  const selectedTrain = trains.find((t) => t.trainNumber === selectedTrainNumber) || null;

  const fetchTrains = useCallback(async () => {
    try {
      const { data } = await api.get('/trains');
      const list = data.trains || [];
      setTrains(list);
      localStorage.setItem('railmadad_cached_trains', JSON.stringify(list));
      if (list.length > 0 && !selectedTrainNumber) {
        setSelectedTrainNumber(list[0].trainNumber);
        setCoachNumber(list[0].coaches?.[0] || 'B1');
      }
    } catch {
      const cached = localStorage.getItem('railmadad_cached_trains');
      if (cached) {
        const list = JSON.parse(cached);
        setTrains(list);
        if (list.length > 0 && !selectedTrainNumber) {
          setSelectedTrainNumber(list[0].trainNumber);
          setCoachNumber(list[0].coaches?.[0] || 'B1');
        }
      }
    }
  }, [selectedTrainNumber]);

  const fetchMyIncidents = useCallback(async () => {
    if (!navigator.onLine) {
      setLoadingIncidents(false);
      return;
    }
    try {
      const { data } = await api.get('/incidents?mineOnly=true');
      setMyIncidents(data.incidents || []);
    } catch {
      // Silently preserve existing state when offline
    } finally {
      setLoadingIncidents(false);
    }
  }, []);

  const fetchCoachIncidents = useCallback(async () => {
    if (!selectedTrainNumber || !navigator.onLine) return;
    try {
      const params = new URLSearchParams({ trainNumber: selectedTrainNumber });
      if (coachNumber) params.set('coachNumber', coachNumber);
      const { data } = await api.get(`/incidents?${params.toString()}`);
      setCoachIncidents(data.incidents || []);
    } catch {
      // ignore offline
    }
  }, [selectedTrainNumber, coachNumber]);

  useEffect(() => {
    fetchTrains();
    fetchMyIncidents();
  }, [fetchTrains, fetchMyIncidents]);

  useEffect(() => {
    fetchCoachIncidents();
  }, [fetchCoachIncidents]);

  // Listen for automatic offline queue sync completion
  useEffect(() => {
    const onSynced = () => {
      fetchMyIncidents();
      fetchCoachIncidents();
    };
    window.addEventListener('railmadad:offline-synced', onSynced);
    return () => window.removeEventListener('railmadad:offline-synced', onSynced);
  }, [fetchMyIncidents, fetchCoachIncidents]);

  // Predict Station-Ahead major junction whenever train or current station changes
  useEffect(() => {
    if (!selectedTrainNumber || !navigator.onLine) return;
    let active = true;
    const fetchPrediction = async () => {
      try {
        const query = currentStationCode ? `?currentStation=${currentStationCode}` : '';
        const { data } = await api.get(`/trains/${selectedTrainNumber}/next-station${query}`);
        if (active) setPredictedStation(data.prediction);
      } catch {
        if (active) setPredictedStation(null);
      }
    };
    fetchPrediction();
    return () => {
      active = false;
    };
  }, [selectedTrainNumber, currentStationCode]);

  // Real-time Socket.io updates for passenger incidents & coach feed
  useEffect(() => {
    if (!socket) return undefined;

    const subscribeTrain = () => {
      if (selectedTrainNumber) {
        socket.emit('train:subscribe', selectedTrainNumber);
      }
    };

    subscribeTrain();

    const upsertIncident = (updated) => {
      setMyIncidents((prev) => {
        const isMine =
          String(updated.createdBy?._id || updated.createdBy) === String(user?._id) ||
          updated.reports?.some((r) => String(r.userId?._id || r.userId) === String(user?._id));
        if (!isMine) return prev;
        const exists = prev.some((i) => i._id === updated._id);
        return exists ? prev.map((i) => (i._id === updated._id ? updated : i)) : [updated, ...prev];
      });

      setCoachIncidents((prev) => {
        if (updated.trainNumber !== selectedTrainNumber) return prev;
        if (coachNumber && updated.coachNumber !== coachNumber) return prev;
        if (updated.status === 'Resolved') {
          return prev.filter((i) => i._id !== updated._id);
        }
        const exists = prev.some((i) => i._id === updated._id);
        return exists ? prev.map((i) => (i._id === updated._id ? updated : i)) : [updated, ...prev];
      });
    };

    socket.on('connect', subscribeTrain);
    socket.on('incident:created', upsertIncident);
    socket.on('incident:clustered', upsertIncident);
    socket.on('incident:updated', upsertIncident);
    socket.on('incident:resolved', upsertIncident);
    socket.on('incident:audit_failed', upsertIncident);
    socket.on('incident:escalated', upsertIncident);

    return () => {
      socket.off('connect', subscribeTrain);
      socket.off('incident:created', upsertIncident);
      socket.off('incident:clustered', upsertIncident);
      socket.off('incident:updated', upsertIncident);
      socket.off('incident:resolved', upsertIncident);
      socket.off('incident:audit_failed', upsertIncident);
      socket.off('incident:escalated', upsertIncident);
    };
  }, [socket, selectedTrainNumber, coachNumber, user?._id]);

  // Web Speech API Voice-to-Text
  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      addToast({
        type: 'warning',
        title: 'Voice Input Unsupported',
        message: 'Your browser does not support Web Speech API. Please type or upload an audio clip.',
      });
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = SPEECH_LOCALE_MAP[language] || 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = (event) => {
      setIsListening(false);
      addToast({
        type: 'error',
        title: 'Voice Recognition Error',
        message: `Microphone error: ${event.error}`,
      });
    };
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setComplaintText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleImagePick = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast({ type: 'error', title: 'Invalid File', message: 'Please attach a valid image (JPEG, PNG, WEBP).' });
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const resetForm = () => {
    setComplaintText('');
    setImageFile(null);
    setImagePreview('');
    setAudioFile(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedTrainNumber || !coachNumber || !complaintText.trim()) {
      addToast({
        type: 'warning',
        title: 'Missing Details',
        message: 'Select a train, coach, and describe the issue.',
      });
      return;
    }

    // Offline Tunnel Queue Path
    if (!navigator.onLine) {
      setSubmitting(true);
      try {
        const imageDataUri = imageFile ? await fileToDataUri(imageFile) : null;
        const audioDataUri = audioFile ? await fileToDataUri(audioFile) : null;

        enqueueComplaint({
          trainNumber: selectedTrainNumber,
          coachNumber,
          pnr,
          text: complaintText.trim(),
          language,
          currentStationCode,
          imageDataUri,
          audioDataUri,
        });

        addToast({
          type: 'warning',
          title: 'Saved to Offline Queue',
          message: 'No internet detected. Saved in localStorage (pendingComplaints) and will sync automatically.',
          duration: 6000,
        });
        resetForm();
      } catch (err) {
        addToast({ type: 'error', title: 'Offline Save Failed', message: err.message });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Online Live API Submission
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('trainNumber', selectedTrainNumber);
      formData.append('coachNumber', coachNumber);
      formData.append('pnr', pnr);
      formData.append('text', complaintText.trim());
      formData.append('language', language);
      if (currentStationCode) formData.append('currentStationCode', currentStationCode);
      if (imageFile) formData.append('image', imageFile);
      if (audioFile) formData.append('audio', audioFile);

      const { data } = await api.post('/incidents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      addToast({
        type: 'success',
        title: data.clustered ? `Clustered: ${data.incident.incidentId}` : `Dispatched: ${data.incident.incidentId}`,
        message: data.message,
        duration: 6500,
      });

      resetForm();
      fetchMyIncidents();
      fetchCoachIncidents();
    } catch (err) {
      // Fallback to offline queue if network dropped mid-request
      if (!err.response) {
        const imageDataUri = imageFile ? await fileToDataUri(imageFile) : null;
        const audioDataUri = audioFile ? await fileToDataUri(audioFile) : null;
        enqueueComplaint({
          trainNumber: selectedTrainNumber,
          coachNumber,
          pnr,
          text: complaintText.trim(),
          language,
          currentStationCode,
          imageDataUri,
          audioDataUri,
        });
        addToast({
          type: 'warning',
          title: 'Network Interrupted — Queued Locally',
          message: 'Saved in pendingComplaints and will auto-sync when connection stabilizes.',
        });
        resetForm();
      } else {
        addToast({
          type: 'error',
          title: 'Submission Rejected',
          message: err.response?.data?.message || 'Unable to process complaint.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (incidentId) => {
    try {
      const { data } = await api.post(`/incidents/${incidentId}/upvote`);
      addToast({ type: 'success', title: 'Upvoted Incident', message: data.message });
      fetchCoachIncidents();
      fetchMyIncidents();
    } catch (err) {
      addToast({
        type: 'warning',
        title: 'Cannot Upvote',
        message: err.response?.data?.message || 'Already upvoted or resolved.',
      });
    }
  };

  const handleRate = async (incidentId) => {
    const draft = ratingDrafts[incidentId];
    if (!draft?.score) return;
    try {
      const { data } = await api.post(`/incidents/${incidentId}/rate`, {
        score: draft.score,
        feedback: draft.feedback || '',
      });
      setMyIncidents((prev) => prev.map((i) => (i._id === incidentId ? data.incident : i)));
      addToast({ type: 'success', title: 'Feedback Recorded', message: data.message });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Rating Failed',
        message: err.response?.data?.message || 'Could not submit rating.',
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-rail-navy">Passenger Assistance & Incident Desk</h1>
          <p className="text-sm text-slate-600">
            Multilingual AI triage, automatic co-passenger clustering, and predictive next-junction dispatch.
          </p>
        </div>

        {predictedStation && (
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm flex items-center gap-3">
            <MapPin className="w-5 h-5 text-rail-orange shrink-0" />
            <div className="text-xs">
              <p className="text-slate-500 font-medium">Next Major Halt Dispatch (&ge;5m halt)</p>
              <p className="font-bold text-rail-navy">
                {predictedStation.stationName} ({predictedStation.stationCode}) • ETA {predictedStation.arrivalTime} ({predictedStation.haltMinutes}m halt)
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Multimodal Complaint Form */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 sticky top-20"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-bold text-rail-navy flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-rail-orange" />
                Report Onboard Issue
              </h2>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  <WifiOff className="w-3 h-3" />
                  Offline Queue Ready
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Train *</label>
                <select
                  value={selectedTrainNumber}
                  onChange={(e) => {
                    const num = e.target.value;
                    setSelectedTrainNumber(num);
                    const found = trains.find((t) => t.trainNumber === num);
                    if (found?.coaches?.length) setCoachNumber(found.coaches[0]);
                    setCurrentStationCode('');
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-rail-orange focus:outline-none"
                >
                  {trains.map((t) => (
                    <option key={t.trainNumber} value={t.trainNumber}>
                      {t.trainNumber} — {t.trainName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">Coach *</label>
                <select
                  value={coachNumber}
                  onChange={(e) => setCoachNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-rail-orange focus:outline-none"
                >
                  {(selectedTrain?.coaches || ['A1', 'B1', 'B2', 'S1', 'S2']).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  PNR (Optional)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={pnr}
                  onChange={(e) => setPnr(e.target.value.replace(/\D/g, ''))}
                  placeholder="10-digit PNR"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-rail-orange focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Last Passed Station
                </label>
                <select
                  value={currentStationCode}
                  onChange={(e) => setCurrentStationCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-rail-orange focus:outline-none"
                >
                  <option value="">Auto (Current IST Time)</option>
                  {(selectedTrain?.stops || []).map((s) => (
                    <option key={s.stationCode} value={s.stationCode}>
                      {s.stationCode} — {s.stationName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold uppercase text-slate-600">
                  Complaint Language & Voice Input
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white font-medium"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <textarea
                  rows={4}
                  required
                  value={complaintText}
                  onChange={(e) => setComplaintText(e.target.value)}
                  placeholder={`Describe the issue in ${language} (e.g., AC not cooling, toilet overflowing, medical need, sparking socket)...`}
                  className="w-full p-3 pr-12 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-rail-orange focus:outline-none"
                />
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title={isListening ? 'Stop voice dictation' : `Speak in ${language}`}
                  className={`absolute right-2.5 bottom-2.5 p-2 rounded-lg transition-colors ${
                    isListening
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-slate-100 hover:bg-rail-orange hover:text-white text-slate-700'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
              {isListening && (
                <p className="text-[11px] text-red-600 font-semibold mt-1">
                  Listening in {language}... Speak clearly into your microphone.
                </p>
              )}
            </div>

            {/* Drag & Drop Photo Upload */}
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Evidence Photo (Drag & Drop)
              </label>
              {imagePreview ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200">
                  <img src={imagePreview} alt="Complaint evidence" className="w-full h-36 object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview('');
                    }}
                    className="absolute top-2 right-2 p-1 rounded-full bg-slate-900/70 text-white hover:bg-red-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleImagePick(e.dataTransfer.files?.[0]);
                  }}
                  className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-rail-orange rounded-xl p-4 cursor-pointer bg-slate-50 transition-colors"
                >
                  <UploadCloud className="w-6 h-6 text-rail-orange mb-1" />
                  <span className="text-xs font-medium text-slate-700">
                    Drag & drop photo or click to upload
                  </span>
                  <span className="text-[11px] text-slate-400">Used by AI Vision for triage & closure audit</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleImagePick(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>

            {/* Optional Audio Clip */}
            <div className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <Volume2 className="w-4 h-4 text-rail-navy" />
                {audioFile ? audioFile.name : 'Optional Audio Recording'}
              </span>
              <label className="text-rail-orange font-semibold cursor-pointer hover:underline">
                {audioFile ? 'Change' : 'Attach Audio'}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-rail-navy hover:bg-rail-indigo text-white font-semibold text-sm shadow-md transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  AI Analyzing & Dispatching...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  {isOnline ? 'Submit to RailMadad AI Command' : 'Save to Offline Sync Queue'}
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right: Active Coach Feed + My Complaints Timeline */}
        <div className="lg:col-span-7 space-y-6">
          {/* Active Coach Incidents (Upvote / Duplicate Prevention) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-bold text-rail-navy flex items-center gap-2">
                  <TrainFront className="w-4 h-4 text-rail-orange" />
                  Active Incidents in Train {selectedTrainNumber || '—'} ({coachNumber || '—'})
                </h2>
                <p className="text-xs text-slate-500">
                  Already experiencing this issue? Upvote to boost priority instead of creating a duplicate ticket.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {coachIncidents.length} Active
              </span>
            </div>

            {coachIncidents.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-4 text-center">
                No active open complaints for this coach right now.
              </p>
            ) : (
              <div className="space-y-3">
                {coachIncidents.map((inc) => {
                  const alreadyVoted =
                    String(inc.createdBy?._id || inc.createdBy) === String(user?._id) ||
                    inc.upvotedBy?.includes(user?._id);

                  return (
                    <div
                      key={inc._id}
                      className="border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-rail-navy">{inc.incidentId}</span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                            {inc.category} • Sev {inc.severityScore}/5
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                            <Users className="w-3 h-3" />
                            {inc.affectedPassengerCount} Affected
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-800">{inc.aiSummary}</p>
                        <p className="text-[11px] text-slate-500">
                          Status: <strong>{inc.status}</strong> • Dispatch Halt: <strong>{inc.nextTargetStation}</strong>
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={alreadyVoted}
                        onClick={() => handleUpvote(inc._id)}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          alreadyVoted
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            : 'bg-rail-orange hover:bg-rail-amber text-white shadow-sm'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        {alreadyVoted ? 'Reported/Upvoted' : 'Upvote (+1)'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* My Submitted Complaints & Live Status Tracker */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-rail-navy">My Live Complaint Tracker</h2>
              <span className="text-xs font-semibold text-slate-500">{myIncidents.length} Ticket(s)</span>
            </div>

            {loadingIncidents ? (
              <div className="py-10 flex items-center justify-center text-slate-500 text-sm gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-rail-orange" />
                Loading live status tracker...
              </div>
            ) : myIncidents.length === 0 ? (
              <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-6 text-center">
                You have not submitted any complaints yet.
              </p>
            ) : (
              <div className="space-y-4">
                {myIncidents.map((inc) => {
                  const draft = ratingDrafts[inc._id] || { score: 0, feedback: '' };
                  return (
                    <div key={inc._id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-rail-navy">{inc.incidentId}</span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              Train {inc.trainNumber} • Coach {inc.coachNumber}
                            </span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                              {inc.category} ({inc.subCategory})
                            </span>
                            {inc.affectedPassengerCount > 1 && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                                <Users className="w-3 h-3" />
                                {inc.affectedPassengerCount} Passengers Affected
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 mt-1.5">{inc.aiSummary}</p>
                        </div>

                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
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

                      <StatusTimeline incident={inc} />

                      {(inc.beforeImageUrl || inc.afterImageUrl) && (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          {inc.beforeImageUrl && (
                            <div>
                              <p className="text-[11px] font-semibold text-slate-500 mb-1">Before Photo</p>
                              <img
                                src={inc.beforeImageUrl}
                                alt="Before"
                                className="w-full h-28 object-cover rounded-lg border border-slate-200"
                              />
                            </div>
                          )}
                          {inc.afterImageUrl && (
                            <div>
                              <p className="text-[11px] font-semibold text-emerald-700 mb-1">
                                Resolution Photo
                              </p>
                              <img
                                src={inc.afterImageUrl}
                                alt="After"
                                className="w-full h-28 object-cover rounded-lg border border-emerald-200"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Passenger Resolution Rating */}
                      {inc.status === 'Resolved' && (
                        <div className="pt-2 border-t border-slate-100">
                          {inc.rating?.score ? (
                            <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 px-3 py-2 rounded-lg">
                              <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                              <span>
                                You rated this resolution <strong>{inc.rating.score}/5</strong>
                                {inc.rating.feedback ? ` — "${inc.rating.feedback}"` : ''}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 p-3 rounded-lg">
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-semibold text-slate-700 mr-1">Rate Fix:</span>
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() =>
                                      setRatingDrafts((prev) => ({
                                        ...prev,
                                        [inc._id]: { ...draft, score: star },
                                      }))
                                    }
                                    className="p-0.5"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        star <= draft.score
                                          ? 'fill-amber-400 text-amber-500'
                                          : 'text-slate-300'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                              <input
                                type="text"
                                placeholder="Optional feedback..."
                                value={draft.feedback}
                                onChange={(e) =>
                                  setRatingDrafts((prev) => ({
                                    ...prev,
                                    [inc._id]: { ...draft, feedback: e.target.value },
                                  }))
                                }
                                className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                              />
                              <button
                                type="button"
                                disabled={!draft.score}
                                onClick={() => handleRate(inc._id)}
                                className="px-3 py-1 rounded-md bg-rail-navy text-white text-xs font-semibold disabled:opacity-50"
                              >
                                Submit Rating
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PassengerDashboard;
