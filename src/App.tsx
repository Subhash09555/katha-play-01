import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  addEpisodeToSeries,
  createGuestUserState,
  createPaymentOrder,
  createSeries,
  getAdConfig,
  getAdminStats,
  getAllSeries,
  getUserState,
  isEpisodeUnlocked,
  loginWithGoogle,
  logoutUser,
  resetPrototypeData,
  revokeVipForTesting,
  saveWatchProgress,
  toggleSavedSeries,
  unlockEpisodeViaAd,
  verifyPayment,
} from './services/api.js';
import { loadRazorpayScript } from './utils/razorpay';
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

function viewToPath(v: ViewState): string {
  if (v.kind === 'auth') return '/auth';
  if (v.kind === 'series') return `/series/${encodeURIComponent(v.seriesId)}`;
  if (v.kind === 'player') {
    return `/watch/${encodeURIComponent(v.seriesId)}/${encodeURIComponent(v.episodeId)}`;
  }
  if (v.tab === 'home') return '/';
  if (v.tab === 'library') return '/library';
  if (v.tab === 'vip') return '/vip';
  return '/panel';
}

function pathToView(pathname: string): ViewState {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/library') return { kind: 'tab', tab: 'library' };
  if (clean === '/vip') return { kind: 'tab', tab: 'vip' };
  if (clean === '/panel' || clean === '/admin') return { kind: 'tab', tab: 'admin' };
  if (clean === '/auth') return { kind: 'auth' };
  const watchMatch = clean.match(/^\/watch\/([^/]+)\/([^/]+)$/);
  if (watchMatch) {
    return {
      kind: 'player',
      seriesId: decodeURIComponent(watchMatch[1]),
      episodeId: decodeURIComponent(watchMatch[2]),
    };
  }
  const seriesMatch = clean.match(/^\/series\/([^/]+)$/);
  if (seriesMatch) {
    return { kind: 'series', seriesId: decodeURIComponent(seriesMatch[1]) };
  }
  const shortMatch = clean.match(/^\/s\/([^/]+)$/);
  if (shortMatch) {
    return { kind: 'series', seriesId: decodeURIComponent(shortMatch[1]) };
  }
  return { kind: 'tab', tab: 'home' };
}

export default function App() {
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [userState, setUserState] = useState<UserState | null>(null);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [adConfig, setAdConfig] = useState<AdConfig | null>(null);
  const [view, setView] = useState<ViewState>(() =>
    typeof window !== 'undefined' ? pathToView(window.location.pathname) : { kind: 'tab', tab: 'home' }
  );
  const historyDepthRef = useRef(0);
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

  // Push/replace in-app views to browser History API (prevents Android back swipe closing the PWA)
  const navigateTo = useCallback((nextView: ViewState, replace = false) => {
    setView(nextView);
    const nextPath = viewToPath(nextView);
    if (replace) {
      window.history.replaceState({ kpView: nextView }, '', nextPath);
    } else {
      window.history.pushState({ kpView: nextView }, '', nextPath);
      historyDepthRef.current += 1;
    }
    scrollTop();
  }, []);

  const navigateBack = useCallback(
    (fallback: ViewState) => {
      if (historyDepthRef.current > 0) {
        window.history.back();
      } else {
        navigateTo(fallback, true);
      }
    },
    [navigateTo]
  );

  const modalsOpenRef = useRef({ unlock: false, checkout: false, install: false });
  modalsOpenRef.current = {
    unlock: Boolean(unlockTarget),
    checkout: Boolean(checkoutTarget),
    install: Boolean(installModalOpen),
  };

  // Sync initial history entry ONCE on mount and handle Android system back swipe / popstate
  useEffect(() => {
    const initialView = pathToView(window.location.pathname);
    window.history.replaceState({ kpView: initialView }, '', viewToPath(initialView));

    const handlePopState = (event: PopStateEvent) => {
      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);

      // Dismiss any open overlay modal before changing screen
      if (modalsOpenRef.current.unlock) {
        setUnlockTarget(null);
        return;
      }
      if (modalsOpenRef.current.checkout) {
        setCheckoutTarget(null);
        return;
      }
      if (modalsOpenRef.current.install) {
        setInstallModalOpen(false);
        return;
      }

      const restored = event.state?.kpView as ViewState | undefined;
      if (restored && typeof restored === 'object' && 'kind' in restored) {
        setView(restored);
      } else {
        setView(pathToView(window.location.pathname));
      }
      scrollTop();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleNavigateTab = (tab: AppTab) => {
    if (tab === 'admin') {
      const role = userState?.role || 'user';
      if (role !== 'admin' && role !== 'editor') {
        showToast('Staff access required.');
        return;
      }
    }
    navigateTo({ kind: 'tab', tab });
  };

  const handleOpenSeries = (seriesId: string) => {
    navigateTo({ kind: 'series', seriesId });
  };

  const handleOpenAuth = () => {
    navigateTo({ kind: 'auth' });
  };

  const handleLogout = () => {
    logoutUser();
    setUserState(createGuestUserState());
    setPendingWatchTarget(null);
    if (view.kind === 'tab' && view.tab === 'admin') {
      navigateTo({ kind: 'tab', tab: 'home' }, true);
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
          navigateTo({ kind: 'player', seriesId: targetSeries.id, episodeId: targetEpisode.id }, true);
        } else {
          navigateTo({ kind: 'series', seriesId: targetSeries.id }, true);
          setUnlockTarget({ series: targetSeries, episode: targetEpisode });
        }
        return;
      }
    }

    navigateTo({ kind: 'tab', tab: 'home' }, true);
    showToast(`Welcome, ${authenticatedUser.name || 'Member'}!`);
  };

  const handleSelectEpisode = (series: Series, episode: Episode, replaceHistory = false) => {
    if (!userState) return;
    // Zero login gate on free / already-unlocked episodes — guests and members watch continuously
    if (isEpisodeUnlocked(userState, series.id, episode)) {
      navigateTo({ kind: 'player', seriesId: series.id, episodeId: episode.id }, replaceHistory);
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
          navigateTo({ kind: 'player', seriesId: targetSeries.id, episodeId: episode.id });
        }
      }
    } catch (err) {
      setUnlockTarget(null);
      showToast(err instanceof Error ? err.message : 'Unable to unlock episode right now.');
    }
  };

  const launchRazorpayCheckout = async (params: {
    type: 'vip_monthly' | 'series_pass';
    seriesId?: string;
    successMessage: string;
  }) => {
    setUnlockTarget(null);
    if (!userState?.isAuthenticated) {
      showToast(
        params.type === 'vip_monthly'
          ? 'Sign in to activate VIP Membership.'
          : 'Sign in to buy a Series Pass.'
      );
      navigateTo({ kind: 'auth' });
      return;
    }

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        showToast('Could not load Razorpay checkout. Please check your connection.');
        return;
      }

      const orderRes = await createPaymentOrder({
        type: params.type,
        seriesId: params.seriesId,
      });

      const rzp = new window.Razorpay({
        key: orderRes.keyId,
        amount: orderRes.order.amount,
        currency: orderRes.order.currency || 'INR',
        name: 'KathaPlay',
        description: orderRes.order.description,
        order_id: orderRes.order.id,
        prefill: {
          name: userState.name || '',
          email: userState.email || '',
        },
        theme: {
          color: '#F59E0B',
        },
        handler: async (response) => {
          try {
            const verified = await verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verified?.user) {
              setUserState({ ...verified.user, isAuthenticated: true });
            } else {
              const refreshed = await getUserState();
              setUserState(refreshed);
            }
            if (userState.role === 'admin') {
              getAdminStats()
                .then((s) => setAdminStats(s))
                .catch(() => {});
            }
            showToast(params.successMessage);
          } catch (err) {
            showToast(
              err instanceof Error
                ? err.message
                : 'Payment verification failed. Please contact support if charged.'
            );
          }
        },
        modal: {
          ondismiss: () => {
            showToast('Checkout cancelled.');
          },
        },
      });

      rzp.on('payment.failed', (resp) => {
        showToast(resp?.error?.description || 'Payment failed. Please try again.');
      });

      rzp.open();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start payment order.');
    }
  };

  const openVipCheckout = () => {
    void launchRazorpayCheckout({
      type: 'vip_monthly',
      successMessage: 'VIP Activated!',
    });
  };

  const openSeriesPassCheckout = (series: Series) => {
    void launchRazorpayCheckout({
      type: 'series_pass',
      seriesId: series.id,
      successMessage: 'Series Unlocked!',
    });
  };

  const handleConfirmPayment = async (target: CheckoutTarget) => {
    setCheckoutTarget(null);
    if (target.type === 'vip') {
      await launchRazorpayCheckout({
        type: 'vip_monthly',
        successMessage: 'VIP Activated!',
      });
    } else if (target.seriesId) {
      await launchRazorpayCheckout({
        type: 'series_pass',
        seriesId: target.seriesId,
        successMessage: 'Series Unlocked!',
      });
    }
  };

  const handleRevokeVipForTesting = async () => {
    const updatedUser = await revokeVipForTesting();
    setUserState(updatedUser);
    showToast('Switched back to Free tier for testing.');
  };

  const handleToggleSave = async (seriesId: string) => {
    if (!userState?.isAuthenticated) {
      showToast('Sign in to save series to your library.');
      navigateTo({ kind: 'auth' });
      return;
    }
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
    async (
      seriesId: string,
      episode: Episode,
      currentTime: number,
      duration: number,
      force = false
    ) => {
      const updated = await saveWatchProgress(seriesId, episode, currentTime, duration, force);
      if (force) {
        setUserState(updated);
      }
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
      ? seriesList.find(
          (s) =>
            s.id === view.seriesId ||
            (Boolean(s.slug) && s.slug?.toLowerCase() === view.seriesId.toLowerCase())
        ) || null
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
              navigateBack({ kind: 'tab', tab: 'home' });
            }}
          />
        ) : view.kind === 'player' && activeSeries && activeEpisode ? (
          <VideoPlayerScreen
            series={activeSeries}
            episode={activeEpisode}
            userState={userState}
            adConfig={adConfig}
            onBack={() =>
              navigateTo({ kind: 'series', seriesId: activeSeries.id }, true)
            }
            onSelectEpisode={(ep) => handleSelectEpisode(activeSeries, ep, true)}
            onSaveProgress={handleSaveProgress}
            onOpenAuth={handleOpenAuth}
          />
        ) : view.kind === 'series' && activeSeries ? (
          <SeriesDetailScreen
            series={activeSeries}
            userState={userState}
            adConfig={adConfig}
            onBack={() => navigateBack({ kind: 'tab', tab: 'home' })}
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
