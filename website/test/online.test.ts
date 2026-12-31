// Plays every game to the end through the room logic. Run: npm test
import assert from "node:assert/strict";
import { GAMES, type AnyAction, type GameId } from "../src/lib/online/rules";
import { activeSeat, applyAction, controls, newSnap, openGame, setMembers, stepOf, tickOf, type Snap } from "../src/lib/online/snap";
import { dealRound } from "../src/lib/tune/engine";
import { dealPotato } from "../src/lib/potato/engine";
import { dealDeck } from "../src/lib/head/engine";
import { dealMissions } from "../src/lib/sneak/engine";
import { canAccuse } from "../src/lib/seat/engine";
import { CATEGORIES } from "../src/lib/wordbanks";

/* eslint-disable @typescript-eslint/no-explicit-any */
const NAMES = ["Hana", "Bo", "Cy", "Dee", "Eli", "Flo"];
const LOCAL = "Flo"; // plays on the host's phone
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

const START: Record<GameId, (s: any) => AnyAction[]> = {
  imposter: () => [{ type: "SET_CATEGORY", categoryId: CATEGORIES[0].id }, { type: "START_ROUND" }],
  mafia: () => [{ type: "START_GAME" }],
  tune: () => [{ type: "START_GAME", deal: dealRound([]) }],
  potato: () => [{ type: "START_GAME", deal: dealPotato([]) }],
  head: (s) => [{ type: "START_GAME", deck: dealDeck(s.categoryId, []) }],
  odd: () => [{ type: "START_GAME", promptIndex: 0 }],
  guess: () => [{ type: "START_GAME", questionIndex: 0 }],
  seat: () => [{ type: "START_GAME", promptIndex: 0 }],
  sneak: (s) => [{ type: "START_GAME", missions: dealMissions(s.players.map((p: any) => p.id), []) }],
};

// What the screen would send for the player on turn
const TURN: Record<string, (s: any, id: string) => AnyAction[]> = {
  "imposter/reveal": () => [{ type: "ADVANCE_REVEAL" }],
  "imposter/voting": (s) => [{ type: "ELIMINATE_PLAYER", targetId: pick<any>(s.players).id }],
  "mafia/reveal": () => [{ type: "ADVANCE_REVEAL" }],
  "mafia/night": (s, id) => {
    const alive = s.players.filter((p: any) => p.isAlive);
    const role = s.players.find((p: any) => p.id === id).role;
    const end = { type: "ADVANCE_NIGHT" };
    if (role === "mafia") return [{ type: "MAFIA_VOTE", voterId: id, targetId: pick<any>(alive.filter((p: any) => p.role !== "mafia")).id }, end];
    if (role === "doctor") return [{ type: "DOCTOR_SAVE", targetId: pick<any>(alive).id }, end];
    return [end];
  },
  "mafia/day": (s) => [{ type: "DAY_VOTE", targetId: pick<any>([null, ...s.players.filter((p: any) => p.isAlive)])?.id ?? null }],
  "tune/psychic": () => [{ type: "SET_CLUE", clue: "warm" }],
  "tune/guess": () => [{ type: "MOVE_NEEDLE", value: 70 }, { type: "LOCK_GUESS", value: 70 }],
  "potato/playing": () => [{ type: Math.random() < 0.8 ? "PASS" : "EXPLODE" }],
  "head/ready": () => [{ type: "BEGIN_TURN" }],
  "head/playing": () => [{ type: "ANSWER", got: Math.random() < 0.7 }],
  "odd/pick": (_s, id) => [{ type: "PICK", playerId: id, choice: pick([0, 1]) }],
  "guess/guess": (_s, id) => [{ type: "GUESS", playerId: id, value: 5, wager: pick([1, 2, 3]) }],
  "seat/vote": (s, id) => [{ type: "VOTE", voterId: id, targetId: pick<any>(s.players).id }],
  "seat/accuse": (s) => [{ type: "ACCUSE", guessId: s.players.find((p: any) => p.id !== s.top[0]).id }],
  "sneak/deal": () => [{ type: "NEXT_DEAL" }],
};

const HOST: Record<string, (s: any) => AnyAction> = {
  "imposter/reveal": () => ({ type: "SET_PHASE", phase: "discussion" }),
  "imposter/discussion": () => ({ type: "SET_PHASE", phase: "voting" }),
  "imposter/lastChance": () => ({ type: "IMPOSTER_GUESS", correct: true }),
  "mafia/reveal": () => ({ type: "BEGIN_NIGHT" }),
  "mafia/dawn": (s) => ({ type: "SET_PHASE", phase: s.winner ? "summary" : "day" }),
  "mafia/verdict": () => ({ type: "CONTINUE_AFTER_VERDICT" }),
  "tune/reveal": (s) => ({ type: "NEXT_ROUND", deal: dealRound(s.usedSpectra) }),
  "potato/ready": () => ({ type: "LIGHT_FUSE" }),
  "potato/boom": (s) => ({ type: "NEXT_ROUND", deal: dealPotato(s.usedPrompts) }),
  "head/turnEnd": (s) => ({ type: "NEXT_TURN", deck: dealDeck(s.categoryId, s.usedWords) }),
  "odd/reveal": () => ({ type: "NEXT_ROUND", promptIndex: 1, contrarian: Math.random() < 0.3 }),
  "guess/reveal": () => ({ type: "NEXT_ROUND", questionIndex: 1 }),
  "seat/reveal": (s) => (canAccuse(s.votes, s.top) ? { type: "SET_PHASE", phase: "accuse" } : { type: "NEXT_ROUND", promptIndex: 1 }),
  "seat/accuse": () => ({ type: "NEXT_ROUND", promptIndex: 1 }),
  "sneak/live": () => ({ type: "SET_PHASE", phase: "debrief" }),
};

function room(count: number): Snap {
  return setMembers(newSnap(NAMES[0]), NAMES.slice(0, count).map((name) => ({ name, here: true, local: name === LOCAL })));
}

function playThrough(game: GameId, count: number) {
  const phones = NAMES.slice(0, count).filter((n) => n !== LOCAL);
  let snap = openGame(room(count), game);
  assert.deepEqual(snap.state!.players.map((p) => p.name), NAMES.slice(0, count), "the room is the player list");
  assert.equal(applyAction(snap, "Bo", START[game](snap.state).at(-1)!), snap, "a guest cannot start the game");
  for (const a of START[game](snap.state)) snap = applyAction(snap, "Hana", a);
  assert.notEqual(stepOf(snap)!.kind, "setup", `${game} started`);

  for (let i = 0; i < 6000; i++) {
    const s = snap.state as any;
    const step = stepOf(snap)!;
    const at = `${game}/${s.phase}`;
    if (s.phase === "summary") {
      assert.ok(!/null|NaN/.test(JSON.stringify(s.players)), `${game} scores are numbers: ${JSON.stringify(s.players)}`);
      return;
    }
    if (at === "sneak/debrief") {
      for (const p of s.players) snap = applyAction(snap, pick(phones), { type: "SET_RESULT", playerId: p.id, result: { kind: "done" } }, tickOf(snap));
      assert.equal(applyAction(snap, "Bo", { type: "FINISH_DEBRIEF" }, tickOf(snap)), snap, "only the host finishes");
      snap = applyAction(snap, "Hana", { type: "FINISH_DEBRIEF" });
      continue;
    }
    if (step.kind === "host") {
      const action = HOST[at](s);
      assert.equal(applyAction(snap, "Bo", action, tickOf(snap)), snap, `${at}: a guest cannot tap next`);
      const old = tickOf(snap);
      snap = applyAction(snap, "Hana", action);
      assert.equal(applyAction(snap, "Hana", action, old), snap, `${at}: a late tap does nothing`);
      continue;
    }
    assert.equal(step.kind, "act");
    // Players finish in any order, not seat order
    const phone = pick(phones.filter((n) => activeSeat(snap, n)));
    assert.ok(phone, `${at}: someone can always act`);
    const seat = activeSeat(snap, phone)!;
    assert.ok(controls(snap, phone, seat.name));
    const idle = phones.find((n) => !activeSeat(snap, n));
    const tick = tickOf(snap);
    const actions = TURN[at](s, seat.id);
    if (idle && actions[0].type !== "EXPLODE") assert.equal(applyAction(snap, idle, actions[0], tick), snap, `${at}: ${idle} cannot act for ${seat.name}`);
    for (const a of actions) snap = applyAction(snap, phone, a, tick);
    // A double tap must not use up someone else's turn
    if (step.kind === "act" && step.once && phone !== "Hana") {
      assert.equal(applyAction(snap, phone, actions.at(-1)!, tick), snap, `${at}: double tap ignored`);
    }
  }
  assert.fail(`${game} never finished`);
}

for (const game of Object.keys(GAMES) as GameId[]) {
  const min = GAMES[game].min;
  for (let n = 0; n < 60; n++) for (const count of [min, 5, 6]) playThrough(game, count);
  const short = openGame(room(min - 1), game);
  let tried = short;
  for (const a of START[game](short.state)) tried = applyAction(tried, "Hana", a);
  assert.equal(stepOf(tried)!.kind, "setup", `${game} needs ${min} players`);
  console.log(`ok ${game}`);
}

// A tie in Imposter means everyone votes again
let tie = openGame(room(4), "imposter");
for (const a of [...START.imposter(null), { type: "SET_PHASE", phase: "voting" }]) tie = applyAction(tie, "Hana", a);
const [a, b, c, d] = tie.state!.players.map((p) => p.id);
[["Hana", b], ["Bo", a], ["Cy", a], ["Dee", b]].forEach(([n, targetId]) => (tie = applyAction(tie, n, { type: "ELIMINATE_PLAYER", targetId }, tickOf(tie))));
assert.equal(tie.state!.phase, "voting");
assert.deepEqual([tie.done, tie.votes, tie.ui.ties], [[], {}, 1]);
[["Hana", c], ["Bo", c], ["Cy", d], ["Dee", c]].forEach(([n, targetId]) => (tie = applyAction(tie, n, { type: "ELIMINATE_PLAYER", targetId }, tickOf(tie))));
assert.notEqual(tie.state!.phase, "voting");
assert.equal(tie.lastVotes![a], c);

// A dropped phone stalls the round until the host covers it
let drop = openGame(room(3), "odd");
drop = applyAction(drop, "Hana", START.odd(null)[0]);
for (const n of ["Hana", "Bo"]) drop = applyAction(drop, n, { type: "PICK", playerId: activeSeat(drop, n)!.id, choice: 0 }, tickOf(drop));
assert.equal(activeSeat(drop, "Hana"), null);
drop = setMembers(drop, drop.members.map((m) => (m.name === "Cy" ? { ...m, here: false, local: true } : m)));
assert.equal(activeSeat(drop, "Hana")?.name, "Cy");
// Someone who joins mid-game is dealt in when the host plays again
for (const game of ["odd", "guess", "seat", "potato", "tune", "head", "mafia"] as GameId[]) {
  let late = openGame(room(4), game);
  late = applyAction(late, "Hana", START[game](late.state)[0]);
  late = { ...late, state: { ...late.state!, phase: "summary" } };
  late = setMembers(late, [...late.members, { name: "Late", here: true, local: false }]);
  assert.equal(late.state!.players.length, 4, "the finished game keeps its scores");
  late = applyAction(late, "Hana", game === "mafia" ? { type: "PLAY_AGAIN" } : START[game](late.state)[0]);
  assert.equal(late.state!.players.at(-1)!.name, "Late", `${game} deals in the late joiner`);
}
console.log("ok ties, dropped phones and late joiners");
