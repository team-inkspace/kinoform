import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Plus,
  Search,
  Paperclip,
  Check,
  CheckCheck,
  Reply,
  Trash2,
  X,
  ArrowLeft,
  Users,
  MessageSquare,
  Loader2,
  Link2,
  Check as CheckIcon,
} from 'lucide-react';
import { ChatConversation, ChatMessage, UserProfile, Channel, FollowSuggestion } from '../types';
import { formatRelativeDate } from '../lib/format';
import { FollowSuggestions } from './FollowSuggestions';

interface MessagesViewProps {
  conversations: ChatConversation[];
  channels: Channel[];
  profile: UserProfile | null;
  suggestions: FollowSuggestion[];
  following: string[];
  onToggleFollow: (targetId: string) => void;
  initialConversationId?: string | null;
  onConversationsChange: (convs: ChatConversation[]) => void;
}

const QUICK_REACTIONS = ['♥', '👍', '🔥', '😂', '👏'];

/**
 * WhatsApp-inspired real-time messaging inbox (Direct & Group Chat).
 * Intentionally excludes voice/video calling features per product requirement.
 */
export function MessagesView({
  conversations,
  channels,
  profile,
  suggestions,
  following,
  onToggleFollow,
  initialConversationId,
  onConversationsChange,
}: MessagesViewProps) {
  const myId = profile?.id || 'u-local-creator';
  const myName = profile?.displayName || 'You';
  const myHandle = profile ? `@${profile.username}` : '@you';

  const [activeId, setActiveId] = useState<string>(initialConversationId || conversations[0]?.id || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newType, setNewType] = useState<'direct' | 'group'>('direct');
  const [newName, setNewName] = useState('');
  const [newTargetName, setNewTargetName] = useState('');
  const [newTargetHandle, setNewTargetHandle] = useState('');
  const [selectedGroupUsers, setSelectedGroupUsers] = useState<FollowSuggestion[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialConversationId));

  const wsRef = useRef<WebSocket | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialConversationId) {
      setActiveId(initialConversationId);
      setMobileShowThread(true);
    }
  }, [initialConversationId]);

  const active = conversations.find((c) => c.id === activeId) || null;

  const getConvTitle = (c: ChatConversation) => {
    if (c.type === 'group') return c.name || 'Group chat';
    const other = c.participants.find((p) => p.id !== myId) || c.participants[0];
    return other?.name || 'Chat';
  };

  const getConvInitial = (c: ChatConversation) => getConvTitle(c).slice(0, 1).toUpperCase();

  // Fetch messages when active conversation changes
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    fetch(`/api/conversations/${activeId}/messages`)
      .then((r) => r.json())
      .then((d) => {
        setMessages(Array.isArray(d.messages) ? d.messages : []);
        requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'auto' }));
      })
      .catch(() => {});
    fetch(`/api/conversations/${activeId}/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: myId }),
    }).catch(() => {});
  }, [activeId, myId]);

  // Real-time WebSocket updates for DMs, read receipts, typing, reactions, deletes
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'dm:message' && msg.payload) {
          const m = msg.payload as ChatMessage;
          if (msg.conversation) {
            onConversationsChange([
              msg.conversation,
              ...conversations.filter((c) => c.id !== msg.conversation.id),
            ]);
          }
          if (m.conversationId === activeId) {
            setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
            requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }));
            if (m.senderId !== myId) {
              fetch(`/api/conversations/${activeId}/read`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: myId }),
              }).catch(() => {});
            }
          }
        } else if (msg.type === 'dm:updated' && msg.payload) {
          setMessages((prev) => prev.map((x) => (x.id === msg.payload.id ? msg.payload : x)));
        } else if (msg.type === 'dm:deleted' && msg.payload?.conversationId === activeId) {
          setMessages((prev) => prev.filter((x) => x.id !== msg.payload.msgId));
        } else if (msg.type === 'dm:read' && msg.payload?.conversationId === activeId) {
          setMessages((prev) =>
            prev.map((x) =>
              x.readBy.includes(msg.payload.userId)
                ? x
                : { ...x, readBy: [...x.readBy, msg.payload.userId] }
            )
          );
        } else if (
          msg.type === 'dm:typing' &&
          msg.payload?.conversationId === activeId &&
          msg.payload?.userId !== myId
        ) {
          setTypingUser(msg.payload.userName || 'Someone');
          if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
          typingTimerRef.current = window.setTimeout(() => setTypingUser(null), 2200);
        }
      } catch {
        // Ignore
      }
    };

    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      ws.close();
    };
  }, [activeId, myId, conversations, onConversationsChange]);

  const filteredConvs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => getConvTitle(c).toLowerCase().includes(q) || (c.lastMessageText || '').toLowerCase().includes(q));
  }, [conversations, search]);

  const sendMessage = async (attachment?: { url: string; type: 'image' | 'video' | 'audio' | 'file'; name: string }) => {
    if (!active) return;
    if (!draft.trim() && !attachment) return;
    const text = draft.trim();
    setDraft('');
    const currentReply = replyTo;
    setReplyTo(null);

    await fetch(`/api/conversations/${active.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: myId,
        senderName: myName,
        senderAvatar: profile?.avatarUrl || '',
        body: text,
        attachmentUrl: attachment?.url,
        attachmentType: attachment?.type,
        attachmentName: attachment?.name,
        replyToId: currentReply?.id,
        replyToText: currentReply?.body || currentReply?.attachmentName,
      }),
    });
  };

  const handleAttach = async (file: File) => {
    if (!active) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) return;
      const type = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
            ? 'audio'
            : 'file';
      await sendMessage({ url: data.url, type, name: file.name });
    } finally {
      setUploading(false);
    }
  };

  const startDirectWithSuggestion = async (s: FollowSuggestion) => {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'direct',
        participants: [
          { id: myId, name: myName, handle: myHandle, avatarUrl: profile?.avatarUrl || '' },
          { id: s.id, name: s.displayName, handle: s.handle, avatarUrl: s.avatarUrl || '' },
        ],
      }),
    });
    if (res.ok) {
      const conv = await res.json();
      onConversationsChange([conv, ...conversations.filter((c) => c.id !== conv.id)]);
      setActiveId(conv.id);
      setMobileShowThread(true);
      setNewOpen(false);
    }
  };

  const filteredSuggestions = useMemo(() => {
    const q = (newOpen ? newTargetHandle || newTargetName : search).trim().toLowerCase().replace(/^@/, '');
    if (!q) return suggestions;
    return suggestions.filter(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.handle.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q)
    );
  }, [suggestions, newOpen, newTargetHandle, newTargetName, search]);

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);

    if (newType === 'group' && selectedGroupUsers.length > 0 && !newTargetName.trim() && !newTargetHandle.trim()) {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'group',
          name: newName.trim() || 'Group chat',
          participants: [
            { id: myId, name: myName, handle: myHandle, avatarUrl: profile?.avatarUrl || '' },
            ...selectedGroupUsers.map((s) => ({
              id: s.id,
              name: s.displayName,
              handle: s.handle,
              avatarUrl: s.avatarUrl || '',
            })),
          ],
        }),
      });
      if (res.ok) {
        const conv = await res.json();
        onConversationsChange([conv, ...conversations.filter((c) => c.id !== conv.id)]);
        setActiveId(conv.id);
        setMobileShowThread(true);
        setNewOpen(false);
        setNewName('');
        setSelectedGroupUsers([]);
      }
      return;
    }

    if (!newTargetName.trim() && !newTargetHandle.trim()) return;

    let resolvedId = '';
    let resolvedName = newTargetName.trim();
    let resolvedHandle = newTargetHandle.trim();

    if (resolvedHandle && newType === 'direct') {
      const clean = resolvedHandle.replace(/^@/, '').toLowerCase();
      const lookup = await fetch(`/api/users/by-username/${encodeURIComponent(clean)}`);
      if (lookup.ok) {
        const u = await lookup.json();
        resolvedId = u.id;
        resolvedName = resolvedName || u.displayName;
        resolvedHandle = u.handle;
      } else if (!resolvedName) {
        setLookupError(`No account found with username @${clean}.`);
        return;
      }
    }

    const finalHandle = resolvedHandle
      ? resolvedHandle.startsWith('@')
        ? resolvedHandle
        : `@${resolvedHandle}`
      : `@${resolvedName.toLowerCase().replace(/\s+/g, '')}`;
    const manualParticipant = {
      id: resolvedId || `u-${finalHandle.replace(/[^a-z0-9]/gi, '')}`,
      name: resolvedName || finalHandle.replace(/^@/, ''),
      handle: finalHandle,
    };
    const extraGroupParticipants =
      newType === 'group'
        ? selectedGroupUsers.map((s) => ({
            id: s.id,
            name: s.displayName,
            handle: s.handle,
            avatarUrl: s.avatarUrl || '',
          }))
        : [];
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: newType,
        name: newType === 'group' ? newName.trim() || 'Group chat' : undefined,
        participants: [
          { id: myId, name: myName, handle: myHandle, avatarUrl: profile?.avatarUrl || '' },
          manualParticipant,
          ...extraGroupParticipants,
        ],
      }),
    });
    if (res.ok) {
      const conv = await res.json();
      onConversationsChange([conv, ...conversations.filter((c) => c.id !== conv.id)]);
      setActiveId(conv.id);
      setMobileShowThread(true);
      setNewOpen(false);
      setNewName('');
      setNewTargetName('');
      setNewTargetHandle('');
      setSelectedGroupUsers([]);
    }
  };

  const startChannelChat = async (ch: Channel) => {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'direct',
        participants: [
          { id: myId, name: myName, handle: myHandle, avatarUrl: profile?.avatarUrl || '' },
          { id: ch.ownerId || ch.id, name: ch.name, handle: ch.handle, avatarUrl: ch.avatarUrl },
        ],
      }),
    });
    if (res.ok) {
      const conv = await res.json();
      onConversationsChange([conv, ...conversations.filter((c) => c.id !== conv.id)]);
      setActiveId(conv.id);
      setMobileShowThread(true);
      setNewOpen(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto h-[calc(100vh-112px)] min-h-[520px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden grid grid-cols-1 md:grid-cols-[310px_minmax(0,1fr)]">
      {/* Left Conversation List */}
      <aside
        className={`flex flex-col border-r border-[var(--border-hairline)] min-h-0 ${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-[var(--border-hairline)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold tracking-tight">Messages</h1>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  const link = `${window.location.origin}/?chat=@${profile?.username || 'creator'}`;
                  navigator.clipboard?.writeText(link).catch(() => {});
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 1800);
                }}
                title="Copy my chat URL"
                className="h-8 px-2 rounded-lg border border-[var(--border-hairline)] text-[11px] inline-flex items-center gap-1 hover:bg-[var(--surface-hover)]"
              >
                {copiedLink ? <CheckIcon className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Link'}</span>
              </button>
              <button
                onClick={() => {
                  setLookupError(null);
                  setNewOpen(true);
                }}
                className="h-8 px-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats..."
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col">
          <div className="divide-y divide-[var(--border-hairline)]">
            {filteredConvs.length === 0 ? (
              <div className="p-5 text-center space-y-1.5 text-xs text-[var(--text-muted)]">
                <MessageSquare className="h-5 w-5 mx-auto opacity-50" />
                <p>No chats yet.</p>
              </div>
            ) : (
              filteredConvs.map((c) => {
                const unread = c.unreadBy?.[myId] || 0;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setActiveId(c.id);
                      setMobileShowThread(true);
                    }}
                    className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors ${
                      c.id === activeId ? 'bg-[var(--surface-hover)]' : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <div className="h-10 w-10 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-xs font-semibold">
                      {c.type === 'group' ? <Users className="h-4 w-4" /> : getConvInitial(c)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{getConvTitle(c)}</span>
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                          {formatRelativeDate(c.lastMessageAt || c.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className="text-[11px] text-[var(--text-muted)] truncate">
                          {c.lastMessageText || 'No messages yet'}
                        </span>
                        {unread > 0 && (
                          <span className="h-4 min-w-[16px] px-1 rounded-full bg-[#E50914] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Algorithm-ranked Follow & Direct Chat suggestions directly in sidebar */}
          {suggestions.length > 0 && (
            <div className="mt-auto border-t border-[var(--border-hairline)] p-3.5">
              <FollowSuggestions
                title="Suggested to chat"
                variant="inline"
                suggestions={suggestions}
                following={following}
                onToggleFollow={onToggleFollow}
                onMessage={startDirectWithSuggestion}
                maxItems={4}
              />
            </div>
          )}
        </div>
      </aside>

      {/* Right Active Thread (Strictly text/media chat — zero calling) */}
      <section className={`flex flex-col min-h-0 ${!mobileShowThread ? 'hidden md:flex' : 'flex'}`}>
        {!active ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 space-y-6 overflow-y-auto">
            <div className="text-center space-y-2 max-w-sm">
              <div className="mx-auto h-12 w-12 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-center">
                <MessageSquare className="h-5 w-5 text-[var(--text-muted)]" />
              </div>
              <h2 className="text-base font-semibold">Messages</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Direct and group messaging.
              </p>
              <button
                onClick={() => setNewOpen(true)}
                className="mt-1 px-4 py-2 rounded-full bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                Start a chat
              </button>
            </div>

            {suggestions.length > 0 && (
              <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 p-4">
                <FollowSuggestions
                  title="Suggested people to follow & chat"
                  variant="inline"
                  suggestions={suggestions}
                  following={following}
                  onToggleFollow={onToggleFollow}
                  onMessage={startDirectWithSuggestion}
                  maxItems={5}
                />
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Thread Header — NO call buttons */}
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  onClick={() => setMobileShowThread(false)}
                  className="md:hidden h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] flex items-center justify-center shrink-0"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="h-9 w-9 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-xs font-semibold">
                  {active.type === 'group' ? <Users className="h-4 w-4" /> : getConvInitial(active)}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{getConvTitle(active)}</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {typingUser
                      ? `${typingUser} is typing...`
                      : active.type === 'group'
                        ? `${active.participants.length} members`
                        : 'Direct message'}
                  </div>
                </div>
              </div>
            </div>

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[var(--surface-canvas)]/40">
              {messages.length === 0 ? (
                <div className="py-16 text-center text-xs text-[var(--text-muted)]">Say hello to begin this conversation.</div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === myId;
                  const readByOthers = m.readBy?.some((id) => id !== m.senderId);
                  return (
                    <div key={m.id} className={`group flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div className={`flex items-end gap-1.5 max-w-[82%] sm:max-w-[70%] ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div
                          className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed border ${
                            mine
                              ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent'
                              : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                          }`}
                        >
                          {!mine && active.type === 'group' && (
                            <div className="text-[10px] font-semibold opacity-70 mb-0.5">{m.senderName}</div>
                          )}
                          {m.replyToText && (
                            <div className="mb-1.5 pl-2 border-l-2 border-current/40 opacity-75 text-[11px] truncate max-w-[220px]">
                              {m.replyToText}
                            </div>
                          )}
                          {m.attachmentUrl && (
                            <div className="mb-1.5 rounded-lg overflow-hidden">
                              {m.attachmentType === 'image' ? (
                                <img src={m.attachmentUrl} alt="" className="max-h-56 w-auto rounded-lg" />
                              ) : m.attachmentType === 'video' ? (
                                <video src={m.attachmentUrl} controls className="max-h-56 rounded-lg" />
                              ) : m.attachmentType === 'audio' ? (
                                <audio src={m.attachmentUrl} controls className="h-8 max-w-[220px]" />
                              ) : (
                                <a href={m.attachmentUrl} target="_blank" rel="noreferrer" className="underline">
                                  {m.attachmentName || 'Download file'}
                                </a>
                              )}
                            </div>
                          )}
                          {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                          <div className="mt-1 flex items-center justify-end gap-1 text-[9px] opacity-60 tabular-nums">
                            <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            {mine && (readByOthers ? <CheckCheck className="h-3 w-3" /> : <Check className="h-3 w-3" />)}
                          </div>
                        </div>

                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 pb-1">
                          <button
                            onClick={() => setReplyTo(m)}
                            className="h-6 w-6 rounded hover:bg-[var(--surface-hover)] flex items-center justify-center text-[var(--text-muted)]"
                            aria-label="Reply"
                          >
                            <Reply className="h-3 w-3" />
                          </button>
                          {QUICK_REACTIONS.slice(0, 2).map((rx) => (
                            <button
                              key={rx}
                              onClick={() =>
                                fetch(`/api/conversations/${active.id}/messages/${m.id}/react`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ reaction: rx, userId: myId }),
                                })
                              }
                              className="h-6 w-6 rounded hover:bg-[var(--surface-hover)] flex items-center justify-center text-[11px]"
                            >
                              {rx}
                            </button>
                          ))}
                          {mine && (
                            <button
                              onClick={() => fetch(`/api/conversations/${active.id}/messages/${m.id}`, { method: 'DELETE' })}
                              className="h-6 w-6 rounded hover:bg-[var(--surface-hover)] flex items-center justify-center text-[var(--text-muted)]"
                              aria-label="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {m.reactions && Object.keys(m.reactions).length > 0 && (
                        <div className="flex gap-1 mt-1">
                          {Object.entries(m.reactions).map(([rx, users]) => (
                            <span
                              key={rx}
                              className="px-1.5 py-0.5 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] text-[10px] tabular-nums"
                            >
                              {rx} {users.length}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {/* Reply bar */}
            {replyTo && (
              <div className="px-4 py-2 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[var(--text-secondary)]">
                  Replying to <strong className="text-[var(--text-primary)]">{replyTo.senderName}</strong>: {replyTo.body || replyTo.attachmentName}
                </span>
                <button onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 border-t border-[var(--border-hairline)] flex items-center gap-2"
            >
              <label className="h-9 w-9 rounded-lg border border-[var(--border-hairline)] flex items-center justify-center hover:bg-[var(--surface-hover)] cursor-pointer shrink-0">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                <input
                  type="file"
                  accept="image/*,video/*,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAttach(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (wsRef.current?.readyState === WebSocket.OPEN && active) {
                    wsRef.current.send(
                      JSON.stringify({ type: 'dm:typing', conversationId: active.id, userId: myId, userName: myName })
                    );
                  }
                }}
                placeholder="Type a message..."
                className="flex-1 min-w-0 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="h-9 w-9 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] flex items-center justify-center disabled:opacity-40 shrink-0"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}
      </section>

      {/* New Chat / Group Modal */}
      {newOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateConversation}
            className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Start conversation</h3>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setNewType('direct')}
                className={`flex-1 py-2 rounded-lg border ${
                  newType === 'direct' ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold' : 'border-[var(--border-hairline)]'
                }`}
              >
                Direct message
              </button>
              <button
                type="button"
                onClick={() => setNewType('group')}
                className={`flex-1 py-2 rounded-lg border ${
                  newType === 'group' ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold' : 'border-[var(--border-hairline)]'
                }`}
              >
                Group chat
              </button>
            </div>

            {newType === 'group' && (
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Group name"
                className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
              />
            )}

            {lookupError && (
              <div className="text-xs px-3 py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                {lookupError}
              </div>
            )}

            <input
              value={newTargetHandle}
              onChange={(e) => setNewTargetHandle(e.target.value)}
              placeholder="Username (e.g. @priyanshu)"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            />
            <input
              value={newTargetName}
              onChange={(e) => setNewTargetName(e.target.value)}
              placeholder="Display name (optional if @username exists)"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            />

            {(filteredSuggestions.length > 0 || channels.length > 0) && (
              <div className="pt-2 border-t border-[var(--border-hairline)] max-h-48 overflow-y-auto">
                {filteredSuggestions.length > 0 ? (
                  <FollowSuggestions
                    title={newType === 'group' ? 'Add people to group' : 'Suggested people'}
                    variant="inline"
                    suggestions={filteredSuggestions}
                    following={following}
                    onToggleFollow={onToggleFollow}
                    onMessage={startDirectWithSuggestion}
                    maxItems={10}
                    selectedIds={newType === 'group' ? selectedGroupUsers.map((x) => x.id) : undefined}
                    onToggleSelect={
                      newType === 'group'
                        ? (s) =>
                            setSelectedGroupUsers((prev) =>
                              prev.some((x) => x.id === s.id)
                                ? prev.filter((x) => x.id !== s.id)
                                : [...prev, s]
                            )
                        : undefined
                    }
                  />
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[var(--text-muted)]">Registered channels</div>
                    {channels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => startChannelChat(ch)}
                        className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-[var(--surface-hover)] text-left text-xs"
                      >
                        <div className="h-6 w-6 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[10px] font-semibold">
                          {ch.name.slice(0, 1).toUpperCase()}
                        </div>
                        <span className="font-medium truncate">{ch.name}</span>
                        <span className="text-[var(--text-muted)] truncate">{ch.handle}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                Open chat
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
