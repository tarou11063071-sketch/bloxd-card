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
    setTargetedPlayerSettingForEveryone(id) { if (!meshes.has(id) && !players.has(id)) errors.push("setAll missing " + id); },
    setOtherEntitySetting(pid, id, k, v) { if (!meshes.has(id)) errors.push("setFor missing " + id); if (k === "canSee") vis.set(pid + "|" + id, v); },
    getPlayerDbValue(pid, k) { return pdb[pid + "|" + k] ?? null; },
    getLobbyDbValue(k) { return ldb[k] ?? null; },
    setLobbyDbValue(k, v) { if (typeof v !== "string" && typeof v !== "number") errors.push("lobby db type"); ldb[k] = v; },
    getPlayerDbId(pid) { return "db_" + pid; },
    getBlock(x, y, z) { const k = x + "," + y + "," + z; return blocks.has(k) ? blocks.get(k) : (y < GROUND ? "Grass Block" : "Air"); },
    getBlockSolidity(x, y, z) { return api.getBlock(x, y, z) !== "Air"; },
    setBlock(x, y, z, n) { blocks.set(x + "," + y + "," + z, n); },
    isBlockInLoadedChunk() { return true; },
    setPlayerDbValue(pid, k, v) { pdb[pid + "|" + k] = v; },
    openShop(pid, toggle, cat) { if (toggle) errors.push("openShop toggle (closes on B)"); shop.open = [pid, cat]; },
    configureShopCategoryForPlayer(pid, cat, cfg) { if (!cfg.customTitle) errors.push("cat title"); },
    createShopItemForPlayer(pid, cat, key, item) {
      if (!item.image) errors.push("shop image");
      if (/\p{Extended_Pictographic}/u.test(JSON.stringify(item))) errors.push("emoji in shop");
      shop.items[pid + "|" + cat + "|" + key] = item;
    },
    sendOverShopInfo() {},
  };
  const shop = { open: null, items: {} };
  const vis = new Map();
  const pdb = {}, ldb = {};
  const ctx = { api, console: { log: (m) => logs.push(String(m)) }, Date: { now: () => T } };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return {
    vis, blocks, shop, pdb, ldb, ctx, api, meshes, opts, logs, msgs, players, errors,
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
  const T0 = S.ctx.TABLES[0];
  if (T0.owner !== "p0") throw new Error("first seated player is not owner");
  // オーナーがルールをランダムに変更（メニュー経由）
  const RO = S.ctx.RULE_OPTS;
  RO.forEach((o, i) => {
    if (Math.random() < 0.5) return;
    if (o[3] === null) S.ctx.onPlayerBoughtShopItem("p0", "settings", "o" + i, {}, "");
    else S.ctx.onPlayerBoughtShopItem("p0", "settings", "o" + i, {}, String(o[3][Math.floor(Math.random() * o[3].length)]));
  });
  if (humans > 1) {
    const before = JSON.stringify(T0.opt);
    S.ctx.onPlayerBoughtShopItem("p1", "settings", "o3", {}, "");
    if (JSON.stringify(T0.opt) !== before) throw new Error("non-owner changed settings");
  }
  for (const pid of pids) {
    if (iter % 2) {
      // B キー -> メニュー -> 「投票する」
      const b = (S.opts[pid].customButtons || []).find((x) => x.keycode === "KeyB");
      if (!b || b.id !== "menu") throw new Error("no B menu button");
      S.ctx.onPlayerPressedButton(pid, "menu");
      if (!S.shop.open || S.shop.open[1] !== "vote") throw new Error("menu not opened on vote tab");
      const it = S.shop.items[pid + "|vote|g_" + key];
      if (!it || !it.canBuy) throw new Error("vote item not buyable");
      S.ctx.onPlayerBoughtShopItem(pid, "vote", "g_" + key, it);
      if (!S.shop.items[pid + "|vote|g_" + key].isSelected) throw new Error("vote not reflected in menu");
    } else S.ctx.onPlayerPressedButton(pid, "v_" + key);
  }
  S.adv(9000);
  const T = S.ctx.TABLES[0];
  const cam = S.opts.p0.gameCamera;
  if (!cam || cam.mode !== "fixed" || !cam.position || !cam.lookAt) throw new Error("seat camera not set");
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
  const markers = S.ctx.TABLES.reduce((a, t) => a + t.seats.filter((s) => s.marker).length, 0) + (S.ctx.BG ? S.ctx.BG.meshCount() : 0);
  if (S.meshes.size !== markers) throw new Error("mesh leak " + S.meshes.size + " vs " + markers);
  // ランク: 人間の RP が記録され、リーダーボードに載る
  if (S.ctx.CFG.rank.enabled) {
    const board = JSON.parse(S.ldb["cl_board"] || "[]");
    if (!board.length) throw new Error("leaderboard empty");
    if (board.some((e, i) => i && board[i - 1].rp < e.rp)) throw new Error("board not sorted");
    const b = (S.opts.p0.customButtons || []).find((x) => x.keycode === "KeyG");
    if (!b) throw new Error("no G button");
    S.ctx.onPlayerPressedButton("p0", "rank");
    const txt = (v) => (Array.isArray(v) ? v.map((x) => x.str || "").join("") : String(v || ""));
    const lb = txt(S.opts.p0.RightInfoText);
    if (lb.indexOf("リーダーボード") < 0 || lb.indexOf("カードゲーム ランク") < 0 || lb.indexOf("ボードゲーム ランク") < 0) throw new Error("leaderboard panel not shown");
    if (!/(木|石|鉄|金|ダイヤ)[ⅠⅡⅢ]/.test(lb)) throw new Error("no sub-tier label");
    if (S.shop.open && S.shop.open[1] === "ranking") throw new Error("ranking still in shop");
    S.ctx.onPlayerPressedButton("p0", "rank");
    S.adv(400);
    if (txt(S.opts.p0.RightInfoText).indexOf("リーダーボード") >= 0) throw new Error("leaderboard not closed");
  }
  if (iter === 0) {
    S.ctx.onPlayerPressedButton("p0", "leave");
    S.adv(500);
    if (S.opts.p0.gameCamera.mode !== "default") throw new Error("camera not restored");
  }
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

// ボードゲーム卓（オセロ / 将棋）: 人間が1手指してから CPU 同士で終局まで
function runBoard(gameId, iter) {
  const S = makeCtx();
  S.adv(4000);
  const BG = S.ctx.BG, T = BG._test.TABLES[0];
  if (!T.built) throw new Error("board not built");
  S.join("p0", "Human0", [T.ox + 4.5, T.oy + 1, T.oz - 2.5]);
  S.ctx.onPlayerChat("p0", "!sit 1"); // カード卓に座ってから
  S.players.get("p0").pos = [T.ox + 4.5, T.oy + 1, T.oz - 2.5]; // ボード卓まで歩く
  S.ctx.onPlayerChat("p0", "!bgsit 1"); // ボード卓へ移動するとカード卓から立つ
  if (S.ctx.PL.p0.t >= 0) throw new Error("still seated at card table");
  // 別館: 盤は床の上（カードの卓面と同じ高さ）、ホールの東の壁に入口
  const top = S.ctx.TABLES[0].c[1] - 1;
  if (T.oy !== top) throw new Error("board not on floor " + T.oy + " vs " + top);
  if (S.blocks.get(T.ox + "," + (T.oy - 1) + "," + T.oz) === undefined) throw new Error("no annex floor under board");
  // ホール完成まで進める
  S.adv(20000);
  const hb = S.ctx.hallBounds();
  if (S.api.getBlock(hb.x1, top + 1, hb.cz) !== "Air") throw new Error("no door to annex");
  if (S.api.getBlock(hb.x1, top + 1, hb.cz + 5) === "Air") throw new Error("no shared wall");
  if (S.api.getBlock(T.ox + 30, top + 1, hb.cz + 10) === "Air") throw new Error("no annex east part");
  if (!S.blocks.get((T.ox + 4) + "," + T.oy + "," + (T.oz + 4))) throw new Error("board cleared by hall");
  if (S.opts.p0.gameCamera.mode !== "fixed") throw new Error("board camera not fixed");
  // ボード卓に座っている人にはカードの卓のメッシュが見えない
  const cardMesh = Object.keys(S.ctx.MESH)[0];
  if (S.vis.get("p0|" + cardMesh) !== false) throw new Error("card mesh visible to board player");
  // カード卓に座っている人にはボードのメッシュが見えない
  S.join("p1", "Human1", [0.5, 5, 4]);
  S.ctx.onPlayerChat("p1", "!sit 1");
  S.adv(1200);
  const anyBoard = [...S.meshes.keys()].find((id) => !S.ctx.MESH[id]);
  if (S.vis.get("p1|" + anyBoard) !== false) throw new Error("board mesh visible to card player");
  S.ctx.onPlayerChat("p0", "!" + gameId);
  S.ctx.onPlayerChat("p0", "!cpu");
  if (T.phase !== "play") throw new Error("board game not started");
  // 人間の1手: 黄色ヒント（将棋は先に駒を選ぶ）を右クリック
  const N = BG._test.games[gameId].N, cell = (r, c) => [T.ox + c, T.oy, T.oz + (N - 1 - r)];
  const click = (r, c) => { const p = cell(r, c); S.ctx.onPlayerAltAction("p0", p[0], p[1], p[2], "", null); S.adv(400); };
  if (gameId === "shogi") click(6, 2); // 先手の歩（7七）
  const h = Object.keys(T.hints).map(Number);
  if (!h.length) throw new Error("no hints");
  click(Math.floor(h[0] / N), h[0] % N);
  if (!T.last) throw new Error("human move not applied");
  if (gameId === "othello" && [...S.meshes.values()].filter((m) => m.type === "Box" && m.o.height === 0.16).length < 10) throw new Error("no othello disc meshes");
  if (gameId === "shogi" && ![...S.meshes.values()].some((m) => m.type === "Box" && m.o.depth > 0.8)) throw new Error("no shogi piece boxes");
  T.seats[0] = { cpu: true, name: "CPU" };
  T.cpuAt = 0;
  let guard = 0;
  while (T.phase === "play" && guard++ < 20000) S.adv(1000);
  if (T.phase !== "over") throw new Error(gameId + " did not finish");
  S.adv(9000);
  if (T.phase !== "idle") throw new Error("board not reset");
  const cardMarkers = S.ctx.TABLES.reduce((a, t) => a + t.seats.filter((s) => s.marker).length, 0);
  // ボードゲームのランク（引き分け以外）は別のリーダーボードに入る
  const rpB = S.pdb["p0|cl_bg_rp"];
  if (rpB !== undefined && !JSON.parse(S.ldb["cl_bgboard"] || "[]").length) throw new Error("board-game leaderboard empty");
  if (S.pdb["p0|cl_rp"] !== undefined) throw new Error("board game changed card RP");
  S.ctx.onPlayerChat("p0", "!bgstand");
  S.adv(1200);
  if (S.opts.p0.gameCamera.mode !== "default") throw new Error("camera not restored after board");
  if (S.meshes.size !== Object.keys(S.ctx.MESH).length + BG.meshCount() || BG.meshCount() !== 20) throw new Error("board mesh leak " + S.meshes.size + " / " + BG.meshCount());
  if (S.errors.length) throw new Error("api errors: " + S.errors.slice(0, 5).join(", "));
  if (S.logs.length) throw new Error("logs: " + S.logs.slice(0, 3).join("\n"));
}
for (const g of ["othello", "shogi"]) {
  const n = Math.max(1, Math.floor(N / 5));
  for (let i = 0; i < n; i++) runBoard(g, i);
  console.log("board " + g, "OK x" + n);
}
module.exports = { makeCtx };
