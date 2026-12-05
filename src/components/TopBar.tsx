import React from 'react';
import { Plus } from 'lucide-react';

export type ActiveTab = 'hub' | 'report' | 'consult' | 'safeguards';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenLogModal: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'hub', label: 'Health Hub' },
  { id: 'report', label: 'Monthly Report' },
  { id: 'consult', label: 'Doctor Consult' },
  { id: 'safeguards', label: 'AI Safeguards' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenLogModal,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E7DDD7]">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark + user-requested slogan */}
        <button
          type="button"
          onClick={() => onSelectTab('hub')}
          className="flex flex-col items-start text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3B56] rounded py-1"
        >
          <span className="font-display text-lg font-bold leading-tight tracking-tight text-[#2D2223]">
            TellWell
          </span>
          <span className="text-[11px] font-normal leading-tight text-[#685859] tracking-normal">
            Tell it well, live well.
          </span>
        </button>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav
          aria-label="Primary Workspace"
          className="flex items-center gap-6 overflow-x-auto"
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#8C3B56] rounded-lg hover:bg-[#742E45] active:bg-[#5E2337] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8C3B56]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Medical / Lab</span>
          </button>
        </div>
      </div>
    </header>
  );
};
