import { Minus, Plus } from 'lucide-react';
import { MAX_ROUNDS, MIN_ROUNDS, ROUND_OPTIONS } from '../shared/types.ts';

interface RoundCountPickerProps {
  value: number;
  onChange: (next: number) => void;
  disabled?: boolean;
  playerCountForShortcut?: number;
  compact?: boolean;
}

export function RoundCountPicker({
  value,
  onChange,
  disabled = false,
  playerCountForShortcut,
  compact = false,
}: RoundCountPickerProps) {
  const clamp = (n: number) => Math.max(MIN_ROUNDS, Math.min(MAX_ROUNDS, Math.round(n)));

  const handleInputChange = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onChange(clamp(parsed));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
          <button
            type="button"
            disabled={disabled || value <= MIN_ROUNDS}
            onClick={() => onChange(clamp(value - 1))}
            aria-label="Diminuir rodadas"
            className="flex h-full w-10 cursor-pointer items-center justify-center border-r border-slate-200 text-[var(--color-ink)] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <input
            type="number"
            min={MIN_ROUNDS}
            max={MAX_ROUNDS}
            disabled={disabled}
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            aria-label="Quantidade de rodadas"
            className="h-full w-14 border-0 bg-white text-center font-mono text-sm font-semibold tabular-nums text-[var(--color-ink)] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
          />
          <button
            type="button"
            disabled={disabled || value >= MAX_ROUNDS}
            onClick={() => onChange(clamp(value + 1))}
            aria-label="Aumentar rodadas"
            className="flex h-full w-10 cursor-pointer items-center justify-center border-l border-slate-200 text-[var(--color-ink)] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <span className="text-xs text-[var(--color-ink-muted)]">
          {compact ? '1–20' : `de ${MIN_ROUNDS} a ${MAX_ROUNDS}`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {ROUND_OPTIONS.map((count) => (
          <button
            key={count}
            type="button"
            disabled={disabled}
            onClick={() => onChange(count)}
            className={`h-8 min-w-[38px] cursor-pointer rounded-md border px-2 font-mono text-xs font-semibold tabular-nums transition-colors disabled:cursor-default ${
              value === count
                ? 'border-[var(--color-ink-blue)] bg-blue-50 text-[var(--color-ink-blue)]'
                : 'border-slate-200 bg-white text-[var(--color-ink-muted)] hover:border-slate-300 hover:text-[var(--color-ink)]'
            }`}
          >
            {count}
          </button>
        ))}

        {typeof playerCountForShortcut === 'number' &&
          playerCountForShortcut >= 2 &&
          playerCountForShortcut <= MAX_ROUNDS && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(playerCountForShortcut)}
              className={`h-8 cursor-pointer whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors disabled:cursor-default ${
                value === playerCountForShortcut
                  ? 'border-[var(--color-ink-blue)] bg-blue-50 text-[var(--color-ink-blue)]'
                  : 'border-slate-200 bg-white text-[var(--color-ink-muted)] hover:border-slate-300 hover:text-[var(--color-ink)]'
              }`}
            >
              1 por pessoa ({playerCountForShortcut})
            </button>
          )}
      </div>
    </div>
  );
}
