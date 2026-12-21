// Bloxd の api を模擬して world_code.js の全ゲームを自動対戦させるテスト
// 使い方: node tools/sim_test.js world_code.js [各ゲームの試合数]
// Mock-api simulation harness for world_code.js
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync(process.argv[2], "utf8");

function makeCtx() {
  let T = 1000000;
  const meshes = new Map();
  let nextId = 1;
  const opts = {};
  const logs = [];
  const msgs = [];
  const players = new Map(); // pid -> {name, pos}
  const errors = [];
  const blocks = new Map();
  const GROUND = Number(process.env.GROUND || 5);
  const api = {
    attemptCreateMeshEntity(type, o, name) {
      if (meshes.size >= 400) return null;
      const id = "m" + nextId++;
      meshes.set(id, { type, o });
      return id;
    },
    updateMeshEntity(id) { if (!meshes.has(id)) errors.push("update missing " + id); },
    deleteMeshEntity(id) { if (!meshes.has(id)) errors.push("delete missing " + id); meshes.delete(id); return true; },
    setPosition(id, x, y, z) {
      if (players.has(id)) players.get(id).pos = [x, y, z];
      else if (!meshes.has(id)) errors.push("setPosition missing " + id);
    },
    getPosition(id) { return players.has(id) ? players.get(id).pos : [0, 0, 0]; },
    getEntityName(id) { return players.has(id) ? players.get(id).name : ""; },
    getPlayerIds() { return [...players.keys()]; },
    playerIsInGame(id) { return players.has(id); },
    sendMessage(pid, m) { msgs.push([pid, m]); },
    playSound() {},
    setClientOption(pid, k, v) { (opts[pid] = opts[pid] || {})[k] = v; },
    setTargetedPlayerSettingForEveryone(id) { if (!meshes.has(id)) errors.push("setAll missing " + id); },
    setOtherEntitySetting(pid, id) { if (!meshes.has(id)) errors.push("setFor missing " + id); },
    getPlayerDbValue() { return null; },
    getBlock(x, y, z) { const k = x + "," + y + "," + z; return blocks.has(k) ? blocks.get(k) : (y < GROUND ? "Grass Block" : "Air"); },
    getBlockSolidity(x, y, z) { return api.getBlock(x, y, z) !== "Air"; },
    setBlock(x, y, z, n) { blocks.set(x + "," + y + "," + z, n); },
    isBlockInLoadedChunk() { return true; },
    setPlayerDbValue() {},
  };
  const ctx = { api, console: { log: (m) => logs.push(String(m)) }, Date: { now: () => T } };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return {
    blocks, ctx, api, meshes, opts, logs, msgs, players, errors,
    adv(ms) { const steps = Math.round(ms / 50); for (let i = 0; i < steps; i++) { T += 50; ctx.tick(50); } },
    join(pid, name, pos) { players.set(pid, { name, pos }); ctx.onPlayerJoin(pid); },
    leave(pid) { ctx.onPlayerLeave(pid); players.delete(pid); },
  };
}

const DECK = { daifugo: 54, oldmaid: 53, uno: 108, doubt: 52 };
function cardTotal(M) {
  let n = M.players.reduce((a, p) => a + p.hand.length, 0);
  if (M.key === "uno") n += M.d.draw.length + M.d.disc.length;
  if (M.key === "doubt") n += M.d.pile.length;
  if (M.key === "oldmaid") n += M.d.discarded;
  if (M.key === "daifugo") n += 0; // played cards leave the game
  return n;
}

function runGame(key, humans, iter) {
  const S = makeCtx();
  const vote = Object.keys(S.ctx.GAME_HANDLERS).indexOf(key) + 1;
  S.adv(100);
  const pids = [];
  for (let h = 0; h < humans; h++) {
    const pid = "p" + h;
    pids.push(pid);
    S.join(pid, "Human" + h, [0.5, 5, 4 + h]);
    S.ctx.onPlayerChat(pid, "!sit 1");
  }
  S.adv(3500);
  for (const pid of pids) S.ctx.onPlayerPressedButton(pid, "v_" + key);
  S.adv(4500);
  const T = S.ctx.TABLES[0];
  if (T.state !== "play" || T.match.key !== key) throw new Error("did not start " + key + " state=" + T.state);
  const M = T.match;
  for (const p of M.players) if (p.pid) p.auto = true; // humans let the CPU play
  let maxMs = 30 * 60 * 1000, ms = 0;
  let prevTotal = cardTotal(M);
  while (T.state === "play" && ms < maxMs) {
    S.adv(250);
    ms += 250;
    if (T.match && !T.match.over) {
      const tot = cardTotal(T.match);
      if (key !== "daifugo" && tot !== DECK[key]) throw new Error(key + " card total " + tot);
      if (key === "daifugo" && tot > prevTotal) throw new Error("daifugo cards increased");
      prevTotal = tot;
      // UI refresh sanity
    }
  }
  if (T.state !== "result") throw new Error(key + " did not finish, state=" + T.state + " phase=" + M.phase + " turn=" + M.turn);
  const places = M.places.length;
  if (places !== M.players.length) throw new Error("places mismatch");
  S.adv(CFGsec(S, "resultSec") * 1000 + 500);
  if (T.match) throw new Error("match not closed");
  const markers = S.ctx.TABLES.reduce((a, t) => a + t.seats.filter((s) => s.marker).length, 0);
  if (S.meshes.size !== markers) throw new Error("mesh leak " + S.meshes.size + " vs " + markers);
  if (S.errors.length) throw new Error("api errors: " + S.errors.slice(0, 5).join(", "));
  if (S.logs.length) throw new Error("logs: " + S.logs.slice(0, 3).join("\n"));
  return { ms, players: M.players.length, state: T.state };
}
function CFGsec(S, k) { return S.ctx.CFG.timing[k]; }

const games = ["daifugo", "oldmaid", "uno", "doubt"];
const N = Number(process.argv[3] || 100);
for (const g of games) {
  let total = 0, maxT = 0;
  for (let i = 0; i < N; i++) {
    const humans = 1 + (i % 6);
    const r = runGame(g, humans, i);
    total += r.ms; maxT = Math.max(maxT, r.ms);
  }
  console.log(g, "OK x" + N, "avg sim min", (total / N / 60000).toFixed(1), "max", (maxT / 60000).toFixed(1));
}
module.exports = { makeCtx };
