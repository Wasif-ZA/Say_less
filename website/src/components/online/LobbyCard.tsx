"use client";

import { useState } from "react";
import { useRoom } from "@/hooks/useRoom";
import { addLocal, leaveRoom } from "@/lib/online/room";
import { Roster } from "./Roster";

export function LobbyCard() {
  const room = useRoom();
  const [copied, setCopied] = useState(false);
  const [extra, setExtra] = useState("");
  if (!room) return null;
  const { code, role, snap, status } = room;

  async function share() {
    const url = `${window.location.origin}/?room=${code}`;
    try {
      if (navigator.share) await navigator.share({ title: "Say Less", text: `Join my room: ${code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {}
  }

  return (
    <section className="card-surface rounded-[24px] p-5 animate-fadeInUp">
      <p className="text-[15px] font-bold text-ink-2">{status === "lost" ? "Reconnecting to the room" : "Room code"}</p>
      <div className="flex items-center justify-between gap-3">
        <p className="font-poster text-[64px] leading-none tracking-[0.04em]">{code}</p>
        <button onClick={share} className="h-12 px-5 rounded-full border-[2.5px] border-ink bg-go font-bold active:translate-y-0.5">
          {copied ? "Link copied" : "Send invite"}
        </button>
      </div>

      <div className="mt-3">
        <Roster manage={role === "host"} />
      </div>

      {role === "host" && (
        <form
          onSubmit={(e) => { e.preventDefault(); addLocal(extra); setExtra(""); }}
          className="flex gap-2 mt-3"
        >
          <input
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            maxLength={20}
            autoComplete="off"
            aria-label="Add someone without a phone"
            placeholder="Someone with no phone?"
            className="flex-1 min-w-0 rounded-full border-[2.5px] border-ink bg-paper px-4 h-11 font-semibold placeholder:text-ink-2/70"
          />
          <button disabled={!extra.trim()} className={`h-11 px-4 rounded-full border-[2.5px] border-ink bg-paper font-bold ${extra.trim() ? "" : "opacity-40"}`}>Add</button>
        </form>
      )}

      <p className="font-semibold mt-4">
        {role === "host" ? "Pick a game below when everyone is in." : `${snap.host} is picking a game.`}
      </p>
      <button onClick={leaveRoom} className="mt-2 font-bold underline underline-offset-4 min-h-11">
        {role === "host" ? "Close the room" : "Leave the room"}
      </button>
    </section>
  );
}
