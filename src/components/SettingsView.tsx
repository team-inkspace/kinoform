import React, { useEffect, useState } from 'react';
import { Camera, Check, Copy, Image as ImageIcon, Trash2, AlertCircle, LogOut } from 'lucide-react';
import { UserSettings, UserProfile, ThemeMode, Channel } from '../types';
import { supabase } from '../lib/supabase';

interface SettingsViewProps {
  settings: UserSettings;
  profile: UserProfile | null;
  accessToken?: string;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onClearHistory: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onProfileUpdated: (profile: UserProfile, channel?: Channel) => void;
}

export function SettingsView({
  settings,
  profile,
  accessToken,
  onUpdateSettings,
  onClearHistory,
  onOpenAuth,
  onSignOut,
  onProfileUpdated,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [websiteUrl, setWebsiteUrl] = useState(profile?.websiteUrl || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [bannerUrl, setBannerUrl] = useState(profile?.bannerUrl || '');
  const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || '');
    setBio(profile?.bio || '');
    setWebsiteUrl(profile?.websiteUrl || '');
    setAvatarUrl(profile?.avatarUrl || '');
    setBannerUrl(profile?.bannerUrl || '');
  }, [profile?.id, profile?.displayName, profile?.bio, profile?.websiteUrl, profile?.avatarUrl, profile?.bannerUrl]);

  const persistProfile = async (patch: {
    displayName?: string;
    bio?: string;
    websiteUrl?: string;
    avatarUrl?: string;
    bannerUrl?: string;
  }) => {
    if (!profile) return;
    setSaving(true);
    setMessage(null);
    try {
      let token = accessToken;
      if (!token) {
        const { data } = await supabase.auth.getSession();
        token = data.session?.access_token;
      }
      if (!token) {
        throw new Error('Please sign in again to save profile changes.');
      }

      const res = await fetch('/api/profile/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not save profile changes.');
      }

      // Sync account metadata so photo and cover persist across sign-ins
      const metaPatch: Record<string, string> = {};
      if (patch.displayName !== undefined) metaPatch.display_name = patch.displayName;
      if (patch.avatarUrl !== undefined) metaPatch.avatar_url = patch.avatarUrl;
      if (patch.bannerUrl !== undefined) metaPatch.banner_url = patch.bannerUrl;
      if (Object.keys(metaPatch).length > 0) {
        await supabase.auth.updateUser({ data: metaPatch }).catch(() => {});
      }

      const merged: UserProfile = {
        ...profile,
        displayName: data.profile?.displayName ?? patch.displayName ?? profile.displayName,
        bio: data.profile?.bio ?? patch.bio ?? profile.bio,
        websiteUrl: data.profile?.websiteUrl ?? patch.websiteUrl ?? profile.websiteUrl,
        avatarUrl: data.profile?.avatarUrl ?? patch.avatarUrl ?? profile.avatarUrl,
        bannerUrl: data.profile?.bannerUrl ?? patch.bannerUrl ?? profile.bannerUrl,
      };
      onProfileUpdated(merged, data.channel);
      setMessage({ kind: 'ok', text: 'Profile updated.' });
    } catch (err) {
      setMessage({ kind: 'err', text: (err as Error).message || 'Could not save profile.' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (file: File, target: 'avatar' | 'banner') => {
    if (!file.type.startsWith('image/')) {
      setMessage({ kind: 'err', text: 'Please select an image file (JPG, PNG, WebP, or GIF).' });
      return;
    }
    setMessage(null);
    setUploading(target);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Image upload failed.');
      }
      if (target === 'avatar') {
        setAvatarUrl(data.url);
        await persistProfile({ avatarUrl: data.url });
      } else {
        setBannerUrl(data.url);
        await persistProfile({ bannerUrl: data.url });
      }
    } catch (err) {
      setMessage({ kind: 'err', text: (err as Error).message || 'Image upload failed.' });
    } finally {
      setUploading(null);
    }
  };

  const handleCopyChatLink = async () => {
    if (!profile?.username) return;
    const url = `${window.location.origin}/?chat=@${profile.username}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setMessage({ kind: 'err', text: 'Could not copy link.' });
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-16">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Profile & Settings</h1>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Manage your profile photo, cover image, appearance, and playback preferences.
        </p>
      </div>

      {/* Profile & Cover Editor */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden">
        {profile ? (
          <>
            {/* Cover image area */}
            <div className="relative h-36 sm:h-48 w-full bg-neutral-900">
              {bannerUrl ? (
                <img
                  src={bannerUrl}
                  alt="Cover"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-neutral-800 to-black flex items-center justify-center text-xs text-neutral-400">
                  No cover image uploaded
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
              <div className="absolute top-3 right-3 flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/75 border border-white/20 text-white text-xs font-medium cursor-pointer hover:bg-black backdrop-blur-sm">
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{uploading === 'banner' ? 'Uploading...' : bannerUrl ? 'Change cover' : 'Upload cover'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading !== null || saving}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleUpload(f, 'banner');
                    }}
                  />
                </label>
                {bannerUrl && (
                  <button
                    type="button"
                    disabled={uploading !== null || saving}
                    onClick={() => {
                      setBannerUrl('');
                      persistProfile({ bannerUrl: '' });
                    }}
                    className="p-1.5 rounded-lg bg-black/75 border border-white/20 text-white hover:bg-black backdrop-blur-sm"
                    title="Remove cover"
                    aria-label="Remove cover"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Avatar row overlapping cover */}
              <div className="flex flex-wrap items-end justify-between gap-4 -mt-14 sm:-mt-16 relative z-10">
                <div className="flex items-end gap-4 min-w-0">
                  <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full border-4 border-[var(--surface-elevated)] bg-neutral-900 text-white flex items-center justify-center overflow-hidden shrink-0">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={displayName || profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-semibold uppercase">
                        {(displayName || profile.displayName || 'K').slice(0, 1)}
                      </span>
                    )}
                    <label
                      title="Upload profile picture"
                      className="absolute inset-0 bg-black/50 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer text-white"
                    >
                      <Camera className="h-5 w-5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploading !== null || saving}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) handleUpload(f, 'avatar');
                        }}
                      />
                    </label>
                  </div>
                  <div className="min-w-0 pb-1">
                    <div className="font-semibold text-base truncate">{profile.displayName}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      @{profile.username} · {profile.email}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-xs font-medium cursor-pointer">
                    <Camera className="h-3.5 w-3.5" />
                    <span>{uploading === 'avatar' ? 'Uploading...' : 'Change photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploading !== null || saving}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) handleUpload(f, 'avatar');
                      }}
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      disabled={uploading !== null || saving}
                      onClick={() => {
                        setAvatarUrl('');
                        persistProfile({ avatarUrl: '' });
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign out
                  </button>
                </div>
              </div>

              {message && (
                <div className="flex items-center gap-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-xs">
                  {message.kind === 'ok' ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{message.text}</span>
                </div>
              )}

              {/* Direct chat link */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-xs">
                <div className="min-w-0 truncate">
                  <span className="text-[var(--text-muted)] mr-1.5">Your chat link:</span>
                  <span className="font-mono">/?chat=@{profile.username}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyChatLink}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] shrink-0"
                >
                  {copiedLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedLink ? 'Copied' : 'Copy link'}
                </button>
              </div>

              {/* Editable profile fields */}
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  persistProfile({ displayName: displayName.trim(), bio: bio.trim(), websiteUrl: websiteUrl.trim() });
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">Display name</span>
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                      maxLength={60}
                      placeholder="Your name"
                      className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">Website (optional)</span>
                    <input
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      maxLength={200}
                      placeholder="https://yoursite.com"
                      className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="text-[var(--text-secondary)]">Bio</span>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    maxLength={500}
                    placeholder="Tell people a little about yourself"
                    className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
                  />
                </label>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving || uploading !== null || !displayName.trim()}
                    className="px-5 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
                  >
                    {saving ? 'Saving...' : 'Save profile'}
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold">Account</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Sign in to upload your profile picture, cover image, and sync your channel and chats.
              </p>
            </div>
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
            >
              Sign in / Sign up
            </button>
          </div>
        )}
      </section>

      {/* Appearance */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="flex items-center gap-2">
          {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => onUpdateSettings({ theme: mode })}
              className={`px-4 py-2 rounded-lg text-xs capitalize border transition-colors ${
                settings.theme === mode
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold'
                  : 'border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </section>

      {/* Playback & Privacy */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
        <h2 className="text-sm font-semibold">Playback & privacy</h2>
        <div className="space-y-3 text-xs">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>Autoplay next recommended video</span>
            <input
              type="checkbox"
              checked={settings.autoplay}
              onChange={(e) => onUpdateSettings({ autoplay: e.target.checked })}
              className="accent-neutral-900 dark:accent-white"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>Enable captions by default when available</span>
            <input
              type="checkbox"
              checked={settings.captionsEnabled}
              onChange={(e) => onUpdateSettings({ captionsEnabled: e.target.checked })}
              className="accent-neutral-900 dark:accent-white"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>Pause watch history tracking</span>
            <input
              type="checkbox"
              checked={settings.pauseWatchHistory}
              onChange={(e) => onUpdateSettings({ pauseWatchHistory: e.target.checked })}
              className="accent-neutral-900 dark:accent-white"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>Restricted mode (filter mature videos)</span>
            <input
              type="checkbox"
              checked={settings.restrictedMode}
              onChange={(e) => onUpdateSettings({ restrictedMode: e.target.checked })}
              className="accent-neutral-900 dark:accent-white"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <span>Email notifications</span>
            <input
              type="checkbox"
              checked={settings.emailNotifications}
              onChange={(e) => onUpdateSettings({ emailNotifications: e.target.checked })}
              className="accent-neutral-900 dark:accent-white"
            />
          </label>
          <div className="pt-2 border-t border-[var(--border-hairline)] flex justify-between items-center">
            <span className="text-[var(--text-secondary)]">Clear saved viewing history</span>
            <button
              onClick={onClearHistory}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
            >
              Clear history
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
