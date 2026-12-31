"use client";

import { useState } from "react";
import { NavBar } from "@/components/NavBar";
import { ScreenWrapper } from "@/components/ScreenWrapper";
import { CODE_LENGTH, createRoom, joinRoom } from "@/lib/online/room";
import { unlockSound } from "@/lib/sound";
import { loadFromStorage, saveToStorage } from "@/lib/storage";

const NAME_KEY = "say_less_name";
const FIELD = "w-full rounded-2xl border-[2.5px] border-ink bg-paper px-4 py-3 font-semibold placeholder:text-ink-2/60";

export function RoomEntry({ invite, notice, onBack }: { invite: string; notice: string; onBack: () => void }) {
  const [name, setName] = useState(() => loadFromStorage(NAME_KEY, ""));
  const [code, setCode] = useState(invite);
  const [busy, setBusy] = useState<"" | "create" | "join">("");
  const [error, setError] = useState(notice);
  const named = name.trim().length > 0;
  const canJoin = named && code.length === CODE_LENGTH && !busy;

  async function go(kind: "create" | "join") {
    unlockSound();
    saveToStorage(NAME_KEY, name.trim());
    setError("");
    setBusy(kind);
    try {
      await (kind === "create" ? createRoom(name) : joinRoom(code, name));
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
      setBusy("");
    }
  }

  return (
    <ScreenWrapper bgClassName="bg-hub">
      <NavBar back={{ label: "Games", onClick: onBack }} />
      <h1 className="font-poster text-[56px] uppercase leading-[0.9] pt-16 animate-slideDown">One phone<br />each</h1>

      <div className="flex flex-col gap-5 mt-6 pb-6 animate-fadeInUp">
        <label className="font-bold text-lg">
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="off" className={`${FIELD} text-lg mt-2`} />
        </label>

        <form
          onSubmit={(e) => { e.preventDefault(); if (canJoin) void go("join"); }}
          className="card-surface rounded-[24px] p-5 flex flex-col gap-3"
        >
          <label className="font-bold text-lg">
            Room code
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, CODE_LENGTH))}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="KTMB"
              className={`${FIELD} mt-2 text-center font-poster text-[44px] leading-none tracking-[0.15em]`}
            />
          </label>
          <button disabled={!canJoin} className={`btn-big btn-white text-xl ${canJoin ? "" : "opacity-40"}`}>
            {busy === "join" ? "Joining..." : "Join"}
          </button>
        </form>

        {error && <p role="alert" className="rounded-2xl border-[2.5px] border-ink bg-hot px-4 py-3 font-bold">{error}</p>}

        {!invite && (
          <button onClick={() => go("create")} disabled={!named || !!busy} className={`btn-big btn-glass text-xl ${named && !busy ? "" : "opacity-40"}`}>
            {busy === "create" ? "Opening..." : "Start a new room"}
          </button>
        )}
        <p className="text-ink-2 text-[15px] font-semibold">Works best when everyone is on the same Wi-Fi.</p>
      </div>
    </ScreenWrapper>
  );
}
