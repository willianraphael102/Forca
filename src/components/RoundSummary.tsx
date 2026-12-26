import { ArrowRight, CheckCircle2, Trophy, XCircle } from 'lucide-react';
import type { RoomStatePublic } from '../shared/types.ts';

interface RoundSummaryProps {
  room: RoomStatePublic;
  playerId: string | null;
  onNextRound: () => void;
}

export function RoundSummary({ room, playerId, onNextRound }: RoundSummaryProps) {
  const summary = room.roundSummary;
  if (!summary) return null;

  const isHost = room.hostId === playerId;
  const isLastRound = room.roundNumber >= room.totalRounds;
  const nextSetter = room.players.find((p) => p.id === room.nextWordSetterId);

  const earners = room.players
    .filter((p) => (summary.pointsByPlayer[p.id] || 0) > 0)
    .sort((a, b) => (summary.pointsByPlayer[b.id] || 0) - (summary.pointsByPlayer[a.id] || 0));

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-[var(--color-paper-warm)]/80 p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {summary.outcome === 'won' ? (
            <CheckCircle2
              className="mt-0.5 h-6 w-6 shrink-0 text-[var(--color-ink-green)]"
              aria-hidden="true"
            />
          ) : (
            <XCircle
              className="mt-0.5 h-6 w-6 shrink-0 text-[var(--color-ink-red)]"
              aria-hidden="true"
            />
          )}

          <div>
            <h2 className="font-hand text-2xl font-bold text-[var(--color-ink)]">
              {summary.outcome === 'won'
                ? `${summary.solvedByNickname || 'A galera'} acertou a palavra!`
                : 'A forca fechou nesta rodada!'}
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)]">
              Palavra:{' '}
              <span className="font-semibold text-[var(--color-ink)]">
                {summary.secretWord}
              </span>
              {summary.wordSetterNickname && (
                <>
                  {' '}
                  · Escolhida por {summary.wordSetterNickname}
                </>
              )}
            </p>
          </div>
        </div>

        {isHost ? (
          <button
            type="button"
            onClick={onNextRound}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--color-ink-blue)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-ink-blue-dark)]"
          >
            {isLastRound ? (
              <>
                <Trophy className="h-4 w-4" aria-hidden="true" />
                Ver pódio final
              </>
            ) : (
              <>
                Próxima rodada
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        ) : (
          <span className="shrink-0 text-xs text-[var(--color-ink-muted)]">
            Aguardando o anfitrião avançar...
          </span>
        )}
      </div>

      {earners.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-slate-200/80 pt-3 text-sm">
          <span className="text-[var(--color-ink-muted)]">Pontos da rodada:</span>
          {earners.map((p) => (
            <span key={p.id} className="font-medium text-[var(--color-ink)]">
              {p.nickname}{' '}
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--color-ink-green)]">
                +{summary.pointsByPlayer[p.id]}
              </span>
            </span>
          ))}
        </div>
      )}

      {!isLastRound && room.mode === 'relay' && nextSetter && (
        <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
          Na próxima rodada, <strong className="text-[var(--color-ink)]">{nextSetter.nickname}</strong> escolhe a palavra.
        </p>
      )}
    </div>
  );
}
