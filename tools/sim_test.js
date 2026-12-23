// Bloxd の api を模擬して world_code.js の全ゲームを自動対戦させるテスト
// 使い方: node tools/sim_test.js world_code.js [各ゲームの試合数]
// Mock-api simulation harness for world_code.js
const fs = require("fs");
const vm = require("vm");
const code = fs.readFileSync(process.argv[2], "utf8");

// Bloxd のエンジンは、知らない名前が 1 つでもあると World Code 全体を止める（"`Int32Array` is not available"）。使えない・使えると分かっていない物を先に見つける
{
  const plain = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/.*$/gm, "$1").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  const ng = plain.match(/(?<![.\w])(?:(?:Big)?(?:Int|Uint|Float)\d+(?:Clamped)?Array|ArrayBuffer|DataView|WeakMap|WeakSet|Map|Set|Promise|Proxy|Reflect|Symbol|BigInt|Intl|setTimeout|setInterval|globalThis|window|require|process|structuredClone|async|await|yield|class|new)\b(?!\s*:)|\b[gs]et\s+\w+\s*\(|\.(?:findIndex|findLast|fill|flat|flatMap|at|replaceAll|padStart|padEnd)\(/g);
  if (ng) throw new Error("not available in Bloxd: " + [...new Set(ng)].join(", "));
}
const badBlock = (n) => / Planks$/.test(n) && !/ Wood Planks$/.test(n) || /^(Coal|Gold|Iron|Diamond) Block$/.test(n);

// Bloxd の資料にある名前のうち、このコードで使っているもの（打ち間違いを見つける用）
const SOUNDS = new Set("uiClick levelup crowdCheer exp_collect exp_levelup horrorAccent1 horrorFright ominousBellHit rpgBookFlip1 rpgBookFlip2 rpgBookFlip3 successfulBowHit suspenseRiser lowDrum1 laugh1".split(" "));
const PARTS = new Set("yellowFirecrackerSmall glint scary_face".split(" "));

function makeCtx() {
  let T = 1000000;
  const sounds = [], fx = [];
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
      if (o.blockName && badBlock(o.blockName)) errors.push("no such block " + o.blockName);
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
    playSound(pid, n, v, r) { sounds.push([pid, n]); if (!SOUNDS.has(n)) errors.push("no such sound " + n); if (!(v >= 0 && v <= 1) || !(r >= 0.5 && r <= 4)) errors.push("sound range " + n + " " + v + " " + r); },
    shakePlayerCamera(pid, p, ms) { if (!players.has(pid) || !(p >= 0 && p <= 1) || !(ms > 0)) errors.push("bad shake"); },
    playParticleEffect(o) { fx.push(o.presetId || o.texture); if (!PARTS.has(o.presetId || o.texture)) errors.push("no such particle " + (o.presetId || o.texture)); if (o.pos1.concat(o.pos2).some((v) => !isFinite(v))) errors.push("bad particle pos"); },
    setClientOption(pid, k, v) { (opts[pid] = opts[pid] || {})[k] = v; },
    setTargetedPlayerSettingForEveryone(id, k, v) { if (!meshes.has(id) && !players.has(id)) errors.push("setAll missing " + id); else if (meshes.has(id)) (meshes.get(id).set = meshes.get(id).set || {})[k] = v; },
    setOtherEntitySetting(pid, id, k, v) { if (!meshes.has(id)) errors.push("setFor missing " + id); if (k === "canSee") vis.set(pid + "|" + id, v); if (k === "interactable") inter.set(pid + "|" + id, v); },
    getPlayerDbValue(pid, k) { return pdb[pid + "|" + k] ?? null; },
    getLobbyDbValue(k) { return ldb[k] ?? null; },
    setLobbyDbValue(k, v) { if (typeof v !== "string" && typeof v !== "number") errors.push("lobby db type"); ldb[k] = v; },
    getPlayerDbId(pid) { return "db_" + pid; },
    getBlock(x, y, z) { const k = x + "," + y + "," + z; return blocks.has(k) ? blocks.get(k) : (y < GROUND ? "Grass Block" : "Air"); },
    getBlockSolidity(x, y, z) { return api.getBlock(x, y, z) !== "Air"; },
    setBlock(x, y, z, n) { if (badBlock(n)) errors.push("no such block " + n); blocks.set(x + "," + y + "," + z, n); },
    // 「Oak Planks」のような Bloxd に無い名前は null（本物は「Maple Wood Planks」の形）
    blockNameToBlockId(n) { return badBlock(n) ? null : 1; },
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
    sounds, fx, facing, vis, inter, blocks, shop, pdb, ldb, ctx, api, meshes, opts, logs, msgs, players, errors,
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

/* ---- 見やすさ: 座っている人のカメラで画面（1600x900）に写し、名札の大きさ・色・重なりを調べる ----
 *   実機の名札は、文字に黒いふちが付き、メッシュの位置より 0.82 ブロック上・0.086 奥に出る。文字 1px は 0.0088〜0.0105 ブロック */
function camera(S, pid) {
  const K = S.opts[pid].gameCamera, a = K.position, n = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const f = n(K.lookAt.map((v, i) => v - a[i])), rt = n([f[2], 0, -f[0]]), up = [f[1] * rt[2] - f[2] * rt[1], f[2] * rt[0] - f[0] * rt[2], f[0] * rt[1] - f[1] * rt[0]];
  const F = 450 / Math.tan((K.fov * Math.PI) / 360), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const away = n([f[0], 0, f[2]]);
  return { away, at: (p) => { const d = p.map((v, i) => v - a[i]), z = dot(d, f); return { x: 800 + (F * dot(d, rt)) / z, y: 450 - (F * dot(d, up)) / z, k: F / z }; } };
}
const rgbOf = (c) => (Array.isArray(c) ? c : c[0] === "#" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number));
const lum = (c) => { const v = rgbOf(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const seen = (S, pid, id) => { const v = S.vis.get(pid + "|" + id), m = S.meshes.get(id); return v !== undefined ? v : (m.set || {}).canSee !== false; };
// 見えている名札の一覧 { id, txt, px: 一番小さい文字, x0, x1, y0, y1 }。色もここで調べる
function labelsOf(S, pid, min, onBody) {
  const C = camera(S, pid), out = [];
  for (const [id, m] of S.meshes) {
    if (!seen(S, pid, id) || !m.pos) continue;
    const tag = m.per && pid in m.per ? m.per[pid] : (m.set || {}).nameTagInfo;
    if (!tag || !tag.content || !tag.content.length) continue;
    const q = C.at([m.pos[0] + C.away[0] * 0.086, m.pos[1] + 0.82, m.pos[2] + C.away[2] * 0.086]);
    if (q.y < -20 || q.y > 920 || q.x < -50 || q.x > 1650 || q.k < 20) continue; // 画面の外・別の卓
    let w = 0, px = 1e9, big = 0; const txt = tag.content.map((t) => t.str).join("");
    for (const t of tag.content) {
      const s = parseFloat(t.style.fontSize || 20);
      for (const ch of t.str) w += s * (ch === " " ? 0.3 : ch.charCodeAt(0) < 256 ? 0.6 : 1);
      if (!t.str.trim()) continue;
      px = Math.min(px, s); big = Math.max(big, s);
      const clear = /^rgba\(.*, ?0\)$/.test(tag.backgroundColor || ""), bg = clear ? onBody && onBody(id) : tag.backgroundColor;
      const a = lum(t.style.color || "#ffffff"), b = bg ? lum(bg) : 0;
      if (a < 0.3 || (a + 0.05) / (b + 0.05) < 3.5) throw new Error("hard to read: \"" + t.str + "\" " + t.style.color + " on " + bg);
    }
    const u = q.k * 0.0105, l = { id, txt, px: px * q.k * 0.0088, x0: q.x - (w * u) / 2, x1: q.x + (w * u) / 2, y0: q.y - (big * u) / 2, y1: q.y + (big * u) / 2 };
    if (l.px < min) throw new Error("label too small: \"" + txt + "\" " + l.px.toFixed(1) + " px");
    out.push(l);
  }
  return out;
}
// メッシュ（箱）の上の面が画面で占める範囲
function boxOnScreen(S, C, id) {
  const m = S.meshes.get(id), o = m.o, z = o.size ? (Array.isArray(o.size) ? o.size : [o.size, o.size, o.size]) : [o.width, o.height, o.depth];
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((s) => C.at([m.pos[0] + (s[0] * z[0]) / 2, m.pos[1] + z[1] / 2, m.pos[2] + (s[1] * z[2]) / 2]));
  return { x0: Math.min(...q.map((v) => v.x)), x1: Math.max(...q.map((v) => v.x)), y0: Math.min(...q.map((v) => v.y)), y1: Math.max(...q.map((v) => v.y)) };
}
const over = (a, b) => Math.min(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); // 重なりの深さ（px）
const BAR = 792; // これより下は体力バーと持ち物欄に隠れる
function lookCards(S, T, M, p) {
  const C = camera(S, p.pid), L = labelsOf(S, p.pid, 17), v = T.view.seatv[p.si], up = [M.d.push, M.d.hov].map(String);
  const faces = Object.entries(v.faces).filter(([id, g]) => g.body && !g.anim && up.indexOf(id) < 0 && PLsel(S, p.pid).indexOf(id) < 0).map(([, g]) => g), hand = faces.map((g) => boxOnScreen(S, C, g.body));
  // UNO: 暗くしたカードでも、字（白か黒のブロック）と地の色の差が残っている
  faces.forEach((g) => { if (!g.uno || !g.parts.some((q) => !q.box)) return; const m = S.meshes.get(g.parts.filter((q) => q.box).pop().id), a = lum(m.o.diffuseColor), t = g.uno === 2 ? 0.01 : 0.9, k = (Math.max(a, t) + 0.05) / (Math.min(a, t) + 0.05); if (k < 2.9) throw new Error("UNO digit hard to read " + m.o.diffuseColor + " " + k.toFixed(2)); });
  const own = {}; faces.forEach((g) => g.parts.forEach((q) => (own[q.id] = 1)));
  hand.forEach((h) => { if (h.y1 > BAR || h.x0 < 0 || h.x1 > 1600) throw new Error("hand under the bar: " + JSON.stringify(h)); if (faces.length <= 20 && h.x1 - h.x0 < 60) throw new Error("hand cards too small"); });
  const c = Object.keys(T.view.centers).map((k) => T.view.centers[k]).filter((q) => Object.keys(q.names).some((k) => q.names[k].id && seen(S, p.pid, q.names[k].id)))[0];
  if (!c) throw new Error("no names for " + p.pid);
  const mid = c.cards.filter((g) => g.body).map((g) => boxOnScreen(S, C, g.body)), deck = c.deck ? [boxOnScreen(S, C, c.deck)] : [];
  const stage = (T.view.stage || []).length > 0;
  for (const l of L) {
    if (own[l.id] || S.ctx.MESH[l.id] === undefined || S.ctx.MESH[l.id].t !== T.i) continue;
    if (hand.some((h) => over(l, h) > 3)) throw new Error("label over the hand (" + faces.length + "): " + l.txt);
    if (!stage && M.phase !== "color" && mid.some((h) => over(l, h) > 3)) throw new Error("label over the centre card: " + l.txt);
    if (l.id !== c.deckTag && M.phase !== "color" && deck.some((h) => over(l, h) > 6)) throw new Error("label over the deck: " + l.txt);
    for (const q of L) if (q !== l && !own[q.id] && over(l, q) > 3) throw new Error("labels overlap: " + l.txt + " / " + q.txt);
  }
  // 3D ボタンは、手札・ほかの名札に重ならない（色選びのボタンは中央のカードの上に出す）
  const bt = (v.btns || []).map((b) => boxOnScreen(S, C, b.id)), tags = (v.btns || []).map((b) => b.tag);
  bt.forEach((b, i) => { if (hand.some((h) => over(b, h) > 3)) throw new Error("button over the hand"); if (M.phase !== "color" && mid.some((h) => over(b, h) > 3)) throw new Error("button over the centre card"); const t = L.find((l) => l.id === tags[i]); if (!t) throw new Error("button without a label"); if (over(t, b) < 8 || Math.abs((t.x0 + t.x1 - b.x0 - b.x1) / 2) > 8 || Math.abs((t.y0 + t.y1 - b.y0 - b.y1) / 2) > 10) throw new Error("button label is off: " + t.txt); for (const l of L) if (tags.indexOf(l.id) < 0 && !own[l.id] && over(l, b) > 3) throw new Error("label over a button: " + l.txt); });
  if (hand.some((h) => mid.some((q) => over(h, q) > 0))) throw new Error("hand over the centre card");
}
// オセロ・将棋: 字は暗い駒の上の明るい字。盤のマスは全部、画面の中（体力バーより上）に入る
function lookBoard(S, T, pid) {
  const body = {}, C = camera(S, pid), N = T.st && T.gameId === "othello" ? 8 : 9;
  for (const k in T.slots) T.slots[k].eids.forEach((id) => (body[id] = S.meshes.get(T.slots[k].eids[0])));
  const L = labelsOf(S, pid, 17, (id) => body[id] && body[id].o.diffuseColor);
  for (const q of [[0, 0], [N, 0], [0, N], [N, N]]) { const p = C.at([T.ox + q[0], T.oy + 1, T.oz + q[1]]); if (p.y < 5 || p.y > BAR - 100 || p.x < 0 || p.x > 1200) throw new Error("board square off screen " + JSON.stringify(p)); }
  if (T.menu) L.forEach((l) => L.forEach((q) => { if (q !== l && over(l, q) > 3) throw new Error("board labels overlap: " + l.txt + " / " + q.txt); }));
  if (T.phase === "play" && T.gameId === "othello") {
    const B = S.ctx.BG._test.blocks(), lines = [...S.meshes].filter(([id, m]) => m.o.blockName === B.othelloLine && Math.min(...m.o.size) === 0.02 && seen(S, pid, id));
    if (lines.length !== 14) throw new Error("othello grid lines " + lines.length);
  }
  return L.length;
}
// モノポリー: 札の文字どうしが重ならない。全部のマスと、押せるボタンが画面の中に入る
function lookMono(S, M, pid) {
  const L = labelsOf(S, pid, 12.5), C = camera(S, pid), tok = M.players.map((P) => P.tag);
  M.plates.concat(M.btnM.map((b) => b.id)).forEach((id) => { const q = boxOnScreen(S, C, id); if (q.y0 < 0 || q.y1 > BAR) throw new Error("estate part off screen " + JSON.stringify(q)); });
  for (const l of L) for (const q of L) if (q !== l && tok.indexOf(l.id) < 0 && tok.indexOf(q.id) < 0 && over(l, q) > 3) throw new Error("estate labels overlap: " + l.txt + " / " + q.txt + " " + over(l, q).toFixed(1));
  return L.length;
}
const PLsel = (S, pid) => ((S.ctx.PL[pid] || {}).sel || []).map(String);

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
    const up = [M.d.push, M.d.hov].map(String); // ババ抜きで持ち上がっているカードは、後ろの段に少しかぶってよい
    const hand = Object.entries(v.faces).filter(([id, g]) => g.body && !g.anim && up.indexOf(id) < 0).map(([, g]) => g).map((g) => box(g.body));
    if (!hand.length && !p.out && p.hand.length > up.length) throw new Error("no hand meshes");
    if (hand.length <= 20) hand.forEach((a, i) => hand.forEach((b, j) => { if (i < j && hits(a, b)) throw new Error("hand cards overlap (" + hand.length + ")"); }));
    // 場のカード・山は 1 組だけ、自分の向きのものが見える
    const sees = (id) => S.vis.get(p.pid + "|" + id) !== false;
    const text = (id) => S.meshes.get(id).set.nameTagInfo.content.map((c) => c.str).join("");
    const cs = Object.keys(T.view.centers).filter((k) => { const C = T.view.centers[k]; return C.cards.reduce((a, g) => a.concat(g.parts.map((q) => q.id)), []).concat(C.deck || [], C.tag || [], Object.values(C.names).map((q) => q.id)).some(sees); });
    if (M.d.show == null) M.players.forEach((q, qi) => { const N = T.view.centers[cs[0]].names[qi]; if (!N || !N.id) throw new Error("no name tag for " + q.name); const lt = text(N.id); if (!q.out && lt.indexOf("「") < 0 && lt.indexOf(q.hand.length + "枚") < 0) throw new Error("count wrong: " + lt + " / " + q.hand.length); });
    lookCards(S, T, M, p);
    if (cs.length !== 1 || cs[0].replace("*", "") !== String(S.ctx.snapDir(T.seats[p.si].dir))) throw new Error("center not upright for " + p.pid + ": " + cs);
    for (const [id, m] of S.meshes) {
      const sv = S.vis.get(p.pid + "|" + id);
      if (sv === false || (sv === undefined && (m.set || {}).canSee === false) || !S.ctx.MESH[id] || S.ctx.MESH[id].t !== T.i) continue;
      const g = Object.values(v.faces).find((q) => q.parts.some((x) => x.id === id));
      if (g || id === v.cursor || id === v.tray || id === v.rim || // 枠と、下に敷く板
         !m.pos || T.view.fly.some((f) => f.id === id) || (T.view.stage || []).some((q) => q.g.parts.some((x) => x.id === id))) continue;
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
      // カードの卓にいる間は、キー操作のボタンを出さない。ショップ画面のメニュー（Bloxd 標準の B で開く）は予備として残っている
      if ((S.opts[pid].customButtons || []).length) throw new Error("side buttons at the card table");
      S.ctx.onPlayerPressedButton(pid, "menu");
      if (!S.shop.open || S.shop.open[1] !== "vote") throw new Error("menu not opened on vote tab");
      const it = S.shop.items[pid + "|vote|g_" + key];
      if (!it || !it.canBuy) throw new Error("vote item not buyable");
      S.ctx.onPlayerBoughtShopItem(pid, "vote", "g_" + key, it);
      if (!S.shop.items[pid + "|vote|g_" + key].isSelected) throw new Error("vote not reflected in menu");
    } else {
      const b = T0.view.lobby[S.ctx.PL[pid].s].btns.find((q) => (S.ctx.MESH[q.id || q.tag] || {}).act === "v_" + key);
      if (!b) throw new Error("no vote button");
      S.adv(300); S.ctx.onPlayerClick(pid, false, null, null, null, "", b.id || b.tag);
      if (T0.votes[pid] !== key) throw new Error("vote button failed");
    }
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
  const lob = T.view.lobby.reduce((a, v) => a + (v ? v.btns.reduce((c, b) => c + !!b.id + !!b.tag + !!b.sub, 0) : 0), 0);
  if (!lob !== !T.seats.some((s) => s.pid)) throw new Error("lobby buttons after the match " + lob);
  if (S.meshes.size !== markers + lob) throw new Error("mesh leak " + S.meshes.size + " vs " + markers);
  // ランク: 人間の RP が記録され、リーダーボードに載る
  if (S.ctx.CFG.rank.enabled) {
    const board = JSON.parse(S.ldb["cl_board"] || "[]");
    if (!board.length) throw new Error("leaderboard empty");
    if (board.some((e, i) => i && board[i - 1].rp < e.rp)) throw new Error("board not sorted");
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
    if (T.view.lobby.some((v) => v && v.pid === "p0")) throw new Error("lobby buttons left behind");
  }
  if (S.errors.length) throw new Error("api errors: " + S.errors.slice(0, 5).join(", "));
  if (S.logs.length) throw new Error("logs: " + S.logs.slice(0, 3).join("\n"));
  return { ms, players: M.players.length, state: T.state };
}
function CFGsec(S, k) { return S.ctx.CFG.timing[k]; }

const games = ["daifugo", "oldmaid", "uno", "doubt"];
const N = Number(process.argv[3] || 100);
// ONLY=uno,om,look,click,brain,aim,othello,shogi,estate,draw,turns_board,turns_mono,turns_uno（ほかのカードも同じ形）のように、一部だけを動かせる（分けて同時に走らせる用）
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

// ババ抜きの演出: ババの場所が、関係ない人に見えない / つき出し・指の位置が相手に伝わる / 演出中は誰も動けない / 途中で抜けても続く
function runOm(iter) {
  const S = makeCtx(); S.adv(4000);
  const T = S.ctx.TABLES[0], isJ = S.ctx.isJoker, pids = ["p0", "p1", "p2"], txt = (v) => (Array.isArray(v) ? v.map((x) => x.str || "").join("") : String(v || ""));
  pids.forEach((p, h) => { S.join(p, "Human" + h, [0.5, 5, 4 + h]); S.ctx.onPlayerChat(p, "!sit 1"); });
  S.adv(3500);
  if (iter % 3 === 2) S.ctx.onPlayerBoughtShopItem("p0", "settings", "o" + S.ctx.RULE_OPTS.findIndex((o) => o[1] === "tempo"), {}, "3");
  pids.forEach((p) => S.ctx.onPlayerPressedButton(p, "v_oldmaid"));
  let g = 0; while (T.state !== "play" && g++ < 400) S.adv(50);
  const M = T.match, sees = (pid, id) => { const v = S.vis.get(pid + "|" + id); return v === undefined ? (S.meshes.get(id).set || {}).canSee !== false : v; };
  let faces = 0, jokers = 0, pairs = 0, titles = {}, left = false, ticks = 0, two = false; // two: 2 人だけ残った番があった（2 人が同時に上がると、一騎打ちにならずに決着する）
  const check = () => {
    const end = M.d.sc && M.d.sc.cap && /最後に残った|持っていたのは/.test(M.d.sc.cap[0]) || M.over;
    const st = T.view.stage || [], pub = st.some((q) => q.name === "b") || end;
    for (const q of st) {
      const spec = q.g.parts.length > 1; if (!spec) continue;
      faces++;
      if (pub) { pairs++; continue; }
      const know = [M.players[M.turn].pid, (M.players[S.ctx.omTarget(M)] || {}).pid];
      for (const pid of pids) if (S.players.has(pid) && know.indexOf(pid) < 0 && q.g.parts.some((x) => sees(pid, x.id))) throw new Error("drawn card leaked to " + pid);
      if (q.g.parts.length && know[0] && !know.some((pid) => pid && sees(pid, q.g.parts[0].id))) throw new Error("drawn card shown to nobody");
    }
    pids.forEach((pid) => { const u = txt(S.opts[pid].middleTextUpper); if (u) titles[u.replace(/Human\d|CPU\S*/g, "*").replace(/\d/g, "N")] = 1; if (/ババ！！/.test(u)) { jokers++; if (!M.players.some((p) => p.pid === pid)) throw new Error("title to a bystander"); } });
    if (cardTotal(M) !== DECK.oldmaid) throw new Error("card total " + cardTotal(M));
  };
  const step = (ms) => { for (let i = 0; i < ms; i += 50) { S.adv(50); ticks++; if (T.match === M) check(); } };
  if (!M.d.sc) throw new Error("no opening");
  step(400); if (!T.view.fly.length) throw new Error("no deal animation");
  while (T.state === "play" && ticks < 20 * 60 * 15) {
    if (M.d.sc || M.over) { // 演出中: 押しても何も変わらない
      const b = JSON.stringify([M.turn, M.players.map((p) => p.hand.map((c) => c.id)), M.d.push]);
      pids.forEach((p) => { if (S.players.has(p)) { S.ctx.onPlayerPressedButton(p, "play"); S.ctx.onPlayerPressedButton(p, "mix"); } });
      if (!M.over && JSON.stringify([M.turn, M.players.map((p) => p.hand.map((c) => c.id)), M.d.push]) !== b) throw new Error("acted during a scene");
      if (iter % 3 === 1 && !left && M.d.grab && M.players[M.turn].pid === "p2") { left = true; S.leave("p2"); } // 引いている最中に抜ける
      step(100); continue;
    }
    const d = M.players[M.turn], ti = S.ctx.omTarget(M), tg = M.players[ti];
    if (S.ctx.activeCount(M) === 2) two = true;
    if (tg.pid && !M.d.push && Math.random() < 0.5) { // つき出す: 本人のカードと、引く人の前のカードが両方動く
      const k = Math.floor(Math.random() * tg.hand.length), id = tg.hand[k].id, v = T.view.seatv[tg.si]; step(150);
      if (M.d.sc || M.over || !v.faces[id] || !v.faces[id].body) continue;
      S.ctx.onPlayerClick(tg.pid, false, null, null, null, "", v.faces[id].body); step(200);
      if (M.d.push !== id) throw new Error("push failed"); if (M.d.sc) continue;
      const f = v.faces[id]; if (!(f.pos[1] > v.faces[tg.hand[(k + 1) % tg.hand.length].id].pos[1] + 0.05) && tg.hand.length > 1 && M.d.hov !== tg.hand[(k + 1) % tg.hand.length].id) throw new Error("pushed card not lifted");
      if (d.pid) { const q = v.backs[tg.hand.findIndex((c) => c.id === id)]; if (!q || Math.abs(q.pos[0] - q.base[0]) + Math.abs(q.pos[2] - q.base[2]) < 0.1) throw new Error("drawer does not see the pushed card"); }
    }
    if (d.pid) {
      if (tg.hand.length > 1) { S.ctx.onPlayerPressedButton(d.pid, "right"); step(150); if (M.d.hov !== tg.hand[S.ctx.PL[d.pid].pickCur].id) throw new Error("hover not shared"); }
      if (tg.pid && isJ(tg.hand.find((c) => c.id === M.d.hov) || {}) && !/ババに手が/.test(txt(S.opts[tg.pid].middleTextLower))) { step(250); if (!M.d.sc && !/ババに手が/.test(txt(S.opts[tg.pid].middleTextLower))) throw new Error("no warning for the joker"); }
      const q = T.view.seatv[tg.si].backs.filter(Boolean); if (q.length !== tg.hand.length) throw new Error("backs " + q.length + " != " + tg.hand.length);
      if (Math.random() < 0.5) S.ctx.onPlayerPressedButton(d.pid, "play"); else S.ctx.onPlayerClick(d.pid, false, null, null, null, "", q[Math.floor(Math.random() * q.length)].body);
      if (!M.d.sc) throw new Error("draw did not start a scene");
      const n = tg.hand.length; step(100); if (tg.hand.length !== n || !T.view.stage.length) throw new Error("no draw scene");
    } else step(200);
  }
  if (T.state !== "result" || M.places.length !== M.players.length) throw new Error("old maid did not finish");
  const loser = M.players[M.places[M.places.length - 1]]; if (!loser.hand.some(isJ)) throw new Error("loser has no joker");
  if (S.fx.indexOf("scary_face") < 0 || S.fx.indexOf("yellowFirecrackerSmall") < 0) throw new Error("missing effects");
  if (two !== Object.keys(titles).some((k) => /一騎打ち/.test(k)) || !Object.keys(titles).some((k) => /ペア！/.test(k))) throw new Error("missing titles " + Object.keys(titles));
  if (!faces || !pairs) throw new Error("no cards on stage");
  S.adv(11000);
  if ((T.view.stage || []).length || T.view.fly.length) throw new Error("stage left over");
  if (pids.some((p) => S.players.has(p) && txt(S.opts[p].middleTextUpper))) throw new Error("title left over");
  if (S.errors.length || S.logs.length) throw new Error("old maid errors " + S.errors.concat(S.logs).slice(0, 3).join("\n"));
  return (ticks / 1200).toFixed(1);
}
if (N && want("om")) { const t = []; for (let i = 0; i < Math.max(3, Math.floor(N / 2)); i++) t.push(runOm(i)); console.log("old maid scenes OK (minutes: " + t.join(" ") + ")"); }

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
  lookBoard(S, T, "p0");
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
  lookBoard(S, T, "p0");
  // 人間の1手: 黄色ヒント（将棋は先に駒を選ぶ）を右クリック
  const N = BG._test.games[gameId].N, cell = (r, c) => [T.ox + c, T.oy, T.oz + (N - 1 - r)];
  const click = (r, c) => { const p = cell(r, c); S.ctx.onPlayerAltAction("p0", p[0], p[1], p[2], "", null); S.adv(400); };
  if (gameId === "shogi") click(6, 2); // 先手の歩（7七）
  const h = Object.keys(T.hints).map(Number);
  if (!h.length) throw new Error("no hints");
  click(Math.floor(h[0] / N), h[0] % N);
  if (!T.last) throw new Error("human move not applied");
  if (gameId === "othello" && [...S.meshes.values()].filter((m) => m.type === "Box" && m.o.height === 0.16).length < 5) throw new Error("no othello disc meshes");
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

// CPU の思考: 旧来の 1 手読み（G.cpu）に勝つ、詰みを見つけたら必ず勝ち切る、戦法を使い分ける、1 tick の量と時間を守る
function runBrain() {
  const S = makeCtx(); S.adv(4000);
  const X = S.ctx.BG._test, out = [];
  const full = (G, T, st) => { const b = G.think(T, st, G.turn(st)); while (!b.done()) b.run(() => false, 0); return b.move(); };
  // side0 / side1 = 手を返す関数。返り値は { winner, plies, st }
  const play = (G, fs, each) => {
    const st = G.init(); let r = null, n = 0;
    while (!r) {
      const s = G.turn(st), mv = fs[s](st);
      if (mv === null || mv === undefined) throw new Error(G.id + " cpu returned no move");
      if (G.id === "shogi" && !X.legal(st, s, mv)) throw new Error("illegal shogi move " + JSON.stringify(mv));
      if (G.id === "othello" && G.apply(JSON.parse(JSON.stringify(st)), mv).err) throw new Error("illegal othello move " + mv);
      G.apply(st, mv); n++; if (each) each(st, s, n); r = G.result(st);
    }
    return { winner: r.winner, plies: n, st: st, text: r.text };
  };
  X.cfg.think.othelloNodes = 3000; X.cfg.think.shogiNodes = 4000;
  [["othello", 6], ["shogi", 4]].forEach(([id, games]) => {
    const G = X.games[id]; let win = 0;
    for (let g = 0; g < games; g++) { const T = {}, me = g % 2, fs = []; fs[me] = (st) => full(G, T, st); fs[1 - me] = (st) => G.cpu(st, 1 - me); if (play(G, fs).winner === me) win++; }
    if (win < games - 1) throw new Error(id + " cpu too weak: " + win + "/" + games);
    out.push(id + " " + win + "/" + games + " wins");
  });
  // CPU 同士: 「詰みを発見」と言ったら 8 手以内に勝つ
  const G = X.games.shogi; let mates = 0;
  for (let g = 0; g < 3; g++) {
    const T = {}; let found = null;
    const r = play(G, [(st) => full(G, T, st), (st) => full(G, T, st)], (st, s, n) => { if (!found && T.plans[s].mode === "詰みを発見") found = [s, n]; });
    if (found) { mates++; if (r.winner !== found[0] || r.plies - found[1] > 8) throw new Error("mate not finished: " + r.text + " " + (r.plies - found[1])); }
  }
  if (!mates) throw new Error("no mate found in self play");
  // 頭金の 1 手詰め
  const st1 = G.init(); st1.b = st1.b.map(() => null); st1.b[8] = { s: 1, k: "K" }; st1.b[26] = { s: 0, k: "P" }; st1.b[76] = { s: 0, k: "K" }; st1.hand[0].G = 1;
  const m1 = full(G, {}, st1); if (m1.drop !== "G" || m1.to !== 17) throw new Error("missed mate in 1: " + JSON.stringify(m1));
  // 戦法: いろいろ選ぶ。相手が振り飛車なら、それ用の戦法に変える
  const names = {}; X.cfg.think.shogiNodes = 50;
  for (let i = 0; i < 40; i++) { const T = {}; full(G, T, G.init()); names[X.plans[T.plans[0].k].name] = 1; }
  if (Object.keys(names).length < 5) throw new Error("few plans " + Object.keys(names));
  for (let i = 0; i < 20; i++) { const T = {}, st = G.init(); full(G, T, st); st.b[13] = st.b[10]; st.b[10] = null; full(G, T, st); if (X.plans[T.plans[0].k].vs.indexOf("f") < 0) throw new Error("plan not switched"); }
  // 卓の上で: 1 tick の局面数の上限、時間の上限、途中で止められたときの立て直し
  X.cfg.think.shogiNodes = 1e7; X.cfg.think.maxMs = 2000;
  const T = X.TABLES[0]; S.join("p0", "Human0", [T.ox + 4.5, T.oy + 1, T.oz - 2.5]); S.ctx.onPlayerChat("p0", "!bgsit 1"); S.ctx.onPlayerPressedButton("p0", "bg_pick_shogi_cpu"); S.adv(500);
  if (T.phase !== "play") { S.ctx.onPlayerPressedButton("p0", S.opts.p0.customButtons.find((b) => b.keycode === "Digit2").id); S.adv(500); }
  if (T.phase !== "play") throw new Error("brain: not started");
  T.seats[0] = { cpu: true, name: "CPU" };
  const until = (n) => { const p0 = T.st.ply; let k = 0; while (T.st.ply === p0 && k++ < n) S.adv(50); if (T.st.ply === p0) throw new Error("cpu did not move in " + n + " ticks"); return k; };
  until(60); const k1 = until(60);
  let most = 0; for (let i = 0; i < 30; i++) { const a = T.brain && T.brain.b && T.brain.b.nodes(), w = T.turnNo; S.adv(50); if (a && w === T.turnNo && T.brain && T.brain.b) most = Math.max(most, T.brain.b.nodes() - a); }
  if (most > X.cfg.think.nodesPerTick) throw new Error("too many nodes in a tick: " + most);
  until(60); S.adv(400); T.brain.busy = true; until(60); until(60); // 途中で止められても指し続ける
  S.api.isNearInterrupt = () => true; until(60); until(60);
  if (JSON.stringify(S.opts.p0.RightInfoText).indexOf("戦法") < 0) { S.adv(1200); if (JSON.stringify(S.opts.p0.RightInfoText).indexOf("戦法") < 0) throw new Error("plan not shown"); }
  if (S.errors.length || S.logs.length) throw new Error("brain errors: " + S.errors.concat(S.logs).slice(0, 3).join("\n"));
  console.log("brain OK: " + out.join(", ") + ", mates " + mates + "/3, plans " + Object.keys(names).length + ", ticks per move " + k1 + ", max nodes per tick " + most);
}
if (want("brain")) runBrain();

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
  lookMono(S, M, "p0");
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
  const been = {};
  const mineAll = () => Object.keys(M.own).map(Number).filter((i) => M.own[i].o === mi);
  // 1 手進める。土地は買い、カードは山札を押して引く
  const play1 = () => {
    const ray = Math.random() < 0.5, sub = M.sub;
    been[sub] = (been[sub] || 0) + 1;
    if (been[sub] < 4) { S.adv(500); if (M.sub === sub && myTurn()) lookMono(S, M, "p0"); }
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
    S.adv(300); lookMono(S, M, "p0");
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
    S.adv(300); lookMono(S, M, "p0");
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
  if (M.phase === "play" && (hud.indexOf("モノポリー") < 0 || hud.indexOf(" の番") < 0)) throw new Error("estate hud");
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
  return { tested, seen: been, maxM };
}
if (want("estate")) {
  const n = Math.max(1, Math.floor(N / 5)), seen = {};
  let tr = 0, mm = 0;
  for (let i = 0; i < n; i++) { const r = runMono(i); if (r.tested) tr++; mm = Math.max(mm, r.maxM); for (const k in r.seen) seen[k] = (seen[k] || 0) + r.seen[k]; }
  if (!tr) throw new Error("estate build/mortgage/trade path never ran");
  console.log("estate OK x" + n, "(build/mortgage/trade checked in " + tr + ", max meshes " + mm + ", clicks " + JSON.stringify(seen) + ")");
}
// 手番の検査: どのゲームでも、自分の番でないときの操作・連打・押しっぱなしで、余計に行動できないこと
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function clean(S, what) { if (S.errors.length || S.logs.length) throw new Error(what + ": " + S.errors.concat(S.logs).slice(0, 3).join("\n")); }
function turnsBoard(gameId, two) {
  const S = makeCtx(); S.adv(4000);
  const BG = S.ctx.BG, T = BG._test.TABLES[0], G = BG._test.games[gameId], N = G.N, B = BG._test.blocks();
  // 印の色が盤の色と同じだと、相手が指したことも動かせる所も見えない
  for (const k of ["hint", "take", "sel", "last"]) if ([B.shogiA, B.shogiB].indexOf(B[k]) >= 0) throw new Error("mark colour equals board: " + k);
  if (new Set([B.hint, B.take, B.sel, B.last]).size !== 4) throw new Error("marks not distinct");
  S.join("p0", "Human0", [T.ox + 4.5, T.oy + 1, T.oz - 2]); S.ctx.onPlayerChat("p0", "!bgsit 1");
  if (two) { S.join("p1", "Human1", [T.ox + 4.5, T.oy + 1, T.oz + 11]); S.ctx.onPlayerChat("p1", "!bgsit 2"); }
  S.adv(1500); S.ctx.onPlayerPressedButton("p0", two ? "bg_" + gameId : "bg_" + gameId + "_cpu"); S.adv(600);
  if (T.phase !== "play") throw new Error("not started " + gameId);
  const P = (r, c) => [T.ox + c, T.oy, T.oz + (N - 1 - r)], board = () => JSON.stringify([T.st.b, T.st.hand, T.st.turn]);
  const ringIds = (pid) => [...S.meshes].filter(([id, m]) => m.o.diffuseColor + "" === "255,214,0" && S.vis.get(pid + "|" + id)).length;
  let own = 0, off = 0, held = 0, maxBox = 0;
  const raw = (pid, r, c) => S.ctx.onPlayerAltAction(pid, ...P(r, c), "", null);
  for (let step = 0; step < 260 && T.phase === "play"; step++) {
    const s = T.st.turn, pid = two ? "p" + s : "p0", other = two ? "p" + (1 - s) : "p0";
    if (step % 15 === 0) { lookBoard(S, T, "p0"); if (two) lookBoard(S, T, "p1"); }
    // 番ではない人がでたらめに押しても、盤も選択も変わらない
    if (two || s === 1) {
      for (let k = 0; k < 4 && T.phase === "play" && T.st.turn === s; k++) {
        const b0 = board(), sel = JSON.stringify([T.sel, T.hints]);
        raw(other, Math.floor(Math.random() * N), Math.floor(Math.random() * N)); off++;
        if (board() !== b0 || JSON.stringify([T.sel, T.hints]) !== sel) throw new Error(gameId + " moved off turn");
        S.adv(250); // この間に CPU が指すことはある
      }
      aimAt(S, other, [T.ox + 4.5, T.oy + 1, T.oz + 1.5], "eye"); S.adv(100);
      if (T.phase === "play" && T.st.turn === s && ringIds(other)) throw new Error("ring shown off turn");
      delete S.facing[other];
      if (!two) { S.adv(200); continue; }
    }
    S.adv(400);
    if (T.phase !== "play" || T.st.turn !== s) continue;
    // 自分の番: 指せる手をでたらめに選ぶ
    if (gameId === "shogi") {
      const mine = T.st.b.map((q, i) => (q && q.s === s ? i : -1)).filter((i) => i >= 0);
      let hs = [];
      for (let k = 0; k < 60 && !hs.length; k++) { const i = pick(mine); raw(pid, Math.floor(i / 9), i % 9); S.adv(300); hs = Object.keys(T.hints).map(Number); }
      if (!hs.length) { S.adv(50000); continue; }
      if (hs.some((i) => T.st.b[i] && T.st.b[i].k === "K")) throw new Error("king can be taken");
    }
    const hs = Object.keys(T.hints).map(Number), t = pick(hs), before = T.st.b.slice();
    if (gameId === "othello") {
      const marks = [...S.meshes].filter(([, m]) => m.o.blockName === B.othelloHint && m.o.size[0] === 0.46).map(([id]) => id);
      if (marks.length !== hs.length) throw new Error("hint marks " + marks.length + " vs " + hs.length);
      if (marks.some((id) => S.vis.get(pid + "|" + id) === false) || (two && marks.some((id) => S.vis.get(other + "|" + id) !== false))) throw new Error("hint marks shown to the wrong player");
    }
    // 押しっぱなし: 100 ms ごとに 1.2 秒続けて届く
    let turns = 0, last = T.st.turn;
    for (let k = 0; k < 12; k++) { raw(pid, Math.floor(t / N), t % N); if (T.pending) { S.ctx.onUiRequestResponded(pid, T.pending.req, true); } if (T.st && T.st.turn !== last) { turns++; last = T.st.turn; } S.adv(100); }
    if (T.phase === "play" && turns !== 1 && !(gameId === "othello" && turns === 0)) throw new Error("held click made " + turns + " moves");
    if (T.sel) throw new Error("held click selected something");
    if (JSON.stringify(before) === JSON.stringify(T.st.b)) throw new Error("move ignored");
    own++; held++;
    maxBox = Math.max(maxBox, [...S.meshes].filter(([id, m]) => m.type === "Box" && !S.ctx.MESH[id] && S.vis.get(pid + "|" + id) !== false).length - 0);
    if (gameId === "shogi" && T.phase === "play") {
      // 漢字: 座っている人のカメラから見て、駒の真ん中に重なる
      for (const q of two ? ["p0", "p1"] : ["p0"]) {
        const cam = S.opts[q].gameCamera.position, i = pick(T.st.b.map((x, k) => (x ? k : -1)).filter((k) => k >= 0)), r = Math.floor(i / 9), c = i % 9;
        const lb = T.slots["p" + r + "," + c].eids.filter((id) => (S.meshes.get(id).set || {}).nameTagInfo && S.vis.get(q + "|" + id) !== false);
        if (lb.length !== 1) throw new Error("labels seen: " + lb.length);
        const m = S.meshes.get(lb[0]).pos, a = [m[0], m[1] + 0.82, m[2] + 0.086 * Math.sign(T.center[2] - cam[2])], k = (cam[1] - (T.oy + 1.24)) / (cam[1] - a[1]);
        const hit = [cam[0] + (a[0] - cam[0]) * k, cam[2] + (a[2] - cam[2]) * k], w = P(r, c);
        if (Math.hypot(hit[0] - w[0] - 0.5, hit[1] - w[2] - 0.5) > 0.03) throw new Error("label off centre " + hit + " vs " + w);
      }
    }
  }
  if (maxBox > 100) throw new Error("more than 100 boxes: " + maxBox);
  if (T.phase === "play") {
    // 投了・退席は 1 回では決まらない。相手側のボタンは効かない
    S.adv(5000);
    if (T.phase === "play") {
      const btn = (x, z) => { S.adv(300); S.ctx.onPlayerAltAction("p0", x, T.oy, z, "", null); };
      btn(T.ox + 6 - 4, T.oz + 9); btn(T.ox + 6, T.oz + 9); if (T.phase !== "play" || !T.seats[0] || T.seats[0].cpu) throw new Error("opponent side button worked");
      btn(T.ox + 6, T.oz - 1); if (T.phase !== "play") throw new Error("resigned with one click");
      S.adv(300); S.ctx.onPlayerPressedButton("p0", "bg_leave"); if (T.phase !== "play" || !BG.isSeated("p0")) throw new Error("left with one press");
      btn(T.ox + 6, T.oz - 1); btn(T.ox + 6, T.oz - 1); if (T.phase === "play") throw new Error("could not resign");
    }
  }
  clean(S, gameId);
  return own + "/" + off;
}
// 将棋の反則: 王手放置・打ち歩詰め・詰みの判定・千日手
function shogiRules() {
  const S = makeCtx(); S.adv(4000);
  const T = S.ctx.BG._test.TABLES[0], G = S.ctx.BG._test.games.shogi, empty = () => { const st = G.init(); st.b = st.b.map(() => null); return st; };
  const put = (st, r, c, s, k, p) => { st.b[r * 9 + c] = { s, k, p: !!p }; };
  const fake = (st) => ({ st, sel: null, hints: {} });
  // 飛車に狙われた王の前の金は、横に動かせない
  let st = empty(); put(st, 8, 4, 0, "K"); put(st, 7, 4, 0, "G"); put(st, 0, 4, 1, "R"); put(st, 0, 0, 1, "K");
  let F = fake(st); G.click(F, 0, { t: "sq", r: 7, c: 4 });
  if (Object.keys(F.hints).join() !== "58") throw new Error("pinned piece can leave: " + Object.keys(F.hints));
  // 頭金で詰み
  st = empty(); put(st, 0, 4, 1, "K"); put(st, 1, 4, 0, "G"); put(st, 2, 4, 0, "P"); put(st, 8, 4, 0, "K"); st.turn = 1;
  let r = G.result(st); if (!r || r.winner !== 0) throw new Error("mate not detected");
  // 打ち歩詰め: 1 筋の隅の王の頭に歩を打って詰む形は打てない
  st = empty(); put(st, 0, 0, 1, "K"); put(st, 0, 1, 1, "N"); put(st, 1, 1, 1, "P"); put(st, 2, 0, 0, "G"); put(st, 2, 1, 0, "S"); put(st, 8, 8, 0, "K"); st.hand[0].P = 1; st.hand[0].G = 1;
  F = fake(st); G.click(F, 0, { t: "hand", s: 0, i: 6 });
  if (F.hints[9]) throw new Error("pawn drop mate allowed");
  F = fake(st); G.click(F, 0, { t: "hand", s: 0, i: 2 });
  if (!F.hints[9]) throw new Error("gold drop mate refused");
  // 千日手
  st = empty(); put(st, 0, 0, 1, "K"); put(st, 8, 8, 0, "K");
  let end = null; for (let k = 0; k < 4; k++) { end = G.result(st); if (k < 3 && end) throw new Error("early draw"); }
  if (!end || end.winner !== -1) throw new Error("no repetition draw");
  if (T.phase !== "idle") throw new Error("table touched");
}
function turnsCards(key, iter) {
  const S = makeCtx(); S.adv(3500);
  const humans = 1 + (iter % 3), T = S.ctx.TABLES[0], pids = [];
  for (let h = 0; h < humans; h++) { pids.push("p" + h); S.join("p" + h, "Human" + h, [0.5, 5, 4 + h]); S.ctx.onPlayerChat("p" + h, "!sit 1"); }
  S.adv(500); pids.forEach((p) => S.ctx.onPlayerPressedButton(p, "v_" + key)); S.adv(9000);
  if (T.state !== "play") throw new Error("cards not started");
  const M = T.match, snap = () => JSON.stringify([M.turn, M.phase, M.players.map((p) => p.hand.map((c) => c.id)), M.places, M.d.pile, M.d.field]);
  const total0 = cardTotal(M); let off = 0, on = 0, prev = total0;
  const acts = ["play", "pass", "draw", "left", "right", "sel", "uno", "c_R", "c_G"];
  for (let k = 0; k < 2500 && T.state === "play"; k++) {
    const pid = pick(pids), pi = M.players.findIndex((p) => p.pid === pid), t = M.turn;
    if (pi < 0) break;
    if (M.players[pi].out) { S.adv(200); continue; }
    const mine = t === pi && !M.hold, b = snap(), a = pick(acts);
    // カードを直接クリックする操作も混ぜる
    if (Math.random() < 0.4) {
      const ids = Object.keys(S.ctx.MESH).filter((id) => ["card", "deck", "btn"].indexOf(S.ctx.MESH[id].type) >= 0 && ["doubt", "mix", "leave"].indexOf(S.ctx.MESH[id].act) < 0 && S.meshes.has(id));
      if (ids.length) S.ctx.onPlayerClick(pid, false, null, null, null, "", pick(ids));
    } else S.ctx.onPlayerPressedButton(pid, a);
    if (!mine) { off++; if (snap() !== b) throw new Error(key + " acted off turn with " + a); }
    else {
      on++;
      // 番が移ったら、続けて押しても何もできない
      if (M.turn !== pi && !M.over) { const b2 = snap(); ["play", "pass", "draw", "c_B"].forEach((x) => S.ctx.onPlayerPressedButton(pid, x)); if (snap() !== b2) throw new Error(key + " acted twice"); }
    }
    if (key === "doubt" && M.phase === "doubt" && Math.random() < 0.05) S.ctx.onPlayerPressedButton(pid, "doubt");
    if (T.match && !M.over) {
      const n = cardTotal(M);
      if (key === "daifugo" ? n > prev : n !== DECK[key]) throw new Error(key + " cards " + n);
      prev = n;
      const all = M.players.reduce((q, p) => q.concat(p.hand.map((c) => c.id)), []); if (new Set(all).size !== all.length) throw new Error("duplicated card");
    }
    S.adv(pick([50, 100, 250, 400]));
  }
  // 時間切れのあと、もう無いカードが選ばれたままにならない
  if (key === "daifugo" && T.state === "play" && T.match === M && !M.over) {
    const pi = M.players.findIndex((p) => p.pid === "p0" && !p.out);
    if (pi >= 0) { const p = S.ctx.PL.p0; p.sel = ["gone"]; S.ctx.onPlayerPressedButton("p0", "play"); if (p.sel.length) throw new Error("stale selection"); }
  }
  clean(S, key);
  return on + "/" + off;
}
function turnsMono(iter) {
  const S = makeCtx(); S.adv(64000);
  const MO = S.ctx.MONO, M = MO._test(), humans = 1 + (iter % 3), pids = [];
  for (let h = 0; h < humans; h++) { pids.push("p" + h); S.join("p" + h, "Human" + h, [M.ox + 6.5 + h, M.oy + 1, M.oz - 2.5]); S.ctx.onPlayerPressedButton("p" + h, "mo_join"); }
  S.adv(800); S.ctx.onPlayerChat("p0", "!mostart"); S.adv(300);
  if (M.phase !== "play") throw new Error("estate not started");
  // サイコロを見張る: 1 回の番で振れるのは、直前がゾロ目のときだけ（3 回まで）
  let turnKey = null, rolls = [], extra = 0, total = 0;
  let dv = M.diceV;
  Object.defineProperty(M, "diceV", { get: () => dv, set: (v) => {
    dv = v; total++;
    const P = M.players[M.turn], jailRoll = P.jail > 0;
    if (turnKey !== M.turnNo) { turnKey = M.turnNo; rolls = []; }
    if (rolls.length) { extra++; const l = rolls[rolls.length - 1]; if (l.jail || l.v[0] !== l.v[1]) throw new Error("rolled again without doubles: " + JSON.stringify(rolls)); if (rolls.length >= 3) throw new Error("more than 3 rolls"); }
    rolls.push({ v, jail: jailRoll });
  }, configurable: true });
  let turn = M.turn, tn = 0; M.turnNo = 0;
  Object.defineProperty(M, "turn", { get: () => turn, set: (v) => { turn = v; M.turnNo = ++tn; } });
  const money = () => M.players.map((p) => p.cash).join();
  let off = 0;
  for (let k = 0; k < 9000 && M.phase === "play"; k++) {
    const pid = pick(pids), P = M.players.find((p) => p.pid === pid);
    if (!P || P.bot) break;
    const trade = !!M.trade, mine = M.players[M.turn] === P && !trade, b = [money(), M.sub, M.turn, JSON.stringify(M.own), M.q.length].join("|");
    const ids = M.btnM.map((q) => q.id).concat(M.dice, M.plates, Object.values(M.decks), M.cardM || []), id = Math.random() < 0.6 && M.btnM.length ? pick(M.btnM).id : pick(ids);
    const label = (((S.meshes.get(id) || {}).set || {}).nameTagInfo || { content: [] }).content.map((c) => c.str).join("");
    if (/破産する/.test(label)) { S.adv(100); continue; }
    if (Math.random() < 0.15) for (let h = 0; h < 6; h++) { S.ctx.onPlayerAltAction(pid, null, null, null, "", id); S.adv(100); } // 押しっぱなし
    else { S.ctx.onPlayerClick(pid, false, null, null, null, "", id); if (!mine) { off++; if (!trade && [money(), M.sub, M.turn, JSON.stringify(M.own), M.q.length].join("|") !== b) throw new Error("estate acted off turn"); } }
    for (const q of M.players) if (q.cash < 0 || q.cash % 1) throw new Error("bad cash " + q.cash);
    S.adv(pick([50, 250, 300]));
  }
  clean(S, "estate");
  return { total, extra, off };
}
// ホストが時間切れで Bot になっても、残った人が次の試合を始められる
function monoHost() {
  const S = makeCtx(); S.adv(64000);
  const MO = S.ctx.MONO, M = MO._test();
  for (let h = 0; h < 2; h++) { S.join("p" + h, "Human" + h, [M.ox + 6.5 + h, M.oy + 1, M.oz - 2.5]); S.ctx.onPlayerPressedButton("p" + h, "mo_join"); }
  S.adv(600); S.ctx.onPlayerChat("p0", "!mostart");
  let g = 0; while (MO.isSeated("p0") && MO.isSeated("p1") && g++ < 20000) S.adv(500);
  const left = ["p0", "p1"].filter((p) => MO.isSeated(p));
  if (left.length === 1 && M.host !== left[0]) throw new Error("host not handed over: " + M.host);
  clean(S, "estate host");
}
if (want("turns_board")) {
  shogiRules();
  const o = []; for (const g of ["othello", "shogi"]) for (const two of [false, true]) o.push(g + (two ? " 2p " : " cpu ") + turnsBoard(g, two));
  console.log("turns board OK (moves/off-turn clicks)", o.join(", "));
}
if (games.some((g) => want("turns_" + g))) {
  const n = Math.max(3, Math.floor(N / 5)), o = [];
  for (const g of games.filter((k) => want("turns_" + k))) { let x; for (let i = 0; i < n; i++) x = turnsCards(g, i); o.push(g + " " + x); }
  console.log("turns card OK x" + n, "(own/off-turn clicks)", o.join(", "));
}
if (want("turns_mono")) {
  const n = Math.max(3, Math.floor(N / 5)); let a = { total: 0, extra: 0, off: 0 };
  monoHost();
  for (let i = 0; i < n; i++) { const r = turnsMono(i); for (const k in a) a[k] += r[k]; }
  if (!a.extra) throw new Error("no doubles seen");
  console.log("turns estate OK x" + n, JSON.stringify(a));
}
// 見やすさ: どの席から見ても、長い名前・2 けたの枚数・いろいろな枚数の手札で、名札が手札・中央のカード・山札に重ならない
function runLook() {
  let n = 0; const bad = {};
  for (const key of games) for (let seat = 0; seat < 6; seat++) for (const fill of [2, 3, 4, 6]) {
    const S = makeCtx(); S.adv(3500);
    const T = S.ctx.TABLES[0];
    S.join("p0", "Alexander", [0.5, 5, 4]);
    S.ctx.sit("p0", 0, seat); S.adv(300);
    if (S.ctx.PL.p0.s !== seat) throw new Error("not on seat " + seat);
    T.opt.fillTo = fill;
    S.ctx.startMatch(T, key);
    let g = 0; while (T.state !== "play" && g++ < 60) S.adv(250);
    const M = T.match; if (!M || M.players.length < Math.min(fill, 3)) throw new Error("look: " + key + " " + (M && M.players.length) + " players");
    S.adv(2500); if (M.over || T.match !== M) continue;
    const me = M.players.find((p) => p.pid);
    for (const extra of [0, 9]) {
      let id = 90000; M.players.forEach((p) => { if (p.pid || !extra) return; const add = p.hand.slice(0, 1); while (add[0] && p.hand.length < 10 + extra) p.hand.push(Object.assign({}, add[0], { id: id++ })); });
      S.ctx.renderTable(T);
      if (M.key === "oldmaid" && (T.view.stage || []).length) continue;
      // 自分の番（ボタンが全部出ているとき）と、色を選ぶとき
      const mi = M.players.indexOf(me), see = () => { S.ctx.renderTable(T); lookCards(S, T, M, me); n++; };
      if (key !== "oldmaid") {
        const keep = [M.turn, M.phase, me.hand.slice()];
        try {
          M.turn = mi; M.hold = false;
          if (key === "daifugo") M.d.field = M.d.field || { n: 1, str: 1, cards: [M.players[(mi + 1) % M.players.length].hand[0]] };
          if (key === "uno") { me.hand.length = 2; M.phase = "drawn"; see(); M.phase = "color"; see(); me.hand = keep[2].slice(); see(); while (me.hand.length < 14) me.hand.push(Object.assign({}, me.hand[0], { id: id++ })); see(); }
          else see();
          if (key === "doubt") { M.turn = (mi + 1) % M.players.length; M.phase = "doubt"; M.d.last = { pi: M.turn, rank: 3, cards: M.players[M.turn].hand.slice(0, 2) }; see(); M.d.last = null; }
        } catch (e) { bad[key + " buttons, seat " + seat + " of " + M.players.length + ": " + e.message] = 1; }
        [M.turn, M.phase, me.hand] = keep; S.ctx.renderTable(T);
      }
      try { lookCards(S, T, M, me); n++; } catch (e) { const m = key + " seat " + seat + " of " + M.players.length + ": " + e.message; bad[m] = 1; }
    }
  }
  // 投票・ルール設定・結果の画面: 名札どうしが重ならず、ボタンは画面の中に入る
  for (let seat = 0; seat < 6; seat++) for (const hs of [1, 3, 6]) {
    const S = makeCtx(); S.adv(3500); const T = S.ctx.TABLES[0];
    for (let h = 0; h < hs; h++) { S.join("p" + h, h ? "Human" + h : "Alexander", [0.5, 5, 4]); S.ctx.sit("p" + h, 0, (seat + h) % 6); }
    S.adv(1200);
    const view = (nm, btns) => {
      S.ctx.renderTable(T); n++;
      const C = camera(S, "p0"), L = labelsOf(S, "p0", 16).filter((l) => S.ctx.MESH[l.id] && S.ctx.MESH[l.id].t === 0), v = btns(), bx = v.filter((b) => b.id).map((b) => boxOnScreen(S, C, b.id));
      try {
        bx.forEach((b, i) => { if (b.y0 < 5 || b.y1 > BAR - 60 || b.x0 < 185 || b.x1 > 1290) throw new Error("button off screen " + JSON.stringify(b)); if (nm !== "result") bx.forEach((c, k) => { if (k > i && over(b, c) > 3) throw new Error("buttons overlap"); }); });
        for (const l of L) for (const q of L) if (q !== l && over(l, q) > 3) throw new Error("labels overlap: " + l.txt + " / " + q.txt);
        if (nm !== "result") v.forEach((b, i) => { if (!b.id) return; const t = L.find((l) => l.id === b.tag), c = boxOnScreen(S, C, b.id); if (!t) throw new Error("no label"); if (t.x0 < c.x0 - 12 || t.x1 > c.x1 + 12) throw new Error("label wider than the button: " + t.txt); });
      } catch (e) { bad[nm + " seat " + seat + " with " + hs + ": " + e.message] = 1; }
    };
    const lob = () => T.view.lobby[seat].btns;
    view("vote", lob); S.ctx.onButton("p0", "v_uno"); view("voted", lob); S.ctx.onButton("p0", "page_rules"); view("rules", lob);
    for (const t of ["daifugo", "uno", "oldmaid"]) { S.ctx.onButton("p0", "tab_" + t); view("rules " + t, lob); }
    for (let i = 0; i < S.ctx.RULE_OPTS.length; i++) S.ctx.onButton("p0", "o" + i);
    for (const t of ["daifugo", "uno"]) { S.ctx.onButton("p0", "tab_" + t); view("rules2 " + t, lob); }
    if (S.meshes.size > 398) bad["too many lobby meshes " + S.meshes.size] = 1;
    S.ctx.startMatch(T, "daifugo"); S.adv(400); S.ctx.endMatch(T.match, true); S.adv(300); view("result", () => T.view.seatv[seat].btns);
    if (S.errors.length || S.logs.length) bad["lobby errors " + S.errors.concat(S.logs)[0]] = 1;
  }
  if (Object.keys(bad).length) throw new Error("look:\n" + Object.keys(bad).slice(0, 12).join("\n") + "\n" + Object.keys(bad).length + " in all, " + n + " fine");
  console.log("look OK (" + n + " views)");
}
if (want("look")) runLook();
// マウスだけで遊べる: UNO はカード 1 クリックで出る・4 色をクリックで選べる / 大富豪・ダウトは選んで「出す」
function runClick() {
  let n = 0;
  const start = (key, seat) => {
    const S = makeCtx(); S.adv(3500);
    const T = S.ctx.TABLES[0]; S.join("p0", "Human0", [0.5, 5, 4]); S.join("p1", "Human1", [0.5, 5, 5]);
    S.ctx.sit("p0", 0, seat); S.ctx.sit("p1", 0, (seat + 2) % 6); S.adv(300); S.ctx.startMatch(T, key);
    let g = 0; while (T.state !== "play" && g++ < 60) S.adv(100);
    const M = T.match, me = M.players.find((p) => p.pid === "p0"), mi = M.players.indexOf(me);
    const mine = () => { M.turn = mi; S.ctx.setPhase(M, "turn"); S.ctx.markDirty(T); S.adv(700); };
    const v = () => T.view.seatv[me.si];
    const at = (P, how) => { const e = aimAt(S, "p0", P, how); S.adv(250); S.ctx.onPlayerClick("p0", false, null, null, null, "", e); n++; delete S.facing.p0; };
    const card = (c, how) => { const g = v().faces[c.id]; at([g.goal[0] + 0.1, g.goal[1] + 0.03, g.goal[2] + 0.1], how); };
    const press = (id, how) => { const b = v().btns.find((q) => q.id && S.ctx.MESH[q.id].act === id); if (!b) throw new Error(key + ": no button " + id); const m = S.ctx.MESH[b.id], r = m.rect; at([r[0] + (r[1] - r[0]) * 0.3, m.y, r[2] + (r[3] - r[2]) * 0.7], how); };
    return { S, T, M, me, mi, mine, v, card, press };
  };
  const acts = (G) => G.v().btns.filter((b) => b.id).map((b) => G.S.ctx.MESH[b.id].act).filter((a) => a !== "leave").join(); // 「席を立つ」はいつもある
  for (const how of ["eye", "none", "camera"]) for (const seat of [0, 1, 4]) {
    for (const col of ["R", "B", "Y", "G"]) for (const val of ["W4", "W"]) {
      let G = start("uno", seat); while (!G.M.d.draw.some((c) => c.v === val)) G = start("uno", seat); // 全部配られていたら、配り直す
      const { S, M, me } = G, w = M.d.draw.find((c) => c.v === val); M.d.draw.splice(M.d.draw.indexOf(w), 1); M.d.draw.push(me.hand[0]); me.hand[0] = w;
      G.mine(); G.card(w, how);
      if (M.phase !== "color" || M.d.disc[M.d.disc.length - 1] !== w) throw new Error("one click did not play the wild (" + how + ")");
      S.adv(300);
      if (acts(G) !== "c_R,c_B,c_Y,c_G") throw new Error("no colour buttons: " + acts(G));
      if (G.v().btns.some((b) => S.vis.get("p1|" + b.id) === true || S.meshes.get(b.id).set.canSee !== false)) throw new Error("colour buttons visible to others");
      const id = G.v().btns[0].id; S.ctx.onPlayerClick("p1", false, null, null, null, "", id); if (M.phase !== "color") throw new Error("another player chose the colour");
      G.press("c_" + col, how);
      if (M.phase === "color" || M.d.color !== col) throw new Error("colour " + col + " -> " + M.d.color + " (" + how + ")");
      S.adv(300); if (acts(G).indexOf("c_") >= 0) throw new Error("colour buttons left");
      if (S.errors.length || S.logs.length) throw new Error("click errors " + S.errors.concat(S.logs).slice(0, 3));
    }
    { // 数字のカードも 1 クリック。すぐ次のクリック（ダブルクリック）では 2 枚目が出ない。相手の番には出ない
      const G = start("uno", seat), { S, M, me } = G, top = M.d.disc[M.d.disc.length - 1];
      G.mine(); me.hand.forEach((c) => { c.c = top.c; }); M.d.color = top.c; S.ctx.markDirty(G.T); S.adv(300);
      const n0 = me.hand.length; G.card(me.hand[1], how); if (me.hand.length !== n0 - 1) throw new Error("one click did not play");
      M.turn = G.mi; M.phase = "turn"; G.card(me.hand[1], how); if (me.hand.length !== n0 - 1) throw new Error("double click played two cards");
      S.adv(700); M.turn = (G.mi + 1) % M.players.length; M.botAt = 1e15; const c1 = me.hand[1]; G.card(c1, how); if (me.hand.indexOf(c1) < 0) throw new Error("played off turn");
    }
    {
      const G = start("daifugo", seat), { M, me } = G; M.d.field = null; G.mine();
      const c = me.hand[1], n0 = me.hand.length;
      G.press("play", how); if (me.hand.length !== n0) throw new Error("played without a choice");
      G.S.adv(300); G.card(c, how); G.S.adv(300); G.press("play", how);
      if (me.hand.length !== n0 - 1 || me.hand.indexOf(c) >= 0) throw new Error("play button failed");
      M.d.field = M.d.field || { n: 1, str: 1, cards: [c] }; G.mine(); G.press("pass", how); if (M.turn === G.mi) throw new Error("pass button failed");
    }
    {
      const G = start("doubt", seat), { M, me } = G; G.mine(); const n0 = me.hand.length;
      G.card(me.hand[0], how); G.S.adv(300); G.card(me.hand[1], how); G.S.adv(300); G.press("play", how);
      if (me.hand.length !== n0 - 2 || M.phase !== "doubt") throw new Error("doubt play failed");
      const o = (G.mi + 1) % M.players.length; M.d.last = { pi: o, rank: 3, cards: [M.players[o].hand[0]] }; M.d.bots = []; M.d.end = G.S.ctx.Date.now() + 9000; G.S.ctx.markDirty(G.T); G.S.adv(300);
      G.press("doubt", how); if (M.phase === "doubt" && M.d.last) throw new Error("doubt button failed");
    }
  }
  // 7渡し・10捨て: 自分で選んだカードだけが動く
  for (const how of ["eye", "none", "camera"]) for (const seat of [0, 1, 4]) for (const rk of [7, 10]) for (const cnt of [1, 2]) {
    const G = start("daifugo", seat), { S, M, me } = G, sum = () => M.players.reduce((a, p) => a + p.hand.length, 0);
    M.opt.sevenPass = M.opt.tenDiscard = true; M.d.field = null; M.d.lock = "";
    for (let i = 0; i < cnt; i++) me.hand[i] = { id: 9000 + i, s: "SH"[i], r: rk };
    me.hand.slice(cnt).forEach((c, i) => { if (c.r === rk) { c.r = 4; c.s = "C"; } });
    G.mine();
    for (let i = 0; i < cnt; i++) { G.card(me.hand[i], how); S.adv(300); }
    const nx = M.players[S.ctx.nextActive(M, G.mi, M.dir)], n0 = me.hand.length, x0 = nx.hand.length, s0 = sum();
    G.press("play", how); S.adv(300);
    if (M.phase !== "give" || M.players[M.turn] !== me || me.hand.length !== n0 - cnt) throw new Error("no choice for " + rk + ": " + M.phase);
    if (acts(G) !== "play") throw new Error("give buttons: " + acts(G));
    const pick = [me.hand[me.hand.length - 1], me.hand[me.hand.length - 4]].slice(0, cnt); // 強いカード（自動なら選ばれない）。持ち上がったカードに隠れないよう、離れた 2 枚
    G.press("play", how); if (M.phase !== "give") throw new Error("gave without a choice");
    S.adv(300); G.card(me.hand[0], how); S.adv(300); // 選びすぎたら、先に選んだものから外れる
    pick.forEach((c) => { G.card(c, how); S.adv(300); });
    if (S.ctx.PL.p0.sel.join() !== pick.map((c) => c.id).join()) throw new Error("give selection " + S.ctx.PL.p0.sel);
    G.press("play", how);
    if (M.phase === "give" || M.d.give || pick.some((c) => me.hand.indexOf(c) >= 0)) throw new Error("give failed");
    if (rk === 7 ? !pick.every((c) => nx.hand.indexOf(c) >= 0) || sum() !== s0 - cnt : nx.hand.length !== x0 || sum() !== s0 - 2 * cnt) throw new Error("cards went elsewhere " + rk);
    if (M.players[M.turn] === me || S.errors.length || S.logs.length) throw new Error("after give " + S.errors.concat(S.logs).slice(0, 3));
  }
  // 選んでいる途中の時間切れ・退席でも、試合は進む
  for (const how of ["time", "leave"]) for (const rk of [7, 10]) {
    const G = start("daifugo", 0), { S, M, me } = G; M.opt.sevenPass = M.opt.tenDiscard = true; M.d.field = null; M.d.lock = "";
    me.hand[0] = { id: 9000, s: "S", r: rk }; G.mine(); S.ctx.doAction("p0", { type: "play", ids: [9000] });
    if (M.phase !== "give") throw new Error("no give phase"); const n0 = me.hand.length;
    if (how === "time") S.adv((M.turnSec + 1) * 1000); else { S.ctx.leaveSeat("p0", true); S.adv(6000); }
    if (M.phase === "give" && M.players[M.turn] === me || me.hand.length > n0 - 1 && how === "time") throw new Error("give stuck after " + how);
    if (S.errors.length || S.logs.length) throw new Error("give errors " + S.errors.concat(S.logs).slice(0, 3));
  }
  // 着席 → ルール設定 → 投票 → 開始 → 離席 まで、キーを使わずマウスだけでできる
  for (const how of ["eye", "none", "camera"]) for (const seat of [0, 2, 3, 5]) {
    const S = makeCtx(); S.adv(3500); const T = S.ctx.TABLES[0]; S.join("p0", "Human0", [0.5, 5, 4]); S.adv(1200);
    S.ctx.onPlayerClick("p0", false, null, null, null, "", T.seats[seat].marker); if (S.ctx.PL.p0.s !== seat) throw new Error("seat marker click");
    S.adv(1200);
    const press = (id) => {
      const V = T.match ? T.view.seatv[seat] : T.view.lobby[seat], b = V.btns.find((q) => (S.ctx.MESH[q.id || q.tag] || {}).act === id); if (!b) throw new Error("lobby: no button " + id);
      const m = S.ctx.MESH[b.id || b.tag], q = m.rect; const e = aimAt(S, "p0", [q[0] + (q[1] - q[0]) * 0.3, m.y, q[2] + (q[3] - q[2]) * 0.3], how); S.adv(250); S.ctx.onPlayerClick("p0", false, null, null, null, "", e); n++; delete S.facing.p0; S.adv(300);
    };
    const RO = S.ctx.RULE_OPTS, set = (k) => { const i = RO.findIndex((o) => o[1] === k), a = S.ctx.optGet(T, RO[i]); press("o" + i); if (S.ctx.optGet(T, RO[i]) === a) throw new Error("rule not changed: " + k); };
    press("page_rules"); set("fillTo"); press("tab_daifugo"); set("sevenPass"); set("tenDiscard"); set("foulFinish"); press("tab_uno"); set("stack"); press("tab_oldmaid"); set("tempo"); press("page_vote");
    press("rank"); if (!S.ctx.PL.p0.lbUntil) throw new Error("ranking button"); press("rank"); if (S.ctx.PL.p0.lbUntil) throw new Error("ranking not closed");
    for (const k of games) { press("v_" + k); if (T.votes.p0 !== k) throw new Error("vote " + k); }
    if ((S.opts.p0.customButtons || []).length) throw new Error("keys are still offered");
    press("start"); if (!T.match) throw new Error("start button"); S.adv(400);
    if (T.view.lobby.some((v) => v)) throw new Error("lobby buttons during the match");
    if ((S.opts.p0.customButtons || []).length) throw new Error("keys are still offered in the match");
    press("leave"); if (S.ctx.PL.p0.t < 0) throw new Error("left without asking"); press("leave"); if (S.ctx.PL.p0.t >= 0) throw new Error("leave button");
    S.adv(1500); if (S.errors.length || S.logs.length) throw new Error("lobby errors " + S.errors.concat(S.logs).slice(0, 3));
  }
  { // ババ抜き: 相手のカードをクリックで引く・「まぜる」
    const G = start("oldmaid", 1), { S, M, me } = G; let g = 0;
    while (!(M.turn === G.mi && !M.d.sc) && g++ < 3000) S.adv(100);
    S.adv(300); if (acts(G) !== "mix") throw new Error("old maid buttons " + acts(G));
    const k = me.hand.length; G.press("mix", "eye"); if (me.hand.length !== k || S.errors.length) throw new Error("mix button");
  }
  { // UNO: 「引く」ボタン
    const G = start("uno", 1), { S, M, me } = G; M.d.stack = 0; G.mine(); const k = me.hand.length; G.press("draw", "eye"); S.adv(300); if (me.hand.length <= k) throw new Error("draw button");
  }
  console.log("click OK (" + n + " clicks)");
}
if (want("click")) runClick();
module.exports = { makeCtx, monoTools };
