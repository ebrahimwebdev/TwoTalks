import { useState } from 'react';
import { X, ShieldAlert, Send, CheckCircle2 } from 'lucide-react';
import type { ReportReason } from '../types';

export type ModalType = 'help' | 'feedback' | 'terms' | 'privacy' | 'report' | null;

interface InfoModalProps {
  modal: ModalType;
  onClose: () => void;
  onSubmitReport?: (reason: ReportReason, details: string) => void;
}

const REPORT_REASONS: Array<{ value: ReportReason; label: string; desc: string }> = [
  {
    value: 'wrong_gender',
    label: 'Wrong or fake gender',
    desc: 'They selected Male/Female dishonestly or misrepresented themselves.',
  },
  {
    value: 'harassment',
    label: 'Harassment or hate',
    desc: 'Threats, bullying, slurs, or abusive behavior.',
  },
  {
    value: 'sexual_content',
    label: 'Sexual content',
    desc: 'Unsolicited sexual messages or requests.',
  },
  {
    value: 'spam_scam',
    label: 'Spam, links, or scam',
    desc: 'Ads, selling, phishing, or sharing external links/numbers.',
  },
  {
    value: 'underage',
    label: 'Underage user (under 18)',
    desc: 'They appear or claim to be under 18 years old.',
  },
  {
    value: 'other',
    label: 'Other rule violation',
    desc: 'Any other unsafe or disruptive behavior.',
  },
];

export function InfoModal({ modal, onClose, onSubmitReport }: InfoModalProps) {
  const [feedbackCategory, setFeedbackCategory] = useState('feature');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackState, setFeedbackState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [feedbackError, setFeedbackError] = useState('');

  const [reportReason, setReportReason] = useState<ReportReason>('wrong_gender');
  const [reportDetails, setReportDetails] = useState('');

  if (!modal) return null;

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackMessage.trim()) return;
    setFeedbackState('sending');
    setFeedbackError('');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: feedbackCategory,
          message: feedbackMessage.trim(),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not send feedback.');
      }
      setFeedbackState('sent');
      setFeedbackMessage('');
    } catch (err) {
      setFeedbackState('error');
      setFeedbackError(err instanceof Error ? err.message : 'Could not send feedback.');
    }
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmitReport) {
      onSubmitReport(reportReason, reportDetails.trim());
    }
    setReportDetails('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#141e18] border border-black/10 dark:border-white/10 p-6 shadow-2xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-lg font-bold text-[#111c16] dark:text-[#eef4f0] flex items-center gap-2">
            {modal === 'report' && <ShieldAlert className="w-5 h-5 text-[#FF5B6E]" />}
            {modal === 'help' && 'Help & Gender Identification'}
            {modal === 'feedback' && 'Send Feedback'}
            {modal === 'terms' && 'Terms of Use'}
            {modal === 'privacy' && 'Privacy & Zero History'}
            {modal === 'report' && 'Report User'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {modal === 'help' && (
          <div className="space-y-3 text-sm leading-relaxed text-[#3a4a40] dark:text-[#a8bab0]">
            <p>
              <strong className="text-[#111c16] dark:text-white">How matching works:</strong>{' '}
              Choose your region (Worldwide or Only Bangladesh), your gender, and who you want to
              meet before starting.
            </p>
            <p>
              <strong className="text-[#111c16] dark:text-white">How Male/Female identification works:</strong>{' '}
              Because TwoTalks requires zero signup and collects no personal ID, each person
              declares their gender before entering a chat. Their declared gender appears in the
              chat header and welcome note.
            </p>
            <p>
              <strong className="text-[#111c16] dark:text-white">Spotting dishonest users:</strong>{' '}
              If someone lies about being Male or Female, open the{' '}
              <span className="font-semibold">⋮ menu</span> and choose{' '}
              <span className="font-semibold">Report user → Wrong or fake gender</span>.
              Repeatedly flagged sessions show a warning indicator to future matches.
            </p>
          </div>
        )}

        {modal === 'terms' && (
          <div className="space-y-3 text-sm leading-relaxed text-[#3a4a40] dark:text-[#a8bab0]">
            <p>You must be at least 18 years old to use TwoTalks.</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>No harassment, threats, hate speech, or bullying.</li>
              <li>No sexually explicit content or solicitation.</li>
              <li>Do not share phone numbers, social handles, addresses, or external links.</li>
              <li>Do not misrepresent your gender to deceive or harass others.</li>
              <li>No spam, scams, advertisements, or illegal activity.</li>
            </ul>
          </div>
        )}

        {modal === 'privacy' && (
          <div className="space-y-3 text-sm leading-relaxed text-[#3a4a40] dark:text-[#a8bab0]">
            <p>
              TwoTalks is built with <strong className="text-[#111c16] dark:text-white">zero chat history</strong>.
              No account, email, phone number, or profile is created.
            </p>
            <p>
              Messages travel through our real-time relay only while the chat is active. The moment
              either person leaves or taps Next, the room and its messages are permanently erased
              from memory.
            </p>
            <p>
              The only exception is when a user submits a safety report: the active transcript is
              attached to that report for safety review and moderation.
            </p>
          </div>
        )}

        {modal === 'feedback' && (
          <div>
            {feedbackState === 'sent' ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#16B987] mx-auto" />
                <p className="text-sm font-medium text-[#111c16] dark:text-white">
                  Thanks! Your feedback was received.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackState('idle');
                    onClose();
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#16B987] text-[#052016] font-semibold text-sm"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleFeedbackSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#4a5b50] dark:text-[#96aaa0] mb-1.5">
                    Topic
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'feature', label: 'Feature' },
                      { id: 'bug', label: 'Bug' },
                      { id: 'safety', label: 'Safety' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFeedbackCategory(cat.id)}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                          feedbackCategory === cat.id
                            ? 'bg-[#16B987]/15 border-[#16B987] text-[#0d7a59] dark:text-[#34d399]'
                            : 'border-black/10 dark:border-white/10 text-[#4a5b50] dark:text-[#96aaa0]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4a5b50] dark:text-[#96aaa0] mb-1.5">
                    Message
                  </label>
                  <textarea
                    rows={4}
                    maxLength={1000}
                    required
                    value={feedbackMessage}
                    onChange={(e) => setFeedbackMessage(e.target.value)}
                    placeholder="Share your thoughts in Bangla or English..."
                    className="w-full rounded-2xl bg-[#f3f7f4] dark:bg-[#0d1410] border border-black/10 dark:border-white/10 px-4 py-3 text-sm text-[#111c16] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16B987]"
                  />
                </div>
                {feedbackError && (
                  <p className="text-xs text-[#FF5B6E]">{feedbackError}</p>
                )}
                <button
                  type="submit"
                  disabled={feedbackState === 'sending' || !feedbackMessage.trim()}
                  className="w-full min-h-[46px] rounded-full bg-[#16B987] hover:bg-[#13a477] disabled:opacity-50 text-[#052016] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {feedbackState === 'sending' ? 'Sending...' : 'Send feedback'}
                </button>
              </form>
            )}
          </div>
        )}

        {modal === 'report' && (
          <form onSubmit={handleReportSubmit} className="space-y-4">
            <p className="text-xs text-[#4a5b50] dark:text-[#96aaa0]">
              Reporting ends this chat, blocks this user, and saves the transcript for safety
              review.
            </p>
            <div className="space-y-2">
              {REPORT_REASONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setReportReason(item.value)}
                  className={`w-full text-left rounded-2xl p-3 border transition-colors ${
                    reportReason === item.value
                      ? 'border-[#FF5B6E] bg-[#FF5B6E]/10'
                      : 'border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#111c16] dark:text-white">
                    {item.label}
                  </div>
                  <div className="text-xs text-[#4a5b50] dark:text-[#96aaa0] mt-0.5">
                    {item.desc}
                  </div>
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4a5b50] dark:text-[#96aaa0] mb-1.5">
                Optional note
              </label>
              <input
                type="text"
                maxLength={500}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Any extra context..."
                className="w-full rounded-xl bg-[#f3f7f4] dark:bg-[#0d1410] border border-black/10 dark:border-white/10 px-3.5 py-2.5 text-sm text-[#111c16] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5B6E]"
              />
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-full border border-black/10 dark:border-white/10 text-sm font-semibold text-[#3a4a40] dark:text-[#b6c8be]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-full bg-[#FF5B6E] hover:bg-[#e84b5f] text-white text-sm font-semibold transition-colors"
              >
                Report &amp; End
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
