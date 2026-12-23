import React from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';

interface InstallModalProps {
  isOpen: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isInstallable: boolean;
  onTriggerNativeInstall: () => void;
  onClose: () => void;
}

export const InstallModal: React.FC<InstallModalProps> = ({
  isOpen,
  isInstalled,
  isIOS,
  isInstallable,
  onTriggerNativeInstall,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#16161E] border border-white/[0.1] p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="KathaPlay app icon"
              className="w-11 h-11 rounded-xl border border-white/[0.08]"
            />
            <div>
              <h2 id="install-modal-title" className="font-display text-lg font-bold text-white">
                Install KathaPlay
              </h2>
              <p className="text-xs text-zinc-400">Fast, full-screen mobile app experience</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInstalled ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-center gap-3 text-emerald-300 text-sm">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>KathaPlay is already installed on your device.</span>
          </div>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={onTriggerNativeInstall}
            className="w-full min-h-[46px] rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0B0F] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Add to Home Screen</span>
          </button>
        ) : isIOS ? (
          <ol className="space-y-3 text-sm text-zinc-300">
            <li className="flex items-start gap-3">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-xs font-bold text-[#F59E0B] shrink-0">
                1
              </span>
              <span>
                Tap the <Share className="inline w-4 h-4 text-[#F59E0B] mx-0.5" /> <strong>Share</strong> button in Safari’s toolbar.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-xs font-bold text-[#F59E0B] shrink-0">
                2
              </span>
              <span>
                Scroll down and choose <strong>Add to Home Screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-xs font-bold text-[#F59E0B] shrink-0">
                3
              </span>
              <span>Tap <strong>Add</strong> in the top-right corner to launch KathaPlay like a native app.</span>
            </li>
          </ol>
        ) : (
          <div className="space-y-3 text-sm text-zinc-300">
            <div className="flex items-start gap-3 rounded-xl bg-[#0B0B0F] border border-white/[0.06] p-3.5">
              <Smartphone className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed text-zinc-300">
                Open your browser menu (⋮ or address bar install icon) and select{' '}
                <strong className="text-white">Install KathaPlay</strong> or{' '}
                <strong className="text-white">Add to Home Screen</strong>.
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 text-sm font-medium transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
};
