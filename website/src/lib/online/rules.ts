import { gameReducer, initialState } from "@/lib/reducer";
import type { GameAction } from "@/lib/types";
import { MIN_PLAYERS } from "@/lib/constants";
import { mafiaReducer, initialMafiaState } from "@/lib/mafia/reducer";
import { MIN_MAFIA_PLAYERS, alivePlayers } from "@/lib/mafia/engine";
import { tuneReducer, initialTuneState } from "@/lib/tune/reducer";
import { MIN_TUNE_PLAYERS, psychicFor } from "@/lib/tune/engine";
import { potatoReducer, initialPotatoState } from "@/lib/potato/reducer";
import { MIN_POTATO_PLAYERS } from "@/lib/potato/engine";
import { headReducer, initialHeadState } from "@/lib/head/reducer";
import { MIN_HEAD_PLAYERS } from "@/lib/head/engine";
import { oddReducer, initialOddState } from "@/lib/odd/reducer";
import { MIN_ODD_PLAYERS } from "@/lib/odd/engine";
import { guessReducer, initialGuessState } from "@/lib/guess/reducer";
import { MIN_GUESS_PLAYERS } from "@/lib/guess/engine";
import { seatReducer, initialSeatState } from "@/lib/seat/reducer";
import { MIN_SEAT_PLAYERS } from "@/lib/seat/engine";
import { sneakReducer, initialSneakState } from "@/lib/sneak/reducer";
import { MIN_SNEAK_PLAYERS } from "@/lib/sneak/engine";

export type GameId = "imposter" | "mafia" | "tune" | "potato" | "head" | "odd" | "guess" | "seat" | "sneak";

export interface AnyAction {
  type: string;
  [key: string]: unknown;
}

export interface AnyState {
  phase: string;
  players: { id: string; name: string }[];
}

export type Step =
  | { kind: "setup"; key: string }
  // The host runs the screen, everyone else watches it
  | { kind: "host"; key: string }
  | {
      kind: "act";
      key: string;
      who: string[]; // player ids who may act
      does: string[]; // the actions they may send
      once?: string; // this action ends a player's turn, one per player
      ballot?: (topId: string | null) => AnyAction | null; // null result means vote again
      open?: boolean; // people who are not acting can watch
      note?: string; // what the people watching are told
      hush?: boolean; // do not show who has finished
      free?: string[]; // actions anyone in the room may send
      nonce?: number; // changes when an older tap should be ignored
    };

export interface Rules<S extends AnyState = AnyState, A extends { type: string } = AnyAction> {
  title: string;
  min: number;
  reducer: (state: S, action: A) => S;
  initial: S;
  seat?: (names: string[]) => A;
  step: (state: S) => Step;
}

const rules = <S extends AnyState, A extends { type: string }>(r: Rules<S, A>) => r as unknown as Rules;
const ids = (players: { id: string }[]) => players.map((p) => p.id);
const setup = (key: string): Step => ({ kind: "setup", key });
const host = (key: string): Step => ({ kind: "host", key });

export const GAMES: Record<GameId, Rules> = {
  imposter: rules({
    title: "Imposter Party",
    min: MIN_PLAYERS,
    reducer: gameReducer,
    initial: initialState,
    seat: (names): GameAction => ({
      type: "SET_PLAYERS",
      players: names.map((name, i) => ({ id: `p${Date.now()}${i}`, name, role: "unassigned", isEliminated: false })),
    }),
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "category" || s.phase === "players") return setup(s.phase);
      if (s.phase === "reveal" && s.currentRevealIndex < s.players.length)
        return { kind: "act", key: `${key}:deal`, who: ids(s.players), does: ["ADVANCE_REVEAL"], once: "ADVANCE_REVEAL" };
      if (s.phase === "voting")
        return {
          kind: "act", key, who: ids(s.players), does: ["ELIMINATE_PLAYER"], once: "ELIMINATE_PLAYER",
          ballot: (targetId) => (targetId ? { type: "ELIMINATE_PLAYER", targetId } : null),
        };
      return host(key);
    },
  }),

  mafia: rules({
    title: "Mafia",
    min: MIN_MAFIA_PLAYERS,
    reducer: mafiaReducer,
    initial: initialMafiaState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      if (s.phase === "reveal" && s.currentRevealIndex < s.players.length)
        return { kind: "act", key: `${key}:deal`, who: ids(s.players), does: ["ADVANCE_REVEAL"], once: "ADVANCE_REVEAL" };
      if (s.phase === "night")
        return {
          kind: "act", key, who: ids(alivePlayers(s.players)), hush: true,
          does: ["MAFIA_VOTE", "DOCTOR_SAVE", "ADVANCE_NIGHT"], once: "ADVANCE_NIGHT",
        };
      if (s.phase === "day")
        return {
          kind: "act", key, who: ids(alivePlayers(s.players)), does: ["DAY_VOTE"], once: "DAY_VOTE",
          ballot: (targetId) => ({ type: "DAY_VOTE", targetId }),
        };
      return host(key);
    },
  }),

  tune: rules({
    title: "On the Dial",
    min: MIN_TUNE_PLAYERS,
    reducer: tuneReducer,
    initial: initialTuneState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      const psychic = psychicFor(s.players, s.round).id;
      if (s.phase === "psychic") return { kind: "act", key, who: [psychic], does: ["SET_CLUE"] };
      if (s.phase === "guess")
        return { kind: "act", key, who: ids(s.players).filter((id) => id !== psychic), does: ["MOVE_NEEDLE", "LOCK_GUESS"], open: true, note: "Keep a straight face" };
      return host(key);
    },
  }),

  potato: rules({
    title: "Hot Potato",
    min: MIN_POTATO_PLAYERS,
    reducer: potatoReducer,
    initial: initialPotatoState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      if (s.phase === "playing")
        return { kind: "act", key, who: [s.players[s.holderIndex].id], does: ["PASS"], free: ["EXPLODE"], open: true };
      return host(key);
    },
  }),

  head: rules({
    title: "Head Case",
    min: MIN_HEAD_PLAYERS,
    reducer: headReducer,
    initial: initialHeadState,
    step: (s) => {
      const key = `${s.turn}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      const guesser = s.players[s.turn % s.players.length].id;
      if (s.phase === "ready") return { kind: "act", key, who: [guesser], does: ["BEGIN_TURN"], open: true };
      if (s.phase === "playing")
        return { kind: "act", key, who: ids(s.players).filter((id) => id !== guesser), does: ["ANSWER"], open: true, nonce: s.deckPos, note: "You are guessing. Listen." };
      return host(key);
    },
  }),

  odd: rules({
    title: "Odd One Out",
    min: MIN_ODD_PLAYERS,
    reducer: oddReducer,
    initial: initialOddState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      if (s.phase === "pick") return { kind: "act", key, who: ids(s.players), does: ["PICK"], once: "PICK" };
      return host(key);
    },
  }),

  guess: rules({
    title: "Rough Guess",
    min: MIN_GUESS_PLAYERS,
    reducer: guessReducer,
    initial: initialGuessState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      if (s.phase === "guess") return { kind: "act", key, who: ids(s.players), does: ["GUESS"], once: "GUESS" };
      return host(key);
    },
  }),

  seat: rules({
    title: "Hot Seat",
    min: MIN_SEAT_PLAYERS,
    reducer: seatReducer,
    initial: initialSeatState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      if (s.phase === "vote") return { kind: "act", key, who: ids(s.players), does: ["VOTE"], once: "VOTE" };
      if (s.phase === "accuse" && !s.accuse) return { kind: "act", key, who: [s.top[0]], does: ["ACCUSE"], open: true };
      return host(s.accuse ? `${key}:done` : key);
    },
  }),

  sneak: rules({
    title: "Sneaky",
    min: MIN_SNEAK_PLAYERS,
    reducer: sneakReducer,
    initial: initialSneakState,
    step: (s) => {
      const key = `${s.round}:${s.phase}`;
      if (s.phase === "home" || s.phase === "setup") return setup(s.phase);
      if (s.phase === "deal") return { kind: "act", key, who: ids(s.players), does: ["NEXT_DEAL"], once: "NEXT_DEAL" };
      if (s.phase === "debrief") return { kind: "act", key, who: [], does: [], free: ["SET_RESULT"], open: true };
      return host(key);
    },
  }),
};
