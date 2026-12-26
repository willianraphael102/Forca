import { Check, Send } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { KEYBOARD_ROWS, normalizeText } from '../shared/types.ts';

interface AlphabetPadProps {
  guessedCorrect: string[];
  guessedWrong: string[];
  canGuess: boolean;
  disabledReason?: string;
  onGuessLetter: (letter: string) => void;
  onGuessWord: (word: string) => void;
}

export function AlphabetPad({
  guessedCorrect,
  guessedWrong,
  canGuess,
  disabledReason,
  onGuessLetter,
  onGuessWord,
}: AlphabetPadProps) {
  const [wordGuess, setWordGuess] = useState('');

  const correctSet = new Set(guessedCorrect);
  const wrongSet = new Set(guessedWrong);

  useEffect(() => {
    if (!canGuess) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key.length !== 1) return;
      const normalized = normalizeText(event.key);
      if (normalized.length === 1 && normalized >= 'A' && normalized <= 'Z') {
        if (!correctSet.has(normalized) && !wrongSet.has(normalized)) {
          event.preventDefault();
          onGuessLetter(normalized);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canGuess, guessedCorrect, guessedWrong, onGuessLetter]);

  const handleSubmitWord = (event: FormEvent) => {
    event.preventDefault();
    if (!canGuess) return;
    const trimmed = wordGuess.trim();
    if (trimmed.length < 2) return;
    onGuessWord(trimmed);
    setWordGuess('');
  };

  return (
    <div className="w-full space-y-4">
      <div className="space-y-2" role="group" aria-label="Teclado de letras">
        {KEYBOARD_ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className="flex justify-center gap-1.5 sm:gap-2">
            {row.map((letter) => {
              const isCorrect = correctSet.has(letter);
              const isWrong = wrongSet.has(letter);
              const isUsed = isCorrect || isWrong;
              const disabled = !canGuess || isUsed;

              return (
                <button
                  key={letter}
                  type="button"
                  disabled={disabled}
                  onClick={() => onGuessLetter(letter)}
                  aria-label={
                    isCorrect
                      ? `Letra ${letter} correta`
                      : isWrong
                        ? `Letra ${letter} errada`
                        : `Tentar letra ${letter}`
                  }
                  className={`relative flex h-11 min-w-[30px] flex-1 max-w-[48px] items-center justify-center rounded-md font-hand text-xl font-bold transition-transform duration-150 select-none sm:h-12 sm:text-2xl ${
                    isCorrect
                      ? 'border-2 border-[var(--color-ink-green)] bg-emerald-50 text-[var(--color-ink-green)]'
                      : isWrong
                        ? 'strike-diagonal border border-red-200 bg-red-50/70 text-red-400'
                        : canGuess
                          ? 'paper-card cursor-pointer text-[var(--color-ink)] hover:-translate-y-0.5 hover:border-[var(--color-ink-blue)] hover:text-[var(--color-ink-blue)] active:translate-y-0'
                          : 'cursor-not-allowed border border-slate-200 bg-slate-50/80 text-slate-400'
                  }`}
                >
                  <span>{letter}</span>
                  {isCorrect && (
                    <Check
                      className="absolute right-0.5 top-0.5 h-3 w-3 text-[var(--color-ink-green)]"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmitWord}
        className="mx-auto flex max-w-md flex-col gap-2 pt-1 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={wordGuess}
          onChange={(e) => setWordGuess(e.target.value)}
          disabled={!canGuess}
          maxLength={24}
          placeholder={
            canGuess
              ? 'Já sabe? Digite a palavra inteira'
              : disabledReason || 'Aguarde sua vez para chutar'
          }
          aria-label="Palpite da palavra inteira"
          className="h-11 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={!canGuess || wordGuess.trim().length < 2}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[var(--color-ink-blue)] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[var(--color-ink-blue-dark)] disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Chutar
        </button>
      </form>
    </div>
  );
}
