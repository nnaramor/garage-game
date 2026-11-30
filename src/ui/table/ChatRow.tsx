import type { QuickChat } from '../../banter/lines';

const CHATS: [QuickChat, string][] = [['needle', 'Needle'], ['compliment', 'Nice hand'], ['groan', 'Groan'], ['brag', '7-2 brag'], ['rules', 'Rules talk']];
const BRAG_LABEL = { won: 'Collect my $', paid: 'Pay the 7-2', none: '7-2 brag' } as const;

export function ChatRow({ onChat, bounty }: { onChat: (c: QuickChat) => void; bounty: 'won' | 'paid' | 'none' }) {
  return (
    <div className="flex shrink-0 flex-wrap justify-center gap-1.5 px-3 pb-1.5" role="toolbar" aria-label="Quick chat">
      {CHATS.map(([id, name]) => (
        <button key={id} onClick={() => onChat(id)} className="h-10 rounded-full border border-line bg-raised px-3 font-display text-[13px] font-semibold">
          {id === 'brag' ? BRAG_LABEL[bounty] : name}
        </button>
      ))}
    </div>
  );
}
