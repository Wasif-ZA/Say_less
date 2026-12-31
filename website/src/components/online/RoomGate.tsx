"use client";

import { Art } from "@/components/Art";
import { NavBar } from "@/components/NavBar";
import { ScreenWrapper } from "@/components/ScreenWrapper";
import { useRoom } from "@/hooks/useRoom";
import { mySeat, pickGame, send } from "@/lib/online/room";
import { GAMES } from "@/lib/online/rules";
import { stepOf } from "@/lib/online/snap";
import { unlockSound } from "@/lib/sound";
import { RoomBar } from "./RoomBar";
import { Roster, type Turns } from "./Roster";

function WaitScreen({ title, note, turns }: { title: string; note?: string; turns?: Turns }) {
  return (
    <ScreenWrapper bgClassName="bg-ink">
      <div className="flex flex-col items-center justify-center flex-1 text-center gap-4 pt-14 animate-fadeInUp">
        <Art name="sticker-timer" className="w-28 h-28" />
        <h1 className="font-poster text-[40px] uppercase leading-none break-words text-balance">{title}</h1>
        {note && <p className="text-white/75 text-lg font-semibold max-w-[300px]">{note}</p>}
        <div className="card-surface rounded-[24px] px-5 py-2 w-full mt-2">
          <Roster turns={turns} />
        </div>
      </div>
    </ScreenWrapper>
  );
}

// Decides what this phone may see and touch. On one phone it does nothing.
export function RoomGate({ children }: { children: React.ReactNode }) {
  const room = useRoom();
  const step = room && stepOf(room.snap);
  if (!room || !step || !room.snap.game || !room.snap.state) return <>{children}</>;

  const { snap, me, role } = room;
  const isHost = role === "host";
  const { title, min } = GAMES[room.snap.game];
  const { players } = room.snap.state;
  const playing = players.some((p) => p.name === me);

  let screen: React.ReactNode = null;
  let watching: string | null = null;

  if (step.kind === "setup") {
    const missing = min - players.length;
    if (missing > 0) {
      screen = <WaitScreen title={`${missing} more to play`} note={`${title} needs ${min} people. The room code is ${room.code}.`} />;
    } else if (!isHost) {
      screen = <WaitScreen title={title} note={`${snap.host} is setting it up.`} />;
    }
  } else if (step.kind === "host") {
    if (!isHost) watching = `${snap.host} taps next`;
  } else if (!mySeat(room)) {
    const names = players.filter((p) => step.who.includes(p.id) && !snap.done.includes(p.id)).map((p) => p.name);
    const one = step.who.length === 1 ? names[0] : null;
    if (step.open) {
      if (!step.free) watching = step.note ?? `${names.join(", ")} is up`;
    } else if (one) {
      screen = <WaitScreen title={`${one} is up`} note="Eyes on your own phone." />;
    } else {
      const acting = players.some((p) => p.name === me && step.who.includes(p.id));
      screen = (
        <WaitScreen
          title={acting ? "You're in" : playing ? "You're out" : "You're watching"}
          note={`${snap.done.length} of ${step.who.length} done.${playing ? "" : " You join the next game."}`}
          turns={step.hush ? undefined : { waiting: names, done: players.filter((p) => snap.done.includes(p.id)).map((p) => p.name) }}
        />
      );
    }
  }

  return (
    <div className="contents" onPointerDown={unlockSound}>
      <RoomBar />
      {screen ? (
        <>
          {isHost && (
            <NavBar
              back={step.kind === "setup" ? { label: "Games", onClick: () => pickGame(null) } : undefined}
              home={step.kind === "setup" ? undefined : { label: "Home", onClick: () => send({ type: "FULL_RESET" }), confirm: true }}
            />
          )}
          {screen}
        </>
      ) : (
        <div className={`contents ${watching ? "watching" : ""}`}>
          {children}
        </div>
      )}
      {!screen && watching && (
        <div className="fixed bottom-0 inset-x-0 z-20 bg-ink text-paper text-center font-bold text-[17px] px-5 pt-4 border-t-[2.5px] border-paper" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
          {watching}
        </div>
      )}
    </div>
  );
}
