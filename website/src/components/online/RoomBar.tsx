"use client";

import { useRef } from "react";
import { useRoom } from "@/hooks/useRoom";
import { leaveRoom } from "@/lib/online/room";
import { Roster } from "./Roster";

// The room code pill at the top of every game screen, and the menu behind it
export function RoomBar() {
  const room = useRoom();
  const sheet = useRef<HTMLDialogElement>(null);
  if (!room) return null;
  const { snap, code, status, role } = room;
  const dropped = snap.members.filter((m) => !m.here && !m.local).length;
  const bad = status === "lost" || dropped > 0;

  return (
    <>
      <div className="fixed top-0 inset-x-0 z-30 flex justify-center pointer-events-none" style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
        <button
          onClick={() => sheet.current?.showModal()}
          aria-label={`Room ${code}, open menu`}
          className={`pointer-events-auto h-11 px-4 rounded-full border-[2.5px] border-ink font-bold text-[15px] tabular-nums text-ink shadow-[3px_3px_0_#0b0d12] ${bad ? "bg-hot" : "bg-paper"}`}
        >
          {status === "lost" ? "Reconnecting" : dropped ? `${dropped} dropped` : code}
        </button>
      </div>

      <dialog
        ref={sheet}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="card-surface rounded-[24px] m-auto w-[calc(100%-40px)] max-w-md max-h-[80dvh] overflow-y-auto backdrop:bg-black/60"
      >
        <div className="p-5 flex flex-col gap-4">
          <p className="font-poster text-[40px] leading-none">{code}</p>
          <Roster manage={role === "host"} />
          <button onClick={() => sheet.current?.close()} className="btn-big btn-glass text-lg">Back to the game</button>
          <button onClick={leaveRoom} className="btn-big btn-red text-lg">{role === "host" ? "Close the room" : "Leave the room"}</button>
        </div>
      </dialog>
    </>
  );
}
