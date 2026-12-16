import { ArrowLeft, Check, Home, Info, ShieldCheck } from 'lucide-react';
import { GenderIcon } from './GenderIcon';
import type { GenderIdentity, GenderPreference, RegionChoice } from '../types';
import type { ModalType } from './InfoModal';

interface SetupScreenProps {
  region: RegionChoice;
  gender: GenderIdentity;
  preference: GenderPreference;
  agreed: boolean;
  onBack: () => void;
  onChangeRegion: (region: RegionChoice) => void;
  onChangeGender: (gender: GenderIdentity) => void;
  onChangePreference: (pref: GenderPreference) => void;
  onToggleAgreed: () => void;
  onContinue: () => void;
  onOpenModal: (modal: ModalType) => void;
}

const RULES = [
  { tag: 'AGE 18', text: 'You must be 18 or older. If you are younger, please leave.' },
  { tag: 'RESPECT', text: 'No harassment, threats, bullying or hate.' },
  { tag: 'CLEAN', text: 'No sexual content. Do not send or ask for it.' },
  { tag: 'PRIVATE', text: 'No phone numbers, social media, addresses or links.' },
  { tag: 'NO SPAM', text: 'No ads, scams or selling. Nothing illegal.' },
  { tag: 'REPORT', text: 'Report rule breakers. We review and ban them.' },
];

export function SetupScreen({
  region,
  gender,
  preference,
  agreed,
  onBack,
  onChangeRegion,
  onChangeGender,
  onChangePreference,
  onToggleAgreed,
  onContinue,
  onOpenModal,
}: SetupScreenProps) {
  return (
    <div className="min-h-dvh flex flex-col px-4 py-4 sm:px-6 sm:py-6">
      <div className="w-full max-w-[500px] mx-auto flex-1 flex flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-full text-[#111c16] dark:text-[#eef4f0] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-[#111c16] dark:text-[#eef4f0]">
              Before you start
            </h1>
          </div>
          <button
            type="button"
            onClick={onBack}
            aria-label="Go to Home"
            className="min-h-[44px] px-3 flex items-center gap-1.5 rounded-full text-xs font-semibold text-[#3a4a40] dark:text-[#c7d6cd] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>
        </header>

        <div className="space-y-4">
          {/* Rules card */}
          <section className="rounded-3xl bg-white/95 dark:bg-[#141e18]/95 border border-black/10 dark:border-white/[0.07] px-4 py-2 divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {RULES.map((rule) => (
              <div key={rule.tag} className="py-3 flex items-start gap-3">
                <span className="shrink-0 w-[68px] py-1 rounded-lg bg-[#16B987]/12 text-[#0c7856] dark:text-[#34d399] text-[10px] font-bold tracking-wider text-center">
                  {rule.tag}
                </span>
                <p className="text-[13px] leading-snug text-[#2b3b32] dark:text-[#dce7e0]">
                  {rule.text}
                </p>
              </div>
            ))}
          </section>

          <p className="text-xs leading-relaxed text-[#586a5f] dark:text-[#84988d] px-1">
            Chats are deleted when they end. Reported chats are saved so we can review them.
          </p>

          {/* Region + Gender Identification & Filter Card */}
          <section className="rounded-3xl bg-white/95 dark:bg-[#141e18]/95 border border-black/10 dark:border-white/[0.07] p-4 space-y-4">
            {/* Region */}
            <div>
              <p className="text-xs font-medium text-[#4a5b50] dark:text-[#96aaa0] mb-2">
                Who do you want to meet?
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeRegion('worldwide')}
                  className={`min-h-[46px] rounded-2xl px-3 text-sm font-semibold border transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                    region === 'worldwide'
                      ? 'border-[#16B987] bg-[#16B987]/12 text-[#0b6e4f] dark:text-white'
                      : 'border-black/10 dark:border-white/10 text-[#3a4a40] dark:text-[#96aaa0] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span aria-hidden="true">🌍</span>
                  <span>Worldwide</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeRegion('bangladesh')}
                  className={`min-h-[46px] rounded-2xl px-3 text-sm font-semibold border transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                    region === 'bangladesh'
                      ? 'border-[#16B987] bg-[#16B987]/12 text-[#0b6e4f] dark:text-white'
                      : 'border-black/10 dark:border-white/10 text-[#3a4a40] dark:text-[#96aaa0] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span aria-hidden="true">🇧🇩</span>
                  <span>Only Bangladesh</span>
                </button>
              </div>
            </div>

            {/* Your gender identity (visible in chat) */}
            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-medium text-[#4a5b50] dark:text-[#96aaa0]">
                  I am (visible in chat)
                </p>
                <button
                  type="button"
                  onClick={() => onOpenModal('help')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0d7a59] dark:text-[#34d399] hover:underline"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>How it works</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { id: 'male' as const, text: 'Male' },
                  { id: 'female' as const, text: 'Female' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeGender(opt.id)}
                    className={`min-h-[46px] rounded-2xl px-3 text-sm font-semibold border transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                      gender === opt.id
                        ? 'border-[#16B987] bg-[#16B987]/12 text-[#0b6e4f] dark:text-white'
                        : 'border-black/10 dark:border-white/10 text-[#3a4a40] dark:text-[#96aaa0] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <GenderIcon gender={opt.id} className="w-5 h-5" />
                    <span className="leading-none">{opt.text}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Match preference */}
            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06]">
              <p className="text-xs font-medium text-[#4a5b50] dark:text-[#96aaa0] mb-2">
                Match preference
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'any' as const, icon: null, text: 'Anyone' },
                  { id: 'male' as const, icon: 'male' as const, text: 'Male' },
                  { id: 'female' as const, icon: 'female' as const, text: 'Female' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePreference(opt.id)}
                    className={`min-h-[44px] rounded-2xl px-2.5 text-sm font-semibold border transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      preference === opt.id
                        ? 'border-[#16B987] bg-[#16B987]/12 text-[#0b6e4f] dark:text-white'
                        : 'border-black/10 dark:border-white/10 text-[#3a4a40] dark:text-[#96aaa0] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {opt.icon && <GenderIcon gender={opt.icon} className="w-[18px] h-[18px]" />}
                    <span className="leading-none">{opt.text}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-[#586a5f] dark:text-[#84988d]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#16B987] shrink-0 mt-0.5" />
                <span>
                  Gender is self-selected with no signup. You can flag fake gender anytime via{' '}
                  <strong className="font-semibold text-[#2b3b32] dark:text-[#c7d6cd]">
                    ⋮ → Report user
                  </strong>
                  .
                </span>
              </p>
            </div>
          </section>

          {/* 18+ Agreement checkbox */}
          <div className="rounded-2xl bg-white/95 dark:bg-[#141e18]/95 border border-black/10 dark:border-white/[0.07] p-4 flex items-start gap-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={agreed}
              onClick={onToggleAgreed}
              className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                agreed
                  ? 'bg-[#16B987] border-[#16B987] text-[#052016]'
                  : 'bg-[#e8eeea] dark:bg-[#24322a] border-black/15 dark:border-white/20'
              }`}
            >
              {agreed && <Check className="w-4 h-4 stroke-[3]" />}
            </button>
            <div className="text-[13px] leading-relaxed text-[#2b3b32] dark:text-[#dce7e0]">
              <button type="button" onClick={onToggleAgreed} className="text-left">
                I am <strong className="font-bold">18 or older</strong> and agree to the rules,{' '}
              </button>
              <button
                type="button"
                onClick={() => onOpenModal('terms')}
                className="text-[#0d7a59] dark:text-[#34d399] underline underline-offset-2 font-medium"
              >
                Terms
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => onOpenModal('privacy')}
                className="text-[#0d7a59] dark:text-[#34d399] underline underline-offset-2 font-medium"
              >
                Privacy Policy
              </button>
              .
            </div>
          </div>

          {/* Start Chatting CTA */}
          <button
            type="button"
            disabled={!agreed}
            onClick={onContinue}
            className={`w-full min-h-[54px] rounded-full font-bold text-base transition-all ${
              agreed
                ? 'bg-[#16B987] hover:bg-[#13a477] text-[#052016] cursor-pointer active:scale-[0.99]'
                : 'bg-[#d0dbd4] dark:bg-[#194534] text-[#6a7d72] dark:text-[#0b120e] cursor-not-allowed opacity-70'
            }`}
          >
            Start chatting
          </button>
        </div>
      </div>
    </div>
  );
}
