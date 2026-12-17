import { useCallback, useEffect, useRef, useState } from 'react';
import { LandingScreen } from './components/LandingScreen';
import { SetupScreen } from './components/SetupScreen';
import { ChatScreen } from './components/ChatScreen';
import { InfoModal, type ModalType } from './components/InfoModal';
import type { RtcConnectionState } from './components/VideoCallStage';
import { playNotificationChime } from './utils/sound';
import type {
  ChatMessage,
  ChatMode,
  ChatPhase,
  GenderIdentity,
  PartnerInfo,
  ReportReason,
} from './types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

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
  const [mode, setMode] = useState<ChatMode>('video');
  const [gender, setGender] = useState<GenderIdentity>('male');
  const [agreed, setAgreed] = useState<boolean>(false);

  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [searchingCount, setSearchingCount] = useState<number>(0);

  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState<boolean>(false);
  const [endedReason, setEndedReason] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalType>(null);

  // WebRTC & media states for Omegle video calling
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [rtcStatus, setRtcStatus] = useState<RtcConnectionState>('idle');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [localAudioEnabled, setLocalAudioEnabled] = useState<boolean>(true);
  const [localVideoEnabled, setLocalVideoEnabled] = useState<boolean>(true);
  const [remoteAudioEnabled, setRemoteAudioEnabled] = useState<boolean>(true);
  const [remoteVideoEnabled, setRemoteVideoEnabled] = useState<boolean>(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [canSwitchCamera, setCanSwitchCamera] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const rtcSetupPromiseRef = useRef<Promise<RTCPeerConnection | null> | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const clientTokenRef = useRef<string>(getOrCreateToken());
  const blockedTokensRef = useRef<string[]>([]);
  const phaseRef = useRef<ChatPhase>(phase);
  const modeRef = useRef<ChatMode>(mode);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const localAudioEnabledRef = useRef<boolean>(localAudioEnabled);
  const localVideoEnabledRef = useRef<boolean>(localVideoEnabled);
  const facingModeRef = useRef<'user' | 'environment'>(facingMode);

  phaseRef.current = phase;
  modeRef.current = mode;
  soundEnabledRef.current = soundEnabled;
  localAudioEnabledRef.current = localAudioEnabled;
  localVideoEnabledRef.current = localVideoEnabled;
  facingModeRef.current = facingMode;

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

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setMediaError(null);
  }, []);

  const closePeerConnection = useCallback(() => {
    rtcSetupPromiseRef.current = null;
    pendingIceRef.current = [];
    if (pcRef.current) {
      pcRef.current.ontrack = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    setRemoteStream(null);
    setRtcStatus('idle');
    setRemoteAudioEnabled(true);
    setRemoteVideoEnabled(true);
  }, []);

  const ensureLocalMedia = useCallback(
    async (requestedFacing?: 'user' | 'environment'): Promise<MediaStream | null> => {
      if (localStreamRef.current && !requestedFacing) {
        return localStreamRef.current;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMediaError('Camera & mic require a supported HTTPS browser.');
        return null;
      }

      const targetFacing = requestedFacing ?? facingModeRef.current;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        stream.getAudioTracks().forEach((track) => {
          track.enabled = localAudioEnabledRef.current;
        });
        stream.getVideoTracks().forEach((track) => {
          track.enabled = localVideoEnabledRef.current;
        });

        if (localStreamRef.current && localStreamRef.current !== stream) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        setMediaError(null);

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          setCanSwitchCamera(videoInputs.length > 1);
        } catch {
          setCanSwitchCamera(false);
        }

        return stream;
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setMediaError('Camera or mic permission denied. Allow access to video chat.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setMediaError('No camera or microphone found on this device.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setMediaError('Camera is currently busy in another app.');
        } else {
          setMediaError('Could not start camera & mic. Check device permissions.');
        }
        return null;
      }
    },
    []
  );

  const startRtcConnection = useCallback(
    async (isInitiator: boolean): Promise<RTCPeerConnection | null> => {
      closePeerConnection();
      setRtcStatus('connecting');

      const stream = await ensureLocalMedia();
      if (phaseRef.current !== 'chatting') {
        return null;
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      const remoteMedia = new MediaStream();
      remoteStreamRef.current = remoteMedia;

      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
      } else {
        // Still allow receiving remote caller video/audio even if local cam failed
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          remoteStreamRef.current = event.streams[0];
          setRemoteStream(event.streams[0]);
        } else {
          remoteMedia.addTrack(event.track);
          setRemoteStream(new MediaStream(remoteMedia.getTracks()));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'rtc:ice',
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setRtcStatus('connected');
        } else if (state === 'connecting' || state === 'new') {
          setRtcStatus('connecting');
        } else if (state === 'failed' || state === 'disconnected') {
          setRtcStatus('failed');
        }
      };

      sendWs({
        type: 'rtc:media-state',
        audioEnabled: Boolean(stream && localAudioEnabledRef.current),
        videoEnabled: Boolean(stream && localVideoEnabledRef.current),
      });

      if (isInitiator) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (pc.localDescription) {
            sendWs({
              type: 'rtc:offer',
              sdp: pc.localDescription.toJSON(),
            });
          }
        } catch {
          setRtcStatus('failed');
        }
      }

      return pc;
    },
    [closePeerConnection, ensureLocalMedia, sendWs]
  );

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate
      }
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

      ws.onmessage = async (event) => {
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
          closePeerConnection();
          setPhase('searching');
          setPartner(null);
          setMessages([]);
          setPartnerTyping(false);
          setEndedReason(null);
          return;
        }

        if (type === 'queue:cancelled') {
          closePeerConnection();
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
          phaseRef.current = 'chatting';
          setPhase('chatting');

          if (soundEnabledRef.current) {
            playNotificationChime('match');
          }

          if (p.mode === 'video' && !p.isVirtual) {
            const setupPromise = startRtcConnection(Boolean(p.webrtcInitiator));
            rtcSetupPromiseRef.current = setupPromise;
            await setupPromise;
          }
          return;
        }

        if (type === 'rtc:offer') {
          if (rtcSetupPromiseRef.current) {
            await rtcSetupPromiseRef.current;
          }
          const pc = pcRef.current;
          const sdp = data.sdp as RTCSessionDescriptionInit | undefined;
          if (!pc || !sdp) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushPendingIce(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              sendWs({
                type: 'rtc:answer',
                sdp: pc.localDescription.toJSON(),
              });
            }
          } catch {
            setRtcStatus('failed');
          }
          return;
        }

        if (type === 'rtc:answer') {
          if (rtcSetupPromiseRef.current) {
            await rtcSetupPromiseRef.current;
          }
          const pc = pcRef.current;
          const sdp = data.sdp as RTCSessionDescriptionInit | undefined;
          if (!pc || !sdp) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushPendingIce(pc);
          } catch {
            setRtcStatus('failed');
          }
          return;
        }

        if (type === 'rtc:ice') {
          if (rtcSetupPromiseRef.current) {
            await rtcSetupPromiseRef.current;
          }
          const pc = pcRef.current;
          const candidate = data.candidate as RTCIceCandidateInit | undefined;
          if (!pc || !candidate) return;
          if (!pc.remoteDescription) {
            pendingIceRef.current.push(candidate);
          } else {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // ignore invalid candidate
            }
          }
          return;
        }

        if (type === 'rtc:media-state') {
          setRemoteAudioEnabled(Boolean(data.audioEnabled));
          setRemoteVideoEnabled(Boolean(data.videoEnabled));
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
          closePeerConnection();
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
          closePeerConnection();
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
        closePeerConnection();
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
      closePeerConnection();
      stopLocalMedia();
      wsRef.current?.close();
    };
  }, [closePeerConnection, flushPendingIce, sendWs, startRtcConnection, stopLocalMedia]);

  const joinQueue = useCallback(
    async (overrideMode?: ChatMode) => {
      const activeMode = overrideMode ?? modeRef.current;
      closePeerConnection();
      setMessages([]);
      setPartner(null);
      setPartnerTyping(false);
      setEndedReason(null);
      setPhase('searching');

      if (activeMode === 'video') {
        await ensureLocalMedia();
      } else {
        stopLocalMedia();
      }

      sendWs({
        type: 'queue:join',
        mode: activeMode,
        region: 'bangladesh',
        gender,
        blockedTokens: blockedTokensRef.current,
      });
    },
    [closePeerConnection, ensureLocalMedia, gender, sendWs, stopLocalMedia]
  );

  const handleCancelSearch = () => {
    sendWs({ type: 'queue:cancel' });
    closePeerConnection();
    stopLocalMedia();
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
    void joinQueue();
  };

  const handleEndChat = () => {
    sendWs({ type: 'chat:leave' });
    closePeerConnection();
    setPhase('ended');
    setEndedReason('You ended the chat.');
  };

  const handleBlockStranger = () => {
    if (partner?.token && !blockedTokensRef.current.includes(partner.token)) {
      blockedTokensRef.current = [...blockedTokensRef.current.slice(-49), partner.token];
    }
    sendWs({ type: 'chat:block' });
    closePeerConnection();
    setPhase('ended');
    setEndedReason('User blocked. You will not be matched with them again.');
  };

  const handleSubmitReport = (reason: ReportReason, details: string) => {
    if (partner?.token && !blockedTokensRef.current.includes(partner.token)) {
      blockedTokensRef.current = [...blockedTokensRef.current.slice(-49), partner.token];
    }
    sendWs({ type: 'chat:report', reason, details });
    closePeerConnection();
    setPhase('ended');
    setEndedReason('Chat reported and ended. Thank you for keeping the community safe.');
  };

  const handleChangeFilters = () => {
    if (phase === 'chatting') {
      sendWs({ type: 'chat:leave' });
    } else if (phase === 'searching') {
      sendWs({ type: 'queue:cancel' });
    }
    closePeerConnection();
    stopLocalMedia();
    setPhase('setup');
  };

  const handleGoHome = () => {
    if (phase === 'chatting') {
      sendWs({ type: 'chat:leave' });
    } else if (phase === 'searching') {
      sendWs({ type: 'queue:cancel' });
    }
    closePeerConnection();
    stopLocalMedia();
    setPartner(null);
    setMessages([]);
    setPartnerTyping(false);
    setEndedReason(null);
    setPhase('landing');
  };

  const handleSwitchMode = (nextMode: ChatMode) => {
    if (phase === 'chatting') {
      sendWs({ type: 'chat:leave' });
    } else if (phase === 'searching') {
      sendWs({ type: 'queue:cancel' });
    }
    setMode(nextMode);
    modeRef.current = nextMode;
    void joinQueue(nextMode);
  };

  const handleToggleAudio = () => {
    const next = !localAudioEnabled;
    setLocalAudioEnabled(next);
    localAudioEnabledRef.current = next;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    if (phase === 'chatting') {
      sendWs({
        type: 'rtc:media-state',
        audioEnabled: next,
        videoEnabled: localVideoEnabledRef.current,
      });
    }
  };

  const handleToggleVideo = () => {
    const next = !localVideoEnabled;
    setLocalVideoEnabled(next);
    localVideoEnabledRef.current = next;
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    if (phase === 'chatting') {
      sendWs({
        type: 'rtc:media-state',
        audioEnabled: localAudioEnabledRef.current,
        videoEnabled: next,
      });
    }
  };

  const handleSwitchCamera = async () => {
    const nextFacing = facingModeRef.current === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    facingModeRef.current = nextFacing;

    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const freshStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      const newVideoTrack = freshStream.getVideoTracks()[0];
      if (!newVideoTrack) return;
      newVideoTrack.enabled = localVideoEnabledRef.current;

      const currentStream = localStreamRef.current;
      if (currentStream) {
        currentStream.getVideoTracks().forEach((t) => {
          t.stop();
          currentStream.removeTrack(t);
        });
        currentStream.addTrack(newVideoTrack);
        setLocalStream(new MediaStream(currentStream.getTracks()));
      } else {
        localStreamRef.current = freshStream;
        setLocalStream(freshStream);
      }

      if (pcRef.current) {
        const videoSender = pcRef.current
          .getSenders()
          .find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        }
      }
    } catch {
      // keep existing camera if switch fails
    }
  };

  const handleRetryMedia = async () => {
    const stream = await ensureLocalMedia();
    if (stream && pcRef.current && phase === 'chatting') {
      const senders = pcRef.current.getSenders();
      for (const track of stream.getTracks()) {
        const existingSender = senders.find((s) => s.track?.kind === track.kind);
        if (existingSender) {
          await existingSender.replaceTrack(track);
        } else {
          pcRef.current.addTrack(track, stream);
        }
      }
      sendWs({
        type: 'rtc:media-state',
        audioEnabled: localAudioEnabledRef.current,
        videoEnabled: localVideoEnabledRef.current,
      });
    }
  };

  return (
    <div className="dot-matrix-bg min-h-dvh text-[#111c16] dark:text-[#eef4f0] transition-colors">
      {phase === 'landing' && (
        <LandingScreen
          onlineCount={onlineCount}
          darkMode={darkMode}
          mode={mode}
          onChangeMode={setMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onStart={() => setPhase('setup')}
          onOpenModal={setModal}
        />
      )}

      {phase === 'setup' && (
        <SetupScreen
          mode={mode}
          gender={gender}
          agreed={agreed}
          onBack={() => setPhase('landing')}
          onChangeMode={setMode}
          onChangeGender={setGender}
          onToggleAgreed={() => setAgreed((a) => !a)}
          onContinue={() => void joinQueue()}
          onOpenModal={setModal}
        />
      )}

      {(phase === 'searching' || phase === 'chatting' || phase === 'ended') && (
        <ChatScreen
          mode={mode}
          phase={phase}
          onlineCount={onlineCount}
          searchingCount={searchingCount}
          gender={gender}
          partner={partner}
          messages={messages}
          partnerTyping={partnerTyping}
          endedReason={endedReason}
          soundEnabled={soundEnabled}
          darkMode={darkMode}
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
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSwitchCamera={() => void handleSwitchCamera()}
          onRetryMedia={() => void handleRetryMedia()}
          onSwitchMode={handleSwitchMode}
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
