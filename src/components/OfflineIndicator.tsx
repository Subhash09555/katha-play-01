import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 rounded-lg bg-[#1F1F29] border border-[#F59E0B]/40 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg"
      role="status"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
      <span>Offline mode — showing cached library data.</span>
    </div>
  );
};
