import type { Accent } from '@/components/tesseract';
import type { CoreRole } from '@/lib/api';

/**
 * Content model for /recruitment.
 *
 * Each wing maps onto exactly one CoreRole so that "Apply for <wing>" pre-selects
 * a real, submittable value on the core hiring form. Five wings reuse CoreRole
 * values that already existed; GAME_WING and ESCAPE_WING were added for the two
 * that had no equivalent.
 */

export type WingFilter = 'gaming' | 'media' | 'ops';

export interface Wing {
  /** Anchor id used by the "Find Your Wing" navigator. */
  id: string;
  name: string;
  category: string;
  filter: WingFilter;
  accent: Accent;
  role: CoreRole;
  blurb: string;
  /** Game titles this wing runs (Game Wing only). */
  games?: string[];
  positions: string[];
  duties: string[];
}

export const WING_FILTERS: { value: WingFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All wings (8)' },
  { value: 'gaming', label: 'Gaming & mind' },
  { value: 'media', label: 'Media & creative' },
  { value: 'ops', label: 'Tech & strategy' },
];

export const WING_CATALOG: Wing[] = [
  {
    id: 'wing-game',
    name: 'GAME WING',
    category: 'Competitive Esports',
    filter: 'gaming',
    accent: 'red',
    role: 'GAME_WING',
    blurb:
      'The Game Wing runs our competitive esports. It builds a community around each title, organises tournaments and manages matches.',
    games: ['Free Fire', 'BGMI', 'Valorant', 'CODM', 'Clash of Clans', 'Minecraft', 'PC & Multiplayer'],
    positions: ['Game Head', 'Game Co-Head', 'Game Volunteer'],
    duties: [
      'Organizes online tournaments, leagues, and competitive matches.',
      'Manages players, teams, brackets, and tournament operations.',
      'Develops rules, competitive formats, and tournament structures.',
      'Builds communities around individual game titles.',
    ],
  },
  {
    id: 'wing-escape',
    name: 'ESCAPE WING',
    category: 'Mind Games & Puzzles',
    filter: 'gaming',
    accent: 'yellow',
    role: 'ESCAPE_WING',
    blurb:
      'The Escape Wing runs our puzzles, mind games and strategy events.',
    positions: ['Escape Wing Head', 'Escape Wing Co-Head', 'Escape Wing Volunteer'],
    duties: [
      'Designs and organizes puzzle challenges, riddles, and logical quests.',
      'Develops escape-room-style events and strategy games.',
      'Creates gaming quizzes and runs weekly community game nights.',
      'Experiments with new creative-thinking and recreational formats.',
    ],
  },
  {
    id: 'wing-pr',
    name: 'PR & OUTREACH WING',
    category: 'Communication & Community',
    filter: 'media',
    accent: 'blue',
    role: 'PR_OUTREACH',
    blurb:
      'The PR & Outreach Wing tells students across the BS programme what we are doing, handles announcements and works with other student bodies.',
    positions: ['PR Head', 'PR Co-Head', 'Outreach Executive', 'PR Volunteer'],
    duties: [
      'Promotes Tesseract events and drives student participation.',
      'Builds collaborations with other IIT Madras BS societies and groups.',
      'Coordinates outreach campaigns and announcements.',
      'Strengthens community relationships and social communication.',
    ],
  },
  {
    id: 'wing-sponsorship',
    name: 'SPONSORSHIP & RESEARCH',
    category: 'Partnerships & Strategy',
    filter: 'ops',
    accent: 'green',
    role: 'RESEARCH_SPONSORSHIP',
    blurb:
      'The Sponsorship & Research Wing finds sponsors, manages partnerships and researches formats for larger tournaments.',
    positions: ['Sponsorship Head', 'Research Head', 'Sponsorship Executive', 'Research Executive'],
    duties: [
      'Identifies potential sponsors and prepares corporate pitch decks.',
      'Builds and maintains ongoing relationships with industry partners.',
      'Researches esports formats, market opportunities, and gaming trends.',
      'Contributes research to long-term planning.',
    ],
  },
  {
    id: 'wing-caster',
    name: 'STREAMER & CASTER WING',
    category: 'Broadcast & Hosting',
    filter: 'media',
    accent: 'purple',
    role: 'STREAMER_SPEAKER',
    blurb:
      'The Streamer & Caster Wing streams our matches, commentates on them and hosts the shows around them.',
    positions: ['Streaming Head', 'Casting Head', 'Caster / Commentator', 'Stream Host'],
    duties: [
      'Provides live commentary and play-by-play shoutcasting.',
      'Streams tournament matches and hosts interactive audience lobbies.',
      'Moderates tournament analyst desks and on-camera interviews.',
      'No professional experience needed.',
    ],
  },
  {
    id: 'wing-design',
    name: 'GRAPHIC DESIGN WING',
    category: 'Visual Identity & Branding',
    filter: 'media',
    accent: 'red',
    role: 'GRAPHIC_DESIGNER',
    blurb:
      'The Graphic Design Wing makes our posters, stream overlays, social media graphics and jerseys.',
    positions: ['Design Head', 'Design Co-Head', 'Graphic Designer', 'Creative Designer'],
    duties: [
      'Creates tournament posters, branding kits, and social media posts.',
      'Designs stream overlays, thumbnails, digital certificates, and assets.',
      'Works with Figma, Photoshop, Illustrator, Canva, or other tools.',
      'Maintains visual consistency across all society platforms.',
    ],
  },
  {
    id: 'wing-video',
    name: 'VIDEO EDITING WING',
    category: 'Content & Storytelling',
    filter: 'media',
    accent: 'orange',
    role: 'CONTENT_CREATOR',
    blurb:
      'The Video Editing Wing turns tournaments and events into reels, trailers and aftermovies.',
    positions: ['Video Editing Head', 'Video Editing Co-Head', 'Video Editor', 'Motion Graphics Artist'],
    duties: [
      'Edits tournament highlights and gameplay clips.',
      'Produces Instagram reels, promotional videos, and YouTube content.',
      'Makes event aftermovies and motion graphics.',
      'Covers our community and tournament winners.',
    ],
  },
  {
    id: 'wing-webops',
    name: 'WEBOPS WING',
    category: 'Digital & Tech Systems',
    filter: 'ops',
    accent: 'blue',
    role: 'TECHNICAL_WEBOPS',
    blurb:
      'The WebOps Wing builds and maintains the website, tournament pages, registration tools and Discord bots.',
    positions: ['WebOps Head', 'WebOps Co-Head', 'Frontend / Backend Dev', 'UI/UX Designer'],
    duties: [
      'Builds and maintains the official Tesseract website (tesseractiitm.in).',
      'Develops event registration portals and tournament microsites.',
      'Builds automation bots, Discord integrations, and internal society tools.',
      'Open to frontend, backend, fullstack, UI/UX, or automation enthusiasts.',
    ],
  },
];

/** The three domains Tesseract operates across. */
export const DOMAINS: { title: string; accent: Accent; body: string; tags: string[] }[] = [
  {
    title: 'Competitive Esports',
    accent: 'red',
    body:
      'Competitive gaming across major multiplayer titles such as Free Fire, BGMI, Valorant, Call of Duty: Mobile, Clash of Clans, Minecraft, and other competitive PC/mobile titles.',
    tags: ['Valorant', 'BGMI', 'Free Fire', 'CODM', 'COC'],
  },
  {
    title: 'Casual & Social Gaming',
    accent: 'blue',
    body:
      'Community game nights, friendly scrims and light competitions that anyone can join.',
    tags: ['Skribbl', 'Among Us', 'Smash Karts', 'Subway Surfers', 'GeoGuessr'],
  },
  {
    title: 'Mind Games & Strategy',
    accent: 'yellow',
    body:
      'Puzzles, riddles, escape-room-style events, gaming quizzes and strategy competitions.',
    tags: ['Escape Rooms', 'Logic Puzzles', 'Riddles', 'Gaming Quizzes', 'Tactical Games'],
  },
];

/** "You don't have to be an expert" cards. */
export const EXPERTISE_TRACKS: { accent: Accent; title: string; body: string }[] = [
  {
    accent: 'red',
    title: 'Have the skills?',
    body: 'Step into leadership as a Wing Head or Co-Head and run major initiatives.',
  },
  {
    accent: 'blue',
    title: 'Starting out?',
    body: 'Join as a Volunteer or Executive, learn from peers, and build real projects.',
  },
  {
    accent: 'yellow',
    title: 'Have an event idea?',
    body: 'Pitch it, take ownership, and we will help you bring it to life across the BS community.',
  },
];

/** Quick-jump tiles for the "Find Your Wing" navigator. */
export const WING_NAVIGATOR: { label: string; target: string; accent: Accent }[] =
  [
    { label: 'Competitive Gaming', target: 'wing-game', accent: 'red' },
    { label: 'Puzzles & Strategy', target: 'wing-escape', accent: 'yellow' },
    { label: 'PR & Outreach', target: 'wing-pr', accent: 'blue' },
    { label: 'Sponsorships', target: 'wing-sponsorship', accent: 'green' },
    { label: 'Casting & Streaming', target: 'wing-caster', accent: 'purple' },
    { label: 'Graphic Design', target: 'wing-design', accent: 'red' },
    { label: 'Video Editing', target: 'wing-video', accent: 'orange' },
    { label: 'Web & Tech Ops', target: 'wing-webops', accent: 'blue' },
  ];

/** Fallback used only when Settings has no WhatsApp community URL configured. */
export const FALLBACK_WHATSAPP_URL = 'https://chat.whatsapp.com/LRgZ03jPCJLAfKt5Nl3G7H';
