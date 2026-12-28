import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Settings,
  Subtitles,
  PictureInPicture2,
  RectangleHorizontal,
  Repeat,
  SkipForward,
  RotateCcw,
  RotateCw,
  Loader2,
  AlertCircle,
  Minimize2,
  Check,
  BarChart2,
} from 'lucide-react';
import { SubtitleTrack } from '../types';
import { formatDuration } from '../lib/format';

interface KinoPlayerProps {
  src: string;
  hlsUrl?: string;
  poster?: string;
  title: string;
  subtitles?: SubtitleTrack[];
  initialPosition?: number;
  autoplay?: boolean;
  captionsEnabled?: boolean;
  isLive?: boolean;
  theatreMode?: boolean;
  seekRequest?: { seconds: number; nonce: number } | null;
  onToggleTheatre?: () => void;
  onOpenMiniPlayer?: () => void;
  onNext?: () => void;
  onEnded?: () => void;
  onProgress?: (seconds: number, duration: number) => void;
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function KinoPlayer({
  src,
  hlsUrl,
  poster,
  title,
  subtitles = [],
  initialPosition = 0,
  autoplay = false,
  captionsEnabled = false,
  isLive = false,
  theatreMode = false,
  seekRequest = null,
  onToggleTheatre,
  onOpenMiniPlayer,
  onNext,
  onEnded,
  onProgress,
}: KinoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastProgressSentRef = useRef<number>(0);
  const initialPosRef = useRef<number>(initialPosition);
  initialPosRef.current = initialPosition;

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'main' | 'speed' | 'quality' | 'captions'>('main');
  const [levels, setLevels] = useState<Array<{ index: number; label: string; height: number }>>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [activeCaption, setActiveCaption] = useState<string>(
    captionsEnabled && subtitles.length > 0 ? subtitles[0].lang : 'off'
  );
  const [showStats, setShowStats] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState<'back' | 'forward' | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number>(0);

  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (playing && !settingsOpen) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2600);
    }
  }, [playing, settingsOpen]);

  // Attach HLS adaptive streaming if supported, otherwise native MP4
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setErrorMsg(null);
    setLevels([]);
    setCurrentLevel(-1);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const useHls = Boolean(hlsUrl && hlsUrl.endsWith('.m3u8'));
    if (useHls && hlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        capLevelToPlayerSize: true,
      });
      hlsRef.current = hls;
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        const parsedLevels = data.levels
          .map((lvl, index) => ({
            index,
            height: lvl.height || 0,
            label: lvl.height ? `${lvl.height}p` : `Stream ${index + 1}`,
          }))
          .sort((a, b) => b.height - a.height);
        setLevels(parsedLevels);
        if (initialPosRef.current > 0 && !isLive) {
          video.currentTime = initialPosRef.current;
        }
        if (autoplay) {
          video.play().catch(() => {});
        }
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            // Fallback cleanly to MP4 if HLS fatally fails
            hls.destroy();
            hlsRef.current = null;
            video.src = src;
          }
        }
      });
    } else if (useHls && hlsUrl && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;
    } else {
      video.src = src;
      const startPos = initialPosRef.current;
      if (startPos > 0 && !isLive) {
        video.addEventListener(
          'loadedmetadata',
          () => {
            if (startPos < video.duration - 1) video.currentTime = startPos;
          },
          { once: true }
        );
      }
      if (autoplay) {
        video.play().catch(() => {});
      }
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, hlsUrl, isLive, autoplay]);

  // Honor external chapter seek requests
  useEffect(() => {
    if (!seekRequest || !videoRef.current || isLive) return;
    const v = videoRef.current;
    v.currentTime = Math.max(0, Math.min(v.duration || seekRequest.seconds, seekRequest.seconds));
    v.play().catch(() => {});
    wakeControls();
  }, [seekRequest, isLive, wakeControls]);

  // Keep caption preference aligned when switching videos
  useEffect(() => {
    setActiveCaption(captionsEnabled && subtitles.length > 0 ? subtitles[0].lang : 'off');
  }, [src, captionsEnabled, subtitles]);

  // Sync captions tracks
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = activeCaption === tracks[i].language ? 'showing' : 'hidden';
    }
  }, [activeCaption, subtitles]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
    wakeControls();
  }, [wakeControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v || isLive) return;
      v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
      setSeekFeedback(delta < 0 ? 'back' : 'forward');
      window.setTimeout(() => setSeekFeedback(null), 550);
      wakeControls();
    },
    [isLive, wakeControls]
  );

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    wakeControls();
  }, [wakeControls]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframes
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (target?.isContentEditable) return;

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'j':
          e.preventDefault();
          seekBy(-10);
          break;
        case 'l':
          e.preventDefault();
          seekBy(10);
          break;
        case 'arrowleft':
          e.preventDefault();
          seekBy(-5);
          break;
        case 'arrowright':
          e.preventDefault();
          seekBy(5);
          break;
        case 'arrowup':
          e.preventDefault();
          setVolume((prev) => {
            const next = Math.min(1, +(prev + 0.05).toFixed(2));
            if (videoRef.current) {
              videoRef.current.volume = next;
              videoRef.current.muted = false;
            }
            setMuted(false);
            return next;
          });
          break;
        case 'arrowdown':
          e.preventDefault();
          setVolume((prev) => {
            const next = Math.max(0, +(prev - 0.05).toFixed(2));
            if (videoRef.current) videoRef.current.volume = next;
            return next;
          });
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 't':
          if (onToggleTheatre) {
            e.preventDefault();
            onToggleTheatre();
          }
          break;
        case 'escape':
          setSettingsOpen(false);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, toggleMute, toggleFullscreen, onToggleTheatre]);

  const selectQuality = (levelIndex: number) => {
    setCurrentLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    setSettingsTab('main');
  };

  const applySpeed = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
    setSettingsTab('main');
  };

  const handleSurfaceDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.35) seekBy(-10);
    else if (x > rect.width * 0.65) seekBy(10);
    else toggleFullscreen();
  };

  const handleScrubHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || isLive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverX(ratio * rect.width);
    setHoverTime(ratio * duration);
  };

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = duration > 0 ? (bufferedEnd / duration) * 100 : 0;
  const activeQualityLabel =
    currentLevel === -1
      ? levels.length > 0
        ? 'Auto'
        : 'Source'
      : levels.find((l) => l.index === currentLevel)?.label || 'Auto';

  return (
    <div
      ref={containerRef}
      onMouseMove={wakeControls}
      onMouseLeave={() => {
        if (playing && !settingsOpen) setControlsVisible(false);
      }}
      className={`group relative w-full bg-black overflow-hidden select-none ${
        isFullscreen ? 'h-screen w-screen' : theatreMode ? 'aspect-[21/9] max-h-[78vh] rounded-xl' : 'aspect-video rounded-xl'
      }`}
    >
      <video
        ref={videoRef}
        poster={poster}
        loop={loop}
        playsInline
        preload="metadata"
        crossOrigin="anonymous"
        className="w-full h-full object-contain bg-black"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onError={() => setErrorMsg('Unable to decode this video stream. Verify the source or try reloading.')}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
          v.volume = volume;
          v.playbackRate = playbackRate;
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
          if (onProgress && Date.now() - lastProgressSentRef.current > 3500) {
            lastProgressSentRef.current = Date.now();
            onProgress(v.currentTime, v.duration || 0);
          }
        }}
        onEnded={() => {
          setPlaying(false);
          if (!loop) {
            if (onEnded) onEnded();
            else if (onNext) onNext();
          }
        }}
      >
        {subtitles.map((track) => (
          <track
            key={track.lang}
            kind="subtitles"
            srcLang={track.lang}
            label={track.label}
            src={track.src}
          />
        ))}
      </video>

      {/* Click / double-click gesture surface */}
      <div
        onClick={() => {
          setSettingsOpen(false);
          togglePlay();
        }}
        onDoubleClick={handleSurfaceDoubleClick}
        className="absolute inset-0 z-10 cursor-pointer"
        aria-label={playing ? `Pause ${title}` : `Play ${title}`}
      />

      {/* Center buffering / seek / error feedback */}
      {buffering && !errorMsg && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="h-12 w-12 rounded-full bg-black/60 flex items-center justify-center">
            <Loader2 className="h-6 w-6 text-white animate-spin" />
          </div>
        </div>
      )}

      {seekFeedback && (
        <div
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5 rounded-full bg-black/70 px-4 py-2 text-xs font-medium text-white ${
            seekFeedback === 'back' ? 'left-10' : 'right-10'
          }`}
        >
          {seekFeedback === 'back' ? <RotateCcw className="h-4 w-4" /> : <RotateCw className="h-4 w-4" />}
          <span className="tabular-nums">{seekFeedback === 'back' ? '-10s' : '+10s'}</span>
        </div>
      )}

      {errorMsg && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/90 px-6 text-center">
          <AlertCircle className="h-7 w-7 text-neutral-300 mb-3" />
          <p className="text-sm text-white font-medium mb-4 max-w-md">{errorMsg}</p>
          <button
            onClick={() => {
              setErrorMsg(null);
              videoRef.current?.load();
            }}
            className="px-4 py-2 text-xs font-medium bg-white text-black rounded-lg hover:bg-neutral-200 transition-colors"
          >
            Retry Playback
          </button>
        </div>
      )}

      {/* Optional playback diagnostics overlay */}
      {showStats && (
        <div className="absolute top-4 left-4 z-30 rounded-lg bg-black/80 border border-white/10 px-3.5 py-2.5 text-[11px] font-mono text-neutral-200 space-y-1 tabular-nums">
          <div className="flex justify-between gap-6">
            <span className="text-neutral-400">Pipeline</span>
            <span>{hlsRef.current ? 'HLS Adaptive (hls.js)' : 'Direct MP4'}</span>
          </div>
          <div className="flex justify-between gap-6">
            <span className="text-neutral-400">Rendition</span>
            <span>{activeQualityLabel}</span>
          </div>
          <div className="flex justify-between gap-6">
            <span className="text-neutral-400">Resolution</span>
            <span>
              {videoRef.current?.videoWidth || 0}×{videoRef.current?.videoHeight || 0}
            </span>
          </div>
          <div className="flex justify-between gap-6">
            <span className="text-neutral-400">Buffered</span>
            <span>{Math.max(0, bufferedEnd - currentTime).toFixed(1)}s ahead</span>
          </div>
          <button
            onClick={() => setShowStats(false)}
            className="pt-1 text-[10px] underline text-neutral-400 hover:text-white"
          >
            Close
          </button>
        </div>
      )}

      {/* Top minimal scrim */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/75 via-black/30 to-transparent transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isLive && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white tracking-wide shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              LIVE
            </span>
          )}
          <span className="text-xs font-medium text-white/90 truncate">{title}</span>
        </div>
      </div>

      {/* Bottom controls overlay */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pb-3 pt-10 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Scrubber */}
        {!isLive && (
          <div
            className="relative h-4 flex items-center cursor-pointer group/scrub mb-1.5"
            onMouseMove={handleScrubHover}
            onMouseLeave={() => setHoverTime(null)}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              if (videoRef.current && duration > 0) {
                videoRef.current.currentTime = ratio * duration;
              }
            }}
          >
            {hoverTime !== null && (
              <div
                style={{ left: `${hoverX}px` }}
                className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/90 px-2 py-0.5 text-[11px] font-mono text-white tabular-nums"
              >
                {formatDuration(hoverTime)}
              </div>
            )}
            <div className="relative h-[3px] group-hover/scrub:h-[5px] w-full rounded-full bg-white/25 transition-all">
              <div
                style={{ width: `${bufferedPct}%` }}
                className="absolute inset-y-0 left-0 rounded-full bg-white/40"
              />
              <div
                style={{ width: `${progressPct}%` }}
                className="absolute inset-y-0 left-0 rounded-full bg-white"
              />
              <div
                style={{ left: `${progressPct}%` }}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full bg-white opacity-0 group-hover/scrub:opacity-100 transition-opacity"
              />
            </div>
          </div>
        )}

        {/* Controls row */}
        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={togglePlay}
              className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause className="h-[18px] w-[18px] fill-white" /> : <Play className="h-[18px] w-[18px] fill-white ml-0.5" />}
            </button>

            {!isLive && (
              <>
                <button
                  onClick={() => seekBy(-10)}
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
                  aria-label="Back 10 seconds"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  onClick={() => seekBy(10)}
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
                  aria-label="Forward 10 seconds"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              </>
            )}

            {onNext && (
              <button
                onClick={onNext}
                className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Next video"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            )}

            <div className="flex items-center gap-1 group/vol">
              <button
                onClick={toggleMute}
                className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
                aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
              >
                {muted || volume === 0 ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setVolume(val);
                  setMuted(val === 0);
                  if (videoRef.current) {
                    videoRef.current.volume = val;
                    videoRef.current.muted = val === 0;
                  }
                }}
                aria-label="Volume"
                className="kino-range hidden sm:block w-16 accent-white"
              />
            </div>

            <div className="ml-1 text-xs font-mono text-white/85 tabular-nums whitespace-nowrap">
              {isLive ? 'Live stream' : `${formatDuration(currentTime)} / ${formatDuration(duration)}`}
            </div>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 relative">
            {subtitles.length > 0 && (
              <button
                onClick={() => setActiveCaption((prev) => (prev === 'off' ? subtitles[0].lang : 'off'))}
                className={`h-9 w-9 flex items-center justify-center rounded-lg transition-colors ${
                  activeCaption !== 'off' ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10'
                }`}
                aria-label="Toggle captions"
              >
                <Subtitles className="h-4 w-4" />
              </button>
            )}

            <button
              onClick={() => {
                setSettingsOpen((o) => !o);
                setSettingsTab('main');
              }}
              className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Player settings"
            >
              <Settings className={`h-4 w-4 transition-transform ${settingsOpen ? 'rotate-45' : ''}`} />
            </button>

            {onOpenMiniPlayer && (
              <button
                onClick={onOpenMiniPlayer}
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Mini player"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            )}

            <button
              onClick={togglePiP}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Picture in Picture"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>

            {onToggleTheatre && (
              <button
                onClick={onToggleTheatre}
                className="hidden md:flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Theatre mode"
              >
                <RectangleHorizontal className="h-4 w-4" />
              </button>
            )}

            <button
              onClick={toggleFullscreen}
              className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>

            {/* Settings popover */}
            {settingsOpen && (
              <div className="absolute bottom-12 right-0 w-60 rounded-xl bg-[#111112]/95 border border-white/12 p-1.5 text-xs text-white shadow-2xl">
                {settingsTab === 'main' && (
                  <div className="space-y-0.5">
                    <button
                      onClick={() => setSettingsTab('speed')}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10"
                    >
                      <span className="text-neutral-300">Playback speed</span>
                      <span className="font-mono tabular-nums">{playbackRate === 1 ? 'Normal' : `${playbackRate}x`}</span>
                    </button>
                    <button
                      onClick={() => setSettingsTab('quality')}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10"
                    >
                      <span className="text-neutral-300">Quality</span>
                      <span className="font-mono">{activeQualityLabel}</span>
                    </button>
                    {subtitles.length > 0 && (
                      <button
                        onClick={() => setSettingsTab('captions')}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10"
                      >
                        <span className="text-neutral-300">Subtitles</span>
                        <span>{activeCaption === 'off' ? 'Off' : subtitles.find((s) => s.lang === activeCaption)?.label}</span>
                      </button>
                    )}
                    <button
                      onClick={() => setLoop((l) => !l)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10"
                    >
                      <span className="text-neutral-300 inline-flex items-center gap-2">
                        <Repeat className="h-3.5 w-3.5" /> Loop video
                      </span>
                      <span>{loop ? 'On' : 'Off'}</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowStats((s) => !s);
                        setSettingsOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/10"
                    >
                      <span className="text-neutral-300 inline-flex items-center gap-2">
                        <BarChart2 className="h-3.5 w-3.5" /> Playback info
                      </span>
                      <span>{showStats ? 'On' : 'Off'}</span>
                    </button>
                  </div>
                )}

                {settingsTab === 'speed' && (
                  <div className="space-y-0.5">
                    <button
                      onClick={() => setSettingsTab('main')}
                      className="w-full text-left px-3 py-1.5 text-neutral-400 hover:text-white border-b border-white/10 mb-1"
                    >
                      ← Speed
                    </button>
                    {SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        onClick={() => applySpeed(sp)}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-white/10 tabular-nums"
                      >
                        <span>{sp === 1 ? 'Normal (1x)' : `${sp}x`}</span>
                        {playbackRate === sp && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}

                {settingsTab === 'quality' && (
                  <div className="space-y-0.5">
                    <button
                      onClick={() => setSettingsTab('main')}
                      className="w-full text-left px-3 py-1.5 text-neutral-400 hover:text-white border-b border-white/10 mb-1"
                    >
                      ← Quality
                    </button>
                    {levels.length > 0 ? (
                      <>
                        <button
                          onClick={() => selectQuality(-1)}
                          className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-white/10"
                        >
                          <span>Auto (Adaptive)</span>
                          {currentLevel === -1 && <Check className="h-3.5 w-3.5" />}
                        </button>
                        {levels.map((lvl) => (
                          <button
                            key={lvl.index}
                            onClick={() => selectQuality(lvl.index)}
                            className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-white/10 tabular-nums"
                          >
                            <span>{lvl.label}</span>
                            {currentLevel === lvl.index && <Check className="h-3.5 w-3.5" />}
                          </button>
                        ))}
                      </>
                    ) : (
                      <div className="px-3 py-2 text-neutral-400">
                        Single source MP4 stream (adaptive renditions available on HLS uploads).
                      </div>
                    )}
                  </div>
                )}

                {settingsTab === 'captions' && (
                  <div className="space-y-0.5">
                    <button
                      onClick={() => setSettingsTab('main')}
                      className="w-full text-left px-3 py-1.5 text-neutral-400 hover:text-white border-b border-white/10 mb-1"
                    >
                      ← Subtitles
                    </button>
                    <button
                      onClick={() => {
                        setActiveCaption('off');
                        setSettingsTab('main');
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-white/10"
                    >
                      <span>Off</span>
                      {activeCaption === 'off' && <Check className="h-3.5 w-3.5" />}
                    </button>
                    {subtitles.map((sub) => (
                      <button
                        key={sub.lang}
                        onClick={() => {
                          setActiveCaption(sub.lang);
                          setSettingsTab('main');
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-white/10"
                      >
                        <span>{sub.label}</span>
                        {activeCaption === sub.lang && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
