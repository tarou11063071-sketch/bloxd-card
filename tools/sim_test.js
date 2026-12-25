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
// EN=1: 全員を英語にして、英語の名札の大きさと重なりを調べる。EN=log: 出る文を全部英語に直してみて、訳し残しを探す（TRS=ファイル名 で一覧を書き出す）
const EN = process.env.EN || "", TRS = {}, NAMES = {}, SMALL = {}, JA = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;
if (EN) process.on("exit", (c) => {
  const left = Object.keys(TRS).filter((k) => { if (EN !== "log") return false; let t = TRS[k].replace(/日本語|言語/g, ""); Object.keys(NAMES).forEach((n) => { for (let i = n.length; i > 2; i--) t = t.split(n.slice(0, i)).join(""); }); return JA.test(t); });
  if (process.env.TRS) fs.writeFileSync(process.env.TRS, JSON.stringify(EN === "log" ? TRS : SMALL));
  console.log("translated " + Object.keys(TRS).length + " texts, " + left.length + " not finished");
  left.slice(0, 12).forEach((k) => console.log("  " + JSON.stringify(k) + " => " + JSON.stringify(TRS[k])));
  const sm = Object.keys(SMALL).sort((a, b) => SMALL[a] - SMALL[b]);
  if (sm.length) console.log("small labels " + sm.length + ": " + sm.slice(0, 60).map((k) => JSON.stringify(k) + " " + SMALL[k] + "%").join(", "));
  if ((left.length || sm.length) && !c) process.exitCode = 1;
});
const badBlock = (n) => / Planks$/.test(n) && !/ Wood Planks$/.test(n) || /^(Coal|Gold|Iron|Diamond) Block$/.test(n);

// Bloxd の資料にある名前のうち、このコードで使っているもの（打ち間違いを見つける用）
const SOUNDS = new Set("uiClick levelup crowdCheer exp_collect exp_levelup horrorAccent1 horrorFright ominousBellHit rpgBookFlip1 rpgBookFlip2 rpgBookFlip3 successfulBowHit suspenseRiser lowDrum1 laugh1 cashRegister".split(" "));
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
    setTargetedPlayerSettingForEveryone(id, k, v) { if (!meshes.has(id) && !players.has(id)) errors.push("setAll missing " + id); else if (meshes.has(id)) { const m = meshes.get(id); (m.set = m.set || {})[k] = (v && v.ja) || v; if (k === "nameTagInfo") { delete m.per; m.en = v && v.ja ? v : null; } if (v && (v.fit || v.en)) errors.push("extra field in a tag"); } },
    setOtherEntitySetting(pid, id, k, v) {
      if (k === "lobbyLeaderboardValues" && players.has(id)) return;
      if (!meshes.has(id)) errors.push("setFor missing " + id); else if (k === "nameTagInfo") { const m = meshes.get(id); (m.per = m.per || {})[pid] = (v && v.ja) || v; (m.perEn = m.perEn || {})[pid] = v; } if (k === "canSee") vis.set(pid + "|" + id, v); if (k === "interactable") inter.set(pid + "|" + id, v);
    },
    getPlayerDbValue(pid, k) { return pdb[pid + "|" + k] ?? null; },
    getLobbyDbValue(k) { return ldb[k] ?? null; },
    setLobbyDbValue(k, v) { if (typeof v !== "string" && typeof v !== "number") errors.push("lobby db type"); ldb[k] = v; },
    getPlayerDbId(pid) { return "db_" + pid; },
    getBlock(x, y, z) { const k = x + "," + y + "," + z; return blocks.has(k) ? blocks.get(k) : (y < GROUND ? "Grass Block" : "Air"); },
    getBlockSolidity(x, y, z) { return api.getBlock(x, y, z) !== "Air"; },
    setBlock(x, y, z, n) { if (badBlock(n)) errors.push("no such block " + n); blocks.set(x + "," + y + "," + z, n); },
    // 「Oak Planks」のような Bloxd に無い名前は null（本物は「Maple Wood Planks」の形）
    getPlayerGamemode(pid) { return modes[pid] || "creative"; },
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
  const modes = {}; // pid -> 世界の種類
  const facing = {}; // pid -> { camPos, dir }
  const pdb = {}, ldb = {};
  const ctx = { api, console: { log: (m) => logs.push(String(m)) }, Date: { now: () => T } };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  if (EN) {
    const f = ctx.tr, g = ctx.foldEn; let real = false;
    const cut = {}, h = ctx.tidyInfo; ctx.tidyInfo = (a) => { const o = h(a); if (EN === "log") o.forEach((q) => (cut[q.str] = 1)); return o; }; // 行に分けたあとの切れはしは数えない
    ctx.tr = (s) => { const t = f(s); if (/NaN|undefined|\bnull\b/.test(t) && t !== s) errors.push("broken translation: " + s + " => " + t); if (typeof s === "string" && JA.test(s) && !cut[s]) TRS[s] = t; return real ? t : s; };
    ctx.foldEn = (s, w) => { real = true; try { return g(s, w); } finally { real = false; } };
    if (EN === "1") { const ta = ctx.trAll; ctx.trFor = (pid, x) => x; ctx.trAll = (x) => { const o = real; real = true; try { return ta(x); } finally { real = o; } }; } // 名札を作る所が使う trAll は本当に訳す
    // 名札だけは英語の形も作る。EN=1 のときは、大きさと重なりを英語の名札で調べる（中身を読むテストには日本語のほうを見せる）
    const v = ctx.tagView; ctx.tagView = (en, o) => { if (!en || !o || typeof o !== "object") return v(en, o); if (EN === "log") { v(true, o); return v(false, o); } real = true; try { const r = v(true, o); r.ja = v(false, o); return r; } finally { real = false; } };
  }
  return {
    sounds, fx, facing, modes, vis, inter, blocks, shop, pdb, ldb, ctx, api, meshes, opts, logs, msgs, players, errors,
    adv(ms) { const steps = Math.round(ms / 50); for (let i = 0; i < steps; i++) { T += 50; ctx.tick(50); } },
    join(pid, name, pos) { players.set(pid, { name, pos }); if (JA.test(name)) NAMES[name] = 1; if (EN) pdb[pid + "|cl_lang"] = "en"; ctx.onPlayerJoin(pid); },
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
    const own = m.per && pid in m.per, tag = (own ? m.perEn[pid] : m.en) || (own ? m.per[pid] : (m.set || {}).nameTagInfo);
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
    if (l.px < min && EN === "1") { if (l.px < min * 0.75) SMALL[txt] = Math.min(SMALL[txt] || 99, Math.round((l.px / min) * 100)); l.px = min; }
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
  const own = {}; Object.values(v.faces).forEach((g) => { if (g.parts && (g.anim || faces.indexOf(g) >= 0)) g.parts.forEach((q) => (own[q.id] = 1)); }); // 自分の手札と、山札から飛んでくる途中のカード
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
    for (const q of L) if (q !== l && !own[q.id] && over(l, q) > 3) throw new Error("labels overlap: " + l.txt + " / " + q.txt + " " + JSON.stringify([l, q].map((z) => [z.id, S.ctx.MESH[z.id], Math.round(z.x0), Math.round(z.y0), S.meshes.get(z.id).pos])) + M.phase + p.pid + " " + JSON.stringify(c.cards.map((g) => [g.c, g.body, g.tag])));
  }
  // 3D ボタンは、手札・ほかの名札に重ならない（色選びのボタンは中央のカードの上に出す）
  const bt = (v.btns || []).map((b) => boxOnScreen(S, C, b.id)), tags = (v.btns || []).map((b) => b.tag);
  bt.forEach((b, i) => { if (hand.some((h) => over(b, h) > 3)) throw new Error("button over the hand"); if (M.phase !== "color" && mid.some((h) => over(b, h) > 3)) throw new Error("button over the centre card"); const t = L.find((l) => l.id === tags[i]); if (!t) throw new Error("button without a label"); if (over(t, b) < 8 || Math.abs((t.x0 + t.x1 - b.x0 - b.x1) / 2) > 8 || Math.abs((t.y0 + t.y1 - b.y0 - b.y1) / 2) > 10) throw new Error("button label is off: " + t.txt); for (const l of L) if (tags.indexOf(l.id) < 0 && !own[l.id] && over(l, b) > 3) throw new Error("label over a button: " + l.txt); });
  if (hand.some((h) => mid.some((q) => over(h, q) > 0))) throw new Error("hand over the centre card");
}
// オセロ・将棋: 字は暗い駒の上の明るい字。盤のマスは全部、画面の中（体力バーより上）に入る
function lookBoard(S, T, pid) {
  const body = {}, C = camera(S, pid), N = T.st && T.gameId !== "shogi" ? 8 : 9;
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
    const sees = (id) => seen(S, p.pid, id);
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
  const markers = S.ctx.TABLES.reduce((a, t) => a + t.seats.filter((s) => s.marker).length, 0) + (S.ctx.BG ? S.ctx.BG.meshCount() : 0) + (S.ctx.MONO ? S.ctx.MONO.meshCount() : 0) + (S.ctx.CATAN ? S.ctx.CATAN.meshCount() : 0) + (S.ctx.LIFE ? S.ctx.LIFE.meshCount() : 0);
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
// ONLY=uno,om,look,click,press,brain,aim,othello,shogi,chess,estate,draw,catan,catan_load,turns_board,turns_mono,turns_uno（ほかのカードも同じ形）のように、一部だけを動かせる（分けて同時に走らせる用）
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
    const aftName = (k) => ({ startCash: "初期所持金", goal: "勝利目標", timeLimit: "制限時間", goBonus: "通過ボーナス", players: "合計人数" })[k];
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
    for (const [txt, id] of [["オセロ CPU", "othello"], ["将棋 CPU", "shogi"], ["チェス CPU", "chess"]]) {
      const S = makeCtx(); S.adv(4000);
      const T = S.ctx.BG._test.TABLES[0];
      S.join("p0", "Human0", [T.ox + 4.5, T.oy + 1, T.oz - 2]); S.ctx.onPlayerChat("p0", "!bgsit 1"); S.adv(1500);
      const b = T.menu.ids.map((q) => S.meshes.get(q)).find((m) => (((m.set || {}).nameTagInfo || {}).content || []).map((c) => c.str).join("").indexOf(txt) >= 0);
      let eid = aimAt(S, "p0", [b.pos[0] + 0.3 * b.o.width, b.pos[1] + b.o.height / 2, b.pos[2] + 0.3 * b.o.depth], how); S.adv(100);
      S.ctx.onPlayerClick("p0", false, null, null, null, "", eid); S.adv(500);
      note("board start/" + how, T.phase === "play" && T.gameId === id, txt);
      if (id === "othello" || T.phase !== "play") continue;
      const Z = id === "chess" ? 8 : 9;
      for (let r = 6; r < Z; r++) for (let c = 0; c < Z; c++) {
        if (!T.slots["p" + r + "," + c]) continue;
        T.sel = null; T.turnEnd = S.api.now ? S.api.now() + 1e6 : T.turnEnd;
        eid = aimAt(S, "p0", [T.ox + c + 0.5, T.oy + 1, T.oz + (Z - 1 - r) + 0.5], how); S.adv(400);
        if (S.ctx.AIM && how === "eye") note("board ring", ringOn(S, "p0", [T.ox + c + 0.5, 0, T.oz + (Z - 1 - r) + 0.5]), r + "," + c);
        S.ctx.onPlayerClick("p0", false, null, null, null, "", eid);
        const sel = JSON.stringify(T.sel);
        note(id + " piece/" + how, sel === JSON.stringify({ from: r * Z + c }), r + "," + c + " -> " + sel);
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
  if (fly.some((id) => seen(S, "p1", id))) throw new Error("drawer sees the back card");
  if (a[0].parts.some((q) => seen(S, "p0", q.id))) throw new Error("drawn card leaked");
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
  if (seen(S, "p0", cardMesh)) throw new Error("card mesh visible to board player");
  // カード卓に座っている人にはボードのメッシュが見えない
  S.join("p1", "Human1", [0.5, 5, 4]);
  S.ctx.onPlayerChat("p1", "!sit 1");
  S.adv(1200);
  const anyBoard = [...S.meshes.keys()].find((id) => !S.ctx.MESH[id]);
  if (seen(S, "p1", anyBoard)) throw new Error("board mesh visible to card player");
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
  else if (way === 1) S.ctx.onPlayerPressedButton("p0", S.opts.p0.customButtons.find((b) => b.keycode === ({ othello: "Digit1", shogi: "Digit3", chess: "Digit5" })[gameId]).id);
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
  if (gameId === "chess") click(6, 4); // 白のポーン（e2）
  const h = Object.keys(T.hints).map(Number);
  if (!h.length) throw new Error("no hints");
  click(Math.floor(h[0] / N), h[0] % N);
  if (!T.last) throw new Error("human move not applied");
  if (gameId === "othello" && [...S.meshes.values()].filter((m) => m.type === "Box" && m.o.height === 0.16).length < 5) throw new Error("no othello disc meshes");
  if (gameId === "chess" && [...S.meshes.values()].filter((m) => m.type === "Box" && [0.3, 0.26, 0.22, 0.16].indexOf(m.o.height) >= 0).length < 32) throw new Error("no chess piece boxes");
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
  if (S.meshes.size !== Object.keys(S.ctx.MESH).length + BG.meshCount() + S.ctx.MONO.meshCount() + (S.ctx.CATAN ? S.ctx.CATAN.meshCount() : 0) + (S.ctx.LIFE ? S.ctx.LIFE.meshCount() : 0) + (S.ctx.AIM ? S.ctx.AIM.count() : 0) || BG.meshCount() !== 12) throw new Error("board mesh leak " + S.meshes.size + " / " + BG.meshCount());
  if (S.errors.length) throw new Error("api errors: " + S.errors.slice(0, 5).join(", "));
  if (S.logs.length) throw new Error("logs: " + S.logs.slice(0, 3).join("\n"));
}
for (const g of ["othello", "shogi", "chess"].filter(want)) {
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
      if (G.id === "chess" && !X.chess.moves(st, s).some((m) => m.from === mv.from && m.to === mv.to && m.promo === mv.promo)) throw new Error("illegal chess move " + JSON.stringify(mv));
      if (G.id === "othello" && G.apply(JSON.parse(JSON.stringify(st)), mv).err) throw new Error("illegal othello move " + mv);
      G.apply(st, mv); n++; if (each) each(st, s, n); r = G.result(st);
    }
    return { winner: r.winner, plies: n, st: st, text: r.text };
  };
  X.cfg.think.othelloNodes = 3000; X.cfg.think.shogiNodes = 4000; X.cfg.think.chessNodes = 5000;
  [["othello", 6], ["shogi", 4], ["chess", 6]].forEach(([id, games]) => {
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
  if (T.phase !== "play") { S.ctx.onPlayerPressedButton("p0", S.opts.p0.customButtons.find((b) => b.keycode === "Digit3").id); S.adv(500); }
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
  const sees = (id) => seen(S, pid, id);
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
  if (!M || !(M.built || M.asleep)) throw new Error("estate board not built");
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
  if (MO.meshCount()) throw new Error("estate meshes with nobody near");
  S.join("p0", "Human0", [M.ox + 6.5, M.oy + 1, M.oz - 2.5]);
  S.adv(1600);
  // マスは重ならず、盤の端から端まで並ぶ。立っている人に見えるのは案内だけ
  const staticMeshes = MO.meshCount();
  if (staticMeshes < 65) throw new Error("estate static meshes " + staticMeshes);
  const sign = [...S.meshes.keys()].filter((id) => MO.owns(id) && seen(S, "p0", id));
  if (sign.length !== 2 || sign.join() !== M.sign.join()) throw new Error("estate sign " + sign.length);
  const zb = (S.opts.p0.customButtons || []).find((b) => b.keycode === "KeyZ");
  if (!zb || zb.id !== "mo_join") throw new Error("no join button near estate");
  if (iter % 2) S.ctx.onPlayerPressedButton("p0", "mo_join");
  else S.ctx.onPlayerAltAction("p0", null, null, null, "", M.sign[1]); // 案内をクリックして参加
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
  if (M.btnM.some((b) => seen(S, "p1", b.id))) throw new Error("panel visible to others");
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
    if ([M.inspect.p0.C.id, ...M.inspect.p0.C.L].some((q) => seen(S, "p1", q))) throw new Error("private deed visible to others");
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
    // 渡す現金: 何度でも足せて、中央のカードの金額もすぐ変わる
    const c1 = me.cash; me.cash = 5000;
    for (const [btn, sum] of [["渡す +$200", 200], ["渡す +$200", 400], ["渡す +$200", 600], ["渡す +$50", 650], ["渡す +$10", 660], ["渡す +$200", 860]]) {
      U.pressBtn(btn, sum % 200 === 0); S.adv(100);
      if (M.drafts.p0.giveCash !== sum || M.cardC.L.map(U.label).join("|").indexOf("$" + sum) < 0) throw new Error("trade cash " + sum + " / " + M.drafts.p0.giveCash + " / " + M.cardC.L.map(U.label));
    }
    me.cash = c1; if (c1 < 860) M.drafts.p0.giveCash = c1;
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
  // 盤の右のパネル: 番と全員の現金が出ていて、画面の文字とは重ならない。お金が動いたら、その場で変わる
  if (M.phase === "play") {
    const side = () => Object.values(M.side).filter((x) => x.sig.indexOf('"t":') >= 0).map((x) => U.label(x.id)).join("|"), sideNow = side();
    if (!M.sideOk || (S.opts.p0.RightInfoText || []).length || !/ の番|'s turn/.test(sideNow)) throw new Error("estate side panel " + sideNow);
    M.players.forEach((P) => { if (!P.out && sideNow.indexOf("$" + P.cash) < 0 && sideNow.indexOf("$" + P.cash.toLocaleString("en-US")) < 0) throw new Error("cash not in the panel " + P.cash + " " + sideNow); if (P.bot && !/堅実|強気|商売人|収集家|策士|気まぐれ|Safe|Bold|Trader|Collector|Schemer|Whimsical/.test(sideNow)) throw new Error("no personality in the panel"); });
    const Z = M.players.find((P) => !P.out), z0 = Z.cash;
    Z.cash += 137; S.adv(100);
    if (side().indexOf("$" + Z.cash) < 0 && side().indexOf("$" + Z.cash.toLocaleString("en-US")) < 0 || side().indexOf("+$137") < 0) throw new Error("cash change not shown at once: " + side());
    lookMono(S, M, "p0"); Z.cash = z0; S.adv(100);
  }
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
    const boxes = [...S.meshes.entries()].filter(([id, m]) => m.type === "Box" && !S.ctx.MESH[id] && seen(S, "p0", id)).length;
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
// Bot の考え方: 独占と家を優先し、交渉も自分から持ちかける
function monoMind() {
  const S = makeCtx(); S.adv(4000);
  const MO = S.ctx.MONO, M = MO._test();
  S.join("p0", "Human0", [M.ox + 6.5, M.oy + 1, M.oz - 2.5]); S.adv(1600); S.ctx.onPlayerChat("p0", "!mosit"); S.adv(500); M.rules.players = 4; S.ctx.onPlayerChat("p0", "!mostart"); S.adv(500);
  if (new Set(M.players.map((P) => P.mind)).size !== M.players.length) throw new Error("bots share a personality");
  const me = M.players.findIndex((P) => P.pid === "p0"), B = M.players.map((P, i) => i).filter((i) => i !== me), [a, b, c] = B, own = (o) => { M.bankH = 32; M.bankHotel = 12; for (const i in M.own) M.own[i] = { o: o[i] === undefined ? -1 : o[i], h: 0, m: false }; };
  const turn = (i, sub) => { M.q = []; M.trade = null; M.card = null; M.rolling = 0; M.offer = null; M.turn = i; M.sub = sub; M.tn++; M.botAt = 0; M.deadline = S.ctx.Date.now() + 60000; M.players.forEach((P) => { P.think = null; P.no = {}; P.up = {}; P.askAt = 0; }); };
  let built = 0, asked = 0, human = 0, back = 0, fair = 0;
  for (let k = 0; k < 6; k++) {
    M.players.forEach((P, i) => { P.cash = 1200; P.pos = 20; if (i !== me) P.mind = (k + i) % 6; });
    // そろっている色があれば、その番のうちに家を建てる。抵当に入っていても、解除して建てる
    own({ 6: a, 8: a, 9: a }); if (k % 2) M.own[8].m = true;
    turn(a, "post"); for (let g = 0; g < 400 && M.turn === a && M.sub === "post"; g++) { S.adv(100); if (M.trade && M.trade.to === me) M.trade.until = 0; }
    const h = [6, 8, 9].reduce((n, i) => n + M.own[i].h, 0); built += h;
    if (h < 6) throw new Error("bot does not build on a full group: " + h + " mind " + M.players[a].mind + " cash " + M.players[a].cash);
    // 2 人が、おたがいの色をそろえられる土地を持っているとき: 自分から交渉を持ちかける
    M.players.forEach((P) => { P.cash = 900; P.pos = 20; });
    own({ 6: a, 8: a, 9: b, 11: b, 13: b, 14: a, 5: c, 15: c });
    turn(a, "post"); let t = null; for (let g = 0; g < 400 && M.turn === a && !t; g++) { S.adv(50); t = M.trade; }
    if (t) { asked++; for (let g = 0; g < 200 && M.trade; g++) { S.adv(100); if (M.trade && M.trade.back) back++; } if ([[6, 8, 9], [11, 13, 14]].some((L) => L.every((i) => M.own[i].o === M.own[L[0]].o))) fair++; }
    // 人にも持ちかける
    own({ 6: a, 8: a, 9: me, 11: me, 13: me, 14: a });
    turn(a, "post"); t = null; for (let g = 0; g < 400 && M.turn === a && !t; g++) { S.adv(50); t = M.trade; }
    if (t && t.to === me) human++;
    // ひどい話は断る: そろう最後の 1 枚を $10 で
    own({ 6: me, 8: me, 9: b }); turn(me, "post"); M.players[me].cash = 60;
    M.trade = { from: me, to: b, give: [], get: [9], giveCash: 10, getCash: 0, rest: 30000, until: S.ctx.Date.now() + 30000, botAt: 0 };
    S.adv(3000); if (M.own[9].o !== b) throw new Error("bot sold a monopoly for $10");
  }
  // 相場: 色がそろう 1 枚（かもめ町 $100）でも、定価の 3 倍・手持ちの 6 割を超える額は出さない。目標 $3000 のルールでも同じ
  let top = 0, asks = 0;
  for (let k = 0; k < 24; k++) {
    M.rules.goal = k % 2 ? 3000 : 0; M.players.forEach((P, i) => { P.cash = [1300, 2000, 900][k % 3]; P.pos = 20; if (i !== me) P.mind = k % 6; });
    own({ 6: a, 9: a, 8: me, 11: b, 23: c, 31: me }); turn(a, "post"); if (k > 11) M.players[a].up = { [a + ">" + me + ":/8"]: 5 };
    let t = null; for (let g = 0; g < 200 && M.turn === a && !t; g++) { S.adv(50); t = M.trade; }
    if (t && !t.back && t.get.join() === "8") { asks++; const give = t.give.reduce((n, i) => n + M.tiles[i].price, 0) + t.giveCash - t.getCash; top = Math.max(top, give); if (give > 300 || t.giveCash > M.players[a].cash * 0.6) throw new Error("crazy offer for a $100 tile: " + JSON.stringify(t)); if (t.giveCash % 10) throw new Error("odd cash " + t.giveCash); }
    // 返事の側: 人が安く持ちかけても、Bot が返す条件は相場の上限まで
    own({ 6: me, 9: me, 8: a, 11: b, 23: c }); turn(me, "post"); M.players[me].cash = 3000;
    M.trade = { from: me, to: a, give: [], get: [8], giveCash: 100, getCash: 0, rest: 30000, until: S.ctx.Date.now() + 30000, botAt: 0 }; S.adv(150);
    if (M.own[8].o !== a) throw new Error("bot sold the last tile at list price");
    if (M.trade && M.trade.back && M.trade.getCash > 420) throw new Error("crazy counter " + M.trade.getCash);
  }
  M.rules.goal = 0;
  // 人からのまともな提案は、だいたい承諾する。だめでも、黙って断らずに条件を返す。半額の提案は承諾しない
  let yes = 0, tries = 0;
  for (let k = 0; k < 12; k++) {
    M.players.forEach((P, i) => { P.cash = 1200; P.pos = 20; if (i !== me) P.mind = k % 6; });
    own({ 6: a, 11: b, 13: me, 16: c, 21: a, 23: b, 26: c, 31: me, 37: a, 5: b, 15: c, 25: me });
    const say2 = (get, cash) => { turn(me, "post"); M.sim = null; M.trade = { from: me, to: M.own[get].o, give: [], get: [get], giveCash: cash, getCash: 0, rest: 30000, until: S.ctx.Date.now() + 30000, botAt: 0 }; for (let g = 0; g < 100 && M.trade && !M.trade.back; g++) S.adv(50); };
    const i = [6, 11, 16, 21][k % 4], from = M.own[i].o, price = M.tiles[i].price;
    say2(i, Math.round(price * 0.05) * 10); if (M.own[i].o !== from) throw new Error("bot sold a tile at half price");
    say2(i, Math.round(price * 0.15) * 10); tries++; if (M.own[i].o === me) yes++;
  }
  if (yes < 9) throw new Error("bots refuse fair offers: " + yes + "/" + tries);
  // 結果の表示中に全員が席を立っても、前の試合のコマと家が残らない
  M.trade = null; const count = () => MO.meshCount(); let first = 0;
  for (let k = 0; k < 3; k++) {
    if (M.phase === "play") { M.rules.timeLimit = 15; M.startAt -= 9e8; S.adv(1000); }
    if (M.phase !== "over") throw new Error("game did not end: " + M.phase);
    S.ctx.onPlayerChat("p0", "!mostand"); S.adv(1000);
    if (M.phase !== "idle" || M.players.length) throw new Error("old game left: " + M.phase + " " + M.players.length);
    if (!k) first = count(); else if (count() !== first) throw new Error("old tokens left: " + first + " -> " + count());
    S.ctx.onPlayerChat("p0", "!mosit"); S.adv(500); M.rules.players = 4; S.ctx.onPlayerChat("p0", "!mostart"); S.adv(1500);
  }
  if (asks < 8) throw new Error("bots stopped asking for the last tile " + asks);
  if (asked < 5 || human < 4 || fair < 2) throw new Error("bots do not trade: " + [asked, human, fair]);
  clean(S, "mono mind");
  return "houses " + built + ", offers " + asked + "/6, to a human " + human + "/6, groups completed " + fair + "/6, most for a $100 tile $" + top + " (" + asks + " asks), fair offers accepted " + yes + "/" + tries + ", no old tokens";
}
if (want("estate")) {
  console.log("estate bots OK", monoMind());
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
  let own = 0, off = 0, held = 0, maxBox = 0, promos = 0;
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
    if (gameId !== "othello") {
      const mine = T.st.b.map((q, i) => (q && q.s === s ? i : -1)).filter((i) => i >= 0);
      let hs = [];
      for (let k = 0; k < 60 && !hs.length; k++) { const i = pick(mine); raw(pid, Math.floor(i / N), i % N); S.adv(300); hs = Object.keys(T.hints).map(Number); }
      if (!hs.length) { S.adv(50000); continue; }
      if (hs.some((i) => T.st.b[i] && T.st.b[i].k === "K")) throw new Error("king can be taken");
    }
    const hs = Object.keys(T.hints).map(Number), t = pick(hs), before = T.st.b.slice();
    if (gameId === "othello") {
      const marks = [...S.meshes].filter(([, m]) => m.o.blockName === B.othelloHint && m.o.size[0] === 0.46).map(([id]) => id);
      if (marks.length !== hs.length) throw new Error("hint marks " + marks.length + " vs " + hs.length);
      if (marks.some((id) => !seen(S, pid, id)) || (two && marks.some((id) => seen(S, other, id)))) throw new Error("hint marks shown to the wrong player");
    }
    // 押しっぱなし: 100 ms ごとに 1.2 秒続けて届く
    let turns = 0, last = T.st.turn;
    for (let k = 0; k < 12; k++) { raw(pid, Math.floor(t / N), t % N); if (T.pending) { S.ctx.onUiRequestResponded(pid, T.pending.req, true); } if (T.st && T.st.turn !== last) { turns++; last = T.st.turn; } S.adv(100); }
    // ポーンが奥に着いた: 盤の横に並んだ駒から選ぶ（関係ない所を押しても決まらない）
    if (T.pending && T.pending.pick) {
      S.adv(300); raw(pid, 4, 4); if (!T.pending) throw new Error("promotion chosen by a wrong click");
      const side = s, i = pick([0, 1, 2, 3]), hp = side === 0 ? [T.ox + 10, T.oz + i] : [T.ox - 2, T.oz + 8 - i], want_ = "QRBN"[i];
      S.adv(300); S.ctx.onPlayerAltAction(pid, hp[0], T.oy, hp[1], "", null); S.adv(300);
      if (T.pending || (T.st && T.phase === "play" && T.st.b[t] && T.st.b[t].s === side && T.st.b[t].k !== want_)) throw new Error("promotion not applied " + want_);
      if (T.phase === "play") { turns++; last = T.st.turn; } promos++;
    }
    if (T.phase === "play" && turns !== 1 && !(gameId === "othello" && turns === 0)) throw new Error("held click made " + turns + " moves");
    if (T.sel) throw new Error("held click selected something");
    if (JSON.stringify(before) === JSON.stringify(T.st.b)) throw new Error("move ignored");
    own++; held++;
    maxBox = Math.max(maxBox, [...S.meshes].filter(([id, m]) => m.type === "Box" && !S.ctx.MESH[id] && seen(S, pid, id)).length);
    if (gameId !== "othello" && T.phase === "play") {
      // 駒の字: 座っている人のカメラから見て、駒の真ん中に重なる
      for (const q of two ? ["p0", "p1"] : ["p0"]) {
        const cam = S.opts[q].gameCamera.position, i = pick(T.st.b.map((x, k) => (x ? k : -1)).filter((k) => k >= 0)), r = Math.floor(i / N), c = i % N;
        const lb = T.slots["p" + r + "," + c].eids.filter((id) => (S.meshes.get(id).set || {}).nameTagInfo && seen(S, q, id));
        if (lb.length !== 1) throw new Error("labels seen: " + lb.length);
        const m = S.meshes.get(lb[0]).pos, a = [m[0], m[1] + 0.82, m[2] + 0.086 * Math.sign(T.center[2] - cam[2])], k = (cam[1] - (T.oy + 1.24)) / (cam[1] - a[1]); // 1.24 = 駒の上の面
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
  return own + "/" + off + (promos ? " (" + promos + " promotions)" : "");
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
// チェスのルール: 手の数（既知の局面数と比べる）・キャスリング・アンパッサン・成り・終わり方。思考部品の手の作り方も同じか
function chessRules() {
  const S = makeCtx(); S.adv(4000);
  const X = S.ctx.BG._test, C = X.chess, G = X.games.chess, e = C.engine();
  const fen = (f) => {
    const [b, t, ca, ep] = f.split(" "), o = [];
    for (const ch of b.replace(/\//g, "")) if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) o.push(null); else o.push({ s: ch === ch.toUpperCase() ? 0 : 1, k: ch.toUpperCase() });
    return { b: o, turn: t === "w" ? 0 : 1, castle: [[ca.includes("K"), ca.includes("Q")], [ca.includes("k"), ca.includes("q")]], ep: ep === "-" ? -1 : (8 - +ep[1]) * 8 + "abcdefgh".indexOf(ep[0]), half: 0, ply: 0, cap: [{}, {}], log: "fen" };
  };
  const copy = (st) => ({ ...st, b: st.b.slice(), castle: st.castle.map((x) => x.slice()), cap: [{}, {}], rep: {} });
  const P = (st, d) => { if (!d) return 1; let n = 0; for (const m of C.moves(st, st.turn)) { const q = copy(st); G.apply(q, m); n += P(q, d - 1); } return n; };
  const Q = (d) => { let n = 0; for (const m of e.legal()) { if (d === 1) { n++; continue; } e.make(m); n += Q(d - 1); e.unmake(m); } return n; };
  for (const [f, w] of [["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -", [20, 400, 8902]], ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -", [48, 2039, 97862]], ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -", [14, 191, 2812, 43238]], ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -", [6, 264, 9467]], ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -", [44, 1486, 62379]]]) {
    const st = fen(f); e.load(st); const h = e.hash();
    w.forEach((n, i) => { if (n < 3000 && P(st, i + 1) !== n) throw new Error("chess rules: " + f + " depth " + (i + 1) + " = " + P(st, i + 1)); if (Q(i + 1) !== n) throw new Error("chess engine: " + f + " depth " + (i + 1)); });
    if (e.hash() !== h) throw new Error("chess engine did not restore the board");
  }
  const end = (f) => { const r = G.result(fen(f)); return r ? r.winner + r.text.slice(0, 3) : ""; };
  if (end("R5k1/5ppp/8/8/8/8/8/4K3 b - -") !== "0チェッ") throw new Error("no checkmate");
  if (end("k7/2Q5/8/8/8/8/8/4K3 b - -") !== "-1ステイ") throw new Error("no stalemate");
  if (end("k7/8/8/8/8/8/8/4KB2 b - -") !== "-1どちら" || end("k7/8/8/8/8/8/8/3QK3 b - -") !== "") throw new Error("dead position");
  const st = fen("k7/8/8/8/8/8/8/4K2R w - -"); st.half = 100; if (G.result(st).winner !== -1) throw new Error("no 50 move draw");
  const s3 = G.init(), go = (t) => G.apply(s3, { from: (8 - +t[1]) * 8 + "abcdefgh".indexOf(t[0]), to: (8 - +t[3]) * 8 + "abcdefgh".indexOf(t[2]) }); let r3 = G.result(s3), n3 = 0;
  while (!r3 && n3 < 20) { go(["g1f3", "g8f6", "f3g1", "f6g8"][n3++ % 4]); r3 = G.result(s3); } if (n3 !== 8 || r3.winner !== -1) throw new Error("repetition after " + n3);
  for (const [name, l] of C.book) { const q = G.init(); for (const t of l.split(" ")) { const m = C.moves(q, q.turn).find((x) => x.from === (8 - +t[1]) * 8 + "abcdefgh".indexOf(t[0]) && x.to === (8 - +t[3]) * 8 + "abcdefgh".indexOf(t[2])); if (!m) throw new Error("bad book line " + name + " " + t); G.apply(q, m); } }
  // 詰みの手を見つける・ただの駒を取る
  const full = (f) => { const q = fen(f), b = G.think({}, q, q.turn); while (!b.done()) b.run(() => false, 0); const m = b.move(); return "abcdefgh"[m.from % 8] + (8 - (m.from >> 3)) + "abcdefgh"[m.to % 8] + (8 - (m.to >> 3)); };
  for (const [f, w] of [["r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq -", "h5f7"], ["7k/p7/1R5K/6r1/6p1/6P1/8/8 w - -", "b6b7"], ["r1bq2rk/pp3pbp/2p1p1pQ/7P/3P4/2PB1N2/PP3PPR/2KR4 w - -", "h6h7"], ["rnbqkb1r/pppp1ppp/8/4P3/6n1/7P/PPPNPPP1/R1BQKBNR b KQkq -", "g4e3"]]) if (full(f) !== w) throw new Error("chess cpu missed " + w + " in " + f + ": " + full(f));
  // 卓の上で成る: 時間切れならクイーン。駒台と盤の字も読める
  const T = X.TABLES[0]; S.join("p0", "Human0", [T.ox + 4.5, T.oy + 1, T.oz - 2.5]); S.ctx.onPlayerChat("p0", "!bgsit 1"); S.adv(1000); S.ctx.onPlayerPressedButton("p0", "bg_chess_cpu"); S.adv(500);
  T.seats[1] = { pid: "zz", name: "Ghost" }; T.st = fen("2r4k/1P6/8/8/8/8/8/4K3 w - -"); T.st.cap = [{ Q: 1, R: 1, N: 2, P: 6 }, { Q: 1, B: 2, P: 5 }]; T.sel = null; T.hints = {}; S.adv(400);
  const cl = (r, c) => { S.ctx.onPlayerAltAction("p0", T.ox + c, T.oy, T.oz + 7 - r, "", null); S.adv(400); };
  cl(1, 1); if (Object.keys(T.hints).sort().join() !== "1,2") throw new Error("pawn targets " + Object.keys(T.hints)); cl(0, 2); if (!T.pending || !T.pending.pick) throw new Error("no promotion choice"); lookBoard(S, T, "p0");
  if (["Q", "R", "B", "N"].some((k, i) => !T.slots["h0," + i])) throw new Error("promotion pieces not shown");
  S.adv(X.cfg.promoteAskMs + 500); if (!T.st.b[2] || T.st.b[2].k !== "Q") throw new Error("no auto queen");
  T.seats[1] = null; S.errors.length = 0;
  if (S.logs.length) throw new Error("chess logs " + S.logs[0]);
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
  for (let h = 0; h < humans; h++) { pids.push("p" + h); S.join("p" + h, "Human" + h, [M.ox + 6.5 + h, M.oy + 1, M.oz - 2.5]); S.adv(1600); S.ctx.onPlayerPressedButton("p" + h, "mo_join"); }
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
  for (let h = 0; h < 2; h++) { S.join("p" + h, "Human" + h, [M.ox + 6.5 + h, M.oy + 1, M.oz - 2.5]); S.adv(1600); S.ctx.onPlayerPressedButton("p" + h, "mo_join"); }
  S.adv(600); S.ctx.onPlayerChat("p0", "!mostart");
  let g = 0; while (MO.isSeated("p0") && MO.isSeated("p1") && g++ < 20000) S.adv(500);
  const left = ["p0", "p1"].filter((p) => MO.isSeated(p));
  if (left.length === 1 && M.host !== left[0]) throw new Error("host not handed over: " + M.host);
  clean(S, "estate host");
}
if (want("turns_board")) {
  shogiRules(); chessRules();
  const o = []; for (const g of ["othello", "shogi", "chess"]) for (const two of [false, true]) o.push(g + (two ? " 2p " : " cpu ") + turnsBoard(g, two));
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
  if (Object.keys(bad).length) throw new Error("look:\n" + Object.keys(bad).slice(0, 30).join("\n") + "\n" + Object.keys(bad).length + " in all, " + n + " fine");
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
// ふつうのクリックが届かない世界（ピースフルなど）: 「離した」「右クリックしようとした」の知らせやキーだけでも選べる。ふつうのクリックと一緒に届いても、2 回押したことにはならない
function runPress() {
  let n = 0;
  for (const how of ["up", "try", "key", "both", "hold"]) {
    const S = makeCtx(); S.adv(4000);
    const X = S.ctx, T = X.TABLES[0], fail = (m) => { throw new Error("press/" + how + ": " + m); }, ids = () => (S.opts.p0.customButtons || []).map((b) => b.id).join();
    if (how !== "both") S.modes.p0 = "peaceful";
    S.join("p0", "Human0", [0.5, 5, 4]); X.onPlayerChat("p0", "!sit 1"); S.adv(1500);
    if (ids() !== (how === "both" ? "" : "press,keys")) fail("side buttons " + ids());
    const press = (P) => {
      aimAt(S, "p0", P, "eye"); S.adv(200);
      const a = [null, null, null, "", null];
      if (how === "up") X.onPlayerClickUp("p0", false, ...a);
      else if (how === "try") X.onPlayerAttemptAltAction("p0", ...a);
      else if (how === "key") X.onPlayerPressedButton("p0", "press");
      else { X.onPlayerAttemptAltAction("p0", ...a); X.onPlayerClick("p0", false, ...a); if (how === "hold") for (let i = 0; i < 20; i++) { S.adv(50); X.onPlayerAttemptAltAction("p0", ...a); X.onPlayerAltAction("p0", ...a); } X.onPlayerClickUp("p0", false, ...a); }
      S.adv(600); delete S.facing.p0; S.adv(300); n++;
    };
    const at = (id) => { const m = X.MESH[id], q = m.rect; return [(q[0] + q[1]) / 2, m.y, (q[2] + q[3]) / 2]; };
    const btnOf = (act) => T.view.lobby[X.PL.p0.s].btns.find((q) => (X.MESH[q.id || q.tag] || {}).act === act);
    for (const g of ["uno", "daifugo"]) { const b = btnOf("v_" + g); press(at(b.id || b.tag)); if (T.votes.p0 !== g) fail("vote " + g); }
    { const b = btnOf("start"); press(at(b.id || b.tag)); }
    let g = 0; while (!(T.match && T.state === "play") && g++ < 400) S.adv(100);
    if (!T.match || T.match.key !== "daifugo") fail("not started");
    S.adv(2500);
    // 手札を 1 枚えらぶ（もう一度押すと戻る）。2 回分になっていたら、選ばれていないことになる
    const p = X.PL.p0, me = T.match.players.find((q) => q.pid === "p0"), v = T.view.seatv[p.s];
    for (const c of [me.hand[2], me.hand[5]]) { const q = S.meshes.get(v.faces[c.id].body).pos; T.match.deadline = X.Date.now() + 60000; press([q[0], q[1], q[2]]); if (p.sel.indexOf(c.id) < 0) fail("card not selected"); }
    if (p.sel.length !== 2) fail("selected " + p.sel.length);
    if (how === "key") { X.onPlayerPressedButton("p0", "keys"); S.adv(600); if (ids().indexOf("play") < 0 && ids().indexOf("sel") < 0 && ids().indexOf("left") < 0) fail("no key buttons " + ids()); X.onPlayerPressedButton("p0", "keys"); S.adv(600); if (ids() !== "press,keys") fail("key buttons left " + ids()); }
    S.msgs.length = 0; X.onPlayerChat("p0", "!aim"); if (!S.msgs.some((m) => /届いたクリック: ./.test(m[1]))) fail("no report");
    clean(S, "press " + how);
  }
  console.log("press OK (" + n + " clicks)");
}
if (want("press")) runPress();
/* ---- カタン ----
 *   人は画面のボタン（視線のクリック）だけで操作する。1 手ごとに、資源の枚数・置ける場所・点数・メッシュの数を調べる */
function catanTools(S, T, pid) {
  const X = S.ctx.CATAN._test, zones = () => (X.ui[pid] ? X.ui[pid].zones : []), zone = (id) => zones().find((z) => z.hit === id);
  // ボタンの場所を見てクリックする。off: 真ん中からずらす量 [右, 手前]
  let last = -1e9;
  const click = (id, off) => {
    const t = S.ctx.Date.now(); if (t - last < 250) S.adv(250);
    last = S.ctx.Date.now();
    const z = zone(id), [du, dv] = off || [0, 0];
    if (!z) throw new Error("no catan button " + id + " / " + zones().map((q) => q.hit).join(" "));
    const c = S.opts[pid].gameCamera.position, p = [T.cx + z.u + du, T.oy + 1.1, T.cz - z.v - dv], d = p.map((v, i) => v - c[i]), l = Math.hypot(...d);
    S.facing[pid] = { camPos: c, dir: d.map((v) => v / l) };
    if (Math.random() < 0.5) S.ctx.onPlayerClick(pid, false, null, null, null, "", null); else S.ctx.onPlayerAltAction(pid, null, null, null, "", null);
    delete S.facing[pid];
    S.adv(200);
  };
  return { zones, zone, click, can: (id) => !!zone(id) && !zone(id).off, me: () => T.players.findIndex((p) => p.pid === pid) };
}
const catanSum = (a) => a.reduce((x, y) => x + y, 0);
function checkCatan(S, T, pids) {
  const X = S.ctx.CATAN._test, G = X.geo;
  // 盤: タイルの枚数、数字、6 と 8 がとなり合わない
  const cnt = [0, 0, 0, 0, 0, 0]; T.tiles.forEach((t) => cnt[t.r < 0 ? 5 : t.r]++);
  if (cnt.join() !== "4,3,4,4,3,1") throw new Error("catan tiles " + cnt);
  if (T.tiles.filter((t) => t.n).map((t) => t.n).sort((a, b) => a - b).join() !== "2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12") throw new Error("catan numbers");
  T.tiles.forEach((t, i) => { if ((t.n === 6 || t.n === 8) && G.tiles[i].nb.some((j) => T.tiles[j].n === 6 || T.tiles[j].n === 8)) throw new Error("6 and 8 are neighbours"); if ((t.r < 0) !== !t.n) throw new Error("desert number"); });
  if (T.ports.length !== 9 || new Set(T.ports.flatMap((p) => [p.a, p.b])).size !== 18) throw new Error("catan ports");
  if (T.phase === "play" || T.phase === "over") {
    // 資源は 1 種類 19 枚のまま増えも減りもしない
    for (let r = 0; r < 5; r++) if (T.bank[r] < 0 || T.bank[r] + catanSum(T.players.map((p) => p.res[r])) !== 19) throw new Error("catan resource count " + r);
    if (T.players.some((p) => p.res.some((n) => n < 0))) throw new Error("negative resource");
    if (T.deck.length + catanSum(T.players.map((p) => p.dev.length + p.knights)) > 25) throw new Error("too many dev cards");
    for (const v in T.V) if (G.verts[v].nb.some((n) => T.V[n])) throw new Error("settlements too close");
    const own = (o) => (k) => T.E[k] && T.E[k].o === o;
    for (const v in T.V) if (T.sub !== "setR" && !G.verts[v].es.some(own(T.V[v].o))) throw new Error("settlement without a road");
    for (const e in T.E) { const q = G.edges[e], o = T.E[e].o; if (![q.a, q.b].some((v) => (T.V[v] && T.V[v].o === o) || G.verts[v].es.some((x) => x !== Number(e) && own(o)(x)))) throw new Error("road not connected"); }
    T.players.forEach((p, i) => {
      const vs = Object.values(T.V).filter((q) => q.o === i), c = vs.filter((q) => q.city).length, s = vs.length - c, rd = Object.values(T.E).filter((q) => q.o === i).length;
      if (s > 5 || c > 4 || rd > 15) throw new Error("piece limit " + [s, c, rd]);
      const vp = s + 2 * c + p.dev.filter((d) => d.k === 1).length + (T.lr === i ? 2 : 0) + (T.la === i ? 2 : 0);
      if (vp !== X.points(T, i)) throw new Error("vp mismatch");
      if (p.len !== X.roadLen(T, i) || (T.lr === i && p.len < 5) || (T.lr >= 0 && p.len > T.players[T.lr].len)) throw new Error("longest road");
      if (T.la === i && p.knights < 3 || (T.la >= 0 && p.knights > T.players[T.la].knights)) throw new Error("largest army");
    });
  }
  if (S.meshes.size > 400) throw new Error("over 400 meshes");
  for (const pid of pids) {
    const kind = {};
    for (const [id, m] of S.meshes) if (seen(S, pid, id)) { const k = m.o.blockName || m.type; kind[k] = (kind[k] || 0) + 1; }
    for (const k in kind) if (kind[k] > 100) throw new Error("more than 100 of " + k + ": " + kind[k]);
  }
  clean(S, "catan");
}
const EMOJI = /(?![\d#*©®])\p{Extended_Pictographic}|\ufe0f/u;
// 文字: 画面の中にあり、小さすぎず、重ならない。手札・ボタンは体力バーより上
function lookCatan(S, T, pid) {
  const L = labelsOf(S, pid, 12), C = camera(S, pid), X = S.ctx.CATAN._test, it = X.ui[pid].items, onBoard = {};
  T.land.concat(T.num, T.names).forEach((id) => (onBoard[id] = 1));
  for (const l of L) {
    if (EMOJI.test(l.txt)) throw new Error("emoji on the catan board: " + l.txt);
    if (l.x0 < 0 || l.x1 > 1300 || l.y0 < 0 || l.y1 > BAR) throw new Error("catan label off screen: " + l.txt + " " + JSON.stringify(l));
    for (const q of L) if (q !== l && over(l, q) > (onBoard[l.id] && onBoard[q.id] ? 6 : 3)) throw new Error("catan labels overlap: " + l.txt + " / " + q.txt + " " + over(l, q).toFixed(1));
  }
  for (const k in it) if (it[k].box) {
    const b = boxOnScreen(S, C, it[k].box);
    if (b.x0 < 0 || b.y0 < 0 || b.y1 > BAR || b.x1 > 1300) throw new Error("catan button off screen: " + k + JSON.stringify(b));
    if (k !== "panel") for (const j in it) if (j !== k && j !== "panel" && it[j].box && over(b, boxOnScreen(S, C, it[j].box)) > 0) throw new Error("catan buttons overlap: " + k + " / " + j);
  }
  // 文字は、自分のボタンの箱の中に収まる
  for (const k in it) if (it[k].box && k !== "panel") { const b = boxOnScreen(S, C, it[k].box); it[k].txt.forEach((id) => { const l = L.find((q) => q.id === id); if (l && (l.x0 < b.x0 - 1 || l.x1 > b.x1 + 1)) throw new Error("catan label wider than its button: " + l.txt); }); }
  const hud = (S.opts[pid].RightInfoText || []).map((t) => t.str).join("");
  if (EMOJI.test(hud)) throw new Error("emoji in the catan hud");
  if (T.phase === "play" && !T.players.every((p) => hud.indexOf(p.name) >= 0)) throw new Error("catan hud without players");
  return L.length;
}
// 置ける場所の光: 全部に出ていて、本人にだけ見え、場所の真上にあり、点滅する。となりの光や手札と重ならない
function lookSpots(S, T, pid, L) {
  const X = S.ctx.CATAN._test, it = X.ui[pid].items, G = X.geo, C = camera(S, pid), look = (m) => m.o.blockName || m.o.diffuseColor.join(), all = [];
  if (S.ctx.CATAN.meshCount() >= X.cfg.maxMeshes - 1 && X.ui[pid].miss.length) return; // 上限まで使っているときは、光の代わりに画面のボタンが出る
  const ids = L.map((z) => { const q = it[z.k]; if (!q || !q.glow || q.glow.some((g) => g.id === null)) throw new Error("place without a light: " + z.name); return q.glow.map((g) => g.id); });
  L.forEach((z, i) => {
    const id = Number(z.hit.slice(3)), g = (z.name.endsWith("ふち") ? G.edges : z.name.endsWith("角") ? G.verts : G.tiles)[id];
    const c = ids[i].reduce((a, k) => { const p = S.meshes.get(k).pos; return [a[0] + p[0] / ids[i].length, a[1] + p[2] / ids[i].length]; }, [0, 0]);
    if (Math.hypot(c[0] - T.cx - g.u, T.cz - c[1] - g.v) > 0.01) throw new Error("light beside its place: " + z.name);
    for (const k of ids[i]) for (const q of S.players.keys()) if (seen(S, q, k) !== (q === pid)) throw new Error("light seen by " + q);
    all.push(ids[i].map((k) => boxOnScreen(S, C, k)));
  });
  all.forEach((a, i) => all.forEach((b, j) => { if (j > i && a.some((p) => b.some((q) => over(p, q) > 3))) throw new Error("lights overlap: " + L[i].name + " / " + L[j].name); }));
  const first = ids.map((a) => a.map((k) => look(S.meshes.get(k)))), one = [...new Set(first.flat())], key = [T.sub, T.turnNo, T.turn, T.step].join();
  if (one.length !== 1) throw new Error("lights out of step " + one);
  let blink = false;
  for (let g = 0; g < 12 && !blink; g++) { S.adv(150); if ([T.sub, T.turnNo, T.turn, T.step].join() !== key) return; blink = ids.every((a) => a.every((k) => S.meshes.has(k) && look(S.meshes.get(k)) !== one[0])); }
  if (!blink) throw new Error("lights do not blink " + [pid, key, L.length, one, ids.map((a) => a.map((k) => S.meshes.has(k) && look(S.meshes.get(k)))).join(" ")]);
}
// 人の 1 手（ボタンと、光っている場所のクリックだけで進める）。何をしたかを返す
function catanMove(S, T, pid, U, log) {
  const X = S.ctx.CATAN._test, pi = U.me(), P = T.players[pi], did = (k) => { log[k] = (log[k] || 0) + 1; return k; };
  if (T.sub === "wait" || T.phase !== "play") return null;
  // 画面が描き直されるのを待つ。その間に場面が変わったら、次の機会に押す
  const at = () => [T.phase, T.turnNo, T.turn, T.sub, T.step, !!T.offer].join(), was = at(); S.adv(250); if (at() !== was) return null;
  const o = T.offer;
  if (o) {
    if (o.from === pi) { if (Math.random() < 0.05) { U.click("cancel"); return did("cancel"); } return null; }
    if (o.st[pi] !== "wait") return null;
    const yes = U.can("yes") && Math.random() < 0.6;
    U.click(yes ? "yes" : "no");
    if (yes && T.offer === o) throw new Error("accept did nothing");
    return did(yes ? "accept" : "decline");
  }
  if (T.sub === "discard") {
    if (!T.disc[pi]) return null;
    const need = T.disc[pi], n = catanSum(P.res);
    if (need !== Math.floor(n / 2) || n < 8) throw new Error("discard count");
    if (U.can("disc")) throw new Error("discard before choosing");
    if (Math.random() < 0.3) U.click("auto");
    for (let g = 0; g < 60 && !U.can("disc"); g++) { const z = U.zones().filter((q) => q.hit.startsWith("p+") && !q.off); U.click(pick(z).hit); }
    U.click("disc");
    if (catanSum(P.res) !== n - need) throw new Error("discard failed");
    return did("discard");
  }
  if (T.turn !== pi) { if (U.zones().some((z) => /^(roll|do|at|use|bank|send|steal)/.test(z.hit))) throw new Error("catan buttons off turn: " + U.zones().map((z) => z.hit)); return null; }
  const choose = () => {
    const L = U.zones().filter((z) => /^at:/.test(z.hit)), it = X.ui[pid].items;
    if (!L.length) throw new Error("no candidates in " + T.sub + " " + JSON.stringify([T.turn, U.me(), T.step, T.offer, X.ui[pid].key, U.zones().map((z) => z.k)]));
    lookCatan(S, T, pid); lookSpots(S, T, pid, L);
    // 光っていない場所（盤の外）を押しても、何も起きない
    const state = () => JSON.stringify([T.V, T.E, T.robber]), before = state(), z = pick(L), id = Number(z.hit.slice(3)), kind = T.sub === "robber" ? "robber" : z.name.endsWith("ふち") ? "road" : "house";
    if (Math.random() < 0.2) { const c = S.opts[pid].gameCamera.position, d = [T.cx + 5.8 - c[0], T.oy + 1.1 - c[1], T.cz + 5.8 - c[2]]; S.adv(300); S.facing[pid] = { camPos: c, dir: d }; S.ctx.onPlayerClick(pid, false, null, null, null, "", null); delete S.facing[pid]; S.adv(300); if (state() !== before) throw new Error("built by a click beside the board"); }
    // 真ん中から少しずれていても、クリックしたその場所に、1 回で建つ
    const far = kind === "robber" ? 0.6 : 0.2, a = Math.random() * 6.3, off = [Math.cos(a) * far * Math.random(), Math.sin(a) * far * Math.random()], V0 = JSON.parse(JSON.stringify(T.V)), E0 = Object.keys(T.E).length;
    U.click(z.hit, off);
    if (state() === before) throw new Error("nothing built " + JSON.stringify([T.sub, T.turn, pi, z.name, z.hit, off, z.u, z.v, X.ui[pid] && X.ui[pid].putAt - S.ctx.Date.now(), T.deadline - S.ctx.Date.now(), T.phase, T.rush]));
    if (kind === "robber" ? T.robber !== id : kind === "road" ? Object.keys(T.E).length !== E0 + 1 || !T.E[id] || T.E[id].o !== pi : !T.V[id] || T.V[id].o !== pi || (V0[id] ? !T.V[id].city : T.V[id].city)) throw new Error("built at another place: " + z.name);
    const left = U.zones().filter((q) => q.spot).length; // 次の候補（初期配置の街道など）以外は、光が残らない
    if (left && T.sub !== "setR" && T.sub !== "free" && T.sub !== "setS" && T.sub !== "robber") throw new Error("glowing places left");
  };
  switch (T.sub) {
    case "setS": case "setR": case "robber": case "free": { const k = T.sub; choose(); return did(k); }
    case "steal": { const q = pick(T.robTo), n = catanSum(P.res); U.click("steal:" + q); if (catanSum(P.res) !== n + 1) throw new Error("steal"); return did("steal"); }
    case "roll": {
      if (Math.random() < 0.3 && U.can("dev:0")) { U.click("dev:0"); if (U.can("use")) { U.click("use"); if (T.sub !== "robber" && T.phase === "play") throw new Error("knight before the roll"); return did("knight"); } U.click("back"); }
      U.click("roll"); if (T.sub === "roll") throw new Error("roll ignored"); return did("roll");
    }
  }
  if (T.sub !== "main") return null;
  for (const k of ["city", "settle", "road", "dev"]) {
    if (!U.can("do:" + k) || (k === "road" && Math.random() < 0.3)) continue;
    const res = P.res.slice(), n = P.dev.length;
    U.click("do:" + k);
    if (k === "dev") { if (P.dev.length !== n + 1 && T.phase === "play") throw new Error("dev not bought"); }
    else choose();
    const cost = { road: [1, 1, 0, 0, 0], settle: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], dev: [0, 0, 1, 1, 1] }[k];
    if (P.res.some((x, r) => x !== res[r] - cost[r])) throw new Error("wrong cost for " + k);
    return did(k);
  }
  for (const k of [2, 3, 4, 0]) {
    if (!U.zone("dev:" + k)) continue;
    U.click("dev:" + k); lookCatan(S, T, pid);
    if (!U.can("use")) { U.click("back"); continue; }
    const fresh = P.dev.filter((d) => d.k === k).every((d) => d.t === T.turnNo);
    if (fresh || T.devUsed) throw new Error("dev card usable too early");
    U.click("use"); lookCatan(S, T, pid);
    if (k === 3) { for (let g = 0; g < 9 && !U.can("take"); g++) U.click(pick(U.zones().filter((q) => q.hit.startsWith("p+") && !q.off)).hit); const n = catanSum(P.res); U.click("take"); if (catanSum(P.res) !== n + 2) throw new Error("plenty"); }
    if (k === 4) { const r = Math.floor(Math.random() * 5), all = catanSum(T.players.map((p) => p.res[r])); U.click("mono:" + r); if (P.res[r] !== all) throw new Error("monopoly"); }
    if (k === 2 && T.sub !== "free" && T.phase === "play") throw new Error("road building");
    return did(["knight", "", "roads", "plenty", "mono"][k]);
  }
  // 銀行・港との交換 / 全員への提案
  const r = P.res.findIndex((n, x) => n >= X.rate(T, pi, x) && T.bank[(x + 1) % 5] > 0);
  if (r >= 0 && Math.random() < 0.6) {
    const n = X.rate(T, pi, r), w = (r + 1) % 5, res = P.res.slice();
    U.click(Math.random() < 0.5 ? "do:trade" : "card:" + r);
    while (U.zones().find((z) => z.k === "g-:" + r) && !U.can("bank") && catanSum([0]) === 0) { if (!U.can("w+:" + w)) throw new Error("cannot want"); break; }
    U.click("w+:" + w);
    for (let g = 0; g < 9 && !U.can("bank"); g++) U.click("g+:" + r);
    lookCatan(S, T, pid);
    U.click("bank");
    if (P.res[r] !== res[r] - n || P.res[w] !== res[w] + 1) throw new Error("bank trade " + res + " -> " + P.res + " rate " + n);
    U.click("back");
    return did("bank" + n);
  }
  if (catanSum(P.res) && T.offers < 2 && Math.random() < 0.5) {
    const g = P.res.findIndex((n) => n > 0), w = pick([0, 1, 2, 3, 4].filter((x) => x !== g));
    U.click("do:trade"); U.click("g+:" + g); U.click("w+:" + w); U.click("send");
    if (!T.offer || T.offer.give[g] !== 1 || T.offer.get[w] !== 1) throw new Error("offer not sent");
    const en = ["Wood", "Brick", "Wool", "Grain", "Ore"], line = "[CATAN TRADE] " + P.name + ": Give " + en[g] + " x1 -> Want " + en[w] + " x1";
    if (!S.msgs.slice(-30).some((m) => m[1].indexOf(line) >= 0)) throw new Error("no trade message: " + line);
    lookCatan(S, T, pid);
    return did("offer");
  }
  U.click("do:end");
  if (T.turn === pi && T.phase === "play") throw new Error("end turn ignored");
  return did("end");
}
function runCatan(iter, humans, log) {
  const S = makeCtx(), pids = [];
  S.adv(4000);
  const CT = S.ctx.CATAN, X = CT._test, T = X.tables[0];
  if (!T || !T.ready || CT.meshCount() !== 2) throw new Error("catan table not ready");
  const mono0 = S.ctx.MONO.meshCount();
  for (let h = 0; h < humans; h++) {
    const pid = "p" + h; pids.push(pid);
    S.join(pid, "Human" + h, [T.cx + h, T.oy + 1, T.cz - 8]);
    S.adv(600);
    if (h === 0) {
      const b = (S.opts.p0.customButtons || []).find((q) => q.id === "ct_join");
      if (!b) throw new Error("no join button near catan");
    }
    if (h % 3 === 0) S.ctx.onPlayerAltAction(pid, T.bx + 4, T.oy, T.bz + 4, "", null); else if (h % 3 === 1) S.ctx.onPlayerPressedButton(pid, "ct_join"); else S.ctx.onPlayerChat(pid, "!ctsit");
    S.adv(400);
    if (!CT.isSeated(pid)) throw new Error("not seated at catan " + pid);
    if (S.opts[pid].gameCamera.mode !== "fixed" || (S.opts[pid].customButtons || []).length) throw new Error("catan camera / side buttons");
  }
  S.adv(1500);
  if (S.ctx.MONO.meshCount()) throw new Error("empty estate board not put away");
  const U = pids.map((p) => catanTools(S, T, p));
  U.forEach((u, i) => lookCatan(S, T, pids[i]));
  // ルール: ホストだけが変えられる
  const vp = pick([6, 8, 10]), tl = pick([45, 60, 90]);
  if (humans > 1) { const r = JSON.stringify(T.rules); U[1].click("o:vp:12"); U[1].click("start"); if (JSON.stringify(T.rules) !== r || T.phase !== "lobby") throw new Error("non-host changed catan rules"); }
  U[0].click("o:vp:" + vp); U[0].click("o:turn:" + tl);
  const bots = pick([0, 1, 2, 3].filter((n) => humans + n >= 2 && humans + n <= 4));
  U[0].click("o:bots:" + bots);
  [0, 1, 2, 3].forEach((n) => { if ((humans + n < 2 || humans + n > 4) && U[0].can("o:bots:" + n)) throw new Error("bad bot count allowed"); });
  const b0 = JSON.stringify(T.tiles);
  U[0].click("start");
  S.adv(500);
  if (T.phase !== "play" || T.players.length !== humans + bots || T.rules.vp !== vp || T.rules.turn !== tl) throw new Error("catan did not start " + JSON.stringify(T.rules) + T.players.length);
  if (JSON.stringify(T.tiles) === b0) throw new Error("board not random");
  // 初期配置はスネーク順
  const order = [];
  T.V = new Proxy(Object.assign({}, T.V), { set(t, k, v) { if (!(k in t)) order.push(v.o); t[k] = v; return true; } });
  Object.values(T.V).forEach((v) => order.push(v.o));
  let g = 0, maxM = 0, sub = "", before = null, looks = 0, setup = true;
  while (T.phase === "play" && g++ < 60000) {
    if (setup && T.turnNo) {
      setup = false;
      const n = T.players.length, want = [...Array(n).keys()]; if (order.slice(0, 2 * n).join() !== want.concat(want.slice().reverse()).join()) throw new Error("snake order " + order);
      if (order.length === 2 * n) T.players.forEach((p, i) => { if (Object.values(T.V).filter((v) => v.o === i).length !== 2 || Object.values(T.E).filter((v) => v.o === i).length !== 2) throw new Error("setup pieces"); if (catanSum(p.res) > 3) throw new Error("setup resources"); });
    }
    // 出た目の配り方を、別の計算と比べる
    if (T.sub === "wait" && !before) before = JSON.parse(JSON.stringify([T.players.map((p) => p.res), T.bank, T.V, T.robber]));
    if (before && T.sub !== "wait") {
      const n = T.dice[0] + T.dice[1], [res, bank, V, rob] = before, G = X.geo; before = null;
      if (n !== 7 && T.sub === "main" && !T.q.length) {
        const gain = res.map(() => [0, 0, 0, 0, 0]);
        for (const v in V) G.verts[v].ts.forEach((t) => { if (t !== rob && T.tiles[t].n === n) gain[V[v].o][T.tiles[t].r] += V[v].city ? 2 : 1; });
        for (let r = 0; r < 5; r++) if (catanSum(gain.map((a) => a[r])) > bank[r]) { const who = gain.filter((a) => a[r]); who.forEach((a) => (a[r] = who.length === 1 ? bank[r] : 0)); }
        res.forEach((a, i) => { if (a.some((x, r) => x + gain[i][r] !== T.players[i].res[r])) throw new Error("production for " + n); });
        log.produced = (log.produced || 0) + 1;
      }
      if (n === 7 && T.players.some((p) => catanSum(p.res) > 7) && T.sub !== "discard") throw new Error("no discard on 7");
    }
    let acted = false;
    for (let i = 0; i < pids.length && T.phase === "play"; i++) if (U[i].me() >= 0 && Math.random() < 0.8 && catanMove(S, T, pids[i], U[i], log)) acted = true;
    if (!acted) S.adv(50);
    maxM = Math.max(maxM, CT.meshCount());
    if (g % 12 === 0) checkCatan(S, T, pids);
    if (g % 60 === 0 && T.phase === "play") pids.forEach((p) => { S.adv(200); if (T.phase === "play") { lookCatan(S, T, p); looks++; } });
  }
  checkCatan(S, T, pids);
  if (T.phase !== "over") throw new Error("catan did not finish");
  const W = T.players[T.winner];
  if (X.points(T, T.winner) < vp || T.winner !== T.turn) throw new Error("wrong winner");
  T.players.forEach((p, i) => { if (!p.pid) return; const q = (k) => S.pdb[Object.keys(S.pdb).find((x) => x.startsWith(p.pid + "|") && x.endsWith(k))] || 0; if (q("catan_play") !== 1 || q("catan_win") !== (i === T.winner ? 1 : 0) || q("coins") !== (i === T.winner ? 100 : 0)) throw new Error("catan reward " + [q("catan_play"), q("catan_win"), q("coins")]); });
  S.adv(400); lookCatan(S, T, "p0");
  S.adv(21000);
  if (T.phase !== "lobby" || Object.keys(T.pm).length) throw new Error("catan not reset");
  pids.forEach((p, i) => { U[i].click("leave"); if (CT.isSeated(p)) throw new Error("still seated"); });
  S.adv(1500);
  if (CT.meshCount() !== 2 || T.phase !== "idle") throw new Error("catan mesh leak " + CT.meshCount());
  if (new Set([...S.blocks].filter(([k]) => { const q = k.split(",").map(Number); return q[1] === T.oy && q[0] >= T.bx && q[0] < T.bx + 12 && q[2] >= T.bz && q[2] < T.bz + 12; }).map(([, n]) => n)).size < 7) throw new Error("the idle island is not drawn");
  if (S.opts.p0.gameCamera.mode !== "default") throw new Error("camera not restored after catan");
  if (S.ctx.MONO.meshCount() !== mono0) throw new Error("estate board did not come back " + S.ctx.MONO.meshCount() + " vs " + mono0);
  if (S.msgs.some((m) => EMOJI.test(m[1]))) throw new Error("emoji in chat: " + S.msgs.find((m) => EMOJI.test(m[1]))[1]);
  clean(S, "catan");
  return { maxM, looks, turns: T.turnNo, win: W.bot ? "bot" : "human" };
}
// 決まった場面: 人どうしの交換、港、最長交易路の途切れ、時間切れ、退席と途中参加、盗賊、Bot の返事
function catanCases() {
  const S = makeCtx(); S.adv(4000);
  const CT = S.ctx.CATAN, X = CT._test, G = X.geo, T = X.tables[0], now = () => S.ctx.Date.now();
  ["p0", "p1"].forEach((p, i) => { S.join(p, "Human" + i, [T.cx, T.oy + 1, T.cz - 8]); S.ctx.onPlayerChat(p, "!ctsit"); });
  S.adv(1000);
  const U = ["p0", "p1"].map((p) => catanTools(S, T, p));
  U[0].click("o:bots:1"); U[0].click("start");
  let g = 0; while (!T.turnNo && g++ < 4000) { S.adv(100); [0, 1].forEach((i) => { if (!T.turnNo && U[i].me() === T.turn && /^set/.test(T.sub)) { S.adv(250); U[i].click(U[i].zones().find((z) => z.spot).hit); } }); }
  const a = U[0].me(), b = U[1].me(), A = T.players[a], B = T.players[b], c = [0, 1, 2].find((i) => i !== a && i !== b);
  const go = (pi, sub) => { T.turn = pi; T.sub = sub; T.q = []; T.offer = null; T.disc = null; T.rush = false; T.deadline = now() + 60000; T.turnNo += 1; T.devUsed = false; T.offers = 0; S.adv(300); };
  const set = (pi, res) => { const p = T.players[pi]; res.forEach((n, r) => { T.bank[r] += p.res[r] - n; p.res[r] = n; }); T.dirty = true; S.adv(200); };
  T.players.forEach((p, i) => set(i, [0, 0, 0, 0, 0]));
  // 人どうしの交換: ACCEPT を押すとすぐ成立。押せるのは資源がある人だけ
  set(a, [2, 0, 0, 0, 0]); set(b, [0, 0, 0, 0, 1]); set(c, [0, 0, 0, 0, 0]); go(a, "main");
  U[0].click("do:trade"); U[0].click("g+:0"); U[0].click("w+:4");
  if (U[0].can("bank")) throw new Error("bank trade allowed with 1 card");
  U[0].click("send"); if (!U[1].can("yes")) throw new Error("no accept button");
  S.adv(200); lookCatan(S, T, "p1"); U[1].click("yes");
  if (A.res.join() !== "1,0,0,0,1" || B.res.join() !== "1,0,0,0,0" || T.offer) throw new Error("player trade failed");
  U[0].click("do:trade"); U[0].click("g+:0"); U[0].click("w+:2"); U[0].click("send"); if (U[1].can("yes")) throw new Error("accept without the resource"); U[1].click("no"); S.adv(5000);
  if (T.offer) throw new Error("offer not closed when everyone declined");
  // Bot の返事: 得なら受け、損なら断る
  T.rules.vp = 15; T.players[c].mind = 2; T.players[c].mad = -1; // 商売人。欲しい物は盤によって違うので、どれか 1 つで受ければよい
  for (const r of [4, 3, 2, 1]) {
    if (T.offer) U[0].click("cancel");
    set(a, [0, 0, 0, 0, 0].map((x, i) => (i === r ? 3 : 0))); set(c, [6, 0, 0, 0, 0]); T.offers = 0; S.adv(300);
    U[0].click("do:trade"); U[0].click("g+:" + r); U[0].click("w+:0"); U[0].click("send"); S.adv(5000);
    if (A.res[0] === 1) break;
  }
  if (A.res[0] !== 1) throw new Error("bot refused a good offer");
  set(a, [4, 0, 0, 0, 0]); set(c, [2, 0, 0, 1, 1]);
  U[0].click("do:trade"); U[0].click("g+:0"); U[0].click("w+:4"); U[0].click("send"); S.adv(6000);
  if (A.res[4]) throw new Error("bot accepted a bad offer");
  // 港: 3:1 と 2:1
  const free = T.ports.filter((p) => !T.V[p.a] && !T.V[p.b] && G.verts[p.a].nb.every((n) => !T.V[n])), p3 = free.find((p) => p.r < 0), p2 = free.find((p) => p.r >= 0);
  if (X.rate(T, a, 0) !== 4 && !T.ports.some((p) => [p.a, p.b].some((v) => T.V[v] && T.V[v].o === a))) throw new Error("rate without a port");
  if (p3) { T.V[p3.a] = { o: a, city: false }; if ([0, 1, 2, 3, 4].some((r) => X.rate(T, a, r) > 3)) throw new Error("3:1 port"); delete T.V[p3.a]; }
  if (p2) { T.V[p2.a] = { o: a, city: false }; if (X.rate(T, a, p2.r) !== 2) throw new Error("2:1 port"); delete T.V[p2.a]; }
  // 最長交易路: 5 本で +2 点、相手の開拓地で途切れたら失う
  const save = JSON.stringify([T.V, T.E]); T.V = {}; T.E = {};
  const ring = G.tiles[9]; for (let k = 0; k < 5; k++) T.E[ring.es[k]] = { o: a };
  if (X.roadLen(T, a) !== 5) throw new Error("road length " + X.roadLen(T, a));
  T.E[ring.es[5]] = { o: a }; if (X.roadLen(T, a) !== 6) throw new Error("ring length");
  T.V[ring.vs[3]] = { o: b, city: false }; if (X.roadLen(T, a) !== 6) throw new Error("ring cut once"); // 輪は 1 か所切れても 6 本つながる
  T.V[ring.vs[0]] = { o: b, city: false }; if (X.roadLen(T, a) !== 3) throw new Error("ring cut twice " + X.roadLen(T, a));
  [T.V, T.E] = JSON.parse(save); T.dirty = true; S.adv(300);
  // 時間切れ: 自動で振ってターン終了。3 回続くと Bot に交代
  const n0 = B.timeouts; go(b, "roll"); const tn = T.turnNo; S.adv(63000 + 3000);
  if (T.turnNo === tn) throw new Error("turn did not time out");
  if (B.timeouts !== n0 + 1 && !B.bot) throw new Error("timeout not counted");
  // 退席: 1 回では席を立たない。Bot が引き継ぎ、別の人が途中から入れる
  go(a, "main"); set(a, [1, 1, 1, 1, 1]);
  U[0].click("leave"); if (!CT.isSeated("p0")) throw new Error("left with one click");
  U[0].click("leave"); S.adv(300); if (CT.isSeated("p0") || !A.bot || S.opts.p0.gameCamera.mode !== "default") throw new Error("leave failed");
  if (X.ui.p0) throw new Error("ui left behind");
  if (B.bot) throw new Error("p1 already replaced");
  const t1 = T.turnNo; S.adv(20000); if (T.turnNo === t1) throw new Error("bot did not take over");
  S.join("p2", "Human2", [T.cx, T.oy + 1, T.cz - 8]); S.ctx.onPlayerChat("p2", "!ctsit"); S.adv(500);
  if (!CT.isSeated("p2") || !T.players.some((p) => p.pid === "p2")) throw new Error("could not join in the middle");
  // ほかの卓へ移ると席を立つ
  S.ctx.sit("p2", 0, 0); S.adv(500); if (CT.isSeated("p2") || S.ctx.PL.p2.t !== 0) throw new Error("two seats at once");
  // 最後の人がログアウトしたら、メッシュを全部片付ける
  S.leave("p1"); S.adv(1000);
  if (T.phase !== "idle" || CT.meshCount() !== 2) throw new Error("not cleaned after everyone left " + T.phase + " " + CT.meshCount());
  // 6 と 8 の並び: 200 回作り直して調べる
  S.ctx.onPlayerChat("p0", "!ctsit"); S.adv(300);
  const look = {}; for (let k = 0; k < 200; k++) { S.ctx.onPlayerChat("p0", "!ctreset"); checkCatan(S, T, []); look[JSON.stringify(T.tiles)] = 1; }
  if (Object.keys(look).length < 200) throw new Error("boards repeat");
  clean(S, "catan cases");
}
// ほかの卓も同時に遊ばれているとき: 400 体を超えず、カタンの盤・コマ・ボタンは欠けない
//   how: "cards" カード 2 卓が満席 / "estate" カード 1 卓とモノポリー / "late" カタンが先に始まり、あとからカード 2 卓 / "all" 全部（カタンは始められないと案内する）
function catanLoad(how) {
  const S = makeCtx(); S.adv(4000);
  const CT = S.ctx.CATAN, T = CT._test.tables[0], MO = S.ctx.MONO, M = MO._test();
  let id = 0; const join = (name, pos) => { const p = "q" + id++; S.join(p, name + id, pos); return p; };
  const cards = () => { for (let t = 0; t < (how === "estate" ? 1 : 2); t++) { for (let k = 0; k < 4; k++) S.ctx.sit(join("C", [0.5, 5, 4]), t, k); S.ctx.TABLES[t].opt = null; S.ctx.startMatch(S.ctx.TABLES[t], t ? "uno" : "daifugo"); } };
  const estate = () => { const p = [0, 1].map(() => { const q = join("M", [M.ox + 6, M.oy + 1, M.oz - 3]); S.adv(1600); S.ctx.onPlayerChat(q, "!mosit"); return q; }); S.ctx.onPlayerChat(p[0], "!mostart"); if (M.phase !== "play") throw new Error("estate not started for the load test"); };
  const auto = () => S.ctx.TABLES.forEach((t) => { if (t.match) t.match.players.forEach((q) => (q.auto = true)); });
  if (how !== "late") cards();
  if (how === "estate" || how === "all") estate();
  auto(); S.adv(1500);
  const ct = [0, 1, 2, 3].map(() => { const p = join("K", [T.cx, T.oy + 1, T.cz - 8]); S.ctx.onPlayerChat(p, "!ctsit"); return p; });
  auto(); S.adv(2000); S.ctx.onPlayerChat(ct[0], "!ctstart");
  if (how === "all") {
    if (T.phase !== "lobby" || !S.msgs.some((m) => m[1].indexOf("ほかの卓が混んでいて") >= 0)) throw new Error("catan started without room " + T.phase + " " + S.meshes.size);
    if (S.meshes.size > 400) throw new Error("over 400");
    clean(S, "catan load"); return "refused";
  }
  let wait = 0; while (T.phase === "lobby" && wait++ < 60) { auto(); S.adv(2000); S.ctx.onPlayerChat(ct[0], "!ctstart"); } // 混んでいて断られたら、空くまで待つ
  if (T.phase !== "play") throw new Error("catan not started under load " + how + " " + S.meshes.size + " catan " + CT.meshCount());
  let max = 0, g = 0, tight = 0, spare = 0, short = 0, waits = 0;
  while (T.phase === "play" && g++ < 500) {
    if (how === "late" && g === 40) { cards(); S.adv(4000); }
    S.adv(400); max = Math.max(max, S.meshes.size);
    const p = T.players[T.turn]; if (p && !p.bot) { p.timeouts = 0; if (g % 4 === 0) T.deadline = 0; else if (T.sub === "main" && !S.ctx.CATAN._test.ui[p.pid].mode) CT._test.press(p.pid, pick(["do:trade", "do:road", "do:settle"])); }
    if (T.disc) T.discEnd = Math.min(T.discEnd, S.ctx.Date.now() + 1500);
    M.players.forEach((q) => { q.timeouts = 0; if (!q.bot && M.phase === "play") M.deadline = Math.min(M.deadline, S.ctx.Date.now() + 1500); });
    auto();
    if (S.meshes.size > 400) throw new Error("over 400");
    if (g % 10 === 0 && T.phase === "play") {
      S.adv(600); if (T.phase !== "play") break;
      const probe = () => {
        const why = () => how + " total " + S.meshes.size + " catan " + CT.meshCount() + " lod " + T.lod + " estate " + MO.meshCount() + " cards " + Object.keys(S.ctx.MESH).length + " turn " + T.turnNo;
        const late = [], left = (pid) => (S.opts[pid].customButtons || []).length && !(CT._test.ui[pid].miss || []).length;
        ct.forEach((pid) => { const u = CT._test.ui[pid]; if (!u) throw new Error("no catan ui"); const side = (S.opts[pid].customButtons || []).map((b) => b.id.slice(3)); let lost = 0;
          for (const k in u.items) { const it = u.items[k], z = u.zones.find((q) => q.k === k); if (it.sig && !it.txt.some((x) => x === null) && !(it.glow || []).some((g) => g.id === null)) continue; if (how !== "estate") throw new Error("catan button missing: " + k + " " + why()); if (z && !z.off && ++lost <= 8 && side.indexOf(z.hit) < 0) throw new Error("no spare button for " + z.hit + " " + side + " " + why()); }
          if (lost) spare++; if (side.length && !lost) late.push(pid); if (g % 50 === 0) lookCatan(S, T, pid); });
        if (late.length) { S.adv(300); if (late.some(left)) { S.adv(300); if (late.some(left)) throw new Error("spare buttons left"); } } // 画面の右のボタンは少し遅れて消える
        if (T.land.concat(T.num).some((x) => x === null && T.lod)) throw new Error("catan land missing " + why());
        const need = Object.keys(T.V).length + Object.keys(T.E).length + 1; if (!T.dirty && (Object.keys(T.pm).length < need || Object.values(T.pm).some((q) => q.ids.some((x) => x === null)))) { if (how !== "estate") throw new Error("catan pieces missing " + why()); short++; }
        if (how !== "late" || g > 60) S.ctx.TABLES.forEach((t) => { if (t.match && !t.match.over) t.match.players.forEach((q) => { if (q.pid && !q.out && q.hand.length) { const f = t.view.seatv[q.si]; if (!f || Object.keys(f.faces).length < q.hand.length - 2) tight++; } }); });
      };
      // カードを配った直後などで満員のときは、少し待てば全部そろうこと
      try { probe(); } catch (e) { if (S.meshes.size < 390) throw e; waits++; for (let k = 0; k < 8; k++) { auto(); S.adv(500); } if (T.phase !== "play") break; probe(); }
      checkCatan(S, T, ct);
    }
  }
  if (waits > 4) throw new Error("catan often incomplete under load x" + waits);
  if (tight > 3) throw new Error("card hands missing under load x" + tight);
  clean(S, "catan load");
  return "max " + max + ", lod " + T.lod + ", catan " + CT.meshCount() + ", turns " + T.turnNo + ", waited " + wait * 2 + " s, tight " + tight + ", spare " + spare + ", short " + short + ", late " + waits;
}
if (want("catan")) {
  catanCases();
  const log = {}, r = []; for (let i = 0; i < Math.max(3, Math.floor(N / 3)); i++) r.push(runCatan(i, 1 + (i % 4), log));
  console.log("catan OK x" + r.length, "max meshes " + Math.max(...r.map((x) => x.maxM)) + ", views " + catanSum(r.map((x) => x.looks)) + ", turns " + r.map((x) => x.turns + x.win[0]).join(" "), JSON.stringify(log));
}
// でたらめな操作（古いボタン・ないボタンも押す）・途中退出・再参加・リセットを混ぜても、カタンがこわれないこと
function catanChaos(steps) {
  const S = makeCtx(); S.adv(4000);
  const CT = S.ctx.CATAN, X = CT._test, T = X.tables[0], all = ["p0", "p1", "p2", "p3", "p4"], online = new Set(all), at = [T.cx, T.oy + 1, T.cz - 8], chat = (p, m) => S.ctx.onPlayerChat(p, m);
  const ODD = "ok roll do:end at:3 at:99 at:-1 at:x n:3 card:9 g+:7 w+:-1 bank send yes no use take mono:9 steal:9 steal:0 disc auto dev:9 dev:0 page:1 page:-1 p+:9 start o:vp:99 o:bots:9 cancel back zz do:road do:x".split(" ").concat("");
  all.forEach((p, i) => S.join(p, "N" + i, at)); S.adv(600);
  let key = "", since = 0;
  for (let i = 0; i < steps; i++) {
    const play = T.phase === "play", r = Math.random();
    if (play && /^set/.test(T.sub) && r < 0.6) T.deadline = 0;
    T.players.forEach((p) => { if (Math.random() < 0.9) p.timeouts = 0; });
    // 資源を配って、建設・交換・発展カードがたくさん起きるようにする
    if (play && (T.sub === "roll" || T.sub === "main") && !T.q.length && Math.random() < 0.12) { const P = pick(T.players); for (let k = 0; k < 5; k++) { const q = Math.floor(Math.random() * 5); if (T.bank[q] > 0 && catanSum(P.res) < 16) { T.bank[q]--; P.res[q]++; } } }
    const pid = (play && Math.random() < 0.6 && T.players[T.turn].pid) || pick(all);
    if (!online.has(pid)) { if (r < 0.2) { S.join(pid, "N" + pid[1], at); online.add(pid); } }
    else if (!CT.isSeated(pid)) { if (r < 0.25) pick([() => chat(pid, "!ctsit"), () => S.ctx.onPlayerClick(pid, false, T.bx + 4, T.oy, T.bz + 4, "", null), () => S.ctx.onPlayerPressedButton(pid, "ct_join")])(); }
    else if (r < 0.004) chat(pid, "!ctstand");
    else if (r < 0.007) { S.ctx.onPlayerLeave(pid); S.players.delete(pid); online.delete(pid); }
    else if (r < 0.012) chat(pid, pick(["!ctreset", "!ctstart", "!ctsit", "!ctstart", "!ctsit"]));
    else { const Z = X.ui[pid] ? X.ui[pid].zones : [], on = Z.filter((z) => !z.off), z = on.length && Math.random() < 0.9 ? pick(on) : Z.length ? pick(Z) : null; if (Math.random() < 0.05) X.press(pid, pick(ODD)); else if (z) X.press(pid, z.hit); }
    S.adv(pick([50, 150, 150, 300, 300, 600]));
    const hs = T.seats.filter(Boolean), now = S.ctx.Date.now(), bad = (m) => { throw new Error("catan chaos: " + m + " " + [T.phase, T.sub, T.turnNo]); };
    if (new Set(hs.map((q) => q.pid)).size !== hs.length) bad("same person on two seats");
    if (T.phase !== "over" && (T.phase === "idle") !== !hs.length) bad("phase with " + hs.length + " seated");
    if (hs.length && T.phase === "lobby" && !hs.some((q) => q.pid === T.host)) bad("host not seated");
    if (T.phase === "play") {
      hs.forEach((q) => { if (T.players.filter((p) => p.pid === q.pid && !p.bot).length !== 1) bad("seated but not playing"); });
      T.players.forEach((p) => { if (!p.bot && !hs.some((q) => q.pid === p.pid)) bad("playing but not seated"); });
      if (T.offer && T.offer.from !== T.turn) bad("offer off turn");
      const k = [T.turnNo, T.turn, T.sub, T.step, !!T.offer].join(); if (k !== key) { key = k; since = now; } else if (now - since > 200000) bad("stuck");
    } else since = now;
    if (i % 10 === 0 && T.phase !== "idle") checkCatan(S, T, hs.map((q) => q.pid));
    for (const p of all) if (!CT.isSeated(p) && X.ui[p]) bad("buttons left behind");
  }
  for (const p of online) { S.ctx.onPlayerLeave(p); S.players.delete(p); }
  S.adv(3000);
  if (T.phase !== "idle" || CT.meshCount() !== 2) throw new Error("catan not cleaned up " + T.phase + " " + CT.meshCount());
  clean(S, "catan chaos");
}
// カタンの交渉: 人の提案に Bot が条件を返す・その条件で交換する、Bot の提案に「もう 1 枚」と返す、払えない話は止まらない
function catanTalk() {
  const S = makeCtx(); S.adv(4000);
  const X = S.ctx.CATAN._test, T = X.tables[0];
  S.join("p0", "Human0", [T.cx, T.oy + 1, T.cz - 8]); S.ctx.onPlayerChat("p0", "!ctsit"); S.adv(800);
  const U = catanTools(S, T, "p0"); U.click("o:bots:3"); U.click("start"); S.adv(300);
  if (new Set(T.players.filter((p) => p.bot).map((p) => p.mind)).size !== 3) throw new Error("catan bots share a personality");
  for (let g = 0; g < 4000 && !T.turnNo; g++) { if (/^set/.test(T.sub) && T.turn === U.me()) T.deadline = 0; S.adv(200); }
  T.players.forEach((p) => { p.timeouts = 0; });
  const me = U.me(), set = (i, sub) => { T.q = []; T.offer = null; T.disc = null; T.rush = false; T.offers = 0; T.tried = {}; T.turn = i; T.sub = sub; T.turnNo++; T.botAt = 0; T.deadline = S.ctx.Date.now() + 60000; T.dirty = true; };
  const deal = (hands) => { hands.forEach((h, i) => { T.players[i].res = h.slice(); }); for (let r = 0; r < 5; r++) T.bank[r] = 19 - catanSum(T.players.map((p) => p.res[r])); };
  const n = { yes: 0, no: 0, back: 0, took: 0, asked: 0, more: 0, moreOk: 0 }, rnd5 = (k) => { const a = [0, 0, 0, 0, 0]; while (k--) a[pick([0, 1, 2, 3, 4])]++; return a; };
  const minds = {};
  for (let k = 0; k < 60 && T.phase === "play"; k++) {
    // 人が持ちかける
    deal(T.players.map((p, i) => (i === me ? [2, 2, 2, 2, 2] : rnd5(4)))); set(me, "main"); S.adv(300);
    const g = pick([0, 1, 2, 3, 4]), w = (g + 1 + pick([0, 1, 2, 3])) % 5, all0 = JSON.stringify(T.players.map((p) => p.res));
    U.click("do:trade"); U.click("g+:" + g); U.click("w+:" + w); U.click("send");
    if (!T.offer) throw new Error("offer not sent");
    for (let q = 0; q < 200 && T.offer && Object.values(T.offer.st).includes("wait"); q++) S.adv(100);
    if (!T.offer) { if (JSON.stringify(T.players.map((p) => p.res)) === all0) n.no++; else n.yes++; }
    else {
      n.back++; S.adv(300); if (k % 6 === 0) lookCatan(S, T, "p0");
      const z = U.zones().find((q) => q.hit.indexOf("swap:") === 0 && !q.off);
      if (z) { const qi = Number(z.hit.slice(5)), b = T.offer.back[qi], m0 = T.players[me].res.slice(); U.click(z.hit); n.took++; if (T.offer || T.players[me].res.some((x, r) => x !== m0[r] - b.give[r] + b.get[r])) throw new Error("counter offer not taken "+JSON.stringify([T.offer,b,m0,T.players[me].res,S.msgs.slice(-4).map(m=>m[1]),T.sub,T.turn,me])); }
      else U.click("cancel");
    }
    checkCatan(S, T, ["p0"]);
    // Bot が持ちかける。人は「もう 1 枚」と返す
    const bi = T.players.findIndex((p, i) => i !== me && i % 3 === k % 3 && p.bot); if (bi < 0) continue;
    deal(T.players.map((p, i) => (i === bi ? rnd5(6) : i === me ? [2, 2, 2, 2, 2] : rnd5(2)))); set(bi, "main");
    for (let q = 0; q < 60 && !T.offer && T.turn === bi; q++) S.adv(100);
    if (!T.offer || T.turn !== bi) continue;
    n.asked++; minds[T.players[bi].mind] = (minds[T.players[bi].mind] || 0) + 1;
    if (T.offer.st[me] !== "wait") { if (T.offer.st[me] !== "out" && T.players[me].res.every((x, r) => x >= T.offer.get[r])) throw new Error("human not asked " + T.offer.st[me]); continue; }
    S.adv(300); if (k % 6 === 0) lookCatan(S, T, "p0");
    if (T.offer && U.can("more")) {
      n.more++; const o = T.offer, m0 = catanSum(T.players[me].res); U.click("more");
      if (T.offer === o && o.st[me] !== "back") throw new Error("more button");
      for (let q = 0; q < 200 && T.offer === o; q++) S.adv(100);
      if (T.offer === o) throw new Error("bot offer never ends");
      if (T.turn === bi && catanSum(T.players[me].res) === m0 + catanSum(o.give) + 1 - catanSum(o.get)) n.moreOk++;
    }
    checkCatan(S, T, ["p0"]);
  }
  if (!n.yes || !n.back || !n.took || n.asked < 8 || !n.more) throw new Error("catan talk " + JSON.stringify(n));
  // 返事をしない人がいても、話は終わる
  clean(S, "catan talk");
  return JSON.stringify(n);
}
if (want("catan_talk")) console.log("catan talk OK", catanTalk());
if (want("catan_chaos")) { const n = Math.max(2, Math.floor(N / 2)); for (let i = 0; i < n; i++) catanChaos(1200); console.log("catan chaos OK x" + n); }
if (want("catan_load")) for (const how of process.env.HOW ? [process.env.HOW] : ["cards", "estate", "late", "all"]) console.log("catan under load (" + how + ") OK", catanLoad(how));
// ---- 人生ゲーム ----
function lifeTools(S, T, pid) {
  const X = S.ctx.LIFE._test, zones = () => (X.ui[pid] ? X.ui[pid].zones : []), zone = (id) => zones().find((z) => z.hit === id);
  // ボタンの場所を見てクリックする
  let last = -1e9;
  const point = (u, v) => {
    const t = S.ctx.Date.now(); if (t - last < 250) S.adv(250);
    last = S.ctx.Date.now();
    const c = S.opts[pid].gameCamera.position, p = [T.cx + u, T.oy + 1.1, T.cz - v], d = p.map((q, i) => q - c[i]), l = Math.hypot(...d);
    S.facing[pid] = { camPos: c, dir: d.map((q) => q / l) };
    if (Math.random() < 0.5) S.ctx.onPlayerClick(pid, false, null, null, null, "", null); else S.ctx.onPlayerAltAction(pid, null, null, null, "", null);
    delete S.facing[pid];
    S.adv(200);
  };
  const click = (id) => { const z = zone(id); if (!z) throw new Error("no life button " + id + " / " + zones().map((q) => q.hit).join(" ")); point(z.u, z.v); };
  return { zones, zone, click, point, can: (id) => !!zone(id) && !zone(id).off, me: () => T.players.findIndex((p) => p.pid === pid) };
}
const lifeFree = (T) => T.phase === "play" && (T.sub === "free" || T.sub === "done");
// 盤と持ち物がおかしくなっていないか
function checkLife(S, T, pids) {
  const X = S.ctx.LIFE._test, bad = (m) => { throw new Error("life: " + m + " " + [T.phase, T.sub, T.no]); };
  if (T.phase === "play" || T.phase === "over") {
    T.players.forEach((P) => {
      const n = [P.cash, P.debt, P.at, P.job, P.lv, P.kids, P.side, P.shop + 1, P.shopLv, P.shopIn, P.dream + 1, P.pace].concat(P.st, P.units, P.paid, P.land);
      if (n.some((x) => typeof x !== "number" || !isFinite(x) || x < 0 || Math.round(x) !== x)) bad("bad number " + JSON.stringify(P));
      if (P.st.some((x) => x > 100) || P.kids > 4 || P.lv < 1 || P.lv > 3 || P.side > 3 || P.at >= X.cell.length || P.land.reduce((a, b) => a + b) > 6) bad("limit " + JSON.stringify(P));
      if (P.shopLv > 3 || (P.shop >= 0) !== !!P.shopLv || !isFinite(P.gain)) bad("shop " + JSON.stringify(P));
      if (P.kids && !P.mate) bad("child without a partner");
      if ((P.at === 59) !== !!P.goal && !(T.turn === T.players.indexOf(P) && (T.sub === "move" || T.sub === "card"))) bad("goal flag " + P.at + " " + P.goal);
    });
    const g = T.players.filter((P) => P.goal).map((P) => P.goal).sort(); if (g.join() !== g.map((x, i) => i + 1).join() || g.length !== T.goals) bad("goal order " + g);
    if ([T.mk.stock, T.mk.coin, T.mk.land].some((x) => !(x > 0) || x > 3000)) bad("market " + JSON.stringify(T.mk));
  }
  if (S.meshes.size > 400) bad("over 400 meshes");
  for (const pid of pids) {
    const kind = {};
    for (const [id, m] of S.meshes) if (seen(S, pid, id)) { const k = m.o.blockName || m.type; kind[k] = (kind[k] || 0) + 1; }
    for (const k in kind) if (kind[k] > 100) bad("more than 100 of " + k + ": " + kind[k]);
  }
  clean(S, "life");
}
// 文字: 画面の中にあり、小さすぎず、重ならない。ボタンは体力バーより上
function lookLife(S, T, pid) {
  const L = labelsOf(S, pid, 11.5), C = camera(S, pid), X = S.ctx.LIFE._test, it = X.ui[pid].items, onBoard = {}, card = T.stage && T.card ? boxOnScreen(S, C, T.stage) : null;
  T.land.concat(T.names).forEach((id) => (onBoard[id] = 1));
  for (const l of L) {
    if (EMOJI.test(l.txt)) throw new Error("emoji on the life board: " + l.txt);
    if (l.x0 < 0 || l.x1 > 1300 || l.y0 < 0 || l.y1 > BAR) throw new Error("life label off screen: " + l.txt + " " + JSON.stringify(l));
    for (const q of L) if (q !== l && over(l, q) > (onBoard[l.id] && onBoard[q.id] ? 6 : 4)) throw new Error("life labels overlap: " + l.txt + " / " + q.txt + " " + over(l, q).toFixed(1));
    if (card && onBoard[l.id] && over(l, card) > 6) throw new Error("life card over a cell: " + l.txt + " " + over(l, card).toFixed(1));
  }
  for (const k in it) if (it[k].box) {
    const b = boxOnScreen(S, C, it[k].box);
    if (b.x0 < 0 || b.y0 < 0 || b.y1 > BAR || b.x1 > 1300) throw new Error("life button off screen: " + k + JSON.stringify(b));
    if (k !== "panel") for (const j in it) if (j !== k && j !== "panel" && it[j].box && over(b, boxOnScreen(S, C, it[j].box)) > 1) throw new Error("life buttons overlap: " + k + " / " + j);
    if (k !== "panel") it[k].txt.forEach((id) => { const l = L.find((q) => q.id === id); if (l && (l.x0 < b.x0 - 1 || l.x1 > b.x1 + 1)) throw new Error("life label wider than its button: " + l.txt); });
  }
  if (!it.panel && T.lod < 2) throw new Error("no life panel");
  const hud = (S.opts[pid].RightInfoText || []).map((t) => t.str).join("");
  if (EMOJI.test(hud)) throw new Error("emoji in the life hud");
  if (T.phase === "play" && !T.players.every((p) => hud.indexOf(p.name) >= 0)) throw new Error("life hud without players");
}
// 人の 1 手。いろいろな操作をまぜる
function lifeMove(S, T, pid, u, log) {
  const X = S.ctx.LIFE._test, P = T.players[u.me()], hit = (id) => { log[id.split(":")[0]] = (log[id.split(":")[0]] || 0) + 1; u.click(id); };
  if (T.turn !== u.me()) {
    // 自分の番でないときは、番の人の操作はできない
    if (u.zones().some((z) => /^(spin|end|ok|a|buy|sell|lb|ls|in|rp|hunt|tr|side)(:|$)/.test(z.hit))) { S.adv(200); if (T.phase === "play" && T.turn !== u.me() && u.zones().some((z) => /^(spin|end|ok|a|buy)(:|$)/.test(z.hit))) throw new Error("buttons off turn"); }
    return false;
  }
  if (T.sub === "ask") { const L = T.ask.opts.map((o, i) => i).filter((i) => u.can("a:" + i)); if (L.length) hit("a:" + pick(L)); return true; }
  if (T.sub === "card") { if (Math.random() < 0.7 && u.can("ok")) hit("ok"); else S.adv(300); return true; }
  if (!lifeFree(T) || !u.zones().length) return false;
  const M = X.ui[pid].mode, r = Math.random();
  if (r < 0.45) {
    if (M) { hit("m:"); return true; }
    const go = T.sub === "free" ? "spin" : "end"; if (!u.can(go)) return false;
    const no = T.no; hit(go);
    if (go === "spin") { if (T.sub === "free" && T.no === no) throw new Error("spin button did nothing"); const s = T.sub, n = T.num; X.press(pid, "spin"); if (T.sub !== s || T.num !== n) throw new Error("second spin"); }
    return true;
  }
  const L = u.zones().filter((z) => !z.off && !/^(leave|help|spin|end)$/.test(z.hit));
  const z = pick(L); if (!z) return false;
  const sum = () => X.worth(T, P) - (X.dreamOk(T, P) ? X.cfg.dreamBonus : 0), c0 = P.cash, w0 = sum(), a = z.hit.split(":"), p = a[0] === "buy" || a[0] === "sell" ? Math.max(1, Math.round(a[1] === "1" ? T.mk.coin : T.mk.stock)) : 0, had = P.units.slice(), no = T.no;
  hit(z.hit);
  if (T.no !== no || T.phase !== "play") return true;
  if (p) { const d = P.units[a[1]] - had[a[1]]; if (!d || (d > 0) !== (a[0] === "buy") || P.cash !== c0 - d * p || sum() !== w0) throw new Error("trade " + z.hit + " " + [d, p, c0, P.cash]); }
  if (a[0] === "rp" && !(P.cash < c0 && sum() >= w0)) throw new Error("repay " + [c0, P.cash]);
  return true;
}
function runLife(iter, humans, log) {
  const S = makeCtx(), pids = [];
  S.adv(5000);
  const LF = S.ctx.LIFE, X = LF._test, T = X.tables[0];
  if (!T || !T.ready || LF.meshCount() !== 2) throw new Error("life table not ready " + LF.meshCount());
  for (let h = 0; h < humans; h++) {
    const pid = "p" + h; pids.push(pid);
    S.join(pid, h % 2 === iter % 2 ? "Super_Long_Name_202" + h : "とても長い名前の人" + h, [T.cx + h, T.oy + 1, T.cz - 15]);
    S.adv(600);
    if (h === 0 && !(S.opts.p0.customButtons || []).find((q) => q.id === "lf_join")) throw new Error("no join button near the life table");
    if (h % 3 === 0) S.ctx.onPlayerAltAction(pid, T.bx + 5, T.oy, T.bz + 5, "", null); else if (h % 3 === 1) S.ctx.onPlayerPressedButton(pid, "lf_join"); else S.ctx.onPlayerChat(pid, "!lfsit");
    S.adv(400);
    if (!LF.isSeated(pid)) throw new Error("not seated at life " + pid);
    if (S.opts[pid].gameCamera.mode !== "fixed" || (S.opts[pid].customButtons || []).length) throw new Error("life camera / side buttons");
  }
  S.adv(1500);
  const U = pids.map((p) => lifeTools(S, T, p));
  pids.forEach((p) => lookLife(S, T, p));
  // ルール: ホストだけが変えられる
  const time = pick([15, 20, 0]), tl = pick([30, 45]), okBots = [0, 1, 2, 3, 4, 5].filter((n) => humans + n >= 2 && humans + n <= 6), bots = pick(okBots);
  if (humans > 1) { const r = JSON.stringify(T.rules); U[1].click("o:time:15"); U[1].click("o:turn:30"); U[1].click("start"); if (JSON.stringify(T.rules) !== r || T.phase !== "lobby") throw new Error("non-host changed life rules"); }
  U[0].click("o:time:" + time); U[0].click("o:turn:" + tl); U[0].click("o:bots:" + bots);
  [0, 1, 2, 3, 4, 5].forEach((n) => { if (okBots.indexOf(n) < 0 && U[0].can("o:bots:" + n)) throw new Error("bad bot count allowed"); });
  U[0].click("start"); S.adv(400);
  if (T.phase !== "play" || T.players.length !== humans + bots || T.rules.time !== time || T.rules.turn !== tl || !!T.endAt !== !!time) throw new Error("life did not start " + JSON.stringify(T.rules) + T.players.length);
  if (T.players.some((P) => P.cash !== 500 || P.debt)) throw new Error("start money");
  let g = 0, maxM = 0, looks = 0; const ways = {}, at = {}, view = {};
  while (T.phase === "play" && g++ < 60000) {
    // 車は 1 マスずつ、つながった道だけを進む
    T.players.forEach((P, i) => { if (at[i] !== undefined && P.at !== at[i]) { const o = T.run && T.run.i; if (T.turn === i && o !== at[i] && P.at === at[i]) throw new Error("jump"); } at[i] = P.at; ways[P.way.join()] = 1; });
    let acted = false;
    for (let i = 0; i < pids.length && T.phase === "play"; i++) if (U[i].me() >= 0 && Math.random() < 0.8 && lifeMove(S, T, pids[i], U[i], log)) acted = true;
    if (!acted) S.adv(100);
    maxM = Math.max(maxM, LF.meshCount());
    if (g % 12 === 0) checkLife(S, T, pids);
    // 初めての場面は必ず、あとはときどき、画面を調べる
    const key = [T.phase, T.sub, T.card ? T.card.title : "", T.ask ? T.ask.title : ""].concat(pids.map((p) => (X.ui[p] || {}).mode)).join();
    if ((!view[key] && looks < 260) || g % 90 === 0) { view[key] = 1; S.adv(200); if (T.phase === "play") pids.forEach((p) => { lookLife(S, T, p); looks++; }); }
  }
  checkLife(S, T, pids);
  if (T.phase !== "over") throw new Error("life did not finish " + T.sub);
  if (!time && !T.players.every((P) => P.goal)) throw new Error("finished before everyone reached the goal");
  // 最終精算: 内わけの合計と順位
  T.result.forEach((r, i) => { const P = T.players[i]; if (r.cash + r.land + r.paper + r.tr + r.kids + r.dream + r.debt !== r.sum || r.kids !== P.kids * 1000 || r.debt !== -Math.round(P.debt * 1.2)) throw new Error("result " + JSON.stringify(r)); });
  if (T.rank.some((i, k) => k && T.result[T.rank[k - 1]].sum < T.result[i].sum)) throw new Error("life rank");
  T.players.forEach((p, i) => { if (!p.pid) return; const q = (k) => S.pdb[Object.keys(S.pdb).find((x) => x.startsWith(p.pid + "|") && x.endsWith(k))] || 0, w = i === T.rank[0] ? 1 : 0; if (q("life_play") !== 1 || q("life_win") !== w || q("coins") !== 100 * w || q("life_best") !== Math.max(0, T.result[i].sum)) throw new Error("life reward " + [q("life_play"), q("life_win"), q("coins"), q("life_best"), T.result[i].sum]); });
  S.adv(400); pids.forEach((p) => lookLife(S, T, p));
  S.adv(X.cfg.resultMs + 500);
  if (T.phase !== "lobby") throw new Error("life not reset " + T.phase);
  S.adv(300); lookLife(S, T, "p0");
  pids.forEach((p, i) => { U[i].click("leave"); if (LF.isSeated(p)) throw new Error("still seated"); });
  S.adv(1500);
  if (LF.meshCount() !== 2 || T.phase !== "idle") throw new Error("life mesh leak " + LF.meshCount());
  if (S.opts.p0.gameCamera.mode !== "default") throw new Error("camera not restored after life");
  if (S.msgs.some((m) => EMOJI.test(m[1]))) throw new Error("emoji in chat: " + S.msgs.find((m) => EMOJI.test(m[1]))[1]);
  clean(S, "life");
  return { maxM, looks, turns: T.no, ways: Object.keys(ways).length };
}
// 自由な行動: 進み方・お店・暮らし・勝負・昇進試験・仕事の特技・人生の目標・選べるできごと
function lifeFreedom(S, T, X, u, { A, B, D, a, b, c }, go, roll, RM, eq) {
  const rnd = RM.random, fix = (r, f) => { RM.random = () => r; try { f(); } finally { RM.random = rnd; } }, look = () => { S.adv(200); lookLife(S, T, "p0"); checkLife(S, T, ["p0"]); };
  const clear = () => { go(a); Object.assign(A, { job: 1, lv: 1, exp: 0, cash: 9000, debt: 0, st: [40, 40, 40], mate: false, kids: 0, side: 0, shop: -1, shopLv: 0, shopIn: 0, gain: 0, pet: 0, dream: -1, units: [0, 0], paid: [0, 0], land: [0, 0, 0, 0], ins: [false, false, false], tr: [], goal: 0, pace: 0 }); T.mk.eco = 0; T.mk.land = 100; };
  // 進み方: ゆっくりは 1〜5、急ぐは 6〜10。費用は 1 回だけ
  for (const [k, lo] of [[1, 1], [2, 6], [0, 1]]) for (const r of [0, 0.5, 0.999]) { clear(); A.at = 0; A.way[0] = 0; T.ev.forEach((e, i) => { if (e && i < 12) T.ev[i] = ["EMPTY", "NOTHING", {}]; }); u.click("pc:" + k); eq(A.pace, k, "pace"); let n = 0; fix(r, () => { u.click("spin"); n = T.wheel.n; }); eq(A.cash, k ? 8900 : 9000, "pace fee"); if (n < lo || n > (k === 1 ? 5 : 10)) throw new Error("pace " + k + " gave " + n); }
  clear(); A.cash = 50; if (u.can("pc:2")) { S.adv(200); if (u.can("pc:2")) throw new Error("pace without money"); }
  // お店: 開く → 大きくする → 売る。1 つまで
  clear(); u.click("m:side"); u.click("m:shop"); look(); const w0 = X.worth(T, A); u.click("so:1"); eq(A.cash, 7800, "shop price"); eq(X.worth(T, A), w0 - 480, "shop value"); look(); u.click("sg"); u.click("sg"); eq(A.shopLv, 3, "shop level"); eq(A.cash, 7800 - 1680, "shop growth"); if (u.can("sg")) throw new Error("shop above Lv3"); look(); u.click("sx"); eq(A.shop, -1, "shop sold"); eq(A.cash, 6120 + 1730, "shop sale");
  // 暮らし: 1 ターンに 1 つ
  clear(); u.click("m:life"); look(); if (u.can("li:1")) throw new Error("child without marriage"); fix(0, () => u.click("li:0")); eq(A.mate, true, "found a partner"); if (u.can("li:3")) throw new Error("two life actions"); look();
  go(a); u.click("m:life"); u.click("li:1"); eq(A.kids, 1, "child"); go(a); A.kids = 4; u.click("m:life"); S.adv(200); if (u.can("li:1")) throw new Error("five children"); u.click("li:4"); eq(A.pet, 1, "pet"); go(a); u.click("m:life"); if (u.can("li:4")) throw new Error("two pets");
  { const n = A.cash; u.click("li:5"); eq(A.cash, n, "helping is free"); go(a); u.click("m:life"); fix(0, () => u.click("li:3")); eq(A.cash, n + 4900, "first prize"); go(a); const m = A.cash; u.click("m:life"); fix(0.99, () => u.click("li:3")); eq(A.cash, m - 100, "losing ticket"); }
  // 勝負: 合計は変わらない。人は「受ける」にしたときだけ相手になる。Bot は不利すぎる勝負を受けない
  clear(); B.cash = D.cash = 5000; B.goal = D.goal = 0; B.open = false; B.hitNo = D.hitNo = 0; B.st = [40, 40, 40]; D.st = [40, 40, 40]; u.click("m:meet"); look();
  if (u.can("vs:" + b)) throw new Error("duel with a person who said no"); u.click("vs:" + c); look(); u.click("bet:1000"); fix(0, () => u.click("du:0")); eq(A.cash, 10000, "duel won"); eq(D.cash, 4000, "duel lost"); if (u.can("du:0")) throw new Error("two duels");
  go(a); D.hitNo = 0; D.st = [0, 40, 40]; A.st[0] = 100; u.click("m:meet"); u.click("vs:" + c); if (u.can("du:0") || !u.can("du:1")) throw new Error("bot takes a hopeless duel");
  B.open = true; go(a); u.click("m:meet"); u.click("vs:" + b); fix(0.99, () => u.click("du:1")); eq(A.cash, 9000, "duel lost to a person"); eq(B.cash, 6000, "person won"); go(a); u.click("m:meet"); if (u.can("vs:" + b)) throw new Error("same person twice in a round"); { const o = A.open; u.click("open"); eq(A.open, !o, "duel switch"); }
  // 昇進試験と借り入れ
  clear(); u.click("m:job"); u.click("j:1"); look(); fix(0, () => u.click("exam")); eq(A.lv, 2, "exam"); eq(A.cash, 8800, "exam fee"); if (u.can("exam")) throw new Error("two exams");
  clear(); u.click("m:paper"); u.click("m:debt"); look(); u.click("br"); u.click("br"); eq(A.debt, 4000, "borrowed"); eq(A.cash, 13000, "borrowed"); if (u.can("br")) throw new Error("no loan limit");
  // 仕事の特技: 全部の仕事で給料日を通り、効果を確かめる
  X.jobs.forEach((q, j) => { for (const r of [0.001, 0.5, 0.999]) { clear(); A.job = j; A.at = 1; A.cash = 0; let n = 0; const x = T.players.map((P) => P.cash); u.click("spin"); T.q = []; T.wheel = null; A.at = 1; fix(r, () => { T.sub = "free"; X.payday(T, A, 1); }); if (!(A.cash > 0) || A.cash > 4000) throw new Error("pay of " + q[0] + " " + A.cash); if (q[5].v && (A.cash < q[5].v[0] || A.cash > q[5].v[1])) throw new Error("pay range " + q[0] + " " + A.cash); if (q[5].find && (r < 0.1) !== !!A.tr.length) throw new Error("find"); } });
  { const bill = Object.values(X.ev).reduce((n, d) => n.concat(d), []); for (const [j, k] of [[9, 0], [15, 0], [22, 1], [4, 2]]) { clear(); A.job = j; A.at = 0; A.way[0] = 0; T.ev[1] = bill.find((e) => e[2].ins === k); roll(1); eq(A.cash, 9000, "job works as insurance " + j); }
    clear(); A.job = 8; A.at = 0; T.ev[1] = ["COST", "TEST", { m: -400 }]; roll(1); eq(A.cash, 8800, "lawyer pays half");
    // 選べるできごと: どの選択も動く
    bill.filter((e) => e[2].pick).forEach((e) => e[2].pick.forEach((o, k) => { clear(); A.at = 0; A.way[0] = 0; T.ev[1] = e; roll(1); eq(T.sub, "ask", "pick " + e[0]); look(); u.click("a:" + k); eq(T.sub, "card", "picked " + o[0]); look(); S.adv(500); u.click("ok"); eq(T.sub, "done", "after " + e[0]); })); }
  clear(); A.job = 23; u.click("m:paper"); u.click("m:land"); u.click("lb:0"); eq(A.cash, 8100, "carpenter discount"); u.click("ls:0"); eq(A.cash, 9000, "no profit from resale");
  // 人生の目標: 達成したときだけ 2,000万円
  const make = [{ mate: true, kids: 3 }, { land: [4, 0, 0, 0] }, { st: [80, 0, 0] }, { st: [0, 80, 0] }, { st: [0, 0, 80] }, { job: 26 }, { tr: [0, 0, 0] }, { gain: 1000 }, { shop: 0, shopLv: 3, shopIn: 960 }]; eq(make.length, X.dreams.length, "dreams");
  make.forEach((m, i) => { clear(); A.dream = i; if (X.dreamOk(T, A)) throw new Error("goal met at once " + i); Object.assign(A, m); if (!X.dreamOk(T, A)) throw new Error("goal " + i); const w = X.worth(T, A); A.dream = -1; eq(w - X.worth(T, A), 2000, "goal bonus"); });
  clear(); A.at = 0; T.ev[1] = null; X.press("p0", "zz");
  for (const i of [1]) { let n = 0; Object.values(X.ev).forEach((d) => d.forEach((e) => { if (!n && e[0] === "ポイ活") { T.ev[i] = e; n = 1; } })); }
}
// 決まった場面: 盤の形、道、給料、結婚と車のピン、保険、借金、分かれ道、転職、時間切れ、退席と途中参加、時間制限
function lifeCases() {
  const S = makeCtx(); S.adv(5000);
  const LF = S.ctx.LIFE, X = LF._test, T = X.tables[0], C = X.cell, now = () => S.ctx.Date.now(), eq = (a, b, m) => { if (a !== b) throw new Error("life case: " + m + " " + a + " / " + b); };
  // 盤: 60 マス + 分かれ道、マスどうしは重ならず、つながったマスはとなり合う。床の色もマスの色
  eq(C.length, 83, "cells"); eq(C.filter((q) => !q.way).length, 60, "main road");
  const used = {}; C.forEach((q, i) => { for (let a = 0; a < 6; a++) { const k = (q.x + a % 3) + "," + (q.z + (a > 2 ? 1 : 0)); if (used[k]) throw new Error("cells overlap " + i); used[k] = 1; } });
  const COL = { b: /^Light Blue/, o: /^Orange/, r: /^Red/, g: /^Lime/, p: /^Purple/ };
  C.forEach((q, i) => { for (let a = 0; a < 3; a++) { const n = S.blocks.get([T.bx + 1 + q.x + a, T.oy, T.bz + 29 - q.z].join()); if (!COL[q.k].test(n)) throw new Error("cell colour " + i + " " + q.k + " " + n); } });
  if (new Set([...S.blocks].filter(([k]) => { const q = k.split(",").map(Number); return q[1] >= T.oy - 1 && q[1] <= T.oy + 3 && q[0] >= T.bx && q[0] < T.bx + 37 && q[2] >= T.bz && q[2] < T.bz + 31; }).map(([, n]) => n)).size < 25) throw new Error("the landscape is not drawn");
  for (const w0 of [0, 1]) for (const w1 of [0, 1, 2]) {
    const P = { at: 0, way: [w0, w1] }, seenCells = [0]; let g = 0;
    while (P.at !== 59 && g++ < 90) { const o = C[P.at]; P.at = X.next(P); const q = C[P.at]; seenCells.push(P.at); const dx = Math.abs(q.x - o.x), dz = Math.abs(q.z - o.z); if (!((dx <= 3 && dz < 2) || (dz <= 2 && dx < 3) || (dx === 3 && dz === 0))) throw new Error("road gap " + seenCells.slice(-2) + " " + [dx, dz]); }
    if (P.at !== 59 || [6, 14, 23, 28, 45, 50].some((x) => seenCells.indexOf(x) < 0)) throw new Error("road " + [w0, w1] + ": " + seenCells);
  }
  const all = Object.values(X.ev).reduce((a, d) => a.concat(d), []); if (all.length < 50 || new Set(all.map((e) => e[0])).size !== all.length || X.jobs.length !== 30 || X.tabs.reduce((n, t) => n.concat(t[1]), []).sort((x, y) => x - y).join() !== X.jobs.map((j, i) => i).join()) throw new Error("events " + all.length + " jobs " + X.jobs.length);
  if (all.some((e) => EMOJI.test(e[0] + e[1]))) throw new Error("emoji in an event");
  eq(X.yen(12500), "1億2,500万円", "yen"); eq(X.yen(500), "500万円", "yen"); eq(X.yen(-20000), "-2億円", "yen"); eq(X.yen(0), "0万円", "yen");

  ["p0", "p1"].forEach((p, i) => { S.join(p, "Human" + i, [T.cx, T.oy + 1, T.cz - 15]); S.ctx.onPlayerChat(p, "!lfsit"); });
  S.adv(1000);
  const U = ["p0", "p1"].map((p) => lifeTools(S, T, p));
  U[0].click("o:bots:1"); U[0].click("o:time:0"); U[0].click("start"); S.adv(300);
  T.players.forEach((P) => { P.go1 = true; P.job = 1; });
  const a = U[0].me(), b = U[1].me(), c = [0, 1, 2].find((i) => i !== a && i !== b), A = T.players[a], B = T.players[b], D = T.players[c];
  const go = (pi, sub) => { T.turn = pi; T.q = []; T.card = null; T.ask = null; T.wheel = null; T.no++; T.players[pi].did = {}; T.players[pi].timeouts = 0; T.sub = sub || "free"; T.deadline = now() + 40000; T.lastEnd = now() + 80000; T.botAt = now() + 1000; T.dirty = true; S.adv(300); };
  // ルーレットで n を出して進める
  const RM = vm.runInContext("Math", S.ctx), rnd = RM.random, roll = (n, by) => { RM.random = () => (n - 0.5) / 10; (by || U[0]).click("spin"); RM.random = rnd; let g = 0; while ((T.sub === "spin" || T.sub === "move") && g++ < 400) S.adv(50); S.adv(700); return T.num; };
  const cars = (i) => (T.cars["c" + i] || { ids: [] }).ids.length;
  // 給料日: 通ると 1 倍、止まると 1.5 倍。ほかのお金は動かない
  T.mk.eco = 0; go(a); A.at = 1; A.cash = 1000; A.exp = 0; A.lv = 1; const pays = [2, 3].map((i) => C[i].k === "g");
  eq(C[2].k, "g", "cell 2 is a payday"); eq(roll(1), 1, "roulette"); eq(A.at, 2, "moved"); eq(A.cash, 1600, "payday x1.5 of 400"); eq(T.sub, "card", "card shown");
  U[0].click("ok"); eq(T.sub, "done", "after the card"); if (!U[0].can("end") || !U[0].can("m:paper")) throw new Error("no actions after the roulette");
  // 赤いマスでは必ず止まる
  go(a); A.at = 11; T.ev[12] = ["EMPTY", "NOTHING", {}]; T.ev[13] = ["EMPTY", "NOTHING", {}]; roll(9); eq(A.at, 14, "stopped at the wedding"); eq(T.sub, "ask", "asked");
  const n0 = cars(a), cash = T.players.map((P) => P.cash); A.st[2] = 50; U[0].click("a:0"); S.adv(300);
  if (!A.mate) throw new Error("not married"); eq(B.cash, cash[b] - 150, "gift"); eq(A.cash, cash[a] + 300 + 250, "gifts received"); eq(cars(a), n0 + 1, "partner pin");
  go(a); A.at = 14; C.forEach((q, i) => 0); const kid = C.findIndex((q, i) => q.sp === "kid" && i > 14); A.at = kid - 1; T.ev[kid - 1] = T.ev[kid - 1] || null;
  for (let k = 0; k < 4; k++) { go(a); A.at = kid - 1; const k0 = A.kids, m0 = cars(a); if (A.kids > 3) break; roll(1); eq(A.at, kid, "kid cell"); if (A.kids <= k0) throw new Error("no child"); eq(cars(a), m0 + A.kids - k0, "child pins"); }
  // 結婚しない・未婚で子どものマス
  go(b); B.at = 13; B.cash = 1000; roll(1, U[1]); U[1].click("a:1"); eq(B.mate, false, "stayed single"); eq(B.cash, 1200, "single bonus"); go(b); B.at = kid - 1; roll(1, U[1]); eq(B.kids, 0, "child without marriage");
  // 保険: 加入すると 0 円
  const bill = all.filter((e) => e[2].ins != null); if (new Set(bill.map((e) => e[2].ins)).size !== 3) throw new Error("insurance events");
  bill.forEach((e) => { for (const on of [false, true]) { go(a); A.at = 0; A.cash = 5000; A.debt = 0; A.ins = [on, on, on]; T.ev[1] = e; A.way[0] = 0; roll(1); eq(A.cash < 5000, !on, "insurance " + e[0]); } });
  // すべてのできごとを 1 回ずつ起こす
  all.forEach((e) => { go(a); A.at = 0; A.job = 5; A.cash = 3000; A.pet = 0; A.units = [3, 3]; T.ev[1] = e; roll(1); if (T.sub !== "card" && T.sub !== "ask") throw new Error("event " + e[0] + " " + T.sub); if (T.card && e[0] !== "起業" && T.card.title !== e[0] && !e[2].found) throw new Error("event title " + e[0]); S.adv(200); lookLife(S, T, "p0"); checkLife(S, T, ["p0"]); });
  // 借金: 足りないと 2,000万円単位で借りる。返せば利息なし、ゴールでは 20%
  A.cash = 100; A.debt = 0; A.ins = [false, false, false]; go(a); A.at = 0; T.ev[1] = ["BIGCOST", "TEST", { m: -2500 }]; roll(1); eq(A.cash, 1600, "auto loan"); eq(A.debt, 4000, "debt");
  go(a); U[0].click("m:paper"); U[0].click("m:debt"); U[0].click("rp:500"); eq(A.debt, 3500, "repay 500"); eq(A.cash, 1100, "repay 500"); U[0].click("rp:0"); eq(A.debt, 2400, "repay all the cash"); eq(A.cash, 0, "repay all the cash");
  A.dream = -1; A.cash = 1000; A.mate = false; A.kids = 0; A.units = [0, 0]; A.land = [0, 0, 0, 0]; A.tr = []; eq(X.worth(T, A), 1000 - 2880, "debt with interest");
  // 不動産: 2 軒目から家賃が入る。売り買い
  A.debt = 0; A.cash = 9000; T.mk.land = 100; go(a); U[0].click("m:paper"); U[0].click("m:land"); lookLife(S, T, "p0"); U[0].click("lb:0"); U[0].click("lb:0"); eq(A.land[0], 2, "houses"); eq(A.cash, 7000, "bought two flats");
  if (U[0].can("lb:3")) throw new Error("mansion without money"); U[0].click("lb:3"); eq(A.land[3], 0, "mansion without money"); U[0].click("ls:0"); eq(A.land[0], 1, "sold"); eq(A.cash, 7900, "sale price"); A.land = [2, 0, 0, 1]; A.side = 1;
  // 1 ターンに 1 回だけの行動
  go(a); A.cash = 9000; A.st = [40, 40, 40]; U[0].click("m:self"); U[0].click("tr:0"); eq(A.st[0], 48, "study"); eq(A.cash, 8900, "study fee"); U[0].click("tr:1"); eq(A.st[1], 40, "second training");
  U[0].click("m:"); U[0].click("m:job"); lookLife(S, T, "p0"); X.tabs.forEach((t, i) => { U[0].click("jt:" + i); t[1].forEach((j) => { U[0].click("j:" + j); S.adv(200); lookLife(S, T, "p0"); }); }); U[0].click("jt:1"); U[0].click("j:8"); lookLife(S, T, "p0"); RM.random = () => 0; U[0].click("hunt"); RM.random = rnd; eq(A.job, 8, "new job"); U[0].click("j:9"); if (U[0].can("hunt")) throw new Error("second job hunt"); U[0].click("m:");
  A.did.job = false; const st = X.chance(A, 9); A.st = [95, 95, 95]; if (X.chance(A, 9) <= st + 0.2) throw new Error("stats do not help"); A.st = [40, 40, 40];
  // 毎ターンの収入: 家賃と副業
  go(c); D.bot = false; D.pid = "zz"; T.sub = "done"; const c0 = A.cash; D.bot = true; D.pid = null; let g = 0; while (T.turn !== a && g++ < 3000) { if (T.turn === b) { B.timeouts = 0; T.deadline = 0; } S.adv(100); } if (A.cash <= c0) throw new Error("no rent or side job income " + [c0, A.cash]);
  // 昇進: 同じ仕事を続けると Lv3 で 1.5 倍
  A.job = 1; A.lv = 1; A.exp = 0; for (let k = 0; k < 12 && A.lv < 3; k++) { go(b, "done"); U[1].click("end"); g = 0; while (T.turn !== a && g++ < 3000) S.adv(100); } eq(A.lv, 3, "promotion"); A.mate = false; go(a); A.at = 1; A.cash = 0; A.debt = 0; T.mk.eco = 0; roll(1); eq(A.cash, 900, "Lv3 pay 400 x1.5 x1.5");
  // 分かれ道: 3 つから自由に選べる
  [[0, 29], [1, 65], [2, 75]].forEach(([w, to]) => { go(a); A.at = 27; roll(3); eq(A.at, 28, "stopped at the fork"); lookLife(S, T, "p0"); U[0].click("a:" + w); U[0].click("ok"); go(a); T.ev[to] = ["EMPTY", "NOTHING", {}]; roll(1); eq(A.at, to, "way " + w); });
  lifeFreedom(S, T, X, U[0], { A, B, D, a, b, c }, go, roll, RM, eq);
  // ほかの人の番には何もできない
  go(b); const c1 = JSON.stringify([A.cash, A.units]); ["spin", "end", "buy:0:0", "tr:0", "a:0", "lb:0"].forEach((id) => X.press("p0", id)); eq(T.sub, "free", "off turn"); eq(JSON.stringify([A.cash, A.units]), c1, "off turn trade");
  // マスを押すと説明が出る
  go(a); U[0].point(C[2].u, C[2].v); eq(X.ui.p0.info, 2, "cell info"); S.adv(200); lookLife(S, T, "p0"); U[0].point(C[2].u, C[2].v); eq(X.ui.p0.info, -1, "cell info closed");
  // ルーレットの盤を押しても回る
  go(a); A.at = 0; U[0].point(-1, -2); if (T.sub === "free") throw new Error("wheel click"); go(a);
  // 時間切れ: 自動で進む。3 回続くと Bot に交代
  go(b); const no = T.no; S.adv(46000 + 9000); if (T.no === no && T.sub === "free") throw new Error("life turn did not time out"); eq(B.timeouts, 1, "timeouts");
  // 操作で延ばせるのは、ターン制限の 2 倍まで
  go(a); T.lastEnd = now() + 5000; T.deadline = now() + 3000; for (let k = 0; k < 40 && T.sub === "free"; k++) { U[0].click(k % 2 ? "m:" : "m:self"); S.adv(200); } if (T.sub === "free") throw new Error("turn can be stretched for ever");
  // 退席: 1 回では立たない。Bot が引き継ぎ、別の人が途中から入れる
  go(a); U[0].click("leave"); if (!LF.isSeated("p0")) throw new Error("left with one click"); U[0].click("leave"); S.adv(300);
  if (LF.isSeated("p0") || !A.bot || S.opts.p0.gameCamera.mode !== "default" || X.ui.p0) throw new Error("life leave failed");
  const t1 = T.no; g = 0; while (T.no === t1 && g++ < 400) S.adv(100); if (T.no === t1) throw new Error("bot did not take over");
  S.join("p2", "Human2", [T.cx, T.oy + 1, T.cz - 15]); S.ctx.onPlayerChat("p2", "!lfsit"); S.adv(500); if (!LF.isSeated("p2") || !T.players.some((p) => p.pid === "p2")) throw new Error("could not join in the middle of life");
  // ゴール: 先着ボーナスと、借金の自動返済。人が全員ゴールしたら早送り
  const P2 = T.players.find((p) => p.pid === "p2"), i2 = T.players.indexOf(P2), u2 = lifeTools(S, T, "p2");
  go(i2); P2.at = 58; P2.cash = 500; P2.debt = 1000; T.goals = 0; roll(10, u2); eq(P2.at, 59, "goal"); eq(P2.goal, 1, "goal order"); eq(P2.cash, 500 + 3000 - 1200, "goal bonus - debt"); eq(P2.debt, 0, "debt cleared"); S.adv(200); lookLife(S, T, "p2");
  // 時間制限: 残りがなくなったら最終精算
  go(b); T.endAt = now() + 500; S.adv(1500); eq(T.phase, "over", "time limit"); lookLife(S, T, "p1");
  S.ctx.onPlayerChat("p1", "!lfsit"); S.adv(X.cfg.resultMs + 500); eq(T.phase, "lobby", "back to the lobby");
  // ほかの卓へ移ると席を立つ。最後の人がいなくなったら、全部片付ける
  S.ctx.sit("p2", 0, 0); S.adv(500); if (LF.isSeated("p2") || S.ctx.PL.p2.t !== 0) throw new Error("two seats at once");
  S.leave("p1"); S.adv(1000); if (T.phase !== "idle" || LF.meshCount() !== 2) throw new Error("life not cleaned " + T.phase + " " + LF.meshCount());
  // 盤のブロックは壊せない
  if (!LF.protects(T.bx + 5, T.oy, T.bz + 5) || LF.protects(T.bx + 60, T.oy, T.bz + 5)) throw new Error("life board protection");
  S.ctx.onPlayerChat("p0", "!life"); S.ctx.onPlayerChat("p0", "!lfstats"); if (!S.msgs.some((m) => /人生ゲーム 戦績/.test(m[1]))) throw new Error("no life stats");
  clean(S, "life cases");
}
// ほかの卓も同時に遊ばれているとき: 400 体を超えず、ボタンと車は欠けない
function lifeLoad(how) {
  const S = makeCtx(); S.adv(5000);
  const LF = S.ctx.LIFE, X = LF._test, T = X.tables[0], MO = S.ctx.MONO, M = MO._test(), CT = S.ctx.CATAN, K = CT._test.tables[0];
  let id = 0; const join = (name, pos) => { const p = "q" + id++; S.join(p, name + id, pos); return p; };
  const auto = () => S.ctx.TABLES.forEach((t) => { if (t.match) t.match.players.forEach((q) => (q.auto = true)); });
  const cards = (n) => { for (let t = 0; t < n; t++) { for (let k = 0; k < 4; k++) S.ctx.sit(join("C", [0.5, 5, 4]), t, k); S.ctx.TABLES[t].opt = null; S.ctx.startMatch(S.ctx.TABLES[t], t ? "uno" : "daifugo"); } auto(); };
  const life = () => { const L = (how === "crowd" ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]).map(() => { const p = join("L", [T.cx, T.oy + 1, T.cz - 15]); S.ctx.onPlayerChat(p, "!lfsit"); return p; }); auto(); S.adv(1500); if (how !== "crowd") X.press(L[0], "o:bots:3"); S.ctx.onPlayerChat(L[0], "!lfstart"); return L; };
  let L = [];
  if (how === "late" || how === "crowd") L = life(); else { cards(how === "cards" ? 2 : 1); if (how !== "cards") { const q = [0, 1].map(() => { const p = join("K", [K.cx, K.oy + 1, K.cz - 8]); S.ctx.onPlayerChat(p, "!ctsit"); return p; }); S.adv(1500); auto(); S.ctx.onPlayerChat(q[0], "!ctstart"); } S.adv(2000); L = life(); }
  let wait = 0; while (T.phase === "lobby" && wait++ < 60) { auto(); S.adv(2000); K.players.forEach((q) => (q.timeouts = 0)); S.ctx.onPlayerChat(L[0], "!lfstart"); }
  if (T.phase !== "play") throw new Error("life not started under load " + how + " " + S.meshes.size + " life " + LF.meshCount());
  let max = 0, g = 0, waits = 0, spare = 0;
  while (T.phase === "play" && g++ < 420) {
    if (how === "late" && g === 40) { cards(2); S.adv(4000); }
    S.adv(400); auto(); max = Math.max(max, S.meshes.size);
    if (S.meshes.size > 400) throw new Error("over 400");
    K.players.forEach((q) => (q.timeouts = 0)); if (K.phase === "play" && g % 5 === 0) K.deadline = 0;
    const p = T.players[T.turn]; if (T.phase === "play" && p && !p.bot) { p.timeouts = 0; if (g % 4 === 0) T.deadline = 0; else if (lifeFree(T) && X.ui[p.pid] && !X.ui[p.pid].mode) X.press(p.pid, pick(["m:paper", "m:job", "m:self", "m:side", "m:life", "m:meet", "m:shop"])); }
    if (g % 10 || T.phase !== "play") continue;
    S.adv(600); if (T.phase !== "play") break;
    const probe = () => {
      L.forEach((pid) => { const u = X.ui[pid]; if (!u) throw new Error("no life ui"); const miss = (u.miss || []).length, side = (S.opts[pid].customButtons || []).length; if (miss) { spare++; if (!side) throw new Error("no spare button on the life table"); } if (!miss && g % 50 === 0) lookLife(S, T, pid); });
      T.players.forEach((P, i) => { const q = T.cars["c" + i]; if (!T.dirty && (!q || q.ids.some((x) => x === null))) throw new Error("life car missing " + i + " " + S.meshes.size + " lod " + T.lod); });
    };
    try { probe(); } catch (e) { if (S.meshes.size < 380) throw e; waits++; for (let k = 0; k < 8; k++) { auto(); S.adv(500); } if (T.phase !== "play") break; probe(); }
    checkLife(S, T, L);
  }
  if (waits > 4) throw new Error("life often incomplete under load x" + waits);
  clean(S, "life load");
  return "max " + max + ", lod " + T.lod + ", life " + LF.meshCount() + ", turns " + T.no + ", waited " + wait * 2 + " s, spare " + spare + ", late " + waits;
}
// でたらめな操作・途中退出・再参加・リセットを混ぜても、こわれないこと
function lifeChaos(steps) {
  const S = makeCtx(); S.adv(5000);
  const LF = S.ctx.LIFE, X = LF._test, T = X.tables[0], all = ["p0", "p1", "p2", "p3", "p4", "p5", "p6"], online = new Set(all), at = [T.cx, T.oy + 1, T.cz - 15], chat = (p, m) => S.ctx.onPlayerChat(p, m);
  const ODD = "ok spin end start a:0 a:9 a:-1 a:x buy:0:2 buy:9:0 buy:0:9 sell:1:2 sell:x:y lb:3 lb:9 ls:0 in:0 in:9 rp:0 rp:-5 rp:x pc:9 so:9 so:x sg sx br li:9 li:x vs:9 vs:-1 du:9 du:0 bet:-500 bet:x open exam jt:9 jt:x m:meet m:life m:shop j:99 j:3 hunt tr:0 tr:9 side m:paper m:zzz m: o:bots:9 o:time:99 o:zz:1 zz leave help".split(" ").concat("");
  all.forEach((p, i) => S.join(p, "N" + i, at)); S.adv(600);
  let key = "", since = 0;
  for (let i = 0; i < steps; i++) {
    const play = T.phase === "play", r = Math.random();
    T.players.forEach((p) => { if (Math.random() < 0.9) p.timeouts = 0; });
    if (play && Math.random() < 0.05) pick(T.players).cash += 3000;
    const pid = (play && Math.random() < 0.6 && T.players[T.turn].pid) || pick(all);
    if (!online.has(pid)) { if (r < 0.2) { S.join(pid, "N" + pid[1], at); online.add(pid); } }
    else if (!LF.isSeated(pid)) { if (r < 0.25) pick([() => chat(pid, "!lfsit"), () => S.ctx.onPlayerClick(pid, false, T.bx + 4, T.oy, T.bz + 4, "", null), () => S.ctx.onPlayerPressedButton(pid, "lf_join")])(); }
    else if (r < 0.004) chat(pid, "!lfstand");
    else if (r < 0.007) { S.ctx.onPlayerLeave(pid); S.players.delete(pid); online.delete(pid); }
    else if (r < 0.011) chat(pid, pick(["!lfreset", "!lfstart", "!lfsit", "!lfstart", "!lfstart"]));
    else { const Z = (X.ui[pid] ? X.ui[pid].zones : []).filter((z) => z.hit !== "leave" || Math.random() < 0.05), on = Z.filter((z) => !z.off), z = on.length && Math.random() < 0.9 ? pick(on) : Z.length ? pick(Z) : null; if (Math.random() < 0.06) X.press(pid, pick(ODD)); else if (z) X.press(pid, z.hit); }
    S.adv(pick([50, 150, 150, 300, 300, 600]));
    const hs = T.seats.filter(Boolean), now = S.ctx.Date.now(), bad = (m) => { throw new Error("life chaos: " + m + " " + [T.phase, T.sub, T.no]); };
    if (new Set(hs.map((q) => q.pid)).size !== hs.length) bad("same person on two seats");
    if (T.phase !== "over" && (T.phase === "idle") !== !hs.length) bad("phase with " + hs.length + " seated");
    if (hs.length && T.phase === "lobby" && !hs.some((q) => q.pid === T.host)) bad("host not seated");
    if (T.phase === "play") {
      hs.forEach((q) => { if (T.players.filter((p) => p.pid === q.pid && !p.bot).length !== 1) bad("seated but not playing"); });
      T.players.forEach((p) => { if (!p.bot && !hs.some((q) => q.pid === p.pid)) bad("playing but not seated"); });
      const k = [T.no, T.sub].join(); if (k !== key) { key = k; since = now; } else if (now - since > 120000) bad("stuck");
    } else since = now;
    if (i % 10 === 0 && T.phase !== "idle") checkLife(S, T, hs.map((q) => q.pid));
    for (const p of all) if (!LF.isSeated(p) && X.ui[p]) bad("buttons left behind");
  }
  for (const p of online) { S.ctx.onPlayerLeave(p); S.players.delete(p); }
  S.adv(3000);
  if (T.phase !== "idle" || LF.meshCount() !== 2) throw new Error("life not cleaned up " + T.phase + " " + LF.meshCount());
  clean(S, "life chaos");
}
if (want("life")) {
  const log = {}, r = []; for (let i = 0; i < Math.max(2, Math.floor(N / 8)); i++) r.push(runLife(i, 1 + (i % 6), log));
  console.log("life OK x" + r.length, "max meshes " + Math.max(...r.map((x) => x.maxM)) + ", views " + catanSum(r.map((x) => x.looks)) + ", turns " + r.map((x) => x.turns).join(" "), JSON.stringify(log));
}
if (want("life_case")) { lifeCases(); console.log("life cases OK"); }
if (want("life_chaos")) { const n = Math.max(2, Math.floor(N / 2)); for (let i = 0; i < n; i++) lifeChaos(1200); console.log("life chaos OK x" + n); }
if (want("life_load")) for (const how of process.env.HOW ? [process.env.HOW] : ["cards", "catan", "late", "crowd"]) console.log("life under load (" + how + ") OK", lifeLoad(how));
// 見える範囲: 座っている人には自分の卓のメッシュだけ、立っている人には入口の案内だけ
function runSight(all) {
  const S = makeCtx(), X = S.ctx; S.adv(4000);
  X.CFG.render.showOthers = all;
  const CT = X.CATAN, MO = X.MONO, BG = X.BG, T = CT._test.tables[0], M = MO._test(), LF = X.LIFE, L = LF._test.tables[0], on = { c0: () => X.PL.c0.t === 0, c1: () => X.PL.c1.t === 1, b0: () => BG.isSeated("b0"), m0: () => MO.isSeated("m0"), k0: () => CT.isSeated("k0"), l0: () => LF.isSeated("l0") };
  const own = { c0: "card0", c1: "card1", b0: "bg", m0: "mono", k0: "catan", l0: "life" }, kind = (id) => (X.MESH[id] ? "card" + X.MESH[id].t : CT.owns(id) ? "catan" : LF.owns(id) ? "life" : MO.owns(id) ? "mono" : BG.owns(id) ? "bg" : "ring");
  const text = (id) => (((S.meshes.get(id).set || {}).nameTagInfo || {}).content || []).map((c) => c.str).join("");
  const SIGNS = /^[1-6] |番席|オセロ \/ 将棋 \/ チェス|ここに座って遊ぶ|クリックして座る|クリックか Z キー|クリックで参加|クリックして参加|カタン卓|人生ゲーム卓|満席です|モノポリー|もうすぐ|満席/;
  const pos = { c0: [0.5, 5, 4], c1: [0.5, 5, 4], b0: [42, 5, 14], m0: [M.ox + 6, M.oy + 1, M.oz - 3], k0: [T.cx, T.oy + 1, T.cz - 8], l0: [L.cx, L.oy + 1, L.cz - 15], s0: [0.5, 5, 0], s1: [M.ox + 6, M.oy + 1, M.oz - 3] };
  for (const p in pos) S.join(p, "N" + p, pos[p]);
  let n = 0;
  const check = (when) => {
    for (const p in pos) {
      const list = [...S.meshes.keys()].filter((id) => seen(S, p, id) && kind(id) !== "ring"), by = {};
      list.forEach((id) => (by[kind(id)] = (by[kind(id)] || 0) + 1));
      if (on[p] && on[p]()) { for (const k in by) if (k !== own[p]) throw new Error(when + ": " + p + " sees " + k + " x" + by[k]); if (!by[own[p]]) throw new Error(when + ": " + p + " cannot see its own table"); }
      else if (all) { if (list.length < 60) throw new Error(when + ": standing player sees only " + list.length); }
      else {
        if (list.length > 34) throw new Error(when + ": standing player sees " + JSON.stringify(by));
        list.forEach((id) => { const t = text(id); if (t && !SIGNS.test(t)) throw new Error(when + ": standing player sees " + kind(id) + " " + t); if (X.MESH[id] && (X.MESH[id].type !== "seat" || X.TABLES[X.MESH[id].t].match)) throw new Error(when + ": standing player sees a card mesh"); });
      }
      n++;
    }
    // 途中で入ってきた人は、最初の表示の更新より前でも、何も見えない
    S.join("new", "New", [0.5, 5, 0]); for (const id of S.meshes.keys()) if (seen(S, "new", id) && kind(id) !== "ring") throw new Error(when + ": new player sees " + kind(id));
    X.onPlayerLeave("new"); S.players.delete("new");
    // 右の表示は 1 つの卓だけが書く
    for (const p in pos) { const o = [BG, MO, CT, LF].filter((g) => g.ownsHud(p)).length; if (o > 1) throw new Error(when + ": two games write the side text of " + p); }
  };
  S.adv(2500); check("empty");
  // 立っている人は、案内のある盤を左クリックしても座れる
  X.sit("c0", 0, 0); X.sit("c1", 1, 0);
  X.onPlayerClick("k0", false, T.bx + 4, T.oy, T.bz + 4, "", null);
  X.onPlayerClick("m0", false, M.ox + 9, M.oy, M.oz + 9, "", null);
  X.onPlayerClick("l0", false, L.bx + 9, L.oy, L.bz + 9, "", null);
  X.onPlayerChat("b0", "!bgsit");
  for (const p in on) if (!on[p]()) throw new Error("not seated " + p);
  S.adv(1500); check("lobby");
  [0, 1].forEach((i) => { X.TABLES[i].opt = null; X.startMatch(X.TABLES[i], i ? "daifugo" : "uno"); });
  S.msgs.length = 0;
  X.onPlayerChat("m0", "!mostart"); X.onPlayerChat("k0", "!ctstart"); X.onPlayerChat("l0", "!lfstart"); X.onPlayerChat("b0", "!othello"); X.onPlayerChat("b0", "!cpu");
  for (let i = 0; i < 90; i++) {
    S.adv(700); check("play " + i);
    if (T.phase === "play") { T.players.forEach((q) => (q.timeouts = 0)); if (i % 3 === 0) T.deadline = 0; }
    if (L.phase === "play") { L.players.forEach((q) => (q.timeouts = 0)); if (i % 3 === 0) L.deadline = 0; }
  }
  // カタンの知らせは、ほかの卓に座っている人には流れない
  S.players.get("s0").pos = pos.k0; S.players.get("m0").pos = pos.k0; S.players.get("s1").pos = pos.k0; S.adv(300); S.msgs.length = 0; X.onPlayerChat("s1", "!ctsit"); if (!CT.isSeated("s1")) throw new Error("cannot take over a bot"); X.onPlayerChat("s1", "!ctstand");
  const got = (p) => S.msgs.some((m) => m[0] === p && m[1].indexOf("[" + CT._test.cfg.title + "]") === 0);
  if (T.phase === "play" && (!got("k0") || !got("s0") || (on.m0() && got("m0")))) throw new Error("catan chat " + [got("k0"), got("s0"), got("m0")]);
  // 席を立つと、すぐに案内だけに戻る
  X.onPlayerChat("k0", "!ctstand"); X.onPlayerChat("l0", "!lfstand"); X.onPlayerChat("m0", "!mostand"); X.onPlayerChat("b0", "!bgstand"); X.leaveSeat("c1", true);
  S.adv(1500); check("after standing up");
  clean(S, "sight");
  return n;
}
if (want("sight")) console.log("sight OK (" + [false, true].map(runSight).join(" + ") + " views)");
// 日本語の人と英語の人が同じ卓で遊ぶ: 名札・右の表示・案内・チャット・メニューが、それぞれの言葉で出る。途中で切り替えてもすぐ変わる
function runLang(game) {
  const S = makeCtx(), X = S.ctx; S.adv(4000);
  const C0 = X.CATAN._test.tables[0], M = X.MONO._test(), B0 = X.BG._test.TABLES[0], L0 = X.LIFE._test.tables[0], card = "daifugo uno oldmaid doubt".split(" ").indexOf(game) >= 0;
  const at = card ? [0.5, 5, 4] : game === "catan" ? [C0.cx, C0.oy + 1, C0.cz - 8] : game === "life" ? [L0.cx, L0.oy + 1, L0.cz - 15] : game === "estate" ? [M.ox + 6, M.oy + 1, M.oz - 3] : [B0.ox + 4.5, B0.oy + 1, B0.oz - 2];
  const lang = {}, chat = (p, m) => X.onPlayerChat(p, m), OK = /言語|日本語/g, hasJa = (t) => JA.test(String(t).replace(OK, "")), strs = (v) => (typeof v === "string" ? [v] : v && typeof v === "object" ? [].concat(...Object.values(v).map(strs)) : []);
  let tags = 0, ja = 0;
  const check = (when) => {
    for (let i = 0; i < 40 && X.SYNC.length; i++) S.adv(50);
    for (const p of S.players.keys()) {
      for (const [id, m] of S.meshes) {
        const v = m.per && p in m.per ? m.per[p] : (m.set || {}).nameTagInfo, r = X.TAGS[id], own = r && r.p[p] && r.p[p].nameTagInfo, src = own || (r && r.nameTagInfo), t = v && v.content ? v.content.map((q) => q.str).join("") : "";
        if (!v || !seen(S, p, id)) continue;
        tags++;
        if (lang[p] && hasJa(t)) throw new Error(`${game} ${when}: ${p} (English) sees "${t}"`);
        if (!lang[p] && src && src.content && src.content.map((q) => q.str).join("") !== t) throw new Error(`${game} ${when}: ${p} (Japanese) sees "${t}"`);
      }
      const o = strs(S.opts[p] || {}).concat(S.msgs.filter((m) => m[0] === p).map((m) => m[1]), strs(Object.keys(S.shop.items).filter((k) => k.indexOf(p + "|") === 0).map((k) => S.shop.items[k])));
      if (lang[p]) { const x = o.find(hasJa); if (x) throw new Error(`${game} ${when}: ${p} (English) reads "${x}"`); } else if (o.some(hasJa)) ja++;
    }
    for (const id in X.TAGS) if (!S.meshes.has(id)) throw new Error(`${game} ${when}: tag of a deleted mesh`);
    S.msgs.length = 0;
  };
  const turn = (p, en) => { chat(p, en ? "!en" : "!ja"); lang[p] = en; S.msgs.length = 0; S.shop.items = {}; X.onPlayerToggledShopMenu(p, true); };
  ["p0", "p1"].forEach((p, i) => { S.join(p, "Human" + i, at); lang[p] = false; });
  S.adv(1600); turn("p1", true); S.adv(1000); check("before");
  if (S.pdb["p1|cl_lang"] !== "en") throw new Error("language not saved");
  for (const p of ["p0", "p1"]) { chat(p, card ? "!sit 1" : game === "catan" ? "!ctsit" : game === "life" ? "!lfsit" : game === "estate" ? "!mosit" : "!bgsit"); S.adv(500); }
  S.adv(1500); check("seated");
  if (card) { X.TABLES[0].opt = null; X.startMatch(X.TABLES[0], game); } else chat("p0", game === "catan" ? "!ctstart" : game === "life" ? "!lfstart" : game === "estate" ? "!mostart" : "!" + game);
  if (game === "othello" || game === "shogi" || game === "chess") chat("p1", "!" + game);
  const T = card ? X.TABLES[0] : game === "catan" ? C0 : game === "life" ? L0 : game === "estate" ? M : B0, on = () => (card ? !!T.match : T.phase === "play");
  S.adv(600); if (!on()) throw new Error(game + " did not start");
  const go = (n) => { for (let i = 0; i < n; i++) { S.adv(500); if ((game === "catan" || game === "life" || game === "estate") && T.phase === "play") { T.players.forEach((q) => (q.timeouts = 0)); if (i % 4 === 0) T.deadline = 0; } } };
  for (let k = 0; k < 8; k++) { go(12); check("play " + k); }
  turn("p1", false); turn("p0", true); S.adv(1000); check("swapped"); go(12); check("after the swap");
  turn("p1", true); S.adv(1000); check("both English"); go(12); check("both English, later");
  // 英語を保存してある人が途中で来る。日本語の人も来る
  S.pdb["p2|cl_lang"] = "en"; lang.p2 = true; lang.p3 = false; S.join("p2", "Human2", at); S.join("p3", "Human3", at); S.adv(1500); S.msgs.length = 0; check("joined"); go(12); check("joined, later");
  turn("p0", false); turn("p1", false); X.onPlayerLeave("p2"); S.players.delete("p2"); delete lang.p2; go(8); check("back to Japanese");
  if (!ja) throw new Error(game + ": nothing in Japanese for the Japanese players");
  ["p0", "p1", "p3"].forEach((p) => { X.onPlayerLeave(p); S.players.delete(p); }); S.adv(3000);
  if (Object.keys(X.LANG).length) throw new Error("language of a player who left");
  clean(S, "lang " + game);
  return tags;
}
if (want("lang")) { const G = (process.env.HOW || "daifugo,uno,oldmaid,doubt,othello,shogi,chess,estate,catan,life").split(","); console.log("lang OK", G.map((g) => g + " " + runLang(g)).join(", ") + " tags"); }
module.exports = { makeCtx, monoTools, labelsOf, over };
