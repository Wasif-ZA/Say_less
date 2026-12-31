import { GAMES, type AnyAction, type AnyState, type GameId, type Step } from "./rules";

export interface Member {
  name: string;
  here: boolean; // their phone is connected
  local: boolean; // they play on the host's phone
}

export type Votes = Record<string, string | null>;

// Everything the phones share. Only the host's phone changes it.
// ponytail: every phone gets the whole thing, secrets included, so a friend with
// dev tools could cheat. Send each phone its own trimmed copy if that ever matters.
export interface Snap {
  host: string;
  members: Member[];
  game: GameId | null;
  state: AnyState | null;
  done: string[];
  votes: Votes;
  lastVotes: Votes | null;
  ui: Record<string, unknown>;
}

const ROSTER_ACTIONS = ["SET_PLAYERS", "ADD_PLAYER", "REMOVE_PLAYER", "RENAME_PLAYER"];
const START_ACTIONS = ["START_ROUND", "START_GAME", "PLAY_AGAIN"];

export function newSnap(host: string): Snap {
  return { host, members: [{ name: host, here: true, local: false }], game: null, state: null, done: [], votes: {}, lastVotes: null, ui: {} };
}

export function stepOf(snap: Snap): Step | null {
  return snap.game && snap.state ? GAMES[snap.game].step(snap.state) : null;
}

export function tickOf(snap: Snap): string {
  const step = stepOf(snap);
  return step ? `${snap.game}/${step.key}/${step.kind === "act" ? (step.nonce ?? "") : ""}/${snap.ui.ties ?? 0}` : "";
}

export function controls(snap: Snap, member: string, player: string): boolean {
  if (member === player) return true;
  const m = snap.members.find((x) => x.name === player);
  return member === snap.host && (!m || m.local);
}

// The player this phone should act for right now, if any
export function activeSeat(snap: Snap, member: string): { id: string; name: string } | null {
  const step = stepOf(snap);
  if (step?.kind !== "act" || !snap.state) return null;
  return (
    snap.state.players.find((p) => step.who.includes(p.id) && !snap.done.includes(p.id) && controls(snap, member, p.name)) ?? null
  );
}

function withRoster(snap: Snap): Snap {
  if (!snap.game || !snap.state) return snap;
  const { reducer, seat } = GAMES[snap.game];
  const names = snap.members.map((m) => m.name);
  if (names.join("\n") === snap.state.players.map((p) => p.name).join("\n")) return snap;
  return { ...snap, state: reducer(snap.state, seat ? seat(names) : { type: "SET_PLAYERS", names }) };
}

function commit(before: Snap, after: Snap): Snap {
  const step = stepOf(after);
  let next = after;
  if (stepOf(before)?.key !== step?.key || before.game !== after.game) {
    next = { ...next, done: [], votes: {}, ui: {}, lastVotes: step?.kind === "host" ? next.lastVotes : null };
  }
  return step?.kind === "setup" ? withRoster(next) : next;
}

export function openGame(snap: Snap, game: GameId | null): Snap {
  return commit(snap, { ...snap, game, state: game ? GAMES[game].initial : null });
}

export function setMembers(snap: Snap, members: Member[]): Snap {
  return commit(snap, { ...snap, members });
}

function topVote(votes: Votes): string | null {
  const counts = new Map<string | null, number>();
  for (const v of Object.values(votes)) counts.set(v, (counts.get(v) ?? 0) + 1);
  const max = Math.max(...counts.values());
  const top = [...counts].filter(([, n]) => n === max);
  return top.length === 1 ? top[0][0] : null;
}

// Runs on the host's phone. Returns the same snap when the action is refused.
export function applyAction(snap: Snap, from: string, action: AnyAction, tick?: string): Snap {
  const step = stepOf(snap);
  if (!snap.game || !snap.state || !step) return snap;
  if (tick !== undefined && tick !== tickOf(snap)) return snap;
  if (ROSTER_ACTIONS.includes(action.type)) return snap;

  const { reducer, min } = GAMES[snap.game];
  const run = (s: Snap, a: AnyAction): Snap => ({ ...s, state: reducer(s.state!, a) });

  if (step.kind === "act") {
    if (step.free?.includes(action.type)) return commit(snap, run(snap, action));

    if (step.does.includes(action.type)) {
      const seat = activeSeat(snap, from);
      const claimed = action.playerId ?? action.voterId;
      if (!seat || (claimed !== undefined && claimed !== seat.id)) return snap;
      const done = action.type === step.once ? [...snap.done, seat.id] : snap.done;
      if (!step.ballot) return commit(snap, { ...run(snap, action), done });

      const targetId = typeof action.targetId === "string" ? action.targetId : null;
      if (targetId && !step.who.includes(targetId)) return snap;
      const votes = { ...snap.votes, [seat.id]: targetId };
      if (done.length < step.who.length) return { ...snap, votes, done };
      const result = step.ballot(topVote(votes));
      if (!result) return { ...snap, votes: {}, done: [], ui: { ...snap.ui, ties: Number(snap.ui.ties ?? 0) + 1 } };
      return commit(snap, run({ ...snap, lastVotes: votes }, result));
    }
  }

  if (from !== snap.host) return snap;
  // Starting again picks up anyone who joined or left since the last game
  const ready = START_ACTIONS.includes(action.type) ? withRoster(snap) : snap;
  if (START_ACTIONS.includes(action.type) && ready.state!.players.length < min) return snap;
  return commit(snap, run(ready, action));
}
