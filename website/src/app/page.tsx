"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { GameHub } from "@/components/GameHub";
import { ImposterPartyGame } from "@/components/ImposterPartyGame";
import { MafiaGame } from "@/components/mafia/MafiaGame";
import { TuneGame } from "@/components/tune/TuneGame";
import { PotatoGame } from "@/components/potato/PotatoGame";
import { HeadGame } from "@/components/head/HeadGame";
import { OddGame } from "@/components/odd/OddGame";
import { GuessGame } from "@/components/guess/GuessGame";
import { SeatGame } from "@/components/seat/SeatGame";
import { SneakGame } from "@/components/sneak/SneakGame";
import { RoomEntry } from "@/components/online/RoomEntry";
import { RoomGate } from "@/components/online/RoomGate";
import { useRoom, useRoomNotice } from "@/hooks/useRoom";
import { clearNotice, pickGame, resumeRoom } from "@/lib/online/room";
import type { GameId } from "@/lib/online/rules";

const SCREENS: Record<GameId, React.ComponentType<{ onExit: () => void }>> = {
  imposter: ImposterPartyGame,
  mafia: MafiaGame,
  tune: TuneGame,
  potato: PotatoGame,
  head: HeadGame,
  odd: OddGame,
  guess: GuessGame,
  seat: SeatGame,
  sneak: SneakGame,
};

const never = () => () => {};
const readInvite = () => (new URLSearchParams(window.location.search).get("room") ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

export default function Page() {
  const room = useRoom();
  const notice = useRoomNotice();
  const invite = useSyncExternalStore(never, readInvite, () => "");
  const [solo, setSolo] = useState<GameId | null>(null);
  const [entry, setEntry] = useState<"auto" | "open" | "closed">("auto");

  useEffect(() => resumeRoom(), []);

  const game = room ? room.snap.game : solo;
  if (game) {
    const Game = SCREENS[game];
    const exit = () => (room ? pickGame(null) : setSolo(null));
    return (
      <RoomGate>
        <Game key={game} onExit={exit} />
      </RoomGate>
    );
  }

  if (!room && (entry === "open" || (entry === "auto" && invite))) {
    const back = () => {
      clearNotice();
      setEntry("closed");
      window.history.replaceState(null, "", window.location.pathname);
    };
    return <RoomEntry invite={invite} notice={notice} onBack={back} />;
  }

  return (
    <GameHub
      notice={notice}
      onPlayOnline={() => { clearNotice(); setEntry("open"); }}
      onSelectGame={room ? pickGame : setSolo}
    />
  );
}
