import { ArrowRight, BookOpen, Users } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  WORD_CATEGORIES,
  normalizeRoomCode,
} from '../shared/types.ts';
import type { GameMode, WordCategory } from '../shared/types.ts';
import { HangmanCanvas } from './HangmanCanvas.tsx';
import { RoundCountPicker } from './RoundCountPicker.tsx';

interface LandingViewProps {
  initialNickname: string;
  initialJoinCode: string;
  isBusy: boolean;
  onCreateRoom: (
    nickname: string,
    mode: GameMode,
    category: WordCategory,
    totalRounds: number,
  ) => void;
  onJoinRoom: (code: string, nickname: string) => void;
}

export function LandingView({
  initialNickname,
  initialJoinCode,
  isBusy,
  onCreateRoom,
  onJoinRoom,
}: LandingViewProps) {
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const [nickname, setNickname] = useState(initialNickname);
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [mode, setMode] = useState<GameMode>('relay');
  const [category, setCategory] = useState<WordCategory>('Misto');
  const [totalRounds, setTotalRounds] = useState<number>(5);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (tab === 'create') {
      onCreateRoom(nickname, mode, category, totalRounds);
    } else {
      onJoinRoom(joinCode, nickname);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 items-center py-6 sm:py-10 lg:py-14">
      <div className="grid w-full items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left editorial hero */}
        <section className="flex flex-col justify-center lg:col-span-6">
          <p className="text-sm text-[var(--color-ink-muted)]">
            Online com a galera · Sem cadastro · Link direto
          </p>

          <h1 className="font-hand mt-3 text-5xl leading-[1.05] font-bold text-[var(--color-ink)] sm:text-6xl">
            Forca desenhada no{' '}
            <span className="highlighter-mark">caderno</span>, jogada ao vivo.
          </h1>

          <p className="mt-4 max-w-lg text-base leading-relaxed text-[var(--color-ink-muted)]">
            Crie uma sala em segundos, mande o link no grupo e dispute rodadas no
            modo palavras prontas ou revezando quem escolhe a palavra secreta.
          </p>

          <div className="mt-7 flex items-center gap-6">
            <div className="shrink-0">
              <HangmanCanvas errors={4} maxErrors={6} compact />
            </div>
            <div className="space-y-3 text-sm text-[var(--color-ink-muted)]">
              <div>
                <p className="font-semibold text-[var(--color-ink)]">Revezamento e dicas em toda rodada</p>
                <p>Cada jogador escolhe uma palavra com dica do que ela é, ou use o banco pronto.</p>
              </div>
              <div>
                <p className="font-semibold text-[var(--color-ink)]">Acertou, continua jogando</p>
                <p>Se a letra estiver na palavra você joga de novo; se errar, passa a vez.</p>
              </div>
              <div>
                <p className="font-semibold text-[var(--color-ink)]">Acentos automáticos e chat ao vivo</p>
                <p>Clicou em A, já revela Á, Ã, Â e À. Placar e conversa na mesma folha.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Right entry sheet */}
        <section className="flex flex-col justify-center lg:col-span-6">
          <div className="paper-card-ink rounded-2xl p-6 sm:p-8">
            {/* Segmented mode switch */}
            <div
              className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--color-paper-warm)] p-1"
              role="tablist"
              aria-label="Criar ou entrar em sala"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'create'}
                onClick={() => setTab('create')}
                className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-semibold transition-colors ${
                  tab === 'create'
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                Criar sala
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'join'}
                onClick={() => setTab('join')}
                className={`cursor-pointer whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-semibold transition-colors ${
                  tab === 'join'
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                Entrar em sala
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="nickname-input"
                  className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Seu apelido
                </label>
                <input
                  id="nickname-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={18}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Ex.: Rafa, Júlia, Beto..."
                  className="h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-[var(--color-ink)] placeholder:text-slate-400"
                />
              </div>

              {tab === 'create' ? (
                <>
                  <div>
                    <span className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]">
                      Modo de jogo
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setMode('preset')}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3.5 py-3 text-left transition-colors ${
                          mode === 'preset'
                            ? 'border-[var(--color-ink-blue)] bg-blue-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <BookOpen
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            mode === 'preset' ? 'text-[var(--color-ink-blue)]' : 'text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="text-sm font-semibold text-[var(--color-ink)]">
                            Palavras prontas
                          </div>
                          <div className="text-xs text-[var(--color-ink-muted)]">
                            Todos adivinham juntos
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMode('relay')}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3.5 py-3 text-left transition-colors ${
                          mode === 'relay'
                            ? 'border-[var(--color-ink-blue)] bg-blue-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <Users
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            mode === 'relay' ? 'text-[var(--color-ink-blue)]' : 'text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="text-sm font-semibold text-[var(--color-ink)]">
                            Revezamento
                          </div>
                          <div className="text-xs text-[var(--color-ink-muted)]">
                            Um escolhe a palavra
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {mode === 'preset' && (
                      <div>
                        <label
                          htmlFor="category-select"
                          className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
                        >
                          Categoria
                        </label>
                        <select
                          id="category-select"
                          value={category}
                          onChange={(e) => setCategory(e.target.value as WordCategory)}
                          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[var(--color-ink)]"
                        >
                          {WORD_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className={mode === 'relay' ? 'sm:col-span-2' : ''}>
                      <span className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]">
                        Quantidade de rodadas
                      </span>
                      <RoundCountPicker
                        value={totalRounds}
                        onChange={setTotalRounds}
                        compact={mode === 'preset'}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div>
                  <label
                    htmlFor="room-code-input"
                    className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]"
                  >
                    Código da sala
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    required
                    minLength={5}
                    maxLength={5}
                    value={joinCode}
                    onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                    placeholder="EX: AB4K9"
                    className="h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-lg tracking-widest text-[var(--color-ink)] uppercase placeholder:tracking-normal placeholder:font-sans placeholder:text-base placeholder:text-slate-400"
                  />
                  <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
                    Peça o código de 5 letras ou abra o link enviado pelo anfitrião.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--color-ink-blue)] px-5 text-base font-semibold text-white transition-colors duration-150 hover:bg-[var(--color-ink-blue-dark)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy
                  ? 'Conectando...'
                  : tab === 'create'
                    ? 'Criar sala agora'
                    : 'Entrar na sala'}
                {!isBusy && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
