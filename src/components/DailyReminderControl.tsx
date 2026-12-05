import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CalendarPlus, Check, Clock, X } from 'lucide-react';
import type { DailyReminderSettings } from '../../shared/types.ts';
import { downloadReminderICS } from '../utils/exportData.ts';

interface DailyReminderControlProps {
  reminder: DailyReminderSettings;
  onSave: (next: DailyReminderSettings) => void;
  onTestTrigger: (settings: DailyReminderSettings) => void;
}

const DAY_LABELS = [
  { day: 0, short: 'S', name: 'Sunday' },
  { day: 1, short: 'M', name: 'Monday' },
  { day: 2, short: 'T', name: 'Tuesday' },
  { day: 3, short: 'W', name: 'Wednesday' },
  { day: 4, short: 'T', name: 'Thursday' },
  { day: 5, short: 'F', name: 'Friday' },
  { day: 6, short: 'S', name: 'Saturday' },
];

const QUICK_TIMES = ['08:30', '13:00', '20:30', '21:30'];

function summarizeDays(days: number[]): string {
  if (days.length === 7) return 'Daily';
  if (
    days.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => days.includes(d))
  ) {
    return 'Weekdays';
  }
  if (days.length === 0) return 'No days';
  return `${days.length}d/wk`;
}

export const DailyReminderControl: React.FC<DailyReminderControlProps> = ({
  reminder,
  onSave,
  onTestTrigger,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<DailyReminderSettings>(reminder);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(reminder);
  }, [reminder]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const toggleDay = (day: number) => {
    setDraft((prev) => {
      const exists = prev.days.includes(day);
      const nextDays = exists
        ? prev.days.filter((d) => d !== day)
        : [...prev.days, day].sort((a, b) => a - b);
      return { ...prev, days: nextDays };
    });
  };

  const handleToggleBrowserNotif = async (checked: boolean) => {
    if (!checked) {
      setDraft((prev) => ({ ...prev, browserNotifications: false }));
      setNotifStatus(null);
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('Browser notifications unavailable — in-app banner active.');
      setDraft((prev) => ({ ...prev, browserNotifications: false }));
      return;
    }
    try {
      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      if (permission === 'granted') {
        setDraft((prev) => ({ ...prev, browserNotifications: true }));
        setNotifStatus('Browser alerts enabled alongside in-app banner.');
      } else {
        setDraft((prev) => ({ ...prev, browserNotifications: false }));
        setNotifStatus('Browser permission declined — in-app reminder will show.');
      }
    } catch {
      setDraft((prev) => ({ ...prev, browserNotifications: false }));
      setNotifStatus('Using gentle in-app reminder banner.');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: DailyReminderSettings = {
      ...draft,
      days: draft.days.length > 0 ? draft.days : [0, 1, 2, 3, 4, 5, 6],
      note:
        draft.note.trim() ||
        'Time for a 1-minute daily check-in (mood, meals, movement & period).',
    };
    onSave(cleaned);
    setSavedFeedback(true);
    setTimeout(() => {
      setSavedFeedback(false);
      setIsOpen(false);
    }, 650);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          reminder.enabled
            ? `Daily reminder active at ${reminder.time}`
            : 'Set daily check-in reminder alarm'
        }
        className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 h-10 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] ${
          reminder.enabled
            ? 'bg-[#FDF4F6] text-[#8C3B56] border-[#E9CFD7] hover:bg-[#F8E6EB]'
            : 'bg-white text-[#2D2223] border-[#DFD2CB] hover:bg-[#FBF8F6]'
        }`}
      >
        {reminder.enabled ? (
          <BellRing className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#8C3B56]" aria-hidden="true" />
        ) : (
          <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#685859]" aria-hidden="true" />
        )}
        {reminder.enabled ? (
          <span className="font-mono tabular-nums text-xs sm:text-sm">
            {reminder.time}
            <span className="font-sans font-normal text-[#685859] ml-1.5 hidden sm:inline">
              · {summarizeDays(reminder.days)}
            </span>
          </span>
        ) : (
          <span>Reminder</span>
        )}
      </button>

      {isOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 bg-[#2D2223]/25 sm:hidden"
          />
          <form
            role="dialog"
            aria-label="Daily Check-In Reminder Settings"
            onSubmit={handleSave}
            className="fixed inset-x-0 bottom-0 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 z-50 w-full sm:w-[340px] max-h-[82vh] overflow-y-auto bg-white border-t sm:border border-[#DFD2CB] rounded-t-2xl sm:rounded-xl shadow-2xl sm:shadow-lg p-4 sm:p-5 pb-safe space-y-3.5"
          >
          <div className="flex items-start justify-between gap-3 border-b border-[#E7DDD7] pb-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#2D2223]">
                Daily Check-In Alarm
              </h3>
              <p className="text-xs text-[#685859] mt-0.5">
                Pick a calm daily time to log your health data.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close reminder settings"
              className="p-1 text-[#8A797A] hover:text-[#2D2223] rounded-md hover:bg-[#FBF8F6]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Enable / Disable switch */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#2D2223]">
              Enable reminder alarm
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.enabled}
              onClick={() =>
                setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] ${
                draft.enabled ? 'bg-[#8C3B56]' : 'bg-[#DFD2CB]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  draft.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Time picker + quick presets */}
          <div className="space-y-2">
            <label
              htmlFor="reminder-time-input"
              className="flex items-center gap-1.5 text-xs font-medium text-[#685859]"
            >
              <Clock className="w-3.5 h-3.5 text-[#8C3B56]" aria-hidden="true" />
              <span>Reminder Time</span>
            </label>
            <input
              id="reminder-time-input"
              type="time"
              value={draft.time}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  time: e.target.value || '21:00',
                  enabled: true,
                }))
              }
              className="w-full px-3 py-2 text-lg font-mono font-semibold tabular-nums text-[#2D2223] bg-[#FBF8F6] border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {QUICK_TIMES.map((preset) => {
                const active = draft.time === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        time: preset,
                        enabled: true,
                      }))
                    }
                    className={`py-1 text-[11px] font-mono tabular-nums rounded-md border transition-colors ${
                      active
                        ? 'bg-[#FDF4F6] text-[#8C3B56] border-[#8C3B56] font-medium'
                        : 'bg-white text-[#685859] border-[#E7DDD7] hover:text-[#2D2223]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Repeat days */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#685859]">Repeat</span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      days: [0, 1, 2, 3, 4, 5, 6],
                    }))
                  }
                  className="text-[#8C3B56] hover:underline"
                >
                  Every day
                </button>
                <span className="text-[#DFD2CB]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, days: [1, 2, 3, 4, 5] }))
                  }
                  className="text-[#685859] hover:text-[#2D2223] hover:underline"
                >
                  Weekdays
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {DAY_LABELS.map(({ day, short, name }) => {
                const active = draft.days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={name}
                    aria-pressed={active}
                    onClick={() => toggleDay(day)}
                    className={`h-9 sm:h-8 text-xs font-medium rounded-md border transition-colors ${
                      active
                        ? 'bg-[#8C3B56] text-white border-[#8C3B56]'
                        : 'bg-[#FBF8F6] text-[#685859] border-[#E7DDD7] hover:text-[#2D2223]'
                    }`}
                  >
                    {short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Note */}
          <div className="space-y-1">
            <label
              htmlFor="reminder-note-input"
              className="block text-xs font-medium text-[#685859]"
            >
              Reminder Label
            </label>
            <input
              id="reminder-note-input"
              type="text"
              maxLength={120}
              value={draft.note}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, note: e.target.value }))
              }
              placeholder="Time to log today's health notes..."
              className="w-full px-3 py-1.5 text-xs bg-[#FBF8F6] border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
            />
          </div>

          {/* Browser notification opt-in */}
          <div className="space-y-1">
            <label className="flex items-center gap-2 text-xs text-[#685859] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.browserNotifications}
                onChange={(e) => handleToggleBrowserNotif(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#DFD2CB] text-[#8C3B56] focus:ring-[#8C3B56]"
              />
              <span>Also send browser notification if allowed</span>
            </label>
            {notifStatus && (
              <p className="text-[11px] text-[#8A797A]">{notifStatus}</p>
            )}
          </div>

          {/* Phone/Desktop Calendar Export */}
          <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#685859]">
              Want alerts when this tab is closed?
            </span>
            <button
              type="button"
              onClick={() => downloadReminderICS(draft)}
              className="inline-flex items-center gap-1 font-medium text-[#8C3B56] hover:underline whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Calendar (.ics)</span>
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E7DDD7]">
            <button
              type="button"
              onClick={() => {
                onTestTrigger(draft);
                setIsOpen(false);
              }}
              className="text-xs font-medium text-[#685859] hover:text-[#8C3B56] underline underline-offset-4 whitespace-nowrap"
            >
              Preview alert
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] transition-colors whitespace-nowrap"
            >
              {savedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save Alarm</span>
              )}
            </button>
          </div>
          </form>
        </>
      )}
    </div>
  );
};
