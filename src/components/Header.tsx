/**
 * Header: logo, module navigation, local-processing badge, reset.
 * Navigation is optional (backward compatible): when `activeTab` is provided
 * a tab bar renders between the logo and the actions.
 */

import React from 'react';
import { Binary, ShieldCheck, RotateCcw, Palette, Video } from 'lucide-react';

export type StudioModule = 'binary' | 'color-ascii';

interface HeaderProps {
  onResetAll?: () => void;
  activeTab?: StudioModule;
  onTabChange?: (tab: StudioModule) => void;
}

const TABS: { id: StudioModule; label: string; icon: React.ReactNode; enabled: boolean }[] = [
  { id: 'binary', label: 'Binary Portrait', icon: <Binary className="h-3.5 w-3.5" />, enabled: true },
  { id: 'color-ascii', label: 'Color ASCII', icon: <Palette className="h-3.5 w-3.5" />, enabled: true },
  {
    id: 'binary', // placeholder route for the future module
    label: 'Video Studio',
    icon: <Video className="h-3.5 w-3.5" />,
    enabled: false,
  },
];

export const Header: React.FC<HeaderProps> = ({ onResetAll, activeTab, onTabChange }) => {
  return (
    <header className="sticky top-0 z-40 border-b border-[#1a1e29] bg-[#0a0b0e]/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1800px] flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#00ff66]/30 bg-[#0f1410] shadow-[0_0_18px_rgba(0,255,102,0.12)]">
            <Binary className="h-4.5 w-4.5 text-[#00ff66]" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-[15px] font-bold tracking-tight text-white">
                Binary<span className="text-[#00ff66]">Face</span> Studio
              </h1>
              <span className="hidden rounded border border-[#00ff66]/25 bg-[#00ff66]/[0.08] px-1.5 py-px font-mono text-[9px] font-semibold uppercase tracking-wider text-[#00ff66] sm:inline">
                v2.0
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">Turn your face into code.</p>
          </div>
        </div>

        {/* Module navigation */}
        {activeTab && onTabChange && (
          <nav className="order-3 w-full sm:order-none sm:w-auto" aria-label="Studio modules">
            <div className="flex gap-1 rounded-lg border border-[#1e2230] bg-[#0d0f15] p-1">
              {TABS.map((tab) =>
                tab.enabled ? (
                  <button
                    key={tab.label}
                    onClick={() => onTabChange(tab.id)}
                    aria-current={activeTab === tab.id ? 'page' : undefined}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-[#00ff66] font-bold text-black'
                        : 'text-zinc-400 hover:bg-[#1a1e29] hover:text-zinc-200'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                ) : (
                  <button
                    key={tab.label}
                    disabled
                    title="Coming soon"
                    className="flex cursor-not-allowed items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-medium text-zinc-600"
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                ),
              )}
            </div>
          </nav>
        )}

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-lg border border-[#1e2230] bg-[#101218] px-2.5 py-1.5 text-[11px] text-zinc-400 md:flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00ff66] opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00ff66]" />
            </span>
            <ShieldCheck className="h-3.5 w-3.5 text-[#00ff66]" />
            100% local — photos never leave your device
          </span>
          {onResetAll && (
            <button
              onClick={onResetAll}
              title="Clear photo and restore defaults"
              className="flex items-center gap-1.5 rounded-lg border border-[#1e2230] bg-[#101218] px-2.5 py-1.5 text-[11px] text-zinc-400 transition-colors hover:border-[#2a2f40] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
