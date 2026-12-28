import React, { useState, useRef } from 'react';
import {
  MoreVertical,
  Clock,
  ListPlus,
  Share2,
  EyeOff,
  Ban,
  BadgeCheck,
  ThumbsDown,
} from 'lucide-react';
import { Video } from '../types';
import { formatDuration, formatRelativeDate, formatViews } from '../lib/format';

interface VideoCardProps {
  video: Video;
  progressSeconds?: number;
  inWatchLater?: boolean;
  onPlay: (video: Video) => void;
  onOpenChannel: (channelId: string) => void;
  onToggleWatchLater: (videoId: string) => void;
  onAddToPlaylist: (video: Video) => void;
  onShare: (video: Video) => void;
  onHideVideo: (videoId: string) => void;
  onHideChannel: (channelId: string) => void;
  compact?: boolean;
}

export function VideoCard({
  video,
  progressSeconds = 0,
  inWatchLater = false,
  onPlay,
  onOpenChannel,
  onToggleWatchLater,
  onAddToPlaylist,
  onShare,
  onHideVideo,
  onHideChannel,
  compact = false,
}: VideoCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [imgError, setImgError] = useState(false);
  const timerRef = useRef<number | null>(null);

  const progressPct =
    progressSeconds > 0 && video.durationSeconds > 0
      ? Math.min(100, (progressSeconds / video.durationSeconds) * 100)
      : 0;

  const handleEnter = () => {
    timerRef.current = window.setTimeout(() => setHovering(true), 420);
  };
  const handleLeave = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setHovering(false);
  };

  return (
    <article
      className={`group relative min-w-0 ${compact ? 'flex gap-2.5 items-start' : 'flex flex-col gap-2.5'}`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      {/* Thumbnail container */}
      <button
        onClick={() => onPlay(video)}
        className={`relative overflow-hidden bg-[#151515] border border-[var(--border-hairline)] rounded-xl shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 ${
          compact ? 'w-[116px] aspect-video' : 'w-full aspect-video'
        }`}
      >
        {video.thumbnailUrl && !imgError ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1C1C20] to-[#0E0E10] p-3 text-center">
            <span className="text-[11px] text-neutral-400 line-clamp-2">{video.title}</span>
          </div>
        )}

        {hovering && !compact && (
          <video
            src={video.videoUrl}
            muted
            autoPlay
            loop
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {video.isLive ? (
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-[#E50914] px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase shadow">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
            LIVE
          </span>
        ) : (
          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/82 px-1.5 py-0.5 text-[10.5px] font-mono text-white tabular-nums">
            {formatDuration(video.durationSeconds)}
          </span>
        )}

        {progressPct > 2 && (
          <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
            <div style={{ width: `${progressPct}%` }} className="h-full bg-[#E50914]" />
          </div>
        )}
      </button>

      {/* Details */}
      <div className={`flex gap-2.5 min-w-0 flex-1 ${compact ? 'items-start' : 'items-start'}`}>
        {!compact && (
          <button
            onClick={() => onOpenChannel(video.channelId)}
            className="shrink-0 mt-0.5 rounded-full overflow-hidden h-8 w-8 border border-[var(--border-hairline)] bg-[var(--surface-hover)] flex items-center justify-center text-xs font-semibold uppercase text-[var(--text-primary)]"
            aria-label={`Open ${video.channelName}`}
          >
            {video.channelAvatar ? (
              <img
                src={video.channelAvatar}
                alt={video.channelName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              video.channelName.slice(0, 1) || 'K'
            )}
          </button>
        )}

        <div className="min-w-0 flex-1">
          <button
            onClick={() => onPlay(video)}
            className="block text-left w-full"
          >
            <h3
              className={`font-semibold text-[var(--text-primary)] leading-snug line-clamp-2 group-hover:text-white ${
                compact ? 'text-[12.5px]' : 'text-[14px]'
              }`}
            >
              {video.title}
            </h3>
          </button>

          <div className="mt-1 flex items-center gap-1 text-[11.5px] text-[var(--text-secondary)]">
            <button
              onClick={() => onOpenChannel(video.channelId)}
              className="hover:text-[var(--text-primary)] transition-colors truncate"
            >
              {video.channelName}
            </button>
            {video.channelVerified && (
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            )}
          </div>

          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums truncate">
            <span>{formatViews(video.viewCount)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(video.createdAt)}</span>
          </div>
        </div>

        {/* Action menu */}
        <div className="relative shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((o) => !o);
            }}
            className="h-7 w-7 flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] opacity-75 sm:opacity-60 group-hover:opacity-100 focus:opacity-100 transition-all"
            aria-label="More actions"
          >
            <MoreVertical className="h-3.5 w-3.5" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-9 z-40 w-52 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)] p-1.5 text-xs text-[var(--text-primary)] shadow-xl">
                <button
                  onClick={() => {
                    onToggleWatchLater(video.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface-hover)]"
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{inWatchLater ? 'Remove from Watch Later' : 'Save to Watch Later'}</span>
                </button>
                <button
                  onClick={() => {
                    onAddToPlaylist(video);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface-hover)]"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  <span>Add to playlist</span>
                </button>
                <button
                  onClick={() => {
                    onShare(video);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface-hover)]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
                <div className="my-1 border-t border-[var(--border-hairline)]" />
                <button
                  onClick={() => {
                    onHideVideo(video.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface-hover)]"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Hide video</span>
                </button>
                <button
                  onClick={() => {
                    onHideVideo(video.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface-hover)]"
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  <span>Not interested</span>
                </button>
                <button
                  onClick={() => {
                    onHideChannel(video.channelId);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--surface-hover)]"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>Don't recommend channel</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
