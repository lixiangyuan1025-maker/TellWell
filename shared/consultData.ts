import type { ClinicianProfile, ConsultationTier } from './types.ts';

export const CONSULTATION_TIERS: ConsultationTier[] = [
  {
    id: 'TIER-ASYNC-REVIEW',
    name: 'Async Brief & Lab Review',
    targetNeed: 'For fast pre-visit triage & targeted lab test prep',
    priceUsd: 39,
    durationLabel: 'Written Specialist Note',
    turnaround: 'Within 24 hours',
    deliverables: [
      'Clinician reads your attached 3-month Human-Confirmed Brief',
      'Written feedback on symptom-phase & ferritin/thyroid trends',
      'Recommended follow-up lab panel checklist for your next local draw',
    ],
  },
  {
    id: 'TIER-VIDEO-20',
    name: 'Focused 20-Min Video Consult',
    targetNeed: 'For explaining recurring patterns & discussing next clinical steps',
    priceUsd: 79,
    durationLabel: '20-min Live Video',
    turnaround: 'Same or next day slots',
    deliverables: [
      'Pre-loaded TellWell timeline saves 10 minutes of history intake',
      '1-on-1 clinical evaluation with OB/GYN or Women’s Primary Care MD',
      'Structured visit summary & diagnostic/lab orders sent after call',
    ],
  },
  {
    id: 'TIER-EXTENDED-40',
    name: 'Extended 40-Min Multi-Cycle Consult',
    targetNeed: 'For complex multi-symptom & overlapping lab/illness histories',
    priceUsd: 129,
    durationLabel: '40-min Deep Video',
    turnaround: 'Within 48 hours',
    deliverables: [
      'Comprehensive review across cycle logs, annual labs, and illness episodes',
      'Personalized diagnostic workup plan & nutrition/iron follow-up roadmap',
      'Follow-up messaging window for 7 days post-consultation',
    ],
  },
];

export const CLINICIAN_PROFILES: ClinicianProfile[] = [
  {
    id: 'DOC-HANNAH-LIN',
    name: 'Dr. Hannah Lin, MD, FACOG',
    initials: 'HL',
    credentials: 'Board-Certified OB/GYN',
    specialty: 'Menstrual Cycle Disorders & Heavy Bleeding Evaluation',
    focusAreas: ['Luteal-phase symptoms', 'Heavy menstrual flow', 'Iron-store depletion'],
    nextAvailableSlots: ['Tomorrow · 09:30 AM', 'Tomorrow · 02:15 PM', 'Thu · 11:00 AM'],
    languages: 'English, Mandarin',
  },
  {
    id: 'DOC-MAYA-PATEL',
    name: 'Dr. Maya Patel, MD',
    initials: 'MP',
    credentials: 'Internal & Women’s Preventive Medicine',
    specialty: 'Fatigue, Ferritin, Thyroid & Migraine Patterns',
    focusAreas: ['Ferritin & anemia trends', 'Thyroid panels', 'Post-viral energy recovery'],
    nextAvailableSlots: ['Today · 04:45 PM', 'Tomorrow · 10:30 AM', 'Fri · 01:00 PM'],
    languages: 'English, Hindi',
  },
  {
    id: 'DOC-CLAIRE-MOREAU',
    name: 'Dr. Claire Moreau, NP, MSN',
    initials: 'CM',
    credentials: 'Women’s Health Nurse Practitioner',
    specialty: 'Longitudinal Cycle Tracking & Preventive Care Planning',
    focusAreas: ['Cycle regularity review', 'Lifestyle & sleep alignment', 'Visit prep triage'],
    nextAvailableSlots: ['Today · 03:00 PM', 'Tomorrow · 08:45 AM', 'Thu · 04:00 PM'],
    languages: 'English, French',
  },
];
