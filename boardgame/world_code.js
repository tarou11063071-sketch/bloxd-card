// =====================================================================
//  Bloxd.io 2人用ボードゲーム卓（オセロ / 将棋）  World Code
//  F8 で World Code を開き、このファイルの中身をすべて貼り付けてください。
// =====================================================================

// ---------------------------------------------------------------------
// 1. 設定（ここだけ書き換えれば卓の追加・調整ができます）
// ---------------------------------------------------------------------
var CFG = {
  // 卓の一覧。origin = 盤面（9x9）の左下隅ブロックの座標 [x, y, z]
  //   盤面は x: origin.x ～ +8, z: origin.z ～ +8, 高さ y = origin.y に作られます。
  //   卓の周囲（x: -3～+11, z: -3～+11）は空けておいてください。
  //   seats を省略すると座席は自動配置（先手 = z の小さい側、後手 = z の大きい側）。
  boardTables: [
    { id: "A", origin: [0, 5, 0] },
    { id: "B", origin: [20, 5, 0] },
    // { id: "C", origin: [40, 5, 0], seats: [[44.5, 5, -2.5], [44.5, 5, 11.5]] },
  ],

  turnTimeMs: 45000,     // 1手の持ち時間
  maxTimeouts: 2,        // 時間切れがこの回数に達したら負け（それまではCPUが代わりに指す）
  waitCpuMs: 15000,      // 1人でゲームを選んだとき、相手を待つ時間（過ぎたらCPU対戦）
  cpuDelayMs: 900,       // CPU が指すまでの待ち時間
  promoteAskMs: 12000,   // 「成る/成らない」の回答待ち（過ぎたら成る）
  leaveMode: "cpu",      // 対局中の退出: "cpu" = CPUが引き継ぐ / "resign" = 投了扱い
  awayDist: 18,          // 卓の中心からこの距離より離れると離席扱い
  awayGraceMs: 10000,    // 離れてから離席になるまでの猶予
  viewDist: 20,          // 右側に盤面テキスト（観戦表示）が出る距離
  clickReach: 24,        // 遠くからマスを指せる距離（視線と盤面の交点で判定）
  resultShowMs: 8000,    // 終局後、盤面を残しておく時間
  shogiMaxPly: 400,      // 将棋がこの手数に達したら引き分け
  defaultGame: "othello",// CPUボタンを先に押したときのゲーム

  shogiMeshPieces: true, // 将棋の駒を3Dメッシュ＋名札（漢字）で表示。false ならブロックのみ
  buttonLabels: true,    // ボタンの上に名札メッシュを出す
  maxMeshes: 360,        // このスクリプトが作るメッシュの上限（Bloxd全体の上限は400）
  meshYOffset: 0.2,

  reward: { winHuman: 30, winCpu: 10, draw: 5, lose: 2 }, // コイン報酬

  // ブロック名は候補を左から順に試し、存在する最初のものを使います
  blocks: {
    frame:     ["Dark Oak Planks", "Spruce Planks", "Brown Concrete", "Stone Bricks"],
    stand:     ["Spruce Planks", "Brown Concrete", "Stone Bricks"],
    othelloA:  ["Green Concrete", "Lime Concrete", "Grass Block"],
    othelloB:  ["Green Wool", "Lime Concrete", "Green Concrete", "Grass Block"],
    shogiA:    ["Birch Planks", "Maple Planks", "Oak Planks", "Yellow Concrete", "Dirt"],
    shogiB:    ["Oak Planks", "Jungle Planks", "Orange Concrete", "Dirt"],
    hint:      ["Yellow Concrete", "Block of Gold"],
    sel:       ["Light Blue Concrete", "Cyan Concrete", "Blue Concrete"],
    last:      ["Orange Concrete", "Red Concrete"],
    black:     ["Black Concrete", "Black Wool", "Blue Concrete"],
    white:     ["White Concrete", "White Wool", "Red Concrete"],
    senteP:    ["White Concrete", "White Wool", "Red Concrete"],
    senteProm: ["Yellow Concrete", "Block of Gold"],
    goteP:     ["Black Concrete", "Black Wool", "Blue Concrete"],
    goteProm:  ["Purple Concrete", "Magenta Concrete", "Red Concrete"],
    // ボタン: 着席/退席, オセロ, 将棋, CPU対戦, 投了
    btn0: ["White Concrete", "White Wool", "Stone Bricks"],
    btn1: ["Lime Concrete", "Green Concrete"],
    btn2: ["Orange Concrete", "Block of Gold"],
    btn3: ["Light Blue Concrete", "Blue Concrete"],
    btn4: ["Red Concrete"],
  },
};

var BTN_LABELS = ["着席 / 退席", "オセロ", "将棋", "CPU対戦", "投了"];

// ---------------------------------------------------------------------
// 2. 共通ユーティリティ
// ---------------------------------------------------------------------
var B = {}; // 解決済みブロック名
function resolveBlocks() {
  for (var key in CFG.blocks) {
    var list = CFG.blocks[key], pick = list[list.length - 1];
    for (var i = 0; i < list.length; i++) {
      var ok = false;
      try { ok = api.blockNameToBlockId(list[i], true) != null; } catch (e) { ok = false; }
      if (ok) { pick = list[i]; break; }
    }
    B[key] = pick;
  }
}

function now() { try { return api.now(); } catch (e) { return Date.now(); } }
function msg(pid, text, color) { try { api.sendMessage(pid, text, { color: color || "#e0e0e0" }); } catch (e) {} }
function pname(pid) { try { return api.getEntityName(pid) || "Player"; } catch (e) { return "Player"; } }
function ppos(pid) { try { return api.getPosition(pid); } catch (e) { return null; } }
function dist2(a, b) { var dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; return dx * dx + dy * dy + dz * dz; }
function randPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function dbAdd(pid, key, n) {
  try {
    var v = api.getPlayerDbValue(pid, key);
    v = (typeof v === "number" ? v : parseInt(v || "0", 10) || 0) + n;
    api.setPlayerDbValue(pid, key, v);
    return v;
  } catch (e) { return null; }
}
function dbGet(pid, key) {
  try { var v = api.getPlayerDbValue(pid, key); return typeof v === "number" ? v : parseInt(v || "0", 10) || 0; } catch (e) { return 0; }
}

// メッシュ管理（作成数を数え、上限を超えないようにする）
var MESH_COUNT = 0;
var MESH_HIT = {}; // eid -> { T, hit }
function mkMesh(block, size, label, prompt, pos) {
  if (MESH_COUNT >= CFG.maxMeshes) return null;
  var id = null;
  try { id = api.attemptCreateMeshEntity("BloxdBlock", { blockName: block, size: size }, label); } catch (e) { id = null; }
  if (id === null || id === undefined) return null;
  MESH_COUNT++;
  try {
    api.setPosition(id, pos[0], pos[1], pos[2]);
    api.setTargetedPlayerSettingForEveryone(id, "canAttack", false, true);
    api.setTargetedPlayerSettingForEveryone(id, "interactable", true, true);
    api.setTargetedPlayerSettingForEveryone(id, "interactionPrompt", prompt || label, true);
  } catch (e) {}
  return id;
}
function delMesh(id) {
  if (id === null || id === undefined) return;
  try { api.deleteMeshEntity(id); } catch (e) {}
  delete MESH_HIT[id];
  MESH_COUNT = Math.max(0, MESH_COUNT - 1);
}

// ---------------------------------------------------------------------
// 3. ゲームロジック: オセロ
// ---------------------------------------------------------------------
var OT_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
function otFlips(b, idx, side) {
  if (b[idx] !== 0) return [];
  var me = side + 1, op = 2 - side, r0 = (idx / 8) | 0, c0 = idx % 8, all = [];
  for (var d = 0; d < 8; d++) {
    var r = r0 + OT_DIRS[d][0], c = c0 + OT_DIRS[d][1], line = [];
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === op) { line.push(r * 8 + c); r += OT_DIRS[d][0]; c += OT_DIRS[d][1]; }
    if (line.length && r >= 0 && r < 8 && c >= 0 && c < 8 && b[r * 8 + c] === me) all = all.concat(line);
  }
  return all;
}
function otLegal(b, side) {
  var out = [];
  for (var i = 0; i < 64; i++) if (b[i] === 0 && otFlips(b, i, side).length) out.push(i);
  return out;
}
function otCount(b) { var n = [0, 0]; for (var i = 0; i < 64; i++) if (b[i]) n[b[i] - 1]++; return n; }
function otName(idx) { return "abcdefgh"[idx % 8] + (((idx / 8) | 0) + 1); }

var OTHELLO = {
  id: "othello", name: "オセロ", N: 8, sideNames: ["黒", "白"], usesHands: false,
  init: function () {
    var b = []; for (var i = 0; i < 64; i++) b.push(0);
    b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2; // d4 白, e4 黒, d5 黒, e5 白
    return { b: b, turn: 0, over: false };
  },
  turn: function (st) { return st.turn; },
  onTurn: function (T, isHuman) {
    T.sel = null; T.hints = {};
    if (isHuman) { var l = otLegal(T.st.b, T.st.turn); for (var i = 0; i < l.length; i++) T.hints[l[i]] = true; }
  },
  click: function (T, side, hit) {
    if (hit.t !== "sq") return { err: "盤面のマスを選んでください" };
    var idx = hit.r * 8 + hit.c;
    if (!otFlips(T.st.b, idx, side).length) return { err: "そこには置けません（黄色のマスに置けます）" };
    return { move: idx };
  },
  apply: function (st, idx) {
    var side = st.turn, f = otFlips(st.b, idx, side), notes = [];
    st.b[idx] = side + 1;
    for (var i = 0; i < f.length; i++) st.b[f[i]] = side + 1;
    var nx = 1 - side;
    if (otLegal(st.b, nx).length) st.turn = nx;
    else if (otLegal(st.b, side).length) notes.push(this.sideNames[nx] + "は置ける場所がないのでパスです");
    else st.over = true;
    return { text: this.sideNames[side] + " " + otName(idx) + "（" + f.length + "枚返し）", notes: notes };
  },
  result: function (st) {
    if (!st.over) return null;
    var n = otCount(st.b), w = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : -1;
    return { winner: w, text: "黒 " + n[0] + " - 白 " + n[1] };
  },
  cpu: function (st, side) {
    var l = otLegal(st.b, side); if (!l.length) return null;
    var best = [], bs = -1e9;
    for (var i = 0; i < l.length; i++) {
      var idx = l[i], r = (idx / 8) | 0, c = idx % 8, s = otFlips(st.b, idx, side).length + Math.random() * 0.5;
      var edgeR = r === 0 || r === 7, edgeC = c === 0 || c === 7;
      if (edgeR && edgeC) s += 100;                       // 角
      else if (edgeR || edgeC) s += 8;                    // 辺
      var nr = r <= 1 ? 0 : r >= 6 ? 7 : -1, nc = c <= 1 ? 0 : c >= 6 ? 7 : -1;
      if (nr >= 0 && nc >= 0 && st.b[nr * 8 + nc] === 0 && !(edgeR && edgeC)) s -= (r !== nr && c !== nc) ? 40 : 15; // 角の隣は避ける
      if (s > bs) { bs = s; best = [idx]; } else if (s === bs) best.push(idx);
    }
    return randPick(best);
  },
  draw: function (T, D) {
    var st = T.st;
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var i = r * 8 + c;
      D.tile(r, c, T.hints[i] ? B.hint : ((r + c) % 2 ? B.othelloA : B.othelloB));
      D.piece(r, c, st.b[i] ? { block: st.b[i] === 1 ? B.black : B.white } : null);
    }
  },
  text: function (T, viewSide) {
    var st = T.st, out = [], n = otCount(st.b), flip = viewSide === 1;
    out.push({ str: "黒(●) " + n[0] + "  -  白(○) " + n[1] + "\n", style: { color: "#ffffff", fontWeight: "700" } });
    out.push({ str: "　" + (flip ? "ｈｇｆｅｄｃｂａ" : "ａｂｃｄｅｆｇｈ") + "\n", style: { color: "#9e9e9e" } });
    for (var vr = 0; vr < 8; vr++) {
      var r = flip ? 7 - vr : vr;
      out.push({ str: "１２３４５６７８"[r], style: { color: "#9e9e9e" } });
      for (var vc = 0; vc < 8; vc++) {
        var c = flip ? 7 - vc : vc, i = r * 8 + c, v = st.b[i];
        var ch = v === 1 ? "●" : v === 2 ? "○" : T.hints[i] ? "＋" : "・";
        var col = i === T.last ? "#ffb74d" : v ? "#ffffff" : T.hints[i] ? "#ffee58" : "#757575";
        out.push({ str: ch, style: { color: col } });
      }
      out.push({ str: "\n" });
    }
    return out;
  },
};

// ---------------------------------------------------------------------
// 4. ゲームロジック: 将棋
//    盤: idx = r*9 + c。r=0 が後手の一段目側、r=8 が先手の一段目側。
//    side 0 = 先手（r が減る方向が前）, side 1 = 後手
// ---------------------------------------------------------------------
var SG_HAND = ["R", "B", "G", "S", "N", "L", "P"];
var SG_N1 = { K: "玉", R: "飛", B: "角", G: "金", S: "銀", N: "桂", L: "香", P: "歩" };
var SG_LONG = { K: "玉将", R: "飛車", B: "角行", G: "金将", S: "銀将", N: "桂馬", L: "香車", P: "歩兵" };
var SG_P1 = { R: "龍", B: "馬", S: "全", N: "圭", L: "杏", P: "と" };
var SG_PL = { R: "龍", B: "馬", S: "成銀", N: "成桂", L: "成香", P: "と" };
var SG_VAL = { K: 1000, R: 10, B: 8, G: 6, S: 5, N: 4, L: 3, P: 1 };
var SG_PVAL = { R: 13, B: 11, S: 6, N: 6, L: 6, P: 6 };
var ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var GOLD = [[1, 0], [1, -1], [1, 1], [0, -1], [0, 1], [-1, 0]];
var SG_STEP = { K: ORTH.concat(DIAG), G: GOLD, S: [[1, 0], [1, -1], [1, 1], [-1, -1], [-1, 1]], N: [[2, -1], [2, 1]], P: [[1, 0]] };
var SG_SLIDE = { R: ORTH, B: DIAG, L: [[1, 0]] };
var KANJI_NUM = "一二三四五六七八九";

function sgVal(p) { return p.p ? SG_PVAL[p.k] : SG_VAL[p.k]; }
function sgChar(p) { return p.p ? SG_P1[p.k] : (p.k === "K" && p.s === 1 ? "王" : SG_N1[p.k]); }
function sgLabel(p) { return p.p ? SG_PL[p.k] : (p.k === "K" && p.s === 1 ? "王" : SG_N1[p.k]); }
function sgLongName(p) { return p.p ? SG_PL[p.k] : (p.k === "K" && p.s === 1 ? "王将" : SG_LONG[p.k]); }
function sgInZone(side, r) { return side === 0 ? r <= 2 : r >= 6; }
function sgDead(k, side, r) { var d = side === 0 ? r : 8 - r; return ((k === "P" || k === "L") && d < 1) || (k === "N" && d < 2); }

// idx の駒が利いているマス。withOwn=true なら味方の駒がいるマス（ひも）も含める
function sgTargets(b, idx, withOwn) {
  var p = b[idx], r = (idx / 9) | 0, c = idx % 9, f = p.s === 0 ? -1 : 1, out = [], steps, slides, i, d, rr, cc, q;
  if (p.p && (p.k === "S" || p.k === "N" || p.k === "L" || p.k === "P")) { steps = GOLD; slides = []; }
  else {
    steps = SG_STEP[p.k] || []; slides = SG_SLIDE[p.k] || [];
    if (p.p && p.k === "R") steps = DIAG;
    if (p.p && p.k === "B") steps = ORTH;
  }
  for (i = 0; i < steps.length; i++) {
    d = steps[i]; rr = r + f * d[0]; cc = c + d[1];
    if (rr < 0 || rr > 8 || cc < 0 || cc > 8) continue;
    q = b[rr * 9 + cc];
    if (!q || q.s !== p.s || withOwn) out.push(rr * 9 + cc);
  }
  for (i = 0; i < slides.length; i++) {
    d = slides[i]; rr = r + f * d[0]; cc = c + d[1];
    while (rr >= 0 && rr <= 8 && cc >= 0 && cc <= 8) {
      q = b[rr * 9 + cc];
      if (!q) { out.push(rr * 9 + cc); }
      else { if (q.s !== p.s || withOwn) out.push(rr * 9 + cc); break; }
      rr += f * d[0]; cc += d[1];
    }
  }
  return out;
}
function sgAttacked(b, idx, bySide) {
  for (var i = 0; i < 81; i++) {
    var p = b[i];
    if (p && p.s === bySide && sgTargets(b, i, true).indexOf(idx) >= 0) return true;
  }
  return false;
}
// 0 = 成れない, 1 = 成るか選べる, 2 = 強制成り
function sgPromo(b, from, to) {
  var p = b[from];
  if (p.p || p.k === "K" || p.k === "G") return 0;
  var fr = (from / 9) | 0, tr = (to / 9) | 0;
  if (!sgInZone(p.s, fr) && !sgInZone(p.s, tr)) return 0;
  return sgDead(p.k, p.s, tr) ? 2 : 1;
}
function sgDropOk(b, k, side, to) {
  if (b[to]) return false;
  var r = (to / 9) | 0, c = to % 9;
  if (sgDead(k, side, r)) return false;              // 行き所のない駒打ち
  if (k === "P") {                                   // 二歩
    for (var rr = 0; rr < 9; rr++) { var q = b[rr * 9 + c]; if (q && q.s === side && q.k === "P" && !q.p) return false; }
  }
  return true;
}
function sgMoves(st, side) {
  var b = st.b, out = [], i, j, t, ps;
  for (i = 0; i < 81; i++) {
    if (!b[i] || b[i].s !== side) continue;
    t = sgTargets(b, i, false);
    for (j = 0; j < t.length; j++) {
      ps = sgPromo(b, i, t[j]);
      if (ps >= 1) out.push({ from: i, to: t[j], promo: true });
      if (ps <= 1) out.push({ from: i, to: t[j], promo: false });
    }
  }
  for (j = 0; j < SG_HAND.length; j++) {
    var k = SG_HAND[j];
    if (!st.hand[side][k]) continue;
    for (i = 0; i < 81; i++) if (sgDropOk(b, k, side, i)) out.push({ drop: k, to: i });
  }
  return out;
}
function sgClone(st) {
  var h = [{}, {}];
  for (var s = 0; s < 2; s++) for (var k in st.hand[s]) h[s][k] = st.hand[s][k];
  return { b: st.b.slice(), hand: h, turn: st.turn, winner: st.winner, ply: st.ply };
}
function sgSq(idx) { return (9 - (idx % 9)) + KANJI_NUM[(idx / 9) | 0]; }

var SHOGI = {
  id: "shogi", name: "将棋", N: 9, sideNames: ["先手", "後手"], usesHands: true,
  init: function () {
    var b = [], i, back = ["L", "N", "S", "G", "K", "G", "S", "N", "L"];
    for (i = 0; i < 81; i++) b.push(null);
    for (i = 0; i < 9; i++) {
      b[0 * 9 + i] = { s: 1, k: back[i], p: false };
      b[8 * 9 + i] = { s: 0, k: back[i], p: false };
      b[2 * 9 + i] = { s: 1, k: "P", p: false };
      b[6 * 9 + i] = { s: 0, k: "P", p: false };
    }
    b[1 * 9 + 1] = { s: 1, k: "R", p: false }; b[1 * 9 + 7] = { s: 1, k: "B", p: false }; // 後手 8二飛 2二角
    b[7 * 9 + 1] = { s: 0, k: "B", p: false }; b[7 * 9 + 7] = { s: 0, k: "R", p: false }; // 先手 8八角 2八飛
    var hand = [{}, {}];
    for (i = 0; i < SG_HAND.length; i++) { hand[0][SG_HAND[i]] = 0; hand[1][SG_HAND[i]] = 0; }
    return { b: b, hand: hand, turn: 0, winner: null, ply: 0 };
  },
  turn: function (st) { return st.turn; },
  onTurn: function (T) { T.sel = null; T.hints = {}; },
  click: function (T, side, hit) {
    var st = T.st, b = st.b, i, t;
    if (hit.t === "hand") {
      if (hit.s !== side) return { err: "相手の駒台です" };
      var k = SG_HAND[hit.i];
      if (!st.hand[side][k]) return { err: "その駒は持っていません" };
      T.sel = { drop: k }; T.hints = {};
      for (i = 0; i < 81; i++) if (sgDropOk(b, k, side, i)) T.hints[i] = true;
      return {};
    }
    if (hit.t !== "sq") return {};
    var idx = hit.r * 9 + hit.c, p = b[idx];
    if (T.sel && T.hints[idx]) {
      if (T.sel.drop) return { move: { drop: T.sel.drop, to: idx } };
      var ps = sgPromo(b, T.sel.from, idx);
      if (ps === 2) return { move: { from: T.sel.from, to: idx, promo: true } };
      if (ps === 1) return {
        title: SG_LONG[b[T.sel.from].k] + "を成りますか？（承認=成る / 拒否=成らない）",
        choices: [{ move: { from: T.sel.from, to: idx, promo: true } }, { move: { from: T.sel.from, to: idx, promo: false } }],
      };
      return { move: { from: T.sel.from, to: idx, promo: false } };
    }
    if (p && p.s === side) {
      T.sel = { from: idx }; T.hints = {};
      t = sgTargets(b, idx, false);
      for (i = 0; i < t.length; i++) T.hints[t[i]] = true;
      if (!t.length) return { err: "その駒は動かせません" };
      return {};
    }
    T.sel = null; T.hints = {};
    return {};
  },
  apply: function (st, mv) {
    var side = st.turn, mark = side === 0 ? "▲" : "△", text;
    if (mv.drop) {
      st.b[mv.to] = { s: side, k: mv.drop, p: false };
      st.hand[side][mv.drop]--;
      text = mark + sgSq(mv.to) + SG_N1[mv.drop] + "打";
    } else {
      var p = st.b[mv.from], cap = st.b[mv.to], ps = sgPromo(st.b, mv.from, mv.to);
      if (cap) { if (cap.k === "K") st.winner = side; else st.hand[side][cap.k]++; }
      st.b[mv.to] = { s: side, k: p.k, p: p.p || !!mv.promo };
      st.b[mv.from] = null;
      text = mark + sgSq(mv.to) + sgLabel(p) + (ps === 1 ? (mv.promo ? "成" : "不成") : "") + (cap ? "（" + sgLongName(cap) + "を取る）" : "");
    }
    st.turn = 1 - side; st.ply++;
    return { text: text, notes: [] };
  },
  result: function (st) {
    if (st.winner !== null) return { winner: st.winner, text: this.sideNames[st.winner] + "が玉を取りました" };
    if (st.ply >= CFG.shogiMaxPly) return { winner: -1, text: CFG.shogiMaxPly + "手に達したため" };
    return null;
  },
  // 指した後の通知（王手）
  notice: function (st) {
    for (var i = 0; i < 81; i++) {
      var q = st.b[i];
      if (q && q.k === "K" && q.s === st.turn && sgAttacked(st.b, i, 1 - st.turn)) return "王手";
    }
    return null;
  },
  // 玉を取れる手 > 価値の高い駒を取る手 > その他。取られる場所・玉が取られる手は避ける
  cpu: function (st, side) {
    var moves = sgMoves(st, side);
    if (!moves.length) return null;
    var drops = [], normal = [], i;
    for (i = 0; i < moves.length; i++) (moves[i].drop ? drops : normal).push(moves[i]);
    while (drops.length > 50) drops.splice(Math.floor(Math.random() * drops.length), 1); // 計算量を抑える
    var cand = normal.concat(drops), best = null, bs = -1e9, op = 1 - side;
    for (i = 0; i < cand.length; i++) {
      var mv = cand[i], cap = mv.drop ? null : st.b[mv.to];
      if (cap && cap.k === "K") return mv;
      var s2 = sgClone(st);
      this.apply(s2, mv);
      var moved = s2.b[mv.to], s = Math.random() * 2;
      if (cap) s += sgVal(cap) * 10;
      if (!mv.drop && mv.promo) s += (SG_PVAL[moved.k] - SG_VAL[moved.k]) * 5;
      if (mv.drop) s -= 3;
      // 自玉が取られないか
      var kIdx = -1, oIdx = -1;
      for (var j = 0; j < 81; j++) {
        var q = s2.b[j];
        if (q && q.k === "K") { if (q.s === side) kIdx = j; else oIdx = j; }
      }
      if (kIdx >= 0 && sgAttacked(s2.b, kIdx, op)) s -= 5000;
      // 動かした駒が取られないか
      if (sgAttacked(s2.b, mv.to, op)) s -= sgVal(moved) * (sgAttacked(s2.b, mv.to, side) ? 6 : 9);
      // 王手
      if (oIdx >= 0 && sgAttacked(s2.b, oIdx, side)) s += 4;
      if (s > bs) { bs = s; best = mv; }
    }
    return best;
  },
  draw: function (T, D) {
    var st = T.st, side = st.turn, r, c, i, p;
    for (r = 0; r < 9; r++) for (c = 0; c < 9; c++) {
      i = r * 9 + c; p = st.b[i];
      var tile = (r + c) % 2 ? B.shogiA : B.shogiB;
      if (T.last && T.last.to === i) tile = B.last;
      if (T.hints[i]) tile = B.hint;
      if (T.sel && T.sel.from === i) tile = B.sel;
      D.tile(r, c, tile);
      D.piece(r, c, p ? {
        mesh: CFG.shogiMeshPieces,
        block: p.s === 0 ? (p.p ? B.senteProm : B.senteP) : (p.p ? B.goteProm : B.goteP),
        label: (p.s === 0 ? "▲" : "△") + sgLabel(p),
        prompt: (p.s === 0 ? "先手の" : "後手の") + sgLongName(p),
      } : null);
    }
    for (var s = 0; s < 2; s++) for (i = 0; i < SG_HAND.length; i++) {
      var k = SG_HAND[i], n = st.hand[s][k];
      D.handTile(s, i, (T.sel && T.sel.drop === k && side === s) ? B.sel : B.stand);
      D.hand(s, i, n ? {
        mesh: CFG.shogiMeshPieces,
        block: s === 0 ? B.senteP : B.goteP,
        label: (s === 0 ? "▲" : "△") + SG_N1[k] + (n > 1 ? " x" + n : ""),
        prompt: (s === 0 ? "先手の持ち駒 " : "後手の持ち駒 ") + SG_LONG[k] + " x" + n,
      } : null);
    }
  },
  text: function (T, viewSide) {
    var st = T.st, out = [], flip = viewSide === 1, me = flip ? 1 : 0;
    function handLine(s) {
      var t = (s === 0 ? "▲先手 持ち駒: " : "△後手 持ち駒: "), any = false;
      for (var i = 0; i < SG_HAND.length; i++) {
        var n = st.hand[s][SG_HAND[i]];
        if (n) { t += SG_N1[SG_HAND[i]] + (n > 1 ? n : "") + " "; any = true; }
      }
      return { str: t + (any ? "" : "なし") + "\n", style: { color: s === 0 ? "#ffffff" : "#ff8a80" } };
    }
    out.push(handLine(1 - me));
    var files = flip ? "１２３４５６７８９" : "９８７６５４３２１";
    out.push({ str: files + "\n", style: { color: "#9e9e9e" } });
    for (var vr = 0; vr < 9; vr++) {
      var r = flip ? 8 - vr : vr;
      for (var vc = 0; vc < 9; vc++) {
        var c = flip ? 8 - vc : vc, i = r * 9 + c, p = st.b[i];
        var col = p ? (p.s === 0 ? "#ffffff" : "#ff8a80") : (T.hints[i] ? "#ffee58" : "#757575");
        if (T.last && T.last.to === i) col = "#ffb74d";
        out.push({ str: p ? sgChar(p) : (T.hints[i] ? "＋" : "・"), style: { color: col } });
      }
      out.push({ str: KANJI_NUM[r] + "\n", style: { color: "#9e9e9e" } });
    }
    out.push(handLine(me));
    out.push({ str: "白字=先手 赤字=後手 / 全=成銀 圭=成桂 杏=成香\n", style: { color: "#9e9e9e", fontSize: "11px" } });
    return out;
  },
};

// 将来のゲーム（チェス、四目並べ等）はここに同じ形のオブジェクトを追加するだけで卓から選べます
var BOARD_GAMES = { othello: OTHELLO, shogi: SHOGI };

// ---------------------------------------------------------------------
// 5. 卓（テーブル）管理: 生成・描画・座席・ターン・タイマー・勝敗
// ---------------------------------------------------------------------
var TABLES = [];
var READY = false;

function initTables() {
  resolveBlocks();
  for (var i = 0; i < CFG.boardTables.length; i++) {
    var d = CFG.boardTables[i], o = d.origin;
    TABLES.push({
      id: d.id || String(i + 1), ox: o[0], oy: o[1], oz: o[2],
      seatPos: d.seats || [[o[0] + 4.5, o[1], o[2] - 2.5], [o[0] + 4.5, o[1], o[2] + 11.5]],
      center: [o[0] + 4.5, o[1], o[2] + 4.5],
      seats: [null, null], host: null, gameId: null, st: null, phase: "idle",
      sel: null, hints: {}, last: null, pending: null,
      turnEnd: 0, cpuAt: 0, waitUntil: 0, endAt: 0, timeouts: [0, 0], away: [0, 0],
      bc: {}, slots: {}, labels: [], built: false,
    });
  }
  READY = true;
}

function setB(T, x, y, z, name) {
  var k = x + "," + y + "," + z;
  if (T.bc[k] === name) return;
  try { api.setBlock(x, y, z, name); T.bc[k] = name; } catch (e) {}
}

function gameOf(T) { return T.gameId ? BOARD_GAMES[T.gameId] : null; }
function boardN(T) { var G = gameOf(T); return G && T.st ? G.N : 9; }
function cellXZ(T, r, c) { var N = boardN(T); return [T.ox + c, T.oz + (N - 1 - r)]; }
function handPos(T, s, i) { return s === 0 ? [T.ox + 10, T.oz + i] : [T.ox - 2, T.oz + 8 - i]; }
function btnPos(T, s, i) { return s === 0 ? [T.ox + 2 + i, T.oz - 1] : [T.ox + 6 - i, T.oz + 9]; }

// 卓のブロックを生成（チャンク読み込み後に1回）
function buildTable(T) {
  var b;
  try { b = api.getBlock(T.ox, T.oy, T.oz); } catch (e) { return; }
  if (b === "Unloaded") return;
  var x, z, y;
  for (x = T.ox - 2; x <= T.ox + 10; x++) for (z = T.oz - 1; z <= T.oz + 9; z++) {
    for (y = T.oy + 1; y <= T.oy + 3; y++) setB(T, x, y, z, "Air");
    var onBoard = x >= T.ox && x <= T.ox + 8 && z >= T.oz && z <= T.oz + 8;
    var onFrame = x >= T.ox - 1 && x <= T.ox + 9;
    if (!onBoard && onFrame) setB(T, x, T.oy, z, B.frame);
    else if (!onBoard) setB(T, x, T.oy, z, "Air");
  }
  for (var s = 0; s < 2; s++) for (var i = 0; i < 7; i++) { var hp = handPos(T, s, i); setB(T, hp[0], T.oy, hp[1], B.stand); }
  for (s = 0; s < 2; s++) for (i = 0; i < 5; i++) {
    var bp = btnPos(T, s, i);
    setB(T, bp[0], T.oy, bp[1], B["btn" + i]);
    if (CFG.buttonLabels) {
      var id = mkMesh(B["btn" + i], 0.3, BTN_LABELS[i], BTN_LABELS[i] + "（" + (s === 0 ? "先手席" : "後手席") + "）", [bp[0] + 0.5, T.oy + 1 + CFG.meshYOffset, bp[1] + 0.5]);
      if (id !== null) { MESH_HIT[id] = { T: T, hit: { t: "btn", s: s, i: i } }; T.labels.push(id); }
    }
  }
  T.built = true;
  render(T);
}

// 盤面駒の差分描画（ブロック or メッシュ）
function putSlot(T, key, pos, spec, hit) {
  var sig = spec ? (spec.mesh ? "m|" : "b|") + spec.block + "|" + (spec.label || "") : "";
  var cur = T.slots[key];
  if (cur && cur.sig === sig) return;
  if (cur && cur.eid !== null) delMesh(cur.eid);
  delete T.slots[key];
  if (!spec) { setB(T, pos[0], pos[1], pos[2], "Air"); return; }
  if (spec.mesh) {
    var id = mkMesh(spec.block, [0.8, 0.35, 0.8], spec.label, spec.prompt, [pos[0] + 0.5, pos[1] + CFG.meshYOffset, pos[2] + 0.5]);
    if (id !== null) {
      setB(T, pos[0], pos[1], pos[2], "Air");
      MESH_HIT[id] = { T: T, hit: hit };
      T.slots[key] = { sig: sig, eid: id };
      return;
    }
  }
  setB(T, pos[0], pos[1], pos[2], spec.block); // メッシュ不可時はブロックで代用
  T.slots[key] = { sig: sig, eid: null };
}
function clearSlots(T) {
  for (var k in T.slots) {
    var s = T.slots[k];
    if (s && s.eid !== null) delMesh(s.eid);
  }
  T.slots = {};
  for (var x = T.ox - 2; x <= T.ox + 10; x++) for (var z = T.oz; z <= T.oz + 8; z++) setB(T, x, T.oy + 1, z, "Air");
}
// 盤の土台を塗る（9x9 のうち使わない部分は枠色）
function paintBase(T) {
  var G = gameOf(T), N = G && T.st ? G.N : 9;
  for (var x = T.ox; x <= T.ox + 8; x++) for (var z = T.oz; z <= T.oz + 8; z++) {
    if (x - T.ox >= N || z - T.oz >= N) setB(T, x, T.oy, z, B.frame);
  }
  for (var s = 0; s < 2; s++) for (var i = 0; i < 7; i++) {
    var hp = handPos(T, s, i);
    setB(T, hp[0], T.oy, hp[1], G && T.st && G.usesHands ? B.stand : B.frame);
  }
}
function render(T) {
  if (!T.built) return;
  var G = gameOf(T);
  if (!G || !T.st) {
    for (var r = 0; r < 9; r++) for (var c = 0; c < 9; c++) setB(T, T.ox + c, T.oy, T.oz + r, (r + c) % 2 ? B.shogiA : B.shogiB);
    return;
  }
  var D = {
    tile: function (r, c, name) { var p = cellXZ(T, r, c); setB(T, p[0], T.oy, p[1], name); },
    piece: function (r, c, spec) { var p = cellXZ(T, r, c); putSlot(T, "p" + r + "," + c, [p[0], T.oy + 1, p[1]], spec, { t: "sq", r: r, c: c }); },
    hand: function (s, i, spec) { var p = handPos(T, s, i); putSlot(T, "h" + s + "," + i, [p[0], T.oy + 1, p[1]], spec, { t: "hand", s: s, i: i }); },
    handTile: function (s, i, name) { var p = handPos(T, s, i); setB(T, p[0], T.oy, p[1], name); },
  };
  G.draw(T, D);
}

// 座標 → 卓の要素
function hitAt(T, x, y, z) {
  if (!T.built || (y !== T.oy && y !== T.oy + 1)) return null;
  var N = boardN(T), c = x - T.ox, rr = z - T.oz;
  if (c >= 0 && c < N && rr >= 0 && rr < N) return { t: "sq", r: N - 1 - rr, c: c };
  if (x === T.ox + 10 && rr >= 0 && rr < 7) return { t: "hand", s: 0, i: rr };
  if (x === T.ox - 2 && 8 - rr >= 0 && 8 - rr < 7) return { t: "hand", s: 1, i: 8 - rr };
  if (rr === -1 && c - 2 >= 0 && c - 2 < 5) return { t: "btn", s: 0, i: c - 2 };
  if (rr === 9 && 6 - c >= 0 && 6 - c < 5) return { t: "btn", s: 1, i: 6 - c };
  return null;
}
// 視線と盤面の高さの平面の交点で判定（手が届かない距離でも指せる）
function rayHit(pid) {
  var f;
  try { f = api.getPlayerFacingInfo(pid); } catch (e) { return null; }
  if (!f || !f.camPos || !f.dir || f.dir[1] > -0.02) return null;
  var best = null;
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i], t = (T.oy + 1 - f.camPos[1]) / f.dir[1];
    if (t <= 0 || t > CFG.clickReach) continue;
    var h = hitAt(T, Math.floor(f.camPos[0] + f.dir[0] * t), T.oy, Math.floor(f.camPos[2] + f.dir[2] * t));
    if (h && (!best || t < best.t)) best = { T: T, hit: h, t: t };
  }
  return best;
}
function inTableArea(T, x, y, z) {
  return x >= T.ox - 3 && x <= T.ox + 11 && z >= T.oz - 2 && z <= T.oz + 10 && y >= T.oy - 1 && y <= T.oy + 3;
}

// 卓まわりの人に通知
function viewersOf(T) {
  var ids = api.getPlayerIds(), out = [], d2 = CFG.viewDist * CFG.viewDist;
  for (var i = 0; i < ids.length; i++) {
    var p = ppos(ids[i]);
    if (seatIndex(T, ids[i]) >= 0 || (p && dist2(p, T.center) <= d2)) out.push(ids[i]);
  }
  return out;
}
function sayT(T, text, color) {
  var v = viewersOf(T);
  for (var i = 0; i < v.length; i++) msg(v[i], "[卓" + T.id + "] " + text, color);
}

function seatIndex(T, pid) {
  for (var s = 0; s < 2; s++) if (T.seats[s] && T.seats[s].pid === pid) return s;
  return -1;
}
function findSeat(pid) {
  for (var i = 0; i < TABLES.length; i++) { var s = seatIndex(TABLES[i], pid); if (s >= 0) return { T: TABLES[i], s: s }; }
  return null;
}
function nearestTable(pid, maxDist) {
  var p = ppos(pid); if (!p) return null;
  var best = null, bd = maxDist * maxDist;
  for (var i = 0; i < TABLES.length; i++) {
    var d = dist2(p, TABLES[i].center);
    if (TABLES[i].built && d <= bd) { bd = d; best = TABLES[i]; }
  }
  return best;
}
function humans(T) { var n = 0; for (var s = 0; s < 2; s++) if (T.seats[s] && !T.seats[s].cpu) n++; return n; }
function seatName(T, s) {
  var st = T.seats[s];
  return st ? (st.cpu ? "CPU" : st.name) : "空席";
}
function sideLabel(T, s) { var G = gameOf(T); return G ? G.sideNames[s] : (s === 0 ? "先手" : "後手"); }
function fixHost(T) {
  if (T.host !== null && seatIndex(T, T.host) >= 0) return;
  T.host = null;
  for (var s = 0; s < 2; s++) if (T.seats[s] && !T.seats[s].cpu) { T.host = T.seats[s].pid; return; }
}

function sit(pid, T, s) {
  var cur = findSeat(pid);
  if (cur && cur.T === T && cur.s === s) { msg(pid, "すでにこの席に座っています"); return; }
  var seat = T.seats[s];
  if (seat && !seat.cpu) { msg(pid, "その席は " + seat.name + " が使っています", "#ff8a80"); return; }
  if (T.phase === "over") { msg(pid, "結果表示中です。少し待ってから座ってください"); return; }
  if (cur) stand(pid, "席の移動");
  var takeover = seat && seat.cpu && T.phase === "play";
  T.seats[s] = { pid: pid, name: pname(pid) };
  T.timeouts[s] = 0; T.away[s] = 0;
  fixHost(T);
  var sp = T.seatPos[s];
  try { api.setPosition(pid, sp[0], sp[1], sp[2]); api.setCameraDirection(pid, [T.center[0] - sp[0], -6, T.center[2] - sp[2]]); } catch (e) {}
  if (takeover) {
    sayT(T, pname(pid) + " がCPUから " + sideLabel(T, s) + " を引き継ぎました", "#80cbc4");
    var G = gameOf(T); if (G.turn(T.st) === s) { G.onTurn(T, true); T.turnEnd = now() + CFG.turnTimeMs; render(T); }
    return;
  }
  sayT(T, pname(pid) + " が" + (s === 0 ? "先手席" : "後手席") + "に着席しました", "#80cbc4");
  if (T.phase === "wait" && humans(T) === 2) { startGame(T); return; }
  if (T.phase === "idle") {
    msg(pid, T.host === pid
      ? "あなたがホストです。枠のボタンでゲームを選んでください（緑=オセロ 橙=将棋 青=CPU対戦）。/othello /shogi /cpu でも可"
      : "ホストのゲーム選択を待っています", "#ffee58");
  }
}

function stand(pid, reason) {
  var f = findSeat(pid); if (!f) return;
  var T = f.T, s = f.s, name = T.seats[s].name;
  if (T.phase === "play") {
    if (CFG.leaveMode === "resign") {
      T.seats[s] = null; fixHost(T);
      finishGame(T, 1 - s, name + " が退席（" + reason + "）したため投了扱い");
      return;
    }
    T.seats[s] = { cpu: true, name: "CPU" };
    fixHost(T);
    if (humans(T) === 0) { sayT(T, "対局者がいなくなったため対局を中止しました"); resetTable(T); return; }
    sayT(T, name + " が退席（" + reason + "）。CPUが " + sideLabel(T, s) + " を引き継ぎます", "#ffcc80");
    if (T.pending && T.pending.side === s) resolvePending(T, 0);
    if (gameOf(T).turn(T.st) === s) { T.hints = {}; T.sel = null; T.cpuAt = now() + CFG.cpuDelayMs; render(T); }
    return;
  }
  T.seats[s] = null; fixHost(T);
  sayT(T, name + " が席を立ちました（" + reason + "）");
  if (T.phase === "wait" && humans(T) === 0) { T.phase = "idle"; T.gameId = null; }
}

function chooseGame(pid, gameId) {
  var f = findSeat(pid);
  if (!f) { msg(pid, "先に卓の着席ボタン（白）を押すか /sit で座ってください", "#ff8a80"); return; }
  var T = f.T;
  if (T.phase === "play" || T.phase === "over") { msg(pid, "対局中です"); return; }
  if (T.host !== pid && humans(T) === 2) { msg(pid, "ゲームはホスト（" + pname(T.host) + "）が選びます"); return; }
  T.gameId = gameId;
  if (humans(T) === 2) { startGame(T); return; }
  T.phase = "wait"; T.waitUntil = now() + CFG.waitCpuMs;
  sayT(T, BOARD_GAMES[gameId].name + " を選択。相手を待っています（" + Math.round(CFG.waitCpuMs / 1000) + "秒後にCPU対戦。CPUボタン/青 で今すぐ開始）", "#ffee58");
}
function cpuStart(pid) {
  var f = findSeat(pid);
  if (!f) { msg(pid, "先に着席してください", "#ff8a80"); return; }
  var T = f.T;
  if (T.phase === "play" || T.phase === "over") { msg(pid, "対局中です"); return; }
  if (humans(T) === 2) { msg(pid, "2人揃っているので対人戦になります。ゲームを選んでください"); return; }
  if (!T.gameId) T.gameId = CFG.defaultGame;
  startGame(T);
}
function resign(pid) {
  var f = findSeat(pid);
  if (!f || f.T.phase !== "play") { msg(pid, "対局中ではありません"); return; }
  finishGame(f.T, 1 - f.s, f.T.seats[f.s].name + " が投了しました");
}

function startGame(T) {
  var G = gameOf(T); if (!G) return;
  for (var s = 0; s < 2; s++) if (!T.seats[s]) T.seats[s] = { cpu: true, name: "CPU" };
  clearSlots(T);
  T.st = G.init(); T.phase = "play"; T.sel = null; T.hints = {}; T.last = null; T.pending = null;
  T.timeouts = [0, 0]; T.away = [0, 0];
  paintBase(T);
  sayT(T, G.name + " 開始  " + G.sideNames[0] + ": " + seatName(T, 0) + " / " + G.sideNames[1] + ": " + seatName(T, 1), "#a5d6a7");
  beginTurn(T);
}
function beginTurn(T) {
  var G = gameOf(T), s = G.turn(T.st), seat = T.seats[s];
  T.turnEnd = now() + CFG.turnTimeMs;
  G.onTurn(T, !seat.cpu);
  if (seat.cpu) T.cpuAt = now() + CFG.cpuDelayMs;
  else try { api.queueMiddleTextLower(seat.pid, "あなたの番です（" + G.sideNames[s] + "）", 1500); } catch (e) {}
  render(T);
}
function commit(T, mv) {
  var G = gameOf(T);
  var res = G.apply(T.st, mv);
  T.last = mv;
  T.sel = null; T.hints = {}; T.pending = null;
  sayT(T, res.text, "#e0e0e0");
  for (var i = 0; i < res.notes.length; i++) sayT(T, res.notes[i], "#ffcc80");
  var r = G.result(T.st);
  var nt = !r && G.notice ? G.notice(T.st) : null;
  if (nt) sayT(T, nt, "#ff8a80");
  if (r) { render(T); finishGame(T, r.winner, r.text); return; }
  beginTurn(T);
}
function finishGame(T, winner, reason) {
  var G = gameOf(T);
  T.phase = "over"; T.endAt = now() + CFG.resultShowMs; T.pending = null; T.hints = {}; T.sel = null;
  var head = winner < 0 ? "引き分け" : (G.sideNames[winner] + "（" + seatName(T, winner) + "）の勝ち");
  sayT(T, "終局: " + head + "  " + reason, "#ffd54f");
  for (var s = 0; s < 2; s++) {
    var seat = T.seats[s]; if (!seat || seat.cpu) continue;
    var opp = T.seats[1 - s], vsCpu = !opp || opp.cpu, coin;
    if (winner < 0) { dbAdd(seat.pid, "bg_draw", 1); coin = CFG.reward.draw; }
    else if (winner === s) { dbAdd(seat.pid, "bg_win", 1); dbAdd(seat.pid, "bg_win_" + G.id, 1); coin = vsCpu ? CFG.reward.winCpu : CFG.reward.winHuman; }
    else { dbAdd(seat.pid, "bg_lose", 1); coin = CFG.reward.lose; }
    var total = dbAdd(seat.pid, "bg_coin", coin);
    msg(seat.pid, "コイン +" + coin + "（所持 " + (total === null ? "?" : total) + "）", "#ffd54f");
    try { api.queueMiddleTextUpper(seat.pid, winner < 0 ? "引き分け" : winner === s ? "勝利" : "敗北", 2500); } catch (e) {}
  }
  render(T);
}
function resetTable(T) {
  clearSlots(T);
  T.st = null; T.gameId = null; T.phase = "idle"; T.sel = null; T.hints = {}; T.last = null; T.pending = null;
  for (var s = 0; s < 2; s++) if (T.seats[s] && T.seats[s].cpu) T.seats[s] = null;
  fixHost(T);
  paintBase(T);
  render(T);
  if (T.host !== null) msg(T.host, "[卓" + T.id + "] 次のゲームを選べます（緑=オセロ 橙=将棋 青=CPU対戦）", "#ffee58");
}

// 「成る / 成らない」などの選択
function askChoice(T, side, r) {
  var seat = T.seats[side];
  T.pending = { side: side, pid: seat.pid, choices: r.choices, until: now() + CFG.promoteAskMs, req: null };
  try { T.pending.req = api.addUiRequest(seat.pid, { type: "standard", title: r.title }, CFG.promoteAskMs); } catch (e) {}
  msg(seat.pid, r.title + "  /nari で成る、/narazu で成らない も使えます", "#ffee58");
}
function resolvePending(T, k) {
  var p = T.pending; if (!p) return;
  T.pending = null;
  if (p.req !== null) try { api.deleteUiRequest(p.pid, p.req); } catch (e) {}
  commit(T, p.choices[k].move);
}

// プレイヤーのクリック（右クリック / E / タップ）
var lastAct = {};
function handleHit(pid, T, hit) {
  if (hit.t === "btn") {
    if (hit.i === 0) { var f = findSeat(pid); if (f && f.T === T && f.s === hit.s) stand(pid, "退席ボタン"); else sit(pid, T, hit.s); }
    else if (hit.i === 1) chooseGame(pid, "othello");
    else if (hit.i === 2) chooseGame(pid, "shogi");
    else if (hit.i === 3) cpuStart(pid);
    else if (hit.i === 4) resign(pid);
    return;
  }
  if (T.phase !== "play") { msg(pid, "対局していません。枠の白ボタンで着席し、ゲームを選んでください"); return; }
  var s = seatIndex(T, pid);
  if (s < 0) { msg(pid, "観戦中です（着席すると対局できます）"); return; }
  var G = gameOf(T);
  if (G.turn(T.st) !== s) { msg(pid, "相手の番です"); return; }
  if (T.pending) { msg(pid, "成る / 成らない を選んでください（/nari /narazu）"); return; }
  var r = G.click(T, s, hit) || {};
  if (r.err) msg(pid, r.err, "#ff8a80");
  if (r.move !== undefined) { commit(T, r.move); return; }
  if (r.choices) { render(T); askChoice(T, s, r); return; }
  render(T);
}
function onInteract(pid, x, y, z, eid) {
  if (!READY) return;
  var t = now();
  if (lastAct[pid] && t - lastAct[pid] < 300) return; // 押しっぱなしの連打防止
  var found = null;
  if (eid !== null && eid !== undefined && MESH_HIT[eid]) found = MESH_HIT[eid];
  if (!found && x !== undefined && x !== null) {
    for (var i = 0; i < TABLES.length && !found; i++) { var h = hitAt(TABLES[i], x, y, z); if (h) found = { T: TABLES[i], hit: h }; }
  }
  if (!found) found = rayHit(pid);
  if (!found) return;
  lastAct[pid] = t;
  handleHit(pid, found.T, found.hit);
}

// 右側の観戦表示
var infoCache = {};
function buildInfo(T, pid) {
  var G = gameOf(T), out = [], s = seatIndex(T, pid);
  out.push({ str: "卓 " + T.id + "  " + (G ? G.name : "ゲーム未選択") + "\n", style: { color: "#ffd54f", fontWeight: "700", fontSize: "16px" } });
  out.push({ str: sideLabel(T, 0) + ": " + seatName(T, 0) + "\n" + sideLabel(T, 1) + ": " + seatName(T, 1) + "\n", style: { color: "#ffffff" } });
  var line = "";
  if (T.phase === "play") {
    var ts = G.turn(T.st), left = Math.max(0, Math.ceil((T.turnEnd - now()) / 1000));
    line = "手番: " + G.sideNames[ts] + "（" + seatName(T, ts) + "）" + (T.seats[ts].cpu ? "" : " 残り " + left + "秒");
  } else if (T.phase === "wait") line = "相手待ち: あと " + Math.max(0, Math.ceil((T.waitUntil - now()) / 1000)) + "秒でCPU対戦";
  else if (T.phase === "over") line = "終局";
  else line = "待機中（白ボタンで着席）";
  out.push({ str: line + (s >= 0 ? "  [あなた: " + sideLabel(T, s) + "]" : "  [観戦]") + "\n", style: { color: "#80cbc4" } });
  if (G && T.st) out = out.concat(G.text(T, s));
  out.push({ str: "マスを 右クリック / E / タップ で操作\n枠のボタン: 白=着席 緑=オセロ 橙=将棋 青=CPU 赤=投了\n/bg でヘルプ", style: { color: "#9e9e9e", fontSize: "11px" } });
  return out;
}
function updateInfo() {
  var ids = api.getPlayerIds();
  for (var i = 0; i < ids.length; i++) {
    var pid = ids[i], f = findSeat(pid), T = f ? f.T : nearestTable(pid, CFG.viewDist);
    var content = T ? buildInfo(T, pid) : "";
    var key = JSON.stringify(content);
    if (infoCache[pid] === key) continue;
    infoCache[pid] = key;
    try { api.setClientOption(pid, "RightInfoText", content); } catch (e) {}
  }
}

// 離席チェック
function checkAway(T, ms) {
  for (var s = 0; s < 2; s++) {
    var seat = T.seats[s];
    if (!seat || seat.cpu) { T.away[s] = 0; continue; }
    var p = ppos(seat.pid);
    if (p && dist2(p, T.center) > CFG.awayDist * CFG.awayDist) {
      T.away[s] += ms;
      if (T.away[s] >= CFG.awayGraceMs) { T.away[s] = 0; stand(seat.pid, "卓から離れた"); }
    } else T.away[s] = 0;
  }
}

function tableTick(T) {
  var t = now(), G = gameOf(T);
  if (T.phase === "wait" && t >= T.waitUntil) { sayT(T, "相手が来なかったのでCPU対戦を開始します"); startGame(T); return; }
  if (T.phase === "over" && t >= T.endAt) { resetTable(T); return; }
  if (T.phase !== "play") return;
  if (T.pending) { if (t >= T.pending.until) resolvePending(T, 0); return; }
  var s = G.turn(T.st), seat = T.seats[s];
  if (seat.cpu) {
    if (t < T.cpuAt) return;
    var mv = G.cpu(T.st, s);
    if (mv === null || mv === undefined) { finishGame(T, 1 - s, G.sideNames[s] + "に指せる手がありません"); return; }
    commit(T, mv);
    return;
  }
  if (t >= T.turnEnd) {
    T.timeouts[s]++;
    if (T.timeouts[s] >= CFG.maxTimeouts) { finishGame(T, 1 - s, seat.name + " の時間切れ負け"); return; }
    sayT(T, seat.name + " が時間切れ。CPUが代わりに指します（あと" + (CFG.maxTimeouts - T.timeouts[s]) + "回で負け）", "#ffcc80");
    var auto = G.cpu(T.st, s);
    if (auto === null || auto === undefined) { finishGame(T, 1 - s, G.sideNames[s] + "に指せる手がありません"); return; }
    commit(T, auto);
  }
}

// ---------------------------------------------------------------------
// 6. コマンド
// ---------------------------------------------------------------------
var HELP = [
  "--- ボードゲーム卓 ヘルプ ---",
  "着席: 卓の枠にある白ボタンを右クリック / E / タップ（手前の白=先手席、奥の白=後手席）",
  "ゲーム選択: 緑ボタン=オセロ、橙ボタン=将棋（ホストが選択）。1人なら待ち時間後にCPU対戦",
  "青ボタン=今すぐCPU対戦、赤ボタン=投了",
  "対局: 盤のマスを右クリック。遠くからでも視線の先のマスを選べます",
  "将棋: 自分の駒 -> 黄色のマス。持ち駒は駒台を選んでから打つ。成りは承認=成る/拒否=成らない",
  "コマンド: /sit [1|2]  /stand  /othello  /shogi  /cpu  /resign  /nari  /narazu  /stats  /bgreset",
];
playerCommand = function (pid, command) {
  if (!READY) return;
  var parts = String(command || "").replace(/^\//, "").trim().split(/\s+/), cmd = (parts[0] || "").toLowerCase();
  var f = findSeat(pid);
  switch (cmd) {
    case "bg": case "boardgame": for (var i = 0; i < HELP.length; i++) msg(pid, HELP[i], i ? "#e0e0e0" : "#ffd54f"); return true;
    case "sit": {
      var T = nearestTable(pid, 30);
      if (!T) { msg(pid, "近くに卓がありません"); return true; }
      var s = parts[1] === "2" ? 1 : parts[1] === "1" ? 0 : (!T.seats[0] || T.seats[0].cpu ? 0 : 1);
      sit(pid, T, s); return true;
    }
    case "stand": case "leave": if (f) stand(pid, "退席コマンド"); else msg(pid, "着席していません"); return true;
    case "othello": case "shogi":
      chooseGame(pid, cmd);
      if (parts[1] === "cpu") cpuStart(pid);
      return true;
    case "cpu": cpuStart(pid); return true;
    case "resign": resign(pid); return true;
    case "nari": case "narazu":
      if (f && f.T.pending && f.T.pending.side === f.s) resolvePending(f.T, cmd === "nari" ? 0 : 1);
      else msg(pid, "成りの選択待ちではありません");
      return true;
    case "stats":
      msg(pid, "戦績: 勝ち " + dbGet(pid, "bg_win") + " / 負け " + dbGet(pid, "bg_lose") + " / 引分 " + dbGet(pid, "bg_draw") +
        "（オセロ勝ち " + dbGet(pid, "bg_win_othello") + "、将棋勝ち " + dbGet(pid, "bg_win_shogi") + "）  コイン " + dbGet(pid, "bg_coin"), "#ffd54f");
      return true;
    case "bgreset": {
      var RT = f ? f.T : nearestTable(pid, 30);
      if (!RT) { msg(pid, "近くに卓がありません"); return true; }
      if (RT.phase === "play" && !f) { msg(pid, "対局中の卓は対局者しかリセットできません"); return true; }
      sayT(RT, pname(pid) + " が卓をリセットしました");
      resetTable(RT); return true;
    }
  }
  // それ以外のコマンドは何も返さない（ゲーム標準のコマンドを妨げない）
};

// ---------------------------------------------------------------------
// 7. コールバック
// ---------------------------------------------------------------------
var tickAcc = 0;
tick = function (ms) {
  if (!READY) initTables();
  tickAcc += ms;
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i];
    if (!T.built) { if (tickAcc >= 1000) buildTable(T); continue; }
    try { tableTick(T); } catch (e) { api.log("table " + T.id + " error: " + e); }
  }
  if (tickAcc >= 1000) {
    for (var j = 0; j < TABLES.length; j++) if (TABLES[j].built) checkAway(TABLES[j], tickAcc);
    updateInfo();
    tickAcc = 0;
  }
};

onPlayerAltAction = function (pid, x, y, z, block, targetEId) { onInteract(pid, x, y, z, targetEId); };

onPlayerAttemptChangeBlock = function (pid, x, y, z) {
  for (var i = 0; i < TABLES.length; i++) if (inTableArea(TABLES[i], x, y, z)) return "preventChange";
};

onUiRequestResponded = function (pid, id, response) {
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i];
    if (T.pending && T.pending.req === id && T.pending.pid === pid) { resolvePending(T, response ? 0 : 1); return; }
  }
};

onPlayerJoin = function (pid) {
  msg(pid, "ボードゲーム卓（オセロ / 将棋）があります。/bg でヘルプ", "#ffd54f");
};

onPlayerLeave = function (pid) {
  if (READY) stand(pid, "ログアウト");
  delete infoCache[pid]; delete lastAct[pid];
};
