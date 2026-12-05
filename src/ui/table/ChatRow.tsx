import type { QuickChat } from '../../banter/lines';

const CHATS: [QuickChat, string][] = [['needle', 'Needle'], ['compliment', 'Nice hand'], ['groan', 'Groan'], ['brag', '7-2 brag'], ['rules', 'Rules talk']];
const BRAG_LABEL = { won: 'Collect my $', paid: 'Pay the 7-2', none: '7-2 brag' } as const;

export function ChatRow({ onChat, bounty, noLook = null }: { onChat: (c: QuickChat) => void; bounty: 'won' | 'paid' | 'none'; noLook?: 'claim' | 'brag' | null }) {
  return (
    <div className="sheet-up mx-2 mb-2 flex flex-wrap justify-center gap-1.5 rounded-2xl border border-line bg-surface/95 p-2 shadow-[0_8px_24px_rgba(0,0,0,.5)] backdrop-blur" role="toolbar" aria-label="Quick chat">
      {noLook && (
        <button onClick={() => onChat('noLook')} className="seg h-10 rounded-full !border-gold-line px-3 font-display text-[13px] font-semibold text-gold">
          {noLook === 'claim' ? "Haven't looked" : "Didn't even look"}
        </button>
      )}
      {CHATS.map(([id, name]) => (
        <button key={id} onClick={() => onChat(id)} className="seg h-10 rounded-full px-3 font-display text-[13px] font-semibold">
          {id === 'brag' ? BRAG_LABEL[bounty] : name}
        </button>
      ))}
    </div>
  );
}
