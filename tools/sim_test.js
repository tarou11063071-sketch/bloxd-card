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
    updateMeshEntity(id, type, o) { if (!meshes.has(id)) return void errors.push("update missing " + id); if (meshes.get(id).type !== type) errors.push("update type " + id); meshes.get(id).o = o; },
    getPlayerFacingInfo(pid) { return facing[pid] || null; },
    getEntitiesInRect(a, b) {
      const inR = (q) => q && q.every((v, i) => v >= a[i] && v <= b[i]);
      return [...[...meshes].filter(([, m]) => inR(m.pos)).map(([id]) => id), ...[...players].filter(([, p]) => inR(p.pos)).map(([id]) => id)];
    },
    deleteMeshEntity(id) { if (!meshes.has(id)) errors.push("delete missing " + id); meshes.delete(id); return true; },
    setPosition(id, x, y, z) {
      if (players.has(id)) players.get(id).pos = [x, y, z];
      else if (!meshes.has(id)) errors.push("setPosition missing " + id);
      else meshes.get(id).pos = [x, y, z];
    },
    getPosition(id) { return players.has(id) ? players.get(id).pos : meshes.has(id) ? meshes.get(id).pos.slice() : [0, 0, 0]; },
    getClientOption(pid, k) { return (opts[pid] || {})[k] ?? (k === "blockReach" ? 6 : null); },
    getEntityName(id) { return players.has(id) ? players.get(id).name : ""; },
    getPlayerIds() { return [...players.keys()]; },
    playerIsInGame(id) { return players.has(id); },
    sendMessage(pid, m) { msgs.push([pid, m]); },
    playSound() {},
    setClientOption(pid, k, v) { (opts[pid] = opts[pid] || {})[k] = v; },
    setTargetedPlayerSettingForEveryone(id, k, v) { if (!meshes.has(id) && !players.has(id)) errors.push("setAll missing " + id); else if (meshes.has(id)) (meshes.get(id).set = meshes.get(id).set || {})[k] = v; },
    setOtherEntitySetting(pid, id, k, v) { if (!meshes.has(id)) errors.push("setFor missing " + id); if (k === "canSee") vis.set(pid + "|" + id, v); if (k === "interactable") inter.set(pid + "|" + id, v); },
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
  const vis = new Map(), inter = new Map();
  const facing = {}; // pid -> { camPos, dir }
  const pdb = {}, ldb = {};
  const ctx = { api, console: { log: (m) => logs.push(String(m)) }, Date: { now: () => T } };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return {
    facing, vis, inter, blocks, shop, pdb, ldb, ctx, api, meshes, opts, logs, msgs, players, errors,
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

// 手札: 画面に対してまっすぐ、20 枚までは重ならず、ほかの人の束や席の目印とも重ならない
function checkHands(S, T, M) {
  const R = S.ctx.CFG.render;
  for (const p of M.players) {
    if (!p.pid) continue;
    const v = T.view.seatv[p.si], cam = S.opts[p.pid].gameCamera, c = cam.position.map((q, i) => q - cam.lookAt[i]);
    if (Math.abs(c[0]) > 1e-6 && Math.abs(c[2]) > 1e-6) throw new Error("card camera is slanted");
    if (cam.playerFacing !== "cursor") throw new Error("card camera without cursor");
    const box = (id) => { const m = S.meshes.get(id); return m.type === "Box" ? [m.pos, m.o.width, m.o.depth] : [m.pos, 0.3, 0.3]; };
    const hits = (a, b) => Math.abs(a[0][0] - b[0][0]) < (a[1] + b[1]) / 2 - 1e-6 && Math.abs(a[0][2] - b[0][2]) < (a[2] + b[2]) / 2 - 1e-6;
    const hand = Object.values(v.faces).filter((g) => g.body && !g.anim).map((g) => box(g.body));
    if (!hand.length && !p.out && p.hand.length) throw new Error("no hand meshes");
    if (hand.length <= 20) hand.forEach((a, i) => hand.forEach((b, j) => { if (i < j && hits(a, b)) throw new Error("hand cards overlap (" + hand.length + ")"); }));
    // 場のカード・山は 1 組だけ、自分の向きのものが見える
    const sees = (id) => S.vis.get(p.pid + "|" + id) !== false;
    const cs = Object.keys(T.view.centers).filter((k) => { const C = T.view.centers[k]; return (C.card ? C.card.parts.map((q) => q.id) : [C.pile]).concat(C.deck || [], C.tag || []).some(sees); });
    const lt = S.meshes.get(T.view.centers[cs[0]].list).set.nameTagInfo.content.map((c) => c.str).join("");
    M.players.forEach((q) => { if (!q.out && lt.indexOf(q.hand.length + "枚") < 0) throw new Error("count list wrong: " + lt); });
    if (cs.length !== 1 || cs[0].replace("*", "") !== String(S.ctx.snapDir(T.seats[p.si].dir))) throw new Error("center not upright for " + p.pid + ": " + cs);
    for (const [id, m] of S.meshes) {
      const sv = S.vis.get(p.pid + "|" + id);
      if (sv === false || (sv === undefined && (m.set || {}).canSee === false) || !S.ctx.MESH[id] || S.ctx.MESH[id].t !== T.i) continue;
      const g = Object.values(v.faces).find((q) => q.parts.some((x) => x.id === id));
      if (g || id === v.cursor || !m.pos || T.view.fly.some((f) => f.id === id)) continue;
      if (hand.some((h) => hits(h, box(id)) )) throw new Error("something overlaps the hand of " + p.pid + ": " + JSON.stringify(S.ctx.MESH[id]));
    }
  }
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
  checkHands(S, T, M);
  let maxMs = 30 * 60 * 1000, ms = 0;
  let prevTotal = cardTotal(M);
  while (T.state === "play" && ms < maxMs) {
    S.adv(250);
    ms += 250;
    if (ms === 20000 && T.match && !T.match.over) checkHands(S, T, T.match);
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
  const markers = S.ctx.TABLES.reduce((a, t) => a + t.seats.filter((s) => s.marker).length, 0) + (S.ctx.BG ? S.ctx.BG.meshCount() : 0) + (S.ctx.MONO ? S.ctx.MONO.meshCount() : 0);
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
// ONLY=uno,aim,othello,shogi,estate,draw のように、一部だけを動かせる（分けて同時に走らせる用）
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean), want = (k) => !ONLY.length || ONLY.indexOf(k) >= 0;
for (const g of games.filter(want)) {
  let total = 0, maxT = 0;
  for (let i = 0; i < N; i++) {
    const humans = 1 + (i % 6);
    const r = runGame(g, humans, i);
    total += r.ms; maxT = Math.max(maxT, r.ms);
  }
  console.log(g, "OK x" + N, "avg sim min", (total / N / 60000).toFixed(1), "max", (maxT / 60000).toFixed(1));
}

// マウスの狙い: 視線は体の目からカーソルの先へ飛び、途中で最初に触れた interactable のメッシュが「相手」になる。
// それでも、カーソルの下にある物が選ばれること（盤のどこでも、どの席からでも）
function aimAt(S, pid, P, how) {
  const cam = S.opts[pid].gameCamera.position, e = S.players.get(pid).pos, eye = how === "camera" ? cam : [e[0], e[1] + 1.6, e[2]];
  const d = P.map((v, i) => v - eye[i]), l = Math.hypot(...d), dir = d.map((v) => v / l);
  S.facing[pid] = { camPos: eye, dir };
  let best = null, bt = Math.min(20, l + 0.02);
  if (how !== "none") for (const [id, m] of S.meshes) {
    const v = S.vis.get(pid + "|" + id), o = m.o;
    if (!(m.set || {}).interactable && S.inter.get(pid + "|" + id) !== true) continue;
    if (v === false || (v === undefined && (m.set || {}).canSee === false)) continue;
    const z = m.type === "Box" ? [o.width, o.height, o.depth] : Array.isArray(o.size) ? o.size : [o.size, o.size, o.size];
    let t0 = 0, t1 = bt;
    for (let k = 0; k < 3; k++) { const a = (m.pos[k] - z[k] / 2 - eye[k]) / dir[k], b = (m.pos[k] + z[k] / 2 - eye[k]) / dir[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t0 <= t1 && t0 < bt) { bt = t0; best = id; }
  }
  return best;
}
function runAim(verbose) {
  const bad = {}, tot = {};
  const note = (k, ok, what) => { tot[k] = (tot[k] || 0) + 1; if (!ok) (bad[k] = bad[k] || []).push(what); };
  const HOW = ["eye", "none", "camera"];
  const ringOn = (S, pid, P) => { const r = [...S.meshes].filter(([id, m]) => m.o.diffuseColor + "" === "255,214,0" && S.vis.get(pid + "|" + id)).map(([, m]) => m.pos); return r.length === 4 && P[0] > Math.min(...r.map((q) => q[0])) && P[0] < Math.max(...r.map((q) => q[0])) && P[2] > Math.min(...r.map((q) => q[2])) && P[2] < Math.max(...r.map((q) => q[2])); };
  // --- モノポリー: 盤の上の全ボタンと全マス、6 席すべての位置から
  {
    const S = makeCtx(); S.adv(64000);
    const M = S.ctx.MONO._test();
    S.join("p0", "Human0", [M.ox + 6.5, M.oy + 1, M.oz - 2.5]); S.adv(600);
    S.ctx.onPlayerPressedButton("p0", "mo_join"); S.adv(800);
    const label = (id) => (((S.meshes.get(id) || {}).set || {}).nameTagInfo || { content: [] }).content.map((c) => c.str).join("");
    const aftName = (k) => ({ startCash: "初期所持金", goal: "勝利目標", timeLimit: "制限時間", goBonus: "通過ボーナス", pot: "積立", players: "合計人数" })[k];
    for (const how of HOW) for (const seat of M.seatPos) {
      S.api.setPosition("p0", ...seat); S.adv(300);
      const r0 = JSON.stringify(M.rules), n = M.btnM.length;
      for (let i = 0; i < n; i++) {
        if (!M.btnM[i] || M.phase === "play") { S.ctx.onPlayerChat("p0", "!moreset"); S.adv(500); }
        if (!M.btnM[i]) { note("mono button/" + how, false, "button gone"); continue; }
        const id = M.btnM[i].id, txt = label(id), z = S.meshes.get(id);
        if (txt.indexOf("開始") >= 0) continue; // 始まると札が変わる
        for (const [fx, fz] of [[0, 0], [0.38, 0.35], [-0.38, -0.35]]) {
          if (!S.meshes.has(id) || M.phase === "play") { note("mono button/" + how, false, txt + " -> pressed another button"); break; }
          const before = JSON.stringify(M.rules), P = [z.pos[0] + fx * z.o.width, z.pos[1] + z.o.height / 2, z.pos[2] + fz * z.o.depth];
          const eid = aimAt(S, "p0", P, how); S.adv(300);
          if (S.ctx.AIM && how === "eye") note("mono ring", ringOn(S, "p0", P), txt);
          S.ctx.onPlayerClick("p0", false, null, null, null, "", eid); S.adv(200);
          const now = JSON.parse(before), aft = M.rules, ch = Object.keys(now).filter((k) => now[k] !== aft[k]);
          note("mono button/" + how, ch.length === 1 && S.meshes.has(id) && txt.indexOf(aftName(ch[0])) >= 0, txt + " -> " + ch);
        }
      }
      if (how === "camera" && seat !== M.seatPos[0]) continue;
      for (let i = 0; i < M.plates.length; i++) {
        const q = S.meshes.get(M.plates[i]), P = [q.pos[0], q.pos[1] + 0.025, q.pos[2]], m0 = S.msgs.length;
        const eid = aimAt(S, "p0", P, how); S.adv(300);
        delete M.inspect.p0;
        S.ctx.onPlayerClick("p0", false, null, null, null, "", eid);
        const got = M.inspect.p0 ? M.inspect.p0.i : -1;
        note("mono tile/" + how, got === i, i + "->" + got);
      }
      delete S.facing.p0;
    }
    if (S.ctx.AIM && (S.errors.length || S.logs.length)) throw new Error("aim errors " + S.errors.concat(S.logs).slice(0, 3));
    if (S.ctx.AIM) {
      if (S.opts.p0.blockReach !== 20) throw new Error("reach not extended");
      S.ctx.onPlayerChat("p0", "!aim"); if (!S.msgs.some((m) => String(m[1]).indexOf("[照準]") === 0)) throw new Error("no aim report");
      S.ctx.onPlayerChat("p0", "!mostand"); S.adv(500);
      if (S.opts.p0.blockReach !== 6 || S.ctx.AIM.count()) throw new Error("aim not released");
    }
  }
  // --- オセロ / 将棋: 開始ボタンと、将棋の自分の駒すべて（手前の駒が視線をさえぎる）
  for (const how of HOW) {
    for (const [txt, id] of [["オセロ CPU", "othello"], ["将棋 CPU", "shogi"]]) {
      const S = makeCtx(); S.adv(4000);
      const T = S.ctx.BG._test.TABLES[0];
      S.join("p0", "Human0", [T.ox + 4.5, T.oy + 1, T.oz - 2]); S.ctx.onPlayerChat("p0", "!bgsit 1"); S.adv(1500);
      const b = T.menu.ids.map((q) => S.meshes.get(q)).find((m) => (((m.set || {}).nameTagInfo || {}).content || []).map((c) => c.str).join("").indexOf(txt) >= 0);
      let eid = aimAt(S, "p0", [b.pos[0] + 0.3 * b.o.width, b.pos[1] + b.o.height / 2, b.pos[2] + 0.3 * b.o.depth], how); S.adv(100);
      S.ctx.onPlayerClick("p0", false, null, null, null, "", eid); S.adv(500);
      note("board start/" + how, T.phase === "play" && T.gameId === id, txt);
      if (id !== "shogi" || T.phase !== "play") continue;
      // 駒の文字の上端（奥の空きマスの手前側）を押しても、その駒が選ばれる
      T.sel = null; eid = aimAt(S, "p0", [T.ox + 2.5, T.oy + 1, T.oz + 3.2], how); S.adv(400);
      S.ctx.onPlayerClick("p0", false, null, null, null, "", eid);
      note("board piece label/" + how, JSON.stringify(T.sel) === JSON.stringify({ from: 56 }), JSON.stringify(T.sel));
      for (let r = 6; r < 9; r++) for (let c = 0; c < 9; c++) {
        if (!T.slots["p" + r + "," + c]) continue;
        T.sel = null; T.turnEnd = S.api.now ? S.api.now() + 1e6 : T.turnEnd;
        eid = aimAt(S, "p0", [T.ox + c + 0.5, T.oy + 1, T.oz + (8 - r) + 0.5], how); S.adv(400);
        if (S.ctx.AIM && how === "eye") note("board ring", ringOn(S, "p0", [T.ox + c + 0.5, 0, T.oz + (8 - r) + 0.5]), r + "," + c);
        S.ctx.onPlayerClick("p0", false, null, null, null, "", eid);
        const sel = JSON.stringify(T.sel);
        note("board piece/" + how, sel === JSON.stringify({ from: r * 9 + c }), r + "," + c + " -> " + sel);
      }
    }
  }
  // --- カード: 手札の全部をなぞる（枠が付いてくる）・クリックする
  for (const how of HOW) {
    const S = makeCtx(); S.adv(4000);
    const T = S.ctx.TABLES[0];
    for (let h = 0; h < 2; h++) { S.join("p" + h, "Human" + h, [0.5, 5, 4 + h]); S.ctx.onPlayerChat("p" + h, "!sit 1"); }
    S.adv(3500); ["p0", "p1"].forEach((p) => S.ctx.onPlayerPressedButton(p, "v_daifugo")); S.adv(9000);
    const M = T.match, me = M.players.find((p) => p.pid === "p1"), v = T.view.seatv[me.si], pr = S.ctx.PL.p1;
    for (let k = 0; k < me.hand.length; k++) {
      const g = v.faces[me.hand[k].id];
      if (!g) break;
      const P = [g.goal[0] + 0.1, g.goal[1] + 0.02, g.goal[2] + 0.15], eid = aimAt(S, "p1", P, how); S.adv(300);
      if (me.hand[k] === undefined) break;
      if (S.ctx.AIM) note("card hover/" + how, pr.cursor === k, k + "->" + pr.cursor);
      const id = me.hand[k].id, had = pr.sel.indexOf(id) >= 0;
      S.ctx.onPlayerClick("p1", false, null, null, null, "", eid);
      note("card click/" + how, (pr.sel.indexOf(id) >= 0) !== had, k + "");
    }
    if (S.ctx.AIM && (S.errors.length || S.logs.length)) throw new Error("aim errors " + S.errors.concat(S.logs).slice(0, 3));
  }
  for (const k in tot) if (verbose || bad[k]) console.log("  " + k, (tot[k] - (bad[k] || []).length) + "/" + tot[k], (bad[k] || []).slice(0, 4).join(" | "));
  if (Object.keys(bad).length) throw new Error("mouse aim is off: " + Object.keys(bad).join(", "));
  console.log("mouse aim OK (" + Object.values(tot).reduce((a, b) => a + b, 0) + " clicks)");
}
if (N && want("aim")) runAim(!!process.env.AIM_VERBOSE);

// UNO で引いたカードは山札から手札へ動き、ほかの人には裏向きのカードだけが見える
if (N && want("draw")) {
  const S = makeCtx();
  S.adv(4000);
  const T = S.ctx.TABLES[0];
  for (let h = 0; h < 2; h++) { S.join("p" + h, "Human" + h, [0.5, 5, 4 + h]); S.ctx.onPlayerChat("p" + h, "!sit 1"); }
  S.adv(3500);
  ["p0", "p1"].forEach((p) => S.ctx.onPlayerPressedButton(p, "v_uno"));
  S.adv(9000);
  const M = T.match, me = M.players.findIndex((p) => p.pid === "p1");
  M.players.forEach((p) => { if (p.pid !== "p1") p.auto = true; });
  let g = 0;
  while ((M.turn !== me || M.phase !== "turn") && g++ < 900) S.adv(100);
  const n = M.players[me].hand.length;
  const pre = T.view.fly.map((f) => f.id); // 直前に引いた別の人のカードがまだ飛んでいることがある
  S.ctx.onPlayerPressedButton("p1", "draw");
  S.adv(200);
  const v = T.view.seatv[M.players[me].si], a = Object.values(v.faces).filter((f) => f.anim), fly = T.view.fly.map((f) => f.id).filter((id) => pre.indexOf(id) < 0);
  if (M.players[me].hand.length !== n + 1 || a.length !== 1 || !fly.length) throw new Error("no draw animation");
  if (fly.some((id) => S.vis.get("p1|" + id) !== false)) throw new Error("drawer sees the back card");
  if (a[0].parts.some((q) => S.vis.get("p0|" + q.id) === true)) throw new Error("drawn card leaked");
  S.adv(1000);
  if (a[0].anim || a[0].pos.join() !== a[0].goal.join() || fly.some((id) => S.meshes.has(id))) throw new Error("draw animation did not finish");
  if (S.errors.length || S.logs.length) throw new Error("draw errors " + S.errors.concat(S.logs).slice(0, 3));
  console.log("uno draw animation OK");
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
  // 開始: 盤の上のボタン（メッシュ / 視線）か数字キーで選ぶ
  const label = (id) => (((S.meshes.get(id).set || {}).nameTagInfo || {}).content || []).map((c) => c.str).join("");
  const menuId = (txt) => { const id = (T.menu ? T.menu.ids : []).find((q) => label(q).indexOf(txt) >= 0); if (!id) throw new Error("no board menu: " + txt); return id; };
  const name = BG._test.games[gameId].name;
  if (S.opts.p0.gameCamera.playerFacing !== "cursor") throw new Error("board camera without cursor");
  if (JSON.stringify(S.opts.p0.middleTextLower).indexOf("クリック") < 0) throw new Error("no board guide");
  S.ctx.onPlayerClick("p0", false, null, null, null, "", menuId(name + " 友だち")); S.adv(400);
  if (T.phase !== "wait") throw new Error("friend button did not wait");
  S.ctx.onPlayerClick("p0", false, null, null, null, "", menuId("やめて")); S.adv(400);
  if (T.phase !== "idle") throw new Error("cancel failed");
  const way = iter % 3, cpuId = menuId(name + " CPU");
  if (way === 0) S.ctx.onPlayerClick("p0", false, null, null, null, "", cpuId);
  else if (way === 1) S.ctx.onPlayerPressedButton("p0", S.opts.p0.customButtons.find((b) => b.keycode === (gameId === "othello" ? "Digit1" : "Digit2")).id);
  else {
    const c = S.opts.p0.gameCamera.position, q = S.meshes.get(cpuId).pos, d = q.map((v, i) => v - c[i]), l = Math.hypot(...d);
    S.facing.p0 = { camPos: c, dir: d.map((v) => v / l) };
    S.ctx.onPlayerClick("p0", false, null, null, null, "", null);
    delete S.facing.p0;
  }
  if (T.phase !== "play" || T.gameId !== gameId) throw new Error("board game not started");
  S.adv(400);
  if (T.menu) throw new Error("board menu left while playing");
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
  if (S.meshes.size !== Object.keys(S.ctx.MESH).length + BG.meshCount() + S.ctx.MONO.meshCount() + (S.ctx.AIM ? S.ctx.AIM.count() : 0) || BG.meshCount() !== 12) throw new Error("board mesh leak " + S.meshes.size + " / " + BG.meshCount());
  if (S.errors.length) throw new Error("api errors: " + S.errors.slice(0, 5).join(", "));
  if (S.logs.length) throw new Error("logs: " + S.logs.slice(0, 3).join("\n"));
}
for (const g of ["othello", "shogi"].filter(want)) {
  const n = Math.max(1, Math.floor(N / 5));
  for (let i = 0; i < n; i++) runBoard(g, i);
  console.log("board " + g, "OK x" + n);
}

// モノポリー: 盤の上の 3D ボタン・土地・サイコロ・山札を、メッシュか視線でクリックして遊ぶ
function monoTools(S, M, pid) {
  const cam = () => S.opts[pid].gameCamera.position;
  const label = (id) => { const t = (S.meshes.get(id).set || {}).nameTagInfo; return t ? t.content.map((c) => c.str).join("") : ""; };
  const sees = (id) => S.vis.get(pid + "|" + id) !== false;
  // 自分に見えて押せるボタン
  const btns = () => M.btnM.map((b) => b.id).filter((id) => sees(id));
  const hitMesh = (id) => { S.adv(300); S.ctx.onPlayerAltAction(pid, null, null, null, "", id); };
  // カーソルの視線だけで押す（ゲーム側が相手を教えてくれない場合）
  const aim = (p) => {
    S.adv(300);
    const c = cam(), d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...d);
    S.facing[pid] = { camPos: c, dir: d.map((v) => v / l) };
    S.ctx.onPlayerClick(pid, false, null, null, null, "", null);
    delete S.facing[pid];
  };
  const find = (txt) => btns().find((id) => label(id).indexOf(txt) >= 0);
  const pressBtn = (txt, ray) => {
    S.adv(200);
    const id = find(txt);
    if (!id) throw new Error("no estate button: " + txt + " / " + btns().map(label).join(" , "));
    if (ray) aim(S.meshes.get(id).pos); else hitMesh(id);
  };
  const tile = (i, ray) => (ray ? aim(S.meshes.get(M.plates[i]).pos) : hitMesh(M.plates[i]));
  return { label, btns, find, pressBtn, tile, hitMesh, aim };
}
function runMono(iter) {
  const S = makeCtx();
  // 前のコードが残したメッシュは起動時に消える
  const old = [S.api.attemptCreateMeshEntity("Box", {}, ""), S.api.attemptCreateMeshEntity("Box", {}, "")];
  S.api.setPosition(old[0], 8, 6, 40); S.api.setPosition(old[1], 500, 6, 40);
  // 前のバージョンの低い天井が残っているワールドでも、カメラの前が空くこと
  S.adv(4000);
  const MO = S.ctx.MONO, M = MO._test();
  if (!M || !M.built) throw new Error("estate board not built");
  if (S.meshes.has(old[0])) throw new Error("old mesh not swept");
  if (!S.meshes.has(old[1])) throw new Error("mesh outside the hall was swept");
  S.api.deleteMeshEntity(old[1]);
  if (M.oy !== S.ctx.TABLES[0].c[1] - 2) throw new Error("estate board not at floor level " + M.oy);
  const oldRoof = S.ctx.TABLES[0].c[1] - 1 + S.ctx.CFG.hall.height;
  S.blocks.set((M.ox + 9) + "," + oldRoof + "," + (M.oz + 9), "Cherry Wood Planks");
  S.adv(60000); // ホール・別館の完成
  const hb = S.ctx.hallBounds(), W = MO.boardSize;
  if (W !== 18) throw new Error("board size " + W);
  if (S.api.getBlock(hb.cx, M.oy + 1, hb.z1) !== "Air") throw new Error("no door to estate annex");
  if (S.api.getBlock(hb.cx + 17, M.oy + 2, hb.z1 + 10) === "Air") throw new Error("no estate annex wall");
  const floorB = S.ctx.CFG.hall.floor;
  for (const [x, z] of [[M.ox + 5, M.oz + 5], [M.ox, M.oz], [M.ox + W - 1, M.oz + W - 1], [M.ox - 1, M.oz + 3]]) {
    const b = S.api.getBlock(x, M.oy, z);
    if (b === "Air" || floorB.indexOf(b) >= 0) throw new Error("estate board block replaced at " + x + "," + z + ": " + b);
  }
  if (floorB.indexOf(S.api.getBlock(M.ox - 3, M.oy, M.oz + 5)) < 0) throw new Error("annex floor missing next to board");
  if (M.seatPos[0][1] !== M.oy + 1) throw new Error("seat height");
  // マスは重ならず、盤の端から端まで並ぶ
  const staticMeshes = MO.meshCount();
  if (staticMeshes < 65) throw new Error("estate static meshes " + staticMeshes);
  S.join("p0", "Human0", [M.ox + 6.5, M.oy + 1, M.oz - 2.5]);
  S.adv(600);
  const zb = (S.opts.p0.customButtons || []).find((b) => b.keycode === "KeyZ");
  if (!zb || zb.id !== "mo_join") throw new Error("no join button near estate");
  if (iter % 2) S.ctx.onPlayerPressedButton("p0", "mo_join");
  else S.ctx.onPlayerAltAction("p0", null, null, null, "", M.status); // 状況ボードをクリックして参加
  if (!MO.isSeated("p0")) throw new Error("not seated at estate");
  const cam = S.opts.p0.gameCamera;
  if (cam.mode !== "fixed" || cam.playerFacing !== "cursor") throw new Error("estate camera not fixed / cursor");
  // カメラと盤のあいだにブロックがない
  for (const T of [[0, 0], [W, 0], [0, W], [W, W], [W / 2, W / 2]]) for (let k = 0; k < 200; k++) {
    const q = [M.ox + T[0], M.oy + 1.1, M.oz + T[1]].map((v, j) => cam.position[j] + (v - cam.position[j]) * (k / 200));
    const b = S.api.getBlock(...q.map(Math.floor));
    if (b !== "Air") throw new Error("camera view blocked by " + b + " at " + q);
  }
  const U = monoTools(S, M, "p0");
  S.adv(600);
  if ((S.opts.p0.customButtons || []).some((b) => b.keycode === "KeyB")) throw new Error("B key still used at estate");
  // 別の人にはボタンが見えない
  S.join("p1", "Human1", [M.ox + 6.5, M.oy + 1, M.oz - 3.5]);
  S.adv(600);
  if (M.btnM.some((b) => S.vis.get("p1|" + b.id) !== false)) throw new Error("panel visible to others");
  // ルール変更（ホスト）
  for (let k = 0; k < (iter % 4) + 1; k++) U.pressBtn("合計人数", k % 2);
  U.pressBtn("制限時間");
  if (M.rules.timeLimit !== 15) throw new Error("rule not changed " + M.rules.timeLimit);
  if (iter % 2) U.pressBtn("勝利目標", true);
  // 矢印 + Z でも操作できる（最初の決定先は「ゲーム開始」）
  if (iter % 3 === 0) { S.ctx.onPlayerPressedButton("p0", "mo_next"); S.ctx.onPlayerPressedButton("p0", "mo_prev"); S.ctx.onPlayerPressedButton("p0", "mo_ok"); }
  else U.pressBtn("ゲーム開始", iter % 3 === 1);
  if (M.phase !== "play") throw new Error("estate not started");
  if (M.players.length !== Math.max(2, M.rules.players)) throw new Error("player count " + M.players.length);
  const me = M.players.find((P) => P.pid === "p0"), mi = M.players.indexOf(me);
  const myTurn = () => M.players[M.turn] === me && !M.q.length && M.rolling <= S.ctx.Date.now() && M.sub !== "moving";
  const seen = {};
  const mineAll = () => Object.keys(M.own).map(Number).filter((i) => M.own[i].o === mi);
  // 1 手進める。土地は買い、カードは山札を押して引く
  const play1 = () => {
    const ray = Math.random() < 0.5, sub = M.sub;
    seen[sub] = (seen[sub] || 0) + 1;
    if (sub === "roll") { if (ray) U.aim(S.meshes.get(M.dice[0]).pos); else U.hitMesh(M.dice[1]); if (M.sub === "roll") throw new Error("dice click ignored"); }
    else if (sub === "jail") U.pressBtn(me.cash > 100 ? "保釈金" : "ゾロ目", ray);
    else if (sub === "buy") { S.adv(200); if (!M.cardM) throw new Error("no deed card"); U.pressBtn("買う", ray); }
    else if (sub === "draw") {
      const wrong = M.drawKind === "chance" ? "chest" : "chance";
      U.hitMesh(M.decks[wrong]); if (M.sub !== "draw") throw new Error("wrong deck accepted");
      if (ray) U.aim(S.meshes.get(M.decks[M.drawKind]).pos); else U.hitMesh(M.decks[M.drawKind]);
      if (M.sub !== "read") throw new Error("deck click ignored");
      S.adv(600);
      if (U.label(M.cardC.L[0]).indexOf(M.card.name) < 0 || M.cardC.L.length < 2) throw new Error("card text missing");
    } else if (sub === "read") U.hitMesh(M.cardM);
    else if (sub === "debt") U.pressBtn("自動で売って払う", ray);
    else if (sub === "post") U.pressBtn("ターン終了", ray);
  };
  let guard = 0;
  while (guard++ < 6000 && M.phase === "play" && !(mineAll().length >= 2 && M.sub === "post" && myTurn())) { if (myTurn()) play1(); S.adv(200); }
  let tested = false;
  if (M.phase === "play" && mineAll().length >= 2) {
    tested = true;
    const t0 = mineAll()[0], cash0 = me.cash;
    // 抵当 → 解除
    U.pressBtn("抵当"); S.adv(300);
    if (!M.hl[t0]) throw new Error("mortgage tile not highlighted");
    if (S.meshes.get(M.plates[t0]).o.diffuseColor.join() !== "60,245,255") throw new Error("tile not lit");
    U.tile(t0, true);
    if (!M.own[t0].m || me.cash <= cash0) throw new Error("mortgage failed");
    U.tile(t0);
    if (M.own[t0].m) throw new Error("unmortgage failed");
    U.pressBtn("戻る");
    // 権利書を見る
    U.tile(t0);
    if (!M.inspect.p0 || M.inspect.p0.C.L.map(U.label).join().indexOf("持ち主") < 0) throw new Error("no deed on tile click");
    if ([M.inspect.p0.C.id, ...M.inspect.p0.C.L].some((q) => S.vis.get("p1|" + q) !== false)) throw new Error("private deed visible to others");
    S.adv(8000);
    if (M.inspect.p0) throw new Error("deed not closed");
    // 建設 → 売却（同じ色をそろえた状態を作る。家は均等に建つ）
    const g = [1, 3], save = g.map((i) => ({ ...M.own[i] })), c0 = me.cash;
    g.forEach((i) => { M.own[i] = { o: mi, h: 0, m: false }; }); me.cash = 3000;
    U.pressBtn("家を建てる"); U.tile(1); U.tile(1, true);
    if (M.own[1].h !== 1) throw new Error("uneven build " + M.own[1].h);
    U.tile(3, true); for (let k = 0; k < 4; k++) { U.tile(1); U.tile(3); }
    if (M.own[1].h !== 5 || M.own[3].h !== 5) throw new Error("hotel not built");
    U.pressBtn("戻る"); U.pressBtn("建物を売る");
    for (let k = 0; k < 6; k++) { U.tile(1); U.tile(3); }
    if (M.own[1].h || M.own[3].h) throw new Error("not sold");
    U.pressBtn("戻る");
    if (M.phase !== "play" || !myTurn()) throw new Error("turn lost while building");
    g.forEach((i, k) => { M.own[i] = save[k]; }); me.cash = c0;
    // 交渉: 自分の土地 + 現金 を Bot に渡す（Bot は得なので承諾するはず）
    const qi = M.players.findIndex((P) => P !== me && !P.out && P.bot);
    U.pressBtn("交渉する"); U.pressBtn(M.players[qi].name); U.tile(t0, true);
    if (me.cash >= 50) U.pressBtn("渡す現金 +$50");
    U.pressBtn("提案を送る");
    if (!M.trade) throw new Error("trade not proposed");
    if (U.btns().length) throw new Error("panel usable while waiting for trade");
    S.adv(3000);
    if (M.trade || M.own[t0].o !== qi) throw new Error("trade not executed");
    if (!myTurn()) throw new Error("turn lost after trade");
    // 相手から提案が来たとき: 承諾のボタンが自分に出る
    const t1 = mineAll()[0];
    if (t1 !== undefined) {
      const keep = M.turn; M.turn = qi; M.players[qi].bot = false; M.players[qi].pid = "x";
      M.trade = { from: qi, to: mi, give: [], get: [t1], giveCash: 0, getCash: 0, rest: 30000, until: S.ctx.Date.now() + 30000, botAt: 0 };
      U.pressBtn("断る");
      if (M.trade || M.own[t1].o !== mi) throw new Error("trade refuse failed");
      M.turn = keep; M.players[qi].bot = true; M.players[qi].pid = null;
    }
  }
  const hud = JSON.stringify(S.opts.p0.RightInfoText);
  if (M.phase === "play" && (hud.indexOf("モノポリー") < 0 || hud.indexOf("手番") < 0)) throw new Error("estate hud");
  if (Object.keys(S.shop.items).some((k) => k.indexOf("|mo_") >= 0)) throw new Error("estate still uses shop menu");
  // 半分はそのままクリックで最後まで、半分は Bot に任せる
  if (iter % 2) { me.bot = true; me.name += "(Bot)"; }
  let g2 = 0, maxM = 0;
  while (M.phase === "play" && g2++ < 60000) {
    if (!me.bot && !me.out && myTurn() && !M.trade) play1();
    S.adv(me.bot || me.out ? 1000 : 200);
    maxM = Math.max(maxM, MO.meshCount());
    for (const P of M.players) {
      if (P.cash < 0) throw new Error("negative cash " + P.name + " " + P.cash);
      if (P.out && P.tok.length) throw new Error("bankrupt token left");
    }
    for (const i of Object.keys(M.own)) {
      const o = M.own[i];
      if (o.o >= 0 && M.players[o.o].out) throw new Error("property owned by bankrupt player");
      if (o.h > 0 && o.m) throw new Error("houses on mortgaged land");
    }
    if (!tested) {
      const houses = Object.values(M.own).reduce((a, o) => a + (o.h > 0 && o.h < 5 ? o.h : 0), 0);
      if (houses + M.bankH !== 32) throw new Error("house bank mismatch " + houses + "+" + M.bankH);
    }
    const boxes = [...S.meshes.entries()].filter(([id, m]) => m.type === "Box" && !S.ctx.MESH[id] && S.vis.get("p0|" + id) !== false).length;
    if (MO.isSeated("p0") && boxes > 100) throw new Error("more than 100 boxes visible: " + boxes);
  }
  if (M.phase !== "over") throw new Error("estate did not finish " + M.phase);
  S.adv(16000);
  if (M.phase === "play" || M.players.length) throw new Error("estate not reset");
  S.ctx.onPlayerPressedButton("p0", "mo_leave");
  S.adv(600);
  if (MO.meshCount() !== staticMeshes) throw new Error("estate mesh leak " + MO.meshCount() + " vs " + staticMeshes);
  if (S.opts.p0.gameCamera.mode !== "default") throw new Error("camera not restored after estate");
  if (S.errors.length) throw new Error("api errors: " + S.errors.slice(0, 5).join(", "));
  if (S.logs.length) throw new Error("logs: " + S.logs.slice(0, 3).join("\n"));
  return { tested, seen, maxM };
}
if (want("estate")) {
  const n = Math.max(1, Math.floor(N / 5)), seen = {};
  let tr = 0, mm = 0;
  for (let i = 0; i < n; i++) { const r = runMono(i); if (r.tested) tr++; mm = Math.max(mm, r.maxM); for (const k in r.seen) seen[k] = (seen[k] || 0) + r.seen[k]; }
  if (!tr) throw new Error("estate build/mortgage/trade path never ran");
  console.log("estate OK x" + n, "(build/mortgage/trade checked in " + tr + ", max meshes " + mm + ", clicks " + JSON.stringify(seen) + ")");
}
module.exports = { makeCtx, monoTools };
