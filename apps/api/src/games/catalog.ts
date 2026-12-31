export type GameCategory = 'multiplayer' | 'party' | 'solo' | 'esports';
export type GameAccent = 'red' | 'yellow' | 'green' | 'blue' | 'purple' | 'orange';

export interface GameCatalogEntry {
  id: string;
  title: string;
  description: string;
  category: GameCategory;
  accent: GameAccent;
  players: string;
  hot: boolean;
  rules: string[];
  backendReady: boolean;
}

// Source of truth for public game catalog metadata.
export const GAME_CATALOG: GameCatalogEntry[] = [
  {
    id: 'smash-kart',
    title: 'SMASH KART',
    description: 'Top-down karting chaos. Banana peels still legal.',
    category: 'multiplayer',
    accent: 'red',
    players: '2-12',
    hot: true,
    backendReady: true,
    rules: [
      '3 laps per race',
      'Items spawn every 15 seconds',
      'Last place gets a speed boost',
      'Final lap triggers siren',
    ],
  },
  {
    id: 'scribbl',
    title: 'SCRIBBL',
    description: "Draw it. Guess it. Argue about whether 'thingy' counts.",
    category: 'party',
    accent: 'yellow',
    players: '4-16',
    hot: true,
    backendReady: true,
    rules: [
      '80 seconds per round',
      'Faster guess = more points',
      'Artist earns points per correct guess',
      '3 rounds by default',
    ],
  },
  {
    id: 'type-wars',
    title: 'TYPE WARS',
    description: 'Speed-typing duels. WPM is a personality trait.',
    category: 'multiplayer',
    accent: 'yellow',
    players: '2-6',
    hot: false,
    backendReady: true,
    rules: [
      'Short duel rounds',
      'Accuracy and speed both matter',
      'Best of three determines winner',
      'Lag compensation is server-side',
    ],
  },
];

export const GAME_BY_ID = new Map(GAME_CATALOG.map((game) => [game.id, game]));
