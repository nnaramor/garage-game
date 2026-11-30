import type { QuickChat } from '../../banter/lines';

const CHATS: [QuickChat, string][] = [['needle', 'Needle'], ['compliment', 'Nice hand'], ['groan', 'Groan'], ['brag', '7-2 brag'], ['rules', 'Rules talk']];

export function ChatRow({ onChat }: { onChat: (c: QuickChat) => void }) {
  return (
    <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-1.5" role="toolbar" aria-label="Quick chat">
      {CHATS.map(([id, name]) => (
        <button key={id} onClick={() => onChat(id)} className="h-10 shrink-0 rounded-full border border-line bg-raised px-3.5 font-display text-sm font-semibold">
          {name}
        </button>
      ))}
    </div>
  );
}
