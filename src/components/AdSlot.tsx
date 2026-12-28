import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { AdCampaign } from '../types';

interface AdSlotProps {
  placement: 'home_feed' | 'watch_sidebar' | 'preroll';
  category?: string;
  onDismiss?: () => void;
}

export function AdSlot({ placement, category = 'All', onDismiss }: AdSlotProps) {
  const [ad, setAd] = useState<AdCampaign | null>(null);
  const [skipSeconds, setSkipSeconds] = useState(5);
  const impressedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ placement, category });
    fetch(`/api/ads/serve?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : { ad: null }))
      .then((d) => {
        if (!active) return;
        setAd(d.ad || null);
        setSkipSeconds(5);
      })
      .catch(() => {
        if (active) setAd(null);
      });
    return () => {
      active = false;
    };
  }, [placement, category]);

  useEffect(() => {
    if (!ad || impressedRef.current === ad.id) return;
    impressedRef.current = ad.id;
    fetch(`/api/ads/${ad.id}/impression`, { method: 'POST' }).catch(() => {});
  }, [ad]);

  useEffect(() => {
    if (!ad || placement !== 'preroll' || skipSeconds <= 0) return;
    const t = window.setTimeout(() => setSkipSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [ad, placement, skipSeconds]);

  if (!ad) return null;

  const handleClick = async () => {
    try {
      const res = await fetch(`/api/ads/${ad.id}/click`, { method: 'POST' });
      const data = await res.json();
      const target = data.clickUrl || ad.clickUrl;
      if (target && (target.startsWith('https://') || target.startsWith('http://') || target.startsWith('/'))) {
        const a = document.createElement('a');
        a.href = target;
        if (target.startsWith('http')) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.click();
      }
    } catch {
      // Ignore tracking error
    }
  };

  if (placement === 'preroll') {
    return (
      <div className="mb-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {ad.creativeUrl && (
            <img
              src={ad.creativeUrl}
              alt={ad.title}
              referrerPolicy="no-referrer"
              className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-neutral-900"
            />
          )}
          <div className="min-w-0 space-y-0.5">
            <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Sponsored · {ad.sponsorName}
            </div>
            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{ad.title}</div>
            {ad.description && (
              <div className="text-[11px] text-[var(--text-secondary)] line-clamp-1">{ad.description}</div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90"
          >
            {ad.ctaLabel} <ExternalLink className="h-3 w-3" />
          </button>
          {onDismiss && (
            <button
              disabled={skipSeconds > 0}
              onClick={onDismiss}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] disabled:opacity-50"
            >
              {skipSeconds > 0 ? `Skip in ${skipSeconds}s` : 'Skip'}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (placement === 'watch_sidebar') {
    return (
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden">
        {ad.creativeUrl && (
          <button onClick={handleClick} className="block w-full aspect-video bg-neutral-900 overflow-hidden">
            <img
              src={ad.creativeUrl}
              alt={ad.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
            />
          </button>
        )}
        <div className="p-3.5 space-y-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Sponsored · {ad.sponsorName}
          </div>
          <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug">{ad.title}</div>
          {ad.description && (
            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">{ad.description}</p>
          )}
          <button
            onClick={handleClick}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90"
          >
            {ad.ctaLabel} <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </div>
    );
  }

  // home_feed native monochrome card
  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
        {ad.creativeUrl && (
          <button onClick={handleClick} className="w-full sm:w-44 aspect-video rounded-lg overflow-hidden bg-neutral-900 shrink-0">
            <img
              src={ad.creativeUrl}
              alt={ad.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
            />
          </button>
        )}
        <div className="space-y-1 min-w-0">
          <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--text-muted)]">
            Sponsored · {ad.sponsorName}
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{ad.title}</h3>
          {ad.description && (
            <p className="text-xs text-[var(--text-secondary)] max-w-xl leading-relaxed">{ad.description}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90 whitespace-nowrap"
        >
          {ad.ctaLabel} <ExternalLink className="h-3.5 w-3.5" />
        </button>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Dismiss ad"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
