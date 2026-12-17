import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Flag,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  MoreVertical,
  Send,
  SlidersHorizontal,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GenderIcon } from './GenderIcon';
import { VideoCallStage, type RtcConnectionState } from './VideoCallStage';
import type {
  ChatMessage,
  ChatMode,
  ChatPhase,
  GenderIdentity,
  PartnerInfo,
} from '../types';

interface ChatScreenProps {
  mode: ChatMode;
  phase: Extract<ChatPhase, 'searching' | 'chatting' | 'ended'>;
  onlineCount: number;
  searchingCount: number;
  gender: GenderIdentity;
  partner: PartnerInfo | null;
  messages: ChatMessage[];
  partnerTyping: boolean;
  endedReason: string | null;
  soundEnabled: boolean;
  darkMode: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  rtcStatus: RtcConnectionState;
  mediaError: string | null;
  localAudioEnabled: boolean;
  localVideoEnabled: boolean;
  remoteAudioEnabled: boolean;
  remoteVideoEnabled: boolean;
  facingMode: 'user' | 'environment';
  canSwitchCamera: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onRetryMedia: () => void;
  onReconnectRtc: () => void;
  onSwitchMode: (mode: ChatMode) => void;
  onToggleSound: () => void;
  onToggleDarkMode: () => void;
  onCancelSearch: () => void;
  onSendMessage: (text: string) => void;
  onTypingChange: (isTyping: boolean) => void;
  onNextStranger: () => void;
  onEndChat: () => void;
  onBlockStranger: () => void;
  onOpenReport: () => void;
  onChangeFilters: () => void;
  onGoHome: () => void;
}

function formatGenderText(g: GenderIdentity): string {
  return g === 'female' ? 'Female' : 'Male';
}

export function ChatScreen({
  mode,
  phase,
  onlineCount,
  gender,
  partner,
  messages,
  partnerTyping,
  endedReason,
  soundEnabled,
  darkMode,
  localStream,
  remoteStream,
  rtcStatus,
  mediaError,
  localAudioEnabled,
  localVideoEnabled,
  remoteAudioEnabled,
  remoteVideoEnabled,
  facingMode,
  canSwitchCamera,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onRetryMedia,
  onReconnectRtc,
  onSwitchMode,
  onToggleSound,
  onToggleDarkMode,
  onCancelSearch,
  onSendMessage,
  onTypingChange,
  onNextStranger,
  onEndChat,
  onBlockStranger,
  onOpenReport,
  onChangeFilters,
  onGoHome,
}: ChatScreenProps) {
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmNext, setConfirmNext] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping, phase]);

  // Reset confirmNext when phase changes
  useEffect(() => {
    setConfirmNext(false);
    if (confirmTimerRef.current) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
  }, [phase]);

  // Close dropdown menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [menuOpen]);

  const handleNextTap = useCallback(() => {
    if (phase === 'searching') return;
    if (phase === 'ended') {
      onNextStranger();
      return;
    }

    if (!confirmNext) {
      setConfirmNext(true);
      if (confirmTimerRef.current) {
        window.clearTimeout(confirmTimerRef.current);
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmNext(false);
      }, 3500);
      return;
    }

    setConfirmNext(false);
    if (confirmTimerRef.current) {
      window.clearTimeout(confirmTimerRef.current);
    }
    onNextStranger();
  }, [phase, confirmNext, onNextStranger]);

  // Classic Omegle Esc-Esc shortcut to skip to next person
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (menuOpen) {
        setMenuOpen(false);
        return;
      }
      if (phase === 'chatting' || phase === 'ended') {
        handleNextTap();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, menuOpen, handleNextTap]);

  const handleInputChange = (value: string) => {
    setDraft(value);
    if (phase !== 'chatting') return;

    if (value.trim().length > 0 && !isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange(true);
    }

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }

    if (value.trim().length === 0) {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingChange(false);
      }
      return;
    }

    typingTimerRef.current = window.setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingChange(false);
      }
    }, 1500);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || phase !== 'chatting') return;

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange(false);
    }

    onSendMessage(text);
    setDraft('');
  };

  // Find index of latest outgoing message for "Seen" indicator
  let lastOutgoingIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].sender === 'me') {
      lastOutgoingIdx = i;
      break;
    }
  }

  const headerTitle =
    phase === 'searching'
      ? mode === 'video'
        ? 'Finding video in BD...'
        : 'Finding someone in BD...'
      : phase === 'chatting' && partnerTyping
        ? 'Typing...'
        : phase === 'chatting'
          ? mode === 'video'
            ? 'Video call live'
            : 'Chatting live'
          : 'Chat ended';

  const renderChatFeed = () => (
    <div className="flex-1 overflow-y-auto px-2 py-3 space-y-3 min-h-0">
      {phase === 'searching' && mode === 'video' ? (
        <div className="h-full flex flex-col items-center justify-center text-center px-3 py-6">
          <p className="text-sm font-semibold text-[#111c16] dark:text-[#eef4f0]">
            Searching for a live video partner
          </p>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-[#586a5f] dark:text-[#84988d]">
            <span>🇧🇩 Only Bangladesh</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <span>You:</span>
              <GenderIcon gender={gender} className="w-3.5 h-3.5" />
              <span>{formatGenderText(gender)}</span>
            </span>
          </div>
          <p className="mt-3 text-xs text-[#586a5f] dark:text-[#84988d] max-w-xs">
            You can text right here as soon as someone connects.
          </p>
          <button
            type="button"
            onClick={onCancelSearch}
            className="mt-4 min-h-[40px] px-5 rounded-full bg-white dark:bg-[#16211b] border border-black/10 dark:border-white/10 text-xs font-bold text-[#111c16] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            Cancel search
          </button>
        </div>
      ) : (
        <>
          {/* Connected header note */}
          <div className="flex flex-col items-center text-center space-y-2 pb-1">
            {phase === 'chatting' && (
              <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#16B987]/15 text-[#0b7051] dark:text-[#34d399] text-xs font-semibold">
                Connected
              </span>
            )}
            <p className="text-xs text-[#586a5f] dark:text-[#8d9f94]">
              {mode === 'video'
                ? 'Live on video & text. Say hi!'
                : 'You are now connected with someone. Say hi!'}
            </p>
            {partner && (
              <div className="flex items-center justify-center gap-1.5 text-xs text-[#425449] dark:text-[#a8bab0]">
                <span>Matched as</span>
                <strong
                  className={`inline-flex items-center gap-1 ${
                    partner.gender === 'female'
                      ? 'text-[#e0455a] dark:text-[#FF7A8B]'
                      : 'text-[#0c7a59] dark:text-[#34d399]'
                  }`}
                >
                  <GenderIcon gender={partner.gender} className="w-3.5 h-3.5" />
                  <span className="leading-none">{formatGenderText(partner.gender)}</span>
                </strong>
                <span aria-hidden="true">·</span>
                <span>Bangladesh</span>
              </div>
            )}
            {partner?.mismatchWarning && (
              <div className="inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Caution: Gender mismatch was reported on this session.</span>
              </div>
            )}
          </div>

          {/* Messages */}
          {messages.map((msg, idx) => {
            if (msg.sender === 'system') {
              return (
                <div key={msg.id} className="py-1 text-center">
                  <span className="text-xs text-[#586a5f] dark:text-[#84988d]">{msg.text}</span>
                </div>
              );
            }

            const isMe = msg.sender === 'me';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`flex items-end gap-2 max-w-[88%] sm:max-w-[82%] ${
                    isMe ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {!isMe && partner && (
                    <span
                      title={formatGenderText(partner.gender)}
                      aria-label={formatGenderText(partner.gender)}
                      className="shrink-0 select-none flex items-center justify-center"
                    >
                      <GenderIcon gender={partner.gender} className="w-7 h-7" />
                    </span>
                  )}
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed break-words whitespace-pre-wrap ${
                      isMe
                        ? 'bg-[#16B987] text-[#052016] font-medium rounded-br-md'
                        : 'bg-white dark:bg-[#18221d] text-[#111c16] dark:text-[#eef4f0] border border-black/8 dark:border-white/[0.06] rounded-bl-md'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
                {isMe && idx === lastOutgoingIdx && (
                  <span className="mt-1 mr-1 text-[11px] font-medium text-[#0d7a59] dark:text-[#16B987]">
                    {msg.seen ? 'Seen' : 'Sent'}
                  </span>
                )}
              </div>
            );
          })}

          {phase === 'ended' && (
            <div className="pt-3 pb-2 flex flex-col items-center gap-2.5 text-center">
              {endedReason && (
                <p className="text-xs text-[#586a5f] dark:text-[#84988d]">{endedReason}</p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onNextStranger}
                  className="min-h-[44px] px-5 rounded-full bg-[#16B987] hover:bg-[#13a477] text-[#052016] text-sm font-bold transition-colors cursor-pointer"
                >
                  Find new match
                </button>
                <button
                  type="button"
                  onClick={onChangeFilters}
                  className="min-h-[44px] px-4 rounded-full border border-black/10 dark:border-white/10 text-xs font-semibold text-[#3a4a40] dark:text-[#b6c8be] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Change filters
                </button>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="min-h-[44px] px-4 rounded-full border border-black/10 dark:border-white/10 text-xs font-semibold text-[#3a4a40] dark:text-[#b6c8be] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Home
                </button>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </>
      )}
    </div>
  );

  const renderComposer = () => (
    <div className="shrink-0">
      {phase === 'chatting' && partnerTyping && (
        <div className="px-3 pb-1.5 flex items-center gap-2 text-xs text-[#586a5f] dark:text-[#8d9f94]">
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-[#96aaa0] animate-bounce" />
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#96aaa0] animate-bounce"
              style={{ animationDelay: '0.15s' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#96aaa0] animate-bounce"
              style={{ animationDelay: '0.3s' }}
            />
          </span>
          <span>Typing...</span>
        </div>
      )}

      <footer className="pt-1">
        <form
          onSubmit={handleSend}
          className="rounded-full bg-white/95 dark:bg-[#141e18]/95 border border-black/10 dark:border-white/[0.08] p-1.5 shadow-lg shadow-black/5 dark:shadow-black/30 flex items-center gap-2"
        >
          <button
            type="button"
            disabled={phase === 'searching'}
            onClick={handleNextTap}
            title="Skip to next person (Esc twice)"
            className={`min-h-[44px] px-4 rounded-full text-sm font-bold transition-all shrink-0 whitespace-nowrap ${
              phase === 'searching'
                ? 'bg-slate-200 dark:bg-[#2a362f] text-slate-400 dark:text-[#65756c] cursor-not-allowed'
                : confirmNext
                  ? 'bg-[#FF5B6E] text-white cursor-pointer'
                  : 'bg-[#111c16] dark:bg-white text-white dark:text-[#0b120e] hover:opacity-90 cursor-pointer'
            }`}
          >
            {confirmNext ? 'Sure?' : 'Next'}
          </button>

          <input
            type="text"
            value={draft}
            disabled={phase !== 'chatting'}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Type a message"
            maxLength={2000}
            className="flex-1 min-w-0 bg-transparent px-2 py-2 text-[15px] text-[#111c16] dark:text-[#eef4f0] placeholder:text-[#7c8e83] dark:placeholder:text-[#5d7065] focus:outline-none disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={phase !== 'chatting' || !draft.trim()}
            aria-label="Send message"
            className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-all shrink-0 ${
              phase === 'chatting' && draft.trim()
                ? 'bg-[#16B987] hover:bg-[#13a477] text-[#052016] cursor-pointer'
                : 'bg-[#16B987]/35 text-[#052016]/60 dark:bg-[#16B987]/25 dark:text-[#0b120e] cursor-not-allowed'
            }`}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </footer>
    </div>
  );

  return (
    <div
      className={`h-dvh flex flex-col mx-auto px-3 pt-3 pb-3 sm:px-5 sm:pt-4 sm:pb-4 ${
        mode === 'video' ? 'max-w-6xl' : 'max-w-2xl'
      }`}
    >
      {/* Floating Header Bar */}
      <header className="relative z-30 shrink-0 rounded-2xl bg-white/95 dark:bg-[#141e18]/95 border border-black/10 dark:border-white/[0.08] px-3.5 py-2.5 shadow-lg shadow-black/5 dark:shadow-black/25 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold text-[#111c16] dark:text-[#f2f7f4] truncate flex items-center gap-1.5">
              {partner && phase !== 'searching' && (
                <GenderIcon gender={partner.gender} className="w-[18px] h-[18px]" />
              )}
              <span className="truncate">{headerTitle}</span>
            </h1>
            <div className="flex items-center gap-1.5 text-xs text-[#4a5b50] dark:text-[#96aaa0] truncate">
              <span className="w-2 h-2 rounded-full bg-[#16B987] shrink-0" aria-hidden="true" />
              <span className="font-semibold tabular-nums text-[#111c16] dark:text-[#e4eee8]">
                {onlineCount.toLocaleString()}
              </span>
              <span>online</span>
              {partner && phase !== 'searching' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      partner.gender === 'female'
                        ? 'text-[#e0455a] dark:text-[#FF7A8B]'
                        : 'text-[#0c7a59] dark:text-[#34d399]'
                    }`}
                  >
                    <GenderIcon gender={partner.gender} className="w-3.5 h-3.5" />
                    <span className="leading-none">{formatGenderText(partner.gender)}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Bangladesh</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Top right actions: Home + Overflow menu */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Go to Home"
            title="Home"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#3a4a40] dark:text-[#c7d6cd] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <Home className="w-5 h-5" />
          </button>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Chat options"
              aria-expanded={menuOpen}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#3a4a40] dark:text-[#c7d6cd] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#16211b] border border-black/10 dark:border-white/10 shadow-2xl py-1.5 z-50">
                {phase === 'chatting' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onEndChat();
                      }}
                      className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <LogOut className="w-4 h-4 text-[#586a5f] dark:text-[#96aaa0]" />
                      <span>End chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenReport();
                      }}
                      className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#e0455a] dark:text-[#FF6B7F] hover:bg-[#FF5B6E]/10 transition-colors"
                    >
                      <Flag className="w-4 h-4" />
                      <span>Report user</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onBlockStranger();
                      }}
                      className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#e0455a] dark:text-[#FF6B7F] hover:bg-[#FF5B6E]/10 transition-colors"
                    >
                      <Ban className="w-4 h-4" />
                      <span>Block user</span>
                    </button>
                    <div className="my-1.5 border-t border-black/[0.07] dark:border-white/[0.07]" />
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSwitchMode(mode === 'video' ? 'text' : 'video');
                  }}
                  className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  {mode === 'video' ? (
                    <>
                      <MessageSquare className="w-4 h-4 text-[#16B987]" />
                      <span>Switch to Text Chat</span>
                    </>
                  ) : (
                    <>
                      <Video className="w-4 h-4 text-[#16B987]" />
                      <span>Switch to Video Call</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onGoHome();
                  }}
                  className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <Home className="w-4 h-4 text-[#586a5f] dark:text-[#96aaa0]" />
                  <span>Go to Home</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onChangeFilters();
                  }}
                  className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#586a5f] dark:text-[#96aaa0]" />
                  <span>Mode &amp; gender</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSound}
                  className="w-full min-h-[44px] px-4 flex items-center gap-3 text-sm font-medium text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#16B987]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#586a5f] dark:text-[#96aaa0]" />
                  )}
                  <span>Sound: {soundEnabled ? 'on' : 'off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="w-full min-h-[44px] px-4 flex items-center justify-between text-sm font-medium text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <Moon className="w-4 h-4 text-[#586a5f] dark:text-[#96aaa0]" />
                    <span>Dark mode</span>
                  </span>
                  <span
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      darkMode ? 'bg-[#16B987] justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      {mode === 'video' ? (
        <div className="flex-1 min-h-0 pt-3 flex flex-col lg:flex-row gap-3">
          {/* Left / Top: Video Calling Stage */}
          <div className="lg:w-[57%] lg:h-full min-h-0 shrink-0 lg:shrink">
            <VideoCallStage
              phase={phase}
              partner={partner}
              localStream={localStream}
              remoteStream={remoteStream}
              rtcStatus={rtcStatus}
              mediaError={mediaError}
              localAudioEnabled={localAudioEnabled}
              localVideoEnabled={localVideoEnabled}
              remoteAudioEnabled={remoteAudioEnabled}
              remoteVideoEnabled={remoteVideoEnabled}
              facingMode={facingMode}
              canSwitchCamera={canSwitchCamera}
              confirmNext={confirmNext}
              onToggleAudio={onToggleAudio}
              onToggleVideo={onToggleVideo}
              onSwitchCamera={onSwitchCamera}
              onRetryMedia={onRetryMedia}
              onReconnectRtc={onReconnectRtc}
              onSwitchToText={() => onSwitchMode('text')}
              onNextTap={handleNextTap}
            />
          </div>

          {/* Right / Bottom: Live Text Chat alongside Video */}
          <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-white/75 dark:bg-[#141e18]/75 border border-black/10 dark:border-white/[0.08] p-2 sm:p-3">
            {renderChatFeed()}
            {renderComposer()}
          </div>
        </div>
      ) : phase === 'searching' ? (
        <main className="flex-1 flex flex-col items-center justify-center px-4 text-center">
          <BrandLogo size="lg" animated />
          <p className="mt-5 text-[15px] font-medium text-[#3a4a40] dark:text-[#a8bab0]">
            Looking for someone to chat with...
          </p>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-[#586a5f] dark:text-[#84988d]">
            <span>🇧🇩 Only Bangladesh</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <span>You:</span>
              <GenderIcon gender={gender} className="w-3.5 h-3.5" />
              <span>{formatGenderText(gender)}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelSearch}
            className="mt-6 min-h-[44px] px-7 rounded-full bg-white dark:bg-[#16211b] border border-black/10 dark:border-white/10 text-sm font-bold text-[#111c16] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </main>
      ) : (
        <main className="flex-1 min-h-0 flex flex-col pt-2">
          {renderChatFeed()}
          {renderComposer()}
        </main>
      )}
    </div>
  );
}
