import {
  ArrowRightCircle,
  Check,
  CheckCircle2,
  Lightbulb,
  Link2,
  LogOut,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { AlphabetPad } from './components/AlphabetPad.tsx';
import { HangmanCanvas } from './components/HangmanCanvas.tsx';
import { LandingView } from './components/LandingView.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { PodiumView } from './components/PodiumView.tsx';
import { RoomSidebar } from './components/RoomSidebar.tsx';
import { RoundSummary } from './components/RoundSummary.tsx';
import { WordBoard } from './components/WordBoard.tsx';
import { WordPickerView } from './components/WordPickerView.tsx';
import {
  readInitialRoomCodeFromUrl,
  readSavedNickname,
  useHangmanSocket,
} from './hooks/useHangmanSocket.ts';

function copyTextFallback(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const {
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
  } = useHangmanSocket();

  const [initialNickname] = useState(() => readSavedNickname());
  const [initialJoinCode] = useState(() => readInitialRoomCodeFromUrl());
  const [headerCopied, setHeaderCopied] = useState(false);

  const copyToClipboard = useCallback(
    async (text: string, label: string): Promise<boolean> => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {
        // Fallback below.
      }
      const ok = copyTextFallback(text);
      if (!ok) {
        showNotice(`Não foi possível copiar o ${label} automaticamente.`);
      }
      return ok;
    },
    [showNotice],
  );

  const handleCopyLink = useCallback(async () => {
    if (!roomState) return false;
    const url = new URL(window.location.href);
    url.searchParams.set('sala', roomState.code);
    return copyToClipboard(url.toString(), 'link');
  }, [copyToClipboard, roomState]);

  const handleCopyCode = useCallback(async () => {
    if (!roomState) return false;
    return copyToClipboard(roomState.code, 'código');
  }, [copyToClipboard, roomState]);

  const handleHeaderCopy = async () => {
    const ok = await handleCopyLink();
    if (ok) {
      setHeaderCopied(true);
      setTimeout(() => setHeaderCopied(false), 1800);
    }
  };

  const turnPlayer = useMemo(() => {
    if (!roomState || !roomState.currentTurnPlayerId) return null;
    return roomState.players.find((p) => p.id === roomState.currentTurnPlayerId) || null;
  }, [roomState]);

  const setterPlayer = useMemo(() => {
    if (!roomState || !roomState.wordSetterId) return null;
    return roomState.players.find((p) => p.id === roomState.wordSetterId) || null;
  }, [roomState]);

  const isMyTurn =
    Boolean(roomState) &&
    roomState!.phase === 'playing' &&
    roomState!.currentTurnPlayerId === playerId;

  const isSetter =
    Boolean(roomState) &&
    roomState!.mode === 'relay' &&
    roomState!.wordSetterId === playerId;

  const canGuess = isMyTurn && !isSetter;

  const lastActionInfo = useMemo(() => {
    const action = roomState?.lastAction;
    if (!action) return null;
    switch (action.kind) {
      case 'letter_hit':
        return {
          tone: 'hit' as const,
          text: `${action.nickname} acertou "${action.value}" (+${action.points} pts) e continua jogando!`,
        };
      case 'letter_miss':
        return {
          tone: 'miss' as const,
          text: action.passedToNickname
            ? `Não tem "${action.value}"! ${action.nickname} passou a vez para ${action.passedToNickname}.`
            : `Não tem "${action.value}"! ${action.nickname} errou.`,
        };
      case 'word_miss':
        return {
          tone: 'miss' as const,
          text: action.passedToNickname
            ? `${action.nickname} chutou "${action.value}" e errou — passou a vez para ${action.passedToNickname}.`
            : `${action.nickname} chutou "${action.value}" e errou.`,
        };
      case 'word_hit':
        return {
          tone: 'hit' as const,
          text: `${action.nickname} acertou a palavra inteira (+${action.points} pts)!`,
        };
      case 'word_set':
        return {
          tone: 'info' as const,
          text: `${action.nickname} enviou a palavra (${action.value}) e a dica.`,
        };
      default:
        return null;
    }
  }, [roomState?.lastAction]);

  const orderedGuessers = useMemo(() => {
    if (!roomState) return [];
    return roomState.players.filter((p) => {
      if (!p.connected) return false;
      if (roomState.mode === 'relay' && p.id === roomState.wordSetterId) return false;
      return true;
    });
  }, [roomState]);

  return (
    <div className="notebook-margin-lines relative flex min-h-screen flex-col">
      {/* Clean 3-zone top bar */}
      <header className="relative z-10 border-b border-slate-200/80 bg-[var(--color-paper)]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              if (roomState) {
                e.preventDefault();
              }
            }}
            className="font-hand shrink-0 whitespace-nowrap text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl"
          >
            Forca na Folha
          </a>

          {roomState ? (
            <div className="hidden min-w-0 items-center gap-3 text-sm text-[var(--color-ink-muted)] sm:flex">
              <span className="whitespace-nowrap">
                Sala{' '}
                <strong className="font-mono font-semibold text-[var(--color-ink)]">
                  {roomState.code}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">
                {roomState.phase === 'lobby'
                  ? 'Aguardando jogadores'
                  : roomState.phase === 'finished'
                    ? 'Partida encerrada'
                    : `Rodada ${roomState.roundNumber} de ${roomState.totalRounds}`}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleHeaderCopy}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap font-medium text-[var(--color-ink-blue)] underline-offset-4 hover:underline"
              >
                {headerCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--color-ink-green)]" aria-hidden="true" />
                    Link copiado
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Copiar link
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-6 text-sm text-[var(--color-ink-muted)] md:flex">
              <span className="whitespace-nowrap">Revezamento</span>
              <span className="whitespace-nowrap">Palavras prontas</span>
              <span className="whitespace-nowrap">Chat ao vivo</span>
            </div>
          )}

          <div className="flex shrink-0 items-center gap-3">
            {connectionStatus === 'reconnecting' && (
              <span className="whitespace-nowrap text-xs font-medium text-amber-700">
                Reconectando...
              </span>
            )}
            {roomState ? (
              <button
                type="button"
                onClick={leaveRoom}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink-red)] hover:text-[var(--color-ink-red)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sair
              </button>
            ) : (
              <span className="whitespace-nowrap text-xs text-[var(--color-ink-muted)]">
                {connectionStatus === 'connected' ? 'Pronto para jogar' : 'Conectando...'}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main viewport */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-5 sm:px-6 sm:py-7">
        {/* Inline toast notice */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-[var(--color-ink-red)]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={clearNotice}
              aria-label="Fechar aviso"
              className="shrink-0 cursor-pointer rounded p-1 hover:bg-red-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {!roomState ? (
          <LandingView
            initialNickname={initialNickname}
            initialJoinCode={initialJoinCode}
            isBusy={isBusy}
            onCreateRoom={createRoom}
            onJoinRoom={joinRoom}
          />
        ) : (
          <div className="grid flex-1 items-start gap-6 lg:grid-cols-12">
            {/* Primary game sheet */}
            <div className="min-w-0 lg:col-span-8">
              {roomState.phase === 'lobby' && (
                <LobbyView
                  room={roomState}
                  playerId={playerId}
                  onUpdateSettings={updateSettings}
                  onStartGame={startGame}
                  onCopyLink={handleCopyLink}
                  onCopyCode={handleCopyCode}
                />
              )}

              {roomState.phase === 'picking_word' && (
                <WordPickerView
                  room={roomState}
                  playerId={playerId}
                  onSetWord={setWord}
                />
              )}

              {(roomState.phase === 'playing' || roomState.phase === 'round_end') && (
                <div className="paper-card-ink rounded-2xl p-5 sm:p-7">
                  {/* Unboxed metadata line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 text-sm text-[var(--color-ink-muted)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{roomState.roundCategory}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Rodada {roomState.roundNumber}/{roomState.totalRounds}
                      </span>
                      {setterPlayer && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Mestre: {setterPlayer.nickname}</span>
                        </>
                      )}
                    </div>

                    {roomState.phase === 'playing' && (
                      <div className="font-semibold text-[var(--color-ink)]">
                        {isSetter
                          ? 'Você é o mestre da rodada'
                          : isMyTurn
                            ? 'Sua vez de escolher!'
                            : `Vez de ${turnPlayer?.nickname || 'outro jogador'}`}
                      </div>
                    )}
                  </div>

                  {/* Active turn spotlight line + last action feedback */}
                  {roomState.phase === 'playing' && (
                    <div className="mt-4 space-y-2.5">
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm ${
                          isMyTurn
                            ? 'border border-[var(--color-ink-blue)]/35 bg-blue-50/80 text-[var(--color-ink-blue-dark)]'
                            : 'bg-[var(--color-paper-warm)] text-[var(--color-ink-muted)]'
                        }`}
                      >
                        <span className="font-medium">
                          {isSetter
                            ? 'Você é o mestre da rodada. Cada letra errada te rende +15 pontos.'
                            : isMyTurn
                              ? 'Sua vez! Se acertar a letra, você continua jogando; se errar, passa a vez.'
                              : `Aguarde ${turnPlayer?.nickname || 'o próximo jogador'} tentar uma letra.`}
                        </span>
                      </div>

                      {lastActionInfo && (
                        <div
                          role="status"
                          aria-live="polite"
                          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ${
                            lastActionInfo.tone === 'hit'
                              ? 'border border-emerald-200 bg-emerald-50/90 text-[var(--color-ink-green)]'
                              : lastActionInfo.tone === 'miss'
                                ? 'border border-red-200 bg-red-50/90 text-[var(--color-ink-red)]'
                                : 'border border-slate-200 bg-white text-[var(--color-ink-muted)]'
                          }`}
                        >
                          {lastActionInfo.tone === 'hit' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : lastActionInfo.tone === 'miss' ? (
                            <ArrowRightCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : null}
                          <span>{lastActionInfo.text}</span>
                        </div>
                      )}

                      {orderedGuessers.length >= 2 && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                          <span className="font-medium text-[var(--color-ink)]">Revezamento:</span>
                          {orderedGuessers.map((p, idx) => {
                            const active = p.id === roomState.currentTurnPlayerId;
                            return (
                              <span key={p.id} className="inline-flex items-center gap-1.5">
                                <span
                                  className={
                                    active
                                      ? 'font-semibold text-[var(--color-ink-blue)] underline decoration-2 underline-offset-4'
                                      : ''
                                  }
                                >
                                  {p.id === playerId ? `${p.nickname} (você)` : p.nickname}
                                </span>
                                {idx < orderedGuessers.length - 1 && (
                                  <span aria-hidden="true">→</span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Main board: Hangman SVG + Word + Clue */}
                  <div className="mt-6 grid items-center gap-6 md:grid-cols-12">
                    <div className="flex justify-center md:col-span-5">
                      <HangmanCanvas
                        errors={roomState.errors}
                        maxErrors={roomState.maxErrors}
                        outcome={roomState.roundSummary?.outcome || null}
                      />
                    </div>

                    <div className="flex flex-col items-center justify-center md:col-span-7">
                      <WordBoard
                        maskedWord={roomState.maskedWord}
                        revealWord={roomState.secretWord}
                        isSetterPreview={isSetter && roomState.phase === 'playing'}
                      />

                      {roomState.hint && (
                        <div className="mt-4 flex w-full max-w-md items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-[var(--color-ink)]">
                          <Lightbulb
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          <div>
                            <div className="text-xs font-semibold text-amber-800">
                              O que é · Dica da rodada
                            </div>
                            <p className="mt-0.5 leading-snug text-[var(--color-ink)]">
                              {roomState.hint}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Round summary OR alphabet keyboard */}
                  {roomState.phase === 'round_end' ? (
                    <RoundSummary
                      room={roomState}
                      playerId={playerId}
                      onNextRound={nextRound}
                    />
                  ) : (
                    <div className="mt-6 border-t border-slate-200 pt-5">
                      <AlphabetPad
                        guessedCorrect={roomState.guessedCorrect}
                        guessedWrong={roomState.guessedWrong}
                        canGuess={canGuess}
                        disabledReason={
                          isSetter
                            ? 'Você escolheu esta palavra'
                            : `Vez de ${turnPlayer?.nickname || 'outro jogador'}`
                        }
                        onGuessLetter={guessLetter}
                        onGuessWord={guessWord}
                      />
                    </div>
                  )}
                </div>
              )}

              {roomState.phase === 'finished' && (
                <PodiumView
                  room={roomState}
                  playerId={playerId}
                  onRematch={rematch}
                  onLeave={leaveRoom}
                />
              )}
            </div>

            {/* Ranking & live chat sidebar */}
            <div className="min-w-0 lg:col-span-4">
              <RoomSidebar
                room={roomState}
                playerId={playerId}
                onSendChat={sendChat}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
