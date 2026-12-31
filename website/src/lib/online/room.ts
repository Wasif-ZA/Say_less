import type { DataConnection, Peer as PeerType, PeerOptions } from "peerjs";
import type { AnyAction, GameId } from "./rules";
import { activeSeat, applyAction, newSnap, openGame, setMembers, stepOf, tickOf, type Member, type Snap } from "./snap";

export interface RoomView {
  role: "host" | "guest";
  code: string;
  me: string;
  status: "open" | "lost";
  snap: Snap;
  stepStart: number; // when this step began, on this phone's clock
}

type ToHost = { t: "hello"; name: string; client: string } | { t: "act"; tick: string; action: AnyAction } | { t: "ping" } | { t: "bye" };
type ToGuest = { t: "snap"; me: string; snap: Snap; age: number } | { t: "ping" } | { t: "end"; why: string };

// ponytail: finds a direct path only, no relay, so some phones on mobile data cannot
// connect. Add a TURN server to this list to cover them.
const PEER_OPTIONS: PeerOptions = {
  config: { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }] },
};
const PREFIX = "say-less-room-";
const LETTERS = "BCDFGHJKMNPQRTVWXY"; // no vowels, so no accidental words
export const CODE_LENGTH = 4;
const MAX_NAME = 20;
const PING_MS = 2500;
const SILENT_MS = 9000;
const JOIN_MS = 15000;
const RETRY_MS = 1500;
const SAVE_KEY = "say_less_room";

let view: RoomView | null = null;
let notice = "";
let peer: PeerType | null = null;
let run = 0; // goes up whenever we leave, so old callbacks know to stop
let retrying = false;
let beat: ReturnType<typeof setInterval> | undefined;
let client = "";
let toHost: DataConnection | null = null;
let hostSeen = 0;
let wake: WakeLockSentinel | null = null;
const guests = new Map<string, { conn: DataConnection; client: string; seen: number }>();
const listeners = new Set<() => void>();

export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const getView = () => view;
export const getNotice = () => notice;

function publish(next: RoomView | null, message = "") {
  view = next;
  notice = message;
  save();
  listeners.forEach((fn) => fn());
}

export function clearNotice() {
  if (notice) publish(view);
}

// ---------- remembering the room across a refresh ----------

function save() {
  try {
    if (!view) sessionStorage.removeItem(SAVE_KEY);
    else {
      const { role, code, me, snap } = view;
      sessionStorage.setItem(SAVE_KEY, JSON.stringify({ role, code, me, client, snap }));
    }
  } catch {}
}

export function resumeRoom() {
  if (view) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? "null");
    if (!saved?.snap) return;
    client = saved.client;
    const members: Member[] = saved.snap.members.map((m: Member) => ({ ...m, here: m.local || m.name === saved.me }));
    const snap: Snap = saved.role === "host" ? { ...saved.snap, members } : saved.snap;
    view = { role: saved.role, code: saved.code, me: saved.me, status: "lost", snap, stepStart: Date.now() };
    enter();
    if (saved.role === "host") void hostAgain(saved.code, run);
    else void joinAgain(run);
    publish(view);
  } catch {}
}

// ---------- shared plumbing ----------

function enter() {
  clearInterval(beat);
  let last = Date.now();
  beat = setInterval(() => {
    const now = Date.now();
    const slept = now - last > PING_MS * 2; // phone was locked, so silence proves nothing
    last = now;
    if (slept) {
      hostSeen = now;
      guests.forEach((g) => (g.seen = now));
    }
    if (view?.role === "host") {
      for (const [name, g] of guests) {
        if (now - g.seen > SILENT_MS) dropGuest(name, g.conn);
        else post(g.conn, { t: "ping" });
      }
    } else if (toHost) {
      if (now - hostSeen > SILENT_MS) void joinAgain(run);
      else post(toHost, { t: "ping" });
    }
  }, PING_MS);
  void stayAwake();
  document.addEventListener("visibilitychange", stayAwake);
}

async function stayAwake() {
  if (!view || document.visibilityState !== "visible" || (wake && !wake.released)) return;
  try {
    wake = await navigator.wakeLock.request("screen");
  } catch {}
}

function close() {
  run++;
  clearInterval(beat);
  document.removeEventListener("visibilitychange", stayAwake);
  void wake?.release().catch(() => {});
  wake = null;
  guests.clear();
  toHost = null;
  retrying = false;
  peer?.destroy();
  peer = null;
}

function post(conn: DataConnection, msg: ToHost | ToGuest) {
  if (conn.open) void conn.send(JSON.stringify(msg));
}

function read<T>(raw: unknown): T | null {
  try {
    const msg = JSON.parse(String(raw));
    return msg && typeof msg.t === "string" ? msg : null;
  } catch {
    return null;
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- host ----------

function setSnap(snap: Snap) {
  if (!view || snap === view.snap) return;
  const moved = stepOf(snap)?.key !== stepOf(view.snap)?.key || snap.game !== view.snap.game;
  publish({ ...view, snap, stepStart: moved ? Date.now() : view.stepStart });
  for (const [name, g] of guests) sendSnap(name, g.conn);
}

function sendSnap(me: string, conn: DataConnection) {
  if (view) post(conn, { t: "snap", me, snap: view.snap, age: Date.now() - view.stepStart });
}

function mark(name: string, patch: Partial<Member>) {
  if (view) setSnap(setMembers(view.snap, view.snap.members.map((m) => (m.name === name ? { ...m, ...patch } : m))));
}

function dropGuest(name: string, conn: DataConnection) {
  if (guests.get(name)?.conn !== conn) return;
  guests.delete(name);
  conn.close();
  mark(name, { here: false });
}

function welcome(conn: DataConnection, rawName: unknown, rawClient: unknown): string | null {
  const refuse = (why: string) => {
    post(conn, { t: "end", why });
    setTimeout(() => conn.close(), 500);
    return null;
  };
  const name = String(rawName ?? "").trim().slice(0, MAX_NAME);
  const id = String(rawClient ?? "");
  if (!view || !name || !id) return refuse("That did not work. Try again.");
  const { members } = view.snap;
  const known = members.find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (known) {
    const live = guests.get(known.name);
    if (known.name === view.me || (live && live.client !== id)) return refuse(`Someone is already called ${known.name}. Pick another name.`);
    guests.set(known.name, { conn, client: id, seen: Date.now() });
    if (live && live.conn !== conn) live.conn.close();
    mark(known.name, { here: true, local: false });
    return known.name;
  }
  guests.set(name, { conn, client: id, seen: Date.now() });
  setSnap(setMembers(view.snap, [...members, { name, here: true, local: false }]));
  return name;
}

function onGuest(conn: DataConnection) {
  let name: string | null = null;
  conn.on("data", (raw) => {
    const msg = read<ToHost>(raw);
    if (!msg || !view) return;
    if (msg.t === "hello") {
      name = welcome(conn, msg.name, msg.client);
      if (name) sendSnap(name, conn);
      return;
    }
    const g = name ? guests.get(name) : undefined;
    if (!name || g?.conn !== conn) return;
    g.seen = Date.now();
    if (msg.t === "bye") removeMember(name);
    if (msg.t === "act" && typeof msg.action?.type === "string") setSnap(applyAction(view.snap, name, msg.action, String(msg.tick)));
  });
  const gone = () => name && dropGuest(name, conn);
  conn.on("close", gone);
  conn.on("error", gone);
}

async function openPeer(code: string, mine: number): Promise<"ok" | "taken" | "failed"> {
  const { default: Peer } = await import("peerjs");
  if (mine !== run) return "failed";
  const p = new Peer(PREFIX + code, PEER_OPTIONS);
  peer = p;
  const result = await new Promise<"ok" | "taken" | "failed">((done) => {
    p.on("open", () => done("ok"));
    p.on("error", (e) => done(e.type === "unavailable-id" ? "taken" : "failed"));
    setTimeout(() => done("failed"), JOIN_MS);
  });
  if (result !== "ok" || mine !== run) {
    p.destroy();
    return result === "ok" ? "failed" : result;
  }
  p.on("connection", onGuest);
  // Losing the matchmaker keeps the game going, but nobody new can join until it is back
  p.on("disconnected", () => setTimeout(() => mine === run && !p.destroyed && p.disconnected && p.reconnect(), RETRY_MS));
  p.on("close", () => mine === run && peer === p && void hostAgain(code, mine));
  return "ok";
}

export async function createRoom(name: string): Promise<void> {
  close();
  const mine = run;
  for (let i = 0; i < 5; i++) {
    const code = Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
    const result = await openPeer(code, mine);
    if (mine !== run) return;
    if (result === "taken") continue;
    if (result === "failed") break;
    const me = name.trim().slice(0, MAX_NAME);
    publish({ role: "host", code, me, status: "open", snap: newSnap(me), stepStart: Date.now() });
    enter();
    return;
  }
  throw new Error("Could not open a room. Check your internet and try again.");
}

async function hostAgain(code: string, mine: number) {
  if (view) publish({ ...view, status: "lost" });
  while (mine === run && view) {
    if ((await openPeer(code, mine)) === "ok") return publish({ ...view, status: "open" });
    await wait(RETRY_MS); // the matchmaker holds the old code for a few seconds
  }
}

export function pickGame(game: GameId | null) {
  if (view?.role === "host") setSnap(openGame(view.snap, game));
}

export function addLocal(raw: string) {
  const name = raw.trim().slice(0, MAX_NAME);
  if (view?.role !== "host" || !name || view.snap.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) return;
  setSnap(setMembers(view.snap, [...view.snap.members, { name, here: true, local: true }]));
}

export function coverFor(name: string) {
  if (view?.role === "host") mark(name, { local: true });
}

export function removeMember(name: string) {
  if (view?.role !== "host" || name === view.me) return;
  const g = guests.get(name);
  guests.delete(name);
  if (g) {
    post(g.conn, { t: "end", why: "The host removed you from the room." });
    setTimeout(() => g.conn.close(), 300);
  }
  setSnap(setMembers(view.snap, view.snap.members.filter((m) => m.name !== name)));
}

export function setUi(key: string, value: unknown) {
  if (view?.role === "host") setSnap({ ...view.snap, ui: { ...view.snap.ui, [key]: value } });
}

// ---------- guest ----------

// Resolves once the host has let us in
async function connect(code: string, name: string, mine: number): Promise<void> {
  const { default: Peer } = await import("peerjs");
  if (mine !== run) return;
  peer?.destroy();
  const p = new Peer(PEER_OPTIONS);
  peer = p;
  await new Promise<void>((done, fail) => {
    const timer = setTimeout(
      () => fail(new Error("Found the room but could not reach the host's phone. Get on the same Wi-Fi as them and try again.")),
      JOIN_MS
    );
    const stop = (e: Error) => {
      clearTimeout(timer);
      fail(e);
    };
    p.on("error", (e) =>
      stop(new Error(e.type === "peer-unavailable" ? `No room called ${code}. Check the code.` : "Could not connect. Check your internet and try again."))
    );
    p.on("open", () => {
      const conn = p.connect(PREFIX + code, { reliable: true });
      conn.on("open", () => post(conn, { t: "hello", name, client }));
      conn.on("data", (raw) => {
        if (mine !== run || peer !== p) return;
        const msg = read<ToGuest>(raw);
        hostSeen = Date.now();
        if (msg?.t === "snap") {
          clearTimeout(timer);
          toHost = conn;
          publish({ role: "guest", code, me: msg.me, status: "open", snap: msg.snap, stepStart: Date.now() - msg.age });
          done();
        } else if (msg?.t === "end") {
          stop(new Error(msg.why));
          if (view) {
            close();
            publish(null, msg.why);
          }
        }
      });
      conn.on("close", () => {
        if (mine === run && peer === p && toHost === conn) void joinAgain(mine);
      });
    });
  });
}

export async function joinRoom(rawCode: string, name: string): Promise<void> {
  close();
  client = crypto.randomUUID();
  const mine = run;
  try {
    await connect(rawCode.trim().toUpperCase(), name.trim().slice(0, MAX_NAME), mine);
  } catch (e) {
    if (mine === run) close();
    throw e;
  }
  if (mine === run) enter();
}

async function joinAgain(mine: number) {
  if (mine !== run || !view || retrying) return;
  retrying = true;
  toHost = null;
  publish({ ...view, status: "lost" });
  while (mine === run && view) {
    try {
      await connect(view.code, view.me, mine);
      break;
    } catch {
      await wait(RETRY_MS);
    }
  }
  if (mine === run) retrying = false;
}

// ---------- both ----------

export function send(action: AnyAction) {
  if (!view) return;
  if (view.role === "host") setSnap(applyAction(view.snap, view.me, action));
  else if (toHost) post(toHost, { t: "act", tick: tickOf(view.snap), action });
}

export function leaveRoom() {
  if (!view) return;
  const { role, me } = view;
  if (role === "host") guests.forEach((g) => post(g.conn, { t: "end", why: `${me} closed the room.` }));
  else if (toHost) post(toHost, { t: "bye" });
  publish(null);
  const mine = run;
  setTimeout(() => mine === run && close(), 300); // let the goodbye go out first
}

export const mySeat = (v: RoomView) => activeSeat(v.snap, v.me);
