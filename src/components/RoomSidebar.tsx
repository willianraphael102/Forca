import { Crown, PencilLine, Send, Trophy, MessageSquare } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { RoomStatePublic } from '../shared/types.ts';

interface RoomSidebarProps {
  room: RoomStatePublic;
  playerId: string | null;
  onSendChat: (text: string) => void;
}

export function RoomSidebar({ room, playerId, onSendChat }: RoomSidebarProps) {
  const [mobileTab, setMobileTab] = useState<'ranking' | 'chat'>('chat');
  const [messageText, setMessageText] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const lastSeenCountRef = useRef(room.chat.length);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const sortedPlayers = useMemo(() => {
    return [...room.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.nickname.localeCompare(b.nickname, 'pt-BR');
    });
  }, [room.players]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    if (room.chat.length > lastSeenCountRef.current) {
      if (mobileTab === 'ranking') {
        setUnreadCount((c) => c + (room.chat.length - lastSeenCountRef.current));
      }
      lastSeenCountRef.current = room.chat.length;
    }
  }, [room.chat.length, mobileTab]);

  const handleTabChange = (tab: 'ranking' | 'chat') => {
    setMobileTab(tab);
    if (tab === 'chat') {
      setUnreadCount(0);
      lastSeenCountRef.current = room.chat.length;
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = messageText.trim();
    if (!cleaned) return;
    onSendChat(cleaned);
    setMessageText('');
  };

  return (
    <aside className="paper-card flex flex-col overflow-hidden rounded-xl lg:h-[calc(100vh-120px)] lg:max-h-[760px] lg:min-h-[540px]">
      {/* Mobile tab switcher */}
      <div className="flex border-b border-slate-200 bg-[var(--color-paper-warm)] p-1 lg:hidden">
        <button
          type="button"
          onClick={() => handleTabChange('ranking')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === 'ranking'
              ? 'bg-white text-[var(--color-ink)] shadow-sm'
              : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          Ranking ({room.players.length})
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('chat')}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === 'chat'
              ? 'bg-white text-[var(--color-ink)] shadow-sm'
              : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          Chat{unreadCount > 0 ? ` (${unreadCount})` : ''}
        </button>
      </div>

      {/* Ranking section */}
      <div
        className={`${
          mobileTab === 'ranking' ? 'flex' : 'hidden'
        } flex-col border-b border-slate-200 lg:flex lg:max-h-[42%]`}
      >
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="font-hand text-xl font-bold text-[var(--color-ink)]">
            Placar da sala
          </h2>
          <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
            {room.players.filter((p) => p.connected).length} online
          </span>
        </div>

        <ul className="divide-y divide-slate-100 overflow-y-auto px-2 pb-2">
          {sortedPlayers.map((player, idx) => {
            const isMe = player.id === playerId;
            const isTurn = room.phase === 'playing' && room.currentTurnPlayerId === player.id;
            const isSetter =
              room.mode === 'relay' &&
              (room.phase === 'picking_word' || room.phase === 'playing') &&
              room.wordSetterId === player.id;

            return (
              <li
                key={player.id}
                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm transition-colors ${
                  isTurn ? 'bg-blue-50/90' : isMe ? 'bg-amber-50/60' : ''
                } ${!player.connected ? 'opacity-55' : ''}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                    {idx + 1}.
                  </span>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: player.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-[var(--color-ink)]">
                        {player.nickname}
                      </span>
                      {player.isHost && (
                        <Crown
                          className="h-3.5 w-3.5 shrink-0 text-amber-600"
                          aria-label="Anfitrião"
                        />
                      )}
                      {isSetter && (
                        <PencilLine
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-blue)]"
                          aria-label="Mestre da palavra"
                        />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--color-ink-muted)]">
                      {!player.connected
                        ? 'Desconectado'
                        : isSetter
                          ? 'Mestre da rodada'
                          : isTurn
                            ? 'Jogando agora'
                            : isMe
                              ? 'Você'
                              : `${player.wins} ${player.wins === 1 ? 'vitória' : 'vitórias'}`}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <div className="text-sm font-semibold text-[var(--color-ink)]">
                    {player.score}
                  </div>
                  {room.phase === 'round_end' && player.roundScore > 0 && (
                    <div className="text-[11px] font-medium text-[var(--color-ink-green)]">
                      +{player.roundScore}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Chat section */}
      <div
        className={`${
          mobileTab === 'chat' ? 'flex' : 'hidden'
        } min-h-[260px] flex-1 flex-col lg:flex lg:min-h-0`}
      >
        <div className="flex items-center justify-between px-4 py-2.5">
          <h2 className="font-hand text-xl font-bold text-[var(--color-ink)]">
            Chat da galera
          </h2>
          <span className="text-xs text-[var(--color-ink-muted)]">Ao vivo</span>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-4 pb-3">
          {room.chat.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">
              Nenhuma mensagem ainda. Manda um salve para a galera!
            </p>
          ) : (
            room.chat.map((msg) => {
              if (msg.type === 'system') {
                return (
                  <p
                    key={msg.id}
                    className="py-0.5 text-center text-xs italic text-[var(--color-ink-muted)]"
                  >
                    {msg.text}
                  </p>
                );
              }
              const isMine = msg.playerId === playerId;
              return (
                <div key={msg.id} className="text-sm leading-snug">
                  <span
                    className="mr-1.5 font-semibold"
                    style={{ color: msg.color || '#1D4ED8' }}
                  >
                    {isMine ? 'Você' : msg.nickname}:
                  </span>
                  <span className="break-words text-[var(--color-ink)]">{msg.text}</span>
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-[var(--color-paper-warm)]/60 p-3"
        >
          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            maxLength={200}
            placeholder="Escreva uma mensagem..."
            aria-label="Mensagem no chat"
            className="h-10 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-[var(--color-ink)] placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={messageText.trim().length === 0}
            aria-label="Enviar mensagem"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[var(--color-ink-blue)] text-white transition-colors hover:bg-[var(--color-ink-blue-dark)] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </aside>
  );
}
