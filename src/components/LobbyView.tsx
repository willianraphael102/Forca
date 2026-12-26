import { Check, Copy, Crown, Link2, Play, Users } from 'lucide-react';
import { useState } from 'react';
import {
  MIN_PLAYERS_TO_START,
  WORD_CATEGORIES,
} from '../shared/types.ts';
import type { GameMode, RoomStatePublic, WordCategory } from '../shared/types.ts';
import { RoundCountPicker } from './RoundCountPicker.tsx';

interface LobbyViewProps {
  room: RoomStatePublic;
  playerId: string | null;
  onUpdateSettings: (settings: {
    mode?: GameMode;
    category?: WordCategory;
    totalRounds?: number;
  }) => void;
  onStartGame: () => void;
  onCopyLink: () => Promise<boolean>;
  onCopyCode: () => Promise<boolean>;
}

export function LobbyView({
  room,
  playerId,
  onUpdateSettings,
  onStartGame,
  onCopyLink,
  onCopyCode,
}: LobbyViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isHost = room.hostId === playerId;
  const connectedCount = room.players.filter((p) => p.connected).length;
  const canStart = isHost && connectedCount >= MIN_PLAYERS_TO_START;

  const handleCopyLink = async () => {
    const ok = await onCopyLink();
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyCode = async () => {
    const ok = await onCopyCode();
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div className="paper-card-ink flex flex-col gap-6 rounded-2xl p-6 sm:p-8">
      {/* Room header + invite code */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-[var(--color-ink-muted)]">
            Sala de espera · {connectedCount}{' '}
            {connectedCount === 1 ? 'jogador online' : 'jogadores online'}
          </p>
          <h1 className="font-hand mt-1 text-4xl font-bold text-[var(--color-ink)]">
            Chame a galera para a folha
          </h1>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex items-center gap-3">
            <span className="font-mono text-3xl font-semibold tracking-widest text-[var(--color-ink-blue)] tabular-nums">
              {room.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              aria-label="Copiar código da sala"
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:border-[var(--color-ink-blue)] hover:text-[var(--color-ink-blue)]"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--color-ink-green)]" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Código
                </>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-sm font-medium text-[var(--color-ink-blue)] underline-offset-4 hover:underline"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 text-[var(--color-ink-green)]" aria-hidden="true" />
                Link copiado para a área de transferência
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Copiar link de convite
              </>
            )}
          </button>
        </div>
      </div>

      {/* Players roster */}
      <div>
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)]">
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Na sala agora ({room.players.length}/12)</span>
        </div>

        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {room.players.map((player) => (
            <li
              key={player.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
                player.id === playerId
                  ? 'border-[var(--color-ink-blue)]/40 bg-blue-50/50'
                  : 'border-slate-200 bg-[var(--color-paper)]'
              } ${!player.connected ? 'opacity-50' : ''}`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: player.color }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-[var(--color-ink)]">
                  {player.nickname}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
                {player.isHost && (
                  <Crown className="h-3.5 w-3.5 text-amber-600" aria-label="Anfitrião" />
                )}
                {player.id === playerId && <span>Você</span>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Match settings */}
      <div className="border-t border-slate-200 pt-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-hand text-2xl font-bold text-[var(--color-ink)]">
            Configurações da partida
          </h2>
          {!isHost && (
            <span className="text-xs text-[var(--color-ink-muted)]">
              Apenas o anfitrião pode editar
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
              Modo
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--color-paper-warm)] p-1">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ mode: 'preset' })}
                className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-2 text-xs font-semibold transition-colors disabled:cursor-default ${
                  room.mode === 'preset'
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                Prontas
              </button>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateSettings({ mode: 'relay' })}
                className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-2 text-xs font-semibold transition-colors disabled:cursor-default ${
                  room.mode === 'relay'
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                Revezamento
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="lobby-category"
              className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Categoria
            </label>
            <select
              id="lobby-category"
              disabled={!isHost || room.mode === 'relay'}
              value={room.category}
              onChange={(e) => onUpdateSettings({ category: e.target.value as WordCategory })}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[var(--color-ink)] disabled:bg-slate-50 disabled:text-slate-400"
            >
              {WORD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {room.mode === 'relay' ? 'Definida pelo mestre' : cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--color-ink-muted)]">
              Número de rodadas
            </span>
            <RoundCountPicker
              value={room.totalRounds}
              disabled={!isHost}
              playerCountForShortcut={room.mode === 'relay' ? connectedCount : undefined}
              onChange={(count) => onUpdateSettings({ totalRounds: count })}
              compact
            />
          </div>
        </div>

        {room.mode === 'relay' && room.players.length >= 2 && (
          <p className="mt-4 text-xs text-[var(--color-ink-muted)]">
            <strong className="font-semibold text-[var(--color-ink)]">Ordem do revezamento:</strong>{' '}
            {room.players
              .filter((p) => p.connected)
              .map((p) => p.nickname)
              .join(' → ')}{' '}
            → e depois repete. Em cada rodada, quem erra a letra passa a vez; quem acerta continua.
          </p>
        )}
      </div>

      {/* Start action */}
      <div className="flex flex-col items-start justify-between gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
        <p className="text-sm text-[var(--color-ink-muted)]">
          {connectedCount < MIN_PLAYERS_TO_START
            ? 'Aguardando pelo menos mais 1 jogador entrar na sala para começar.'
            : isHost
              ? 'Tudo pronto! Quando todos chegarem, clique em começar.'
              : 'Aguardando o anfitrião iniciar a partida.'}
        </p>

        {isHost && (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStartGame}
            className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--color-ink-blue)] px-6 text-base font-semibold text-white transition-colors hover:bg-[var(--color-ink-blue-dark)] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Começar partida
          </button>
        )}
      </div>
    </div>
  );
}
