import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  CLINICIAN_PROFILES,
  CONSULTATION_TIERS,
} from '../../shared/consultData.ts';
import { calculateBMI, getBMICategory } from '../../shared/rulesEngine.ts';
import { getMoodOption } from '../../shared/sampleData.ts';
import type {
  ConsultationBooking,
  DeterministicSummary,
  TimelineEntry,
  UserBaselineProfile,
} from '../../shared/types.ts';
import { downloadConsultICS } from '../utils/exportData.ts';

interface DoctorConsultViewProps {
  entries: TimelineEntry[];
  userProfile: UserBaselineProfile;
  deterministicSummary: DeterministicSummary;
  onBookingComplete: () => void;
}

export const DoctorConsultView: React.FC<DoctorConsultViewProps> = ({
  entries,
  userProfile,
  deterministicSummary,
  onBookingComplete,
}) => {
  const [selectedTierId, setSelectedTierId] = useState(
    CONSULTATION_TIERS[1].id
  );
  const [selectedClinicianId, setSelectedClinicianId] = useState(
    CLINICIAN_PROFILES[0].id
  );
  const [selectedSlot, setSelectedSlot] = useState(
    CLINICIAN_PROFILES[0].nextAvailableSlots[0]
  );
  const [visitReason, setVisitReason] = useState(
    'Review 3-month luteal fatigue/migraine cluster, heavy Day 1 flow, daily nutrition/exercise balance, and Ferritin decline (21 to 14 ng/mL).'
  );
  const [consentAttachBrief, setConsentAttachBrief] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingReceipt, setBookingReceipt] =
    useState<ConsultationBooking | null>(null);

  const bmiValue = useMemo(
    () => calculateBMI(userProfile.heightCm, userProfile.weightKg),
    [userProfile.heightCm, userProfile.weightKg]
  );
  const bmiCategory = useMemo(() => getBMICategory(bmiValue), [bmiValue]);

  const selectedTier =
    CONSULTATION_TIERS.find((t) => t.id === selectedTierId) ??
    CONSULTATION_TIERS[1];
  const selectedClinician =
    CLINICIAN_PROFILES.find((c) => c.id === selectedClinicianId) ??
    CLINICIAN_PROFILES[0];

  const handleSelectClinician = (clinicianId: string) => {
    setSelectedClinicianId(clinicianId);
    const doc = CLINICIAN_PROFILES.find((c) => c.id === clinicianId);
    if (doc && doc.nextAvailableSlots.length > 0) {
      setSelectedSlot(doc.nextAvailableSlots[0]);
    }
  };

  const handleBookConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    setIsBooking(true);

    try {
      const res = await fetch('/api/consult/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries,
          tierId: selectedTier.id,
          clinicianId: selectedClinician.id,
          slot: selectedSlot,
          visitReason,
          consentAttachBrief,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBookingError(data.error || 'Could not confirm consultation.');
        return;
      }
      setBookingReceipt(data.booking);
      onBookingComplete();
    } catch (err) {
      setBookingError(
        err instanceof Error
          ? err.message
          : 'Network error submitting consultation.'
      );
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="pb-6 border-b border-[#E7DDD7] space-y-2 max-w-3xl">
        <p className="text-xs font-medium text-[#8C3B56]">
          Paid Clinical Escalation · Bring Your Confirmed Timeline Directly to Licensed Care
        </p>
        <h1
          className="font-display text-3xl font-bold tracking-tight text-[#2D2223]"
          style={{ textWrap: 'balance' }}
        >
          Online Doctor Consultation Services
        </h1>
        <p className="text-sm text-[#685859] leading-relaxed">
          TellWell organizes your longitudinal patterns and provides advisory-level guidance. When you need a clinical diagnosis, lab orders, or treatment plan, connect directly with a board-certified specialist with your Human-Confirmed Brief pre-attached.
        </p>
      </section>

      {/* Data Protection & Usage Tip Banner */}
      <section
        aria-label="Consultation Data Protection Tip"
        className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#685859]"
      >
        <div className="flex items-start gap-2.5">
          <Lock
            className="w-4 h-4 text-[#8C3B56] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold text-[#2D2223]">
              Data usage &amp; protection tip:
            </strong>{' '}
            Clinicians only receive your Human-Confirmed timeline summary when you opt in below. Unconfirmed drafts ({deterministicSummary.unconfirmedExcludedCount}) and advisory chat conversations are never shared.
          </p>
        </div>
        <span className="font-mono tabular-nums text-[11px] text-[#8A797A] whitespace-nowrap shrink-0">
          {deterministicSummary.confirmedCount} confirmed records ready
        </span>
      </section>

      {/* Step 1: Paid Consultation Tiers */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#2D2223]">
            01. Choose a Paid Consultation Service
          </h2>
          <p className="text-xs text-[#685859] mt-0.5">
            Transparent flat-rate clinical services—no subscription required.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CONSULTATION_TIERS.map((tier) => {
            const active = tier.id === selectedTierId;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => setSelectedTierId(tier.id)}
                className={`text-left rounded-xl p-5 border transition-colors flex flex-col justify-between ${
                  active
                    ? 'bg-[#FDF4F6] border-[#8C3B56] ring-1 ring-[#8C3B56]'
                    : 'bg-white border-[#E7DDD7] hover:border-[#CBB9B2]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono text-[#8A797A]">
                      {tier.durationLabel}
                    </span>
                    <span className="text-2xl font-mono font-bold tabular-nums text-[#2D2223]">
                      ${tier.priceUsd}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#2D2223]">
                      {tier.name}
                    </h3>
                    <p className="text-xs text-[#8C3B56] mt-0.5">
                      {tier.targetNeed}
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#685859] pt-2 border-t border-[#E7DDD7]">
                    {tier.deliverables.map((d, idx) => (
                      <li key={idx}>• {d}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 mt-4 border-t border-[#E7DDD7] flex items-center justify-between text-xs font-mono">
                  <span className="text-[#8A797A]">{tier.turnaround}</span>
                  <span
                    className={
                      active ? 'font-semibold text-[#8C3B56]' : 'text-[#685859]'
                    }
                  >
                    {active ? 'Selected' : 'Select Tier'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Specialist Selection & Booking Form */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#2D2223]">
            02. Select Specialist &amp; Time Slot
          </h2>

          <div className="space-y-3">
            {CLINICIAN_PROFILES.map((doc) => {
              const isSelected = doc.id === selectedClinicianId;
              return (
                <div
                  key={doc.id}
                  className={`border rounded-xl p-4 transition-colors ${
                    isSelected
                      ? 'border-[#8C3B56] bg-[#FDF4F6]/60'
                      : 'border-[#E7DDD7] bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        aria-hidden="true"
                        className="w-10 h-10 rounded-lg bg-[#2D2223] text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0"
                      >
                        {doc.initials}
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-display text-sm font-semibold text-[#2D2223]">
                          {doc.name}
                        </h3>
                        <p className="text-xs text-[#8C3B56] font-medium">
                          {doc.credentials} · {doc.specialty}
                        </p>
                        <p className="text-xs text-[#685859]">
                          Focus: {doc.focusAreas.join(' · ')}
                        </p>
                        <p className="text-[11px] text-[#8A797A]">
                          Languages: {doc.languages}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectClinician(doc.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border shrink-0 ${
                        isSelected
                          ? 'bg-[#8C3B56] text-white border-[#8C3B56]'
                          : 'bg-white text-[#2D2223] border-[#DFD2CB] hover:bg-[#FBF8F6]'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Choose'}
                    </button>
                  </div>

                  {isSelected && (
                    <div className="mt-4 pt-3 border-t border-[#E7DDD7] flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[#2D2223] mr-1 inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        Available:
                      </span>
                      {doc.nextAvailableSlots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors ${
                            selectedSlot === slot
                              ? 'bg-[#2D2223] text-white border-[#2D2223]'
                              : 'bg-white text-[#2D2223] border-[#DFD2CB] hover:bg-[#FBF8F6]'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 3: Consent & Checkout Summary */}
        <form
          onSubmit={handleBookConsultation}
          className="lg:col-span-5 bg-white border border-[#E7DDD7] rounded-xl p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#2D2223]">
              03. Pre-Visit Packet &amp; Booking Summary
            </h2>
            <p className="text-xs text-[#685859] mt-0.5">
              Review what your clinician receives before confirming.
            </p>
          </div>

          <div className="bg-[#FBF8F6] border border-[#E7DDD7] rounded-lg p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#8A797A]">Service Tier</span>
              <span className="font-semibold text-[#2D2223]">
                {selectedTier.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A797A]">Specialist</span>
              <span className="font-medium text-[#2D2223]">
                {selectedClinician.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8A797A]">Appointment Slot</span>
              <span className="font-mono text-[#2D2223]">{selectedSlot}</span>
            </div>
            {consentAttachBrief && (
              <div className="pt-2 border-t border-[#E7DDD7] space-y-1 text-[11px] text-[#685859]">
                <p className="font-medium text-[#2D2223]">
                  Attached Baseline Metrics:
                </p>
                <p className="font-mono tabular-nums">
                  {userProfile.heightCm} cm · {userProfile.weightKg} kg · BMI{' '}
                  {bmiValue ?? '—'} ({bmiCategory})
                </p>
                <p className="font-mono tabular-nums">
                  Mood: {getMoodOption(userProfile.mood).emoji}{' '}
                  {getMoodOption(userProfile.mood).label} · Cycle Start:{' '}
                  {userProfile.menstrualStartDate || '—'}
                </p>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#E7DDD7]">
              <span className="font-semibold text-[#2D2223]">
                Consultation Fee
              </span>
              <span className="font-mono font-bold text-base tabular-nums text-[#2D2223]">
                ${selectedTier.priceUsd}.00 USD
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="consult-reason"
              className="block text-xs font-medium text-[#2D2223] mb-1.5"
            >
              Visit Priority Note (PII auto-masked before logging)
            </label>
            <textarea
              id="consult-reason"
              rows={3}
              value={visitReason}
              onChange={(e) => setVisitReason(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#DFD2CB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8C3B56]"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3.5 bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={consentAttachBrief}
              onChange={(e) => setConsentAttachBrief(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#DFD2CB] text-[#8C3B56] focus:ring-[#8C3B56]"
            />
            <span className="text-xs text-[#685859] leading-relaxed">
              <strong className="font-semibold text-[#2D2223]">
                Explicit Consent to Share Confirmed Monthly Summary:
              </strong>{' '}
              Attach my baseline profile and{' '}
              <span className="font-mono tabular-nums font-medium">
                {deterministicSummary.confirmedCount}
              </span>{' '}
              Human-Confirmed records ({deterministicSummary.monthsCovered} mo). Exclude{' '}
              <span className="font-mono tabular-nums">
                {deterministicSummary.unconfirmedExcludedCount}
              </span>{' '}
              unconfirmed drafts.
            </span>
          </label>

          {bookingError && (
            <div
              role="alert"
              className="text-xs text-[#7F1D3A] bg-[#FDF4F6] border border-[#E9CFD7] rounded-lg p-3"
            >
              {bookingError}
            </div>
          )}

          <button
            type="submit"
            disabled={isBooking}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] disabled:opacity-50 transition-colors"
          >
            <CreditCard className="w-4 h-4" aria-hidden="true" />
            <span>
              {isBooking
                ? 'Confirming Reservation...'
                : `Reserve Consult ($${selectedTier.priceUsd})`}
            </span>
          </button>

          <p className="text-[11px] text-[#8A797A] text-center">
            Preview checkout flow: no real payment card is charged in this demo environment.
          </p>

          {bookingReceipt && (
            <div className="border border-[#C8DDD5] bg-[#F2F7F5] rounded-lg p-4 space-y-3 text-xs text-[#2D2223]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-[#356859]">
                  <CheckCircle2 className="w-4 h-4 text-[#356859]" />
                  <span>
                    Consultation Reserved · {bookingReceipt.bookingId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => downloadConsultICS(bookingReceipt)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#356859] hover:underline whitespace-nowrap shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add to Calendar</span>
                </button>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono text-[#356859] bg-white/80 border border-[#C8DDD5] rounded-md px-3 py-1.5">
                <span className="font-semibold">1. Reserved</span>
                <span aria-hidden="true">→</span>
                <span className="font-semibold">
                  {bookingReceipt.consentVerified
                    ? '2. Summary Shared'
                    : '2. Privacy Kept'}
                </span>
                <span aria-hidden="true">→</span>
                <span className="text-[#685859]">3. Awaiting Slot</span>
              </div>
              <p>
                {bookingReceipt.tierName} (${bookingReceipt.priceUsd}) with{' '}
                <strong>{bookingReceipt.clinicianName}</strong> at{' '}
                <span className="font-mono">{bookingReceipt.slot}</span>.
              </p>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-[#356859]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {bookingReceipt.consentVerified
                    ? `Attached ${bookingReceipt.attachedConfirmedCount} Human-Confirmed records (${bookingReceipt.excludedDraftsCount} drafts held back).`
                    : 'No timeline records attached per your privacy preference.'}
                </span>
              </p>
            </div>
          )}
        </form>
      </section>
    </div>
  );
};
