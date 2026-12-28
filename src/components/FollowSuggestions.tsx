import React from 'react';
import {
  BadgeCheck,
  MessageSquare,
  Sparkles,
  UserCheck,
  UserPlus,
  Check,
  Plus,
} from 'lucide-react';
import { FollowSuggestion } from '../types';

interface FollowSuggestionsProps {
  title?: string;
  suggestions: FollowSuggestion[];
  following: string[];
  onToggleFollow: (targetId: string) => void;
  onMessage: (suggestion: FollowSuggestion) => void;
  onOpenChannel?: (channelId: string) => void;
  maxItems?: number;
  variant?: 'card' | 'inline';
  /** Optional multi-select mode for adding suggested people into a group chat */
  selectedIds?: string[];
  onToggleSelect?: (suggestion: FollowSuggestion) => void;
  emptyMessage?: string;
}

export function FollowSuggestions({
  title = 'Suggested for you',
  suggestions,
  following,
  onToggleFollow,
  onMessage,
  onOpenChannel,
  maxItems = 5,
  variant = 'card',
  selectedIds,
  onToggleSelect,
  emptyMessage = 'Suggestions appear as creators join.',
}: FollowSuggestionsProps) {
  const list = suggestions.slice(0, maxItems);
  const isGroupSelect = Boolean(onToggleSelect);

  const content = (
    <div className="space-y-2.5">
      {list.length === 0 ? (
        <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed py-1">
          {emptyMessage}
        </p>
      ) : (
        list.map((s) => {
          const isFollowed = s.isFollowing || following.includes(s.id);
          const isSelected = Boolean(selectedIds?.includes(s.id));

          return (
            <div
              key={s.id}
              className="group flex items-center justify-between gap-2.5 py-1 min-w-0"
            >
              <button
                type="button"
                onClick={() => {
                  if (s.channelId && onOpenChannel && !isGroupSelect) {
                    onOpenChannel(s.channelId);
                  } else if (isGroupSelect && onToggleSelect) {
                    onToggleSelect(s);
                  } else {
                    onMessage(s);
                  }
                }}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                <div className="relative h-9 w-9 rounded-full shrink-0 overflow-hidden bg-[var(--surface-hover)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-bold uppercase text-[var(--text-primary)]">
                  {s.avatarUrl ? (
                    <img
                      src={s.avatarUrl}
                      alt={s.displayName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    s.displayName.slice(0, 1) || 'K'
                  )}
                  {s.isLive && (
                    <span
                      title="Live now"
                      className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#E50914] ring-2 ring-[var(--surface-elevated)] animate-pulse"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate group-hover:text-white">
                      {s.displayName}
                    </span>
                    {s.verified && (
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)] truncate">
                    <span className="truncate">{s.handle}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`truncate ${
                        s.isLive ? 'text-[#EF4444] font-semibold' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {s.reason}
                    </span>
                  </div>
                </div>
              </button>

              {isGroupSelect && onToggleSelect ? (
                <button
                  type="button"
                  onClick={() => onToggleSelect(s)}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {isSelected ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  <span>{isSelected ? 'Added' : 'Add'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMessage(s)}
                    title={`Chat with ${s.displayName}`}
                    aria-label={`Chat with ${s.displayName}`}
                    className="h-7 w-7 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFollow(s.id)}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      isFollowed
                        ? 'border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        : 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] hover:opacity-90'
                    }`}
                  >
                    {isFollowed ? (
                      <>
                        <UserCheck className="h-3 w-3" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  if (variant === 'inline') {
    return (
      <div className="space-y-2.5">
        {title && (
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-[#A855F7]" />
            {title}
          </h3>
        )}
        {content}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 space-y-3">
      <h2 className="text-[15px] font-bold tracking-tight flex items-center gap-1.5">
        <Sparkles className="h-4 w-4 text-[#A855F7]" />
        {title}
      </h2>
      {content}
    </section>
  );
}
