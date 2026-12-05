import React from 'react';
import {
  CalendarHeart,
  FileBarChart2,
  Plus,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

export type ActiveTab = 'hub' | 'report' | 'consult' | 'safeguards';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenLogModal: () => void;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'hub', label: 'Health Hub', shortLabel: 'Hub', icon: CalendarHeart },
  {
    id: 'report',
    label: 'Monthly Report',
    shortLabel: 'Report',
    icon: FileBarChart2,
  },
  {
    id: 'consult',
    label: 'Doctor Consult',
    shortLabel: 'Consult',
    icon: Stethoscope,
  },
  {
    id: 'safeguards',
    label: 'AI Safeguards',
    shortLabel: 'Safety',
    icon: ShieldCheck,
  },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenLogModal,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E7DDD7]">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-12 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand wordmark + smaller slogan */}
        <button
          type="button"
          onClick={() => onSelectTab('hub')}
          className="flex flex-col items-start text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] rounded py-0.5"
        >
          <span className="font-display text-base md:text-lg font-bold leading-tight tracking-tight text-[#2D2223]">
            TellWell
          </span>
          <span className="text-[10px] md:text-[11px] font-normal leading-tight text-[#685859] tracking-normal">
            Tell it well, live well.
          </span>
        </button>

        {/* Zone 2: Desktop single-line text navigation links */}
        <nav
          aria-label="Primary Workspace"
          className="hidden md:flex items-center gap-6 overflow-x-auto no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] ${
                  isActive
                    ? 'text-[#8C3B56]'
                    : 'text-[#685859] hover:text-[#2D2223]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#8C3B56]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenLogModal}
            className="inline-flex items-center gap-1.5 md:gap-2 px-3 md:px-4 h-9 md:h-10 text-xs md:text-sm font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] active:bg-[#5E2337] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8C3B56]"
          >
            <Plus className="w-3.5 h-3.5 md:w-4 md:h-4" aria-hidden="true" />
            <span className="sm:hidden">Lab / Med</span>
            <span className="hidden sm:inline">Add Medical / Lab</span>
          </button>
        </div>
      </div>
    </header>
  );
};

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <nav
      aria-label="Mobile Primary Navigation"
      className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-t border-[#E7DDD7] pb-safe"
    >
      <div className="grid grid-cols-4 h-14">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8C3B56] ${
                isActive ? 'text-[#8C3B56]' : 'text-[#685859] active:text-[#2D2223]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 bg-[#8C3B56] rounded-b-full"
                />
              )}
              <Icon className="w-4 h-4" aria-hidden={true} />
              <span className="text-[10px] font-medium leading-none tracking-tight">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
