import React, { useEffect, useRef, useState } from 'react';
import { Crown, Download, LayoutDashboard, LogIn, LogOut, User } from 'lucide-react';
import type { AppTab, UserState } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  showInstallButton: boolean;
  onInstallClick: () => void;
  userState: UserState | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'library', label: 'My Library' },
  { id: 'vip', label: 'VIP' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onNavigate,
  showInstallButton,
  onInstallClick,
  userState,
  onOpenAuth,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isAuthenticated = Boolean(userState?.isAuthenticated);
  const isVip = Boolean(userState?.isVip);
  const role = userState?.role || 'user';
  const isStaff = role === 'admin' || role === 'editor';

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 h-[56px] w-full bg-[#0B0B0F]/90 backdrop-blur-md border-b border-white/[0.06]">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] rounded-lg"
          aria-label="KathaPlay Home"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#F59E0B]/15 text-[#F59E0B]">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M6.5 4.75a.75.75 0 0 1 1.13-.65l11.5 7.25a.75.75 0 0 1 0 1.3l-11.5 7.25A.75.75 0 0 1 6.5 19.25V4.75Z" />
            </svg>
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            KathaPlay
          </span>
        </button>

        {/* Zone 2: Desktop Navigation Links (Admin intentionally hidden) */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:text-[#F59E0B] ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#F59E0B]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install App & Profile Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {showInstallButton && (
            <button
              type="button"
              onClick={onInstallClick}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#16161E] hover:bg-[#1F1F29] border border-white/[0.08] text-xs font-semibold text-zinc-100 transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
            >
              <Download className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>Install App</span>
            </button>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                isVip
                  ? 'bg-[#F59E0B] text-[#0B0B0F] hover:bg-[#FBBF24]'
                  : 'bg-[#16161E] text-zinc-200 hover:bg-[#1F1F29] border border-white/[0.08]'
              }`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Open profile menu"
            >
              {isVip ? (
                <>
                  <Crown className="w-3.5 h-3.5 fill-current" />
                  <span className="hidden sm:inline">VIP</span>
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="hidden sm:inline">
                    {isAuthenticated ? userState?.name?.split(' ')[0] || 'Account' : 'Sign In'}
                  </span>
                </>
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#16161E] border border-white/[0.1] shadow-2xl overflow-hidden py-1.5 z-50"
              >
                {isAuthenticated ? (
                  <>
                    <div className="px-4 py-2.5 border-b border-white/[0.06]">
                      <p className="text-xs font-semibold text-white truncate">
                        {userState?.name || 'Member'}
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {userState?.email}
                      </p>
                      {isStaff && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#F59E0B]/15 text-[#FBBF24] text-[10px] font-bold uppercase tracking-wide">
                          {role === 'admin' ? 'Owner' : 'Admin'}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('vip');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-zinc-200 hover:bg-[#1F1F29] transition-colors"
                    >
                      <Crown className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>{isVip ? 'Manage VIP' : 'VIP Membership'}</span>
                    </button>

                    {isStaff && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('admin');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#FBBF24] hover:bg-[#1F1F29] transition-colors"
                      >
                        <LayoutDashboard className="w-3.5 h-3.5" />
                        <span>{role === 'admin' ? 'Owner Panel' : 'Admin Panel'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium text-red-300 hover:bg-[#1F1F29] border-t border-white/[0.06] mt-1 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-white hover:bg-[#1F1F29] transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>Sign In / Sign Up</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
