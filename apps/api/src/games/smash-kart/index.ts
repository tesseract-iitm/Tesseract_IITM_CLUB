import type { Express } from 'express';
import type { Game } from '../index.js';
import { smashKartRouter } from './router.js';
import { registerSmashKartSocket } from './socket.js';
import { SMASH_KART_GAME_ID } from './state.js';

export const smashKartGame: Game = {
  id: SMASH_KART_GAME_ID,
  name: 'Smash Kart',
  mountRouter(app: Express) {
    app.use('/api/games/smash-kart', smashKartRouter);
    registerSmashKartSocket();
  },
};
