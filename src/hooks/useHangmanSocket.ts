import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeRoomCode } from '../shared/types.ts';
import type {
  ChatMessage,
  ClientMessage,
  GameMode,
  RoomStatePublic,
  ServerMessage,
  WordCategory,
} from '../shared/types.ts';

interface StoredSession {
  playerId: string;
  sessionToken: string;
  roomCode: string;
  nickname: string;
}

const SESSION_KEY = 'forca_na_folha_session_v1';
const NICK_KEY = 'forca_na_folha_nickname_v1';

function readStoredSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (parsed.playerId && parsed.sessionToken && parsed.roomCode) {
      return {
        playerId: parsed.playerId,
        sessionToken: parsed.sessionToken,
        roomCode: normalizeRoomCode(parsed.roomCode),
        nickname: parsed.nickname || '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage unavailability.
  }
}

export function readInitialRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('sala') || params.get('room') || '';
    return normalizeRoomCode(raw);
  } catch {
    return '';
  }
}

function updateUrlRoomCode(code: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('sala', code);
    } else {
      url.searchParams.delete('sala');
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API restrictions.
  }
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export function useHangmanSocket() {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [roomState, setRoomState] = useState<RoomStatePublic | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptsRef = useRef(0);
  const unmountedRef = useRef(false);
  const sessionRef = useRef<StoredSession | null>(readStoredSession());
  const pendingNicknameRef = useRef<string>('');
  const pendingQueueRef = useRef<ClientMessage[]>([]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
    }, 4500);
  }, []);

  const clearNotice = useCallback(() => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setNotice(null);
  }, []);

  const sendRaw = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    if (msg.type === 'room:create' || msg.type === 'room:join') {
      pendingQueueRef.current = [msg];
    }
    return false;
  }, []);

  const connect = useCallback(() => {
    if (unmountedRef.current) return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    setConnectionStatus(attemptsRef.current > 0 ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (unmountedRef.current) {
        ws.close();
        return;
      }
      attemptsRef.current = 0;
      setConnectionStatus('connected');

      // Flush queued create/join actions if user clicked while connecting.
      if (pendingQueueRef.current.length > 0) {
        const queued = pendingQueueRef.current;
        pendingQueueRef.current = [];
        for (const item of queued) {
          ws.send(JSON.stringify(item));
        }
      } else if (sessionRef.current) {
        // Attempt seamless session reconnect only if URL matches or is empty.
        const urlCode = readInitialRoomCodeFromUrl();
        const stored = sessionRef.current;
        if (!urlCode || urlCode === stored.roomCode) {
          ws.send(
            JSON.stringify({
              type: 'room:reconnect',
              code: stored.roomCode,
              sessionToken: stored.sessionToken,
            } satisfies ClientMessage),
          );
        } else {
          sessionRef.current = null;
          saveStoredSession(null);
        }
      }

      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      let data: ServerMessage;
      try {
        data = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }

      switch (data.type) {
        case 'session:ready': {
          const nextSession: StoredSession = {
            playerId: data.playerId,
            sessionToken: data.sessionToken,
            roomCode: data.roomCode,
            nickname: pendingNicknameRef.current || sessionRef.current?.nickname || '',
          };
          sessionRef.current = nextSession;
          saveStoredSession(nextSession);
          setPlayerId(data.playerId);
          setIsBusy(false);
          updateUrlRoomCode(data.roomCode);
          break;
        }
        case 'room:state': {
          setRoomState(data.state);
          setIsBusy(false);
          break;
        }
        case 'chat:message': {
          const incoming: ChatMessage = data.message;
          setRoomState((prev) => {
            if (!prev) return prev;
            if (prev.chat.some((m) => m.id === incoming.id)) return prev;
            return {
              ...prev,
              chat: [...prev.chat.slice(-59), incoming],
            };
          });
          break;
        }
        case 'error:notice': {
          setIsBusy(false);
          showNotice(data.message);
          break;
        }
        case 'room:closed': {
          setIsBusy(false);
          sessionRef.current = null;
          saveStoredSession(null);
          setRoomState(null);
          setPlayerId(null);
          updateUrlRoomCode(null);
          showNotice(data.message);
          break;
        }
        case 'pong':
          break;
      }
    };

    ws.onclose = () => {
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      wsRef.current = null;
      if (unmountedRef.current) return;

      attemptsRef.current += 1;
      const delay = Math.min(6000, 800 * Math.pow(1.6, attemptsRef.current - 1));
      setConnectionStatus('reconnecting');
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => {
        connect();
      }, delay);
    };

    ws.onerror = () => {
      // onclose handles retry cleanly.
    };
  }, [showNotice]);

  useEffect(() => {
    unmountedRef.current = false;
    connect();
    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const createRoom = useCallback(
    (nickname: string, mode: GameMode, category: WordCategory, totalRounds: number) => {
      const cleanedNick = nickname.trim();
      if (cleanedNick.length < 2) {
        showNotice('Digite um apelido com pelo menos 2 letras.');
        return;
      }
      try {
        window.localStorage.setItem(NICK_KEY, cleanedNick);
      } catch {
        // Ignore.
      }
      pendingNicknameRef.current = cleanedNick;
      setIsBusy(true);
      clearNotice();
      sendRaw({
        type: 'room:create',
        nickname: cleanedNick,
        mode,
        category,
        totalRounds,
      });
    },
    [clearNotice, sendRaw, showNotice],
  );

  const joinRoom = useCallback(
    (code: string, nickname: string) => {
      const cleanedCode = normalizeRoomCode(code);
      const cleanedNick = nickname.trim();
      if (cleanedNick.length < 2) {
        showNotice('Digite um apelido com pelo menos 2 letras.');
        return;
      }
      if (cleanedCode.length !== 5) {
        showNotice('O código da sala precisa ter 5 caracteres.');
        return;
      }
      try {
        window.localStorage.setItem(NICK_KEY, cleanedNick);
      } catch {
        // Ignore.
      }
      pendingNicknameRef.current = cleanedNick;
      setIsBusy(true);
      clearNotice();
      const stored = sessionRef.current;
      sendRaw({
        type: 'room:join',
        code: cleanedCode,
        nickname: cleanedNick,
        sessionToken: stored && stored.roomCode === cleanedCode ? stored.sessionToken : undefined,
      });
    },
    [clearNotice, sendRaw, showNotice],
  );

  const leaveRoom = useCallback(() => {
    sendRaw({ type: 'room:leave' });
    sessionRef.current = null;
    saveStoredSession(null);
    setRoomState(null);
    setPlayerId(null);
    updateUrlRoomCode(null);
    clearNotice();
  }, [clearNotice, sendRaw]);

  const updateSettings = useCallback(
    (settings: { mode?: GameMode; category?: WordCategory; totalRounds?: number }) => {
      sendRaw({ type: 'room:update_settings', ...settings });
    },
    [sendRaw],
  );

  const startGame = useCallback(() => {
    sendRaw({ type: 'game:start' });
  }, [sendRaw]);

  const setWord = useCallback(
    (word: string, hint: string) => {
      sendRaw({ type: 'game:set_word', word, hint });
    },
    [sendRaw],
  );

  const guessLetter = useCallback(
    (letter: string) => {
      sendRaw({ type: 'game:guess_letter', letter });
    },
    [sendRaw],
  );

  const guessWord = useCallback(
    (word: string) => {
      sendRaw({ type: 'game:guess_word', word });
    },
    [sendRaw],
  );

  const nextRound = useCallback(() => {
    sendRaw({ type: 'game:next_round' });
  }, [sendRaw]);

  const rematch = useCallback(() => {
    sendRaw({ type: 'game:rematch' });
  }, [sendRaw]);

  const sendChat = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      sendRaw({ type: 'chat:send', text: cleaned });
    },
    [sendRaw],
  );

  return {
    connectionStatus,
    roomState,
    playerId,
    notice,
    isBusy,
    clearNotice,
    showNotice,
    createRoom,
    joinRoom,
    leaveRoom,
    updateSettings,
    startGame,
    setWord,
    guessLetter,
    guessWord,
    nextRound,
    rematch,
    sendChat,
  };
}

export function readSavedNickname(): string {
  try {
    return window.localStorage.getItem(NICK_KEY) || '';
  } catch {
    return '';
  }
}
