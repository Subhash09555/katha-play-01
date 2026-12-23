import React from 'react';
import { Bookmark, Crown, Home } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
}

const ITEMS: {
  id: AppTab;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'library', label: 'My Library', icon: Bookmark },
  { id: 'vip', label: 'VIP', icon: Crown },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onNavigate }) => {
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe bg-[#0B0B0F]/95 backdrop-blur-md border-t border-white/[0.08]"
      aria-label="Mobile Navigation"
    >
      <div className="grid grid-cols-3 h-full items-center">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] h-full transition-colors focus:outline-none focus-visible:text-[#F59E0B] ${
                isActive ? 'text-[#F59E0B]' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className="text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
