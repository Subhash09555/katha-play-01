import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  activateVipMembership,
  addEpisodeToSeries,
  createGuestUserState,
  createSeries,
  getAdConfig,
  getAdminStats,
  getAllSeries,
  getUserState,
  isEpisodeUnlocked,
  loginWithGoogle,
  logoutUser,
  purchaseSeriesPass,
  resetPrototypeData,
  revokeVipForTesting,
  saveWatchProgress,
  toggleSavedSeries,
  unlockEpisodeViaAd,
} from './services/api.js';
import { completeGoogleRedirectIfPending } from './services/firebase';
import type {
  AdConfig,
  AdminStats,
  AppTab,
  CreateEpisodePayload,
  CreateSeriesPayload,
  Episode,
  Series,
  UserState,
} from './types';
import { usePWAInstall } from './hooks/usePWAInstall';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { HomeScreen } from './components/HomeScreen';
import { SeriesDetailScreen } from './components/SeriesDetailScreen';
import { VideoPlayerScreen } from './components/VideoPlayerScreen';
import { LibraryScreen } from './components/LibraryScreen';
import { VipScreen } from './components/VipScreen';
import { AdminScreen } from './components/AdminScreen';
import { AuthScreen } from './components/AuthScreen';
import { UnlockModal } from './components/UnlockModal';
import { CheckoutModal, type CheckoutTarget } from './components/CheckoutModal';
import { InstallModal } from './components/InstallModal';

type ViewState =
  | { kind: 'tab'; tab: AppTab }
  | { kind: 'auth' }
  | { kind: 'series'; seriesId: string }
  | { kind: 'player'; seriesId: string; episodeId: string };

export default function App() {
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [userState, setUserState] = useState<UserState | null>(null);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [adConfig, setAdConfig] = useState<AdConfig | null>(null);
  const [view, setView] = useState<ViewState>({ kind: 'tab', tab: 'home' });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [unlockTarget, setUnlockTarget] = useState<{
    series: Series;
    episode: Episode | null;
  } | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<CheckoutTarget | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingWatchTarget, setPendingWatchTarget] = useState<{
    seriesId: string;
    episodeId: string;
    label: string;
  } | null>(null);

  const pwa = usePWAInstall();

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const refreshData = useCallback(async () => {
    setLoadError(null);
    try {
      const [seriesData, userData, statsData, adCfg] = await Promise.all([
        getAllSeries(),
        getUserState(),
        getAdminStats(),
        getAdConfig(),
      ]);
      setSeriesList(seriesData);
      setUserState(userData);
      setAdminStats(statsData);
      if (adCfg) setAdConfig(adCfg);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to reach KathaPlay API server. Make sure the backend is running on localhost:5000.'
      );
      setUserState((prev) => prev || createGuestUserState());
      setAdminStats(
        (prev) =>
          prev || {
            totalSeries: 0,
            totalEpisodes: 0,
            freeEpisodes: 0,
            lockedEpisodes: 0,
            mockVipUsers: 0,
            mockRevenue: 0,
            adUnlocksToday: 0,
          }
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Complete Google Sign-In redirect flow (mobile / in-app browsers)
  useEffect(() => {
    completeGoogleRedirectIfPending().then(async (idToken) => {
      if (!idToken) return;
      try {
        const res = await loginWithGoogle(idToken);
        setUserState(res.user);
        showToast(`Welcome, ${res.user.name || 'Member'}!`);
        if (res.user.role === 'admin') {
          const stats = await getAdminStats();
          setAdminStats(stats);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
    });
  }, [showToast]);

  const scrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleNavigateTab = (tab: AppTab) => {
    if (tab === 'admin') {
      const role = userState?.role || 'user';
      if (role !== 'admin' && role !== 'editor') {
        showToast('Staff access required.');
        return;
      }
    }
    setView({ kind: 'tab', tab });
    scrollTop();
  };

  const handleOpenSeries = (seriesId: string) => {
    setView({ kind: 'series', seriesId });
    scrollTop();
  };

  const handleOpenAuth = () => {
    setView({ kind: 'auth' });
    scrollTop();
  };

  const handleLogout = () => {
    logoutUser();
    setUserState(createGuestUserState());
    setPendingWatchTarget(null);
    if (view.kind === 'tab' && view.tab === 'admin') {
      setView({ kind: 'tab', tab: 'home' });
    }
    showToast('Signed out.');
  };

  const handleAuthSuccess = async (authenticatedUser: UserState) => {
    setUserState(authenticatedUser);
    const updatedStats =
      authenticatedUser.role === 'admin' ? await getAdminStats() : adminStats;
    if (updatedStats) setAdminStats(updatedStats);

    if (pendingWatchTarget) {
      const target = pendingWatchTarget;
      setPendingWatchTarget(null);
      const targetSeries = seriesList.find((s) => s.id === target.seriesId);
      const targetEpisode = targetSeries?.episodes.find((ep) => ep.id === target.episodeId);

      if (targetSeries && targetEpisode) {
        if (isEpisodeUnlocked(authenticatedUser, targetSeries.id, targetEpisode)) {
          setView({ kind: 'player', seriesId: targetSeries.id, episodeId: targetEpisode.id });
        } else {
          setView({ kind: 'series', seriesId: targetSeries.id });
          setUnlockTarget({ series: targetSeries, episode: targetEpisode });
        }
        scrollTop();
        return;
      }
    }

    setView({ kind: 'tab', tab: 'home' });
    showToast(`Welcome, ${authenticatedUser.name || 'Member'}!`);
    scrollTop();
  };

  const handleSelectEpisode = (series: Series, episode: Episode) => {
    if (!userState) return;
    // Auth Gate on Watch + Smart Return
    if (!userState.isAuthenticated) {
      setPendingWatchTarget({
        seriesId: series.id,
        episodeId: episode.id,
        label: `${series.title} — Ep ${episode.episodeNumber}`,
      });
      setView({ kind: 'auth' });
      scrollTop();
      return;
    }

    if (isEpisodeUnlocked(userState, series.id, episode)) {
      setView({ kind: 'player', seriesId: series.id, episodeId: episode.id });
      scrollTop();
    } else {
      setUnlockTarget({ series, episode });
    }
  };

  const handleUnlockFullSeries = (series: Series) => {
    setUnlockTarget({ series, episode: null });
  };

  const handleWatchAdComplete = async (episode: Episode) => {
    const targetSeries = unlockTarget?.series;
    try {
      const res = await unlockEpisodeViaAd(episode.id);
      if (res.unlocked) {
        // Optimistically update local episode list so it plays immediately
        setSeriesList((prev) =>
          prev.map((s) =>
            s.id !== targetSeries?.id
              ? s
              : {
                  ...s,
                  episodes: s.episodes.map((ep) =>
                    ep.id === episode.id
                      ? { ...ep, unlockedViaAd: true, adUnlockExpiresAt: res.expiresAt }
                      : ep
                  ),
                }
          )
        );
        setUnlockTarget(null);
        if (targetSeries) {
          showToast(
            `Episode ${episode.episodeNumber} unlocked free for ${adConfig?.unlockDurationHours ?? 24}h.`
          );
          setView({ kind: 'player', seriesId: targetSeries.id, episodeId: episode.id });
          scrollTop();
        }
      }
    } catch (err) {
      setUnlockTarget(null);
      showToast(err instanceof Error ? err.message : 'Unable to unlock episode right now.');
    }
  };

  const openVipCheckout = () => {
    setUnlockTarget(null);
    setCheckoutTarget({
      type: 'vip',
      title: 'KathaPlay VIP Monthly',
      subtitle: 'All series unlocked · 100% Ad-Free · HD Vault',
      amount: 49,
    });
  };

  const openSeriesPassCheckout = (series: Series) => {
    setUnlockTarget(null);
    setCheckoutTarget({
      type: 'series',
      title: `${series.title} — Series Pass`,
      subtitle: `One-time unlock for all ${series.episodes.length} episodes`,
      amount: series.seriesPassPrice || 29,
      seriesId: series.id,
    });
  };

  const handleConfirmPayment = async (target: CheckoutTarget) => {
    try {
      if (target.type === 'vip') {
        await activateVipMembership(target.amount);
        showToast('Razorpay order created for VIP Membership. Complete checkout to activate.');
      } else if (target.seriesId) {
        await purchaseSeriesPass(target.seriesId, target.amount);
        showToast(`Razorpay order created for ${target.title}.`);
      }
      const [updatedUser, updatedStats] = await Promise.all([getUserState(), getAdminStats()]);
      setUserState(updatedUser);
      setAdminStats(updatedStats);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start payment order.');
    }
  };

  const handleRevokeVipForTesting = async () => {
    const updatedUser = await revokeVipForTesting();
    setUserState(updatedUser);
    showToast('Switched back to Free tier for testing.');
  };

  const handleToggleSave = async (seriesId: string) => {
    try {
      const updatedUser = await toggleSavedSeries(seriesId);
      setUserState(updatedUser);
      const saved = updatedUser.savedSeries.includes(seriesId);
      showToast(saved ? 'Added to My Library.' : 'Removed from My Library.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Please log in to save series.');
    }
  };

  const handleSaveProgress = useCallback(
    async (seriesId: string, episode: Episode, currentTime: number, duration: number) => {
      const updated = await saveWatchProgress(seriesId, episode, currentTime, duration);
      setUserState(updated);
    },
    []
  );

  const handleCreateSeries = async (payload: CreateSeriesPayload) => {
    const res = await createSeries(payload);
    setSeriesList(res.allSeries);
    const stats = await getAdminStats();
    setAdminStats(stats);
  };

  const handleAddEpisode = async (payload: CreateEpisodePayload) => {
    const res = await addEpisodeToSeries(payload);
    setSeriesList(res.allSeries);
    const stats = await getAdminStats();
    setAdminStats(stats);
  };

  const handleSeriesDeleted = async (updatedSeries: Series[]) => {
    setSeriesList(updatedSeries);
    const stats = await getAdminStats();
    setAdminStats(stats);
  };

  const handleResetDemoData = async () => {
    const res = await resetPrototypeData();
    setSeriesList(res.series);
    setUserState(res.user);
    const stats = await getAdminStats();
    setAdminStats(stats);
    setView({ kind: 'tab', tab: 'home' });
  };

  const handleInstallClick = async () => {
    if (pwa.isInstallable) {
      const outcome = await pwa.install();
      if (outcome === 'accepted') {
        showToast('KathaPlay installed to your home screen.');
        return;
      }
    }
    setInstallModalOpen(true);
  };

  const activeTab: AppTab = view.kind === 'tab' ? view.tab : 'home';
  const activeSeries =
    view.kind === 'series' || view.kind === 'player'
      ? seriesList.find((s) => s.id === view.seriesId) || null
      : null;
  const activeEpisode =
    view.kind === 'player' && activeSeries
      ? activeSeries.episodes.find((ep) => ep.id === view.episodeId) || null
      : null;

  return (
    <div className="min-h-dvh flex flex-col bg-[#0B0B0F] text-[#F5F5F7]">
      <Header
        activeTab={activeTab}
        onNavigate={handleNavigateTab}
        showInstallButton={pwa.showInstallButton}
        onInstallClick={handleInstallClick}
        userState={userState}
        onOpenAuth={handleOpenAuth}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 md:pb-12">
        {loadError && (
          <div
            className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200"
            role="alert"
          >
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => refreshData()}
              className="min-h-[34px] px-3.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-white whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}
        {loading || !userState || !adminStats ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-[340px] rounded-2xl bg-[#16161E]" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="aspect-[3/4] rounded-xl bg-[#16161E]" />
              ))}
            </div>
          </div>
        ) : view.kind === 'auth' ? (
          <AuthScreen
            returnLabel={pendingWatchTarget?.label}
            onSuccess={handleAuthSuccess}
            onBack={() => {
              setPendingWatchTarget(null);
              setView({ kind: 'tab', tab: 'home' });
            }}
          />
        ) : view.kind === 'player' && activeSeries && activeEpisode ? (
          <VideoPlayerScreen
            series={activeSeries}
            episode={activeEpisode}
            userState={userState}
            adConfig={adConfig}
            onBack={() => handleOpenSeries(activeSeries.id)}
            onSelectEpisode={(ep) => handleSelectEpisode(activeSeries, ep)}
            onSaveProgress={handleSaveProgress}
          />
        ) : view.kind === 'series' && activeSeries ? (
          <SeriesDetailScreen
            series={activeSeries}
            userState={userState}
            adConfig={adConfig}
            onBack={() => handleNavigateTab('home')}
            onToggleSave={handleToggleSave}
            onSelectEpisode={(ep) => handleSelectEpisode(activeSeries, ep)}
            onUnlockFullSeries={handleUnlockFullSeries}
            onSeriesUpdated={(updatedList) => {
              setSeriesList(updatedList);
              showToast('Series updated successfully.');
            }}
          />
        ) : view.kind === 'tab' && view.tab === 'library' ? (
          <LibraryScreen
            seriesList={seriesList}
            userState={userState}
            onOpenSeries={handleOpenSeries}
            onWatchEpisode={handleSelectEpisode}
          />
        ) : view.kind === 'tab' && view.tab === 'vip' ? (
          <VipScreen
            userState={userState}
            seriesList={seriesList}
            onPurchaseVip={openVipCheckout}
            onPurchaseSeriesPass={openSeriesPassCheckout}
            onRevokeVipForTesting={handleRevokeVipForTesting}
          />
        ) : view.kind === 'tab' && view.tab === 'admin' && (userState.role === 'admin' || userState.role === 'editor') ? (
          <AdminScreen
            userRole={userState.role}
            stats={adminStats}
            seriesList={seriesList}
            onCreateSeries={handleCreateSeries}
            onAddEpisode={handleAddEpisode}
            onSeriesDeleted={handleSeriesDeleted}
            onResetDemoData={handleResetDemoData}
            onOpenSeries={handleOpenSeries}
            onAdConfigUpdated={(cfg) => setAdConfig(cfg)}
          />
        ) : (
          <HomeScreen
            seriesList={seriesList}
            userState={userState}
            adConfig={adConfig}
            onOpenSeries={handleOpenSeries}
            onWatchEpisode={handleSelectEpisode}
            onOpenVip={() => handleNavigateTab('vip')}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-white/[0.06] py-6">
        <div className="max-w-6xl mx-auto px-6 flex items-center justify-between text-xs text-zinc-500">
          <span>KathaPlay — Hindi Manhwa &amp; Short-Drama Streaming</span>
          <span>Made for mobile &amp; desktop bingeing</span>
        </div>
      </footer>

      <BottomNav activeTab={activeTab} onNavigate={handleNavigateTab} />
      <OfflineIndicator />

      {/* Global Toast */}
      {toast && (
        <div
          className="fixed top-[68px] right-4 z-50 flex items-center gap-2 rounded-xl bg-[#1F1F29] border border-white/[0.12] px-4 py-2.5 text-xs font-medium text-white shadow-xl"
          role="status"
        >
          <CheckCircle2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Modals */}
      {userState && (
        <UnlockModal
          isOpen={Boolean(unlockTarget)}
          series={unlockTarget?.series || null}
          episode={unlockTarget?.episode || null}
          userState={userState}
          adConfig={adConfig}
          onClose={() => setUnlockTarget(null)}
          onWatchAdComplete={handleWatchAdComplete}
          onChooseVip={openVipCheckout}
          onChooseSeriesPass={openSeriesPassCheckout}
        />
      )}

      <CheckoutModal
        target={checkoutTarget}
        onClose={() => setCheckoutTarget(null)}
        onConfirmPayment={handleConfirmPayment}
      />

      <InstallModal
        isOpen={installModalOpen}
        isInstalled={pwa.isInstalled}
        isIOS={pwa.isIOS}
        isInstallable={pwa.isInstallable}
        onTriggerNativeInstall={async () => {
          const outcome = await pwa.install();
          if (outcome === 'accepted') {
            setInstallModalOpen(false);
            showToast('KathaPlay installed to your home screen.');
          }
        }}
        onClose={() => setInstallModalOpen(false)}
      />
    </div>
  );
}
