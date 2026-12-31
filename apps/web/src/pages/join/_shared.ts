import type {
  BsLevel,
  CoreInterest,
  CoreRole,
  WingPosition,
  HiringApplicationStatus,
  HiringGender,
  TesseractHouse,
  TesseractRegion,
  WeeklyHours,
} from '@/lib/api';

export const HOUSE_OPTIONS: TesseractHouse[] = [
  'BANDIPUR', 'CORBETT', 'GIR', 'KANHA', 'KAZIRANGA', 'NALLAMALA', 'NAMDAPHA',
  'NILGIRI', 'PICHAVARAM', 'SARANDA', 'SUNDARBANS', 'WAYANAD', 'NOT_ALLOTED',
];

export const HOUSE_LABEL: Record<TesseractHouse, string> = {
  BANDIPUR: 'Bandipur',
  CORBETT: 'Corbett',
  GIR: 'Gir',
  KANHA: 'Kanha',
  KAZIRANGA: 'Kaziranga',
  NALLAMALA: 'Nallamala',
  NAMDAPHA: 'Namdapha',
  NILGIRI: 'Nilgiri',
  PICHAVARAM: 'Pichavaram',
  SARANDA: 'Saranda',
  SUNDARBANS: 'Sundarbans',
  WAYANAD: 'Wayanad',
  NOT_ALLOTED: 'Not Allotted',
};

export const REGION_OPTIONS: TesseractRegion[] = [
  'BENGALURU', 'CHANDIGARH', 'CHENNAI', 'DELHI', 'HYDERABAD', 'KOLKATA',
  'LUCKNOW', 'MUMBAI', 'PATNA', 'INTERNATIONAL', 'NOT_ALLOTED',
];

export const REGION_LABEL: Record<TesseractRegion, string> = {
  BENGALURU: 'Bengaluru',
  CHANDIGARH: 'Chandigarh',
  CHENNAI: 'Chennai',
  DELHI: 'Delhi',
  HYDERABAD: 'Hyderabad',
  KOLKATA: 'Kolkata',
  LUCKNOW: 'Lucknow',
  MUMBAI: 'Mumbai',
  PATNA: 'Patna',
  INTERNATIONAL: 'International',
  NOT_ALLOTED: 'Not Allotted',
};

export const GENDER_OPTIONS: { value: HiringGender; label: string }[] = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
];

export const BS_LEVEL_OPTIONS_MEMBER: { value: BsLevel; label: string }[] = [
  { value: 'FOUNDATION', label: 'Foundation' },
  { value: 'DIPLOMA', label: 'Diploma' },
  { value: 'DEGREE', label: 'Degree' },
];

export const BS_LEVEL_OPTIONS_CORE: { value: BsLevel; label: string }[] = [
  { value: 'FOUNDATION', label: 'Foundation' },
  { value: 'DIPLOMA', label: 'Diploma' },
  { value: 'DEGREE', label: 'Degree' },
];

export const CORE_INTEREST_OPTIONS: { value: CoreInterest; label: string }[] = [
  { value: 'YES', label: 'Yes' },
  { value: 'MAYBE', label: 'Maybe' },
  { value: 'NO', label: 'No' },
];

export const WEEKLY_HOURS_OPTIONS: { value: WeeklyHours; label: string }[] = [
  { value: 'LT_7', label: 'Less than 7 hours' },
  { value: 'H_7_15', label: '7 to 15 hours' },
  { value: 'GT_15', label: 'More than 15 hours' },
];

export const CORE_ROLE_OPTIONS: { value: CoreRole; label: string }[] = [
  { value: 'GAME_WING', label: 'Game Wing' },
  { value: 'ESCAPE_WING', label: 'Escape Wing' },
  { value: 'MANAGEMENT', label: 'Management' },
  { value: 'CONTENT_CREATOR', label: 'Content Creator / Video Editor' },
  { value: 'GRAPHIC_DESIGNER', label: 'Graphic Designer' },
  { value: 'TECHNICAL_WEBOPS', label: 'Technical / WebOps' },
  { value: 'MEMER', label: 'Memer' },
  { value: 'PR_OUTREACH', label: 'PR & Outreach' },
  { value: 'RESEARCH_SPONSORSHIP', label: 'Research & Sponsorship' },
  { value: 'DOCUMENTATION', label: 'Documentation' },
  { value: 'STREAMER_SPEAKER', label: 'Streamer & Speaker' },
];

export const CORE_ROLE_LABEL: Record<CoreRole, string> =
  Object.fromEntries(CORE_ROLE_OPTIONS.map((r) => [r.value, r.label])) as Record<CoreRole, string>;

/** Seniority an applicant is aiming for inside the wing(s) they picked. */
export const WING_POSITION_OPTIONS: { value: WingPosition; label: string; hint: string }[] = [
  { value: 'HEAD', label: 'Wing Head', hint: 'Own the wing end to end' },
  { value: 'CO_HEAD', label: 'Wing Co-Head', hint: 'Second in command, share the load' },
  { value: 'EXECUTIVE', label: 'Executive', hint: 'Run initiatives inside the wing' },
  { value: 'VOLUNTEER', label: 'Volunteer', hint: 'Learn on the job, help out' },
  { value: 'ANY', label: 'Open to any position', hint: 'Put me where I am useful' },
];

export const WING_POSITION_LABEL: Record<WingPosition, string> =
  Object.fromEntries(WING_POSITION_OPTIONS.map((p) => [p.value, p.label])) as Record<WingPosition, string>;

export const STATUS_LABEL: Record<HiringApplicationStatus, string> = {
  PENDING: 'Application under review',
  INTERVIEW_SCHEDULED: 'Interview scheduled, check your email',
  SELECTED: 'Selected, welcome to the team',
  REJECTED: 'Not selected this round',
};

/** Map User.level (UserLevel enum) → BsLevel enum used by hiring. */
export function bsLevelFromUserLevel(level: string | null | undefined): BsLevel | undefined {
  switch (level) {
    case 'FOUNDATION': return 'FOUNDATION';
    case 'DIPLOMA': return 'DIPLOMA';
    case 'BSC':
    case 'BS': return 'DEGREE';
    default: return undefined;
  }
}
