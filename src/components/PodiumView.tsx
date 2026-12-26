import { RotateCcw, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import type { RoomStatePublic } from '../shared/types.ts';

interface PodiumViewProps {
  room: RoomStatePublic;
  playerId: string | null;
  onRematch: () => void;
  onLeave: () => void;
}

export function PodiumView({ room, playerId, onRematch, onLeave }: PodiumViewProps) {
  const isHost = room.hostId === playerId;

  const ranked = useMemo(() => {
    return [...room.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.nickname.localeCompare(b.nickname, 'pt-BR');
    });
  }, [room.players]);

  const topThree = ranked.slice(0, 3);
  const podiumOrder =
    topThree.length === 3
      ? [topThree[1], topThree[0], topThree[2]]
      : topThree.length === 2
        ? [topThree[1], topThree[0]]
        : topThree;

  return (
    <div className="paper-card-ink flex flex-col gap-6 rounded-2xl p-6 sm:p-8">
      <div className="text-center">
        <p className="text-sm text-[var(--color-ink-muted)]">
          Fim de partida · {room.totalRounds} rodadas · {room.wordsSolvedCount}{' '}
          {room.wordsSolvedCount === 1 ? 'palavra descoberta' : 'palavras descobertas'}
        </p>
        <h1 className="font-hand mt-1 text-5xl font-bold text-[var(--color-ink)]">
          <span className="highlighter-mark">Pódio final</span>
        </h1>
      </div>

      {/* Hand-drawn podium */}
      <div className="mx-auto flex w-full max-w-lg items-end justify-center gap-3 pt-4 sm:gap-5">
        {podiumOrder.map((player) => {
          const rankIndex = ranked.findIndex((p) => p.id === player.id) + 1;
          const heightClass =
            rankIndex === 1 ? 'h-32 bg-amber-100/80 border-amber-500' : rankIndex === 2 ? 'h-24 bg-slate-100 border-slate-400' : 'h-18 bg-orange-50 border-orange-300';

          return (
            <div key={player.id} className="flex flex-1 flex-col items-center">
              <div className="mb-2 text-center">
                {rankIndex === 1 && (
                  <Trophy className="mx-auto mb-1 h-6 w-6 text-amber-600" aria-hidden="true" />
                )}
                <div className="max-w-[120px] truncate font-hand text-2xl font-bold text-[var(--color-ink)]">
                  {player.nickname}
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-[var(--color-ink-blue)]">
                  {player.score} pts
                </div>
              </div>
              <div
                className={`flex w-full items-center justify-center rounded-t-lg border-2 border-b-0 font-hand text-3xl font-bold text-[var(--color-ink)] ${heightClass}`}
              >
                {rankIndex}º
              </div>
            </div>
          );
        })}
      </div>

      {/* Full scoreboard table */}
      <div className="overflow-x-auto border-t border-slate-200 pt-5">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-[var(--color-ink-muted)]">
              <th className="py-2 pr-3">Pos.</th>
              <th className="py-2 pr-3">Jogador</th>
              <th className="py-2 pr-3 text-right">Vitórias</th>
              <th className="py-2 text-right">Pontos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ranked.map((player, index) => (
              <tr
                key={player.id}
                className={player.id === playerId ? 'bg-amber-50/60' : ''}
              >
                <td className="py-2.5 pr-3 font-mono tabular-nums text-[var(--color-ink-muted)]">
                  {index + 1}º
                </td>
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: player.color }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-[var(--color-ink)]">
                      {player.nickname}
                    </span>
                    {player.id === playerId && (
                      <span className="text-xs text-[var(--color-ink-muted)]">(você)</span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[var(--color-ink-muted)]">
                  {player.wins}
                </td>
                <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-[var(--color-ink)]">
                  {player.score}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Actions */}
      <div className="flex flex-col-reverse items-center justify-between gap-3 border-t border-slate-200 pt-5 sm:flex-row">
        <button
          type="button"
          onClick={onLeave}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-[var(--color-ink)] transition-colors hover:border-slate-400 sm:w-auto"
        >
          Voltar ao início
        </button>

        {isHost ? (
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--color-ink-blue)] px-6 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-ink-blue-dark)] sm:w-auto"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Jogar novamente
          </button>
        ) : (
          <span className="text-sm text-[var(--color-ink-muted)]">
            Aguardando o anfitrião iniciar outra partida...
          </span>
        )}
      </div>
    </div>
  );
}
