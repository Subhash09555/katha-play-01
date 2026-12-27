export type AccessType = 'free' | 'locked';
export type VideoSource = 'youtube' | 'r2' | 'motion';
export type MotionPreset = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'static';
export type AppTab = 'home' | 'library' | 'vip' | 'admin';
export type UserRole = 'user' | 'editor' | 'admin';
export type AdProvider = 'adsterra' | 'monetag' | 'adsense' | 'custom';

export interface CustomSponsorConfig {
  enabled: boolean;
  imageUrl: string;
  targetUrl: string;
  label: string;
}

export interface AdConfig {
  adsEnabled: boolean;
  provider: AdProvider;
  homeNativeCode: string;
  playerBannerCode: string;
  rewardedBannerCode: string;
  rewardedDirectLink: string;
  rewardedWaitSeconds: number;
  unlockDurationHours: number;
  customSponsor: CustomSponsorConfig;
  updatedAt?: string;
}

export interface BlurBoxItem {
  id: string;
  x: number; // % from left (0-100)
  y: number; // % from top (0-100)
  w: number; // % width (4-100)
  h: number; // % height (4-100)
  blurPx: number; // backdrop blur px (2-40)
}

export type LogoPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export interface LogoOverlayConfig {
  enabled: boolean;
  position: LogoPosition;
  size: number; // % of video width (6-24)
  opacity: number; // 0.1-1
}

export interface MotionSlide {
  imageUrl: string;
  duration: number;
  motion: MotionPreset;
  blurBoxes?: BlurBoxItem[];
}

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

export interface BlurBoxConfig {
  enabled: boolean;
  x: number; // % from left (0-100)
  y: number; // % from top (0-100)
  w: number; // % width (4-100)
  h: number; // % height (4-100)
  blurPx: number; // backdrop blur px (2-40)
}

export interface SubtitleStyleConfig {
  textColor: string;
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidth: number; // px (0-8)
  bgEnabled: boolean;
  bgColor: string;
  bgOpacity: number; // 0-100
  fontSize: number; // px (14-42)
  bottomPercent: number; // % from bottom (5-85)
}

export interface MotionData {
  audioUrl: string;
  cornerBlur: boolean;
  blurBox?: BlurBoxConfig;
  logoOverlay?: LogoOverlayConfig;
  subtitleStyle?: SubtitleStyleConfig;
  slides: MotionSlide[];
  subtitles: SubtitleCue[];
}

export interface Episode {
  id: string;
  seriesId: string;
  episodeNumber: number;
  title: string;
  duration: string;
  durationSeconds: number;
  views?: number;
  accessType: AccessType;
  videoSource: VideoSource;
  videoUrl: string;
  youtubeId: string;
  motionData?: MotionData;
  thumbnail: string;
  synopsis: string;
  unlockedViaAd?: boolean;
  adUnlockExpiresAt?: string | null;
}

export interface Series {
  id: string;
  slug?: string;
  title: string;
  hindiTagline: string;
  description: string;
  genres: string[];
  thumbnail: string;
  bannerImage: string;
  seriesPassPrice: number;
  dailyAdUnlockLimit?: number;
  rating: string;
  releaseYear: number;
  language: string;
  creator: string;
  isFeatured: boolean;
  totalViews?: number;
  episodes: Episode[];
}

export interface ViewsAnalyticsEpisode {
  id: string;
  episodeNumber: number;
  title: string;
  views: number;
  accessType: AccessType;
}

export interface ViewsAnalyticsSeries {
  id: string;
  title: string;
  slug: string;
  thumbnailUrl: string;
  totalViews: number;
  episodeCount: number;
  episodes: ViewsAnalyticsEpisode[];
}

export interface ViewsAnalyticsResponse {
  totalPlatformViews: number;
  totalUsers: number;
  series: ViewsAnalyticsSeries[];
}

export interface WatchProgressItem {
  seriesId: string;
  episodeId: string;
  episodeNumber: number;
  currentTime: number;
  duration: number;
  progressPercent: number;
  updatedAt: string;
}

export interface UserState {
  id?: string;
  name?: string;
  email?: string;
  avatar?: string;
  authProvider?: 'local' | 'google';
  role?: UserRole;
  isAuthenticated?: boolean;
  isVip: boolean;
  vipSince: string | null;
  vipExpiresAt?: string | null;
  unlockedSeries: string[];
  unlockedEpisodes: string[];
  savedSeries: string[];
  dailyAdUnlocksUsed?: number;
  dailyAdUnlocksRemaining: number;
  dailyAdResetDate: string;
  maxDailyAdUnlocks: number;
  watchHistory: Record<string, WatchProgressItem>;
}

export interface AdminStats {
  totalSeries: number;
  totalEpisodes: number;
  freeEpisodes: number;
  lockedEpisodes: number;
  activeVipUsers?: number;
  totalRevenue?: number;
  mockVipUsers: number;
  mockRevenue: number;
  adUnlocksToday: number;
}

export interface CreateSeriesPayload {
  title: string;
  description: string;
  thumbnail: string;
  genres: string[];
  seriesPassPrice: number;
  dailyAdUnlockLimit?: number;
  hindiTagline?: string;
}

export interface CreateEpisodePayload {
  seriesId: string;
  episodeNumber: number;
  title: string;
  duration?: string;
  durationSeconds?: number;
  accessType: AccessType;
  videoSource: VideoSource;
  sourceValue: string;
  r2ObjectKey?: string;
  motionData?: MotionData;
  thumbnailUrl?: string;
  synopsis?: string;
}

export interface PlaybackResponse {
  type: 'youtube' | 'r2' | 'motion';
  isFallback?: boolean;
  message?: string;
  videoId?: string;
  streamUrl?: string;
  motionData?: MotionData;
  expiresIn?: number;
  episodeId: string;
}

export interface MediaStatusResponse {
  r2Configured: boolean;
  imagekitConfigured: boolean;
}

export interface ThumbnailUploadSignatureResponse {
  provider: 'cloudinary' | 'imagekit';
  uploadUrl: string;
  folder: string;
  signature: string;
  cloudName?: string;
  apiKey?: string;
  timestamp?: number;
  publicKey?: string;
  urlEndpoint?: string;
  token?: string;
  expire?: number;
}

export interface R2UploadUrlResponse {
  uploadUrl: string;
  objectKey: string;
  expiresIn: number;
  contentType: string;
}

export interface RazorpayOrderResponse {
  keyId: string;
  order: {
    id: string;
    amount: number;
    currency: string;
    description: string;
  };
  transactionId: string;
}

export interface ImageKitAuthResponse {
  token: string;
  expire: number;
  signature: string;
}

export interface DraftEpisode extends Episode {
  seriesTitle: string;
  updatedAt: string;
  createdAt: string;
  isPublished?: boolean;
}

export interface AllowedEditorItem {
  id: string;
  email: string;
  addedByEmail: string;
  createdAt: string;
}

export interface EpisodeComment {
  id: string;
  episodeId: string;
  seriesId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  likesCount: number;
  likedByMe: boolean;
  isPinned: boolean;
  createdAt: string;
}
