import React, { useState, useEffect } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn: () => void;
}

export function AuthModal({ open, onClose, onSignedIn }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'signup' || !username.trim()) {
      setUsernameStatus(null);
      return;
    }
    const clean = username.trim().toLowerCase().replace(/^@/, '');
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/check?username=${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (data.available) setUsernameStatus({ ok: true, msg: `@${data.username} is available` });
        else setUsernameStatus({ ok: false, msg: data.reason || `@${clean} is already taken` });
      } catch {
        setUsernameStatus(null);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [username, mode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        onSignedIn();
        onClose();
      } else if (mode === 'signup') {
        const cleanUser = username.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_.]/g, '');
        if (cleanUser.length < 3 || cleanUser.length > 24) {
          throw new Error('Username must be 3–24 lowercase letters, numbers, dots, or underscores.');
        }
        const check = await fetch(`/api/users/check?username=${encodeURIComponent(cleanUser)}`).then((r) => r.json());
        if (!check.available) {
          throw new Error(check.reason || `@${cleanUser} is already taken.`);
        }
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: displayName.trim() || cleanUser,
              username: cleanUser,
            },
          },
        });
        if (err) throw err;
        if (data.session) {
          onSignedIn();
          onClose();
        } else {
          setNotice(`Account created for @${cleanUser}. Check your inbox to verify your email before signing in.`);
        }
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (err) throw err;
        setNotice('Password reset link sent to your email address.');
      }
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              {mode === 'signin' ? 'Sign in to Kinoform' : mode === 'signup' ? 'Create your account' : 'Reset password'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Sign in to post, chat, stream, and customize your channel.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--surface-hover)]" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--surface-subtle)] border border-neutral-400/30 px-3 py-2.5 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--surface-subtle)] border border-neutral-400/30 px-3 py-2.5 text-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <>
              <div className="space-y-1">
                <label className="text-xs text-[var(--text-secondary)]">Display name</label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your channel or creator name"
                  className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-[var(--text-secondary)]">Username (for your chat link)</label>
                <div className="flex items-center rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] overflow-hidden">
                  <span className="pl-3.5 pr-1 text-sm text-[var(--text-muted)]">@</span>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                    minLength={3}
                    maxLength={24}
                    placeholder="priyanshu"
                    className="flex-1 min-w-0 bg-transparent pr-3.5 py-2.5 text-sm focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] gap-2">
                  <span className="text-[var(--text-muted)] truncate">
                    Chat link: ?chat=@{username || 'username'}
                  </span>
                  {usernameStatus && (
                    <span className={`shrink-0 ${usernameStatus.ok ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]'}`}>
                      {usernameStatus.msg}
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-secondary)]">Email address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
            />
          </div>
          {mode !== 'forgot' && (
            <div className="space-y-1">
              <label className="text-xs text-[var(--text-secondary)]">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={loading || (mode === 'signup' && usernameStatus?.ok === false)}
            className="w-full py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
          >
            {loading
              ? 'Working...'
              : mode === 'signin'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Send reset link'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-hairline)]">
          {mode === 'signin' ? (
            <>
              <button onClick={() => setMode('forgot')} className="hover:underline">
                Forgot password?
              </button>
              <button onClick={() => setMode('signup')} className="font-semibold text-[var(--text-primary)] hover:underline">
                Create account
              </button>
            </>
          ) : (
            <button onClick={() => setMode('signin')} className="font-semibold text-[var(--text-primary)] hover:underline">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
