import { ArrowRight, Check, Lock, MessageSquare, Moon, Sun, Video } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { ChatMode } from '../types';
import type { ModalType } from './InfoModal';

interface LandingScreenProps {
  onlineCount: number;
  darkMode: boolean;
  mode: ChatMode;
  onChangeMode: (mode: ChatMode) => void;
  onToggleDarkMode: () => void;
  onStart: () => void;
  onOpenModal: (modal: ModalType) => void;
}

export function LandingScreen({
  onlineCount,
  darkMode,
  mode,
  onChangeMode,
  onToggleDarkMode,
  onStart,
  onOpenModal,
}: LandingScreenProps) {
  return (
    <div className="min-h-dvh flex flex-col justify-between px-4 py-5 sm:px-6 sm:py-8">
      {/* Top right theme switcher */}
      <div className="w-full max-w-2xl mx-auto flex justify-end">
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#4a5b50] dark:text-[#96aaa0] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
        >
          {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      {/* Main Focal Card */}
      <main className="w-full max-w-[460px] mx-auto my-auto py-4">
        <section className="rounded-[28px] bg-white/95 dark:bg-[#141e18]/95 border border-black/10 dark:border-white/[0.07] p-6 sm:p-8 shadow-xl shadow-black/5 dark:shadow-black/30">
          <BrandLogo size="md" />

          <p className="mt-3 text-sm font-medium text-[#4a5b50] dark:text-[#96aaa0]">
            TwoTalks
          </p>

          <h1 className="mt-4 text-[30px] sm:text-[34px] font-extrabold leading-[1.12] tracking-tight text-[#111c16] dark:text-[#f2f7f4] text-balance">
            Talk to someone new.
          </h1>

          <p className="mt-3.5 text-[15px] leading-relaxed text-[#425449] dark:text-[#9fb2a7]">
            Live video &amp; text chat. No signup. Bangla or English.
          </p>
          <p className="mt-1.5 text-[15px] leading-relaxed text-[#425449] dark:text-[#9fb2a7]">
            নতুন কারও সাথে ভিডিও বা টেক্সটে কথা বলুন।
          </p>

          {/* Real-time online indicator */}
          <div className="mt-5 flex items-center justify-center gap-2 text-sm text-[#425449] dark:text-[#a8bab0]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16B987] shrink-0" aria-hidden="true" />
            <span className="font-bold tabular-nums text-[#111c16] dark:text-white">
              {onlineCount.toLocaleString()}
            </span>
            <span>{onlineCount === 1 ? 'person online now' : 'people online now'}</span>
          </div>

          {/* Omegle Mode Selector: Video / Text */}
          <div className="mt-5 grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#eef3ef] dark:bg-[#0d1410] border border-black/[0.06] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => onChangeMode('video')}
              className={`min-h-[44px] rounded-xl px-3 text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
                mode === 'video'
                  ? 'bg-white dark:bg-[#192720] text-[#0c7a59] dark:text-[#34d399] shadow-sm'
                  : 'text-[#4a5b50] dark:text-[#84988d] hover:text-[#111c16] dark:hover:text-white'
              }`}
            >
              <Video className="w-4 h-4" />
              <span>Video Chat</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('text')}
              className={`min-h-[44px] rounded-xl px-3 text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
                mode === 'text'
                  ? 'bg-white dark:bg-[#192720] text-[#0c7a59] dark:text-[#34d399] shadow-sm'
                  : 'text-[#4a5b50] dark:text-[#84988d] hover:text-[#111c16] dark:hover:text-white'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Text Chat</span>
            </button>
          </div>

          {/* Primary CTA row */}
          <div className="mt-3.5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onStart}
              className="flex-1 min-h-[54px] rounded-full bg-[#16B987] hover:bg-[#13a477] active:scale-[0.99] text-[#052016] font-bold text-base transition-all cursor-pointer whitespace-nowrap px-6 inline-flex items-center justify-center gap-2"
            >
              {mode === 'video' ? <Video className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
              <span>{mode === 'video' ? 'Start video chat' : 'Start text chat'}</span>
            </button>
            <button
              type="button"
              onClick={onStart}
              aria-label="Continue to setup"
              className="min-h-[54px] min-w-[54px] rounded-full bg-[#16B987] hover:bg-[#13a477] active:scale-[0.98] text-[#052016] flex items-center justify-center transition-all cursor-pointer shrink-0"
            >
              <ArrowRight className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>

          {/* Zero history & guarantees */}
          <div className="mt-6 flex justify-center">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#16B987]/10 border border-[#16B987]/25 text-xs font-semibold text-[#0d7a59] dark:text-[#34d399]">
              <Lock className="w-3.5 h-3.5" />
              <span>Zero history</span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#2b3b32] dark:text-[#d5e3db]">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#16B987]" />
              No signup, no profile
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#16B987]" />
              Chats are temporary
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#16B987]" />
              Deleted when you leave
            </span>
          </div>

          <p className="mt-4 text-center text-xs leading-relaxed text-[#586a5f] dark:text-[#84988d]">
            We keep no chat history: a chat is deleted as soon as you both leave it. Only a
            reported chat is kept, for safety review. You must be 18 or older to use this site.
          </p>
        </section>
      </main>

      {/* Footer links */}
      <footer className="w-full max-w-[460px] mx-auto pt-2 text-center">
        <nav aria-label="Footer" className="flex items-center justify-center gap-3 text-xs text-[#586a5f] dark:text-[#84988d]">
          <button
            type="button"
            onClick={() => onOpenModal('help')}
            className="underline underline-offset-4 hover:text-[#111c16] dark:hover:text-white py-2 px-1"
          >
            Help
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenModal('feedback')}
            className="underline underline-offset-4 hover:text-[#111c16] dark:hover:text-white py-2 px-1"
          >
            Feedback
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenModal('terms')}
            className="underline underline-offset-4 hover:text-[#111c16] dark:hover:text-white py-2 px-1"
          >
            Terms
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenModal('privacy')}
            className="underline underline-offset-4 hover:text-[#111c16] dark:hover:text-white py-2 px-1"
          >
            Privacy
          </button>
        </nav>
      </footer>
    </div>
  );
}
