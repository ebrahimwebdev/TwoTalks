import { useCallback, useEffect, useRef, useState } from 'react';
import { LandingScreen } from './components/LandingScreen';
import { SetupScreen } from './components/SetupScreen';
import { ChatScreen } from './components/ChatScreen';
import { InfoModal, type ModalType } from './components/InfoModal';
import { playNotificationChime } from './utils/sound';
import type {
  ChatMessage,
  ChatPhase,
  GenderIdentity,
  GenderPreference,
  PartnerInfo,
  RegionChoice,
  ReportReason,
} from './types';

function getStoredTheme(): boolean {
  try {
    const saved = localStorage.getItem('ts_dark_mode');
    if (saved !== null) return saved === 'true';
  } catch {
    // ignore storage errors
  }
  return true;
}

function getOrCreateToken(): string {
  try {
    const existing = sessionStorage.getItem('ts_client_token');
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const created = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('ts_client_token', created);
    return created;
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(getStoredTheme);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [phase, setPhase] = useState<ChatPhase>('landing');
  const [region, setRegion] = useState<RegionChoice>('worldwide');
  const [gender, setGender] = useState<GenderIdentity>('male');
  const [preference, setPreference] = useState<GenderPreference>('any');
  const [agreed, setAgreed] = useState<boolean>(false);

  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [searchingCount, setSearchingCount] = useState<number>(0);

  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState<boolean>(false);
  const [endedReason, setEndedReason] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalType>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const clientTokenRef = useRef<string>(getOrCreateToken());
  const blockedTokensRef = useRef<string[]>([]);
  const phaseRef = useRef<ChatPhase>(phase);
  const soundEnabledRef = useRef<boolean>(soundEnabled);

  phaseRef.current = phase;
  soundEnabledRef.current = soundEnabled;

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ts_dark_mode', String(darkMode));
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // Real-time WebSocket connection with automatic reconnect
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      let ws: WebSocket;
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        ws = new WebSocket(wsUrl);
      } catch {
        reconnectTimer = window.setTimeout(connect, 2500);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'session:identify',
            token: clientTokenRef.current,
            blockedTokens: blockedTokensRef.current,
          })
        );
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = data.type;
        if (type === 'session:ready' || type === 'stats:update') {
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          if (typeof data.searchingCount === 'number') {
            setSearchingCount(data.searchingCount);
          }
          return;
        }

        if (type === 'queue:searching') {
          setPhase('searching');
          setPartner(null);
          setMessages([]);
          setPartnerTyping(false);
          setEndedReason(null);
          return;
        }

        if (type === 'queue:cancelled') {
          if (phaseRef.current === 'searching') {
            setPhase('setup');
          }
          return;
        }

        if (type === 'match:found') {
          const p = data.partner as PartnerInfo | undefined;
          if (!p) return;
          setPartner(p);
          setMessages([]);
          setPartnerTyping(false);
          setEndedReason(null);
          setPhase('chatting');
          if (soundEnabledRef.current) {
            playNotificationChime('match');
          }
          return;
        }

        if (type === 'chat:message') {
          const msgId = typeof data.id === 'string' ? data.id : String(Date.now());
          const text = typeof data.text === 'string' ? data.text : '';
          const timestamp = typeof data.timestamp === 'number' ? data.timestamp : Date.now();
          if (!text) return;

          setMessages((prev) => {
            if (prev.some((m) => m.id === msgId)) return prev;
            return [...prev, { id: msgId, sender: 'stranger', text, timestamp }];
          });
          setPartnerTyping(false);

          if (soundEnabledRef.current) {
            playNotificationChime('message');
          }

          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'chat:seen', messageId: msgId }));
          }
          return;
        }

        if (type === 'chat:typing') {
          setPartnerTyping(Boolean(data.isTyping));
          return;
        }

        if (type === 'chat:seen') {
          const seenId = typeof data.messageId === 'string' ? data.messageId : '';
          if (!seenId) return;
          setMessages((prev) =>
            prev.map((m) => (m.id === seenId || m.sender === 'me' ? { ...m, seen: true } : m))
          );
          return;
        }

        if (type === 'chat:ended') {
          const reason = data.reason;
          setPartnerTyping(false);
          setPhase('ended');
          if (reason === 'partner_disconnected') {
            setEndedReason('They disconnected.');
          } else if (reason === 'partner_left') {
            setEndedReason('They left the chat.');
          } else if (reason === 'blocked') {
            setEndedReason('User blocked. You will not be matched with them again.');
          } else {
            setEndedReason('You ended the chat.');
          }
          return;
        }

        if (type === 'chat:reported') {
          setPartnerTyping(false);
          setPhase('ended');
          setEndedReason('Chat reported and ended. Thank you for keeping the community safe.');
          return;
        }

        if (type === 'chat:error') {
          const errText =
            typeof data.message === 'string' && data.message.trim()
              ? data.message.trim()
              : 'Could not receive a reply right now.';
          setPartnerTyping(false);
          setMessages((prev) => [
            ...prev,
            {
              id: `err_${Date.now()}`,
              sender: 'system',
              text: errText,
              timestamp: Date.now(),
            },
          ]);
          return;
        }
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        if (phaseRef.current === 'chatting' || phaseRef.current === 'searching') {
          setPhase('ended');
          setEndedReason('Connection lost. Reconnecting...');
        }
        reconnectTimer = window.setTimeout(connect, 1800);
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
    };
  }, []);

  const joinQueue = useCallback(() => {
    setMessages([]);
    setPartner(null);
    setPartnerTyping(false);
    setEndedReason(null);
    setPhase('searching');
    sendWs({
      type: 'queue:join',
      region,
      gender,
      preference,
      blockedTokens: blockedTokensRef.current,
    });
  }, [region, gender, preference, sendWs]);

  const handleCancelSearch = () => {
    sendWs({ type: 'queue:cancel' });
    setPhase('setup');
  };

  const handleSendMessage = (text: string) => {
    const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    setMessages((prev) => [...prev, { id, sender: 'me', text, timestamp: now, seen: false }]);
    sendWs({ type: 'chat:message', id, text });
  };

  const handleTypingChange = (isTyping: boolean) => {
    sendWs({ type: 'chat:typing', isTyping });
  };

  const handleNextStranger = () => {
    if (phase === 'chatting') {
      sendWs({ type: 'chat:leave' });
    }
    joinQueue();
  };

  const handleEndChat = () => {
    sendWs({ type: 'chat:leave' });
    setPhase('ended');
    setEndedReason('You ended the chat.');
  };

  const handleBlockStranger = () => {
    if (partner?.token && !blockedTokensRef.current.includes(partner.token)) {
      blockedTokensRef.current = [...blockedTokensRef.current.slice(-49), partner.token];
    }
    sendWs({ type: 'chat:block' });
    setPhase('ended');
    setEndedReason('User blocked. You will not be matched with them again.');
  };

  const handleSubmitReport = (reason: ReportReason, details: string) => {
    if (partner?.token && !blockedTokensRef.current.includes(partner.token)) {
      blockedTokensRef.current = [...blockedTokensRef.current.slice(-49), partner.token];
    }
    sendWs({ type: 'chat:report', reason, details });
    setPhase('ended');
    setEndedReason('Chat reported and ended. Thank you for keeping the community safe.');
  };

  const handleChangeFilters = () => {
    if (phase === 'chatting') {
      sendWs({ type: 'chat:leave' });
    } else if (phase === 'searching') {
      sendWs({ type: 'queue:cancel' });
    }
    setPhase('setup');
  };

  const handleGoHome = () => {
    if (phase === 'chatting') {
      sendWs({ type: 'chat:leave' });
    } else if (phase === 'searching') {
      sendWs({ type: 'queue:cancel' });
    }
    setPartner(null);
    setMessages([]);
    setPartnerTyping(false);
    setEndedReason(null);
    setPhase('landing');
  };

  return (
    <div className="dot-matrix-bg min-h-dvh text-[#111c16] dark:text-[#eef4f0] transition-colors">
      {phase === 'landing' && (
        <LandingScreen
          onlineCount={onlineCount}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onStart={() => setPhase('setup')}
          onOpenModal={setModal}
        />
      )}

      {phase === 'setup' && (
        <SetupScreen
          region={region}
          gender={gender}
          preference={preference}
          agreed={agreed}
          onBack={() => setPhase('landing')}
          onChangeRegion={setRegion}
          onChangeGender={setGender}
          onChangePreference={setPreference}
          onToggleAgreed={() => setAgreed((a) => !a)}
          onContinue={joinQueue}
          onOpenModal={setModal}
        />
      )}

      {(phase === 'searching' || phase === 'chatting' || phase === 'ended') && (
        <ChatScreen
          phase={phase}
          onlineCount={onlineCount}
          searchingCount={searchingCount}
          region={region}
          gender={gender}
          preference={preference}
          partner={partner}
          messages={messages}
          partnerTyping={partnerTyping}
          endedReason={endedReason}
          soundEnabled={soundEnabled}
          darkMode={darkMode}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onCancelSearch={handleCancelSearch}
          onSendMessage={handleSendMessage}
          onTypingChange={handleTypingChange}
          onNextStranger={handleNextStranger}
          onEndChat={handleEndChat}
          onBlockStranger={handleBlockStranger}
          onOpenReport={() => setModal('report')}
          onChangeFilters={handleChangeFilters}
          onGoHome={handleGoHome}
        />
      )}

      <InfoModal modal={modal} onClose={() => setModal(null)} onSubmitReport={handleSubmitReport} />
    </div>
  );
}
