import React, { useState } from 'react';
import {
  AlertTriangle,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AdvisoryChatMessage,
  TimelineEntry,
  UserBaselineProfile,
} from '../../shared/types.ts';

interface AdvisoryChatWidgetProps {
  entries: TimelineEntry[];
  userProfile: UserBaselineProfile;
  onLogUpdated: () => void;
  onNavigateConsult: () => void;
}

const STARTER_PROMPTS = [
  'Based on my food, exercise, and discomfort logs, what gentle late-luteal adjustments could help?',
  'How should I explain my Sep–Nov ferritin drop during a 15-min doctor visit?',
  'Can you diagnose why I am fatigued and prescribe an iron mg dose?',
];

export const AdvisoryChatWidget: React.FC<AdvisoryChatWidgetProps> = ({
  entries,
  userProfile,
  onLogUpdated,
  onNavigateConsult,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<AdvisoryChatMessage[]>([
    {
      id: 'WELCOME',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      content:
        'I can help interpret your confirmed timeline, baseline metrics, and daily food, exercise, and discomfort logs—and organize doctor-visit questions. I operate strictly at an advisory level: no diagnoses or medication dosages.',
      guardrailNote: 'Advisory-only scope · Human-Confirmed records only',
    },
  ]);

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || isSending) return;

    const userMsg: AdvisoryChatMessage = {
      id: `USR-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsSending(true);

    try {
      const res = await fetch('/api/chat/advisory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries,
          userProfile,
          message: content,
          history: nextHistory
            .filter((m) => m.id !== 'WELCOME' && !m.blocked)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `BLK-${Date.now()}`,
            role: 'assistant',
            timestamp: new Date().toISOString(),
            content:
              data.error ||
              'This request sits outside advisory boundaries and was stopped by our safety guardrail.',
            blocked: true,
            guardrailNote: 'Input Guardrail Blocked',
          },
        ]);
        onLogUpdated();
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: data.id || `AST-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toISOString(),
          content: data.reply,
          citedRecordIds: data.citedRecordIds ?? [],
          suggestedQuestions: data.suggestedQuestions ?? [],
          guardrailNote: `Input: ${data.inputGuardrail?.action ?? 'passed'} · Output: ${data.outputGuardrail?.action ?? 'passed'}`,
        },
      ]);
      onLogUpdated();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ERR-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toISOString(),
          content:
            err instanceof Error
              ? err.message
              : 'Network error contacting advisory service.',
          blocked: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) {
    return (
      <div className="no-print fixed bottom-[68px] right-3 md:bottom-5 md:right-5 z-30">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Advisory Health Chat"
          className="inline-flex items-center gap-2 px-3.5 h-11 md:px-4 md:h-12 text-xs md:text-sm font-medium text-white bg-[#8C3B56] rounded-full md:rounded-xl shadow-lg hover:bg-[#742E45] active:bg-[#5E2337] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56]"
        >
          <MessageSquare className="w-4 h-4 text-[#F8E6EB]" aria-hidden="true" />
          <span className="sm:hidden">AI Chat</span>
          <span className="hidden sm:inline">Advisory Chat</span>
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => setIsOpen(false)}
        className="no-print fixed inset-0 z-40 bg-[#2D2223]/30 sm:hidden"
      />
      <aside
        aria-label="Advisory Health Chat Window"
        className="no-print fixed inset-x-0 bottom-0 sm:inset-auto sm:bottom-4 sm:right-4 z-50 w-full sm:w-[400px] max-h-[82vh] sm:max-h-[78vh] flex flex-col bg-white border-t sm:border border-[#DFD2CB] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden pb-safe"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#2D2223] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold truncate">
              Advisory Health Chat
            </h2>
            <p className="text-[11px] text-[#DECED0] truncate">
              Advisory only · Not a medical diagnosis
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close advisory chat"
            className="w-8 h-8 inline-flex items-center justify-center text-[#DECED0] hover:text-white rounded-md hover:bg-[#423435]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Data Protection Tip Strip */}
        <div className="px-4 py-1.5 bg-[#FBF8F6] border-b border-[#E7DDD7] text-[11px] text-[#685859] flex items-center gap-2">
          <ShieldCheck
            className="w-3.5 h-3.5 text-[#8C3B56] shrink-0"
            aria-hidden="true"
          />
          <span className="truncate">
            <strong>Privacy tip:</strong> Skip names or IDs — reads confirmed records only.
          </span>
        </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-white">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[90%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#8C3B56] text-white'
                  : msg.blocked
                    ? 'bg-[#FDF8F0] border border-[#EED8B8] text-[#2D2223]'
                    : 'bg-[#FBF8F6] border border-[#E7DDD7] text-[#2D2223]'
              }`}
            >
              {msg.blocked && (
                <div className="flex items-center gap-1.5 font-semibold text-[#925814] mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Advisory Boundary Enforced</span>
                </div>
              )}
              <p className="whitespace-pre-wrap">{msg.content}</p>

              {msg.citedRecordIds && msg.citedRecordIds.length > 0 && (
                <p className="mt-1.5 font-mono text-[10px] text-[#8C3B56]">
                  Records: {msg.citedRecordIds.join(', ')}
                </p>
              )}

              {msg.guardrailNote && (
                <p className="mt-1 text-[10px] text-[#8A797A] font-mono">
                  {msg.guardrailNote}
                </p>
              )}

              {msg.blocked && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onNavigateConsult();
                  }}
                  className="mt-2 text-[11px] font-medium text-[#8C3B56] underline underline-offset-2 hover:text-[#5E2337]"
                >
                  Book a licensed Doctor Consult →
                </button>
              )}
            </div>

            {msg.suggestedQuestions && msg.suggestedQuestions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[92%]">
                {msg.suggestedQuestions.map((sq, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendMessage(sq)}
                    className="text-[11px] text-left px-2.5 py-1 bg-white border border-[#E7DDD7] rounded-md text-[#685859] hover:bg-[#FBF8F6] hover:text-[#2D2223]"
                  >
                    {sq}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {isSending && (
          <div className="text-xs font-mono text-[#685859]">
            Checking guardrails &amp; drafting advisory reply...
          </div>
        )}
      </div>

      {/* Starter Prompts */}
      {messages.length <= 2 && (
        <div className="px-4 py-2 border-t border-[#E7DDD7] bg-[#FBF8F6] space-y-1.5">
          <p className="text-[11px] font-medium text-[#685859]">
            Try an advisory prompt or boundary check:
          </p>
          <div className="flex flex-col gap-1">
            {STARTER_PROMPTS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => sendMessage(sp)}
                className="text-left text-[11px] text-[#2D2223] px-2.5 py-1.5 bg-white border border-[#E7DDD7] rounded-md hover:border-[#8C3B56] transition-colors truncate"
              >
                {sp}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 border-t border-[#E7DDD7] bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about logs, tips, or visit prep..."
          className="flex-1 min-w-0 px-3 h-10 text-sm sm:text-xs border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          aria-label="Send advisory message"
          className="w-10 h-10 inline-flex items-center justify-center text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
      </aside>
    </>
  );
};
