import { useMemo } from 'react';

interface WordBoardProps {
  maskedWord: string[];
  revealWord?: string | null;
  isSetterPreview?: boolean;
}

interface WordGroup {
  tokens: Array<{ char: string; index: number; isHyphen: boolean }>;
}

export function WordBoard({
  maskedWord,
  revealWord = null,
  isSetterPreview = false,
}: WordBoardProps) {
  const groups = useMemo<WordGroup[]>(() => {
    const source = revealWord && !isSetterPreview ? Array.from(revealWord) : maskedWord;
    const result: WordGroup[] = [];
    let current: WordGroup = { tokens: [] };

    source.forEach((char, index) => {
      if (char === ' ') {
        if (current.tokens.length > 0) {
          result.push(current);
          current = { tokens: [] };
        }
      } else {
        current.tokens.push({ char, index, isHyphen: char === '-' });
      }
    });

    if (current.tokens.length > 0) {
      result.push(current);
    }

    return result;
  }, [maskedWord, revealWord, isSetterPreview]);

  return (
    <div
      className="flex flex-wrap items-end justify-center gap-x-8 gap-y-5 py-3"
      aria-label="Palavra secreta"
    >
      {groups.map((group, groupIdx) => (
        <div key={groupIdx} className="flex flex-wrap items-end justify-center gap-x-2 gap-y-3">
          {group.tokens.map((token) => {
            if (token.isHyphen) {
              return (
                <span
                  key={token.index}
                  className="font-hand pb-1 text-3xl font-bold text-[var(--color-ink-muted)] sm:text-4xl"
                >
                  -
                </span>
              );
            }

            const isBlank = token.char === '_';
            const wasMissingOnReveal =
              Boolean(revealWord) &&
              !isSetterPreview &&
              maskedWord[token.index] === '_';

            return (
              <span
                key={token.index}
                className={`hand-underline inline-flex min-w-[28px] items-end justify-center px-1 pb-1 sm:min-w-[36px] ${
                  isBlank ? 'border-[var(--color-ink)]' : 'border-[var(--color-ink-blue)]'
                }`}
              >
                <span
                  className={`font-hand text-3xl leading-none font-bold sm:text-4xl lg:text-5xl ${
                    isBlank
                      ? 'opacity-0'
                      : wasMissingOnReveal
                        ? 'letter-pop text-[var(--color-ink-red)]'
                        : 'letter-pop text-[var(--color-ink)]'
                  }`}
                >
                  {isBlank ? 'A' : token.char}
                </span>
              </span>
            );
          })}
        </div>
      ))}

      {isSetterPreview && revealWord && (
        <div className="mt-1 w-full text-center text-sm text-[var(--color-ink-muted)]">
          Sua palavra:{' '}
          <span className="font-hand highlighter-mark text-xl font-bold text-[var(--color-ink)]">
            {revealWord}
          </span>
        </div>
      )}
    </div>
  );
}
