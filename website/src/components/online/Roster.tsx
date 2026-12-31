"use client";

import { useRoom } from "@/hooks/useRoom";
import { coverFor, removeMember } from "@/lib/online/room";

const SMALL = "h-9 px-3 rounded-full border-[2.5px] border-ink font-bold text-[13px] shrink-0 active:translate-y-0.5";

export interface Turns {
  waiting: string[];
  done: string[];
}

// Who is in the room. The host can step in for a dropped phone, or remove someone.
export function Roster({ turns, manage = false }: { turns?: Turns; manage?: boolean }) {
  const room = useRoom();
  if (!room) return null;
  const { snap, me, role } = room;

  return (
    <ul className="ruled flex flex-col">
      {snap.members.map((m) => {
        const turn = turns?.done.includes(m.name) ? "✓" : turns?.waiting.includes(m.name) ? "thinking" : "";
        const note = !m.here && !m.local ? "phone dropped" : m.local ? `on ${snap.host}'s phone` : m.name === snap.host ? "host" : "";
        return (
          <li key={m.name} className="flex items-center gap-2 py-2.5 min-h-13">
            <span className={`w-3 h-3 rounded-full border-2 border-ink shrink-0 ${m.here || m.local ? "bg-go" : "bg-hot"}`} aria-hidden />
            <span className="flex-1 min-w-0 text-left">
              <span className="font-bold text-[17px] break-words">{m.name}{m.name === me && " (you)"}</span>
              {note && <span className="text-ink-2 text-[14px] ml-2">{note}</span>}
            </span>
            {turn && <span className="font-bold text-[14px] shrink-0">{turn}</span>}
            {role === "host" && !m.here && !m.local && (
              <button onClick={() => coverFor(m.name)} className={`${SMALL} bg-go`}>Play for them</button>
            )}
            {role === "host" && manage && m.name !== me && (
              <button onClick={() => removeMember(m.name)} aria-label={`Remove ${m.name}`} className={`${SMALL} bg-paper`}>×</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
