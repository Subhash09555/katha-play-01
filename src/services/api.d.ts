import type {
  AdConfig,
  AdminStats,
  AllowedEditorItem,
  CreateEpisodePayload,
  CreateSeriesPayload,
  DraftEpisode,
  Episode,
  EpisodeComment,
  ImageKitAuthResponse,
  MediaStatusResponse,
  PlaybackResponse,
  R2UploadUrlResponse,
  RazorpayOrderResponse,
  Series,
  ThumbnailUploadSignatureResponse,
  UserState,
  ViewsAnalyticsResponse,
} from '../types';

export function createGuestUserState(): UserState;
export function getAuthToken(): string;
export function setAuthToken(token: string): void;
export function logoutUser(): void;

export function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<{ token: string; user: UserState }>;

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserState }>;

export function loginWithGoogle(idToken: string): Promise<{ token: string; user: UserState }>;

export function getAllSeries(): Promise<Series[]>;
export function getSeriesById(seriesId: string): Promise<Series | null>;
export function getUserState(): Promise<UserState>;
export function isEpisodeUnlocked(userState: UserState, seriesId: string, episode: Episode | null): boolean;
export function getEpisodePlaybackUrl(episodeId: string): Promise<PlaybackResponse>;

export function getWatchHistory(): Promise<unknown[]>;
export function saveWatchProgress(
  seriesId: string,
  episode: Episode,
  currentTime: number,
  duration: number,
  force?: boolean
): Promise<UserState>;
export function toggleSavedSeries(seriesId: string): Promise<UserState>;

export function unlockEpisodeWithAd(
  episodeId: string
): Promise<{ ok: boolean; reason?: string; user: UserState }>;

export function createPaymentOrder(payload: {
  type: 'vip_monthly' | 'series_pass';
  seriesId?: string;
}): Promise<RazorpayOrderResponse>;

export function verifyPayment(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): Promise<{ ok: boolean; transactionId: string; status: string; user: UserState }>;

export function purchaseSeriesPass(seriesId: string, amount?: number): Promise<RazorpayOrderResponse>;
export function activateVipMembership(amount?: number): Promise<RazorpayOrderResponse>;
export function revokeVipForTesting(): Promise<UserState>;

export function getAdminStats(): Promise<AdminStats>;
export function createSeries(
  payload: CreateSeriesPayload
): Promise<{ series: Series; allSeries: Series[] }>;
export function updateSeries(
  seriesId: string,
  payload: {
    title?: string;
    tagline?: string;
    description?: string;
    posterUrl?: string;
    genres?: string[];
    passPrice?: number;
    dailyAdUnlockLimit?: number;
  }
): Promise<{ series: Series; allSeries: Series[] }>;
export function getAdminMediaStatus(): Promise<MediaStatusResponse>;
export function getDraftEpisodes(): Promise<DraftEpisode[]>;
export function updateEpisode(
  episodeId: string,
  payload: Record<string, unknown>
): Promise<{ episode: Episode; allSeries: Series[] }>;
export function getImageKitAuth(): Promise<ImageKitAuthResponse>;
export function uploadThumbnailToImageKit(file: File, folder?: string): Promise<string>;
export function requestThumbnailUploadSignature(
  folder?: string
): Promise<ThumbnailUploadSignatureResponse>;
export function uploadThumbnailImage(file: File, folder?: string): Promise<string>;
export function requestR2UploadUrl(payload: {
  seriesId: string;
  episodeNumber?: number;
  fileName: string;
  contentType?: string;
}): Promise<R2UploadUrlResponse>;
export function uploadVideoToR2(payload: {
  uploadUrl: string;
  file: File;
  contentType?: string;
  onProgress?: (percent: number) => void;
}): Promise<boolean>;
export function addEpisodeToSeries(
  payload: CreateEpisodePayload
): Promise<{ episode: Episode; series: Series | null; allSeries: Series[] }>;
export function resetPrototypeData(): Promise<{ series: Series[]; user: UserState }>;
export function deleteSeriesById(seriesId: string): Promise<Series[]>;
export function deleteEpisodeById(
  episodeId: string
): Promise<{ success: boolean; deletedId: string }>;
export function getAllowedEditors(): Promise<{
  superAdminEmail: string;
  editors: AllowedEditorItem[];
}>;
export function addAllowedEditor(email: string): Promise<{ editor: AllowedEditorItem }>;
export function removeAllowedEditor(email: string): Promise<{ ok: boolean; removedEmail: string }>;
export function getDeviceId(): string;
export function getAdConfig(): Promise<AdConfig | null>;
export function updateAdConfig(payload: Partial<AdConfig>): Promise<AdConfig | null>;
export function unlockEpisodeViaAd(
  episodeId: string
): Promise<{ unlocked: boolean; episodeId: string; expiresAt: string }>;
export function recordEpisodeView(
  episodeId: string
): Promise<{ counted: boolean; episodeId: string; views: number } | null>;
export function getViewsAnalytics(): Promise<ViewsAnalyticsResponse>;

export function getEpisodeComments(
  episodeId: string
): Promise<{ total: number; comments: EpisodeComment[] }>;
export function postEpisodeComment(
  episodeId: string,
  text: string
): Promise<{ comment: EpisodeComment }>;
export function toggleCommentLike(commentId: string): Promise<{ comment: EpisodeComment }>;
export function deleteComment(
  commentId: string
): Promise<{ success: boolean; deletedId: string }>;
export function toggleCommentPin(commentId: string): Promise<{ comment: EpisodeComment }>;
