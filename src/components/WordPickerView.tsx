import { PencilLine, Send } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { normalizeText, validateHint, validateSecretWord } from '../shared/types.ts';
import type { RoomStatePublic } from '../shared/types.ts';
import { HangmanCanvas } from './HangmanCanvas.tsx';

interface WordPickerViewProps {
  room: RoomStatePublic;
  playerId: string | null;
  onSetWord: (word: string, hint: string) => void;
}

export function WordPickerView({ room, playerId, onSetWord }: WordPickerViewProps) {
  const [word, setWord] = useState('');
  const [hint, setHint] = useState('');
  const [wordError, setWordError] = useState<string | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);

  const setter = room.players.find((p) => p.id === room.wordSetterId);
  const isSetter = room.wordSetterId === playerId;

  const connectedPlayers = room.players.filter((p) => p.connected);
  const setterIdx = connectedPlayers.findIndex((p) => p.id === room.wordSetterId);
  const nextSetter =
    connectedPlayers.length > 1 && setterIdx >= 0
      ? connectedPlayers[(setterIdx + 1) % connectedPlayers.length]
      : null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const wValidation = validateSecretWord(word);
    const hValidation = validateHint(hint);

    let hasError = false;
    if (!wValidation.valid) {
      setWordError(wValidation.error || 'Palavra inválida.');
      hasError = true;
    } else {
      setWordError(null);
    }

    if (!hValidation.valid) {
      setHintError(hValidation.error || 'Escreva uma dica sobre o que é a palavra.');
      hasError = true;
    } else if (
      wValidation.valid &&
      normalizeText(hValidation.cleaned).includes(normalizeText(wValidation.cleaned))
    ) {
      setHintError('A dica não pode conter a própria palavra secreta.');
      hasError = true;
    } else {
      setHintError(null);
    }

    if (hasError) return;
    onSetWord(wValidation.cleaned, hValidation.cleaned);
  };

  return (
    <div className="paper-card-ink flex flex-col items-center rounded-2xl p-6 sm:p-10">
      <p className="text-sm text-[var(--color-ink-muted)]">
        Rodada <span className="font-mono tabular-nums">{room.roundNumber}</span> de{' '}
        <span className="font-mono tabular-nums">{room.totalRounds}</span> · Modo revezamento
      </p>

      {isSetter ? (
        <div className="mt-4 w-full max-w-md">
          <div className="flex flex-col items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-[var(--color-ink-blue)]">
              <PencilLine className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-hand text-4xl font-bold text-[var(--color-ink)]">
              Sua vez de escolher a palavra
            </h1>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              Só você vê o que digitar aqui. Escreva também uma dica explicando o que é a palavra.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="secret-word-input"
                className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
              >
                Palavra secreta
              </label>
              <input
                id="secret-word-input"
                type="text"
                autoFocus
                required
                maxLength={24}
                value={word}
                onChange={(e) => {
                  setWord(e.target.value);
                  if (wordError) setWordError(null);
                }}
                placeholder="Ex.: Pão de queijo, Girafa..."
                className="h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-hand text-2xl font-bold text-[var(--color-ink)] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:text-slate-400"
              />
              {wordError && (
                <p className="mt-1.5 text-xs font-medium text-[var(--color-ink-red)]">
                  {wordError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="secret-hint-input"
                className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
              >
                Dica sobre o que é a palavra
              </label>
              <input
                id="secret-hint-input"
                type="text"
                required
                minLength={3}
                maxLength={80}
                value={hint}
                onChange={(e) => {
                  setHint(e.target.value);
                  if (hintError) setHintError(null);
                }}
                placeholder="Ex.: Comida típica de Minas servida quentinha"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-[var(--color-ink)] placeholder:text-slate-400"
              />
              {hintError ? (
                <p className="mt-1.5 text-xs font-medium text-[var(--color-ink-red)]">
                  {hintError}
                </p>
              ) : (
                <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                  Ajuda a galera a descobrir sem entregar a resposta.
                </p>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--color-ink-blue)] px-5 text-base font-semibold text-white transition-colors hover:bg-[var(--color-ink-blue-dark)]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Mandar para a galera
            </button>

            {nextSetter && room.roundNumber < room.totalRounds && (
              <p className="text-center text-xs text-[var(--color-ink-muted)]">
                Na próxima rodada, <strong className="text-[var(--color-ink)]">{nextSetter.nickname}</strong> escolhe a palavra.
              </p>
            )}
          </form>
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center text-center">
          <HangmanCanvas errors={0} maxErrors={room.maxErrors} compact />
          <h1 className="font-hand mt-4 text-4xl font-bold text-[var(--color-ink)]">
            <span className="highlighter-mark">{setter?.nickname || 'O mestre'}</span> está
            escolhendo a palavra e a dica...
          </h1>
          <p className="mt-2 max-w-md text-sm text-[var(--color-ink-muted)]">
            Assim que enviar, a dica do que é a palavra aparece na tela e começa o
            revezamento dos palpites: acertou, continua; errou, passa a vez.
          </p>
        </div>
      )}
    </div>
  );
}
