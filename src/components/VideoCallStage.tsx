import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RefreshCw,
  SwitchCamera,
  VideoOff,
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
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onRetryMedia: () => void;
  onSwitchToText: () => void;
}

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
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onRetryMedia,
  onSwitchToText,
}: VideoCallStageProps) {
  const remoteVideoDesktopRef = useRef<HTMLVideoElement | null>(null);
  const localVideoDesktopRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoMobileRef = useRef<HTMLVideoElement | null>(null);
  const localVideoMobileRef = useRef<HTMLVideoElement | null>(null);
  const [showTextOption, setShowTextOption] = useState(false);

  useEffect(() => {
    const attach = (el: HTMLVideoElement | null, stream: MediaStream | null) => {
      if (!el) return;
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      if (stream) {
        void el.play().catch(() => {
          // Autoplay handled by muted/playsInline on user interaction
        });
      }
    };

    attach(localVideoDesktopRef.current, localStream);
    attach(localVideoMobileRef.current, localStream);
    attach(remoteVideoDesktopRef.current, remoteStream);
    attach(remoteVideoMobileRef.current, remoteStream);
  }, [localStream, remoteStream, phase]);

  // Offer a non-intrusive switch-to-text shortcut if waiting on video search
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
          {rtcStatus === 'connecting' && (
            <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#96aaa0]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#16B987]" />
              <span>Establishing live stream</span>
            </span>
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

  return (
    <>
      {/* Desktop Omegle Stacked Dual-Video Layout */}
      <div className="hidden lg:flex flex-col gap-3 h-full min-h-0">
        {/* Top: Stranger / Remote Video */}
        <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#0c1410] border border-black/10 dark:border-white/[0.08] shadow-lg">
          <video
            ref={remoteVideoDesktopRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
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
        </div>

        {/* Bottom: Local / Your Video */}
        <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#0c1410] border border-black/10 dark:border-white/[0.08] shadow-lg">
          <video
            ref={localVideoDesktopRef}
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

      {/* Mobile Touch-First Video Stage with PiP Local Preview */}
      <div className="lg:hidden relative w-full h-[42dvh] min-h-[220px] max-h-[360px] shrink-0 rounded-2xl overflow-hidden bg-[#0c1410] border border-black/10 dark:border-white/[0.08] shadow-lg">
        <video
          ref={remoteVideoMobileRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover"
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
        <div className="absolute top-2.5 right-2.5 z-20 w-[86px] aspect-[3/4] sm:w-[104px] rounded-xl overflow-hidden bg-[#0d1511] border border-white/25 shadow-xl">
          <video
            ref={localVideoMobileRef}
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

        {/* If media permission failed on mobile, surface compact action banner */}
        {mediaError && phase !== 'ended' && (
          <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRetryMedia}
              className="min-h-[34px] px-3 rounded-full bg-[#16B987] text-[#052016] text-[11px] font-bold inline-flex items-center gap-1 shadow"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Allow cam</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToText}
              className="min-h-[34px] px-3 rounded-full bg-black/65 text-white border border-white/20 text-[11px] font-semibold"
            >
              Text only
            </button>
          </div>
        )}

        {/* Floating media controls bottom-left */}
        <div className="absolute bottom-2.5 left-2.5 z-20">
          {renderMediaControls(true)}
        </div>
      </div>
    </>
  );
}
