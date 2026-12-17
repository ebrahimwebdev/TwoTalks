import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  RefreshCw,
  SwitchCamera,
  VideoOff,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GenderIcon } from './GenderIcon';
import type { ChatPhase, PartnerInfo } from '../types';

export type RtcConnectionState = 'idle' | 'connecting' | 'connected' | 'failed';

interface VideoCallStageProps {
  phase: Extract<ChatPhase, 'searching' | 'chatting' | 'ended'>;
  partner: PartnerInfo | null;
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
  confirmNext: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onRetryMedia: () => void;
  onReconnectRtc: () => void;
  onSwitchToText: () => void;
  onNextTap: () => void;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

const ZOOM_STEPS = [1, 1.4, 1.8] as const;

export function VideoCallStage({
  phase,
  partner,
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
  confirmNext,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onRetryMedia,
  onReconnectRtc,
  onSwitchToText,
  onNextTap,
}: VideoCallStageProps) {
  const isDesktop = useIsDesktop();
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [showTextOption, setShowTextOption] = useState(false);
  const [showReconnectHint, setShowReconnectHint] = useState(false);
  const [remoteAudioBlocked, setRemoteAudioBlocked] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [fitContain, setFitContain] = useState(false);

  const zoomScale = ZOOM_STEPS[zoomIdx];

  // Close expanded fullscreen when returning to searching/ended or pressing Esc
  useEffect(() => {
    if (phase === 'searching') {
      setZoomIdx(0);
    }
  }, [phase]);

  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isExpanded]);

  // Attach local & remote MediaStreams to the single active <video> elements
  useEffect(() => {
    const localEl = localVideoRef.current;
    if (localEl) {
      if (localEl.srcObject !== localStream) {
        localEl.srcObject = localStream;
      }
      if (localStream) {
        void localEl.play().catch(() => {
          // Muted local preview autoplay
        });
      }
    }
  }, [localStream, phase, isDesktop, isExpanded]);

  useEffect(() => {
    const remoteEl = remoteVideoRef.current;
    if (!remoteEl) return;

    if (remoteEl.srcObject !== remoteStream) {
      remoteEl.srcObject = remoteStream;
    }

    if (!remoteStream) {
      setRemoteAudioBlocked(false);
      return;
    }

    remoteEl.muted = false;
    remoteEl
      .play()
      .then(() => {
        setRemoteAudioBlocked(false);
      })
      .catch(() => {
        // Browser blocked unmuted autoplay: mute & play so live video opens immediately
        remoteEl.muted = true;
        setRemoteAudioBlocked(true);
        void remoteEl.play().catch(() => {
          // Wait for user interaction
        });
      });
  }, [remoteStream, phase, isDesktop, isExpanded]);

  // Show switch-to-text hint if searching > 5s
  useEffect(() => {
    if (phase !== 'searching') {
      setShowTextOption(false);
      return;
    }
    const timer = window.setTimeout(() => setShowTextOption(true), 5000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const hasRemoteVideoTrack = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);
  const showRemoteVideo =
    phase === 'chatting' && hasRemoteVideoTrack && remoteVideoEnabled;
  const isRemoteVideoReady = rtcStatus === 'connected' && hasRemoteVideoTrack;

  // Show manual reconnect button if video stays unavailable > 6s
  useEffect(() => {
    if (phase !== 'chatting' || isRemoteVideoReady || !remoteVideoEnabled) {
      setShowReconnectHint(false);
      return;
    }
    const timer = window.setTimeout(() => setShowReconnectHint(true), 6000);
    return () => window.clearTimeout(timer);
  }, [phase, isRemoteVideoReady, remoteVideoEnabled]);

  const handleUnmuteRemote = () => {
    const remoteEl = remoteVideoRef.current;
    if (!remoteEl) return;
    remoteEl.muted = false;
    void remoteEl.play().then(() => {
      setRemoteAudioBlocked(false);
    });
  };

  const handleCycleZoom = () => {
    setZoomIdx((prev) => (prev + 1) % ZOOM_STEPS.length);
  };

  const renderRemoteOverlay = () => {
    if (phase === 'searching') {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#0c1410]/90">
          <BrandLogo size="md" animated />
          <p className="mt-3.5 text-sm font-semibold text-[#eef4f0]">
            Looking for someone on video...
          </p>
          <p className="mt-1 text-xs text-[#96aaa0]">
            Live peer-to-peer camera &amp; audio
          </p>
          {showTextOption && (
            <button
              type="button"
              onClick={onSwitchToText}
              className="mt-4 min-h-[40px] px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#16B987]" />
              <span>Switch to text chat</span>
            </button>
          )}
        </div>
      );
    }

    if (phase === 'ended') {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#0c1410]/90">
          <VideoOff className="w-8 h-8 text-[#84988d] mb-2" />
          <p className="text-sm font-semibold text-[#eef4f0]">Video call ended</p>
          <p className="mt-1 text-xs text-[#84988d]">Tap Next or Find new match to continue</p>
        </div>
      );
    }

    if (!showRemoteVideo) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#0c1410]/90">
          {partner ? (
            <GenderIcon gender={partner.gender} className="w-12 h-12 mb-2.5" />
          ) : (
            <Loader2 className="w-7 h-7 text-[#16B987] animate-spin mb-2" />
          )}
          <p className="text-sm font-semibold text-[#eef4f0]">
            {rtcStatus === 'failed'
              ? 'Video connection interrupted'
              : !remoteVideoEnabled
                ? 'Camera is off'
                : 'Connecting video...'}
          </p>
          {(rtcStatus === 'connecting' ||
            (rtcStatus === 'connected' && !hasRemoteVideoTrack && remoteVideoEnabled)) && (
            <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#96aaa0]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#16B987]" />
              <span>Establishing live stream</span>
            </span>
          )}
          {(rtcStatus === 'failed' || showReconnectHint) && remoteVideoEnabled && (
            <button
              type="button"
              onClick={onReconnectRtc}
              className="mt-3.5 min-h-[38px] px-4 rounded-full bg-[#16B987] hover:bg-[#13a477] text-[#052016] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reconnect video</span>
            </button>
          )}
        </div>
      );
    }

    return null;
  };

  const renderLocalOverlay = () => {
    if (mediaError) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-[#0d1511]/95">
          <CameraOff className="w-6 h-6 text-[#FF5B6E] mb-1.5" />
          <p className="text-xs font-semibold text-white leading-snug max-w-[230px]">
            {mediaError}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onRetryMedia}
              className="min-h-[36px] px-3 rounded-full bg-[#16B987] text-[#052016] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Allow cam</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToText}
              className="min-h-[36px] px-3 rounded-full bg-white/10 text-white text-xs font-semibold cursor-pointer"
            >
              Text only
            </button>
          </div>
        </div>
      );
    }

    if (!localStream) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-[#0d1511]">
          <Loader2 className="w-5 h-5 text-[#16B987] animate-spin mb-1.5" />
          <p className="text-xs text-[#96aaa0]">Starting camera...</p>
        </div>
      );
    }

    if (!localVideoEnabled) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center bg-[#0d1511]/92">
          <CameraOff className="w-6 h-6 text-[#84988d] mb-1" />
          <span className="text-[11px] font-medium text-[#96aaa0]">Your camera is off</span>
        </div>
      );
    }

    return null;
  };

  const renderMediaControls = (compact = false) => (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onToggleAudio}
        aria-label={localAudioEnabled ? 'Mute microphone' : 'Unmute microphone'}
        title={localAudioEnabled ? 'Mute mic' : 'Unmute mic'}
        className={`${
          compact ? 'min-h-[40px] min-w-[40px]' : 'min-h-[44px] min-w-[44px]'
        } rounded-full flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md border ${
          localAudioEnabled
            ? 'bg-black/55 hover:bg-black/75 border-white/15 text-white'
            : 'bg-[#FF5B6E] hover:bg-[#e84b5f] border-[#FF5B6E] text-white'
        }`}
      >
        {localAudioEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
      </button>

      <button
        type="button"
        onClick={onToggleVideo}
        aria-label={localVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
        title={localVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
        className={`${
          compact ? 'min-h-[40px] min-w-[40px]' : 'min-h-[44px] min-w-[44px]'
        } rounded-full flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md border ${
          localVideoEnabled
            ? 'bg-black/55 hover:bg-black/75 border-white/15 text-white'
            : 'bg-[#FF5B6E] hover:bg-[#e84b5f] border-[#FF5B6E] text-white'
        }`}
      >
        {localVideoEnabled ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
      </button>

      {canSwitchCamera && (
        <button
          type="button"
          onClick={onSwitchCamera}
          aria-label="Switch camera"
          title="Switch camera"
          className={`${
            compact ? 'min-h-[40px] min-w-[40px]' : 'min-h-[44px] min-w-[44px]'
          } rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md`}
        >
          <SwitchCamera className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  const renderRemoteQuickTools = () => (
    <div className="flex items-center gap-1.5">
      {showRemoteVideo && (
        <button
          type="button"
          onClick={handleCycleZoom}
          aria-label="Zoom video"
          title={`Zoom (${zoomScale}x)`}
          className={`min-h-[38px] px-2.5 rounded-full backdrop-blur-md border text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
            zoomScale > 1
              ? 'bg-[#16B987] border-[#16B987] text-[#052016]'
              : 'bg-black/55 hover:bg-black/75 border-white/15 text-white'
          }`}
        >
          <ZoomIn className="w-3.5 h-3.5" />
          <span>{zoomScale}x</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-label={isExpanded ? 'Exit full screen' : 'Expand full screen'}
        title={isExpanded ? 'Exit full screen' : 'Expand full screen'}
        className="min-h-[38px] min-w-[38px] rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-md"
      >
        {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
      </button>
    </div>
  );

  // Expanded Fullscreen Theater Mode (works cleanly on both mobile & desktop)
  if (isExpanded) {
    return (
      <div className="fixed inset-0 z-50 bg-[#070d0a] flex flex-col">
        <div
          className="relative flex-1 min-h-0 overflow-hidden"
          onDoubleClick={() => setIsExpanded(false)}
        >
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            onLoadedMetadata={(e) => {
              void e.currentTarget.play().catch(() => {});
            }}
            style={{ transform: `scale(${zoomScale})` }}
            className={`w-full h-full transition-transform duration-200 ${
              fitContain ? 'object-contain' : 'object-cover'
            }`}
          />
          {renderRemoteOverlay()}

          {/* Top Left: Partner badge */}
          {partner && phase === 'chatting' && (
            <div className="absolute top-3 left-3 z-20 flex items-center gap-2 rounded-full bg-black/60 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white">
              <GenderIcon gender={partner.gender} className="w-4 h-4" />
              <span>{partner.gender === 'female' ? 'Female' : 'Male'}</span>
              <span aria-hidden="true" className="text-white/50">·</span>
              <span className="text-white/85">Bangladesh</span>
              {!remoteAudioEnabled && (
                <MicOff className="w-3.5 h-3.5 text-[#FF6B7F] ml-0.5" aria-label="Muted" />
              )}
            </div>
          )}

          {/* Top Right: Local Camera PiP + Fit/Zoom/Minimize */}
          <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              {showRemoteVideo && (
                <button
                  type="button"
                  onClick={() => setFitContain((f) => !f)}
                  className="min-h-[38px] px-3 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-white text-xs font-semibold backdrop-blur-md cursor-pointer"
                >
                  {fitContain ? 'Fill' : 'Fit'}
                </button>
              )}
              {renderRemoteQuickTools()}
            </div>

            <div className="w-[96px] sm:w-[132px] aspect-[3/4] rounded-2xl overflow-hidden bg-[#0d1511] border border-white/25 shadow-2xl relative">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              {!localVideoEnabled && !mediaError && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#0d1511]/90">
                  <CameraOff className="w-5 h-5 text-[#84988d]" />
                </div>
              )}
            </div>
          </div>

          {remoteAudioBlocked && showRemoteVideo && (
            <button
              type="button"
              onClick={handleUnmuteRemote}
              className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 min-h-[42px] px-4 rounded-full bg-[#16B987] text-[#052016] text-xs font-bold inline-flex items-center gap-1.5 shadow-xl cursor-pointer"
            >
              <VolumeX className="w-4 h-4" />
              <span>Tap to unmute audio</span>
            </button>
          )}

          {/* Bottom Floating Controls */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-2 rounded-full bg-black/55 backdrop-blur-md border border-white/15">
            {renderMediaControls(false)}
            <button
              type="button"
              disabled={phase === 'searching'}
              onClick={onNextTap}
              className={`min-h-[44px] px-4 rounded-full text-sm font-bold transition-all whitespace-nowrap ${
                phase === 'searching'
                  ? 'bg-white/10 text-white/40 cursor-not-allowed'
                  : confirmNext
                    ? 'bg-[#FF5B6E] text-white cursor-pointer'
                    : 'bg-white text-[#0b120e] hover:opacity-90 cursor-pointer'
              }`}
            >
              {confirmNext ? 'Sure?' : 'Next'}
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="min-h-[44px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
              <span className="hidden sm:inline">Chat</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Desktop Omegle Stacked Dual-Video Layout
  if (isDesktop) {
    return (
      <div className="flex flex-col gap-3 h-full min-h-0">
        {/* Top: Stranger / Remote Video */}
        <div
          className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#0c1410] border border-black/10 dark:border-white/[0.08] shadow-lg"
          onDoubleClick={() => setIsExpanded(true)}
        >
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            onLoadedMetadata={(e) => {
              void e.currentTarget.play().catch(() => {});
            }}
            style={{ transform: `scale(${zoomScale})` }}
            className="w-full h-full object-cover transition-transform duration-200"
          />
          {renderRemoteOverlay()}

          {partner && phase === 'chatting' && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-full bg-black/55 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-white">
              <GenderIcon gender={partner.gender} className="w-4 h-4" />
              <span>{partner.gender === 'female' ? 'Female' : 'Male'}</span>
              <span aria-hidden="true" className="text-white/50">·</span>
              <span className="text-white/85">Bangladesh</span>
              {!remoteAudioEnabled && (
                <MicOff className="w-3.5 h-3.5 text-[#FF6B7F] ml-0.5" aria-label="Muted" />
              )}
            </div>
          )}

          {/* Top Right: Zoom & Fullscreen Expand controls */}
          <div className="absolute top-3 right-3 z-10">
            {renderRemoteQuickTools()}
          </div>

          {remoteAudioBlocked && showRemoteVideo && (
            <button
              type="button"
              onClick={handleUnmuteRemote}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 min-h-[38px] px-4 rounded-full bg-[#16B987] text-[#052016] text-xs font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>Tap to unmute audio</span>
            </button>
          )}
        </div>

        {/* Bottom: Local / Your Video */}
        <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#0c1410] border border-black/10 dark:border-white/[0.08] shadow-lg">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
          {renderLocalOverlay()}

          <div className="absolute top-3 left-3 z-10 rounded-full bg-black/55 backdrop-blur-md border border-white/15 px-3 py-1 text-xs font-semibold text-white">
            You
          </div>

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
            {renderMediaControls(false)}
          </div>
        </div>
      </div>
    );
  }

  // Mobile Touch-First Video Stage with PiP Local Preview & Zoom/Expand controls
  return (
    <div
      className="relative w-full h-[42dvh] min-h-[220px] max-h-[360px] shrink-0 rounded-2xl overflow-hidden bg-[#0c1410] border border-black/10 dark:border-white/[0.08] shadow-lg"
      onDoubleClick={() => setIsExpanded(true)}
    >
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        onLoadedMetadata={(e) => {
          void e.currentTarget.play().catch(() => {});
        }}
        style={{ transform: `scale(${zoomScale})` }}
        className="w-full h-full object-cover transition-transform duration-200"
      />
      {renderRemoteOverlay()}

      {partner && phase === 'chatting' && (
        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
          <GenderIcon gender={partner.gender} className="w-3.5 h-3.5" />
          <span>{partner.gender === 'female' ? 'Female' : 'Male'}</span>
          {!remoteAudioEnabled && (
            <MicOff className="w-3 h-3 text-[#FF6B7F]" aria-label="Muted" />
          )}
        </div>
      )}

      {/* Local Picture-in-Picture preview */}
      <div className="absolute top-2.5 right-2.5 z-20 w-[82px] aspect-[3/4] sm:w-[100px] rounded-xl overflow-hidden bg-[#0d1511] border border-white/25 shadow-xl">
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
        />
        {!localVideoEnabled && !mediaError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0d1511]/90">
            <CameraOff className="w-4 h-4 text-[#84988d]" />
          </div>
        )}
        {mediaError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0d1511]/95 p-1 text-center">
            <CameraOff className="w-4 h-4 text-[#FF5B6E]" />
          </div>
        )}
      </div>

      {/* If media permission failed on mobile, surface clear reason + action banner without covering partner badge */}
      {mediaError && phase !== 'ended' && (
        <div
          className={`absolute left-2.5 right-[98px] z-20 flex flex-col items-start gap-1.5 ${
            partner && phase === 'chatting' ? 'top-11' : 'top-2.5'
          }`}
        >
          <p className="rounded-xl bg-black/75 backdrop-blur-md border border-[#FF5B6E]/40 px-2.5 py-1.5 text-[11px] font-medium text-white leading-snug shadow">
            {mediaError}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRetryMedia}
              className="min-h-[34px] px-3 rounded-full bg-[#16B987] text-[#052016] text-[11px] font-bold inline-flex items-center gap-1 shadow cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Allow cam</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToText}
              className="min-h-[34px] px-3 rounded-full bg-black/65 text-white border border-white/20 text-[11px] font-semibold cursor-pointer"
            >
              Text only
            </button>
          </div>
        </div>
      )}

      {remoteAudioBlocked && showRemoteVideo && (
        <button
          type="button"
          onClick={handleUnmuteRemote}
          className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 min-h-[36px] px-3.5 rounded-full bg-[#16B987] text-[#052016] text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
        >
          <VolumeX className="w-3.5 h-3.5" />
          <span>Tap for sound</span>
        </button>
      )}

      {/* Floating media controls bottom-left */}
      <div className="absolute bottom-2.5 left-2.5 z-20">
        {renderMediaControls(true)}
      </div>

      {/* Floating Zoom & Fullscreen expand controls bottom-right */}
      <div className="absolute bottom-2.5 right-2.5 z-20">
        {renderRemoteQuickTools()}
      </div>
    </div>
  );
}
