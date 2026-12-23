import { extractApiErrorMessage } from '@/lib/error';
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
export const SOCKET_URL = API_BASE_URL.replace(/\/api$/, '');
const API_URL = API_BASE_URL;

// ISSUE-013: Custom error class for 401 responses to trigger auto-logout
export class UnauthorizedError extends Error {
  constructor(message: string = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

interface RequestOptions extends RequestInit {
  token?: string;
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  token?: string;
  [key: string]: unknown;
}

async function readErrorPayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return response.json().catch(() => null);
  }

  const text = await response.text().catch(() => '');
  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return { error: text.trim() };
  }
}

async function executeJsonRequest(endpoint: string, options: RequestOptions = {}): Promise<unknown> {
  const { token, ...fetchOptions } = options;
  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const hasRequestBody =
    fetchOptions.body !== undefined &&
    fetchOptions.body !== null &&
    method !== 'GET' &&
    method !== 'HEAD';

  const headers: Record<string, string> = {
    ...(fetchOptions.headers as Record<string, string>),
  };

  const hasHeader = (name: string) =>
    Object.keys(headers).some((headerName) => headerName.toLowerCase() === name.toLowerCase());

  // Avoid forcing JSON content-type on GET/HEAD requests because that triggers CORS preflight.
  if (hasRequestBody && !hasHeader('Content-Type')) {
    headers['Content-Type'] = 'application/json';
  }

  if (!hasHeader('Accept')) {
    headers.Accept = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const executeRequest = (requestHeaders: Record<string, string>) =>
    fetch(`${API_URL}${endpoint}`, {
      ...fetchOptions,
      credentials: 'include', // send & receive cookies for cross-origin session
      headers: requestHeaders,
    });

  const withoutAuthHeader = (requestHeaders: Record<string, string>) => {
    const sanitized = { ...requestHeaders };
    for (const headerName of Object.keys(sanitized)) {
      if (headerName.toLowerCase() === 'authorization') {
        delete sanitized[headerName];
      }
    }
    return sanitized;
  };

  let response = await executeRequest(headers);
  // If a stale local token triggers 401 but a fresh session cookie exists, retry once using cookie auth only.
  if (response.status === 401 && token) {
    response = await executeRequest(withoutAuthHeader(headers));
  }

  if (!response.ok) {
    const errorData = await readErrorPayload(response);
    const message = extractApiErrorMessage(errorData, `Request failed (${response.status})`);
    // ISSUE-013: Throw UnauthorizedError on 401 to trigger auto-logout
    if (response.status === 401) {
      throw new UnauthorizedError(message);
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return {};
  }

  return response.json();
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const json = await executeJsonRequest(endpoint, options) as ApiEnvelope<T>;
  // Extract data from the API response format { success: true, data: ... }
  return json.data !== undefined ? json.data : json as T;
}

async function requestEnvelope<T>(endpoint: string, options: RequestOptions = {}): Promise<ApiEnvelope<T>> {
  return executeJsonRequest(endpoint, options) as Promise<ApiEnvelope<T>>;
}

async function requestBlob(endpoint: string, options: RequestOptions = {}): Promise<Blob> {
  const { token, ...fetchOptions } = options;
  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const hasRequestBody =
    fetchOptions.body !== undefined &&
    fetchOptions.body !== null &&
    method !== 'GET' &&
    method !== 'HEAD';

  const headers: Record<string, string> = {
    ...(fetchOptions.headers as Record<string, string>),
  };

  const hasHeader = (name: string) =>
    Object.keys(headers).some((headerName) => headerName.toLowerCase() === name.toLowerCase());

  if (hasRequestBody && !hasHeader('Content-Type')) {
    headers['Content-Type'] = 'application/json';
  }

  if (!hasHeader('Accept')) {
    headers.Accept = 'application/octet-stream';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...fetchOptions,
    credentials: 'include',
    headers,
  });

  if (!response.ok) {
    const errorData = await readErrorPayload(response);
    const message = extractApiErrorMessage(errorData, `Request failed (${response.status})`);
    if (response.status === 401) {
      throw new UnauthorizedError(message);
    }
    throw new Error(message);
  }

  return response.blob();
}




export interface AuthProviders {
  google: boolean;
  devLogin: boolean;
}

export type GameCategory = 'multiplayer' | 'party' | 'solo' | 'esports';
export type GameAccent = 'red' | 'yellow' | 'green' | 'blue' | 'purple' | 'orange';

export interface CatalogGame {
  id: string;
  title: string;
  description: string;
  category: GameCategory;
  accent: GameAccent;
  players: string;
  hot: boolean;
  backendReady: boolean;
  rules: string[];
  plays: number;
  live: number;
}

export interface GameLeaderboardEntry {
  rank: number;
  user: {
    id: string;
    name: string;
    avatar: string | null;
  };
  totalScore: number;
  bestScore: number;
  sessions: number;
  lastPlayedAt: string | null;
  breakdown?: Record<string, number>;
}

export type GamesLeaderboardRange = 'all' | 'week' | 'month';

export interface GamesLeaderboardResponse {
  leaderboard: GameLeaderboardEntry[];
  game: string | null;
  range: GamesLeaderboardRange;
}

export type GameDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type TriviaDifficulty = GameDifficulty | 'EXPERT';
export type BrainTeaserDifficulty = 'EASY' | 'NORMAL' | 'HARD' | 'DEVIOUS' | 'BONUS';
export type CipherType = 'CAESAR' | 'VIGENERE' | 'ATBASH' | 'RAILFENCE' | 'SUBSTITUTION' | 'BASE64' | 'MORSE' | 'CUSTOM';
export type CipherDifficulty = GameDifficulty | 'INSANE';
export type GameRoomStatus = 'LOBBY' | 'COUNTDOWN' | 'RACING' | 'ACTIVE' | 'FINISHED' | 'ABORTED';

export interface GameParticipant {
  userId: string;
  name: string;
  avatar?: string | null;
  score?: number;
  pointsAwarded?: number;
  active?: boolean;
  ready?: boolean;
  wpm?: number;
  accuracy?: number;
  rank?: number | null;
  charsTyped?: number;
  finished?: boolean;
}

export interface TypeWarsPassage {
  id: string;
  text: string;
  category?: string | null;
  source?: string | null;
  difficulty: GameDifficulty;
  wordCount: number;
  active: boolean;
}

export interface TypeWarsRoom {
  code: string;
  status: GameRoomStatus;
  hostUserId: string;
  startedAt?: number | null;
  passage?: { id: string; text?: string; wordCount: number };
  participants: GameParticipant[];
}

export interface SmashKartParticipant {
  userId: string;
  name: string;
  avatar?: string | null;
  color: string;
  ready: boolean;
  active: boolean;
  rank: number | null;
  score: number;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  finished: boolean;
}

export interface SmashKartStanding {
  id: string;
  userId: string | null;
  name: string;
  color: string;
  isBot: boolean;
  rank: number;
  score: number;
  lapsCompleted: number;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  finished: boolean;
}

export interface SmashKartRoom {
  code: string;
  status: GameRoomStatus;
  hostUserId: string;
  maxPlayers: number;
  laps: number;
  fillBots: boolean;
  isPublic: boolean;
  startedAt: number | null;
  endedAt: number | null;
  rematchCode: string | null;
  participants: SmashKartParticipant[];
  standings: SmashKartStanding[];
}

export interface SmashKartLobby {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  laps: number;
  fillBots: boolean;
  createdAt: string;
}

export interface SmashKartHistoryEntry {
  code: string;
  rank: number | null;
  score: number;
  laps: number;
  fillBots: boolean;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  humanCount: number;
  endedAt: string | null;
}

export interface TriviaQuestionAdmin {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  difficulty: TriviaDifficulty;
  category?: string | null;
  floor: number;
  active: boolean;
}

export interface TriviaRoom {
  code: string;
  status: GameRoomStatus;
  hostUserId: string;
  totalFloors: number;
  currentFloor: number;
  participants: GameParticipant[];
}

export interface PuzzleRunPuzzle {
  id: string;
  order?: number;
  prompt: string;
  answer?: string;
  hints?: string[];
  basePoints: number;
  hintPenalty: number;
  difficulty: GameDifficulty;
  active?: boolean;
}

export interface PuzzleRunAttempt {
  puzzleId: string;
  solved: boolean;
  pointsAwarded: number;
  hintsUsed: number;
  attemptedAt?: string;
}

export interface BrainTeaser {
  id: string;
  prompt: string;
  answer?: string;
  explanation?: string | null;
  difficulty: BrainTeaserDifficulty;
  points?: number;
  active?: boolean;
}

export interface BrainTeaserAttempt {
  teaserId: string;
  submission?: string;
  correct: boolean;
  pointsAwarded: number;
  explanation?: string | null;
  submittedAt?: string;
}

export interface CipherChallenge {
  id: string;
  title: string;
  cipherType: CipherType;
  plaintext?: string;
  ciphertext: string;
  hints?: string[];
  hintCount?: number;
  basePoints: number;
  hintPenalty: number;
  timeLimitSeconds: number;
  difficulty: CipherDifficulty;
  activeFrom?: string | null;
  activeUntil?: string | null;
  active?: boolean;
}

export interface RiddleClue {
  id: string;
  title: string;
  prompt: string;
  answer?: string;
  hint?: string | null;
  difficulty: GameDifficulty;
  lockSeconds: number;
  basePoints: number;
  active: boolean;
}

export interface RiddleBundle {
  id: string;
  name: string;
  description?: string | null;
  active: boolean;
  clues?: Array<{ order: number; clue: RiddleClue }>;
}

export interface RiddleRoom {
  code: string;
  status: GameRoomStatus;
  hostUserId: string;
  bundleName: string;
  currentOrder: number;
  totalClues: number;
  members: GameParticipant[];
}

export interface ScribblPrompt {
  id: string;
  word: string;
  category?: string | null;
  difficulty: GameDifficulty;
  active: boolean;
}

export interface ScribblRoom {
  code: string;
  status: GameRoomStatus;
  hostUserId: string;
  roundCount: number;
  roundDurationSeconds: number;
  currentRound: number;
  drawerId?: string | null;
  drawerName?: string | null;
  members: GameParticipant[];
}

export type UserLevel = 'FOUNDATION' | 'DIPLOMA' | 'BSC' | 'BS';

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar?: string;
  bio?: string;
  phone?: string;
  course?: string;
  branch?: string;
  year?: string;
  level?: UserLevel | null;
  profileCompleted?: boolean;
  createdAt?: string;
  isSuperAdmin?: boolean;
  oauthProvider?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  twitterUrl?: string;
  websiteUrl?: string;
}

export interface UserListMeta {
  totalUsers: number;
  privilegedUsers: number;
  regularUsersTotal: number;
  regularUsersReturned: number;
  regularLimit: number | null;
  includeAll: boolean;
  hasMoreRegular: boolean;
}

export interface UserListResponse {
  users: User[];
  meta: UserListMeta;
}

export interface Settings {
  id: string;
  clubName: string;
  clubEmail: string;
  clubDescription: string;
  registrationOpen: boolean;
  maxEventsPerUser: number;
  teamLeadershipCount?: number;
  announcementsEnabled: boolean;
  showLeaderboard?: boolean;
  showAchievements?: boolean;
  show_tech_blogs?: boolean;
  hiringEnabled?: boolean;
  whatsappCommunityUrl?: string | null;
  competitionEnabled?: boolean;
  showNetwork?: boolean;
  mailingEnabled?: boolean;
  certificatesEnabled?: boolean;
  attendanceEnabled?: boolean;
  // Social Links
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  twitterUrl?: string | null;
  instagramUrl?: string | null;
  discordUrl?: string | null;
  // Email Template Customization
  emailWelcomeBody?: string;
  emailAnnouncementBody?: string;
  emailEventBody?: string;
  emailInterviewScheduledBody?: string;
  emailFooterText?: string;
  // Email Notification Controls
  emailWelcomeEnabled?: boolean;
  emailEventCreationEnabled?: boolean;
  emailRegistrationEnabled?: boolean;
  emailAnnouncementEnabled?: boolean;
  emailCertificateEnabled?: boolean;
  emailReminderEnabled?: boolean;
  emailInvitationEnabled?: boolean;
  emailTestingMode?: boolean;
  emailTestRecipients?: string | null;
  updatedAt: string;
}

export interface SecurityEnvStatus {
  attendanceJwtSecretConfigured: boolean;
  indexNowKeyConfigured: boolean;
  mode: 'settings-only';
  runtimeStatus: {
    nodeEnv: string;
    attendanceJwtSecretActive: boolean;
    indexNowKeyActive: boolean;
    legacyEnvDetected: {
      attendanceJwtSecret: boolean;
      indexNowKey: boolean;
    };
  };
  persistenceSupported?: boolean;
  runtimeOnlyMode?: boolean;
  runtimeOnlyApplied?: boolean;
  updatedAt: string | null;
}

export type HiringApplicationStatus = 'PENDING' | 'INTERVIEW_SCHEDULED' | 'SELECTED' | 'REJECTED';
export type HiringApplicationType = 'MEMBER' | 'CORE';
export type BsLevel = 'FOUNDATION' | 'DIPLOMA' | 'DEGREE';
export type TesseractHouse =
  | 'BANDIPUR' | 'CORBETT' | 'GIR' | 'KANHA' | 'KAZIRANGA' | 'NALLAMALA' | 'NAMDAPHA'
  | 'NILGIRI' | 'PICHAVARAM' | 'SARANDA' | 'SUNDARBANS' | 'WAYANAD' | 'NOT_ALLOTED';
export type TesseractRegion =
  | 'BENGALURU' | 'CHANDIGARH' | 'CHENNAI' | 'DELHI' | 'HYDERABAD' | 'KOLKATA'
  | 'LUCKNOW' | 'MUMBAI' | 'PATNA' | 'INTERNATIONAL' | 'NOT_ALLOTED';
export type HiringGender = 'MALE' | 'FEMALE' | 'PREFER_NOT_TO_SAY';
export type CoreInterest = 'YES' | 'MAYBE' | 'NO';
export type WeeklyHours = 'LT_7' | 'H_7_15' | 'GT_15';
export type CoreRole =
  | 'MANAGEMENT' | 'CONTENT_CREATOR' | 'GRAPHIC_DESIGNER' | 'TECHNICAL_WEBOPS'
  | 'MEMER' | 'PR_OUTREACH' | 'RESEARCH_SPONSORSHIP' | 'DOCUMENTATION' | 'STREAMER_SPEAKER'
  | 'GAME_WING' | 'ESCAPE_WING';
export type WingPosition = 'HEAD' | 'CO_HEAD' | 'EXECUTIVE' | 'VOLUNTEER' | 'ANY';

export interface HiringApplication {
  id: string;
  applicationType: HiringApplicationType;
  name: string;
  email: string;
  phone: string;
  house: TesseractHouse;
  bsLevel: BsLevel;
  crazyIdeas: string | null;
  userId: string | null;

  // Member-only
  gender: HiringGender | null;
  region: TesseractRegion | null;
  coreInterest: CoreInterest | null;

  // Core-only
  weeklyHours: WeeklyHours | null;
  rolesApplied: CoreRole[];
  positionPreference: WingPosition | null;
  hasExperience: boolean | null;
  experienceDesc: string | null;
  resumeUrl: string | null;
  confirmAccurate: boolean;

  status: HiringApplicationStatus;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; email: string; avatar?: string | null; role?: string } | null;
}

export interface HiringStats {
  total: number;
  byStatus: Partial<Record<HiringApplicationStatus, number>>;
  byType: Partial<Record<HiringApplicationType, number>>;
}

export type MemberSubmission = {
  applicationType: 'MEMBER';
  name: string;
  email: string;
  phone: string;
  house: TesseractHouse;
  bsLevel: BsLevel;
  gender: HiringGender;
  region: TesseractRegion;
  coreInterest: CoreInterest;
  crazyIdeas?: string | null;
};

export type CoreSubmission = {
  applicationType: 'CORE';
  name: string;
  email: string;
  phone: string;
  house: Exclude<TesseractHouse, 'NOT_ALLOTED'>;
  bsLevel: BsLevel;
  weeklyHours: WeeklyHours;
  rolesApplied: CoreRole[];
  positionPreference?: WingPosition | null;
  hasExperience: boolean;
  experienceDesc?: string | null;
  resumeUrl: string;
  crazyIdeas: string;
  confirmAccurate: true;
};

export type HiringSubmission = MemberSubmission | CoreSubmission;

export interface MyHiringApplications {
  member: HiringApplication | null;
  core: HiringApplication | null;
  whatsappCommunityUrl: string | null;
}

export interface SubmitHiringResponse {
  message: string;
  whatsappCommunityUrl?: string | null;
  application: {
    id: string;
    applicationType: HiringApplicationType;
    status: HiringApplicationStatus;
    coreInterest?: CoreInterest | null;
    rolesApplied?: CoreRole[];
    positionPreference?: WingPosition | null;
  };
}

export interface MailRecipient {
  id: string;
  name: string;
  email: string;
  role?: string;
}

export interface MailSendPayload {
  audience: 'all_users' | 'all_network' | 'specific';
  emails?: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  bodyType?: 'markdown' | 'html';
}

// Extended types for event details
export interface Speaker {
  name: string;
  role: string;
  bio?: string;
  image?: string;
}

export interface Resource {
  title: string;
  url: string;
  type?: 'pdf' | 'video' | 'link' | 'github' | 'slides' | 'other';
}

export interface FAQ {
  question: string;
  answer: string;
}

export type EventRegistrationFieldType =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'EMAIL'
  | 'PHONE'
  | 'URL';

export interface EventRegistrationField {
  id: string;
  label: string;
  type: EventRegistrationFieldType;
  required: boolean;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
}

export interface CompetitionRoundPreview {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  duration: number;
  status: 'DRAFT' | 'ACTIVE' | 'LOCKED' | 'JUDGING' | 'FINISHED';
  participantScope?: 'ALL' | 'SELECTED_TEAMS';
  leadersOnly?: boolean;
  allowedTeamIds?: string[];
  startedAt?: string;
  lockedAt?: string;
  remainingSeconds?: number | null;
  submissionCount?: number;
  hasSubmitted?: boolean;
  isEligible?: boolean;
  eligibilityReason?: string;
  createdAt: string;
  updatedAt: string;
}

const EVENT_REGISTRATION_FIELD_TYPES: readonly EventRegistrationFieldType[] = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'EMAIL',
  'PHONE',
  'URL',
];

const isEventRegistrationFieldType = (value: string): value is EventRegistrationFieldType =>
  EVENT_REGISTRATION_FIELD_TYPES.includes(value as EventRegistrationFieldType);

function normalizeEventRegistrationFields(input: unknown): EventRegistrationField[] | undefined {
  if (!Array.isArray(input)) return undefined;

  const usedIds = new Set<string>();
  const normalized: EventRegistrationField[] = [];

  input.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const raw = entry as Record<string, unknown>;

    const label = typeof raw.label === 'string' ? raw.label.trim() : '';
    if (!label) return;

    const rawId =
      (typeof raw.id === 'string' && raw.id.trim()) ||
      (typeof raw.key === 'string' && raw.key.trim()) ||
      `field_${index + 1}`;

    let id = rawId;
    while (usedIds.has(id)) {
      id = `${rawId}_${index + 1}`;
    }
    usedIds.add(id);

    const rawType = typeof raw.type === 'string' ? raw.type.toUpperCase() : 'TEXT';
    const type = isEventRegistrationFieldType(rawType) ? rawType : 'TEXT';

    const toOptionalNumber = (value: unknown): number | undefined =>
      typeof value === 'number' && Number.isFinite(value) ? value : undefined;

    normalized.push({
      id,
      label,
      type,
      required: Boolean(raw.required),
      placeholder: typeof raw.placeholder === 'string' ? raw.placeholder : undefined,
      minLength: toOptionalNumber(raw.minLength),
      maxLength: toOptionalNumber(raw.maxLength),
      min: toOptionalNumber(raw.min),
      max: toOptionalNumber(raw.max),
      pattern: typeof raw.pattern === 'string' ? raw.pattern : undefined,
    });
  });

  return normalized.length > 0 ? normalized : undefined;
}

function normalizeEventPayload(event: Event): Event {
  return {
    ...event,
    registrationFields: normalizeEventRegistrationFields(
      (event as Event & { registrationFields?: unknown }).registrationFields
    ),
  };
}

export interface RegistrationAdditionalFieldInput {
  fieldId: string;
  value: string;
}

export interface Event {
  id: string;
  title: string;
  slug: string; // URL-friendly version of title
  description: string;
  status: 'UPCOMING' | 'ONGOING' | 'PAST';
  startDate: string;
  endDate?: string;
  registrationStartDate?: string;
  registrationEndDate?: string;
  location?: string;
  venue?: string;
  eventType?: string;
  prerequisites?: string;
  capacity?: number;
  imageUrl?: string;
  createdBy: string;
  _count?: { registrations: number };
  // Extended event fields
  shortDescription?: string;
  agenda?: string;
  highlights?: string;
  learningOutcomes?: string;
  targetAudience?: string;
  speakers?: Speaker[];
  resources?: Resource[];
  faqs?: FAQ[];
  imageGallery?: string[];
  videoUrl?: string;
  registrationUrl?: string;
  tags?: string[];
  featured?: boolean;
  allowLateRegistration?: boolean;
  eventDays?: number;
  dayLabels?: string[];
  registrationFields?: EventRegistrationField[];
  // Team registration fields
  teamRegistration?: boolean;
  teamMinSize?: number;
  teamMaxSize?: number;
  isRegistered?: boolean;
  registrationStatus?: {
    status: 'open' | 'not_started' | 'closed' | 'full';
    canRegister: boolean;
    message: string;
  };
  spotsRemaining?: number | null;
  guests?: EventGuestSummary[];
  userInvitation?: EventInvitation | null;
}

export type RegistrationType = 'PARTICIPANT' | 'GUEST';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REVOKED' | 'EXPIRED';

export interface EventGuestSummary {
  name: string;
  designation: string;
  company: string;
  photo?: string | null;
  role: string;
  networkSlug?: string | null;
}

export interface EventInvitation {
  id: string;
  eventId: string;
  event?: Event;
  inviteeUserId?: string | null;
  inviteeEmail?: string | null;
  inviteeNameSnapshot?: string | null;
  inviteeDesignationSnapshot?: string | null;
  inviteeCompanySnapshot?: string | null;
  role: string;
  customMessage?: string | null;
  status: InvitationStatus;
  certificateEnabled: boolean;
  certificateType: CertType;
  invitedById: string;
  invitedBy?: {
    id: string;
    name: string;
    email: string;
  };
  inviteeUser?: {
    id: string;
    name: string;
    email: string;
    avatar?: string | null;
    role: string;
    networkProfile?: {
      id: string;
      fullName: string;
      designation: string;
      company: string;
      profilePhoto?: string | null;
      slug?: string | null;
      isPublic?: boolean;
      status?: NetworkStatus;
    } | null;
  } | null;
  invitedAt: string;
  respondedAt?: string | null;
  revokedAt?: string | null;
  emailSent: boolean;
  emailSentAt?: string | null;
  lastEmailResentAt?: string | null;
  registrationId?: string | null;
  registration?: {
    id: string;
    eventId: string;
    attended?: boolean;
    scannedAt?: string | null;
    manualOverride?: boolean;
    registrationType: RegistrationType;
    dayAttendances?: DayAttendance[];
  } | null;
  attendanceToken?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface Registration {
  id: string;
  userId: string;
  eventId: string;
  timestamp: string;
  attendanceToken?: string;
  attended?: boolean;
  scannedAt?: string;
  manualOverride?: boolean;
  customFieldResponses?: Array<{
    fieldId: string;
    label: string;
    value: string;
  }>;
  event: Event;
}

export interface EventAdminRegistration {
  id: string;
  userId: string;
  eventId: string;
  timestamp: string;
  registrationType: RegistrationType;
  customFieldResponses?: Array<{
    fieldId: string;
    label?: string;
    value: string;
  }>;
  invitation?: {
    id: string;
    role: string;
    status: Exclude<InvitationStatus, 'EXPIRED'>;
  } | null;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    avatar?: string | null;
    phone?: string;
    course?: string;
    branch?: string;
    year?: string;
  };
}

export interface EventRegistrationExportFilters {
  year?: string;
  branch?: string;
  course?: string;
  userRole?: string;
  registrationType?: RegistrationType;
  search?: string;
}

// Team registration types
export interface EventTeamMemberInfo {
  id: string;
  userId: string;
  role: 'LEADER' | 'MEMBER';
  joinedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
  };
}

export interface EventTeam {
  id: string;
  eventId: string;
  teamName: string;
  inviteCode?: string; // Only visible to leader
  leaderId: string;
  isLocked: boolean;
  createdAt: string;
  members: EventTeamMemberInfo[];
  isLeader?: boolean;
  isComplete?: boolean;
  isFull?: boolean;
  teamMinSize?: number;
  teamMaxSize?: number;
}

export interface EventTeamWithEvent extends EventTeam {
  event: { teamMinSize: number; teamMaxSize: number };
}

export interface Announcement {
  id: string;
  title: string;
  slug: string;
  body: string;
  shortDescription?: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  imageUrl?: string | null;
  imageGallery?: string[] | null;
  attachments?: { title: string; url: string; type?: string }[] | null;
  links?: { title: string; url: string }[] | null;
  tags?: string[];
  featured: boolean;
  pinned: boolean;
  expiresAt?: string | null;
  createdBy: string;
  createdAt: string;
  creator?: { id: string; name: string; avatar?: string };
}

export interface PollOptionResult {
  id: string;
  text: string;
  sortOrder: number;
  voteCount: number;
  percentage: number;
}

export interface PollCurrentVote {
  id: string;
  optionIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PollCurrentFeedback {
  id: string;
  message: string;
  createdAt: string;
  updatedAt: string;
}

export interface Poll {
  id: string;
  question: string;
  description?: string | null;
  slug: string;
  shareUrl: string;
  allowMultipleChoices: boolean;
  allowVoteChange: boolean;
  isAnonymous: boolean;
  isPublished: boolean;
  deadline?: string | null;
  createdAt: string;
  updatedAt: string;
  isClosed: boolean;
  totalVotes: number;
  totalFeedback: number;
  creator?: { id: string; name: string; email?: string; avatar?: string | null };
  options: PollOptionResult[];
  currentUserVote: PollCurrentVote | null;
  currentUserFeedback: PollCurrentFeedback | null;
}

export interface PollInput {
  question: string;
  description?: string | null;
  options: string[];
  allowMultipleChoices?: boolean;
  allowVoteChange?: boolean;
  isAnonymous?: boolean;
  deadline?: string | null;
  isPublished?: boolean;
}

export interface AdminPollListItem {
  id: string;
  question: string;
  slug: string;
  shareUrl: string;
  allowMultipleChoices: boolean;
  allowVoteChange: boolean;
  isAnonymous: boolean;
  isPublished: boolean;
  deadline?: string | null;
  createdAt: string;
  updatedAt: string;
  isClosed: boolean;
  totalVotes: number;
  totalFeedback: number;
  optionCount: number;
  creator: { id: string; name: string; email: string };
}

export interface AdminPollResponse {
  id: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatar?: string | null;
    role: string;
  };
  optionIds: string[];
  optionLabels: string[];
}

export interface AdminPollFeedbackEntry {
  id: string;
  message: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatar?: string | null;
    role: string;
  };
}

export interface AdminPollDetail extends Poll {
  creator: { id: string; name: string; email: string; avatar?: string | null };
  responses: AdminPollResponse[];
  feedback: AdminPollFeedbackEntry[];
}

export interface AdminPollListResponse {
  polls: AdminPollListItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  team: string;
  imageUrl: string;
  github?: string;
  linkedin?: string;
  twitter?: string;
  instagram?: string;
  order?: number;
  // New profile fields
  userId?: string;
  slug?: string;
  bio?: string;
  vision?: string;
  story?: string;
  expertise?: string;
  achievements?: string;
  website?: string;
  // Linked user data (merged from user)
  user?: {
    id: string;
    name: string;
    email: string;
    avatar?: string;
    bio?: string;
    githubUrl?: string;
    linkedinUrl?: string;
    twitterUrl?: string;
    websiteUrl?: string;
  };
  // Sync metadata
  _syncedFrom?: Record<string, 'user' | 'team'>;
}

export interface Achievement {
  id: string;
  title: string;
  slug: string;
  description: string;
  content?: string;
  shortDescription?: string;
  eventName?: string;
  achievedBy: string;
  date: string;
  imageUrl?: string;
  imageGallery?: string[];
  tags?: string[];
  featured?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Credit {
  id: string;
  title: string;
  description?: string;
  category: string;
  teamMemberId?: string;
  teamMember?: { id: string; name: string; slug?: string; imageUrl: string; role: string; team: string };
  order: number;
  createdAt: string;
}

export interface CompetitionRound {
  id: string;
  eventId: string;
  title: string;
  description?: string;
  duration: number;
  status: 'DRAFT' | 'ACTIVE' | 'LOCKED' | 'JUDGING' | 'FINISHED';
  participantScope?: 'ALL' | 'SELECTED_TEAMS';
  leadersOnly?: boolean;
  allowedTeamIds?: string[];
  isEligible?: boolean;
  eligibilityReason?: string;
  targetImageUrl?: string;
  startedAt?: string;
  lockedAt?: string;
  serverTime?: string;
  remainingSeconds?: number | null;
  submissionCount?: number;
  hasSubmitted?: boolean;
  myTeam?: { id: string; teamName: string; memberCount: number } | null;
  eventTitle?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CompetitionSubmission {
  id: string;
  roundId: string;
  teamId?: string;
  teamName?: string | null;
  userId: string;
  userName?: string;
  userEmail?: string;
  userAvatar?: string | null;
  code: string;
  submittedAt: string;
  isAutoSubmit: boolean;
  score?: number | null;
  rank?: number | null;
  adminNotes?: string | null;
}

export interface CompetitionMissingTeam {
  id: string;
  teamName: string;
  members: string[];
}

export interface CompetitionResult {
  id: string;
  rank: number | null;
  teamName: string;
  members: string[];
  score: number | null;
  submittedAt: string;
  elapsedSeconds?: number | null;
  isAutoSubmit: boolean;
  userName?: string;
}

export type CertType = 'PARTICIPATION' | 'COMPLETION' | 'WINNER' | 'SPEAKER';
export type CertificateTemplate = 'gold' | 'dark' | 'white' | 'emerald';
export type CompetitionGenerationStrategy = 'specific_round' | 'best_selected_rounds' | 'average_selected_rounds';
export type CertificateBulkSource = 'attendance' | 'competition' | 'generic';

export interface CompetitionResultsSummaryMember {
  userId: string;
  name: string;
  email: string;
  attended: boolean;
}

export interface CompetitionResultsSummarySubmission {
  submissionId: string;
  rank: number | null;
  score: number | null;
  submittedAt: string;
  teamId?: string;
  teamName?: string;
  members?: CompetitionResultsSummaryMember[];
  userId?: string;
  userName?: string;
  userEmail?: string;
  attended?: boolean;
}

export interface CompetitionResultsSummaryRound {
  roundId: string;
  title: string;
  submissions: CompetitionResultsSummarySubmission[];
}

export interface CompetitionResultsSummaryResponse {
  rounds: CompetitionResultsSummaryRound[];
}

export interface CertificateBulkRecipientInput {
  name: string;
  email: string;
  userId?: string | null;
  type?: CertType | null;
  position?: string | null;
  description?: string | null;
  template?: CertificateTemplate | null;
  domain?: string | null;
  teamName?: string | null;
}

export interface CertificateBulkGenerateInput {
  recipients: CertificateBulkRecipientInput[];
  eventId?: string | null;
  eventName?: string | null;
  type?: CertType | null;
  template?: CertificateTemplate;
  signatoryId?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  signatoryCustomImageUrl?: string | null;
  facultySignatoryId?: string | null;
  facultyName?: string | null;
  facultyTitle?: string | null;
  facultyCustomImageUrl?: string | null;
  description?: string | null;
  domain?: string | null;
  source?: CertificateBulkSource;
  generationStrategy?: CompetitionGenerationStrategy | null;
  selectedRoundIds?: string[];
  sendEmail?: boolean;
}

export interface CertificateBulkGenerateResponse {
  generated: number;
  failed: number;
  results: Array<{
    certId: string;
    pdfUrl: string;
    verifyUrl?: string;
    name: string;
    email: string;
    type?: CertType;
  }>;
  errors: Array<{
    name: string;
    email: string;
    reason: string;
  }>;
  emailsSent?: number;
  emailsFailed?: number;
}

export interface VerifiedCertificate {
  valid: true;
  certId: string;
  recipientName: string;
  eventName: string;
  type: CertType;
  position?: string | null;
  domain?: string | null;
  description?: string | null;
  template?: string;
  issuedAt: string;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  facultyName?: string | null;
  facultyTitle?: string | null;
  viewCount?: number;
  downloadUrl?: string | null;
  verifyUrl?: string;
  hasPdf?: boolean;
}

export interface InvalidCertificateResult {
  valid: false;
  reason: 'not_found' | 'revoked' | 'invalid_id' | 'rate_limited' | 'server_error';
  certId?: string;
  revokedReason?: string | null;
  revokedAt?: string | null;
  // Returned only when viewed by an authenticated ADMIN / PRESIDENT
  recipientName?: string;
  eventName?: string;
  type?: CertType;
  issuedAt?: string;
  adminView?: boolean;
}

export type CertificateVerificationResult = VerifiedCertificate | InvalidCertificateResult;

// Attendance types
export interface DayAttendance {
  dayNumber: number;
  attended: boolean;
  scannedAt: string | null;
  scannedBy?: string | null;
  manualOverride?: boolean;
}

export interface AttendanceQR {
  attendanceToken: string;
  attended: boolean;
  scannedAt: string | null;
  event: { title: string; startDate: string; endDate: string | null };
  eventDays?: number;
  dayLabels?: string[];
  dayAttendances?: DayAttendance[];
  daysAttended?: number;
  allDaysAttended?: boolean;
}

export interface AttendanceLiveData {
  total: number;
  attended: number;
  notAttended: number;
  attendanceRate: number;
  eventDays?: number;
  dayLabels?: string[];
  dayStats?: Array<{ dayNumber: number; count: number }>;
  recentScans: Array<{
    registrationId: string;
    userId: string;
    userName: string;
    userAvatar?: string | null;
    dayNumber?: number;
    scannedAt: string | null;
    manualOverride?: boolean;
  }>;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  eventId: string;
  timestamp: string;
  attended: boolean;
  scannedAt: string | null;
  manualOverride: boolean;
  attendanceToken: string | null;
  registrationType?: RegistrationType;
  invitation?: {
    role?: string | null;
  } | null;
  dayAttendances?: DayAttendance[];
  user: { id: string; name: string; email: string; avatar: string | null; branch: string | null; year: string | null };
}

export interface CertificateRecipient {
  registrationId: string;
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar: string | null;
  attended: boolean;
  scannedAt: string | null;
  manualOverride: boolean;
  dayAttendances?: DayAttendance[];
  daysAttended?: number;
  hasCertificate: boolean;
  certificateDbId: string | null;
  certificateId: string | null;
  certificateType: CertType | null;
  certificatePdfUrl: string | null;
  emailSent: boolean;
  emailSentAt: string | null;
}

export interface GuestCertificateRecipient {
  invitationId: string;
  userId: string;
  name: string;
  email: string;
  designation?: string | null;
  role: string;
  attended: boolean;
  certificateEnabled: boolean;
  certificateType: CertType;
  existingCertificateId?: string | null;
  certificateId?: string | null;
  emailSent?: boolean;
  emailSentAt?: string | null;
}

export interface AttendanceCertificateRecipientsResponse {
  recipients: CertificateRecipient[];
  participants: CertificateRecipient[];
  guests: GuestCertificateRecipient[];
  stats: {
    totalRegistered: number;
    totalAttended: number;
    alreadyCertified: number;
    eligibleRecipients?: number;
    guestCount?: number;
  };
  eventDays?: number;
  dayLabels?: string[];
}

export interface AttendanceSearchResult {
  registrationId: string;
  userName: string;
  userEmail: string;
  userAvatar: string | null;
  attended: boolean;
  scannedAt: string | null;
  manualOverride: boolean;
  registrationType?: RegistrationType;
}

export interface AttendanceHistoryEvent {
  id: string;
  scannedAt: string;
  eventDays?: number;
  dayLabels?: string[];
  dayAttendances?: DayAttendance[];
  daysAttended?: number;
  event: { id: string; title: string; slug: string; startDate: string; imageUrl: string | null };
}

// Network types
export type NetworkConnectionType =
  | 'GUEST_SPEAKER'
  | 'GMEET_SESSION'
  | 'EVENT_JUDGE'
  | 'MENTOR'
  | 'INDUSTRY_PARTNER'
  | 'ALUMNI'
  | 'OTHER';

export type NetworkStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

// Event participation entry - events the network member attended/hosted
export interface NetworkEvent {
  title: string;
  date: string;
  description?: string;
  type?: string; // 'GMeet Session', 'In-Person Talk', etc.
  link?: string;
}

export interface NetworkProfile {
  id: string;
  userId?: string;
  slug?: string;
  fullName: string;
  designation: string;
  company: string;
  industry: string;
  bio?: string;
  profilePhoto?: string;
  phone?: string;
  linkedinUsername?: string;
  twitterUsername?: string;
  githubUsername?: string;
  personalWebsite?: string;
  connectionType: NetworkConnectionType;
  connectionNote?: string;
  connectedSince?: number;
  // Alumni-specific fields
  passoutYear?: number;
  degree?: string;
  branch?: string;
  rollNumber?: string;
  achievements?: string;
  currentLocation?: string;
  // Rich profile content fields
  vision?: string;
  story?: string;
  expertise?: string;
  // Admin fields
  adminNotes?: string;
  events?: NetworkEvent[];
  isFeatured?: boolean;
  status: NetworkStatus;
  isPublic: boolean;
  displayOrder?: number;
  verifiedAt?: string;
  verifiedBy?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt?: string;
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

export interface NetworkProfileInput {
  fullName: string;
  designation: string;
  company: string;
  industry: string;
  bio?: string;
  vision?: string;
  story?: string;
  expertise?: string;
  profilePhoto?: string;
  phone?: string;
  linkedinUsername?: string;
  twitterUsername?: string;
  githubUsername?: string;
  personalWebsite?: string;
  connectionType: NetworkConnectionType;
  connectionNote?: string;
  connectedSince?: number;
  // Alumni-specific fields
  passoutYear?: number;
  degree?: string;
  branch?: string;
  rollNumber?: string;
  achievements?: string;
  currentLocation?: string;
}

export interface PendingNetworkUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  oauthProvider?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  timestamp: string;
  user: { id: string; name: string; email: string; avatar?: string | null };
}

export interface HomeEventPreview {
  id: string;
  title: string;
  slug: string;
  description: string;
  shortDescription?: string | null;
  status: 'UPCOMING' | 'ONGOING' | 'PAST';
  startDate: string;
  endDate?: string | null;
  registrationStartDate?: string | null;
  registrationEndDate?: string | null;
  location?: string | null;
  eventType?: string | null;
  capacity?: number | null;
  imageUrl?: string | null;
  registrationUrl?: string | null;
  registrationFields?: EventRegistrationField[] | null;
  _count?: { registrations: number };
}

export interface HomeAnnouncementPreview {
  id: string;
  title: string;
  slug?: string | null;
  body?: string | null;
  shortDescription?: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  createdAt: string;
  creator?: { id: string; name: string; avatar?: string | null } | null;
}

export interface HomeAchievementPreview {
  id: string;
  title: string;
  slug: string;
  description: string;
  shortDescription?: string | null;
  eventName?: string | null;
  achievedBy: string;
  imageUrl?: string | null;
  imageGallery?: string[] | null;
  date: string;
  featured?: boolean;
}

export interface HomeTeamPreview {
  id: string;
  name: string;
  role: string;
  slug?: string | null;
  imageUrl: string;
  github?: string | null;
  linkedin?: string | null;
  twitter?: string | null;
  instagram?: string | null;
}

export interface HomeNetworkPreview {
  id: string;
  slug?: string | null;
  fullName: string;
  designation: string;
  company: string;
  industry: string;
  profilePhoto?: string | null;
  linkedinUsername?: string | null;
  githubUsername?: string | null;
  personalWebsite?: string | null;
  connectionType: NetworkConnectionType;
  passoutYear?: number | null;
  branch?: string | null;
  isFeatured?: boolean;
}

export interface HomePageData {
  stats: {
    members: number;
    events: number;
    achievements: number;
  };
  settings: {
    clubDescription?: string | null;
    hiringEnabled?: boolean;
    showNetwork?: boolean;
  };
  upcomingEvents: HomeEventPreview[];
  latestAnnouncements: HomeAnnouncementPreview[];
  featuredAchievements: HomeAchievementPreview[];
  teamHighlights: HomeTeamPreview[];
  networkHighlights: HomeNetworkPreview[];
}

export interface Redirect {
  id: string;
  slug: string;
  destinationUrl: string;
  enabled: boolean;
  hits: number;
  lastUsedAt: string | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RedirectInput {
  slug: string;
  destinationUrl: string;
  note?: string | null;
  enabled?: boolean;
}

export const api = {
  // Auth
  getProviders: () => request<AuthProviders>('/auth/providers'),
  getGoogleOAuthUrl: () => `${API_BASE_URL}/auth/google`,
  getMe: (token: string) => request<User>('/auth/me', { token }),
  getMeWithToken: async (token?: string | null) => {
    const response = await requestEnvelope<User>('/auth/me', token ? { token } : {});
    return {
      user: response.data ?? null,
      token: typeof response.token === 'string' ? response.token : undefined,
    };
  },
  devLogin: (email: string, name?: string) =>
    request<{ token: string; user: User }>('/auth/dev-login', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    }),
  exchangeAuthCode: (code: string) =>
    request<{ token: string; intent?: string; network_type?: 'professional' | 'alumni' }>('/auth/exchange-code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
  
  // Events
  getEvents: async (status?: string) => {
    const params = status ? `?status=${status}` : '';
    const events = await request<Event[]>(`/events${params}`);
    return events.map((event) => normalizeEventPayload(event));
  },
  getEvent: async (id: string, token?: string) => normalizeEventPayload(await request<Event>(`/events/${id}`, token ? { token } : {})),
  createEvent: (data: Partial<Event>, token: string) => 
    request<Event>('/events', { method: 'POST', body: JSON.stringify(data), token }),
  updateEvent: (id: string, data: Partial<Event>, token: string) =>
    request<Event>(`/events/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  deleteEvent: (id: string, token: string) =>
    request(`/events/${id}`, { method: 'DELETE', token }),
  getEventRegistrations: (eventId: string, token: string) =>
    request<EventAdminRegistration[]>(`/events/${eventId}/registrations`, { token }),
  deleteEventRegistration: (eventId: string, registrationId: string, token: string) =>
    request(`/events/${eventId}/registrations/${registrationId}`, { method: 'DELETE', token }),
  exportEventRegistrations: async (
    eventId: string,
    token: string,
    options?: { format?: 'xlsx' | 'csv'; filters?: EventRegistrationExportFilters },
  ) => {
    const params = new URLSearchParams();
    if (options?.format) {
      params.set('format', options.format);
    }

    const filters = options?.filters;
    if (filters?.year) params.set('year', filters.year);
    if (filters?.branch) params.set('branch', filters.branch);
    if (filters?.course) params.set('course', filters.course);
    if (filters?.userRole) params.set('userRole', filters.userRole);
    if (filters?.registrationType) params.set('registrationType', filters.registrationType);
    if (filters?.search) params.set('search', filters.search);

    const queryString = params.toString();
    return requestBlob(
      `/events/${eventId}/registrations/export${queryString ? `?${queryString}` : ''}`,
      { token },
    );
  },
  
  // Registrations
  registerForEvent: (
    eventId: string,
    token: string,
    additionalFields?: RegistrationAdditionalFieldInput[]
  ) =>
    request<Registration>(`/registrations/events/${eventId}`, {
      method: 'POST',
      body: JSON.stringify({
        ...(additionalFields ? { additionalFields } : {}),
      }),
      token,
    }),
  cancelRegistration: (eventId: string, token: string) =>
    request(`/registrations/events/${eventId}`, { method: 'DELETE', token }),
  getMyRegistrations: (token: string) =>
    request<Registration[]>('/registrations/my', { token }),
  
  // Announcements
  getAnnouncements: (priority?: string, featured?: boolean) => {
    const params = new URLSearchParams();
    if (priority) params.set('priority', priority);
    if (featured) params.set('featured', 'true');
    const queryString = params.toString();
    return request<Announcement[]>(`/announcements${queryString ? `?${queryString}` : ''}`);
  },
  getAnnouncement: (idOrSlug: string) =>
    request<Announcement>(`/announcements/${idOrSlug}`),
  createAnnouncement: (data: Partial<Announcement>, token: string) =>
    request<Announcement>('/announcements', { method: 'POST', body: JSON.stringify(data), token }),
  updateAnnouncement: (id: string, data: Partial<Announcement>, token: string) =>
    request<Announcement>(`/announcements/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  deleteAnnouncement: (id: string, token: string) =>
    request(`/announcements/${id}`, { method: 'DELETE', token }),

  // Polls
  getPolls: (
    options?: { search?: string; includeClosed?: boolean; limit?: number; offset?: number },
    token?: string,
  ) => {
    const params = new URLSearchParams();
    if (options?.search) params.set('search', options.search);
    if (options?.includeClosed) params.set('includeClosed', 'true');
    if (options?.limit !== undefined) params.set('limit', String(options.limit));
    if (options?.offset !== undefined) params.set('offset', String(options.offset));
    const queryString = params.toString();
    return request<Poll[]>(`/polls${queryString ? `?${queryString}` : ''}`, token ? { token } : {});
  },
  getPoll: (idOrSlug: string, token?: string) =>
    request<Poll>(`/polls/${idOrSlug}`, token ? { token } : {}),
  createPoll: (data: PollInput, token: string) =>
    request<AdminPollDetail>('/polls', { method: 'POST', body: JSON.stringify(data), token }),
  updatePoll: (id: string, data: Partial<PollInput>, token: string) =>
    request<AdminPollDetail>(`/polls/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  setPollStatus: (id: string, action: 'close' | 'reopen', token: string) =>
    request<AdminPollDetail>(`/polls/${id}/status`, { method: 'PATCH', body: JSON.stringify({ action }), token }),
  deletePoll: (id: string, token: string) =>
    request<{ id: string }>(`/polls/${id}`, { method: 'DELETE', token }),
  voteOnPoll: (idOrSlug: string, optionIds: string[], token: string) =>
    request<Poll>(`/polls/${idOrSlug}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionIds }),
      token,
    }),
  submitPollFeedback: (idOrSlug: string, message: string, token: string) =>
    request<PollCurrentFeedback>(`/polls/${idOrSlug}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ message }),
      token,
    }),
  getAdminPolls: (
    token: string,
    filters?: {
      search?: string;
      status?: 'ALL' | 'OPEN' | 'CLOSED' | 'DRAFT';
      anonymity?: 'ALL' | 'ANONYMOUS' | 'NAMED';
      limit?: number;
      offset?: number;
    },
  ) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.anonymity) params.set('anonymity', filters.anonymity);
    if (filters?.limit !== undefined) params.set('limit', String(filters.limit));
    if (filters?.offset !== undefined) params.set('offset', String(filters.offset));
    const queryString = params.toString();
    return request<AdminPollListResponse>(`/polls/admin/public-view${queryString ? `?${queryString}` : ''}`, { token });
  },
  getAdminPollDetail: (id: string, token: string) =>
    request<AdminPollDetail>(`/polls/admin/public-view/${id}`, { token }),
  downloadPollExport: (id: string, token: string) =>
    requestBlob(`/polls/${id}/admin/export.xlsx`, { token }),
  
  // Team
  getTeam: (team?: string, options?: { compact?: boolean }) => {
    const params = new URLSearchParams();
    if (team) params.set('team', team);
    if (options?.compact) params.set('compact', 'true');
    const query = params.toString();
    return request<TeamMember[]>(`/team${query ? `?${query}` : ''}`);
  },
  getTeamMember: (id: string) =>
    request<TeamMember>(`/team/${id}`),
  getTeamMemberBySlug: (slug: string) =>
    request<TeamMember>(`/team/slug/${slug}`),
  createTeamMember: (data: Partial<TeamMember>, token: string) =>
    request<TeamMember>('/team', { method: 'POST', body: JSON.stringify(data), token }),
  updateTeamMember: (id: string, data: Partial<TeamMember>, token: string) =>
    request<TeamMember>(`/team/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  updateTeamMemberProfile: (id: string, data: { bio?: string; vision?: string; story?: string; expertise?: string; achievements?: string; website?: string; github?: string; linkedin?: string; twitter?: string; instagram?: string }, token: string) =>
    request<TeamMember>(`/team/${id}/profile`, { method: 'PUT', body: JSON.stringify(data), token }),
  linkTeamMemberToUser: (id: string, userId: string | null, token: string) =>
    request<TeamMember>(`/team/${id}/link-user`, { method: 'PATCH', body: JSON.stringify({ userId }), token }),
  getMyTeamProfile: (token: string) =>
    request<TeamMember | null>(`/team/me`, { token }),
  
  // User search (admin)
  searchUsers: async (query: string, token: string) => {
    const res = await request<
      Array<{ id: string; name: string; email: string; avatar?: string; role?: string }> |
      { data?: Array<{ id: string; name: string; email: string; avatar?: string; role?: string }> }
    >(
      `/users/search?q=${encodeURIComponent(query)}`,
      { token }
    );
    return { users: Array.isArray(res) ? res : (Array.isArray(res.data) ? res.data : []) };
  },

  deleteTeamMember: (id: string, token: string) =>
    request(`/team/${id}`, { method: 'DELETE', token }),
  
  // Achievements
  getAchievements: (options?: { year?: string; featured?: boolean; limit?: number; includeContent?: boolean }) => {
    const params = new URLSearchParams();
    if (options?.year) params.append('year', options.year);
    if (options?.featured) params.append('featured', 'true');
    if (options?.limit) params.append('limit', options.limit.toString());
    if (options?.includeContent) params.append('includeContent', 'true');
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<Achievement[]>(`/achievements${query}`);
  },
  getFeaturedAchievements: (limit?: number) => {
    const params = limit ? `?limit=${limit}` : '';
    return request<Achievement[]>(`/achievements/featured${params}`);
  },
  getAchievement: (idOrSlug: string) =>
    request<Achievement>(`/achievements/${idOrSlug}`),
  createAchievement: (data: Partial<Achievement>, token: string) =>
    request<Achievement>('/achievements', { method: 'POST', body: JSON.stringify(data), token }),
  updateAchievement: (id: string, data: Partial<Achievement>, token: string) =>
    request<Achievement>(`/achievements/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  deleteAchievement: (id: string, token: string) =>
    request(`/achievements/${id}`, { method: 'DELETE', token }),

  // Credits
  getCredits: (teamMemberId?: string) => {
    const params = new URLSearchParams();
    if (teamMemberId) params.set('teamMemberId', teamMemberId);
    const query = params.toString();
    return request<Credit[]>(`/credits${query ? `?${query}` : ''}`);
  },
  getCredit: (id: string) =>
    request<Credit>(`/credits/${id}`),
  createCredit: (data: Partial<Credit>, token: string) =>
    request<Credit>('/credits', { method: 'POST', body: JSON.stringify(data), token }),
  updateCredit: (id: string, data: Partial<Credit>, token: string) =>
    request<Credit>(`/credits/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  deleteCredit: (id: string, token: string) =>
    request(`/credits/${id}`, { method: 'DELETE', token }),
  reorderCredits: (credits: { id: string; order: number }[], token: string) =>
    request('/credits/reorder', { method: 'PATCH', body: JSON.stringify({ credits }), token }),

  // Games leaderboard (cross-game + per-game)
  getGamesLeaderboard: (options?: { game?: string; limit?: number; range?: GamesLeaderboardRange }) => {
    const params = new URLSearchParams();
    if (options?.game) params.append('game', options.game);
    if (options?.limit) params.append('limit', String(options.limit));
    if (options?.range) params.append('range', options.range);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<GamesLeaderboardResponse>(`/games/leaderboard${query}`);
  },
  getMyGameStats: (token: string) => request<{
    totalSessions: number;
    currentStreak: number;
    recentSessions: Array<{ gameId: string; score: number; durationSeconds: number | null; playedAt: string }>;
  }>('/users/me/game-stats', { token }),


  // Stats
  getPublicStats: () => request<{ members: number; events: number; achievements: number }>('/stats/public'),
  getHomePageData: () => request<HomePageData>('/stats/home'),
  getDashboardStats: (token: string) => request('/stats/dashboard', { token }),
  
  // Users (Admin)
  getUsers: (token: string, options?: { limit?: number; includeAll?: boolean }) => {
    const params = new URLSearchParams();
    if (typeof options?.limit === 'number') params.append('limit', String(options.limit));
    if (options?.includeAll) params.append('includeAll', 'true');
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<UserListResponse>(`/users${query}`, { token });
  },
  getUser: (id: string, token: string) => request<User>(`/users/${id}`, { token }),
  updateUser: (id: string, data: {
    name?: string;
    bio?: string;
    avatarUrl?: string;
    phone?: string;
    course?: string;
    branch?: string;
    year?: string;
    githubUrl?: string;
    linkedinUrl?: string;
    twitterUrl?: string;
    websiteUrl?: string;
    password?: string;
  }, token: string) =>
    request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data), token }),
  updateUserRole: (id: string, role: string, token: string) =>
    request(`/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }), token }),
  deleteUser: (id: string, token: string) =>
    request(`/users/${id}`, { method: 'DELETE', token }),
  
  // Settings
  getSettings: () => request<Settings>('/settings/public'),
  getAdminSettings: (token: string) => request<Settings>('/settings', { token }),
  updateSettings: (data: Partial<Settings>, token: string) =>
    request<Settings>('/settings', { method: 'PUT', body: JSON.stringify(data), token }),
  patchSetting: (key: string, value: boolean | string | number, token: string) =>
    request<Settings>(`/settings/${key}`, { method: 'PATCH', body: JSON.stringify({ value }), token }),
  updateEmailTemplates: (
    data: { emailWelcomeBody?: string; emailAnnouncementBody?: string; emailEventBody?: string; emailFooterText?: string },
    token: string,
  ) => request<Settings>('/settings/email-templates', { method: 'PATCH', body: JSON.stringify(data), token }),
  syncEventStatus: (token: string) =>
    request<{ toOngoing: number; toPastFromOngoing: number; toPastFromUpcoming: number }>(
      '/settings/event-status/sync-now',
      { method: 'POST', token },
    ),
  resetSettings: (token: string) =>
    request<Settings>('/settings/reset', { method: 'POST', token }),

  // Redirects (short links)
  resolveRedirect: (slug: string) =>
    request<{ destinationUrl: string }>(`/redirects/resolve/${encodeURIComponent(slug)}`),
  getRedirects: (token: string) =>
    request<Redirect[]>('/redirects', { token }),
  createRedirect: (data: RedirectInput, token: string) =>
    request<Redirect>('/redirects', { method: 'POST', body: JSON.stringify(data), token }),
  updateRedirect: (id: string, data: Partial<RedirectInput>, token: string) =>
    request<Redirect>(`/redirects/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteRedirect: (id: string, token: string) =>
    request<{ id: string }>(`/redirects/${id}`, { method: 'DELETE', token }),

  // Mail (admin)
  getMailRecipients: (search: string, type: 'users' | 'network', token: string) =>
    request<MailRecipient[]>(
      `/mail/recipients?search=${encodeURIComponent(search)}&type=${encodeURIComponent(type)}`,
      { token },
    ),
  sendMail: (payload: MailSendPayload, token: string) =>
    request<{ recipientCount: number; message?: string }>('/mail/send', {
      method: 'POST',
      body: JSON.stringify(payload),
      token,
    }),

  // Hiring (admin)
  getHiringApplications: async (
    params: {
      status?: HiringApplicationStatus;
      type?: HiringApplicationType | 'ALL';
      role?: CoreRole;
      search?: string;
      page?: number;
      limit?: number;
    },
    token: string,
  ) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.type && params.type !== 'ALL') qs.set('type', params.type);
    if (params.role) qs.set('role', params.role);
    if (params.search) qs.set('search', params.search);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    const envelope = await requestEnvelope<HiringApplication[]>(
      `/hiring/applications${query}`,
      { token },
    );
    const meta = (envelope.meta as { total?: number; page?: number; limit?: number; totalPages?: number; hasMore?: boolean } | undefined) ?? {};
    return {
      applications: Array.isArray(envelope.data) ? envelope.data : [],
      total: meta.total ?? 0,
      page: meta.page ?? 1,
      limit: meta.limit ?? 20,
      totalPages: meta.totalPages ?? 0,
      hasMore: meta.hasMore ?? false,
    };
  },
  getHiringApplication: (id: string, token: string) =>
    request<HiringApplication>(`/hiring/applications/${id}`, { token }),
  updateHiringStatus: (id: string, status: HiringApplicationStatus, token: string) =>
    request<{ message: string; application: HiringApplication }>(
      `/hiring/applications/${id}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }), token },
    ),
  deleteHiringApplication: (id: string, token: string) =>
    request<{ message: string }>(`/hiring/applications/${id}`, { method: 'DELETE', token }),
  getHiringStats: (token: string) =>
    request<HiringStats>('/hiring/stats', { token }),
  exportHiringApplications: (
    filters: { status?: HiringApplicationStatus; type?: HiringApplicationType | 'ALL'; role?: CoreRole } | undefined,
    token: string,
  ) => {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.type && filters.type !== 'ALL') qs.set('type', filters.type);
    if (filters?.role) qs.set('role', filters.role);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return requestBlob(`/hiring/export${query}`, { token });
  },

  // Users export
  exportUsersExcel: (token: string) =>
    requestBlob('/users/export', { token }),
  getSecurityEnvStatus: (token: string) =>
    request<SecurityEnvStatus>('/settings/security-env', { token }),
  updateSecurityEnvSettings: (
    data: { attendanceJwtSecret?: string | null; indexNowKey?: string | null },
    token: string,
  ) => request<SecurityEnvStatus>('/settings/security-env', { method: 'PATCH', body: JSON.stringify(data), token }),
  
  // Profile
  getProfile: (token: string) => request<{
    id: string;
    name: string;
    email: string;
    role: string;
    avatar?: string;
    bio?: string;
    phone?: string;
    course?: string;
    branch?: string;
    year?: string;
    level?: UserLevel | null;
    profileCompleted?: boolean;
    hasPassword?: boolean;
    oauthProvider?: string;
    githubUrl?: string;
    linkedinUrl?: string;
    twitterUrl?: string;
    websiteUrl?: string;
    createdAt: string;
    _count: { registrations: number; gameSessions: number };
  }>('/users/me', { token }),
  
  updateProfile: (data: {
    name?: string;
    bio?: string;
    avatarUrl?: string;
    phone?: string;
    course?: string;
    branch?: string;
    year?: string;
    level?: UserLevel | null;
    githubUrl?: string;
    linkedinUrl?: string;
    twitterUrl?: string;
    websiteUrl?: string;
  }, token: string) =>
    request<User>('/users/me', { method: 'PUT', body: JSON.stringify(data), token }),

  // Hiring (user)
  getMyHiringApplication: (token: string) =>
    request<MyHiringApplications>('/hiring/my-application', { token }),
  submitHiringApplication: (data: HiringSubmission, token?: string) =>
    request<SubmitHiringResponse>('/hiring/apply', {
      method: 'POST',
      body: JSON.stringify(data),
      token,
    }),

  // Network (public)
  getNetworkProfiles: (filters?: { industry?: string; connectionType?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.industry) params.append('industry', filters.industry);
    if (filters?.connectionType) params.append('connectionType', filters.connectionType);
    if (filters?.search) params.append('search', filters.search);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<{
      profiles: NetworkProfile[];
      filters: { industries: string[]; connectionTypes: NetworkConnectionType[] };
      total: number;
    }>(`/network${query}`);
  },
  getNetworkProfile: (idOrSlug: string) => request<NetworkProfile>(`/network/${idOrSlug}`),

  // Network (authenticated - NETWORK role user)
  joinNetwork: (token: string) =>
    request<{ success: boolean; message: string; newRole: string }>('/network/join', {
      method: 'POST',
      token,
    }),
  getMyNetworkProfile: (token: string) =>
    request<{ data: NetworkProfile | null; hasProfile: boolean }>('/network/profile/me', { token }),
  createNetworkProfile: (data: NetworkProfileInput, token: string) =>
    request<NetworkProfile>('/network/profile', {
      method: 'POST',
      body: JSON.stringify(data),
      token,
    }),
  updateNetworkProfile: (data: Partial<NetworkProfileInput>, token: string) =>
    request<NetworkProfile>('/network/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
      token,
    }),

  // Network (admin)
  getNetworkPending: (token: string) =>
    request<NetworkProfile[]>('/network/admin/pending', { token }),
  getNetworkAll: (token: string, status?: NetworkStatus) => {
    const params = status ? `?status=${status}` : '';
    return request<{
      profiles: NetworkProfile[];
      counts: { PENDING: number; VERIFIED: number; REJECTED: number };
      total: number;
    }>(`/network/admin/all${params}`, { token });
  },
  getNetworkPendingUsers: (token: string) =>
    request<{ users: PendingNetworkUser[]; total: number }>('/network/admin/pending-users', { token }),
  revertPendingNetworkUser: (userId: string, token: string) =>
    request<{ id: string; role: string; name: string; email: string }>(
      `/network/admin/pending-users/${userId}/revert`,
      { method: 'PATCH', token }
    ),
  deletePendingNetworkUser: (userId: string, token: string) =>
    request<{ message: string }>(`/network/admin/pending-users/${userId}`, {
      method: 'DELETE',
      token,
    }),
  verifyNetworkProfile: (id: string, token: string) =>
    request<NetworkProfile>(`/network/admin/${id}/verify`, { method: 'PATCH', token }),
  rejectNetworkProfile: (id: string, reason: string, token: string) =>
    request<NetworkProfile>(`/network/admin/${id}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
      token,
    }),
  updateNetworkProfileAdmin: (id: string, data: Partial<NetworkProfile>, token: string) =>
    request<NetworkProfile>(`/network/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
      token,
    }),
  deleteNetworkProfile: (id: string, token: string) =>
    request(`/network/admin/${id}`, { method: 'DELETE', token }),
  getNetworkStats: (token: string) =>
    request<{ totalVerified: number; totalPending: number; thisMonth: number }>(
      '/network/admin/stats',
      { token }
    ),

  // Audit Logs (admin)
  getAuditLogs: (token: string, filters?: {
    page?: number;
    limit?: number;
    entity?: string;
    action?: string;
    userId?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());
    if (filters?.entity) params.append('entity', filters.entity);
    if (filters?.action) params.append('action', filters.action);
    if (filters?.userId) params.append('userId', filters.userId);
    if (filters?.search) params.append('search', filters.search);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request<{
      logs: AuditLogEntry[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
      filters: { entities: string[]; actions: string[] };
    }>(`/audit-logs${query}`, { token });
  },

  // Signatories (admin)
  getActiveSignatories: (token: string) =>
    request<{ id: string; name: string; title: string; signatureUrl: string | null }[]>('/signatories/active', { token }),

  getSignatories: (token: string) =>
    request<{
      id: string; name: string; title: string; signatureUrl: string | null; isActive: boolean;
      _count: { certificatesAsPrimary: number; certificatesAsFaculty: number };
    }[]>('/signatories', { token }),

  createSignatory: (data: { name: string; title: string; signatureImageBase64?: string; signatureImageUrl?: string }, token: string) =>
    request<{ id: string; name: string; title: string; signatureUrl: string | null; isActive: boolean }>('/signatories', { method: 'POST', body: JSON.stringify(data), token }),

  updateSignatory: (id: string, data: { name?: string; title?: string; isActive?: boolean; signatureImageBase64?: string | null; signatureImageUrl?: string | null }, token: string) =>
    request<{ id: string; name: string; title: string; signatureUrl: string | null; isActive: boolean }>(`/signatories/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),

  deleteSignatory: (id: string, token: string) =>
    request<{ deactivated?: boolean; certCount?: number } | null>(`/signatories/${id}`, { method: 'DELETE', token }),

  // Upload image to Cloudinary (returns secure_url)
  uploadImage: async (file: File, token: string): Promise<string> => {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(`${API_BASE_URL}/upload/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
      credentials: 'include',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as { message?: string };
      throw new Error(err.message || 'Image upload failed');
    }
    const json = await res.json() as { data?: { url: string } };
    return json.data?.url ?? '';
  },

  // Certificates
  getCertificates: (token: string, params?: { page?: number; limit?: number; search?: string; type?: string; eventId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.type) qs.set('type', params.type);
    if (params?.eventId) qs.set('eventId', params.eventId);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ certificates: unknown[]; total: number; page: number; totalPages: number }>(`/certificates${query}`, { token });
  },
  generateCertificate: (data: Record<string, unknown>, token: string) =>
    request<{ certId: string; pdfUrl: string; downloadUrl: string; verifyUrl: string }>('/certificates/generate', { method: 'POST', body: JSON.stringify(data), token }),
  bulkGenerateCertificates: (data: CertificateBulkGenerateInput, token: string) =>
    request<CertificateBulkGenerateResponse>('/certificates/bulk', { method: 'POST', body: JSON.stringify(data), token }),
  downloadCertificate: (certId: string, token: string) =>
    request<{ url: string }>(`/certificates/download/${certId}`, { token }),
  getMyCertificates: (token: string, params?: { page?: number; limit?: number; type?: string; sort?: string }) => {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.type) qs.set('type', params.type);
    if (params?.sort) qs.set('sort', params.sort);
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ certificates: unknown[]; total: number; page: number; totalPages: number }>(`/certificates/mine${query}`, { token });
  },
  revokeCertificate: (certId: string, reason: string | undefined, token: string) =>
    request<{ certId: string }>(`/certificates/${certId}/revoke`, { method: 'PATCH', body: JSON.stringify({ reason }), token }),
  deleteCertificate: (certId: string, token: string) =>
    request<{ certId: string }>(`/certificates/${certId}`, { method: 'DELETE', token }),
  resendCertificateEmail: (certId: string, token: string) =>
    request<{ sent: boolean }>(`/certificates/${certId}/resend`, { method: 'POST', token }),
  verifyCertificate: async (certId: string, token?: string | null): Promise<CertificateVerificationResult> => {
    const normalizedId = certId.trim().replace(/\s+/g, '').toUpperCase();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const response = await fetch(`${API_URL}/certificates/verify/${encodeURIComponent(normalizedId)}`, {
        method: 'GET',
        credentials: 'include', // lets logged-in admins see revoked cert details
        headers,
      });

      const payload = await response.json().catch(() => null) as CertificateVerificationResult | null;
      if (payload && typeof payload === 'object' && 'valid' in payload) {
        return payload;
      }

      if (response.status === 429) {
        return { valid: false, reason: 'rate_limited' };
      }
      if (response.status === 404) {
        return { valid: false, reason: 'not_found' };
      }
      if (response.status === 400) {
        return { valid: false, reason: 'invalid_id' };
      }
      return { valid: false, reason: 'server_error' };
    } catch {
      return { valid: false, reason: 'server_error' };
    }
  },
  stampCertificate: async (formData: FormData, token: string): Promise<{
    certId: string;
    pdfUrl: string;
    downloadUrl: string;
    verifyUrl: string;
  }> => {
    const response = await fetch(`${API_URL}/certificates/stamp`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      body: formData,
    });

    const payload = await response.json().catch(() => null) as ApiEnvelope<{
      certId: string;
      pdfUrl: string;
      downloadUrl: string;
      verifyUrl: string;
    }> | null;

    if (!response.ok || !payload?.data) {
      const message = extractApiErrorMessage(payload, `Stamp upload failed (${response.status})`);
      throw new Error(message);
    }

    return payload.data;
  },

  // === Attendance ===
  getMyQR: (eventId: string, token: string) =>
    request<AttendanceQR>(`/attendance/my-qr/${eventId}`, { token }),
  scanAttendance: (qrToken: string, token: string, dayNumber: number, bypassWindow?: boolean) =>
    request<{ userId: string; userName: string; scannedAt: string; dayNumber: number }>('/attendance/scan', { method: 'POST', body: JSON.stringify({ token: qrToken, dayNumber, bypassWindow }), token }),
  scanAttendanceBatch: (scans: Array<{ token: string; scannedAtLocal: string; localId: string; dayNumber?: number }>, eventId: string, token: string, bypassWindow?: boolean) =>
    request<{ results: Array<{ localId: string; status: 'ok' | 'duplicate' | 'error'; name?: string; message?: string }> }>('/attendance/scan-batch', { method: 'POST', body: JSON.stringify({ scans, eventId, bypassWindow }), token }),
  manualCheckin: (registrationId: string, token: string, dayNumber = 1) =>
    request<{ registrationId: string; dayNumber: number }>('/attendance/manual-checkin', { method: 'POST', body: JSON.stringify({ registrationId, dayNumber }), token }),
  unmarkAttendance: (registrationId: string, token: string, dayNumber = 1) =>
    request<{ registrationId: string; dayNumber: number }>('/attendance/unmark', { method: 'PATCH', body: JSON.stringify({ registrationId, dayNumber }), token }),
  bulkUpdateAttendance: (registrationIds: string[], action: 'mark' | 'unmark', token: string, dayNumber = 1) =>
    request<{ updated: number }>('/attendance/bulk-update', { method: 'PATCH', body: JSON.stringify({ registrationIds, action, dayNumber }), token }),
  editAttendance: (registrationId: string, data: { scannedAt?: string; manualOverride?: boolean; dayNumber?: number }, token: string) =>
    request<{ registrationId: string }>(`/attendance/edit/${registrationId}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  regenerateAttendanceToken: (registrationId: string, token: string) =>
    request<{ attendanceToken: string }>(`/attendance/regenerate-token/${registrationId}`, { method: 'POST', token }),
  regenerateAttendanceTokensForEvent: (eventId: string, token: string) =>
    request<{ regenerated: number; total: number }>(`/attendance/regenerate-tokens/event/${eventId}`, { method: 'POST', token }),
  searchAttendance: (eventId: string, query: string, token: string, page?: number) =>
    request<{ results: AttendanceSearchResult[]; total: number; page: number; totalPages: number }>(`/attendance/search?eventId=${eventId}&q=${encodeURIComponent(query)}${page ? `&page=${page}` : ''}`, { token }),
  getAttendanceLive: (eventId: string, token: string) =>
    request<AttendanceLiveData>(`/attendance/live/${eventId}`, { token }),
  getAttendanceFull: (eventId: string, token: string) =>
    request<{ registrations: AttendanceRecord[]; eventDays?: number; dayLabels?: string[] }>(`/attendance/event/${eventId}/full`, { token }),
  exportAttendanceExcel: async (eventId: string, token: string, dayNumber?: number) => {
    const dayQuery = typeof dayNumber === 'number' ? `?dayNumber=${dayNumber}` : '';
    const res = await fetch(`${API_URL}/attendance/event/${eventId}/export${dayQuery}`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Export failed');
    // ISSUE-036: Add error handling for blob() parsing
    try {
      return await res.blob();
    } catch {
      throw new Error('Failed to parse export file');
    }
  },
  emailAbsentees: (eventId: string, subject: string, body: string, token: string, dayNumber?: number) =>
    request<{ emailed: number; sent?: number; dayNumber?: number }>(`/attendance/email-absentees/${eventId}`, { method: 'POST', body: JSON.stringify({ subject, body, dayNumber }), token }),
  getAttendanceCertRecipients: (eventId: string, token: string, minDays?: number, includeGuestNonAttendees?: boolean) => {
    const params = new URLSearchParams();
    if (typeof minDays === 'number') params.set('minDays', String(minDays));
    if (includeGuestNonAttendees) params.set('includeGuestNonAttendees', 'true');
    const query = params.toString();
    return request<AttendanceCertificateRecipientsResponse>(`/attendance/event/${eventId}/certificate-recipients${query ? `?${query}` : ''}`, { token });
  },
  getMyAttendanceHistory: (token: string) =>
    request<{ events: AttendanceHistoryEvent[] }>('/attendance/my-history', { token }),
  getAttendanceSummary: (eventId: string) =>
    request<{ total: number; attended: number; eventDays?: number; dayLabels?: string[]; daySummary?: Array<{ dayNumber: number; attended: number }> }>(`/attendance/event/${eventId}/summary`),
  backfillAttendanceTokens: (token: string) =>
    request<{ backfilled: number }>('/attendance/backfill-tokens', { method: 'POST', token }),

  // Invitations
  getMyInvitations: (token: string) =>
    request<EventInvitation[]>('/invitations/my', { token }),
  acceptInvitation: (id: string, token: string) =>
    request<{ invitation: EventInvitation; registration: { id: string; attendanceToken: string; eventId: string } }>(`/invitations/${id}/accept`, { method: 'POST', token }),
  declineInvitation: (id: string, token: string) =>
    request<EventInvitation>(`/invitations/${id}/decline`, { method: 'POST', token }),
  claimInvitation: (invitationToken: string, token: string) =>
    request<EventInvitation>('/invitations/claim', { method: 'POST', body: JSON.stringify({ token: invitationToken }), token }),
  searchInvitees: (
    query: string,
    eventId: string,
    token: string,
  ) => request<Array<{ userId: string; name: string; designation: string; company: string; photo?: string | null }>>(
    `/invitations/search-invitees?q=${encodeURIComponent(query)}&eventId=${encodeURIComponent(eventId)}`,
    { token },
  ),
  createInvitations: (
    data: {
      eventId: string;
      invitees: Array<{
        userId?: string;
        email?: string;
        role?: string;
        certificateEnabled?: boolean;
        certificateType?: CertType;
      }>;
      customMessage?: string;
    },
    token: string,
  ) => request<{ created: EventInvitation[]; skipped: Array<{ identifier: string; reason: string }> }>(
    '/invitations',
    { method: 'POST', body: JSON.stringify(data), token },
  ),
  getEventInvitations: (eventId: string, token: string) =>
    request<EventInvitation[]>(`/invitations/event/${eventId}`, { token }),
  updateInvitation: (
    id: string,
    data: Partial<Pick<EventInvitation, 'role' | 'customMessage' | 'certificateEnabled' | 'certificateType'>>,
    token: string,
  ) => request<EventInvitation>(`/invitations/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  revokeInvitation: (id: string, token: string) =>
    request(`/invitations/${id}`, { method: 'DELETE', token }),
  resendInvitationEmail: (id: string, token: string) =>
    request<EventInvitation>(`/invitations/${id}/resend`, { method: 'POST', token }),

  // ========================================
  // Team registration API
  // ========================================
  createTeam: (data: { eventId: string; teamName: string; customFieldResponses?: Record<string, unknown> }, token: string) =>
    request<{ team: EventTeam; event: { teamMinSize: number; teamMaxSize: number }; message: string }>('/teams/create', { method: 'POST', body: JSON.stringify(data), token }),

  joinTeam: (data: { inviteCode: string; customFieldResponses?: Record<string, unknown> }, token: string) =>
    request<{ team: EventTeam; event: { teamMinSize: number; teamMaxSize: number }; message: string }>('/teams/join', { method: 'POST', body: JSON.stringify(data), token }),

  getCompetitionRounds: (eventId: string, token?: string) =>
    request<{ rounds: CompetitionRoundPreview[] }>(`/games/competition/event/${eventId}`, { ...(token ? { token } : {}) }),

  // Public games
  getGames: () =>
    request<{ games: CatalogGame[] }>('/games'),
  getGame: (id: string) =>
    request<CatalogGame>(`/games/${id}`),
  createGameSession: (gameId: string, token: string, data?: { score?: number; durationSeconds?: number }) =>
    request<{
      session: {
        id: string;
        gameId: string;
        score: number;
        durationSeconds: number | null;
        createdAt: string;
      };
    }>(`/games/${gameId}/session`, {
      method: 'POST',
      body: JSON.stringify(data ?? {}),
      token,
    }),
  getGameLeaderboard: (gameId: string, limit = 10) =>
    request<{ leaderboard: GameLeaderboardEntry[] }>(`/games/${gameId}/leaderboard?limit=${limit}`),

  listSmashKartRooms: (token: string) =>
    request<{ rooms: SmashKartLobby[] }>('/games/smash-kart/rooms', { token }),
  getSmashKartHistory: (token: string) =>
    request<{ history: SmashKartHistoryEntry[] }>('/games/smash-kart/history', { token }),
  createSmashKartRoom: (
    token: string,
    data?: { maxPlayers?: number; laps?: number; fillBots?: boolean; isPublic?: boolean },
  ) =>
    request<{ code: string; room: SmashKartRoom }>('/games/smash-kart/rooms', {
      method: 'POST',
      body: JSON.stringify(data ?? {}),
      token,
    }),
  joinSmashKartRoom: (code: string, token: string) =>
    request<{ room: SmashKartRoom }>(`/games/smash-kart/rooms/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      token,
    }),
  getSmashKartRoom: (code: string, token: string) =>
    request<{ room: SmashKartRoom }>(`/games/smash-kart/rooms/${encodeURIComponent(code)}`, { token }),

  createTypeWarsRoom: (token: string, data?: { passageDifficulty?: GameDifficulty }) =>
    request<{ code: string; passage: { id: string; text: string; wordCount: number }; room: TypeWarsRoom }>('/games/type-wars/rooms', { method: 'POST', body: JSON.stringify(data ?? {}), token }),
  joinTypeWarsRoom: (code: string, token: string) =>
    request<{ room: TypeWarsRoom }>(`/games/type-wars/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', token }),
  getTypeWarsRoom: (code: string, token: string) =>
    request<{ room: TypeWarsRoom }>(`/games/type-wars/rooms/${encodeURIComponent(code)}`, { token }),
  getAdminTypeWarsPassages: (token: string, filters?: { search?: string; difficulty?: GameDifficulty; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.difficulty) params.set('difficulty', filters.difficulty);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ passages: TypeWarsPassage[]; total: number }>(`/admin/games/type-wars/passages${params.toString() ? `?${params}` : ''}`, { token });
  },
  createTypeWarsPassage: (token: string, data: Partial<TypeWarsPassage>) =>
    request<{ passage: TypeWarsPassage }>('/admin/games/type-wars/passages', { method: 'POST', body: JSON.stringify(data), token }),
  updateTypeWarsPassage: (id: string, token: string, data: Partial<TypeWarsPassage>) =>
    request<{ passage: TypeWarsPassage }>(`/admin/games/type-wars/passages/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteTypeWarsPassage: (id: string, token: string) =>
    request<void>(`/admin/games/type-wars/passages/${id}`, { method: 'DELETE', token }),
  bulkImportTypeWarsPassages: (token: string, passages: Array<Partial<TypeWarsPassage>>) =>
    request<{ passages: TypeWarsPassage[] }>('/admin/games/type-wars/passages/bulk', { method: 'POST', body: JSON.stringify({ passages }), token }),

  createTriviaRoom: (token: string, data?: { totalFloors?: number; difficulty?: TriviaDifficulty }) =>
    request<{ room: TriviaRoom }>('/games/trivia-tower/rooms', { method: 'POST', body: JSON.stringify(data ?? {}), token }),
  joinTriviaRoom: (code: string, token: string) =>
    request<{ room: TriviaRoom }>(`/games/trivia-tower/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', token }),
  getTriviaRoom: (code: string, token: string) =>
    request<{ room: TriviaRoom }>(`/games/trivia-tower/rooms/${encodeURIComponent(code)}`, { token }),
  getAdminTriviaQuestions: (token: string, filters?: { search?: string; difficulty?: TriviaDifficulty; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.difficulty) params.set('difficulty', filters.difficulty);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ questions: TriviaQuestionAdmin[]; total: number }>(`/admin/games/trivia-tower/questions${params.toString() ? `?${params}` : ''}`, { token });
  },
  createTriviaQuestion: (token: string, data: Partial<TriviaQuestionAdmin>) =>
    request<{ question: TriviaQuestionAdmin }>('/admin/games/trivia-tower/questions', { method: 'POST', body: JSON.stringify(data), token }),
  updateTriviaQuestion: (id: string, token: string, data: Partial<TriviaQuestionAdmin>) =>
    request<{ question: TriviaQuestionAdmin }>(`/admin/games/trivia-tower/questions/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteTriviaQuestion: (id: string, token: string) =>
    request<void>(`/admin/games/trivia-tower/questions/${id}`, { method: 'DELETE', token }),
  bulkImportTriviaQuestions: (token: string, questions: Array<Partial<TriviaQuestionAdmin>>) =>
    request<{ questions: TriviaQuestionAdmin[] }>('/admin/games/trivia-tower/questions/bulk', { method: 'POST', body: JSON.stringify({ questions }), token }),

  getPuzzleRunToday: (token: string) =>
    request<{ day: { id: string; date: string; puzzles: PuzzleRunPuzzle[] }; attempts: PuzzleRunAttempt[] }>('/games/puzzle-run/today', { token }),
  submitPuzzleRunAttempt: (puzzleId: string, token: string, data: { submission: string; hintsUsed: number }) =>
    request<{ attempt: PuzzleRunAttempt }>(`/games/puzzle-run/puzzle/${puzzleId}/attempt`, { method: 'POST', body: JSON.stringify(data), token }),
  completePuzzleRun: (token: string) =>
    request<{ totalScore: number; streakDays: number }>('/games/puzzle-run/complete', { method: 'POST', token }),
  getAdminPuzzleRunPuzzles: (token: string, filters?: { search?: string; difficulty?: GameDifficulty; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.difficulty) params.set('difficulty', filters.difficulty);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ puzzles: PuzzleRunPuzzle[]; total: number }>(`/admin/games/puzzle-run/puzzles${params.toString() ? `?${params}` : ''}`, { token });
  },
  getAdminPuzzleRunToday: (token: string) =>
    request<{ day: { id: string; date: string; puzzles: PuzzleRunPuzzle[] } | null }>('/admin/games/puzzle-run/days/today', { token }),
  createPuzzleRunPuzzle: (token: string, data: Partial<PuzzleRunPuzzle>) =>
    request<{ puzzle: PuzzleRunPuzzle }>('/admin/games/puzzle-run/puzzles', { method: 'POST', body: JSON.stringify(data), token }),
  updatePuzzleRunPuzzle: (id: string, token: string, data: Partial<PuzzleRunPuzzle>) =>
    request<{ puzzle: PuzzleRunPuzzle }>(`/admin/games/puzzle-run/puzzles/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deletePuzzleRunPuzzle: (id: string, token: string) =>
    request<void>(`/admin/games/puzzle-run/puzzles/${id}`, { method: 'DELETE', token }),
  regeneratePuzzleRunToday: (token: string) =>
    request<{ dayId: string }>('/admin/games/puzzle-run/days/today/regenerate', { method: 'POST', token }),

  getBrainTeasersToday: (token: string) =>
    request<{ day: { id: string; date: string; teasers: BrainTeaser[] }; attempts: BrainTeaserAttempt[] }>('/games/brain-teasers/today', { token }),
  submitBrainTeaser: (teaserId: string, token: string, submission: string) =>
    request<{ attempt: BrainTeaserAttempt }>(`/games/brain-teasers/${teaserId}/submit`, { method: 'POST', body: JSON.stringify({ submission }), token }),
  getAdminBrainTeasers: (token: string, filters?: { search?: string; difficulty?: BrainTeaserDifficulty; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.difficulty) params.set('difficulty', filters.difficulty);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ teasers: BrainTeaser[]; total: number }>(`/admin/games/brain-teasers/teasers${params.toString() ? `?${params}` : ''}`, { token });
  },
  getAdminBrainTeasersToday: (token: string) =>
    request<{ day: { id: string; date: string; entries: Array<{ difficulty: BrainTeaserDifficulty; teaser: BrainTeaser }> } | null }>('/admin/games/brain-teasers/days/today', { token }),
  createBrainTeaser: (token: string, data: Partial<BrainTeaser>) =>
    request<{ teaser: BrainTeaser }>('/admin/games/brain-teasers/teasers', { method: 'POST', body: JSON.stringify(data), token }),
  updateBrainTeaser: (id: string, token: string, data: Partial<BrainTeaser>) =>
    request<{ teaser: BrainTeaser }>(`/admin/games/brain-teasers/teasers/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteBrainTeaser: (id: string, token: string) =>
    request<void>(`/admin/games/brain-teasers/teasers/${id}`, { method: 'DELETE', token }),
  regenerateBrainTeasersToday: (token: string) =>
    request<{ dayId: string }>('/admin/games/brain-teasers/days/today/regenerate', { method: 'POST', token }),

  getActiveCipher: (token: string) =>
    request<{ cipher: CipherChallenge; attempt: { startedAt: string; submittedAt: string | null; hintsUsed: number; solved: boolean; pointsAwarded: number; durationSeconds: number | null } | null }>('/games/cipher-lab/active', { token }),
  startCipherAttempt: (token: string) =>
    request<{ attempt: { startedAt: string; hintsUsed: number; submittedAt: string | null } }>('/games/cipher-lab/start', { method: 'POST', token }),
  revealCipherHint: (token: string, index: number) =>
    request<{ hint: string; hintsUsed: number }>('/games/cipher-lab/hint', { method: 'POST', body: JSON.stringify({ index }), token }),
  submitCipherAnswer: (token: string, submission: string) =>
    request<{ solved: boolean; pointsAwarded: number; durationSeconds: number; timedOut?: boolean }>('/games/cipher-lab/submit', { method: 'POST', body: JSON.stringify({ submission }), token }),
  getAdminCipherChallenges: (token: string, filters?: { search?: string; cipherType?: CipherType; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.cipherType) params.set('cipherType', filters.cipherType);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ challenges: CipherChallenge[]; total: number }>(`/admin/games/cipher-lab/challenges${params.toString() ? `?${params}` : ''}`, { token });
  },
  previewCipher: (token: string, data: { cipherType: CipherType; plaintext: string; key?: string | null }) =>
    request<{ ciphertext: string }>('/admin/games/cipher-lab/preview', { method: 'POST', body: JSON.stringify(data), token }),
  createCipherChallenge: (token: string, data: Partial<CipherChallenge> & { key?: string | null }) =>
    request<{ challenge: CipherChallenge }>('/admin/games/cipher-lab/challenges', { method: 'POST', body: JSON.stringify(data), token }),
  updateCipherChallenge: (id: string, token: string, data: Partial<CipherChallenge> & { key?: string | null }) =>
    request<{ challenge: CipherChallenge }>(`/admin/games/cipher-lab/challenges/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteCipherChallenge: (id: string, token: string) =>
    request<void>(`/admin/games/cipher-lab/challenges/${id}`, { method: 'DELETE', token }),

  createRiddleRoom: (token: string, data?: { bundleId?: string }) =>
    request<{ room: RiddleRoom }>('/games/riddle-room/rooms', { method: 'POST', body: JSON.stringify(data ?? {}), token }),
  joinRiddleRoom: (code: string, token: string) =>
    request<{ room: RiddleRoom }>(`/games/riddle-room/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', token }),
  getRiddleRoom: (code: string, token: string) =>
    request<{ room: RiddleRoom; currentClue: RiddleClue | null }>(`/games/riddle-room/rooms/${encodeURIComponent(code)}`, { token }),
  getAdminRiddleClues: (token: string, filters?: { search?: string; difficulty?: GameDifficulty; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.difficulty) params.set('difficulty', filters.difficulty);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ clues: RiddleClue[]; total: number }>(`/admin/games/riddle-room/clues${params.toString() ? `?${params}` : ''}`, { token });
  },
  getAdminRiddleBundles: (token: string) =>
    request<{ bundles: RiddleBundle[] }>('/admin/games/riddle-room/bundles', { token }),
  createRiddleClue: (token: string, data: Partial<RiddleClue>) =>
    request<{ clue: RiddleClue }>('/admin/games/riddle-room/clues', { method: 'POST', body: JSON.stringify(data), token }),
  updateRiddleClue: (id: string, token: string, data: Partial<RiddleClue>) =>
    request<{ clue: RiddleClue }>(`/admin/games/riddle-room/clues/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteRiddleClue: (id: string, token: string) =>
    request<void>(`/admin/games/riddle-room/clues/${id}`, { method: 'DELETE', token }),
  createRiddleBundle: (token: string, data: Partial<RiddleBundle> & { clueIds?: string[] }) =>
    request<{ bundle: RiddleBundle }>('/admin/games/riddle-room/bundles', { method: 'POST', body: JSON.stringify(data), token }),
  updateRiddleBundle: (id: string, token: string, data: Partial<RiddleBundle> & { clueIds?: string[] }) =>
    request<{ bundle: RiddleBundle }>(`/admin/games/riddle-room/bundles/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteRiddleBundle: (id: string, token: string) =>
    request<void>(`/admin/games/riddle-room/bundles/${id}`, { method: 'DELETE', token }),

  createScribblRoom: (token: string, data?: { roundCount?: number; roundDurationSeconds?: number }) =>
    request<{ room: ScribblRoom }>('/games/scribbl/rooms', { method: 'POST', body: JSON.stringify(data ?? {}), token }),
  joinScribblRoom: (code: string, token: string) =>
    request<{ room: ScribblRoom }>(`/games/scribbl/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', token }),
  getScribblRoom: (code: string, token: string) =>
    request<{ room: ScribblRoom }>(`/games/scribbl/rooms/${encodeURIComponent(code)}`, { token }),
  getAdminScribblPrompts: (token: string, filters?: { search?: string; difficulty?: GameDifficulty; active?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.difficulty) params.set('difficulty', filters.difficulty);
    if (filters?.active !== undefined) params.set('active', String(filters.active));
    return request<{ prompts: ScribblPrompt[]; total: number }>(`/admin/games/scribbl/prompts${params.toString() ? `?${params}` : ''}`, { token });
  },
  createScribblPrompt: (token: string, data: Partial<ScribblPrompt>) =>
    request<{ prompt: ScribblPrompt }>('/admin/games/scribbl/prompts', { method: 'POST', body: JSON.stringify(data), token }),
  updateScribblPrompt: (id: string, token: string, data: Partial<ScribblPrompt>) =>
    request<{ prompt: ScribblPrompt }>(`/admin/games/scribbl/prompts/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  deleteScribblPrompt: (id: string, token: string) =>
    request<void>(`/admin/games/scribbl/prompts/${id}`, { method: 'DELETE', token }),
  bulkImportScribblPrompts: (token: string, data: { words: string[]; category?: string; difficulty?: GameDifficulty }) =>
    request<{ count: number }>('/admin/games/scribbl/prompts/bulk', { method: 'POST', body: JSON.stringify(data), token }),

  getMyTeam: async (eventId: string, token: string): Promise<EventTeam | null> => {
    try {
      return await request<EventTeam>(`/teams/my-team/${eventId}`, { token });
    } catch (err) {
      // 404 means no team — return null. Bubble everything else so the UI can
      // distinguish "no team" from "server unreachable" / "auth expired".
      if (err instanceof Error && /404|not.?found|no team/i.test(err.message)) return null;
      throw err;
    }
  },

  toggleTeamLock: (teamId: string, token: string) =>
    request<{ isLocked: boolean }>(`/teams/${teamId}/lock`, { method: 'PATCH', token }),

  removeTeamMember: (teamId: string, userId: string, token: string) =>
    request<{ message: string }>(`/teams/${teamId}/members/${userId}`, { method: 'DELETE', token }),

  leaveTeam: (teamId: string, token: string) =>
    request<{ message: string }>(`/teams/${teamId}/leave`, { method: 'POST', token }),

  transferLeadership: (teamId: string, newLeaderId: string, token: string) =>
    request<{ message: string }>(`/teams/${teamId}/transfer-leadership`, { method: 'POST', body: JSON.stringify({ newLeaderId }), token }),

  dissolveTeam: (teamId: string, token: string) =>
    request<{ message: string }>(`/teams/${teamId}/dissolve`, { method: 'DELETE', token }),

  // Admin team routes
  getEventTeams: (eventId: string, token: string) =>
    request<{
      teams: Array<EventTeam & {
        memberCount: number;
        leader: { id: string; name: string; email: string; avatar: string | null };
        members: Array<EventTeamMemberInfo & {
          registration: { id: string; timestamp: string; customFieldResponses: unknown };
        }>;
      }>;
      event: { teamMinSize: number; teamMaxSize: number };
    }>(`/teams/event/${eventId}`, { token }),

  adminToggleTeamLock: (teamId: string, token: string) =>
    request<{ isLocked: boolean }>(`/teams/${teamId}/admin-lock`, { method: 'PATCH', token }),

  adminDissolveTeam: (teamId: string, token: string) =>
    request<{ message: string }>(`/teams/${teamId}/admin-dissolve`, { method: 'DELETE', token }),

  // Competition
  createCompetitionRound: (data: {
    eventId: string;
    title: string;
    description?: string;
    duration: number;
    participantScope?: 'ALL' | 'SELECTED_TEAMS';
    leadersOnly?: boolean;
    allowedTeamIds?: string[];
    targetImageUrl?: string;
  }, token: string) =>
    request<{ round: CompetitionRound }>('/games/competition', { method: 'POST', body: JSON.stringify(data), token }),
  getCompetitionRoundsAdmin: (eventId: string, token: string) =>
    request<{ rounds: CompetitionRound[] }>(`/games/competition/event/${eventId}`, { token }),
  getCompetitionRound: (roundId: string, token: string) =>
    request<CompetitionRound>(`/games/competition/${roundId}`, { token }),
  startCompetitionRound: (roundId: string, token: string) =>
    request<{ round: CompetitionRound }>(`/games/competition/${roundId}/start`, { method: 'PATCH', token }),
  lockCompetitionRound: (roundId: string, token: string) =>
    request<{ message: string }>(`/games/competition/${roundId}/lock`, { method: 'PATCH', token }),
  beginJudging: (roundId: string, token: string) =>
    request<{ round: CompetitionRound }>(`/games/competition/${roundId}/judging`, { method: 'PATCH', token }),
  finishCompetition: (roundId: string, token: string) =>
    request<{ round: CompetitionRound }>(`/games/competition/${roundId}/finish`, { method: 'PATCH', token }),
  saveCompetitionCode: (roundId: string, data: { code: string }, token: string) =>
    request<{ savedAt: string; serverTime: string }>(`/games/competition/${roundId}/save`, { method: 'POST', body: JSON.stringify(data), token }),
  submitCompetitionCode: (roundId: string, data: { code: string }, token: string) =>
    request<{ submission: { id: string; submittedAt: string }; message: string }>(`/games/competition/${roundId}/submit`, { method: 'POST', body: JSON.stringify(data), token }),
  getMyCompetitionSubmission: (roundId: string, token: string) =>
    request<{
      submission: (CompetitionSubmission & { submittedAt: string }) | null;
      autoSave: { code: string; savedAt: string } | null;
    }>(`/games/competition/${roundId}/my-submission`, { token }),
  getCompetitionSubmissions: (roundId: string, token: string) =>
    request<{
      round: CompetitionRound;
      submissions: CompetitionSubmission[];
      missingTeams: CompetitionMissingTeam[];
    }>(`/games/competition/${roundId}/submissions`, { token }),
  scoreCompetitionSubmission: (roundId: string, submissionId: string, data: { score?: number; rank?: number; adminNotes?: string }, token: string) =>
    request<{ submission: CompetitionSubmission }>(`/games/competition/${roundId}/score/${submissionId}`, { method: 'PATCH', body: JSON.stringify(data), token }),
  getCompetitionResults: (roundId: string) =>
    request<{ round: CompetitionRound; results: CompetitionResult[] }>(`/games/competition/${roundId}/results`),
  getCompetitionResultsSummary: (eventId: string, token: string) =>
    request<CompetitionResultsSummaryResponse>(`/games/competition/event/${eventId}/results-summary`, { token }),
  deleteCompetitionRound: (roundId: string, token: string) =>
    request<{ message: string }>(`/games/competition/${roundId}`, { method: 'DELETE', token }),
  updateCompetitionRound: (roundId: string, data: {
    title?: string;
    description?: string;
    duration?: number;
    participantScope?: 'ALL' | 'SELECTED_TEAMS';
    leadersOnly?: boolean;
    allowedTeamIds?: string[];
    targetImageUrl?: string | null;
  }, token: string) =>
    request<{ round: CompetitionRound }>(`/games/competition/${roundId}`, { method: 'PUT', body: JSON.stringify(data), token }),
  exportCompetitionResults: async (roundId: string, token: string) => {
    const res = await fetch(`${API_URL}/games/competition/${roundId}/results/export?format=xlsx`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Export failed');
    try {
      return await res.blob();
    } catch {
      throw new Error('Failed to parse export file');
    }
  },
};
