export type GameMode = 'preset' | 'relay';

export type RoomPhase =
  | 'lobby'
  | 'picking_word'
  | 'playing'
  | 'round_end'
  | 'finished';

export type WordCategory =
  | 'Misto'
  | 'Animais'
  | 'Comidas'
  | 'Filmes e Séries'
  | 'Objetos'
  | 'Lugares'
  | 'Profissões'
  | 'Esportes';

export const WORD_CATEGORIES: WordCategory[] = [
  'Misto',
  'Animais',
  'Comidas',
  'Filmes e Séries',
  'Objetos',
  'Lugares',
  'Profissões',
  'Esportes',
];

export const MAX_ERRORS = 6;
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS_TO_START = 2;
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 20;
export const ROUND_OPTIONS = [3, 5, 7, 10] as const;

export const ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
] as const;

export const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
] as const;

export interface PlayerPublic {
  id: string;
  nickname: string;
  color: string;
  score: number;
  roundScore: number;
  wins: number;
  connected: boolean;
  isHost: boolean;
}

export interface ChatMessage {
  id: string;
  type: 'user' | 'system';
  playerId?: string;
  nickname?: string;
  color?: string;
  text: string;
  timestamp: number;
}

export interface LastAction {
  playerId: string;
  nickname: string;
  kind: 'letter_hit' | 'letter_miss' | 'word_hit' | 'word_miss' | 'word_set' | 'timeout';
  value: string;
  points?: number;
  passedToNickname?: string;
  timestamp: number;
}

export interface RoundSummaryData {
  outcome: 'won' | 'lost';
  secretWord: string;
  hint: string;
  category: string;
  solvedById: string | null;
  solvedByNickname: string | null;
  wordSetterId: string | null;
  wordSetterNickname: string | null;
  errors: number;
  pointsByPlayer: Record<string, number>;
}

export interface RoomStatePublic {
  code: string;
  phase: RoomPhase;
  mode: GameMode;
  category: WordCategory;
  totalRounds: number;
  roundNumber: number;
  hostId: string;
  players: PlayerPublic[];
  wordSetterId: string | null;
  currentTurnPlayerId: string | null;
  maskedWord: string[];
  /** Only populated for the word setter in relay mode, or after round ends. */
  secretWord: string | null;
  hint: string;
  roundCategory: string;
  guessedCorrect: string[];
  guessedWrong: string[];
  errors: number;
  maxErrors: number;
  lastAction: LastAction | null;
  roundSummary: RoundSummaryData | null;
  nextWordSetterId: string | null;
  wordsSolvedCount: number;
  chat: ChatMessage[];
}

export type ClientMessage =
  | {
      type: 'room:create';
      nickname: string;
      mode: GameMode;
      category: WordCategory;
      totalRounds: number;
    }
  | {
      type: 'room:join';
      code: string;
      nickname: string;
      sessionToken?: string;
    }
  | {
      type: 'room:reconnect';
      code: string;
      sessionToken: string;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'room:update_settings';
      mode?: GameMode;
      category?: WordCategory;
      totalRounds?: number;
    }
  | {
      type: 'game:start';
    }
  | {
      type: 'game:set_word';
      word: string;
      hint: string;
    }
  | {
      type: 'game:guess_letter';
      letter: string;
    }
  | {
      type: 'game:guess_word';
      word: string;
    }
  | {
      type: 'game:next_round';
    }
  | {
      type: 'game:rematch';
    }
  | {
      type: 'chat:send';
      text: string;
    }
  | {
      type: 'ping';
    };

export type ServerMessage =
  | {
      type: 'session:ready';
      playerId: string;
      sessionToken: string;
      roomCode: string;
    }
  | {
      type: 'room:state';
      state: RoomStatePublic;
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    }
  | {
      type: 'error:notice';
      code: string;
      message: string;
    }
  | {
      type: 'room:closed';
      message: string;
    }
  | {
      type: 'pong';
    };

/** Strips Portuguese diacritics and uppercases a string for fair comparison. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

/** Checks if a single character is an A-Z letter after removing accents. */
export function isGuessableChar(char: string): boolean {
  const norm = normalizeText(char);
  return norm.length === 1 && norm >= 'A' && norm <= 'Z';
}

/** Cleans a player-entered secret word preserving Portuguese accents, spaces, and hyphens. */
export function sanitizeWordInput(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/-+/g, '-')
    .toUpperCase();
}

/** Validates a Portuguese secret word (2-24 chars, letters/accents/spaces/hyphens, at least 2 letters). */
export function validateSecretWord(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = sanitizeWordInput(raw);
  if (cleaned.length < 2) {
    return { valid: false, cleaned, error: 'A palavra precisa ter pelo menos 2 letras.' };
  }
  if (cleaned.length > 24) {
    return { valid: false, cleaned, error: 'Use no máximo 24 caracteres.' };
  }
  const allowedPattern = /^[A-ZÀ-ÖØ-ÝÇ\s-]+$/i;
  if (!allowedPattern.test(cleaned)) {
    return { valid: false, cleaned, error: 'Use apenas letras, acentos, espaço ou hífen.' };
  }
  const letterCount = Array.from(cleaned).filter((c) => isGuessableChar(c)).length;
  if (letterCount < 2) {
    return { valid: false, cleaned, error: 'A palavra precisa ter pelo menos 2 letras.' };
  }
  if (cleaned.startsWith('-') || cleaned.endsWith('-')) {
    return { valid: false, cleaned, error: 'Não comece ou termine a palavra com hífen.' };
  }
  return { valid: true, cleaned };
}

/** Validates a required clue explaining what the secret word is (3-80 chars). */
export function validateHint(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = (typeof raw === 'string' ? raw : '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (cleaned.length < 3) {
    return { valid: false, cleaned, error: 'Escreva uma dica curta sobre o que é a palavra (mínimo 3 letras).' };
  }
  return { valid: true, cleaned };
}

/** Masks a secret word, keeping spaces and hyphens visible. */
export function buildMaskedWord(secretWord: string, guessedCorrect: Set<string>): string[] {
  return Array.from(secretWord).map((ch) => {
    if (ch === ' ' || ch === '-') {
      return ch;
    }
    const norm = normalizeText(ch);
    return guessedCorrect.has(norm) ? ch : '_';
  });
}

/** Normalizes a room code input. */
export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}
