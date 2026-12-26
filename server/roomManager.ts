import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  MAX_ERRORS,
  MAX_PLAYERS,
  MAX_ROUNDS,
  MIN_PLAYERS_TO_START,
  MIN_ROUNDS,
  WORD_CATEGORIES,
  buildMaskedWord,
  isGuessableChar,
  normalizeRoomCode,
  normalizeText,
  validateHint,
  validateSecretWord,
} from '../src/shared/types.ts';
import type {
  ChatMessage,
  ClientMessage,
  GameMode,
  LastAction,
  PlayerPublic,
  RoomPhase,
  RoomStatePublic,
  RoundSummaryData,
  ServerMessage,
  WordCategory,
} from '../src/shared/types.ts';
import { pickRandomWord } from './words.ts';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 60;
const STALE_ROOM_MS = 30 * 60 * 1000;
const EMPTY_ROOM_MS = 5 * 60 * 1000;

const PLAYER_COLORS = [
  '#1D4ED8', // ballpoint blue
  '#B91C1C', // red correction pen
  '#047857', // emerald ink
  '#7C3AED', // violet pen
  '#C2410C', // rust ink
  '#0E7490', // teal ink
  '#BE185D', // rose pen
  '#4338CA', // indigo pen
  '#4D7C0F', // olive ink
  '#92400E', // sepia brown
  '#334155', // graphite
  '#0F766E', // deep pine
];

interface PlayerInternal {
  id: string;
  sessionToken: string;
  nickname: string;
  color: string;
  score: number;
  roundScore: number;
  wins: number;
  connected: boolean;
  disconnectedAt: number | null;
  socket: WebSocket | null;
}

interface RoomInternal {
  code: string;
  phase: RoomPhase;
  mode: GameMode;
  category: WordCategory;
  totalRounds: number;
  roundNumber: number;
  hostId: string;
  players: PlayerInternal[];
  wordSetterId: string | null;
  nextWordSetterId: string | null;
  currentTurnPlayerId: string | null;
  turnOffset: number;
  secretWord: string;
  hint: string;
  roundCategory: string;
  guessedCorrect: Set<string>;
  guessedWrong: Set<string>;
  errors: number;
  lastAction: LastAction | null;
  roundSummary: RoundSummaryData | null;
  wordsSolvedCount: number;
  usedWords: Set<string>;
  chat: ChatMessage[];
  lastActivityAt: number;
  allDisconnectedAt: number | null;
}

interface SocketBinding {
  roomCode: string;
  playerId: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

function sanitizeNickname(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  if (cleaned.length < 2) return null;
  return cleaned;
}

function sanitizeChatText(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 200);
  if (cleaned.length === 0) return null;
  return cleaned;
}

function clampRounds(raw: unknown, fallback = 5): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const rounded = Math.round(raw);
  if (rounded < MIN_ROUNDS) return MIN_ROUNDS;
  if (rounded > MAX_ROUNDS) return MAX_ROUNDS;
  return rounded;
}

function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

function makeSystemMessage(text: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    type: 'system',
    text,
    timestamp: Date.now(),
  };
}

export class RoomManager {
  private rooms: Map<string, RoomInternal> = new Map();
  private bindings: WeakMap<WebSocket, SocketBinding> = new WeakMap();
  private rateBuckets: WeakMap<WebSocket, RateBucket> = new WeakMap();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor() {
    this.cleanupInterval = setInterval(() => this.cleanupStaleRooms(), 60 * 1000);
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  public roomExists(rawCode: string): { exists: boolean; code: string; playerCount: number; phase?: RoomPhase } {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { exists: false, code, playerCount: 0 };
    }
    return {
      exists: true,
      code: room.code,
      playerCount: room.players.filter((p) => p.connected).length,
      phase: room.phase,
    };
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  private checkRateLimit(ws: WebSocket): boolean {
    const now = Date.now();
    const bucket = this.rateBuckets.get(ws);
    if (!bucket || now >= bucket.resetAt) {
      this.rateBuckets.set(ws, { count: 1, resetAt: now + 3000 });
      return true;
    }
    if (bucket.count >= 28) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  private send(ws: WebSocket | null, payload: ServerMessage): void {
    if (!ws || ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Socket likely closing; disconnect handler will reconcile state.
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, { type: 'error:notice', code, message });
  }

  private pushChat(room: RoomInternal, message: ChatMessage): void {
    room.chat.push(message);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }
    for (const player of room.players) {
      this.send(player.socket, { type: 'chat:message', message });
    }
  }

  private serializeForPlayer(room: RoomInternal, viewerId: string): RoomStatePublic {
    const revealSecret =
      room.phase === 'round_end' ||
      room.phase === 'finished' ||
      (room.mode === 'relay' && room.wordSetterId === viewerId && room.secretWord.length > 0);

    const players: PlayerPublic[] = room.players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      score: p.score,
      roundScore: p.roundScore,
      wins: p.wins,
      connected: p.connected,
      isHost: p.id === room.hostId,
    }));

    return {
      code: room.code,
      phase: room.phase,
      mode: room.mode,
      category: room.category,
      totalRounds: room.totalRounds,
      roundNumber: room.roundNumber,
      hostId: room.hostId,
      players,
      wordSetterId: room.wordSetterId,
      currentTurnPlayerId: room.currentTurnPlayerId,
      maskedWord: room.secretWord ? buildMaskedWord(room.secretWord, room.guessedCorrect) : [],
      secretWord: revealSecret ? room.secretWord : null,
      hint: room.hint,
      roundCategory: room.roundCategory,
      guessedCorrect: Array.from(room.guessedCorrect),
      guessedWrong: Array.from(room.guessedWrong),
      errors: room.errors,
      maxErrors: MAX_ERRORS,
      lastAction: room.lastAction,
      roundSummary: room.roundSummary,
      nextWordSetterId: room.nextWordSetterId,
      wordsSolvedCount: room.wordsSolvedCount,
      chat: room.chat.slice(-MAX_CHAT_HISTORY),
    };
  }

  private broadcastState(room: RoomInternal): void {
    room.lastActivityAt = Date.now();
    for (const player of room.players) {
      if (player.connected && player.socket) {
        this.send(player.socket, {
          type: 'room:state',
          state: this.serializeForPlayer(room, player.id),
        });
      }
    }
  }

  private getConnectedGuessers(room: RoomInternal): PlayerInternal[] {
    return room.players.filter((p) => {
      if (!p.connected) return false;
      if (room.mode === 'relay' && p.id === room.wordSetterId) return false;
      return true;
    });
  }

  private pickNextColor(room: RoomInternal): string {
    const used = new Set(room.players.map((p) => p.color));
    for (const color of PLAYER_COLORS) {
      if (!used.has(color)) return color;
    }
    return PLAYER_COLORS[room.players.length % PLAYER_COLORS.length];
  }

  private pickNextWordSetterId(room: RoomInternal, afterPlayerId: string | null): string | null {
    const connected = room.players.filter((p) => p.connected);
    if (connected.length === 0) return null;
    if (!afterPlayerId) return connected[0].id;
    const allIdx = room.players.findIndex((p) => p.id === afterPlayerId);
    if (allIdx === -1) return connected[0].id;
    for (let offset = 1; offset <= room.players.length; offset++) {
      const candidate = room.players[(allIdx + offset) % room.players.length];
      if (candidate.connected) return candidate.id;
    }
    return connected[0].id;
  }

  private advanceTurn(room: RoomInternal): void {
    const guessers = this.getConnectedGuessers(room);
    if (guessers.length === 0) {
      room.currentTurnPlayerId = null;
      return;
    }
    const allIdx = room.currentTurnPlayerId
      ? room.players.findIndex((p) => p.id === room.currentTurnPlayerId)
      : -1;

    if (allIdx === -1) {
      room.currentTurnPlayerId = guessers[0].id;
      return;
    }

    for (let offset = 1; offset <= room.players.length; offset++) {
      const candidate = room.players[(allIdx + offset) % room.players.length];
      if (
        candidate.connected &&
        !(room.mode === 'relay' && candidate.id === room.wordSetterId)
      ) {
        room.currentTurnPlayerId = candidate.id;
        return;
      }
    }
    room.currentTurnPlayerId = guessers[0].id;
  }

  private getPlayerById(room: RoomInternal, id: string | null): PlayerInternal | undefined {
    if (!id) return undefined;
    return room.players.find((p) => p.id === id);
  }

  private startPresetRound(room: RoomInternal): void {
    const entry = pickRandomWord(room.category, room.usedWords);
    room.usedWords.add(entry.word);
    room.secretWord = entry.word;
    room.hint = entry.hint;
    room.roundCategory = entry.category;
    room.wordSetterId = null;
    room.nextWordSetterId = null;
    room.guessedCorrect.clear();
    room.guessedWrong.clear();
    room.errors = 0;
    room.roundSummary = null;
    room.lastAction = null;
    room.phase = 'playing';

    for (const p of room.players) {
      p.roundScore = 0;
    }

    const guessers = this.getConnectedGuessers(room);
    if (guessers.length > 0) {
      const starter = guessers[room.turnOffset % guessers.length];
      room.currentTurnPlayerId = starter.id;
      room.turnOffset += 1;
    } else {
      room.currentTurnPlayerId = null;
    }

    this.pushChat(room, makeSystemMessage(`Rodada ${room.roundNumber} iniciada! Tema: ${entry.category}.`));
    this.broadcastState(room);
  }

  private startRelayWordPick(room: RoomInternal, setterId: string): void {
    room.secretWord = '';
    room.hint = '';
    room.roundCategory = 'Escolha do mestre';
    room.wordSetterId = setterId;
    room.nextWordSetterId = null;
    room.currentTurnPlayerId = null;
    room.guessedCorrect.clear();
    room.guessedWrong.clear();
    room.errors = 0;
    room.roundSummary = null;
    room.lastAction = null;
    room.phase = 'picking_word';

    for (const p of room.players) {
      p.roundScore = 0;
    }

    const setter = this.getPlayerById(room, setterId);
    if (setter) {
      this.pushChat(room, makeSystemMessage(`Rodada ${room.roundNumber}: ${setter.nickname} está escolhendo a palavra.`));
    }
    this.broadcastState(room);
  }

  private isWordSolved(room: RoomInternal): boolean {
    for (const ch of room.secretWord) {
      if (ch === ' ' || ch === '-') continue;
      if (!room.guessedCorrect.has(normalizeText(ch))) {
        return false;
      }
    }
    return true;
  }

  private finishRound(
    room: RoomInternal,
    outcome: 'won' | 'lost',
    solver: PlayerInternal | null,
  ): void {
    const setter = this.getPlayerById(room, room.wordSetterId);

    if (outcome === 'won') {
      room.wordsSolvedCount += 1;
      if (solver) {
        solver.wins += 1;
      }
    } else if (outcome === 'lost' && setter && room.mode === 'relay') {
      setter.score += 50;
      setter.roundScore += 50;
      setter.wins += 1;
    }

    const pointsByPlayer: Record<string, number> = {};
    for (const p of room.players) {
      pointsByPlayer[p.id] = p.roundScore;
    }

    room.roundSummary = {
      outcome,
      secretWord: room.secretWord,
      hint: room.hint,
      category: room.roundCategory,
      solvedById: solver ? solver.id : null,
      solvedByNickname: solver ? solver.nickname : null,
      wordSetterId: setter ? setter.id : null,
      wordSetterNickname: setter ? setter.nickname : null,
      errors: room.errors,
      pointsByPlayer,
    };

    room.currentTurnPlayerId = null;
    room.phase = 'round_end';

    if (room.roundNumber < room.totalRounds && room.mode === 'relay') {
      room.nextWordSetterId = this.pickNextWordSetterId(room, room.wordSetterId);
    } else {
      room.nextWordSetterId = null;
    }

    if (outcome === 'won' && solver) {
      this.pushChat(
        room,
        makeSystemMessage(`${solver.nickname} acertou "${room.secretWord}"!`),
      );
    } else {
      this.pushChat(
        room,
        makeSystemMessage(`A forca fechou! A palavra era "${room.secretWord}".`),
      );
    }

    this.broadcastState(room);
  }

  private detachBinding(ws: WebSocket): void {
    const existing = this.bindings.get(ws);
    if (!existing) return;
    this.bindings.delete(ws);

    const room = this.rooms.get(existing.roomCode);
    if (!room) return;
    const player = this.getPlayerById(room, existing.playerId);
    if (player && player.socket === ws) {
      player.socket = null;
      player.connected = false;
      player.disconnectedAt = Date.now();
      this.handlePlayerPresenceLost(room, player);
    }
  }

  private handlePlayerPresenceLost(room: RoomInternal, player: PlayerInternal): void {
    const connected = room.players.filter((p) => p.connected);
    if (connected.length === 0) {
      room.allDisconnectedAt = Date.now();
      return;
    }

    if (room.hostId === player.id) {
      room.hostId = connected[0].id;
      this.pushChat(room, makeSystemMessage(`${connected[0].nickname} agora é o anfitrião da sala.`));
    }

    if (room.phase === 'playing' && room.currentTurnPlayerId === player.id) {
      this.advanceTurn(room);
    }

    if (room.phase === 'picking_word' && room.wordSetterId === player.id) {
      const replacementId = this.pickNextWordSetterId(room, player.id);
      if (replacementId) {
        room.wordSetterId = replacementId;
        const rep = this.getPlayerById(room, replacementId);
        if (rep) {
          this.pushChat(
            room,
            makeSystemMessage(`${player.nickname} saiu. ${rep.nickname} vai escolher a palavra.`),
          );
        }
      }
    }

    if (room.phase === 'round_end' && room.nextWordSetterId === player.id) {
      room.nextWordSetterId = this.pickNextWordSetterId(room, player.id);
    }

    this.broadcastState(room);
  }

  public handleDisconnect(ws: WebSocket): void {
    const binding = this.bindings.get(ws);
    if (!binding) return;
    const room = this.rooms.get(binding.roomCode);
    this.bindings.delete(ws);
    if (!room) return;

    const player = this.getPlayerById(room, binding.playerId);
    if (!player || player.socket !== ws) return;

    player.socket = null;
    player.connected = false;
    player.disconnectedAt = Date.now();

    this.pushChat(room, makeSystemMessage(`${player.nickname} se desconectou.`));
    this.handlePlayerPresenceLost(room, player);
  }

  public handleMessage(ws: WebSocket, rawData: string): void {
    if (!this.checkRateLimit(ws)) {
      this.sendError(ws, 'RATE_LIMIT', 'Calma aí! Aguarde um instante antes de enviar novamente.');
      return;
    }

    let message: ClientMessage;
    try {
      const parsed: unknown = JSON.parse(rawData);
      if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
        this.sendError(ws, 'BAD_MESSAGE', 'Mensagem inválida.');
        return;
      }
      message = parsed as ClientMessage;
    } catch {
      this.sendError(ws, 'BAD_JSON', 'Formato de mensagem inválido.');
      return;
    }

    if (message.type === 'ping') {
      this.send(ws, { type: 'pong' });
      return;
    }

    if (message.type === 'room:create') {
      this.onCreateRoom(ws, message);
      return;
    }

    if (message.type === 'room:join') {
      this.onJoinRoom(ws, message);
      return;
    }

    if (message.type === 'room:reconnect') {
      this.onReconnect(ws, message);
      return;
    }

    const binding = this.bindings.get(ws);
    if (!binding) {
      this.sendError(ws, 'NOT_IN_ROOM', 'Você ainda não entrou em nenhuma sala.');
      return;
    }

    const room = this.rooms.get(binding.roomCode);
    if (!room) {
      this.bindings.delete(ws);
      this.send(ws, { type: 'room:closed', message: 'Esta sala expirou. Crie uma nova para jogar.' });
      return;
    }

    const player = this.getPlayerById(room, binding.playerId);
    if (!player) {
      this.bindings.delete(ws);
      this.sendError(ws, 'PLAYER_MISSING', 'Sessão não encontrada na sala.');
      return;
    }

    switch (message.type) {
      case 'room:leave':
        this.onLeaveRoom(ws, room, player);
        break;
      case 'room:update_settings':
        this.onUpdateSettings(ws, room, player, message);
        break;
      case 'game:start':
        this.onStartGame(ws, room, player);
        break;
      case 'game:set_word':
        this.onSetWord(ws, room, player, message);
        break;
      case 'game:guess_letter':
        this.onGuessLetter(ws, room, player, message);
        break;
      case 'game:guess_word':
        this.onGuessWord(ws, room, player, message);
        break;
      case 'game:next_round':
        this.onNextRound(ws, room, player);
        break;
      case 'game:rematch':
        this.onRematch(ws, room, player);
        break;
      case 'chat:send':
        this.onChatSend(ws, room, player, message);
        break;
      default:
        this.sendError(ws, 'UNKNOWN_ACTION', 'Ação não reconhecida.');
    }
  }

  private onCreateRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'room:create' }>,
  ): void {
    const nickname = sanitizeNickname(msg.nickname);
    if (!nickname) {
      this.sendError(ws, 'INVALID_NICKNAME', 'Digite um apelido com 2 a 18 caracteres.');
      return;
    }

    this.detachBinding(ws);

    const mode: GameMode = msg.mode === 'relay' ? 'relay' : 'preset';
    const category: WordCategory = WORD_CATEGORIES.includes(msg.category)
      ? msg.category
      : 'Misto';
    const totalRounds = clampRounds(msg.totalRounds, 5);

    const code = generateRoomCode(new Set(this.rooms.keys()));
    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');

    const host: PlayerInternal = {
      id: playerId,
      sessionToken,
      nickname,
      color: PLAYER_COLORS[0],
      score: 0,
      roundScore: 0,
      wins: 0,
      connected: true,
      disconnectedAt: null,
      socket: ws,
    };

    const room: RoomInternal = {
      code,
      phase: 'lobby',
      mode,
      category,
      totalRounds,
      roundNumber: 0,
      hostId: playerId,
      players: [host],
      wordSetterId: null,
      nextWordSetterId: null,
      currentTurnPlayerId: null,
      turnOffset: 0,
      secretWord: '',
      hint: '',
      roundCategory: '',
      guessedCorrect: new Set(),
      guessedWrong: new Set(),
      errors: 0,
      lastAction: null,
      roundSummary: null,
      wordsSolvedCount: 0,
      usedWords: new Set(),
      chat: [makeSystemMessage(`${nickname} criou a sala ${code}.`)],
      lastActivityAt: Date.now(),
      allDisconnectedAt: null,
    };

    this.rooms.set(code, room);
    this.bindings.set(ws, { roomCode: code, playerId });

    this.send(ws, {
      type: 'session:ready',
      playerId,
      sessionToken,
      roomCode: code,
    });
    this.broadcastState(room);
  }

  private onJoinRoom(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'room:join' }>,
  ): void {
    const code = normalizeRoomCode(msg.code || '');
    if (code.length !== 5) {
      this.sendError(ws, 'INVALID_CODE', 'Informe um código de sala com 5 caracteres.');
      return;
    }

    const room = this.rooms.get(code);
    if (!room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', `Sala ${code} não encontrada. Confira o código.`);
      return;
    }

    // Attempt seamless rejoin if the caller holds a valid session token.
    if (typeof msg.sessionToken === 'string' && msg.sessionToken.length >= 16) {
      const existing = room.players.find((p) => p.sessionToken === msg.sessionToken);
      if (existing) {
        this.attachReconnectedPlayer(ws, room, existing, sanitizeNickname(msg.nickname) || existing.nickname);
        return;
      }
    }

    const nickname = sanitizeNickname(msg.nickname);
    if (!nickname) {
      this.sendError(ws, 'INVALID_NICKNAME', 'Digite um apelido com 2 a 18 caracteres.');
      return;
    }

    if (room.players.filter((p) => p.connected).length >= MAX_PLAYERS) {
      this.sendError(ws, 'ROOM_FULL', 'Esta sala já está cheia (máximo 12 jogadores).');
      return;
    }

    this.detachBinding(ws);

    // Ensure readable unique nickname inside the room.
    const taken = new Set(room.players.filter((p) => p.connected).map((p) => p.nickname.toLowerCase()));
    let finalNickname = nickname;
    let suffix = 2;
    while (taken.has(finalNickname.toLowerCase())) {
      finalNickname = `${nickname.slice(0, 15)} ${suffix}`;
      suffix += 1;
    }

    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(24).toString('hex');

    const player: PlayerInternal = {
      id: playerId,
      sessionToken,
      nickname: finalNickname,
      color: this.pickNextColor(room),
      score: 0,
      roundScore: 0,
      wins: 0,
      connected: true,
      disconnectedAt: null,
      socket: ws,
    };

    room.players.push(player);
    room.allDisconnectedAt = null;
    this.bindings.set(ws, { roomCode: room.code, playerId });

    // If a round is active and there was no current turn player, give turn to the newcomer.
    if (room.phase === 'playing' && !room.currentTurnPlayerId && room.wordSetterId !== player.id) {
      room.currentTurnPlayerId = player.id;
    }

    this.send(ws, {
      type: 'session:ready',
      playerId,
      sessionToken,
      roomCode: room.code,
    });
    this.pushChat(room, makeSystemMessage(`${finalNickname} entrou na sala.`));
    this.broadcastState(room);
  }

  private onReconnect(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'room:reconnect' }>,
  ): void {
    const code = normalizeRoomCode(msg.code || '');
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'room:closed', message: 'A sala anterior não existe mais.' });
      return;
    }
    if (typeof msg.sessionToken !== 'string' || msg.sessionToken.length < 16) {
      this.sendError(ws, 'INVALID_SESSION', 'Sessão expirada. Entre novamente na sala.');
      return;
    }
    const player = room.players.find((p) => p.sessionToken === msg.sessionToken);
    if (!player) {
      this.send(ws, { type: 'room:closed', message: 'Sua vaga nesta sala expirou.' });
      return;
    }
    this.attachReconnectedPlayer(ws, room, player, player.nickname);
  }

  private attachReconnectedPlayer(
    ws: WebSocket,
    room: RoomInternal,
    player: PlayerInternal,
    nickname: string,
  ): void {
    this.detachBinding(ws);

    if (player.socket && player.socket !== ws && player.socket.readyState === 1) {
      this.bindings.delete(player.socket);
      try {
        player.socket.close();
      } catch {
        // Ignore close error on replaced socket.
      }
    }

    const wasDisconnected = !player.connected;
    player.nickname = nickname;
    player.socket = ws;
    player.connected = true;
    player.disconnectedAt = null;
    room.allDisconnectedAt = null;

    if (!room.players.some((p) => p.id === room.hostId && p.connected)) {
      room.hostId = player.id;
    }

    this.bindings.set(ws, { roomCode: room.code, playerId: player.id });
    this.send(ws, {
      type: 'session:ready',
      playerId: player.id,
      sessionToken: player.sessionToken,
      roomCode: room.code,
    });

    if (wasDisconnected) {
      this.pushChat(room, makeSystemMessage(`${player.nickname} voltou para a sala.`));
    }
    this.broadcastState(room);
  }

  private onLeaveRoom(ws: WebSocket, room: RoomInternal, player: PlayerInternal): void {
    this.bindings.delete(ws);
    room.players = room.players.filter((p) => p.id !== player.id);

    const connected = room.players.filter((p) => p.connected);
    if (connected.length === 0) {
      this.rooms.delete(room.code);
      return;
    }

    this.pushChat(room, makeSystemMessage(`${player.nickname} saiu da sala.`));

    if (room.hostId === player.id) {
      room.hostId = connected[0].id;
      this.pushChat(room, makeSystemMessage(`${connected[0].nickname} agora é o anfitrião.`));
    }

    if (room.phase === 'playing' && room.currentTurnPlayerId === player.id) {
      this.advanceTurn(room);
    }

    if (room.phase === 'picking_word' && room.wordSetterId === player.id) {
      const nextSetter = this.pickNextWordSetterId(room, null);
      if (nextSetter) {
        room.wordSetterId = nextSetter;
      }
    }

    if (room.phase === 'round_end' && room.nextWordSetterId === player.id) {
      room.nextWordSetterId = this.pickNextWordSetterId(room, null);
    }

    // If only 1 player remains mid-game, return cleanly to lobby so they can wait for others.
    if (connected.length < MIN_PLAYERS_TO_START && room.phase !== 'lobby' && room.phase !== 'finished') {
      room.phase = 'lobby';
      room.secretWord = '';
      room.hint = '';
      room.wordSetterId = null;
      room.currentTurnPlayerId = null;
      this.pushChat(room, makeSystemMessage('Voltando para o lobby para aguardar mais jogadores.'));
    }

    this.broadcastState(room);
  }

  private onUpdateSettings(
    ws: WebSocket,
    room: RoomInternal,
    player: PlayerInternal,
    msg: Extract<ClientMessage, { type: 'room:update_settings' }>,
  ): void {
    if (player.id !== room.hostId) {
      this.sendError(ws, 'NOT_HOST', 'Apenas o anfitrião pode mudar as configurações.');
      return;
    }
    if (room.phase !== 'lobby') {
      this.sendError(ws, 'GAME_ACTIVE', 'Só é possível alterar as configurações no lobby.');
      return;
    }

    if (msg.mode === 'preset' || msg.mode === 'relay') {
      room.mode = msg.mode;
    }
    if (msg.category && WORD_CATEGORIES.includes(msg.category)) {
      room.category = msg.category;
    }
    if (typeof msg.totalRounds === 'number' && Number.isFinite(msg.totalRounds)) {
      room.totalRounds = clampRounds(msg.totalRounds, room.totalRounds);
    }

    this.broadcastState(room);
  }

  private startMatch(ws: WebSocket, room: RoomInternal): boolean {
    const connected = room.players.filter((p) => p.connected);
    if (connected.length < MIN_PLAYERS_TO_START) {
      this.sendError(
        ws,
        'NOT_ENOUGH_PLAYERS',
        'Convide pelo menos mais 1 amigo para começar a partida.',
      );
      return false;
    }

    // Keep only connected players when starting a fresh match.
    room.players = connected;
    for (const p of room.players) {
      p.score = 0;
      p.roundScore = 0;
      p.wins = 0;
    }

    room.roundNumber = 1;
    room.wordsSolvedCount = 0;
    room.usedWords.clear();
    room.turnOffset = 0;
    room.roundSummary = null;
    room.lastAction = null;

    if (room.mode === 'preset') {
      this.startPresetRound(room);
    } else {
      this.startRelayWordPick(room, room.players[0].id);
    }
    return true;
  }

  private onStartGame(ws: WebSocket, room: RoomInternal, player: PlayerInternal): void {
    if (player.id !== room.hostId) {
      this.sendError(ws, 'NOT_HOST', 'Apenas o anfitrião pode iniciar a partida.');
      return;
    }
    if (room.phase !== 'lobby') {
      return;
    }
    this.startMatch(ws, room);
  }

  private onSetWord(
    ws: WebSocket,
    room: RoomInternal,
    player: PlayerInternal,
    msg: Extract<ClientMessage, { type: 'game:set_word' }>,
  ): void {
    if (room.phase !== 'picking_word' || room.mode !== 'relay') {
      return;
    }
    if (room.wordSetterId !== player.id) {
      this.sendError(ws, 'NOT_SETTER', 'Agora é a vez de outro jogador escolher a palavra.');
      return;
    }

    const validation = validateSecretWord(typeof msg.word === 'string' ? msg.word : '');
    if (!validation.valid) {
      this.sendError(ws, 'INVALID_WORD', validation.error || 'Palavra inválida.');
      return;
    }

    const hintValidation = validateHint(typeof msg.hint === 'string' ? msg.hint : '');
    if (!hintValidation.valid) {
      this.sendError(ws, 'INVALID_HINT', hintValidation.error || 'Escreva uma dica sobre o que é a palavra.');
      return;
    }

    const hint = hintValidation.cleaned;
    if (normalizeText(hint).includes(normalizeText(validation.cleaned))) {
      this.sendError(ws, 'HINT_CONTAINS_WORD', 'A dica não pode conter a própria palavra secreta.');
      return;
    }

    room.secretWord = validation.cleaned;
    room.hint = hint;
    room.roundCategory = 'Dica do mestre';
    room.guessedCorrect.clear();
    room.guessedWrong.clear();
    room.errors = 0;
    room.roundSummary = null;
    room.phase = 'playing';

    const guessers = this.getConnectedGuessers(room);
    if (guessers.length > 0) {
      const setterIdx = room.players.findIndex((p) => p.id === player.id);
      const next = room.players[(setterIdx + 1) % room.players.length];
      room.currentTurnPlayerId =
        next && next.connected && next.id !== player.id ? next.id : guessers[0].id;
    } else {
      room.currentTurnPlayerId = null;
    }

    room.lastAction = {
      playerId: player.id,
      nickname: player.nickname,
      kind: 'word_set',
      value: `${Array.from(room.secretWord).filter((c) => isGuessableChar(c)).length} letras`,
      timestamp: Date.now(),
    };

    this.pushChat(room, makeSystemMessage(`${player.nickname} definiu a palavra! Valendo!`));
    this.broadcastState(room);
  }

  private onGuessLetter(
    ws: WebSocket,
    room: RoomInternal,
    player: PlayerInternal,
    msg: Extract<ClientMessage, { type: 'game:guess_letter' }>,
  ): void {
    if (room.phase !== 'playing') return;
    if (room.mode === 'relay' && room.wordSetterId === player.id) {
      this.sendError(ws, 'IS_SETTER', 'Você escolheu esta palavra — torça para a galera errar!');
      return;
    }
    if (room.currentTurnPlayerId !== player.id) {
      this.sendError(ws, 'NOT_YOUR_TURN', 'Aguarde sua vez de tentar uma letra.');
      return;
    }

    const rawLetter = typeof msg.letter === 'string' ? msg.letter.trim() : '';
    const letter = normalizeText(rawLetter);
    if (letter.length !== 1 || letter < 'A' || letter > 'Z') {
      this.sendError(ws, 'INVALID_LETTER', 'Escolha uma letra de A a Z.');
      return;
    }

    if (room.guessedCorrect.has(letter) || room.guessedWrong.has(letter)) {
      this.sendError(ws, 'ALREADY_GUESSED', `A letra ${letter} já foi tentada.`);
      return;
    }

    let hitCount = 0;
    for (const ch of room.secretWord) {
      if (ch === ' ' || ch === '-') continue;
      if (normalizeText(ch) === letter) {
        hitCount += 1;
      }
    }

    if (hitCount > 0) {
      room.guessedCorrect.add(letter);
      let points = hitCount * 20;
      const solved = this.isWordSolved(room);
      if (solved) {
        points += 40;
      }
      player.score += points;
      player.roundScore += points;
      room.lastAction = {
        playerId: player.id,
        nickname: player.nickname,
        kind: 'letter_hit',
        value: letter,
        points,
        timestamp: Date.now(),
      };

      if (solved) {
        this.finishRound(room, 'won', player);
        return;
      }
      // On hit, the player keeps the turn!
      this.broadcastState(room);
    } else {
      room.guessedWrong.add(letter);
      room.errors += 1;

      const setter = this.getPlayerById(room, room.wordSetterId);
      if (room.mode === 'relay' && setter) {
        setter.score += 15;
        setter.roundScore += 15;
      }

      if (room.errors >= MAX_ERRORS) {
        room.lastAction = {
          playerId: player.id,
          nickname: player.nickname,
          kind: 'letter_miss',
          value: letter,
          timestamp: Date.now(),
        };
        this.finishRound(room, 'lost', null);
        return;
      }

      this.advanceTurn(room);
      const nextPlayer = this.getPlayerById(room, room.currentTurnPlayerId);
      room.lastAction = {
        playerId: player.id,
        nickname: player.nickname,
        kind: 'letter_miss',
        value: letter,
        passedToNickname: nextPlayer?.nickname,
        timestamp: Date.now(),
      };
      this.broadcastState(room);
    }
  }

  private onGuessWord(
    ws: WebSocket,
    room: RoomInternal,
    player: PlayerInternal,
    msg: Extract<ClientMessage, { type: 'game:guess_word' }>,
  ): void {
    if (room.phase !== 'playing') return;
    if (room.mode === 'relay' && room.wordSetterId === player.id) {
      this.sendError(ws, 'IS_SETTER', 'Você escolheu esta palavra!');
      return;
    }
    if (room.currentTurnPlayerId !== player.id) {
      this.sendError(ws, 'NOT_YOUR_TURN', 'Aguarde sua vez para chutar a palavra inteira.');
      return;
    }

    const validation = validateSecretWord(typeof msg.word === 'string' ? msg.word : '');
    if (!validation.valid) {
      this.sendError(ws, 'INVALID_WORD', validation.error || 'Digite uma palavra válida.');
      return;
    }

    const normalizedGuess = normalizeText(validation.cleaned);
    const normalizedSecret = normalizeText(room.secretWord);

    if (normalizedGuess === normalizedSecret) {
      let remainingLetters = 0;
      for (const ch of room.secretWord) {
        if (ch === ' ' || ch === '-') continue;
        const norm = normalizeText(ch);
        if (!room.guessedCorrect.has(norm)) {
          remainingLetters += 1;
          room.guessedCorrect.add(norm);
        }
      }
      const bonus = Math.max(80, remainingLetters * 30 + 40);
      player.score += bonus;
      player.roundScore += bonus;
      room.lastAction = {
        playerId: player.id,
        nickname: player.nickname,
        kind: 'word_hit',
        value: room.secretWord,
        points: bonus,
        timestamp: Date.now(),
      };
      this.finishRound(room, 'won', player);
    } else {
      room.errors += 1;
      const setter = this.getPlayerById(room, room.wordSetterId);
      if (room.mode === 'relay' && setter) {
        setter.score += 15;
        setter.roundScore += 15;
      }

      this.pushChat(
        room,
        makeSystemMessage(`${player.nickname} chutou "${validation.cleaned}" e errou!`),
      );

      if (room.errors >= MAX_ERRORS) {
        room.lastAction = {
          playerId: player.id,
          nickname: player.nickname,
          kind: 'word_miss',
          value: validation.cleaned,
          timestamp: Date.now(),
        };
        this.finishRound(room, 'lost', null);
        return;
      }

      this.advanceTurn(room);
      const nextPlayer = this.getPlayerById(room, room.currentTurnPlayerId);
      room.lastAction = {
        playerId: player.id,
        nickname: player.nickname,
        kind: 'word_miss',
        value: validation.cleaned,
        passedToNickname: nextPlayer?.nickname,
        timestamp: Date.now(),
      };
      this.broadcastState(room);
    }
  }

  private onNextRound(ws: WebSocket, room: RoomInternal, player: PlayerInternal): void {
    if (room.phase !== 'round_end') return;
    if (player.id !== room.hostId) {
      this.sendError(ws, 'NOT_HOST', 'Aguarde o anfitrião avançar a rodada.');
      return;
    }

    if (room.roundNumber >= room.totalRounds) {
      room.phase = 'finished';
      room.wordSetterId = null;
      room.currentTurnPlayerId = null;
      room.nextWordSetterId = null;
      this.pushChat(room, makeSystemMessage('Fim de partida! Confira o pódio final.'));
      this.broadcastState(room);
      return;
    }

    room.roundNumber += 1;
    if (room.mode === 'preset') {
      this.startPresetRound(room);
    } else {
      const nextSetterId =
        room.nextWordSetterId &&
        room.players.some((p) => p.id === room.nextWordSetterId && p.connected)
          ? room.nextWordSetterId
          : this.pickNextWordSetterId(room, room.wordSetterId);
      if (!nextSetterId) {
        room.phase = 'lobby';
        this.broadcastState(room);
        return;
      }
      this.startRelayWordPick(room, nextSetterId);
    }
  }

  private onRematch(ws: WebSocket, room: RoomInternal, player: PlayerInternal): void {
    if (room.phase !== 'finished') return;
    if (player.id !== room.hostId) {
      this.sendError(ws, 'NOT_HOST', 'Apenas o anfitrião pode iniciar outra partida.');
      return;
    }
    const connected = room.players.filter((p) => p.connected);
    if (connected.length < MIN_PLAYERS_TO_START) {
      room.phase = 'lobby';
      room.players = connected;
      for (const p of room.players) {
        p.score = 0;
        p.roundScore = 0;
        p.wins = 0;
      }
      this.sendError(ws, 'NOT_ENOUGH_PLAYERS', 'Convide mais amigos para começar nova partida.');
      this.broadcastState(room);
      return;
    }
    this.startMatch(ws, room);
  }

  private onChatSend(
    ws: WebSocket,
    room: RoomInternal,
    player: PlayerInternal,
    msg: Extract<ClientMessage, { type: 'chat:send' }>,
  ): void {
    const text = sanitizeChatText(msg.text);
    if (!text) return;

    // Prevent the word setter from accidentally typing the secret word in chat during play.
    if (
      room.phase === 'playing' &&
      room.mode === 'relay' &&
      room.wordSetterId === player.id &&
      room.secretWord.length >= 2 &&
      normalizeText(text).includes(normalizeText(room.secretWord))
    ) {
      this.sendError(ws, 'SPOILER_BLOCKED', 'Opa! Sua mensagem contém a palavra secreta.');
      return;
    }

    const chatMsg: ChatMessage = {
      id: crypto.randomUUID(),
      type: 'user',
      playerId: player.id,
      nickname: player.nickname,
      color: player.color,
      text,
      timestamp: Date.now(),
    };
    room.lastActivityAt = Date.now();
    this.pushChat(room, chatMsg);
  }

  private cleanupStaleRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const hasConnected = room.players.some((p) => p.connected);
      if (!hasConnected && room.allDisconnectedAt && now - room.allDisconnectedAt > EMPTY_ROOM_MS) {
        this.rooms.delete(code);
        continue;
      }
      if (now - room.lastActivityAt > STALE_ROOM_MS) {
        for (const p of room.players) {
          this.send(p.socket, { type: 'room:closed', message: 'A sala foi encerrada por inatividade.' });
        }
        this.rooms.delete(code);
      }
    }
  }
}
