interface HangmanCanvasProps {
  errors: number;
  maxErrors: number;
  outcome?: 'won' | 'lost' | null;
  compact?: boolean;
}

export function HangmanCanvas({
  errors,
  maxErrors,
  outcome = null,
  compact = false,
}: HangmanCanvasProps) {
  const isLost = outcome === 'lost' || errors >= maxErrors;
  const isWon = outcome === 'won';

  return (
    <div className={`flex flex-col items-center ${compact ? 'w-36' : 'w-full max-w-[240px]'}`}>
      <svg
        viewBox="0 0 220 245"
        role="img"
        aria-label={`Desenho da forca com ${errors} de ${maxErrors} erros`}
        className="h-auto w-full overflow-visible select-none"
      >
        {/* Subtle ground hatching */}
        <path
          d="M22 222 C 60 220, 145 224, 198 220"
          fill="none"
          stroke="#1E293B"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M34 228 L 28 236 M52 227 L 46 235 M70 228 L 65 235 M92 228 L 87 235 M118 227 L 113 235 M144 228 L 139 235 M172 227 L 167 235"
          fill="none"
          stroke="#64748B"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Wooden gallows drawn in graphite ink */}
        <path
          d="M64 221 C 63 162, 66 96, 63 32"
          fill="none"
          stroke="#1E293B"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M52 34 C 86 31, 124 35, 154 31"
          fill="none"
          stroke="#1E293B"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Diagonal support brace */}
        <path
          d="M64 78 C 76 62, 90 48, 104 33"
          fill="none"
          stroke="#1E293B"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Rope */}
        <path
          d="M142 33 C 141 44, 143 56, 142 66"
          fill="none"
          stroke="#92400E"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <ellipse
          cx="142"
          cy="66"
          rx="4.5"
          ry="2.5"
          fill="none"
          stroke="#92400E"
          strokeWidth="2"
        />

        {/* Error 1: Head */}
        {errors >= 1 && (
          <g className="sketch-stroke">
            <path
              d="M142 68 C 161 67, 165 89, 155 101 C 144 113, 124 109, 121 91 C 118 76, 129 67, 142 68 Z"
              fill={isLost ? '#FEE2E2' : isWon ? '#ECFDF5' : '#FFFFFF'}
              stroke={isLost ? '#DC2626' : '#1E293B'}
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Expressive face depending on error count / outcome */}
            {isLost ? (
              <>
                <path
                  d="M132 82 L 137 88 M137 82 L 132 88 M147 82 L 152 88 M152 82 L 147 88"
                  stroke="#DC2626"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M135 98 C 139 94, 145 94, 149 98"
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </>
            ) : isWon ? (
              <>
                <circle cx="135" cy="85" r="2" fill="#047857" />
                <circle cx="149" cy="85" r="2" fill="#047857" />
                <path
                  d="M134 94 C 139 101, 146 101, 151 94"
                  fill="none"
                  stroke="#047857"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </>
            ) : errors >= 4 ? (
              <>
                <circle cx="135" cy="85" r="1.9" fill="#1E293B" />
                <circle cx="149" cy="85" r="1.9" fill="#1E293B" />
                <path
                  d="M136 97 C 140 94, 145 98, 149 95"
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <circle cx="135" cy="85" r="1.9" fill="#1E293B" />
                <circle cx="149" cy="85" r="1.9" fill="#1E293B" />
                <path
                  d="M137 96 L 147 95"
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </>
            )}
          </g>
        )}

        {/* Error 2: Torso */}
        {errors >= 2 && (
          <path
            className="sketch-stroke"
            d="M142 109 C 141 126, 143 142, 142 162"
            fill="none"
            stroke={isLost ? '#DC2626' : '#1E293B'}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}

        {/* Error 3: Left arm */}
        {errors >= 3 && (
          <path
            className="sketch-stroke"
            d="M142 120 C 132 130, 122 138, 114 146"
            fill="none"
            stroke={isLost ? '#DC2626' : '#1E293B'}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}

        {/* Error 4: Right arm */}
        {errors >= 4 && (
          <path
            className="sketch-stroke"
            d="M142 120 C 152 130, 162 139, 170 147"
            fill="none"
            stroke={isLost ? '#DC2626' : '#1E293B'}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}

        {/* Error 5: Left leg */}
        {errors >= 5 && (
          <path
            className="sketch-stroke"
            d="M142 161 C 133 176, 126 189, 118 202"
            fill="none"
            stroke={isLost ? '#DC2626' : '#1E293B'}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}

        {/* Error 6: Right leg */}
        {errors >= 6 && (
          <path
            className="sketch-stroke"
            d="M142 161 C 151 176, 158 189, 166 202"
            fill="none"
            stroke={isLost ? '#DC2626' : '#1E293B'}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}
      </svg>

      {!compact && (
        <div className="mt-2 flex items-center gap-2 text-sm text-[var(--color-ink-muted)]">
          <span className="font-mono tabular-nums font-medium text-[var(--color-ink)]">
            {errors}/{maxErrors}
          </span>
          <span aria-hidden="true">·</span>
          <span>{errors === maxErrors ? 'Sem tentativas' : `${maxErrors - errors} restantes`}</span>
        </div>
      )}
    </div>
  );
}
