import React, { useEffect, useRef, useState } from 'react';
import {
  Radio,
  Send,
  Users,
  Flag,
  Plus,
  StopCircle,
  Settings2,
  Trash2,
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  Globe,
  Camera,
  Film,
  Upload,
  Loader2,
  AlertCircle,
  Heart,
  Share2,
  Pin,
  Maximize2,
  Lock,
  MessageSquareOff,
  MessageSquare,
  ArrowLeft,
  Activity,
  Check,
  Image as ImageIcon,
  UserPlus,
  UserCheck,
  Eye,
  Clock,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { LiveStream, LiveChatMessage, UserProfile } from '../types';
import { KinoPlayer } from './KinoPlayer';

interface LiveViewProps {
  streams: LiveStream[];
  initialMessages: LiveChatMessage[];
  profile: UserProfile | null;
  accessToken?: string;
  following: string[];
  initialStreamId?: string | null;
  onRequireAuth: () => void;
  onToggleFollow: (targetId: string) => void;
  onCreateStream: (payload: {
    title: string;
    description: string;
    playbackUrl: string;
    thumbnailUrl?: string;
    visibility: 'public' | 'private';
    chatEnabled: boolean;
    slowModeSeconds: number;
    blockedWords: string[];
  }) => Promise<LiveStream | null>;
  onUpdateStream: (
    id: string,
    patch: {
      slowModeSeconds?: number;
      blockedWords?: string[];
      chatEnabled?: boolean;
      visibility?: 'public' | 'private';
      playbackUrl?: string;
      thumbnailUrl?: string;
      streamStatus?: LiveStream['streamStatus'];
    }
  ) => Promise<void>;
  onEndStream: (id: string) => Promise<void>;
  onDeleteStream?: (id: string) => Promise<void>;
  onLikeStream: (id: string) => Promise<void>;
  onReportMessage: (msgId: string) => void;
  onReportStream: (streamId: string) => void;
}

type BroadcastMode = 'camera' | 'screen' | 'video' | 'url';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }],
};

function getViewerSessionId(): string {
  try {
    let sid = sessionStorage.getItem('kf_live_client_id');
    if (!sid) {
      sid = `vs-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      sessionStorage.setItem('kf_live_client_id', sid);
    }
    return sid;
  } catch {
    return `vs-${Math.random().toString(36).slice(2)}`;
  }
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

function formatChatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

async function acquireCameraStream(videoDeviceId?: string, audioDeviceId?: string): Promise<{ stream: MediaStream; warning?: string }> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera capture is not supported in this browser window. Use "Video file" or open in a full tab.');
  }
  const videoConstraints: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    ...(videoDeviceId ? { deviceId: { exact: videoDeviceId } } : { facingMode: 'user' }),
  };
  const audioConstraints: boolean | MediaTrackConstraints = audioDeviceId
    ? { deviceId: { exact: audioDeviceId } }
    : true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: audioConstraints });
    return { stream };
  } catch {
    try {
      const videoOnly = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      return { stream: videoOnly, warning: 'Camera started without microphone audio.' };
    } catch {
      throw new Error(
        'Camera permission was denied or unavailable in this preview frame. Open the app in its own tab, grant access, or broadcast a "Video file".'
      );
    }
  }
}

async function acquireScreenStream(): Promise<{ stream: MediaStream; warning?: string }> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Screen sharing is not available here. Open in a desktop browser tab or use "Video file".');
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    return { stream };
  } catch {
    try {
      const videoOnly = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      return { stream: videoOnly, warning: 'Screen share started without system audio.' };
    } catch {
      throw new Error('Screen sharing was cancelled or blocked by permissions.');
    }
  }
}

async function captureVideoSnapshot(videoEl: HTMLVideoElement): Promise<string> {
  try {
    if (videoEl.readyState < 2 || !videoEl.videoWidth) {
      await new Promise<void>((res) => {
        const done = () => res();
        videoEl.addEventListener('loadeddata', done, { once: true });
        setTimeout(done, 1000);
      });
    }
    if (!videoEl.videoWidth) return '';
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = Math.round((videoEl.videoHeight / videoEl.videoWidth) * 640) || 360;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(videoEl, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.65);
  } catch {
    return '';
  }
}

const STATUS_LABEL: Record<LiveStream['streamStatus'], string> = {
  scheduled: 'SCHEDULED',
  preparing: 'PREPARING',
  live: 'LIVE',
  reconnecting: 'RECONNECTING',
  ended: 'ENDED',
  cancelled: 'CANCELLED',
  offline: 'OFFLINE',
};

export function LiveView({
  streams,
  initialMessages,
  profile,
  accessToken,
  following,
  initialStreamId,
  onRequireAuth,
  onToggleFollow,
  onCreateStream,
  onUpdateStream,
  onEndStream,
  onDeleteStream,
  onLikeStream,
  onReportMessage,
  onReportStream,
}: LiveViewProps) {
  const [viewMode, setViewMode] = useState<'discover' | 'watch'>(initialStreamId ? 'watch' : 'discover');
  const [activeId, setActiveId] = useState<string>(initialStreamId || '');
  const [messages, setMessages] = useState<LiveChatMessage[]>(initialMessages);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [viewerCount, setViewerCount] = useState<number>(0);
  const [peakViewerCount, setPeakViewerCount] = useState<number>(0);
  const [totalViewers, setTotalViewers] = useState<number>(0);
  const [copiedShare, setCopiedShare] = useState(false);

  // Live Studio (Host composer)
  const [creating, setCreating] = useState(false);
  const [broadcastMode, setBroadcastMode] = useState<BroadcastMode>('camera');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newVisibility, setNewVisibility] = useState<'public' | 'private'>('public');
  const [newChatEnabled, setNewChatEnabled] = useState(true);
  const [newThumbUrl, setNewThumbUrl] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [newSlow, setNewSlow] = useState(0);
  const [newBlocked, setNewBlocked] = useState('spam, scam');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);

  // Hardware devices
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');
  const [previewReady, setPreviewReady] = useState(false);
  const [starting, setStarting] = useState(false);

  // Video-file broadcast upload state
  const [uploadedLiveVideoUrl, setUploadedLiveVideoUrl] = useState('');
  const [uploadedLiveVideoName, setUploadedLiveVideoName] = useState('');
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadingLiveVideo, setUploadingLiveVideo] = useState(false);

  // Active broadcast & Host dashboard state
  const [broadcastingStreamId, setBroadcastingStreamId] = useState<string | null>(null);
  const [hostTokens, setHostTokens] = useState<Record<string, string>>({});
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [nowTick, setNowTick] = useState(Date.now());
  const [remoteFrame, setRemoteFrame] = useState<string | null>(null);
  const [hasRemoteRtc, setHasRemoteRtc] = useState(false);
  const [rtcStatus, setRtcStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [uploadKbps, setUploadKbps] = useState<number>(0);
  const [switchingVideo, setSwitchingVideo] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [slowDraft, setSlowDraft] = useState(0);
  const [wordsDraft, setWordsDraft] = useState('');
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const liveThumbRef = useRef<HTMLInputElement | null>(null);
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const switchFileRef = useRef<HTMLInputElement | null>(null);
  const lastBytesRef = useRef<{ ts: number; bytes: number }>({ ts: 0, bytes: 0 });

  useEffect(() => {
    if (initialStreamId) {
      setActiveId(initialStreamId);
      setViewMode('watch');
    }
  }, [initialStreamId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshDevices = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      const auds = devices.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
      if (!selectedVideoId && vids[0]?.deviceId) setSelectedVideoId(vids[0].deviceId);
      if (!selectedAudioId && auds[0]?.deviceId) setSelectedAudioId(auds[0].deviceId);
    } catch {
      // ignore permission-restricted enumerate
    }
  };

  useEffect(() => {
    if (creating) refreshDevices();
  }, [creating]);

  // Visible streams for discovery (public streams + own private streams)
  const visibleStreams = streams.filter(
    (s) => s.visibility !== 'private' || (profile?.id && s.ownerId === profile.id)
  );
  const activeLiveList = visibleStreams.filter((s) => s.streamStatus === 'live' || s.streamStatus === 'reconnecting');
  const pastStreams = visibleStreams.filter((s) => s.streamStatus === 'ended');

  const active = visibleStreams.find((s) => s.id === activeId) || null;
  // STRICT HOST OWNERSHIP CHECK (also strictly enforced server-side with JWT)
  const isHost = Boolean(profile?.id && active && active.ownerId === profile.id);
  const hasLocalMedia = Boolean(isHost && active && broadcastingStreamId === active.id && localStreamRef.current);

  useEffect(() => {
    if (active) {
      setMessages(initialMessages.filter((m) => m.streamId === active.id));
      setPinnedId(active.pinnedMessageId || null);
      setViewerCount(active.viewerCount || 0);
      setPeakViewerCount(active.peakViewerCount || active.viewerCount || 0);
      setTotalViewers(active.totalViewers || active.viewerCount || 0);
      setSlowDraft(active.slowModeSeconds || 0);
      setWordsDraft((active.blockedWords || []).join(', '));
      setRemoteFrame(null);
      setHasRemoteRtc(false);
      setRtcStatus('idle');
      setEndConfirmOpen(false);
    }
  }, [active?.id, initialMessages]);

  useEffect(() => {
    if (hasLocalMedia && localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.play().catch(() => {});
    }
  }, [hasLocalMedia, active?.id]);

  // Measure real WebRTC upload bitrate on host dashboard
  useEffect(() => {
    if (!hasLocalMedia) {
      setUploadKbps(0);
      return;
    }
    const id = window.setInterval(async () => {
      let totalBytes = 0;
      for (const pc of peerConnsRef.current.values()) {
        try {
          const stats = await pc.getStats();
          stats.forEach((rep) => {
            if (rep.type === 'outbound-rtp' && rep.kind === 'video' && typeof rep.bytesSent === 'number') {
              totalBytes += rep.bytesSent;
            }
          });
        } catch {
          // ignore closed pc
        }
      }
      const now = Date.now();
      if (lastBytesRef.current.ts > 0 && totalBytes >= lastBytesRef.current.bytes) {
        const dt = (now - lastBytesRef.current.ts) / 1000;
        if (dt > 0) {
          setUploadKbps(Math.round(((totalBytes - lastBytesRef.current.bytes) * 8) / 1000 / dt));
        }
      }
      lastBytesRef.current = { ts: now, bytes: totalBytes };
    }, 2000);
    return () => window.clearInterval(id);
  }, [hasLocalMedia]);

  const stopPreviewStream = () => {
    if (previewStreamRef.current) {
      previewStreamRef.current.getTracks().forEach((t) => t.stop());
      previewStreamRef.current = null;
    }
    setPreviewReady(false);
  };

  const stopLocalMedia = () => {
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    peerConnsRef.current.forEach((pc) => pc.close());
    peerConnsRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setBroadcastingStreamId(null);
    setUploadKbps(0);
  };

  useEffect(() => {
    return () => {
      stopPreviewStream();
      if (viewerPcRef.current) {
        viewerPcRef.current.close();
        viewerPcRef.current = null;
      }
      stopLocalMedia();
    };
  }, []);

  // Room WebSocket connection (WebRTC signaling + live frame relay + chat + deduplicated viewer presence)
  useEffect(() => {
    if (!active || viewMode !== 'watch') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    const sendFrameFallback = () => {
      if (!localStreamRef.current || !localVideoRef.current || ws.readyState !== WebSocket.OPEN) return;
      const vid = localVideoRef.current;
      if (vid.readyState < 2 || !vid.videoWidth) return;
      if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
      const canvas = canvasRef.current;
      canvas.width = 480;
      canvas.height = Math.round((vid.videoHeight / vid.videoWidth) * 480) || 270;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.58);
      if (dataUrl.length <= 370000) {
        ws.send(JSON.stringify({ type: 'live:frame', dataUrl }));
      }
    };

    const createOfferForViewer = async (viewerPeerId: string) => {
      const stream = localStreamRef.current;
      if (!stream || ws.readyState !== WebSocket.OPEN) return;
      try {
        peerConnsRef.current.get(viewerPeerId)?.close();
        const pc = new RTCPeerConnection(RTC_CONFIG);
        peerConnsRef.current.set(viewerPeerId, pc);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        pc.onicecandidate = (ev) => {
          if (ev.candidate && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'rtc:ice', targetPeerId: viewerPeerId, data: ev.candidate }));
          }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        ws.send(JSON.stringify({ type: 'rtc:offer', targetPeerId: viewerPeerId, data: offer }));
      } catch {
        // Fallback JPEG frames keep stream visible
      }
    };

    ws.onopen = () => {
      const activeIsHost = Boolean(profile?.id && active.ownerId === profile.id);
      ws.send(
        JSON.stringify({
          type: 'room:join',
          streamId: active.id,
          clientId: getViewerSessionId(),
          isBroadcaster: activeIsHost && broadcastingStreamId === active.id,
          hostToken: activeIsHost ? hostTokens[active.id] : undefined,
          userId: profile?.id,
        })
      );
      if (activeIsHost && broadcastingStreamId === active.id && localStreamRef.current) {
        if (frameIntervalRef.current) window.clearInterval(frameIntervalRef.current);
        sendFrameFallback();
        frameIntervalRef.current = window.setInterval(sendFrameFallback, 240);
      }
    };

    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'room:presence' && msg.payload?.streamId === active.id) {
          setViewerCount(msg.payload.viewerCount);
          if (typeof msg.payload.peakViewerCount === 'number') setPeakViewerCount(msg.payload.peakViewerCount);
          if (typeof msg.payload.totalViewers === 'number') setTotalViewers(msg.payload.totalViewers);
        } else if (msg.type === 'chat:message' && msg.payload && msg.payload.streamId === active.id) {
          setMessages((prev) => (prev.some((m) => m.id === msg.payload.id) ? prev : [...prev, msg.payload]));
          setChatError(null);
          window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 30);
        } else if (msg.type === 'chat:deleted' && msg.payload?.id) {
          setMessages((prev) => prev.filter((m) => m.id !== msg.payload.id));
        } else if (msg.type === 'chat:pinned') {
          setPinnedId(msg.payload?.pinnedMessageId || null);
        } else if (msg.type === 'chat:error' && msg.payload?.message) {
          setChatError(msg.payload.message);
          window.setTimeout(() => setChatError(null), 4000);
        } else if (msg.type === 'live:frame' && msg.payload?.dataUrl && !hasLocalMedia) {
          setRemoteFrame(msg.payload.dataUrl);
        } else if (msg.type === 'rtc:viewer-joined' && msg.payload?.peerId && localStreamRef.current) {
          await createOfferForViewer(msg.payload.peerId);
        } else if (msg.type === 'rtc:offer' && msg.payload?.fromPeerId && msg.payload?.data) {
          if (viewerPcRef.current) viewerPcRef.current.close();
          setRtcStatus('connecting');
          const pc = new RTCPeerConnection(RTC_CONFIG);
          viewerPcRef.current = pc;
          pc.ontrack = (e) => {
            const [remoteStream] = e.streams;
            if (remoteVideoRef.current && remoteStream) {
              remoteVideoRef.current.srcObject = remoteStream;
              remoteVideoRef.current.play().catch(() => {});
              setHasRemoteRtc(true);
              setRtcStatus('connected');
            }
          };
          pc.onicecandidate = (e) => {
            if (e.candidate && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'rtc:ice', targetPeerId: msg.payload.fromPeerId, data: e.candidate }));
            }
          };
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload.data));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          ws.send(JSON.stringify({ type: 'rtc:answer', targetPeerId: msg.payload.fromPeerId, data: answer }));
        } else if (msg.type === 'rtc:answer' && msg.payload?.fromPeerId && msg.payload?.data) {
          const pc = peerConnsRef.current.get(msg.payload.fromPeerId);
          if (pc) await pc.setRemoteDescription(new RTCSessionDescription(msg.payload.data));
        } else if (msg.type === 'rtc:ice' && msg.payload?.data) {
          const pc = peerConnsRef.current.get(msg.payload.fromPeerId) || viewerPcRef.current;
          if (pc) await pc.addIceCandidate(new RTCIceCandidate(msg.payload.data)).catch(() => {});
        }
      } catch {
        // ignore malformed frame
      }
    };

    return () => {
      if (frameIntervalRef.current) {
        window.clearInterval(frameIntervalRef.current);
        frameIntervalRef.current = null;
      }
      if (viewerPcRef.current) {
        viewerPcRef.current.close();
        viewerPcRef.current = null;
      }
      ws.close();
    };
  }, [active?.id, viewMode, broadcastingStreamId, profile?.id, hostTokens]);

  const handleOpenStudio = () => {
    if (!profile) {
      onRequireAuth();
      return;
    }
    setMediaError(null);
    setMediaWarning(null);
    if (creating) stopPreviewStream();
    setCreating((v) => !v);
  };

  const handleStartPreview = async (mode: 'camera' | 'screen', vidId?: string, audId?: string) => {
    setMediaError(null);
    setMediaWarning(null);
    stopPreviewStream();
    try {
      const { stream, warning } =
        mode === 'camera'
          ? await acquireCameraStream(vidId ?? selectedVideoId, audId ?? selectedAudioId)
          : await acquireScreenStream();
      if (warning) setMediaWarning(warning);
      previewStreamRef.current = stream;
      setPreviewReady(true);
      await refreshDevices();
      window.setTimeout(() => {
        if (previewVideoRef.current) {
          previewVideoRef.current.srcObject = stream;
          previewVideoRef.current.play().catch(() => {});
        }
      }, 40);
    } catch (e) {
      setMediaError((e as Error).message);
    }
  };

  const uploadMediaFile = (file: File, onProg?: (p: number) => void): Promise<string> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const fd = new FormData();
      fd.append('file', file);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProg) onProg(Math.round((ev.loaded / ev.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            if (data.url) resolve(data.url);
            else reject(new Error('Upload returned no media URL.'));
          } catch {
            reject(new Error('Invalid server response.'));
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.error || `Upload failed (${xhr.status})`));
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        }
      };
      xhr.onerror = () => reject(new Error('Network error while uploading.'));
      xhr.open('POST', '/api/upload/media');
      xhr.send(fd);
    });

  const handleUploadThumbnail = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMediaError('Thumbnail must be an image (JPG, PNG, WebP, or GIF).');
      return;
    }
    setUploadingThumb(true);
    setMediaError(null);
    try {
      const url = await uploadMediaFile(file);
      setNewThumbUrl(url);
    } catch (e) {
      setMediaError((e as Error).message);
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleCapturePreviewThumb = async () => {
    const el = previewVideoRef.current;
    if (!el || !previewStreamRef.current) return;
    try {
      const dataUrl = await captureVideoSnapshot(el);
      if (dataUrl) setNewThumbUrl(dataUrl);
    } catch {
      setMediaError('Could not capture frame from preview.');
    }
  };

  const handleUpdateActiveThumbnail = async (file: File) => {
    if (!active || !file.type.startsWith('image/')) {
      setMediaError('Thumbnail must be an image (JPG, PNG, WebP, or GIF).');
      return;
    }
    setUploadingThumb(true);
    setMediaError(null);
    try {
      const url = await uploadMediaFile(file);
      await onUpdateStream(active.id, { thumbnailUrl: url });
    } catch (e) {
      setMediaError((e as Error).message);
    } finally {
      setUploadingThumb(false);
    }
  };

  const handlePickLiveVideo = async (file: File) => {
    setMediaError(null);
    setUploadingLiveVideo(true);
    setUploadedLiveVideoName(file.name);
    setUploadPct(0);
    try {
      const url = await uploadMediaFile(file, setUploadPct);
      setUploadedLiveVideoUrl(url);
    } catch (e) {
      setMediaError((e as Error).message);
      setUploadedLiveVideoUrl('');
    } finally {
      setUploadingLiveVideo(false);
    }
  };

  const executeGoLive = async () => {
    setStarting(true);
    try {
      let playbackUrl = '';
      let stream: MediaStream | null = null;
      let snapshotDataUrl = newThumbUrl;

      if (broadcastMode === 'camera' || broadcastMode === 'screen') {
        if (previewStreamRef.current) {
          stream = previewStreamRef.current;
          previewStreamRef.current = null;
          setPreviewReady(false);
        } else {
          const acquired =
            broadcastMode === 'camera'
              ? await acquireCameraStream(selectedVideoId, selectedAudioId)
              : await acquireScreenStream();
          stream = acquired.stream;
          if (acquired.warning) setMediaWarning(acquired.warning);
        }
        localStreamRef.current = stream;
        setMicEnabled(stream.getAudioTracks().some((t) => t.enabled));
        setCamEnabled(stream.getVideoTracks().some((t) => t.enabled));
        if (!snapshotDataUrl) {
          const tmp = document.createElement('video');
          tmp.srcObject = stream;
          tmp.muted = true;
          await tmp.play().catch(() => {});
          snapshotDataUrl = await captureVideoSnapshot(tmp);
          tmp.srcObject = null;
        }
      } else if (broadcastMode === 'video') {
        if (!uploadedLiveVideoUrl) {
          setMediaError('Upload a video file first.');
          setStarting(false);
          return;
        }
        playbackUrl = uploadedLiveVideoUrl;
      } else if (broadcastMode === 'url') {
        if (!newUrl.trim()) {
          setMediaError('Paste a valid MP4 or HLS (.m3u8) stream URL.');
          setStarting(false);
          return;
        }
        playbackUrl = newUrl.trim();
      }

      const created = await onCreateStream({
        title: newTitle.trim(),
        description: newDesc.trim(),
        playbackUrl,
        thumbnailUrl: snapshotDataUrl || undefined,
        visibility: newVisibility,
        chatEnabled: newChatEnabled,
        slowModeSeconds: Number(newSlow) || 0,
        blockedWords: newBlocked
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });

      if (created) {
        if (created.hostToken) {
          setHostTokens((prev) => ({ ...prev, [created.id]: created.hostToken! }));
        }
        if (stream) setBroadcastingStreamId(created.id);
        setActiveId(created.id);
        setViewMode('watch');
        setCreating(false);
        setNewTitle('');
        setNewDesc('');
        setNewUrl('');
        setNewThumbUrl('');
        setUploadedLiveVideoUrl('');
        setUploadedLiveVideoName('');
      } else if (stream) {
        stopLocalMedia();
      }
    } catch (e) {
      setMediaError((e as Error).message);
    } finally {
      setStarting(false);
      setCountdown(null);
    }
  };

  const handleGoLiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    if (!newTitle.trim() || starting || countdown !== null) return;
    if (broadcastMode === 'video' && !uploadedLiveVideoUrl) {
      setMediaError('Upload a video file first.');
      return;
    }
    setMediaError(null);
    // 3-2-1 broadcast countdown before going live
    setCountdown(3);
    let n = 3;
    const t = window.setInterval(() => {
      n -= 1;
      if (n <= 0) {
        window.clearInterval(t);
        setCountdown(0);
        executeGoLive();
      } else {
        setCountdown(n);
      }
    }, 900);
  };

  const replaceLiveTrack = (newStream: MediaStream) => {
    const newVideoTrack = newStream.getVideoTracks()[0];
    if (!newVideoTrack) return;
    peerConnsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) sender.replaceTrack(newVideoTrack).catch(() => {});
    });
    if (localStreamRef.current) {
      const old = localStreamRef.current.getVideoTracks()[0];
      if (old) {
        localStreamRef.current.removeTrack(old);
        old.stop();
      }
      localStreamRef.current.addTrack(newVideoTrack);
    } else {
      localStreamRef.current = newStream;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.play().catch(() => {});
    }
    setCamEnabled(true);
  };

  const switchToCamera = async () => {
    if (!active || !isHost) return;
    setMediaError(null);
    try {
      const { stream } = await acquireCameraStream(selectedVideoId, selectedAudioId);
      if (active.playbackUrl) await onUpdateStream(active.id, { playbackUrl: '' });
      if (localStreamRef.current) replaceLiveTrack(stream);
      else {
        localStreamRef.current = stream;
        setBroadcastingStreamId(active.id);
      }
      setMicEnabled(stream.getAudioTracks().some((t) => t.enabled));
      setCamEnabled(true);
    } catch (e) {
      setMediaError((e as Error).message);
    }
  };

  const switchToScreenShare = async () => {
    if (!active || !isHost) return;
    setMediaError(null);
    try {
      const { stream } = await acquireScreenStream();
      if (active.playbackUrl) await onUpdateStream(active.id, { playbackUrl: '' });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => setCamEnabled(false));
      if (localStreamRef.current) replaceLiveTrack(stream);
      else {
        localStreamRef.current = stream;
        setBroadcastingStreamId(active.id);
      }
    } catch (e) {
      setMediaError((e as Error).message);
    }
  };

  const switchToVideoFile = async (file: File) => {
    if (!active || !isHost) return;
    setSwitchingVideo(true);
    setMediaError(null);
    try {
      const url = await uploadMediaFile(file, setUploadPct);
      stopLocalMedia();
      await onUpdateStream(active.id, { playbackUrl: url });
    } catch (e) {
      setMediaError((e as Error).message);
    } finally {
      setSwitchingVideo(false);
    }
  };

  const toggleMic = () => {
    const s = localStreamRef.current;
    if (!s || !isHost) return;
    const next = !micEnabled;
    s.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const s = localStreamRef.current;
    if (!s || !isHost) return;
    const next = !camEnabled;
    s.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamEnabled(next);
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    if (!chatText.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'chat:send',
        body: chatText.trim(),
        authorId: profile.id,
        authorName: profile.displayName,
        authorHandle: `@${profile.username}`,
        authorAvatar: profile.avatarUrl || '',
      })
    );
    setChatText('');
  };

  const handleConfirmEndBroadcast = async () => {
    if (!active || !isHost) return;
    setEndConfirmOpen(false);
    if (hasLocalMedia) stopLocalMedia();
    await onEndStream(active.id);
  };

  const handleShareStream = async () => {
    if (!active) return;
    const url = `${window.location.origin}/?live=${active.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // ignore
    }
  };

  const handlePinMessage = async (msgId: string) => {
    if (!active || !isHost || !accessToken) return;
    await fetch(`/api/live/${active.id}/messages/${msgId}/pin`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!active || !accessToken) return;
    const res = await fetch(`/api/live/${active.id}/messages/${msgId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setChatError(data.error || 'Not permitted to delete this message.');
      window.setTimeout(() => setChatError(null), 3000);
    }
  };

  const handleToggleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  };

  const elapsedFor = (s: LiveStream) => {
    const start = s.startedAt ? new Date(s.startedAt).getTime() : new Date(s.createdAt).getTime();
    const end = s.endedAt ? new Date(s.endedAt).getTime() : nowTick;
    return Math.max(0, Math.floor((end - start) / 1000));
  };

  const pinnedMessage = pinnedId ? messages.find((m) => m.id === pinnedId) : null;
  const playbackUrl = active?.playbackUrl?.trim() || '';
  const isHls = playbackUrl.toLowerCase().includes('.m3u8');
  const likedByMe = Boolean(profile?.id && active?.likedBy?.includes(profile.id));
  const followingHost = Boolean(active && following.includes(active.ownerId));
  const otherLive = activeLiveList.filter((s) => s.id !== active?.id);

  return (
    <div className="space-y-6 pb-16">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          {viewMode === 'watch' && (
            <button
              onClick={() => setViewMode('discover')}
              className="p-2 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] shrink-0"
              aria-label="Back to Live directory"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
              <Radio className="h-5 w-5 text-red-500 shrink-0" />
              <span className="truncate">{viewMode === 'watch' && active ? active.title : 'Live'}</span>
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
              {activeLiveList.length} live now · Real-time broadcasting with host-only security
            </p>
          </div>
        </div>
        <button
          onClick={handleOpenStudio}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90 shrink-0"
        >
          <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
          {creating ? 'Close Studio' : 'Go Live'}
        </button>
      </div>

      {/* HOST LIVE STUDIO COMPOSER */}
      {creating && (
        <form
          onSubmit={handleGoLiveSubmit}
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 sm:p-6 space-y-5 relative overflow-hidden"
        >
          {countdown !== null && (
            <div className="absolute inset-0 z-30 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center text-white space-y-2">
              <span className="text-xs uppercase tracking-[0.2em] text-neutral-400">Going live in</span>
              <span className="text-7xl font-semibold tabular-nums">{countdown === 0 ? 'LIVE' : countdown}</span>
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Live Studio</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Configure your broadcast, check camera & mic, upload a thumbnail, then start streaming.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNewVisibility('public')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                  newVisibility === 'public'
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-medium'
                    : 'border-[var(--border-hairline)]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" /> Public
              </button>
              <button
                type="button"
                onClick={() => setNewVisibility('private')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                  newVisibility === 'private'
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-medium'
                    : 'border-[var(--border-hairline)]'
                }`}
              >
                <Lock className="h-3.5 w-3.5" /> Private
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {([
              ['camera', 'Camera & mic', Camera],
              ['screen', 'Share screen', MonitorUp],
              ['video', 'Video file', Film],
              ['url', 'Stream URL', Globe],
            ] as const).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setBroadcastMode(mode);
                  setMediaError(null);
                  setMediaWarning(null);
                  if (mode === 'video' || mode === 'url') stopPreviewStream();
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border transition-colors ${
                  broadcastMode === mode
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" /> <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {mediaError && (
            <div className="flex items-start gap-2 text-xs bg-[var(--surface-subtle)] border border-red-500/40 rounded-lg px-3.5 py-2.5">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{mediaError}</span>
            </div>
          )}
          {mediaWarning && (
            <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-lg px-3.5 py-2">
              {mediaWarning}
            </div>
          )}

          {/* Camera / Screen Preview & Device Selector */}
          {(broadcastMode === 'camera' || broadcastMode === 'screen') && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-black overflow-hidden aspect-video max-w-2xl mx-auto relative flex items-center justify-center">
                {previewReady ? (
                  <video ref={previewVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center p-6 space-y-3">
                    <div className="mx-auto h-11 w-11 rounded-full bg-white/10 flex items-center justify-center text-white">
                      {broadcastMode === 'camera' ? <Camera className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
                    </div>
                    <p className="text-xs text-neutral-300">
                      Preview your {broadcastMode === 'camera' ? 'camera and microphone' : 'screen share'} before going live
                    </p>
                    <button
                      type="button"
                      onClick={() => handleStartPreview(broadcastMode)}
                      className="px-4 py-2 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200"
                    >
                      Enable & preview
                    </button>
                  </div>
                )}
              </div>

              {broadcastMode === 'camera' && (videoDevices.length > 0 || audioDevices.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto text-xs">
                  <label className="space-y-1">
                    <span className="text-[var(--text-muted)]">Camera device</span>
                    <select
                      value={selectedVideoId}
                      onChange={(e) => {
                        setSelectedVideoId(e.target.value);
                        if (previewReady) handleStartPreview('camera', e.target.value, selectedAudioId);
                      }}
                      className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2"
                    >
                      {videoDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--text-muted)]">Microphone device</span>
                    <select
                      value={selectedAudioId}
                      onChange={(e) => {
                        setSelectedAudioId(e.target.value);
                        if (previewReady) handleStartPreview('camera', selectedVideoId, e.target.value);
                      }}
                      className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2"
                    >
                      {audioDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Video File Uploader */}
          {broadcastMode === 'video' && (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-6 text-center space-y-3">
              <Film className="h-6 w-6 mx-auto text-[var(--text-muted)]" />
              {uploadedLiveVideoUrl ? (
                <div className="space-y-2 max-w-lg mx-auto">
                  <video src={uploadedLiveVideoUrl} controls className="w-full aspect-video rounded-lg bg-black" />
                  <p className="text-xs font-medium">{uploadedLiveVideoName} · ready to broadcast</p>
                </div>
              ) : uploadingLiveVideo ? (
                <div className="max-w-sm mx-auto space-y-2">
                  <div className="text-xs tabular-nums">Uploading {uploadedLiveVideoName}... {uploadPct}%</div>
                  <div className="h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden">
                    <div className="h-full bg-[var(--text-primary)]" style={{ width: `${uploadPct}%` }} />
                  </div>
                </div>
              ) : (
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold cursor-pointer">
                  <Upload className="h-3.5 w-3.5" /> Choose video file
                  <input
                    type="file"
                    accept="video/*,.mp4,.webm,.mov,.mkv,.m4v,.avi"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePickLiveVideo(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Live stream title *"
              className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5"
            />
            {broadcastMode === 'url' ? (
              <input
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="HLS (.m3u8) or MP4 stream URL"
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5"
              />
            ) : (
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description..."
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5"
              />
            )}
          </div>

          {/* Dedicated Live Thumbnail Picker (all broadcast modes) */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3.5 text-xs">
            <div className="relative w-full sm:w-44 aspect-video rounded-lg overflow-hidden bg-[#101012] border border-[var(--border-hairline)] shrink-0 flex items-center justify-center">
              {newThumbUrl ? (
                <img src={newThumbUrl} alt="Stream thumbnail" className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1 text-[var(--text-muted)]">
                  <ImageIcon className="h-5 w-5" />
                  <span className="text-[10.5px]">16:9 thumbnail</span>
                </div>
              )}
              {uploadingThumb && (
                <div className="absolute inset-0 bg-black/65 flex items-center justify-center text-white">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="font-semibold text-[var(--text-primary)]">Stream thumbnail</div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold cursor-pointer hover:opacity-90">
                  <ImageIcon className="h-3.5 w-3.5" />
                  {newThumbUrl ? 'Replace thumbnail' : 'Add thumbnail'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadThumbnail(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                {(broadcastMode === 'camera' || broadcastMode === 'screen') && previewReady && (
                  <button
                    type="button"
                    onClick={handleCapturePreviewThumb}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)]"
                  >
                    <Camera className="h-3.5 w-3.5" /> Capture frame
                  </button>
                )}
                {newThumbUrl && (
                  <button
                    type="button"
                    onClick={() => setNewThumbUrl('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <X className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {broadcastMode === 'url' && (
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Description..."
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-xs"
            />
          )}

          <div className="grid grid-cols-2 gap-2 text-xs max-w-sm">
            <input
              type="number"
              min={0}
              max={300}
              value={newSlow}
              onChange={(e) => setNewSlow(Number(e.target.value))}
              placeholder="Slow mode (sec)"
              className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2.5"
            />
            <button
              type="button"
              onClick={() => setNewChatEnabled((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 ${
                newChatEnabled ? 'border-[var(--border-hairline)]' : 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent'
              }`}
            >
              {newChatEnabled ? <MessageSquare className="h-3.5 w-3.5" /> : <MessageSquareOff className="h-3.5 w-3.5" />}
              {newChatEnabled ? 'Chat on' : 'Chat off'}
            </button>
          </div>

          <input
            value={newBlocked}
            onChange={(e) => setNewBlocked(e.target.value)}
            placeholder="Blocked chat words (comma-separated)"
            className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                stopPreviewStream();
                setCreating(false);
              }}
              className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={starting || countdown !== null || !newTitle.trim() || (broadcastMode === 'video' && !uploadedLiveVideoUrl)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500 disabled:opacity-40"
            >
              {starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radio className="h-3.5 w-3.5" />}
              {starting ? 'Starting...' : 'Start broadcast'}
            </button>
          </div>
        </form>
      )}

      {/* DISCOVERY GRID VIEW */}
      {viewMode === 'discover' && (
        <div className="space-y-8">
          {activeLiveList.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] py-20 px-6 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-center">
                <Radio className="h-5 w-5 text-[var(--text-muted)]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold">No live streams right now</h2>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  Start a live broadcast with your camera, screen share, or video file. Viewers across the platform can discover and join in real time.
                </p>
              </div>
              <button
                onClick={handleOpenStudio}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                <span className="h-2 w-2 rounded-full bg-red-500" /> Go Live now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {activeLiveList.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setActiveId(s.id);
                    setViewMode('watch');
                  }}
                  className="group text-left rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden hover:border-neutral-500 transition-colors"
                >
                  <div className="relative aspect-video bg-neutral-950 overflow-hidden">
                    {s.thumbnailUrl ? (
                      <img src={s.thumbnailUrl} alt={s.title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-500">
                        <Radio className="h-8 w-8" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold tracking-wider">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                      {STATUS_LABEL[s.streamStatus]}
                    </div>
                    <div className="absolute top-3 right-3 flex items-center gap-1 px-2 py-0.5 rounded bg-black/80 text-white text-[10px] tabular-nums">
                      <Users className="h-3 w-3" /> {s.viewerCount || 0}
                    </div>
                    <div className="absolute bottom-3 right-3 flex items-center gap-1 px-2 py-0.5 rounded bg-black/80 text-white text-[10px] tabular-nums">
                      <Clock className="h-3 w-3" /> {formatTimer(elapsedFor(s))}
                    </div>
                  </div>
                  <div className="p-4 flex items-start gap-3">
                    <div className="h-9 w-9 rounded-full overflow-hidden bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold uppercase shrink-0">
                      {s.channelAvatar ? (
                        <img src={s.channelAvatar} alt={s.channelName} className="w-full h-full object-cover" />
                      ) : (
                        s.channelName.slice(0, 1) || 'K'
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-sm font-semibold truncate">{s.title}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate flex items-center gap-1.5">
                        <span>{s.hostHandle || s.channelName}</span>
                        {s.visibility === 'private' && <Lock className="h-3 w-3" />}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {pastStreams.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Recent ended broadcasts</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pastStreams.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setActiveId(s.id);
                      setViewMode('watch');
                    }}
                    className="text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 flex items-center justify-between gap-3 hover:bg-[var(--surface-hover)]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{s.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {s.channelName} · Peak {s.peakViewerCount || 0} viewers
                      </div>
                    </div>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)] shrink-0">
                      ENDED
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* DEDICATED LIVE WATCH PAGE */}
      {viewMode === 'watch' && active && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
            <div className="space-y-4 min-w-0">
              {/* Video Player Stage */}
              <div
                ref={stageContainerRef}
                className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-[var(--border-hairline)]"
              >
                {active.streamStatus === 'ended' || active.streamStatus === 'cancelled' ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 space-y-4 text-neutral-300 bg-neutral-950">
                    <Radio className="h-8 w-8 opacity-40" />
                    <div className="space-y-1">
                      <div className="text-lg font-semibold text-white">Live Stream Ended</div>
                      <div className="text-xs text-neutral-400">Thanks for watching {active.channelName}.</div>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-4 text-xs tabular-nums pt-2">
                      <div className="px-3.5 py-2 rounded-lg bg-white/5 border border-white/10">
                        <div className="text-neutral-400 text-[10px]">Duration</div>
                        <div className="font-semibold text-white">{formatTimer(elapsedFor(active))}</div>
                      </div>
                      <div className="px-3.5 py-2 rounded-lg bg-white/5 border border-white/10">
                        <div className="text-neutral-400 text-[10px]">Peak viewers</div>
                        <div className="font-semibold text-white">{peakViewerCount}</div>
                      </div>
                      <div className="px-3.5 py-2 rounded-lg bg-white/5 border border-white/10">
                        <div className="text-neutral-400 text-[10px]">Likes</div>
                        <div className="font-semibold text-white">{active.likeCount || 0}</div>
                      </div>
                      <div className="px-3.5 py-2 rounded-lg bg-white/5 border border-white/10">
                        <div className="text-neutral-400 text-[10px]">Messages</div>
                        <div className="font-semibold text-white">{messages.length}</div>
                      </div>
                    </div>
                  </div>
                ) : hasLocalMedia ? (
                  <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                ) : playbackUrl ? (
                  <KinoPlayer
                    src={playbackUrl}
                    hlsUrl={isHls ? playbackUrl : undefined}
                    poster={active.thumbnailUrl}
                    title={active.title}
                    isLive={active.streamStatus === 'live'}
                    autoplay
                  />
                ) : (
                  <>
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      className={`w-full h-full object-cover ${hasRemoteRtc ? 'block' : 'hidden'}`}
                    />
                    {!hasRemoteRtc && remoteFrame && (
                      <img src={remoteFrame} alt={active.title} className="w-full h-full object-cover" />
                    )}
                    {!hasRemoteRtc && !remoteFrame && (
                      <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 space-y-2 text-neutral-400">
                        <Radio className="h-6 w-6 animate-pulse text-red-500" />
                        <div className="text-sm font-medium text-white">
                          {active.streamStatus === 'reconnecting'
                            ? 'Host is reconnecting...'
                            : 'Connecting to live broadcast...'}
                        </div>
                        <div className="text-xs">
                          {rtcStatus === 'connecting' ? 'Negotiating low-latency WebRTC stream' : 'Waiting for live media frames'}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Stage Badges */}
                {active.streamStatus !== 'ended' && (
                  <>
                    <div
                      className={`absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white tabular-nums backdrop-blur-sm ${
                        active.streamStatus === 'live' ? 'bg-red-600' : 'bg-black/80 border border-white/20'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full bg-white ${active.streamStatus === 'live' ? 'animate-pulse' : ''}`} />
                      <span>{STATUS_LABEL[active.streamStatus]}</span>
                      <span>· {formatTimer(elapsedFor(active))}</span>
                    </div>
                    <div className="absolute top-3 right-3 flex items-center gap-2">
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/80 backdrop-blur-sm text-[11px] text-white tabular-nums">
                        <Users className="h-3 w-3" /> {viewerCount}
                      </div>
                      <button
                        onClick={handleToggleFullscreen}
                        className="p-1.5 rounded-md bg-black/80 backdrop-blur-sm text-white hover:bg-black"
                        aria-label="Fullscreen"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}

                {active.streamStatus === 'reconnecting' && (
                  <div className="absolute inset-x-0 bottom-0 bg-black/85 border-t border-white/15 px-4 py-2 text-xs text-white flex items-center justify-center gap-2">
                    <WifiOff className="h-3.5 w-3.5 text-red-400" />
                    <span>Temporary host interruption — waiting for reconnection before ending stream.</span>
                  </div>
                )}
              </div>

              {mediaError && (
                <div className="text-xs px-3.5 py-2.5 rounded-xl border border-red-500/40 bg-[var(--surface-subtle)] flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-500 shrink-0" />
                  <span>{mediaError}</span>
                </div>
              )}

              {/* STRICT HOST-ONLY LIVE DASHBOARD */}
              {isHost && active.streamStatus !== 'ended' && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold">
                      <Activity className="h-4 w-4 text-red-500" />
                      <span>Host Live Dashboard</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      <Wifi className="h-3.5 w-3.5" />
                      {uploadKbps > 0 ? `${uploadKbps} kbps · Healthy` : hasLocalMedia ? 'Live · Relay active' : 'Stream URL / File'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs tabular-nums">
                    <div className="rounded-lg bg-[var(--surface-subtle)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Status</div>
                      <div className="font-semibold">{STATUS_LABEL[active.streamStatus]}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-subtle)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Duration</div>
                      <div className="font-semibold">{formatTimer(elapsedFor(active))}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-subtle)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Viewers · Peak</div>
                      <div className="font-semibold">{viewerCount} · {peakViewerCount}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-subtle)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Likes</div>
                      <div className="font-semibold">{active.likeCount || 0}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-subtle)] p-2.5">
                      <div className="text-[10px] text-[var(--text-muted)]">Chat msgs</div>
                      <div className="font-semibold">{messages.length}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {hasLocalMedia && (
                        <>
                          <button
                            onClick={toggleMic}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                              micEnabled ? 'border-[var(--border-hairline)]' : 'bg-red-600 text-white border-transparent'
                            }`}
                          >
                            {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                            {micEnabled ? 'Mic on' : 'Muted'}
                          </button>
                          <button
                            onClick={toggleCam}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                              camEnabled ? 'border-[var(--border-hairline)]' : 'bg-red-600 text-white border-transparent'
                            }`}
                          >
                            {camEnabled ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                            {camEnabled ? 'Cam on' : 'Cam off'}
                          </button>
                        </>
                      )}
                      <button
                        onClick={switchToCamera}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        <Camera className="h-3.5 w-3.5" /> Camera
                      </button>
                      <button
                        onClick={switchToScreenShare}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        <MonitorUp className="h-3.5 w-3.5" /> Screen
                      </button>
                      <button
                        onClick={() => switchFileRef.current?.click()}
                        disabled={switchingVideo}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                      >
                        {switchingVideo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                        {switchingVideo ? `${uploadPct}%` : 'Video'}
                      </button>
                      <input
                        ref={switchFileRef}
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) switchToVideoFile(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        onClick={() => liveThumbRef.current?.click()}
                        disabled={uploadingThumb}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                      >
                        {uploadingThumb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
                        Thumbnail
                      </button>
                      <input
                        ref={liveThumbRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUpdateActiveThumbnail(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        onClick={() => setRulesOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        <Settings2 className="h-3.5 w-3.5" /> Chat rules
                      </button>
                    </div>
                    <button
                      onClick={() => setEndConfirmOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-500"
                    >
                      <StopCircle className="h-3.5 w-3.5" /> End Live
                    </button>
                  </div>

                  {rulesOpen && (
                    <div className="pt-3 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                      <label className="space-y-1">
                        <span className="text-[var(--text-muted)]">Slow mode (s)</span>
                        <input
                          type="number"
                          min={0}
                          max={300}
                          value={slowDraft}
                          onChange={(e) => setSlowDraft(Number(e.target.value))}
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-1.5"
                        />
                      </label>
                      <label className="space-y-1 sm:col-span-2">
                        <span className="text-[var(--text-muted)]">Blocked words</span>
                        <input
                          value={wordsDraft}
                          onChange={(e) => setWordsDraft(e.target.value)}
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-1.5"
                        />
                      </label>
                      <div className="flex items-end gap-1.5">
                        <button
                          onClick={async () => {
                            await onUpdateStream(active.id, { chatEnabled: active.chatEnabled === false });
                          }}
                          className="flex-1 py-1.5 rounded-lg border border-[var(--border-hairline)]"
                        >
                          {active.chatEnabled === false ? 'Enable chat' : 'Disable chat'}
                        </button>
                        <button
                          onClick={async () => {
                            await onUpdateStream(active.id, {
                              slowModeSeconds: Math.max(0, Math.min(300, Number(slowDraft) || 0)),
                              blockedWords: wordsDraft.split(',').map((w) => w.trim()).filter(Boolean),
                            });
                            setRulesOpen(false);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Stream Info & Viewer Actions (NO End Stream / host controls for viewers!) */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-full overflow-hidden bg-neutral-900 text-white flex items-center justify-center text-sm font-semibold uppercase shrink-0">
                      {active.channelAvatar ? (
                        <img src={active.channelAvatar} alt={active.channelName} className="w-full h-full object-cover" />
                      ) : (
                        active.channelName.slice(0, 1) || 'K'
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold leading-snug break-words">{active.title}</h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                        <span className="font-medium text-[var(--text-primary)]">{active.channelName}</span>
                        {active.hostHandle && <span>{active.hostHandle}</span>}
                        <span>·</span>
                        <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" /> {totalViewers} views</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
                    {!isHost && (
                      <button
                        onClick={() => (profile ? onToggleFollow(active.ownerId) : onRequireAuth())}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold transition-colors ${
                          followingHost
                            ? 'border border-[var(--border-hairline)] bg-[var(--surface-subtle)]'
                            : 'bg-[var(--accent-solid)] text-[var(--accent-foreground)]'
                        }`}
                      >
                        {followingHost ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                        {followingHost ? 'Following' : 'Follow'}
                      </button>
                    )}
                    <button
                      onClick={() => (profile ? onLikeStream(active.id) : onRequireAuth())}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border transition-colors tabular-nums ${
                        likedByMe
                          ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold'
                          : 'border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${likedByMe ? 'fill-current' : ''}`} />
                      {active.likeCount || 0}
                    </button>
                    <button
                      onClick={handleShareStream}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                      {copiedShare ? 'Copied' : 'Share'}
                    </button>
                    {!isHost && (
                      <button
                        onClick={() => onReportStream(active.id)}
                        className="p-2 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                        title="Report stream"
                        aria-label="Report stream"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {isHost && active.streamStatus === 'ended' && onDeleteStream && (
                      <button
                        onClick={async () => {
                          await onDeleteStream(active.id);
                          setViewMode('discover');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    )}
                  </div>
                </div>
                {active.description && (
                  <p className="text-sm text-[var(--text-secondary)] max-w-[72ch] leading-relaxed">{active.description}</p>
                )}
              </div>
            </div>

            {/* REAL-TIME LIVE CHAT */}
            <aside className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex flex-col h-[540px] xl:h-[620px]">
              <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
                <span className="text-xs font-semibold">Live chat</span>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {active.chatEnabled === false
                    ? 'Disabled'
                    : active.slowModeSeconds > 0
                      ? `Slow ${active.slowModeSeconds}s`
                      : `${messages.length} messages`}
                </span>
              </div>

              {pinnedMessage && (
                <div className="px-4 py-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <Pin className="h-3 w-3" /> Pinned by host
                    </div>
                    <div className="mt-0.5 break-words">
                      <span className="font-semibold mr-1">{pinnedMessage.authorName}:</span>
                      {pinnedMessage.body}
                    </div>
                  </div>
                  {isHost && (
                    <button
                      onClick={() => handlePinMessage(pinnedMessage.id)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="Unpin"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                {messages.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)] text-center py-8">
                    {active.chatEnabled === false ? 'Chat is turned off by the host.' : 'Say hello in the live room.'}
                  </div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="group flex items-start gap-2.5 text-xs leading-relaxed">
                      <div className="h-6 w-6 rounded-full overflow-hidden bg-neutral-800 text-white flex items-center justify-center text-[10px] font-semibold uppercase shrink-0 mt-0.5">
                        {m.authorAvatar ? (
                          <img src={m.authorAvatar} alt="" className="w-full h-full object-cover" />
                        ) : (
                          m.authorName.slice(0, 1) || 'K'
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold">{m.authorName}</span>
                          {m.isModerator && (
                            <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-[var(--accent-solid)] text-[var(--accent-foreground)]">
                              Host
                            </span>
                          )}
                          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">{formatChatTime(m.createdAt)}</span>
                        </div>
                        <p className="text-[var(--text-secondary)] break-words">{m.body}</p>
                      </div>
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 pt-0.5">
                        {isHost && (
                          <button
                            onClick={() => handlePinMessage(m.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            title="Pin message"
                          >
                            <Pin className="h-3 w-3" />
                          </button>
                        )}
                        {(isHost || profile?.role === 'admin') && (
                          <button
                            onClick={() => handleDeleteMessage(m.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            title="Delete message"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                        {!isHost && (
                          <button
                            onClick={() => onReportMessage(m.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            title="Report message"
                          >
                            <Flag className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={sendChat} className="p-3 border-t border-[var(--border-hairline)] space-y-2">
                {chatError && <div className="text-[11px] text-red-400">{chatError}</div>}
                {active.streamStatus === 'ended' ? (
                  <div className="text-center text-[11px] text-[var(--text-muted)] py-1">This stream has ended.</div>
                ) : active.chatEnabled === false && !isHost ? (
                  <div className="text-center text-[11px] text-[var(--text-muted)] py-1">Chat is disabled by the host.</div>
                ) : !profile ? (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="w-full py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                  >
                    Sign in to chat
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder="Send a message..."
                      maxLength={500}
                      className="flex-1 min-w-0 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!chatText.trim()}
                      className="h-9 w-9 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] flex items-center justify-center disabled:opacity-40 shrink-0"
                      aria-label="Send message"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </form>
            </aside>
          </div>

          {/* Other Live Streams */}
          {otherLive.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Other live streams</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {otherLive.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setActiveId(s.id)}
                    className="text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden hover:border-neutral-500 transition-colors"
                  >
                    <div className="relative aspect-video bg-neutral-950">
                      {s.thumbnailUrl && <img src={s.thumbnailUrl} alt={s.title} className="w-full h-full object-cover" />}
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">LIVE</span>
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[9px] tabular-nums">
                        {s.viewerCount}
                      </span>
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-semibold truncate">{s.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{s.channelName}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* END STREAM CONFIRMATION MODAL (HOST ONLY) */}
      {endConfirmOpen && isHost && active && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-4">
            <h3 className="text-base font-semibold">End live stream?</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              This will immediately disconnect your broadcast and show the ended screen to all {viewerCount} connected viewers. Analytics and chat history will be preserved.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEndConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs"
              >
                Keep streaming
              </button>
              <button
                onClick={handleConfirmEndBroadcast}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500"
              >
                End broadcast
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
