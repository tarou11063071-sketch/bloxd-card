/* =========================================================================
 *  CARD LOUNGE  -  Bloxd.io World Code
 *  マルチテーブル・カードゲームラウンジ
 *    大富豪 (Daifugo) / ババ抜き (Old Maid) / UNO / ダウト (Doubt)
 *    1卓 1〜6人、足りない人数は CPU が自動補完
 *
 *  使い方: このファイル全体を World Code (F8) に貼り付けて保存する。
 *  設定は [1] CONFIG だけを編集すればよい。
 *
 *  セクション構成
 *    [1] CONFIG          テーブル座標・時間・Bot・報酬・表示の設定
 *    [2] UTIL            共通ユーティリティ（乱数・安全実行・メッセージ）
 *    [3] CARDS           デッキ生成・シャッフル・カード表示テキスト
 *    [4] STATE           プレイヤー / テーブルの実行時データ
 *    [5] STATS           戦績・コインの永続保存 (Player DB)
 *    [6] TABLE           着席・離席・観戦・投票
 *    [7] MATCH ENGINE    ターン進行・タイマー・Bot 制御・終了処理
 *    [8] GAME_HANDLERS   各ゲームのルールモジュール
 *    [9] RENDER          3D メッシュ・HUD・ボタン
 *    [10] INPUT          ボタン・右クリック・チャットコマンド
 *    [10.5] BOARD GAMES  2人用ボードゲーム卓（オセロ / 将棋）
 *    [11] CALLBACKS      Bloxd のコールバック登録
 * ========================================================================= */

/* =========================================================================
 * [1] CONFIG
 * ========================================================================= */
var CFG = {
  /* テーブル一覧。増減はこの配列を編集するだけでよい。
   *  center : [x, y, z]  卓面の中心。y は「カードを置く面の高さ」
   *           (例: 卓のブロックが y=5 にあるなら 6)
   *  radius : 卓面の半径（カードはこの範囲内に並ぶ）
   *  seatCount : 席数 1〜6（円周上に自動配置）
   *  seats  : 席の立ち位置を直接指定する場合 [[x,y,z], ...]（最大6、seatCountより優先）
   *  seatDist / floorY / angle0 : 自動配置時の 中心からの距離 / 足元の高さ / 開始角度(度) */
  tables: [
    { name: "テーブル1", center: [0.5, 6, 0.5], radius: 2.5, seatCount: 6 },
    { name: "テーブル2", center: [16.5, 6, 0.5], radius: 2.5, seatCount: 6 },
    { name: "テーブル3", center: [0.5, 6, 16.5], radius: 2.5, seatCount: 6 },
    { name: "テーブル4", center: [16.5, 6, 16.5], radius: 2.5, seatCount: 6 },
  ],

  /* テーブルの自動設置。中心の真下の地面を探し、その上に高さ1ブロックの円形テーブルを置く。
   * autoGround: true なら center の y は無視して地面の高さに合わせる（探索開始の目安にだけ使う） */
  tableBuild: {
    enabled: true,
    autoGround: true,
    felt: "Green Wool", // 卓面
    rim: "Maple Wood Planks", // 縁
    rimAccent: "Block of Gold", // 縁の飾り（8か所）。"" で無効
    carpet: "Red Carpet", // 卓のまわりに敷くじゅうたん（空気の所だけ）。"" で無効
    carpetWidth: 2, // じゅうたんの幅（ブロック）
  },

  // 着席中のカメラ（視点）固定。自分の席の後ろ上から卓の中央を見下ろす
  camera: {
    enabled: true,
    back: 0, // 卓の縁からどれだけ外側に置くか（ブロック）
    height: 2.9, // 卓面からの高さ（高いほど真上から見下ろす）
    lookIn: 1.0, // 注視点を中心から自分側へずらす量（マイナスで奥へ）
    fov: 58,
    lookYaw: 0, // マウスで左右に見回せる角度（0 で完全固定）
    lookPitch: 0, // 上下に見回せる角度
    blendMs: 600, // 切り替えのなめらかさ
  },

  // テーブルを囲む建物（ホール）。テーブルの位置から大きさを自動で決める
  hall: {
    enabled: true,
    margin: 5, // 一番外側のテーブル（じゅうたん含む）から壁までの距離
    height: 7, // 天井までの高さ
    perTick: 250, // 1 tick に処理するブロック数（重くならないように分けて建てる）
    floor: ["Pine Wood Planks", "Maple Wood Planks"], // 床（2色の市松模様）
    wallBase: "Stone Bricks", // 壁の下の段
    wall: "White Concrete", // 壁
    pillar: "Pine Log", // 柱
    window: "Glass",
    roof: "Cherry Wood Planks", // 天井
    lamp: "Dim Lamp On", // 天井の明かり
    path: "Red Carpet", // 入口から中央への通路
    shelf: "Bookshelf", // 壁ぎわの本棚
    centerpiece: "Block of Gold", // 中央の飾り
    lantern: "Lantern",
  },

  // B キーで開くメニュー（Bloxd のショップ画面を使う）
  menu: {
    enabled: true,
    images: { daifugo: "Block of Gold", oldmaid: "Book", uno: "Red Concrete", doubt: "Moonstone" },
    blurb: {
      daifugo: ["強いカードを出して手札を早く無くす", "8切り / 革命あり / 3〜6人"],
      oldmaid: ["となりの人からカードを引いてペアを捨てる", "最後にジョーカーを持っていたら負け / 2〜6人"],
      uno: ["同じ色か同じ数字を出していく", "残り1枚で UNO 宣言 / 2〜6人"],
      doubt: ["数字を宣言して裏向きで出す（うそもOK）", "うそだと思ったらダウト / 2〜6人"],
    },
  },

  timing: {
    voteSec: 40, // 投票時間（オーナーは「すぐ開始」で早められる）
    voteSettleSec: 8, // 全員投票後、最後の切り替えからこの秒数で確定
    turnSec: 30, // 1ターンの制限時間（オーナーが変更できる）
    doubtSec: 5, // ダウト宣言の受付時間
    unoGraceSec: 3, // 残り1枚になってから UNO 宣言できる猶予
    resultSec: 10, // 結果表示の時間
    restartSec: 10, // 結果表示のあと次の投票までの待ち
    afkTimeouts: 3, // 連続タイムアウトでCPUが代打ちする回数
  },

  games: {
    // 大富豪のローカルルール（ロビーオーナーが B メニューで変更できる）
    daifugo: {
      enabled: true, minPlayers: 3, jokers: 2, eightCut: true, revolution: true, jBack: false, shibari: false, spade3: false, fiveSkip: false,
      kaidan: false, sevenPass: false, tenDiscard: false, nineReverse: false, sandstorm: false, foulFinish: false,
    },
    oldmaid: { enabled: true, minPlayers: 2 },
    // drawUntil: 出せるまで引く / stack: +2・+4 を重ねて回せる
    uno: { enabled: true, minPlayers: 2, handSize: 7, unoPenalty: 2, playUntilOne: false, drawUntil: false, stack: false },
    doubt: { enabled: true, minPlayers: 2, maxCards: 4, maxTurns: 150 }, // maxTurns 到達で手札の少ない順に決着
  },

  bots: {
    enabled: true,
    fillTo: 3, // 人間がこの人数未満なら CPU で埋める（各ゲームの minPlayers が下限）
    ruleAware: true, // 大富豪の CPU がローカルルールの効果を考えて打つ
    thinkMs: [700, 1600], // CPU の思考時間（ランダム）
    names: ["CPU太郎", "CPU花子", "CPU次郎", "CPU桜", "CPU健太", "CPU美咲"],
  },

  ranges: {
    sit: 6, // この距離以内ならボタン(Z)で着席できる
    spectate: 12, // この距離以内なら観戦 HUD を表示
    autoLeave: 12, // 試合中以外に席からこれ以上離れると自動で離席
  },

  // ランク: 試合の順位で RP（ランクポイント）が増減する。カードゲームとボードゲームで別々に数える
  //   各ランクは Ⅲ → Ⅱ → Ⅰ の3段（例: 木Ⅲ, 鉄Ⅰ）
  rank: {
    enabled: true,
    // [名前, 必要 RP, 色, ショップの画像]
    tiers: [
      ["木", 0, "#c08a50", "Maple Wood Planks"],
      ["石", 200, "#a8a8a8", "Stone"],
      ["鉄", 500, "#e6e6e6", "Block of Iron"],
      ["金", 900, "#ffd24a", "Block of Gold"],
      ["ダイヤ", 1400, "#5ee6ff", "Block of Diamond"],
    ],
    win: 30, // 1位でもらえる基本 RP
    lose: -20, // 最下位で失う基本 RP（間の順位はその間）
    gainMul: [1.3, 1.15, 1, 0.9, 0.8], // ランクごとの増え方の倍率（木→ダイヤ）
    loseMul: [0.3, 0.6, 0.9, 1.1, 1.3], // ランクごとの減り方の倍率
    boardSize: 20, // リーダーボードに載せる人数
    panelSec: 20, // G キーのリーダーボードを出しておく秒数
    panelRows: 10, // リーダーボードに表示する人数（種類ごと）
  },

  rewards: {
    coinsForPlaying: 5, // 参加報酬
    coinsPerPlace: [30, 15, 5], // 1位, 2位, 3位 の追加報酬
    dbPrefix: "cl_", // Player DB のキー接頭辞
  },

  render: {
    meshes: true, // false で3D表示を無効化（HUD のみで遊べる）
    teleportOnSit: true,
    hideDist: 24, // カードメッシュが見える距離
    maxMeshesPerTable: 230, // 1卓あたりのメッシュ上限
    lobbyMeshCap: 390, // ロビー全体で使うメッシュの上限（Bloxd の上限は400）
    // カードの大きさ（ブロック単位）。手札は卓の上に立てて、重ねて並べる
    cardW: 0.38,
    cardH: 0.6,
    cardT: 0.012, // カードの厚み
    fanDepth: 0.026, // 重ねるとき1枚ごとに手前へずらす量（めり込み防止）
    faceMargin: 0.05, // 文字とカードの縁の間隔
    border: 0.032, // 色付きの枠の太さ
    glyphW: 0.22, // 左上の数字の最大幅
    glyphPx: 0.064, // 数字の1ドットの大きさ
    suitPx: 0.03, // マーク（スート）の1ドットの大きさ（数字の下に離して描く）
    suitGap: 0.04, // 数字とマークの間のすき間
    pixT: 0.008, // 文字ブロックの厚み
    suitIcons: true, // 数字の下にスート記号を描く（メッシュが足りないと自動で省略）
    fanWidth: 2.4, // 手札を並べる幅
    minStep: 0.27, // カードの最小間隔（これより詰まると2段目に並べる）
    centerScale: 1.8, // 場のカード（中央）の大きさの倍率
    rowRise: 0.42, // 2段目の高さ
    handFlat: true, // 手札を卓の上に寝かせて並べる（上からのカメラで読みやすい）。false で立てて並べる
    flatWidth: 2.1, // 寝かせたときに手札を並べる幅
    flatStep: 0.25, // 寝かせたときのカードの最小間隔
    flatRowStep: 0.36, // 2段目を奥へずらす量（手前の段の下にもぐらせる）
    flatLayer: 0.024, // 重なるカードの高さの差（ちらつき防止）
    shortHandHud: true, // 右の HUD には手札の一覧を出さず、カーソルと選択中のカードだけ出す（カードは卓の上で見る）
    glow: 0.55, // カードの自己発光の強さ（0〜1）。屋内でカードが暗く見えるのを防ぐ
    fanInset: 0.35, // 卓の縁から手札までの距離
    liftSelected: 0.1, // 選択中カードの持ち上げ量
    mirrorFaces: false, // 文字が左右反転して見える場合は true
    meshAnchor: "center", // カードが卓に埋まる/浮く場合は "bottom" を試す
    faceWhite: [245, 245, 245], // カード表面（枠の内側）の色
    frameRed: [200, 30, 30], // ハート・ダイヤの枠
    frameBlack: [25, 35, 85], // スペード・クラブの枠（濃紺）
    frameJoker: [130, 40, 180],
    unoBody: { R: [215, 35, 35], B: [25, 90, 200], Y: [240, 190, 20], G: [40, 160, 60], W: [22, 22, 22] }, // UNO のカードの色
    unoEdge: [250, 250, 250], // UNO のカードの白いふち
    glyphBlocks: {
      red: "Red Concrete",
      black: "Black Concrete",
      joker: "Purple Concrete",
      white: "White Concrete",
      uno: { R: "Red Concrete", B: "Blue Concrete", Y: "Yellow Concrete", G: "Green Concrete" },
    },
    labelSetting: "nameTagInfo", // ラベルが出ない場合は "multilineTextBox" に変更
    labelFont: "13px",
    seatBlocks: { empty: "White Wool", human: "Lime Wool", bot: "Light Gray Wool", turn: "Yellow Wool", out: "Gray Wool" },
    backTrump: [35, 55, 130], // トランプ裏面の色（濃紺）
    backUno: [28, 28, 28], // UNO 裏面の色（黒）
    pileWhite: [240, 240, 240],
  },

  colors: {
    accent: "#66ccff",
    text: "#ffffff",
    dim: "#9a9a9a",
    good: "#7cfc9a",
    warn: "#ffb347",
    gold: "#ffd24a",
    // HUD（暗い背景）用: 黒スートは明るい紺、赤スートは赤
    hudBlack: "#a8bfff",
    hudRed: "#ff5f5f",
    // カードラベル（白背景）用: 黒スートは濃紺、赤スートは赤
    tagBlack: "#14213d",
    tagRed: "#d01c1c",
    tagBg: "#f5f5f5",
    joker: "#c77dff",
    uno: { R: "#ff5252", B: "#4f8cff", Y: "#ffd23f", G: "#3fcf6b", W: "#ffffff" },
    unoRGB: { R: [215, 40, 40], B: [40, 90, 215], Y: [235, 195, 30], G: [40, 165, 70], W: [28, 28, 28] },
  },

  // スート記号。環境によって絵文字化して見える場合は { S: "S", H: "H", D: "D", C: "C" } に変更
  suitSymbols: { S: "\u2660", H: "\u2665", D: "\u2666", C: "\u2663" },

  debug: false,
};

/* =========================================================================
 * [2] UTIL
 * ========================================================================= */
function now() {
  return Date.now();
}
function rnd(a, b) {
  return a + Math.random() * (b - a);
}
function rint(n) {
  return Math.floor(Math.random() * n);
}
function pickOne(a) {
  return a[rint(a.length)];
}
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) {
    var j = rint(i + 1);
    var t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

var ERR_LAST = {};
function logErr(tag, e) {
  var t = now();
  if (ERR_LAST[tag] && t - ERR_LAST[tag] < 10000) return;
  ERR_LAST[tag] = t;
  try {
    console.log("[CardLounge] " + tag + ": " + (e && e.stack ? e.stack : e));
  } catch (_) {}
}
function safe(tag, fn) {
  try {
    return fn();
  } catch (e) {
    logErr(tag, e);
  }
}

function pname(pid) {
  try {
    return api.getEntityName(pid) || "Player";
  } catch (e) {
    return "Player";
  }
}
function online(pid) {
  if (!pid) return false;
  try {
    return api.playerIsInGame(pid);
  } catch (e) {
    return false;
  }
}
function msg(pid, text, color) {
  if (!pid) return;
  try {
    if (color) api.sendMessage(pid, text, { color: color });
    else api.sendMessage(pid, text);
  } catch (e) {}
}
function sound(pid, name, vol, rate) {
  if (!pid) return;
  try {
    api.playSound(pid, name, vol || 0.5, rate || 1);
  } catch (e) {}
}
function setOpt(pid, key, val) {
  try {
    api.setClientOption(pid, key, val);
    return true;
  } catch (e) {
    logErr("setOpt " + key, e);
    return false;
  }
}
// 同じ見た目の文字片をつなげて、送る量を減らす
function compactToks(arr) {
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var t = arr[i];
    var last = out[out.length - 1];
    if (last && typeof t.str === "string" && typeof last.str === "string" && JSON.stringify(last.style) === JSON.stringify(t.style)) last.str += t.str;
    else out.push(typeof t.str === "string" ? { str: t.str, style: t.style } : t);
  }
  return out;
}
function hdist(a, b) {
  var dx = a[0] - b[0],
    dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dz * dz);
}
function posOf(pid) {
  try {
    return api.getPosition(pid);
  } catch (e) {
    return null;
  }
}

/* =========================================================================
 * [3] CARDS
 *   トランプ: { id, t:"T", s:"S|H|D|C|X", r:1..13 }   (s="X" はジョーカー)
 *   UNO     : { id, t:"U", c:"R|B|Y|G|W", v:"0".."9"|"S"|"R"|"D2"|"W"|"W4" }
 * ========================================================================= */
var RANK_TXT = [null, "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
var UNO_COLOR_NAME = { R: "赤", B: "青", Y: "黄", G: "緑", W: "ワイルド" };
var UNO_COLORS = ["R", "B", "Y", "G"];
var CARD_SEQ = 0;

function trumpDeck(jokers) {
  var d = [];
  var suits = ["S", "H", "D", "C"];
  for (var si = 0; si < 4; si++) for (var r = 1; r <= 13; r++) d.push({ id: ++CARD_SEQ, t: "T", s: suits[si], r: r });
  for (var j = 0; j < (jokers || 0); j++) d.push({ id: ++CARD_SEQ, t: "T", s: "X", r: 0 });
  return d;
}
function unoDeck() {
  var d = [];
  var vals = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "S", "R", "D2"];
  for (var ci = 0; ci < 4; ci++) {
    var c = UNO_COLORS[ci];
    d.push({ id: ++CARD_SEQ, t: "U", c: c, v: "0" });
    for (var k = 0; k < vals.length; k++) for (var n = 0; n < 2; n++) d.push({ id: ++CARD_SEQ, t: "U", c: c, v: vals[k] });
  }
  for (var w = 0; w < 4; w++) {
    d.push({ id: ++CARD_SEQ, t: "U", c: "W", v: "W" });
    d.push({ id: ++CARD_SEQ, t: "U", c: "W", v: "W4" });
  }
  return d;
}
function isJoker(c) {
  return c.t === "T" && c.s === "X";
}
function isRedSuit(c) {
  return c.s === "H" || c.s === "D";
}
function unoValTxt(v) {
  return v === "S" ? "スキップ" : v === "R" ? "リバース" : v === "D2" ? "+2" : v === "W" ? "ワイルド" : v === "W4" ? "ワイルド+4" : v;
}
// 平文（チャット・ログ用）
function cardText(c) {
  if (c.t === "U") return c.c === "W" ? unoValTxt(c.v) : UNO_COLOR_NAME[c.c] + unoValTxt(c.v);
  if (isJoker(c)) return "ジョーカー";
  return RANK_TXT[c.r] + CFG.suitSymbols[c.s];
}
function cardsText(cards) {
  return cards.map(cardText).join(" ");
}
// 装飾テキスト。ctx = "hud"(暗い背景) / "tag"(カードラベル)
function cardToks(c, ctx, size) {
  var C = CFG.colors;
  var st = function (col) {
    var s = { color: col, fontWeight: "700" };
    if (size) s.fontSize = size;
    return s;
  };
  if (c.t === "U") {
    if (c.c === "W") {
      var word = c.v === "W4" ? "ワイルド+4" : "ワイルド";
      var out = [];
      for (var i = 0; i < word.length; i++) out.push({ str: word[i], style: st(C.uno[UNO_COLORS[i % 4]]) });
      return out;
    }
    var txt = UNO_COLOR_NAME[c.c] + unoValTxt(c.v);
    if (ctx === "tag") return [{ str: txt, style: st(c.c === "Y" ? "#111111" : "#ffffff") }];
    return [{ str: txt, style: st(C.uno[c.c]) }];
  }
  if (isJoker(c)) return [{ str: "JOKER", style: st(C.joker) }];
  var red = isRedSuit(c);
  var col = ctx === "tag" ? (red ? C.tagRed : C.tagBlack) : red ? C.hudRed : C.hudBlack;
  return [{ str: RANK_TXT[c.r] + CFG.suitSymbols[c.s], style: st(col) }];
}
function tagBg(c) {
  if (c.t === "U") return c.c === "W" ? "#1c1c1c" : CFG.colors.uno[c.c];
  return CFG.colors.tagBg;
}
function findCards(hand, ids) {
  var out = [];
  for (var i = 0; i < ids.length; i++) {
    var c = null;
    for (var k = 0; k < hand.length; k++) if (hand[k].id === ids[i]) c = hand[k];
    if (!c || out.indexOf(c) >= 0) return null;
    out.push(c);
  }
  return out;
}
function removeCards(hand, cards) {
  for (var i = 0; i < cards.length; i++) {
    var k = hand.indexOf(cards[i]);
    if (k >= 0) hand.splice(k, 1);
  }
}
function dealAll(M, deck) {
  var n = M.players.length,
    i = 0;
  while (deck.length) M.players[i++ % n].hand.push(deck.pop());
}

/* =========================================================================
 * [4] STATE
 * ========================================================================= */
var PL = {}; // pid -> プレイヤー状態
var TABLES = []; // テーブル実行時データ
var MESH = {}; // eId -> { type, t, s, k }
var MESH_COUNT = 0;
var BOOTED = false;
var TICK_N = 0;
var MEMDB = {}; // DB が使えない場合のメモリ退避

function prec(pid) {
  var p = PL[pid];
  if (!p) {
    p = PL[pid] = {
      pid: pid,
      name: pname(pid),
      t: -1, // 着席テーブル
      s: -1, // 席番号
      watch: -1, // 観戦中のテーブル
      cursor: 0,
      sel: [], // 選択中のカード id
      pickCur: 0, // ババ抜きで引く位置
      ver: 0,
      lastAlt: 0,
      lastAltKey: "",
      lastAltAt: 0,
      forfeitAt: 0,
      hudKey: "",
      midKey: "",
      btnKey: "",
      topKey: "",
    };
  }
  return p;
}

function initTables() {
  TABLES = CFG.tables.map(function (tc, ti) {
    var c = tc.center;
    var r = tc.radius || 2.5;
    var sd = tc.seatDist || r + 1.1;
    var fy = tc.floorY != null ? tc.floorY : c[1] - 1;
    var a0 = ((tc.angle0 || 0) * Math.PI) / 180;
    var positions = [];
    if (tc.seats && tc.seats.length) positions = tc.seats.slice(0, 6);
    else {
      var n = clamp(tc.seatCount || 6, 1, 6);
      for (var i = 0; i < n; i++) {
        var a = a0 + (2 * Math.PI * i) / n;
        positions.push([c[0] + Math.cos(a) * sd, fy, c[2] + Math.sin(a) * sd]);
      }
    }
    var seats = positions.map(function (pos) {
      var dx = pos[0] - c[0],
        dz = pos[2] - c[2];
      var L = Math.sqrt(dx * dx + dz * dz) || 1;
      return { pos: pos, dir: [dx / L, dz / L], pid: null, bot: null, marker: null, mKey: "", mBlock: "" };
    });
    return {
      i: ti,
      name: tc.name || "テーブル" + (ti + 1),
      c: c,
      r: r,
      seats: seats,
      state: "idle", // idle | vote | play | result
      votes: {},
      voteEnd: 0,
      nextVoteAt: 0,
      match: null,
      resultEnd: 0,
      results: null,
      ready: false, // テーブル設置（地面検出）が済んだか
      buildTry: 0,
      dirty: true,
      ver: 1,
      lastRender: 0,
      view: { pile: null, pileKey: "", pileCol: "", deck: null, deckKey: "", seatv: [], center: null, centerKey: "", labelKey: "" },
      meshN: 0,
      errs: 0,
      owner: null, // ロビーオーナー（最初に座った人）
      opt: null, // オーナーが変えた設定（tableOpt で作る）
    };
  });
}
initTables();

/* ---- テーブルの設置（地面検出＋ブロック配置） ---- */
function isTableBlock(name) {
  var B = CFG.tableBuild,
    Hb = CFG.hall;
  // 地面を探すときは、テーブルとホールの屋根・壁などを地面と見なさない（床は地面として扱う）
  return name === B.felt || name === B.rim || name === B.rimAccent || name === B.carpet || (Hb.enabled && [Hb.roof, Hb.lamp, Hb.wall, Hb.wallBase, Hb.pillar, Hb.window, Hb.shelf, Hb.centerpiece, Hb.lantern].indexOf(name) >= 0);
}

/* ---- ホール（テーブルを置く建物） ----
 *   全テーブルの設置が終わったら、テーブルを囲む四角い建物の「作業リスト」を作り、
 *   1 tick に perTick 個ずつ処理する。今と違うブロックだけを置き換えるので、毎回起動しても安全。 */
var HALL = { state: "wait", ops: null, i: 0 };
// カードのテーブルから決まるホールの範囲
function hallBounds() {
  var Hc = CFG.hall,
    B = CFG.tableBuild;
  var minX = 1e9,
    maxX = -1e9,
    minZ = 1e9,
    maxZ = -1e9,
    top = 1e9;
  TABLES.forEach(function (T) {
    var ext = T.r + (B.carpet ? B.carpetWidth || 0 : 0);
    minX = Math.min(minX, Math.floor(T.c[0] - ext));
    maxX = Math.max(maxX, Math.ceil(T.c[0] + ext));
    minZ = Math.min(minZ, Math.floor(T.c[2] - ext));
    maxZ = Math.max(maxZ, Math.ceil(T.c[2] + ext));
    top = Math.min(top, Math.floor(T.c[1]) - 1); // テーブル面の y（= 床の1つ上）
  });
  var m = Hc.margin;
  var x0 = minX - m,
    x1 = maxX + m,
    z0 = minZ - m,
    z1 = maxZ + m;
  return { x0: x0, x1: x1, z0: z0, z1: z1, top: top, cx: Math.floor((x0 + x1) / 2), cz: Math.floor((z0 + z1) / 2) };
}
// ボードゲームの別館: ホールの東の壁に接し、入口どうしがつながる位置。盤は床の上に直接置く
var ANNEX_GAP = 18; // 盤どうしの間隔（x 方向）
function annexLayout() {
  for (var i = 0; i < TABLES.length; i++) if (!TABLES[i].ready) return null;
  var h = hallBounds(),
    n = BG.tableCount();
  var oz = h.cz - 4,
    boards = [];
  for (var k = 0; k < n; k++) boards.push([h.x1 + 6 + ANNEX_GAP * k, h.top, oz]);
  return { x0: h.x1, x1: h.x1 + 6 + ANNEX_GAP * Math.max(0, n - 1) + 14, z0: h.cz - 10, z1: h.cz + 10, top: h.top, cx: 0, cz: h.cz, boards: boards };
}
function hallPlan() {
  var h = hallBounds();
  var B = CFG.tableBuild;
  var ops = boxPlan(h, ["n", "s", "w", "e"], function (x, z) {
    for (var i = 0; i < TABLES.length; i++) {
      var T = TABLES[i];
      if (hdist([x + 0.5, 0, z + 0.5], T.c) <= T.r + (B.carpet ? B.carpetWidth || 0 : 0) + 0.5) return true;
    }
    return false;
  }, true);
  var a = BG.tableCount() ? annexLayout() : null;
  if (a) {
    a.cx = Math.floor((a.x0 + a.x1) / 2);
    ops = ops.concat(boxPlan(a, ["w", "e"], function (x, z) {
      for (var i = 0; i < a.boards.length; i++) {
        var o = a.boards[i];
        if (x >= o[0] - 2 && x <= o[0] + 10 && z >= o[2] - 1 && z <= o[2] + 9) return true;
      }
      return false;
    }, "shelves"));
  }
  return ops;
}
// 四角い建物1棟分の作業リスト。doors: 入口を開ける辺, inTable: 中を空にしない場所
// deco: true = 通路・中央の飾り・本棚 / "shelves" = 本棚だけ
function boxPlan(h, doors, inTable, deco) {
  var Hc = CFG.hall;
  var x0 = h.x0,
    x1 = h.x1,
    z0 = h.z0,
    z1 = h.z1,
    top = h.top,
    cx = h.cx,
    cz = h.cz;
  var ops = [];
  var put = function (x, y, z, n) {
    ops.push([x, y, z, n]);
  };
  var door = function (x, z, y) {
    // 指定された辺の中央に幅3・高さ4の入口
    var onX = ((z === z0 && doors.indexOf("n") >= 0) || (z === z1 && doors.indexOf("s") >= 0)) && Math.abs(x - cx) <= 1;
    var onZ = ((x === x0 && doors.indexOf("w") >= 0) || (x === x1 && doors.indexOf("e") >= 0)) && Math.abs(z - cz) <= 1;
    return (onX || onZ) && y < top + 4;
  };
  var fy = top - 1, // 床
    H = Hc.height,
    ry = top + H; // 天井
  for (var x = x0; x <= x1; x++) {
    for (var z = z0; z <= z1; z++) {
      var edge = x === x0 || x === x1 || z === z0 || z === z1;
      var corner = (x === x0 || x === x1) && (z === z0 || z === z1);
      // 床（テーブルは床の1段上に置かれる）
      put(x, fy, z, Hc.floor[(x + z) & 1]);
      // 天井と明かり
      put(x, ry, z, !edge && (x - x0) % 4 === 2 && (z - z0) % 4 === 2 ? Hc.lamp : Hc.roof);
      for (var y = top; y < ry; y++) {
        if (edge) {
          var along = x === x0 || x === x1 ? z - z0 : x - x0;
          var pil = corner || along % 5 === 0;
          var n;
          if (door(x, z, y)) n = "Air";
          else if (pil) n = Hc.pillar;
          else if (y === top) n = Hc.wallBase;
          else if ((y === top + 2 || y === top + 3) && along % 5 !== 0) n = Hc.window;
          else n = Hc.wall;
          put(x, y, z, n);
        } else if (!inTable(x, z)) put(x, y, z, null); // 中の邪魔なブロックを消す
      }
    }
  }
  if (deco === true) {
    // 入口から中央への赤い通路（テーブルの上は通らない）
    for (var a = x0 + 1; a < x1; a++) for (var w = -1; w <= 1; w++) if (!inTable(a, cz + w)) put(a, top, cz + w, Hc.path);
    for (var b = z0 + 1; b < z1; b++) for (var w2 = -1; w2 <= 1; w2++) if (!inTable(cx + w2, b)) put(cx + w2, top, b, Hc.path);
    // 中央の飾り（金のブロックとランタン）
    if (!inTable(cx, cz)) {
      put(cx, top, cz, Hc.centerpiece);
      put(cx, top + 1, cz, Hc.lantern);
    }
  }
  if (deco) {
    // 壁ぎわの本棚とランタン（入口と柱を避ける）
    for (var k = x0 + 2; k <= x1 - 2; k++) {
      if (Math.abs(k - cx) <= 2) continue;
      [z0 + 1, z1 - 1].forEach(function (zz) {
        if (inTable(k, zz)) return;
        if ((k - x0) % 5 === 0) put(k, top, zz, Hc.lantern);
        else if ((k - x0) % 5 !== 1 && (k - x0) % 5 !== 4) put(k, top, zz, Hc.shelf);
      });
    }
    for (var k2 = z0 + 2; k2 <= z1 - 2; k2++) {
      if (Math.abs(k2 - cz) <= 2) continue;
      [x0 + 1, x1 - 1].forEach(function (xx) {
        if (inTable(xx, k2)) return;
        if ((k2 - z0) % 5 === 0) put(xx, top, k2, Hc.lantern);
        else if ((k2 - z0) % 5 !== 1 && (k2 - z0) % 5 !== 4) put(xx, top, k2, Hc.shelf);
      });
    }
  }
  return ops;
}
function tickHall() {
  var Hc = CFG.hall;
  if (!Hc.enabled || HALL.state === "done" || typeof api.setBlock !== "function") return;
  if (HALL.state === "wait") {
    for (var i = 0; i < TABLES.length; i++) if (!TABLES[i].ready) return;
    HALL.ops = hallPlan();
    HALL.i = 0;
    HALL.state = "build";
  }
  var ops = HALL.ops,
    n = 0;
  // 後から置く物（通路・飾り）が「中を空にする」処理で消されないよう、空にする処理は置く予定の場所を避ける
  if (!HALL.keep) {
    HALL.keep = {};
    ops.forEach(function (o) {
      if (o[3]) HALL.keep[o[0] + "," + o[1] + "," + o[2]] = true;
    });
  }
  while (HALL.i < ops.length && n < Hc.perTick) {
    var o = ops[HALL.i++];
    n++;
    if (typeof api.isBlockInLoadedChunk === "function" && !api.isBlockInLoadedChunk(o[0], o[1], o[2])) {
      if ((o[4] = (o[4] || 0) + 1) < 50) ops.push(o); // 読み込まれていない場所は後でもう一度
      continue;
    }
    var cur = api.getBlock(o[0], o[1], o[2]);
    if (o[3] === null) {
      if (cur && cur !== "Air" && !HALL.keep[o[0] + "," + o[1] + "," + o[2]]) api.setBlock(o[0], o[1], o[2], "Air");
    } else if (cur !== o[3]) api.setBlock(o[0], o[1], o[2], o[3]);
  }
  if (HALL.i >= ops.length) {
    HALL.state = "done";
    HALL.ops = null;
    HALL.keep = null;
  }
}
function buildTable(T) {
  var B = CFG.tableBuild;
  if (!B.enabled || typeof api.getBlock !== "function") {
    T.ready = true;
    return;
  }
  var cx = Math.floor(T.c[0]),
    cz = Math.floor(T.c[2]);
  var startY = Math.floor(T.c[1]) + 10;
  if (typeof api.isBlockInLoadedChunk === "function" && !api.isBlockInLoadedChunk(cx, startY - 10, cz)) return; // チャンク未ロード: 後で再試行
  var top = Math.floor(T.c[1]) - 1; // 卓ブロックを置く y
  if (B.autoGround) {
    for (var y = startY; y > startY - 60; y--) {
      var name = api.getBlock(cx, y, cz);
      if (name && name !== "Air" && !isTableBlock(name) && api.getBlockSolidity(cx, y, cz)) {
        top = y + 1;
        break;
      }
    }
  }
  // 卓面とカードの高さ、席の高さを地面に合わせる
  T.c[1] = top + 1;
  for (var i = 0; i < T.seats.length; i++) T.seats[i].pos[1] = top;
  var r = T.r;
  for (var bx = Math.floor(T.c[0] - r) - 1; bx <= Math.ceil(T.c[0] + r); bx++) {
    for (var bz = Math.floor(T.c[2] - r) - 1; bz <= Math.ceil(T.c[2] + r); bz++) {
      var d = hdist([bx + 0.5, 0, bz + 0.5], T.c);
      if (d > r) continue;
      var rimB = B.rim;
      if (d > r - 0.9 && B.rimAccent) {
        var ang = Math.atan2(bz + 0.5 - T.c[2], bx + 0.5 - T.c[0]) / (Math.PI / 4);
        if (Math.abs(ang - Math.round(ang)) < 0.12) rimB = B.rimAccent;
      }
      api.setBlock(bx, top, bz, d > r - 0.9 ? rimB : B.felt);
    }
  }
  // 卓のまわりのじゅうたん（地面の上の空気ブロックだけを置き換える）
  var cw = B.carpet ? B.carpetWidth || 0 : 0;
  for (var ex = Math.floor(T.c[0] - r - cw) - 1; cw && ex <= Math.ceil(T.c[0] + r + cw); ex++) {
    for (var ez = Math.floor(T.c[2] - r - cw) - 1; ez <= Math.ceil(T.c[2] + r + cw); ez++) {
      var de = hdist([ex + 0.5, 0, ez + 0.5], T.c);
      if (de <= r || de > r + cw) continue;
      if (api.getBlock(ex, top, ez) === "Air" && api.getBlockSolidity(ex, top - 1, ez)) api.setBlock(ex, top, ez, B.carpet);
    }
  }
  T.ready = true;
  markDirty(T);
}

function markDirty(T) {
  T.dirty = true;
  T.ver++;
}
function seatedHumans(T) {
  var out = [];
  for (var i = 0; i < T.seats.length; i++) if (T.seats[i].pid) out.push(T.seats[i].pid);
  return out;
}
function tableAudience(T) {
  var out = seatedHumans(T);
  for (var pid in PL) if (PL[pid].t < 0 && PL[pid].watch === T.i) out.push(pid);
  return out;
}
function tableMsg(T, text, color) {
  var aud = tableAudience(T);
  for (var i = 0; i < aud.length; i++) msg(aud[i], "[" + T.name + "] " + text, color || CFG.colors.text);
}
function tableSound(T, name, vol, rate) {
  var aud = seatedHumans(T);
  for (var i = 0; i < aud.length; i++) sound(aud[i], name, vol, rate);
}

/* =========================================================================
 * [5] STATS  (api.getPlayerDbValue / api.setPlayerDbValue)
 * ========================================================================= */
function dbGet(pid, key) {
  try {
    var v = api.getPlayerDbValue(pid, CFG.rewards.dbPrefix + key);
    var n = Number(v);
    return isFinite(n) ? n : 0;
  } catch (e) {
    return (MEMDB[pid] && MEMDB[pid][key]) || 0;
  }
}
function dbAdd(pid, key, d) {
  var v = dbGet(pid, key) + d;
  try {
    api.setPlayerDbValue(pid, CFG.rewards.dbPrefix + key, v);
  } catch (e) {
    (MEMDB[pid] = MEMDB[pid] || {})[key] = v;
  }
  return v;
}
function showStats(pid) {
  var C = CFG.colors;
  msg(pid, "コイン: " + dbGet(pid, "coins") + "   試合数: " + dbGet(pid, "games") + "   勝利数: " + dbGet(pid, "wins"), C.gold);
  var line = [];
  for (var k in GAME_HANDLERS) line.push(GAME_HANDLERS[k].name + " " + dbGet(pid, "wins_" + k) + "/" + dbGet(pid, "plays_" + k));
  msg(pid, "勝利/試合  " + line.join("   "), C.dim);
}

/* =========================================================================
 * [6] TABLE  着席・離席・観戦・投票
 * ========================================================================= */
function seatFree(seat) {
  return !seat.pid && !seat.bot;
}
function nearestTable(pos, maxDist) {
  var best = -1,
    bd = maxDist;
  for (var i = 0; i < TABLES.length; i++) {
    var d = hdist(pos, TABLES[i].c) - TABLES[i].r;
    if (d < bd && Math.abs(pos[1] - TABLES[i].c[1]) < 6) {
      bd = d;
      best = i;
    }
  }
  return best;
}
function nearestFreeSeat(T, pos) {
  var best = -1,
    bd = 1e9;
  for (var i = 0; i < T.seats.length; i++) {
    if (!seatFree(T.seats[i])) continue;
    var d = pos ? hdist(pos, T.seats[i].pos) : i;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

function sit(pid, ti, si) {
  var p = prec(pid);
  var T = TABLES[ti];
  if (!T) return msg(pid, "そのテーブルはありません。", CFG.colors.warn);
  if (!T.ready) return msg(pid, T.name + " は準備中です。少し待ってください。", CFG.colors.dim);
  if (T.state === "play" || T.state === "result") return msg(pid, T.name + " は試合中です。近くで観戦できます（試合後に席が空きます）。", CFG.colors.warn);
  if (p.t === ti && (si == null || si === p.s)) return msg(pid, "すでに着席しています。Xキーで離席できます。", CFG.colors.dim);
  if (typeof BG !== "undefined") BG.standUp(pid, "カード卓へ移動");
  if (p.t >= 0 && !leaveSeat(pid, false, true)) return;
  if (si == null || !T.seats[si] || !seatFree(T.seats[si])) si = nearestFreeSeat(T, posOf(pid));
  if (si < 0) return msg(pid, T.name + " は満席です。", CFG.colors.warn);
  var seat = T.seats[si];
  seat.pid = pid;
  p.t = ti;
  p.s = si;
  p.watch = ti;
  p.sel = [];
  p.cursor = 0;
  p.ver++;
  if (CFG.render.teleportOnSit) {
    try {
      api.setPosition(pid, seat.pos[0], seat.pos[1], seat.pos[2]);
    } catch (e) {}
  }
  sound(pid, "uiClick", 0.5, 1);
  tableMsg(T, p.name + " が着席しました（" + (si + 1) + "番席）。", CFG.colors.accent);
  if (!T.owner || !PL[T.owner] || PL[T.owner].t !== T.i) setOwner(T, pid);
  markDirty(T);
}

// force: 切断時など確認なしで離席。quiet: メッセージ省略
function leaveSeat(pid, force, quiet) {
  var p = PL[pid];
  if (!p || p.t < 0) return true;
  var T = TABLES[p.t];
  var M = T.match;
  var pi = M ? playerIndex(M, pid) : -1;
  if (M && !M.over && pi >= 0 && !M.players[pi].out) {
    if (!force) {
      if (now() - p.forfeitAt > 5000) {
        p.forfeitAt = now();
        msg(pid, "試合中です。5秒以内にもう一度 !leave と入力すると棄権します（CPUが代わりに打ちます）。", CFG.colors.warn);
        return false;
      }
    }
    replaceWithBot(M, pi);
  }
  var seat = T.seats[p.s];
  if (seat && seat.pid === pid) seat.pid = null;
  delete T.votes[pid];
  onOwnerLeave(T, pid);
  if (!quiet) tableMsg(T, p.name + " が離席しました。", CFG.colors.dim);
  p.t = -1;
  p.s = -1;
  p.sel = [];
  p.forfeitAt = 0;
  p.ver++;
  clearHud(p);
  markDirty(T);
  return true;
}

/* ----- ロビーオーナーとテーブル設定 -----
 *   最初に座った人がオーナー。B メニューの「テーブル設定」で人数・持ち時間・ルールを変えられる。
 *   RULE_OPTS: [スコープ, キー, 表示名, 選択肢(数値の配列) または null(ON/OFF), 説明] */
var RULE_OPTS = [
  ["t", "fillTo", "人数（CPU を入れて最低この人数で遊ぶ）", [2, 3, 4, 5, 6], "人が足りないときは CPU が入ります。人がこれより多いときは全員で遊びます。"],
  ["t", "turnSec", "1ターンの持ち時間（秒）", [15, 20, 30, 45, 60], "時間を過ぎると自動で行動します。"],
  ["daifugo", "jokers", "大富豪: ジョーカーの枚数", [0, 1, 2], "ジョーカーは一番強いカード。ほかのカードと組み合わせて、どの数字の代わりにもなる。"],
  ["daifugo", "eightCut", "大富豪: 8切り", null, "8 を出すと場が流れ、出した人からまた始める。"],
  ["daifugo", "revolution", "大富豪: 革命", null, "同じ数字を4枚以上出すと強さが逆になる（3 が一番強く、2 が一番弱い）。もう一度起こすと元に戻る。"],
  ["daifugo", "jBack", "大富豪: 11バック", null, "J を出すと、場が流れるまで強さが逆になる。"],
  ["daifugo", "shibari", "大富豪: 縛り", null, "同じマークが2回続けて出ると、場が流れるまでそのマークしか出せない。"],
  ["daifugo", "spade3", "大富豪: スペ3返し", null, "ジョーカー1枚に対してだけ、スペードの3 で勝てる。勝つと場が流れる。"],
  ["daifugo", "fiveSkip", "大富豪: 5飛ばし", null, "5 を出すと、出した枚数だけ次の人を飛ばす。"],
  ["daifugo", "kaidan", "大富豪: 階段", null, "同じマークで数字が3枚以上続くカード（例: 4 5 6 のハート）をまとめて出せる。次の人は同じ枚数の、より強い階段しか出せない。"],
  ["daifugo", "sevenPass", "大富豪: 7渡し", null, "7 を出すと、出した枚数だけ自分の弱いカードを次の人に渡す（自動で選ばれる）。"],
  ["daifugo", "tenDiscard", "大富豪: 10捨て", null, "10 を出すと、出した枚数だけ自分の弱いカードを捨てられる（自動で選ばれる）。"],
  ["daifugo", "nineReverse", "大富豪: 9リバース", null, "9 を出すと、順番が逆回りになる。"],
  ["daifugo", "sandstorm", "大富豪: 砂嵐", null, "3 を3枚出すと、3枚出しの場なら何にでも勝てて、場が流れる。"],
  ["daifugo", "foulFinish", "大富豪: 反則上がり", null, "最後の1手に ジョーカー・2（革命中は3）・8（8切りありのとき）・スペードの3（スペ3返しありのとき）を含めて上がると最下位になる。"],
  ["uno", "handSize", "UNO: 最初の手札の枚数", [5, 7, 10], "ゲーム開始時に配る枚数。"],
  ["uno", "drawUntil", "UNO: 出せるまで引く", null, "山札から引くとき、出せるカードが来るまで引き続ける。OFF なら1枚だけ引く。"],
  ["uno", "stack", "UNO: +2 / +4 の重ね", null, "+2 には +2、+4 には +4 を重ねて次の人に回せる。重ねられない人は合計の枚数を引く。"],
  ["uno", "unoPenalty", "UNO: UNO 宣言忘れの罰（枚）", [0, 2, 4], "残り1枚で UNO と言わなかったときに引く枚数。0 なら罰なし。"],
  ["uno", "playUntilOne", "UNO: 最後まで順位を決める", null, "ON なら1人上がっても続けて全員の順位を決める。OFF なら1人上がったら終わり。"],
];
function tableOpt(T) {
  if (!T.opt) {
    T.opt = { fillTo: CFG.bots.fillTo, turnSec: CFG.timing.turnSec, games: {} };
    for (var k in CFG.games) {
      T.opt.games[k] = {};
      for (var f in CFG.games[k]) T.opt.games[k][f] = CFG.games[k][f];
    }
  }
  return T.opt;
}
function gameOpt(T, key) {
  return tableOpt(T).games[key];
}
function optGet(T, o) {
  return o[0] === "t" ? tableOpt(T)[o[1]] : gameOpt(T, o[0])[o[1]];
}
function optSet(T, o, v) {
  if (o[0] === "t") tableOpt(T)[o[1]] = v;
  else gameOpt(T, o[0])[o[1]] = v;
}
function optText(v) {
  return v === true ? "ON" : v === false ? "OFF" : String(v);
}
// 有効なローカルルールの短い一覧（投票メニュー用）
function ruleSummary(T, key) {
  var out = [];
  RULE_OPTS.forEach(function (o) {
    if (o[0] !== key) return;
    var v = optGet(T, o);
    if (o[3] === null) {
      if (v) out.push(o[2].split(": ")[1]);
    } else out.push(o[2].split(": ")[1].replace("最初の手札の枚数", "手札") + " " + v);
  });
  return out.join(" / ");
}
function setOwner(T, pid) {
  T.owner = pid;
  if (pid) {
    tableMsg(T, prec(pid).name + " がロビーオーナーです。B キーのメニューで人数やルールを変えられます。", CFG.colors.gold);
    refreshMenu(pid);
  }
  markDirty(T);
}
function onOwnerLeave(T, pid) {
  if (T.owner !== pid) return;
  var hs = seatedHumans(T).filter(function (h) {
    return h !== pid;
  });
  if (hs.length) setOwner(T, hs[0]);
  else {
    T.owner = null;
    T.opt = null; // 誰もいなくなったら設定を元に戻す
  }
}
function changeOpt(pid, idx, input) {
  var p = prec(pid);
  var T = p.t >= 0 ? TABLES[p.t] : null;
  var o = RULE_OPTS[idx];
  if (!T || !o) return;
  if (T.owner !== pid) return msg(pid, "設定を変えられるのはロビーオーナーだけです。", CFG.colors.warn);
  if (T.state === "play" || T.state === "result") return msg(pid, "試合中は設定を変えられません。次の試合から変更できます。", CFG.colors.warn);
  var v;
  if (o[3] === null) v = !optGet(T, o);
  else if (input !== undefined && input !== "" && input !== null) {
    v = Number(input);
    if (o[3].indexOf(v) < 0) return msg(pid, "その値は選べません。", CFG.colors.warn);
  } else v = o[3][(o[3].indexOf(optGet(T, o)) + 1) % o[3].length]; // 押すたびに次の値へ
  optSet(T, o, v);
  tableMsg(T, "設定変更: " + o[2] + " を " + optText(v) + " にしました。", CFG.colors.accent);
  shopCall("sendOverShopInfo", [pid, [T2(o[2] + ": " + optText(v), CFG.colors.good, "15px", true)]]);
  markDirty(T);
  seatedHumans(T).forEach(function (h) {
    refreshMenu(h);
  });
}
// オーナー: すぐに投票を始める / 締め切る
function ownerStart(pid) {
  var p = prec(pid);
  var T = p.t >= 0 ? TABLES[p.t] : null;
  if (!T || T.owner !== pid) return msg(pid, "ロビーオーナーだけが使えます。", CFG.colors.warn);
  if (T.state === "idle") {
    T.nextVoteAt = 0;
    startVote(T);
  } else if (T.state === "vote") resolveVote(T);
  else msg(pid, "試合中です。", CFG.colors.dim);
}

function startVote(T) {
  T.state = "vote";
  T.votes = {};
  T.voteEnd = now() + CFG.timing.voteSec * 1000;
  var list = enabledGames()
    .map(function (k, i) {
      return i + 1 + " " + GAME_HANDLERS[k].name;
    })
    .join("   ");
  tableMsg(T, (CFG.menu.enabled ? "B キーでメニューを開いて投票: " : "Bキーで投票（押すたびにゲームが切り替わります）: ") + list, CFG.colors.accent);
  markDirty(T);
}
function enabledGames() {
  var out = [];
  for (var k in GAME_HANDLERS) if (CFG.games[k] && CFG.games[k].enabled) out.push(k);
  return out;
}
var GAME_ALIASES = {
  daifugo: "daifugo", tycoon: "daifugo", dfg: "daifugo", president: "daifugo",
  oldmaid: "oldmaid", babanuki: "oldmaid", om: "oldmaid", maid: "oldmaid",
  uno: "uno",
  doubt: "doubt", cheat: "doubt", bs: "doubt",
};
// B キー: 押すたびに投票先を次のゲームへ切り替える
function nextVoteKey(cur) {
  var list = enabledGames();
  var i = list.indexOf(cur);
  return list[(i + 1) % list.length];
}
function cycleVote(pid) {
  var p = PL[pid];
  if (!p || p.t < 0) return msg(pid, "先にテーブルに着席してください。", CFG.colors.warn);
  castVote(pid, nextVoteKey(TABLES[p.t].votes[pid]));
}
function castVote(pid, key) {
  var p = PL[pid];
  if (!p || p.t < 0) return msg(pid, "先にテーブルに着席してください。", CFG.colors.warn);
  var T = TABLES[p.t];
  if (T.state !== "vote") return msg(pid, "今は投票できません。", CFG.colors.dim);
  var list = enabledGames();
  if (/^[0-9]$/.test(key)) key = list[Number(key) - 1];
  else key = GAME_ALIASES[String(key).toLowerCase()];
  if (!key || list.indexOf(key) < 0) return msg(pid, "不明なゲームです。1〜" + list.length + " で指定してください。", CFG.colors.warn);
  T.votes[pid] = key;
  T.lastVoteAt = now();
  sound(pid, "uiClick", 0.4, 1.2);
  tableMsg(T, p.name + " → " + GAME_HANDLERS[key].name + " に投票", CFG.colors.dim);
  markDirty(T);
}
/* ----- B キーのメニュー（Bloxd のショップ画面） -----
 *   カテゴリ: vote（ゲーム投票） / stats（成績） / help（遊び方）
 *   項目はプレイヤーごと（createShopItemForPlayer）。変化した時だけ作り直す。 */
var MENU_CATS = [
  ["vote", "ゲーム投票", 30],
  ["rules_daifugo", "大富豪のルール", 28],
  ["rules_uno", "UNO のルール", 27],
  ["settings", "テーブル設定", 25],
  ["stats", "あなたの成績", 20],
  ["help", "遊び方", 10],
];
function shopCall(fn, args) {
  if (typeof api[fn] !== "function") return false;
  try {
    api[fn].apply(api, args);
    return true;
  } catch (e) {
    logErr("shop:" + fn, e);
    return false;
  }
}
function T2(str, color, size, bold) {
  return S(str, color, bold, size);
}
function voteBar(T) {
  var total = CFG.timing.voteSec * 1000;
  return { type: "ProgressBar", progress: clamp((T.voteEnd - now()) / total, 0, 1), colours: [CFG.colors.gold, CFG.colors.warn], backgroundColour: "rgba(255,255,255,0.15)" };
}
function menuItems(pid) {
  var C = CFG.colors,
    MN = CFG.menu,
    p = prec(pid);
  var T = p.t >= 0 ? TABLES[p.t] : null;
  var voting = T && T.state === "vote";
  var cnt = {},
    nv = 0;
  if (voting) for (var v in T.votes) (cnt[T.votes[v]] = (cnt[T.votes[v]] || 0) + 1), nv++;
  var items = [];
  enabledGames().forEach(function (k, i) {
    var H = GAME_HANDLERS[k],
      mine = voting && T.votes[pid] === k,
      bl = MN.blurb[k] || ["", ""];
    var rs = T ? ruleSummary(T, k) : "";
    var desc = [T2(bl[0] + "\n", C.text, "13px"), T2(bl[1] + "\n", C.dim, "12px")];
    if (rs) desc.push(T2("ルール: " + rs + "\n", C.accent, "12px"));
    if (RULE_OPTS.some(function (o) { return o[0] === k; })) desc.push(T2("ルールは「" + H.name + " のルール」タブで変更（オーナー）\n", C.dim, "11px"));
    if (voting) desc.push(T2("現在 " + (cnt[k] || 0) + " 票 / " + seatedHumans(T).length + " 人", mine ? C.good : C.gold, "13px", true));
    else desc.push(T2(T ? "投票の時間ではありません" : "着席すると投票できます", C.warn, "12px"));
    items.push([
      "vote",
      "g_" + k,
      {
        image: MN.images[k] || "Book",
        customTitle: [T2(i + 1 + ". " + H.name, mine ? C.good : C.gold, "16px", true)],
        description: desc,
        buyButtonText: mine ? [T2("投票中", C.good, null, true)] : voting ? "投票する" : "受付外",
        canBuy: !!voting && !mine,
        isSelected: mine,
        amount: voting ? cnt[k] || 0 : 0,
        onBoughtMessage: H.name + " に投票しました",
        sortPriority: 100 - i,
      },
    ]);
  });
  var own = T && T.owner === pid,
    canSet = own && (T.state === "idle" || T.state === "vote");
  if (T) {
    var ownerName = T.owner && PL[T.owner] ? PL[T.owner].name : "なし";
    items.push([
      "settings",
      "start",
      {
        image: "Block of Gold",
        customTitle: [T2(T.state === "vote" ? "投票を締め切って開始" : "すぐに投票を始める", C.gold, "15px", true)],
        description: [T2("オーナー: " + ownerName + "\n", own ? C.good : C.dim, "13px", true), T2("オーナーだけが使えます。待たずに始めたいときに押してください。", C.text, "12px")],
        buyButtonText: own ? "開始" : "オーナーのみ",
        canBuy: !!own && (T.state === "idle" || T.state === "vote"),
        sortPriority: 200,
      },
    ]);
    // ルールは投票と同じく、押すだけで切り替わる（ON/OFF、または次の値へ）
    RULE_OPTS.forEach(function (o, i) {
      var v = optGet(T, o);
      var on = v !== false;
      var nextV = o[3] === null ? !v : o[3][(o[3].indexOf(v) + 1) % o[3].length];
      var title = o[2].indexOf(": ") > 0 ? o[2].split(": ")[1] : o[2];
      items.push([
        o[0] === "t" ? "settings" : "rules_" + o[0],
        "o" + i,
        {
          image: o[0] === "uno" ? (on ? "Red Concrete" : "Black Concrete") : o[0] === "daifugo" ? (on ? "Block of Gold" : "Stone") : "Maple Wood Planks",
          customTitle: [T2(title, on ? C.text : C.dim, "15px", true), T2("  " + optText(v), on ? C.good : C.dim, "15px", true)],
          description: [T2(o[4], C.text, "12px")],
          buyButtonText: !own ? "オーナーのみ" : o[3] === null ? (v ? "OFF にする" : "ON にする") : optText(nextV) + " にする",
          canBuy: !!canSet,
          isSelected: o[3] === null && !!v,
          sortPriority: 150 - i,
        },
      ]);
    });
  }
  var g = dbGet(pid, "games"),
    w = dbGet(pid, "wins");
  items.push([
    "stats",
    "total",
    {
      image: "Gold Coin",
      customTitle: [T2("コイン " + dbGet(pid, "coins"), C.gold, "16px", true)],
      description: [T2("試合数 " + g + "   勝利数 " + w + "\n", C.text, "13px"), T2("勝率 " + (g ? Math.round((w / g) * 100) : 0) + "%", C.accent, "13px", true)],
      buyButtonText: "記録",
      canBuy: false,
      sortPriority: 100,
    },
  ]);
  enabledGames().forEach(function (k, i) {
    var pl = dbGet(pid, "plays_" + k),
      wn = dbGet(pid, "wins_" + k);
    items.push(["stats", "s_" + k, { image: MN.images[k] || "Book", customTitle: [T2(GAME_HANDLERS[k].name, C.text, "15px", true)], description: [T2(wn + " 勝 / " + pl + " 試合", pl ? C.good : C.dim, "13px")], buyButtonText: "記録", canBuy: false, sortPriority: 90 - i }]);
  });
  [
    ["着席 / 離席", "Z キーで近くの席に座る。X キーで離席。", "Maple Wood Planks"],
    ["投票", "B キーでこのメニューを開き、遊びたいゲームの「投票する」を押す。" + CFG.timing.voteSec + "秒で締め切り。", "Book"],
    ["カードを出す", "左右キーで選ぶ。上キーで複数選択。右クリックでも選べる。", "Red Concrete"],
    ["時間切れ", "持ち時間を過ぎると自動で行動します。3回続くと放置あつかい。", "Moonstone"],
    ["ロビーオーナー", "最初に座った人がオーナー。「テーブル設定」で人数・持ち時間・ルールを変えたり、すぐ開始できる。", "Block of Gold"],
    ["UNO の山札", "X キーか、卓の上の黒い山札を右クリックで引く。引いたカードを出さないなら X でパス。", "Red Concrete"],
  ].forEach(function (h, i) {
    items.push(["help", "h" + i, { image: h[2], customTitle: [T2(h[0], C.accent, "15px", true)], description: [T2(h[1], C.text, "13px")], buyButtonText: "OK", canBuy: false, sortPriority: 50 - i }]);
  });
  return items;
}
function refreshMenu(pid, force) {
  if (!CFG.menu.enabled) return;
  var p = prec(pid);
  var items = menuItems(pid);
  var key = JSON.stringify(items);
  if (!force && key === p.menuKey) return;
  p.menuKey = key;
  if (!p.menuCats) {
    p.menuCats = true;
    MENU_CATS.forEach(function (c) {
      shopCall("configureShopCategoryForPlayer", [pid, c[0], { customTitle: c[1], sortPriority: c[2] }]);
    });
  }
  items.forEach(function (it) {
    shopCall("createShopItemForPlayer", [pid, it[0], it[1], it[2]]);
  });
}
function openMenu(pid) {
  var p = prec(pid);
  if (!CFG.menu.enabled || typeof api.openShop !== "function") return cycleVote(pid); // ショップが使えない時は従来の切替投票
  refreshMenu(pid, true);
  var T = p.t >= 0 ? TABLES[p.t] : null;
  // toggle は使わない: B は Bloxd 標準のショップキーでもあるため、同時に押されると開いてすぐ閉じてしまう
  shopCall("openShop", [pid, false, T && T.state === "vote" ? "vote" : T && T.owner === pid ? "settings" : "stats"]);
  sound(pid, "uiClick", 0.4, 1);
}
// G キー: 画面右にリーダーボードを出す（もう一度 G で閉じる。一定時間で自動的に閉じる）
function openRanking(pid) {
  var p = prec(pid);
  p.lbUntil = p.lbUntil ? 0 : now() + CFG.rank.panelSec * 1000;
  updateUi(p);
  sound(pid, "uiClick", 0.4, 1.2);
}
function lbHud(p) {
  var C = CFG.colors,
    RK = CFG.rank.tiers,
    out = [S("リーダーボード（G で閉じる）\n", C.gold, true, "16px")];
  ["card", "board"].forEach(function (cat) {
    var K = RANK_CATS[cat],
      my = dbGet(p.pid, K.rp);
    out.push(S("\n" + K.name + " ランク\n", C.accent, true, "14px"));
    out.push(S("あなた: ", C.text, true), S(tierLabel(my) + "  " + my + " RP", RK[tierOf(my)][2], true));
    var nx = nextSub(my);
    out.push(S(nx ? "（次の " + nx[0] + " まで " + (nx[1] - my) + "）\n" : "（最高ランク）\n", C.dim, false, "11px"));
    var list = boardLoad(cat).slice(0, CFG.rank.panelRows);
    if (!list.length) out.push(S("  まだ記録がありません\n", C.dim));
    list.forEach(function (e, i) {
      out.push(S((i + 1 < 10 ? " " : "") + (i + 1) + ". ", i < 3 ? C.gold : C.dim, true));
      out.push(S(e.n + "  ", C.text));
      out.push(S(tierLabel(e.rp) + " " + e.rp + "\n", RK[tierOf(e.rp)][2], true));
    });
  });
  return out;
}
function onShopBuy(pid, cat, item, input) {
  if (cat === "settings" || String(cat).indexOf("rules_") === 0) {
    if (item === "start") ownerStart(pid);
    else if (/^o[0-9]+$/.test(item)) changeOpt(pid, Number(item.slice(1)), input);
    return refreshMenu(pid);
  }
  if (cat !== "vote" || String(item).indexOf("g_") !== 0) return;
  castVote(pid, String(item).slice(2));
  var p = prec(pid);
  if (p.t >= 0 && TABLES[p.t].votes[pid]) shopCall("sendOverShopInfo", [pid, [T2(GAME_HANDLERS[TABLES[p.t].votes[pid]].name + " に投票しました", CFG.colors.good, "16px", true)]]);
  refreshMenu(pid);
}

function resolveVote(T) {
  var counts = {},
    best = 0,
    cands = [];
  var humans = seatedHumans(T);
  for (var i = 0; i < humans.length; i++) {
    var k = T.votes[humans[i]];
    if (k) counts[k] = (counts[k] || 0) + 1;
  }
  for (var g in counts) {
    if (counts[g] > best) {
      best = counts[g];
      cands = [g];
    } else if (counts[g] === best) cands.push(g);
  }
  if (!cands.length) cands = enabledGames();
  if (!cands.length) return;
  startMatch(T, pickOne(cands));
}

/* =========================================================================
 * [7] MATCH ENGINE
 *   M = { key, H, T, players[], turn, dir, phase, hold, deadline, botAt, seq,
 *         places[], d{}, log[], over }
 *   player = { si, pid|null, name, bot, hand[], out, place, tmo, auto }
 * ========================================================================= */
function playerIndex(M, pid) {
  for (var i = 0; i < M.players.length; i++) if (M.players[i].pid === pid) return i;
  return -1;
}
function activeCount(M) {
  var n = 0;
  for (var i = 0; i < M.players.length; i++) if (!M.players[i].out) n++;
  return n;
}
function nextActive(M, from, dir) {
  var n = M.players.length;
  dir = dir || 1;
  for (var k = 1; k <= n; k++) {
    var j = (((from + dir * k) % n) + n) % n;
    if (!M.players[j].out) return j;
  }
  return -1;
}
function resetTimers(M) {
  M.deadline = now() + (M.turnSec || CFG.timing.turnSec) * 1000;
  var b = CFG.bots.thinkMs;
  M.botAt = now() + rnd(b[0], b[1]);
  markDirty(M.T);
}
function setTurn(M, pi) {
  if (pi < 0) return endMatch(M, true);
  M.turn = pi;
  M.phase = "turn";
  M.hold = false;
  M.seq++;
  resetTimers(M);
  var p = M.players[pi];
  if (p.pid && !p.auto) sound(p.pid, "uiClick", 0.6, 0.9);
}
function setPhase(M, ph) {
  M.phase = ph;
  M.seq++;
  resetTimers(M);
}
function addLog(M, text, toChat, color) {
  M.log.push(text);
  if (M.log.length > 4) M.log.shift();
  if (toChat) tableMsg(M.T, text, color);
  markDirty(M.T);
}
function finishPlayer(M, pi) {
  var p = M.players[pi];
  if (p.out) return;
  p.out = true;
  M.places.push(pi);
  p.place = M.places.length;
  addLog(M, p.name + " が " + p.place + "位で上がり！", true, CFG.colors.good);
  if (p.pid) sound(p.pid, "levelup", 0.5, 1);
}

function startMatch(T, key) {
  var H = GAME_HANDLERS[key];
  var g = CFG.games[key];
  var humans = seatedHumans(T);
  var minP = g.minPlayers || 2;
  var TO = tableOpt(T);
  var target = Math.min(T.seats.length, Math.max(minP, CFG.bots.enabled ? TO.fillTo || 0 : 0));
  if (humans.length >= target) target = humans.length;
  if (target < minP || (!CFG.bots.enabled && humans.length < minP)) {
    tableMsg(T, H.name + " は " + minP + " 人必要です。", CFG.colors.warn);
    T.state = "idle";
    T.nextVoteAt = now() + CFG.timing.restartSec * 1000;
    return;
  }
  var botsNeeded = target - humans.length;
  var players = [];
  var botNo = 0;
  for (var si = 0; si < T.seats.length; si++) {
    var seat = T.seats[si];
    if (seat.pid) {
      players.push({ si: si, pid: seat.pid, name: prec(seat.pid).name, bot: false, hand: [], out: false, place: 0, tmo: 0, auto: false });
    } else if (botsNeeded > 0) {
      botsNeeded--;
      var nm = CFG.bots.names[botNo++ % CFG.bots.names.length];
      seat.bot = nm;
      players.push({ si: si, pid: null, name: nm, bot: true, hand: [], out: false, place: 0, tmo: 0, auto: false });
    }
  }
  var M = {
    key: key,
    H: H,
    T: T,
    players: players,
    turn: -1,
    dir: 1,
    phase: "turn",
    hold: false,
    deadline: 0,
    botAt: 0,
    seq: 0,
    places: [],
    d: {},
    log: [],
    over: false,
    opt: gameOpt(T, key),
    turnSec: TO.turnSec || CFG.timing.turnSec,
  };
  T.match = M;
  T.state = "play";
  T.votes = {};
  T.results = null;
  T.errs = 0;
  for (var i = 0; i < humans.length; i++) {
    var p = prec(humans[i]);
    p.sel = [];
    p.cursor = 0;
    p.pickCur = 0;
    p.ver++;
  }
  tableMsg(T, H.name + " 開始！（" + players.length + "人）" + H.howto, CFG.colors.accent);
  tableSound(T, "levelup", 0.4, 1.3);
  H.setup(M);
  markDirty(T);
}

function replaceWithBot(M, pi) {
  var p = M.players[pi];
  var oldName = p.name;
  p.pid = null;
  p.bot = true;
  p.auto = false;
  p.name = "CPU（" + oldName + "）";
  M.T.seats[p.si].bot = p.name;
  killSeatHand(M.T, p.si);
  addLog(M, oldName + " が退出しました。CPUが引き継ぎます。", true, CFG.colors.dim);
}

// restByCards: 未上がりのプレイヤーを手札の少ない順に順位付け
function endMatch(M, restByCards) {
  if (M.over) return;
  M.over = true;
  M.hold = true;
  var rest = [];
  for (var i = 0; i < M.players.length; i++) if (!M.players[i].out) rest.push(i);
  if (restByCards)
    rest.sort(function (a, b) {
      return M.players[a].hand.length - M.players[b].hand.length;
    });
  // 反則上がりの人は最下位（先に反則した人ほど下）
  var fouls = (M.d && M.d.fouls) || [];
  for (var f = fouls.length - 1; f >= 0; f--) rest.push(fouls[f]);
  for (var k = 0; k < rest.length; k++) {
    M.places.push(rest[k]);
    M.players[rest[k]].place = M.places.length;
    M.players[rest[k]].out = true;
  }
  var n = M.players.length;
  var lines = M.places.map(function (pi, idx) {
    var p = M.players[pi];
    return idx + 1 + "位 " + p.name + "（" + M.H.title(M, idx + 1, n) + "）";
  });
  M.T.results = lines;
  tableMsg(M.T, "結果 - " + M.H.name + ":  " + lines.join("   "), CFG.colors.gold);
  awardResults(M);
  M.T.state = "result";
  M.T.resultEnd = now() + CFG.timing.resultSec * 1000;
  markDirty(M.T);
}

/* ----- ランク（木・石・鉄・金・ダイヤ） ----- */
function tierOf(rp) {
  var t = CFG.rank.tiers,
    i = 0;
  for (var k = 0; k < t.length; k++) if (rp >= t[k][1]) i = k;
  return i;
}
// 各ランクを Ⅲ → Ⅱ → Ⅰ の3段に分ける（Ⅰ が一番上）。最上位ランクは1つ下のランクと同じ幅で区切る
var SUB_TXT = ["Ⅲ", "Ⅱ", "Ⅰ"];
function tierRange(t) {
  var T = CFG.rank.tiers,
    lo = T[t][1];
  var hi = T[t + 1] ? T[t + 1][1] : lo + (t > 0 ? lo - T[t - 1][1] : 300);
  return [lo, hi];
}
function subOf(rp) {
  var r = tierRange(tierOf(rp));
  return Math.min(2, Math.floor(((rp - r[0]) * 3) / (r[1] - r[0])));
}
function tierLabel(rp) {
  return CFG.rank.tiers[tierOf(rp)][0] + SUB_TXT[subOf(rp)];
}
function tierName(rp) {
  return tierLabel(rp);
}
// 次の段の [表示名, 必要 RP]（最上位の Ⅰ なら null）
function nextSub(rp) {
  var t = tierOf(rp),
    sb = subOf(rp),
    r = tierRange(t);
  if (sb < 2) {
    var need = r[0] + Math.ceil(((sb + 1) * (r[1] - r[0])) / 3);
    return [CFG.rank.tiers[t][0] + SUB_TXT[sb + 1], need];
  }
  var T = CFG.rank.tiers;
  return T[t + 1] ? [T[t + 1][0] + SUB_TXT[0], T[t + 1][1]] : null;
}
// ランクの種類: カードゲームとボードゲームで RP とリーダーボードを分ける
var RANK_CATS = {
  card: { name: "カードゲーム", rp: "rp", board: "board", wins: ["wins"], games: ["games"] },
  board: { name: "ボードゲーム", rp: "bg_rp", board: "bgboard", wins: ["bg_win"], games: ["bg_win", "bg_lose", "bg_draw"] },
};
var LB_VER = 0;
function rpDelta(rp, idx, n) {
  var K = CFG.rank,
    ti = tierOf(rp);
  var sc = n > 1 ? (n - 1 - idx) / (n - 1) : 1; // 1位=1, 最下位=0
  var raw = K.lose + (K.win - K.lose) * sc;
  return Math.round(raw * (raw >= 0 ? K.gainMul[ti] : K.loseMul[ti]));
}
// ロビーの DB にリーダーボード（上位）を保存する
function boardLoad(cat) {
  var key = RANK_CATS[cat || "card"].board;
  try {
    var v = api.getLobbyDbValue(CFG.rewards.dbPrefix + key);
    var a = v ? JSON.parse(String(v)) : [];
    return Array.isArray(a) ? a : [];
  } catch (e) {
    return MEMDB["_" + key] || [];
  }
}
function boardSave(cat, list) {
  var key = RANK_CATS[cat].board;
  LB_VER++;
  try {
    api.setLobbyDbValue(CFG.rewards.dbPrefix + key, JSON.stringify(list));
  } catch (e) {
    MEMDB["_" + key] = list;
  }
}
function sumDb(pid, keys) {
  return keys.reduce(function (a, k) {
    return a + dbGet(pid, k);
  }, 0);
}
function playerKey(pid) {
  try {
    var id = api.getPlayerDbId(pid);
    if (id) return String(id);
  } catch (e) {}
  return "n:" + prec(pid).name;
}
function boardUpdate(pid, rp, cat) {
  cat = cat || "card";
  var K = RANK_CATS[cat],
    key = playerKey(pid),
    list = boardLoad(cat).filter(function (e) {
      return e.k !== key;
    });
  list.push({ k: key, n: prec(pid).name, rp: rp, w: sumDb(pid, K.wins), g: sumDb(pid, K.games) });
  list.sort(function (a, b) {
    return b.rp - a.rp;
  });
  boardSave(cat, list.slice(0, CFG.rank.boardSize));
}
// Bloxd 標準のリーダーボード（Tab）にもランクを出す
function showRankTag(pid) {
  if (!CFG.rank.enabled) return;
  var rp = dbGet(pid, "rp"),
    brp = dbGet(pid, "bg_rp"),
    t = CFG.rank.tiers[tierOf(rp)];
  setOpt(pid, "lobbyLeaderboardInfo", {
    name: { displayName: "名前", sortPriority: 0 },
    rank: { displayName: "カード", sortPriority: 1 },
    rp: { displayName: "カードRP", sortPriority: 2 },
    bgrank: { displayName: "ボード", sortPriority: 3 },
  });
  try {
    api.setTargetedPlayerSettingForEveryone(pid, "lobbyLeaderboardValues", { rank: tierLabel(rp), rp: rp, bgrank: tierLabel(brp) }, true);
    api.setTargetedPlayerSettingForEveryone(pid, "colorInLobbyLeaderboard", t[2], true);
  } catch (e) {}
}
function awardRank(M, p, idx) {
  rankAward(p.pid, "card", idx, M.players.length, function (text, col) {
    tableMsg(M.T, text, col);
  });
}
// 順位 idx（0 が1位）/ n 人で RP を増減し、リーダーボードを更新する。announce: 昇格のお知らせ先
function rankAward(pid, cat, idx, n, announce) {
  if (!CFG.rank.enabled) return;
  var K = RANK_CATS[cat],
    rp = dbGet(pid, K.rp);
  var nrp = Math.max(0, rp + rpDelta(rp, idx, n));
  dbAdd(pid, K.rp, nrp - rp);
  var a = tierOf(rp) * 3 + subOf(rp),
    b = tierOf(nrp) * 3 + subOf(nrp),
    col = CFG.rank.tiers[tierOf(nrp)][2];
  msg(pid, K.name + " ランク: " + tierLabel(nrp) + "  " + nrp + " RP（" + (nrp - rp >= 0 ? "+" : "") + (nrp - rp) + "）", col);
  if (b > a) {
    if (announce) announce(prec(pid).name + " が" + K.name + "で " + tierLabel(nrp) + " に昇格しました！", col);
    sound(pid, "levelup", 0.7, 1.2);
  } else if (b < a) msg(pid, K.name + "で " + tierLabel(nrp) + " に降格しました。", CFG.colors.warn);
  boardUpdate(pid, nrp, cat);
  showRankTag(pid);
}

function awardResults(M) {
  var R = CFG.rewards;
  M.places.forEach(function (pi, idx) {
    var p = M.players[pi];
    if (p.bot || !p.pid || !online(p.pid)) return;
    var coins = (R.coinsForPlaying || 0) + (R.coinsPerPlace[idx] || 0);
    dbAdd(p.pid, "games", 1);
    dbAdd(p.pid, "plays_" + M.key, 1);
    if (idx === 0) {
      dbAdd(p.pid, "wins", 1);
      dbAdd(p.pid, "wins_" + M.key, 1);
    }
    var total = dbAdd(p.pid, "coins", coins);
    msg(p.pid, "+" + coins + " コイン（合計 " + total + "）", CFG.colors.gold);
    awardRank(M, p, idx);
  });
}

function closeMatch(T) {
  // AFK のまま試合を終えたプレイヤーは席を空ける（卓の占有を防ぐ）
  var old = T.match;
  if (old) {
    old.players.forEach(function (pl) {
      if (pl.pid && pl.auto && PL[pl.pid] && PL[pl.pid].t === T.i) {
        msg(pl.pid, "放置状態だったため離席しました。", CFG.colors.dim);
        leaveSeat(pl.pid, true, true);
      }
    });
  }
  clearTableView(T);
  for (var i = 0; i < T.seats.length; i++) T.seats[i].bot = null;
  T.match = null;
  T.results = null;
  T.state = "idle";
  T.nextVoteAt = now() + CFG.timing.restartSec * 1000;
  var hs = seatedHumans(T);
  for (var k = 0; k < hs.length; k++) {
    var p = prec(hs[k]);
    p.sel = [];
    p.cursor = 0;
    p.ver++;
  }
  markDirty(T);
}
function abortMatch(T, reason) {
  if (reason) tableMsg(T, reason, CFG.colors.warn);
  if (T.match) T.match.over = true;
  closeMatch(T);
}

function tickMatch(M, t) {
  if (M.over) return;
  if (M.H.tick) M.H.tick(M, t);
  if (M.over || M.hold || M.turn < 0) return;
  var p = M.players[M.turn];
  if (!p || p.out) return setTurn(M, nextActive(M, M.turn, M.dir));
  var seq = M.seq;
  if (p.bot || p.auto) {
    if (t < M.botAt) return;
    M.H.bot(M, M.turn);
    if (!M.over && M.seq === seq) M.H.timeout(M, M.turn);
    if (!M.over && M.seq === seq) setTurn(M, nextActive(M, M.turn, M.dir));
    return;
  }
  if (t < M.deadline) return;
  p.tmo++;
  msg(p.pid, "時間切れ - 自動で行動しました。", CFG.colors.warn);
  M.H.timeout(M, M.turn);
  if (!M.over && M.seq === seq) setTurn(M, nextActive(M, M.turn, M.dir));
  if (p.tmo >= CFG.timing.afkTimeouts && !p.auto) {
    p.auto = true;
    addLog(M, p.name + " は放置中のため CPU が代打ちします。", true, CFG.colors.dim);
    msg(p.pid, "放置状態です。ゲームのボタンを押すと操作に戻れます。", CFG.colors.warn);
  }
}

function tickTable(T, t) {
  if (!T.ready) {
    if (t >= T.buildTry) {
      T.buildTry = t + 1000;
      try {
        buildTable(T);
      } catch (e) {
        logErr("build" + T.i, e);
      }
    }
    return;
  }
  var humans = seatedHumans(T);
  if (T.state === "idle") {
    if (humans.length && t >= T.nextVoteAt) startVote(T);
  } else if (T.state === "vote") {
    if (!humans.length) {
      T.state = "idle";
      T.votes = {};
      markDirty(T);
      return;
    }
    var all = true;
    for (var i = 0; i < humans.length; i++) if (!T.votes[humans[i]]) all = false;
    // 全員投票済みでも、最後の切り替えから voteSettleSec 秒は待つ（B で選び直せるように）
    if ((all && t - (T.lastVoteAt || 0) >= CFG.timing.voteSettleSec * 1000) || t >= T.voteEnd) resolveVote(T);
  } else if (T.state === "play") {
    var M = T.match;
    if (!M) {
      T.state = "idle";
      return;
    }
    var anyHuman = false;
    for (var k = 0; k < M.players.length; k++) {
      var hp = M.players[k].pid;
      if (hp && PL[hp] && PL[hp].t === T.i) anyHuman = true;
    }
    if (!anyHuman) return abortMatch(T, "プレイヤーが全員退出したため試合を終了しました。");
    tickMatch(M, t);
  } else if (T.state === "result") {
    if (t >= T.resultEnd) closeMatch(T);
  }
}

// ゲーム操作の共通入口（人間・Bot 共通）
function doAction(pid, a) {
  var p = PL[pid];
  if (!p || p.t < 0) return msg(pid, "先にテーブルに着席してください。", CFG.colors.warn);
  var T = TABLES[p.t];
  var M = T.match;
  if (!M || M.over) return;
  var pi = playerIndex(M, pid);
  if (pi < 0) return;
  var pl = M.players[pi];
  if (pl.out) return msg(pid, "もう上がっています。観戦してお待ちください。", CFG.colors.dim);
  var r;
  try {
    r = M.H.act(M, pi, a);
  } catch (e) {
    logErr("act:" + M.key, e);
    r = "エラーが発生しました。";
  }
  if (r === true) {
    pl.tmo = 0;
    if (pl.auto) {
      pl.auto = false;
      msg(pid, "おかえりなさい。操作に戻りました。", CFG.colors.good);
    }
    pruneSel(p, pl.hand);
    p.ver++;
    markDirty(T);
  } else if (typeof r === "string") {
    msg(pid, r, CFG.colors.warn);
    sound(pid, "uiClick", 0.3, 0.6);
  }
}
function pruneSel(p, hand) {
  p.sel = p.sel.filter(function (id) {
    for (var i = 0; i < hand.length; i++) if (hand[i].id === id) return true;
    return false;
  });
  p.cursor = clamp(p.cursor, 0, Math.max(0, hand.length - 1));
}

/* =========================================================================
 * [8] GAME_HANDLERS
 *   各ハンドラが実装するもの:
 *     key, name, howto, ui("multi"|"single"|"pick")
 *     setup(M)              配札と初期化
 *     act(M, pi, a)         操作 a を検証・実行。true / エラーメッセージ文字列
 *     timeout(M, pi)        時間切れ時の自動行動
 *     bot(M, pi)            CPU の行動
 *     tick(M, t)?           ターン以外の時間処理（ダウト受付など）
 *     info(M, viewerPi)     HUD に出す場の情報（CustomTextStyling の配列）
 *     center(M)             卓中央の表示 { color, label, bg, deck }
 *     buttons(M, pi)        その人に出すボタン
 *     title(M, place, n)    順位の称号
 *     interactor(M, pi)?    pi の手札メッシュを操作できる pid（既定は本人）
 *   新しいゲームはこの形のオブジェクトを GAME_HANDLERS に追加するだけでよい。
 * ========================================================================= */
function S(str, color, bold, size) {
  var st = { color: color || CFG.colors.text };
  if (bold) st.fontWeight = "700";
  if (size) st.fontSize = size;
  return { str: str, style: st };
}
function btn(id, icon, key, desc) {
  return { id: id, icon: icon, keycode: key, description: desc };
}
var NAV_BTNS = [btn("left", "arrow-left", "ArrowLeft", "左へ"), btn("right", "arrow-right", "ArrowRight", "右へ")];
var SEL_BTN = btn("sel", "arrow-up", "ArrowUp", "カードを選択/解除");

/* ---------- (1) 大富豪 Daifugo ---------- */
function dfgStr(c) {
  if (isJoker(c)) return 99;
  return c.r >= 3 ? c.r : c.r + 13; // 3..K=3..13, A=14, 2=15
}
function dfgSort(hand) {
  var so = { S: 0, H: 1, D: 2, C: 3, X: 4 };
  hand.sort(function (a, b) {
    return dfgStr(a) - dfgStr(b) || so[a.s] - so[b.s];
  });
}
function dfgCombo(cards, kaidan) {
  if (!cards.length || cards.length > 13) return null;
  var nj = cards.filter(function (c) {
    return !isJoker(c);
  });
  if (!nj.length) return cards.length <= 6 ? { n: cards.length, str: 99, has8: false } : null;
  var same = true;
  for (var i = 1; i < nj.length; i++) if (nj[i].r !== nj[0].r) same = false;
  if (same && cards.length <= 6) return { n: cards.length, str: dfgStr(nj[0]), has8: nj[0].r === 8, r: nj[0].r };
  // 階段: 同じマークで数字が3枚以上続く（ジョーカーで穴埋めできる）
  if (!kaidan || cards.length < 3) return null;
  var st = nj
    .map(function (c) {
      if (c.s !== nj[0].s) return -1;
      return dfgStr(c);
    })
    .sort(function (a, b) {
      return a - b;
    });
  if (st[0] < 0) return null;
  for (var k = 1; k < st.length; k++) if (st[k] === st[k - 1]) return null;
  var lo = st[0],
    gaps = st[st.length - 1] - lo + 1 - st.length,
    jk = cards.length - nj.length;
  if (gaps > jk) return null;
  var hi = lo + cards.length - 1;
  if (hi > 15) lo -= hi - 15; // 余ったジョーカーは下に付ける
  return { n: cards.length, str: lo, seq: true, has8: lo <= 8 && lo + cards.length - 1 >= 8 };
}
// 強さが逆転しているか（革命 と 11バック の組み合わせ）
function dfgRev(M) {
  return !!M.d.rev !== !!M.d.jb;
}
// 出したカードのマーク（ジョーカー以外）を並べた文字列。縛りの判定に使う
function dfgSuits(cards) {
  return cards
    .filter(function (c) {
      return !isJoker(c);
    })
    .map(function (c) {
      return c.s;
    })
    .sort()
    .join("");
}
function dfgSuitOk(M, cards) {
  var lock = M.d.lock;
  if (!lock || !M.d.field) return true;
  var su = dfgSuits(cards);
  for (var i = 0; i < su.length; i++) if (lock.indexOf(su[i]) < 0) return false;
  return true;
}
function dfgBeats(M, combo, cards) {
  var f = M.d.field;
  if (!f) return true;
  if (combo.n !== f.n || !!combo.seq !== !!f.seq) return false;
  // 砂嵐: 3 を3枚で何にでも勝てる
  if (M.opt.sandstorm && combo.n === 3 && combo.r === 3 && cards && !cards.some(isJoker)) return true;
  // スペ3返し: ジョーカー1枚にはスペードの3が勝つ
  if (M.opt.spade3 && f.str === 99 && f.n === 1 && cards && cards.length === 1 && cards[0].s === "S" && cards[0].r === 3) return true;
  if (combo.str === 99) return f.str !== 99;
  if (f.str === 99) return false;
  return dfgRev(M) ? combo.str < f.str : combo.str > f.str;
}
function dfgWeak(M, str) {
  // 小さいほど弱い（革命を考慮）。ジョーカーは常に最強
  if (str === 99) return 1000;
  return dfgRev(M) ? -str : str;
}
/* ---- 大富豪 CPU ----
 *   出せる手をすべて作り、点数を付けて一番良い手を選ぶ。
 *   ・出たカードを覚えていて、「もう誰にも返されない手」（最強の手）を判定する
 *   ・弱いカードから捨てる / ペアや3枚組を崩さない / 強いカード（2・ジョーカー・8）は温存する
 *   ・残り手数が少なくなったら、最強の手で親を取ってから最後の手で上がる
 *   ・相手が上がりそうなら出し惜しみせず止めに行く / 反則上がりを避ける */
function dfgIdx(M, c) {
  if (isJoker(c)) return 14;
  var st = dfgStr(c); // 3..15
  return dfgRev(M) ? 15 - st : st - 3; // 0(最弱)..12(最強)
}
function dfgIsControl(M, c) {
  return isJoker(c) || dfgIdx(M, c) >= 12;
}
// 自分から見て、まだ見えていないカード（相手の手札にあり得るカード）の数字ごとの枚数
function dfgUnseen(M, pi) {
  var cnt = {},
    jk = M.opt.jokers || 0;
  for (var r = 1; r <= 13; r++) cnt[r] = 4;
  var seen = (M.d.played || []).concat(M.players[pi].hand);
  seen.forEach(function (c) {
    if (isJoker(c)) jk--;
    else cnt[c.r]--;
  });
  cnt.jk = Math.max(0, jk);
  return cnt;
}
// この手（同じ数字 n 枚）に勝てる手が、相手側に残っている可能性があるか
function dfgCanBeBeaten(M, pi, combo, cards) {
  if (combo.seq) return true; // 階段は判定が難しいので慎重に
  if (M.opt.eightCut && combo.has8) return false;
  var un = dfgUnseen(M, pi);
  if (combo.str === 99) return M.opt.spade3 && combo.n === 1 && un[3] > 0 && !M.players[pi].hand.some(function (c) { return c.s === "S" && c.r === 3; });
  for (var r = 1; r <= 13; r++) {
    var st = r >= 3 ? r : r + 13;
    var stronger = dfgRev(M) ? st < combo.str : st > combo.str;
    if (stronger && un[r] + un.jk >= combo.n) return true;
  }
  return un.jk >= combo.n && combo.n > 0;
}
function dfgMoves(M, pi) {
  var p = M.players[pi],
    hand = p.hand,
    out = [];
  var jokers = hand.filter(isJoker);
  var groups = dfgGroups(hand);
  var maxN = 6;
  groups.forEach(function (gr) {
    for (var k = 1; k <= Math.min(gr.cards.length, maxN); k++) {
      out.push(gr.cards.slice(0, k));
      for (var j = 1; j <= jokers.length && k + j <= maxN; j++) out.push(gr.cards.slice(0, k).concat(jokers.slice(0, j)));
    }
  });
  for (var j2 = 1; j2 <= jokers.length; j2++) out.push(jokers.slice(0, j2));
  if (M.opt.kaidan) {
    ["S", "H", "D", "C"].forEach(function (su) {
      var cs = hand
        .filter(function (c) {
          return c.s === su;
        })
        .sort(function (a, b) {
          return dfgStr(a) - dfgStr(b);
        });
      for (var i = 0; i < cs.length; i++) {
        var run = [cs[i]];
        for (var k2 = i + 1; k2 < cs.length && dfgStr(cs[k2]) === dfgStr(run[run.length - 1]) + 1; k2++) {
          run.push(cs[k2]);
          if (run.length >= 3) out.push(run.slice());
        }
        // ジョーカーで1か所の穴を埋めた階段（例: 4 _ 6 + ジョーカー）
        if (jokers.length) {
          var jr = [cs[i]],
            used = false;
          for (var k3 = i + 1; k3 < cs.length; k3++) {
            var gap = dfgStr(cs[k3]) - dfgStr(jr[jr.length - 1]);
            if (gap === 1) jr.push(cs[k3]);
            else if (gap === 2 && !used) {
              used = true;
              jr.push(jokers[0], cs[k3]);
            } else break;
            if (used && jr.length >= 3) out.push(jr.slice());
          }
        }
      }
    });
  }
  // 縛りでマークが合わない場合、同じ数字の別のマークで作り直す
  if (M.d.lock && M.d.field) {
    groups.forEach(function (gr) {
      var ok = gr.cards.filter(function (c) {
        return M.d.lock.indexOf(c.s) >= 0;
      });
      if (ok.length && ok.length < gr.cards.length) out.push(ok.slice(0, M.d.field.n));
    });
  }
  return out.filter(function (cards) {
    var combo = dfgCombo(cards, M.opt.kaidan);
    return combo && dfgBeats(M, combo, cards) && dfgSuitOk(M, cards);
  });
}
function dfgBotMove(M, pi) {
  var p = M.players[pi],
    hand = p.hand,
    f = M.d.field,
    g = M.opt;
  var moves = dfgMoves(M, pi);
  if (!moves.length) return null;
  var minOpp = 99;
  M.players.forEach(function (q, qi) {
    if (qi !== pi && !q.out) minOpp = Math.min(minOpp, q.hand.length);
  });
  var danger = minOpp <= 2;
  var groupsNow = dfgGroups(hand);
  var rankCount = {};
  hand.forEach(function (c) {
    if (!isJoker(c)) rankCount[c.r] = (rankCount[c.r] || 0) + 1;
  });
  var best = null,
    bestScore = -1e9;
  moves.forEach(function (cards) {
    var combo = dfgCombo(cards, g.kaidan);
    var left = hand.length - cards.length;
    var rest = hand.filter(function (c) {
      return cards.indexOf(c) < 0;
    });
    var restGroups = dfgGroups(rest).length + (rest.some(isJoker) ? 1 : 0);
    var sc = 0;
    var avg = 0,
      ctrl = 0,
      jk = 0;
    cards.forEach(function (c) {
      avg += dfgIdx(M, c);
      if (dfgIsControl(M, c)) ctrl++;
      if (isJoker(c)) jk++;
    });
    avg /= cards.length;
    // 上がり
    if (left === 0) {
      if (g.foulFinish && dfgFoul(M, cards)) sc -= 500;
      else sc += 1000;
    }
    // 弱いカードを捨てるほど良い。たくさん捨てるほど良い
    sc += (12 - avg) * 1.6 + cards.length * 2.2;
    // 組を崩すのは損（同じ数字を残す）
    if (!combo.seq) {
      var nj = cards.filter(function (c) {
        return !isJoker(c);
      });
      if (nj.length) {
        var have = rankCount[nj[0].r] || 0;
        if (nj.length < have) sc -= 6 + (have - nj.length) * 2;
      }
    }
    // ジョーカーを数合わせに使うのは損
    if (jk && cards.length > jk) sc -= 9 * jk;
    // 強いカードは温存（終盤・危険時は使う）
    var late = rest.length <= 4 || danger;
    if (!late) sc -= ctrl * 5 + jk * 4;
    // 最強の手（誰にも返せない）なら親を取れる
    var top = !dfgCanBeBeaten(M, pi, combo, cards);
    if (top && left > 0) {
      sc += late ? 14 : 4;
      if (restGroups <= 2) sc += restGroups <= 1 ? 60 : 12; // 次の親で残りを全部出して上がれる
    }
    // 8切り・砂嵐・スペ3返しで親を取る
    if (g.eightCut && combo.has8 && left > 0) sc += restGroups <= 2 ? 25 : f ? 9 : 2;
    if (g.revolution && combo.n >= 4 && !combo.seq) {
      // 革命で自分が有利になるか（弱いカードが多いか）
      var weakN = rest.filter(function (c) {
        return !isJoker(c) && dfgIdx(M, c) <= 5;
      }).length;
      var strongN = rest.filter(function (c) {
        return !isJoker(c) && dfgIdx(M, c) >= 8;
      }).length;
      sc += (weakN - strongN) * 4;
    }
    if (g.sevenPass && !combo.seq && combo.r === 7 && left > 0) sc += 5 * Math.min(cards.length, left);
    if (g.tenDiscard && !combo.seq && combo.r === 10 && left > 0) sc += 5 * Math.min(cards.length, left);
    if (combo.seq) sc += 6;
    if (CFG.bots.ruleAware) sc += dfgRuleBonus(M, pi, cards, combo, rest, restGroups, f, danger);
    else if (g.foulFinish && rest.length && rest.length <= 2 && dfgFoul(M, rest)) sc -= 30;
    // 返しやすい場では最小限の強さで返す
    if (f) sc -= Math.max(0, avg - dfgIdx(M, f.cards.filter(function (c) { return !isJoker(c); })[0] || f.cards[0])) * 0.4;
    if (sc > bestScore) {
      bestScore = sc;
      best = cards;
    }
  });
  if (f) {
    // パスの価値: 手札が多く、強いカードしか出せないならパス
    var passScore = danger ? -40 : -4;
    if (groupsNow.length <= 2) passScore -= 10;
    if (bestScore < passScore) return null;
  }
  return best;
}
/* ローカルルールごとの損得（CPU 用）。cards を出したときの追加点 */
function dfgRuleBonus(M, pi, cards, combo, rest, restGroups, f, danger) {
  var g = M.opt,
    sc = 0,
    n = M.players.length;
  var rk = combo.seq ? 0 : combo.r || 0;
  var leftN = rest.length;
  var un = dfgUnseen(M, pi);
  var weakCount = function (hand, rev) {
    // rev=true のとき、強さが逆になった後の弱いカード数
    var w = 0;
    hand.forEach(function (c) {
      if (isJoker(c)) return;
      var i = dfgIdx(M, c);
      if (rev) i = 12 - i;
      if (i <= 4) w++;
    });
    return w;
  };
  // 次の番の人・その次の人
  var nextP = nextActive(M, pi, M.dir);
  var nextN = nextP >= 0 && nextP !== pi ? M.players[nextP].hand.length : 99;
  // 11バック: J を出すと場が流れるまで逆転。自分の残りが逆転後に強くなるなら得
  if (g.jBack && rk === 11 && leftN) {
    var before = weakCount(rest, false),
      after = weakCount(rest, true);
    sc += (before - after) * 3;
  }
  // スペ3返し: ジョーカー単体を3♠で返すと親が取れる。それ以外で3♠を使うのは、相手にジョーカーが残っている間はもったいない
  var hasS3 = cards.some(function (c) {
    return c.s === "S" && c.r === 3;
  });
  if (g.spade3 && hasS3) {
    if (f && f.str === 99 && f.n === 1) sc += 30 + (restGroups <= 2 ? 30 : 0);
    else if (un.jk > 0 && leftN > 2) sc -= 10;
  }
  // ジョーカー単体は、相手に3♠が残っているとスペ3返しされる
  if (g.spade3 && combo.str === 99 && combo.n === 1 && un[3] > 0 && !rest.some(function (c) { return c.s === "S" && c.r === 3; })) sc -= 6;
  // 砂嵐: 3 の3枚で3枚出しの場に勝って親を取る
  if (g.sandstorm && rk === 3 && combo.n === 3 && !cards.some(isJoker)) {
    if (f && f.n === 3 && !f.seq) sc += 30;
    else if (!f) sc -= 8; // 親のときに使うのはもったいない（最弱の3枚になる）
  }
  // 5飛ばし: 次の人が上がりそうなら飛ばせると得
  if (g.fiveSkip && rk === 5 && leftN) sc += nextN <= 2 ? 15 : 3 * cards.length;
  // 9リバース: 向きを変えると、上がりそうな人に回らないなら得
  if (g.nineReverse && rk === 9 && leftN) {
    var prevP = nextActive(M, pi, -M.dir);
    var prevN = prevP >= 0 && prevP !== pi ? M.players[prevP].hand.length : 99;
    if (nextN <= 2 && prevN > nextN) sc += 15;
    else if (prevN <= 2 && nextN > prevN) sc -= 15;
  }
  // 7渡し / 10捨て: 弱いカード（自動で弱い順に選ばれる）を手放せる
  if ((g.sevenPass && rk === 7) || (g.tenDiscard && rk === 10)) {
    var gone = dfgWeakest(M, rest, cards.length);
    // 本当に弱いカード（3〜5 くらい）を手放せるときだけ得。そうでなければ 7 / 10 は返し札として残す
    gone.forEach(function (c) {
      sc += Math.max(0, 4 - dfgIdx(M, c)) * 1.5 - 1;
    });
    // 7渡し: 上がりそうな次の人にカードを押し付けて止める
    if (rk === 7 && g.sevenPass && nextN <= 2) sc += 12;
  }
  // 縛り: 同じマークを続けて縛ると、自分がそのマークを多く持っていれば得
  if (g.shibari && f && !M.d.lock && !combo.seq) {
    var su = dfgSuits(cards);
    if (su && su.length === cards.length && su === dfgSuits(f.cards)) {
      var follow = rest.filter(function (c) {
        return su.indexOf(c.s) >= 0 && (dfgRev(M) ? dfgStr(c) < combo.str : dfgStr(c) > combo.str);
      }).length;
      sc += 4 + follow * 2;
    }
  }
  // 反則上がり: 最後に残すと上がれないカードは、親のうちに処理しておく
  if (g.foulFinish) {
    var bad = rest.filter(function (c) {
      return dfgFoul(M, [c]);
    }).length;
    if (leftN && bad === leftN) sc -= 25 + bad * 5; // 残りが禁止カードだけになる
  }
  return sc;
}
// 手札から弱い順に n 枚
function dfgWeakest(M, hand, n) {
  return hand
    .slice()
    .sort(function (a, b) {
      return dfgWeak(M, dfgStr(a)) - dfgWeak(M, dfgStr(b));
    })
    .slice(0, n);
}
// 反則上がりになるカードを含むか
function dfgFoul(M, cards) {
  var strong = dfgRev(M) ? 3 : 2;
  return cards.some(function (c) {
    return isJoker(c) || c.r === strong || (M.opt.eightCut && c.r === 8) || (M.opt.spade3 && c.s === "S" && c.r === 3);
  });
}
// 場を流す（8切り・全員パス・スペ3返しなど）
function dfgClear(M) {
  M.d.field = null;
  M.d.passes = 0;
  M.d.lock = "";
  M.d.jb = false;
}
function dfgGroups(hand) {
  var map = {},
    out = [];
  for (var i = 0; i < hand.length; i++) {
    var c = hand[i];
    if (isJoker(c)) continue;
    if (!map[c.r]) {
      map[c.r] = { str: dfgStr(c), cards: [] };
      out.push(map[c.r]);
    }
    map[c.r].cards.push(c);
  }
  return out;
}
function dfgAfterPass(M, pi) {
  var last = M.d.last;
  var lastActive = last >= 0 && !M.players[last].out;
  var need = activeCount(M) - (lastActive ? 1 : 0);
  if (M.d.passes >= need) {
    dfgClear(M);
    var leader = lastActive ? last : nextActive(M, last >= 0 ? last : pi, M.dir);
    addLog(M, "全員パス。" + M.players[leader].name + " から再開。");
    setTurn(M, leader);
  } else setTurn(M, nextActive(M, pi, M.dir));
}

var DAIFUGO = {
  key: "daifugo",
  name: "大富豪",
  howto: "場と同じ枚数で強いカードを出す。3が最弱・2が最強・ジョーカーは最強。8切り、4枚出しで革命。",
  ui: "multi",
  setup: function (M) {
    var deck = shuffle(trumpDeck(M.opt.jokers));
    dealAll(M, deck);
    M.players.forEach(function (p) {
      dfgSort(p.hand);
    });
    M.d = { field: null, rev: false, jb: false, lock: "", last: -1, passes: 0, fouls: [], played: [] };
    M.dir = 1;
    var st = -1;
    M.players.forEach(function (p, i) {
      p.hand.forEach(function (c) {
        if (c.s === "D" && c.r === 3) st = i;
      });
    });
    if (st < 0) st = rint(M.players.length);
    addLog(M, M.players[st].name + " が 3" + CFG.suitSymbols.D + " を持っているので先攻です。");
    setTurn(M, st);
  },
  act: function (M, pi, a) {
    var p = M.players[pi];
    var g = M.opt;
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (a.type === "pass") {
      if (!M.d.field) return "親なのでパスできません。好きなカードを出してください。";
      M.d.passes++;
      addLog(M, p.name + " はパス。");
      dfgAfterPass(M, pi);
      return true;
    }
    if (a.type !== "play") return "カードを選んで Z で出す / X でパス。";
    var cards = findCards(p.hand, a.ids || []);
    if (!cards || !cards.length) return "先にカードを選んでください（上矢印 またはカードを右クリック）。";
    var combo = dfgCombo(cards, g.kaidan);
    if (!combo) return g.kaidan ? "同じ数字か、同じマークで3枚以上続く数字（階段）を出してください。" : "同じ数字のカードだけ出せます（ジョーカーは代用可）。";
    if (!dfgBeats(M, combo, cards)) {
      var f = M.d.field;
      return combo.n !== f.n ? f.n + " 枚で出してください。" : "弱すぎます。" + (dfgRev(M) ? "より弱い（逆転中）" : "より強い") + "カードが必要です。";
    }
    if (!dfgSuitOk(M, cards)) return "縛り中です。" + M.d.lock.split("").map(function (k) { return CFG.suitSymbols[k]; }).join("") + " のカードしか出せません。";
    var prevField = M.d.field;
    var s3 = g.spade3 && prevField && prevField.str === 99 && prevField.n === 1 && cards.length === 1 && cards[0].s === "S" && cards[0].r === 3;
    var su = dfgSuits(cards);
    if (g.shibari && prevField && !M.d.lock && su && su.length === cards.length && su === dfgSuits(prevField.cards)) {
      M.d.lock = su;
      addLog(M, "縛り！ " + su.split("").map(function (k) { return CFG.suitSymbols[k]; }).join("") + " しか出せません。", true, CFG.colors.accent);
    }
    var sand = g.sandstorm && combo.n === 3 && combo.r === 3 && !cards.some(isJoker);
    removeCards(p.hand, cards);
    M.d.played = M.d.played.concat(cards);
    M.d.field = { n: combo.n, str: combo.str, seq: !!combo.seq, cards: cards };
    M.d.last = pi;
    M.d.passes = 0;
    addLog(M, p.name + ": " + cardsText(cards));
    if (g.revolution && combo.n >= 4) {
      M.d.rev = !M.d.rev;
      addLog(M, M.d.rev ? "革命！ 強さが逆転しました。" : "革命返し！ 強さが元に戻りました。", true, CFG.colors.gold);
      tableSound(M.T, "levelup", 0.5, 0.7);
    }
    var rk = combo.seq ? null : cards.filter(function (c) { return !isJoker(c); })[0];
    // 7渡し: 出した枚数だけ弱いカードを次の人に渡す / 10捨て: 出した枚数だけ弱いカードを捨てる
    if (rk && p.hand.length && ((g.sevenPass && rk.r === 7) || (g.tenDiscard && rk.r === 10))) {
      var give = dfgWeakest(M, p.hand, cards.length);
      removeCards(p.hand, give);
      if (rk.r === 7) {
        var to = nextActive(M, pi, M.dir);
        if (to !== pi) {
          M.players[to].hand = M.players[to].hand.concat(give);
          dfgSort(M.players[to].hand);
          addLog(M, "7渡し！ " + p.name + " が " + M.players[to].name + " に " + give.length + " 枚渡しました。", true, CFG.colors.accent);
        }
      } else {
        M.d.played = M.d.played.concat(give);
        addLog(M, "10捨て！ " + p.name + " が " + give.length + " 枚捨てました。", true, CFG.colors.accent);
      }
    }
    if (!p.hand.length) {
      if (g.foulFinish && dfgFoul(M, cards)) {
        // 反則上がり: ジョーカー・2（革命中は3）・8 で上がると最下位
        p.out = true;
        p.foul = true;
        M.d.fouls = (M.d.fouls || []).concat([pi]);
        addLog(M, "反則上がり！ " + p.name + " は最下位になります。", true, CFG.colors.warn);
      } else finishPlayer(M, pi);
    }
    if (activeCount(M) <= 1) {
      endMatch(M, false);
      return true;
    }
    if ((g.eightCut && combo.has8) || s3 || sand) {
      dfgClear(M);
      var lead = p.out ? nextActive(M, pi, M.dir) : pi;
      addLog(M, (s3 ? "スペ3返し！" : sand ? "砂嵐！" : "8切り！") + " 場が流れました。" + M.players[lead].name + " から再開。", true, CFG.colors.accent);
      setTurn(M, lead);
      return true;
    }
    if (g.nineReverse && rk && rk.r === 9) {
      M.dir *= -1;
      addLog(M, "9リバース！ 順番が逆回りになりました。", true, CFG.colors.accent);
    }
    if (g.jBack && rk && rk.r === 11) {
      M.d.jb = !M.d.jb;
      addLog(M, "11バック！ 場が流れるまで強さが逆になります。", true, CFG.colors.gold);
    }
    var nx = nextActive(M, pi, M.dir);
    if (g.fiveSkip && rk && rk.r === 5) {
      for (var sk = 0; sk < cards.length && activeCount(M) > 2; sk++) {
        if (nx === pi) break;
        addLog(M, "5飛ばし！ " + M.players[nx].name + " を飛ばします。");
        nx = nextActive(M, nx, M.dir);
      }
    }
    setTurn(M, nx);
    return true;
  },
  timeout: function (M, pi) {
    var p = M.players[pi];
    if (M.d.field) return DAIFUGO.act(M, pi, { type: "pass" });
    var best = null;
    p.hand.forEach(function (c) {
      if (!best || dfgWeak(M, dfgStr(c)) < dfgWeak(M, dfgStr(best))) best = c;
    });
    if (best) DAIFUGO.act(M, pi, { type: "play", ids: [best.id] });
  },
  bot: function (M, pi) {
    var mv = dfgBotMove(M, pi);
    if (!mv) return DAIFUGO.act(M, pi, { type: "pass" });
    var r = DAIFUGO.act(M, pi, { type: "play", ids: mv.map(function (c) { return c.id; }) });
    if (r !== true && M.d.field) DAIFUGO.act(M, pi, { type: "pass" });
  },
  info: function (M) {
    var C = CFG.colors;
    var out = [S("場: ", C.dim)];
    if (M.d.field) {
      M.d.field.cards.forEach(function (c) {
        out = out.concat(cardToks(c, "hud", "15px"));
        out.push(S(" "));
      });
    } else out.push(S("なし（何でも出せる）", C.dim));
    out.push(S("\n"));
    if (M.d.rev) out.push(S("革命中\n", C.gold, true));
    if (M.d.jb) out.push(S("11バック中\n", C.gold, true));
    if (dfgRev(M)) out.push(S("今は弱いカードが強い\n", C.gold));
    if (M.d.lock) out.push(S("縛り: " + M.d.lock.split("").map(function (k) { return CFG.suitSymbols[k]; }).join("") + "\n", C.accent, true));
    return out;
  },
  center: function (M) {
    if (!M.d.field) return { color: CFG.render.pileWhite, label: [S("場なし", "#333333", true)].concat(M.d.rev ? [S(" 革命", "#b8860b", true)] : []), bg: CFG.colors.tagBg };
    var fc = M.d.field.cards;
    var rep = fc.filter(function (c) {
      return !isJoker(c);
    })[0] || fc[0];
    var lbl = [];
    fc.forEach(function (c) {
      lbl = lbl.concat(cardToks(c, "tag"));
      lbl.push(S(" ", "#333333"));
    });
    if (M.d.rev) lbl.push(S("革命", "#b8860b", true));
    return { card: rep, label: fc.length > 1 || M.d.rev ? lbl : [], bg: CFG.colors.tagBg };
  },
  buttons: function (M, pi) {
    var b = NAV_BTNS.concat([SEL_BTN]);
    if (M.turn === pi) {
      b.push(btn("play", "check", "KeyZ", "選んだカードを出す"));
      if (M.d.field) b.push(btn("pass", "ban", "KeyX", "パス"));
    }
    return b;
  },
  hint: function (M, pi) {
    return M.turn === pi ? (M.d.field ? "カードを選んで Z 出す / X パス" : "親です: カードを選んで Z で出す") : "矢印と上キーで先に選んでおけます";
  },
  title: function (M, place, n) {
    if (place === 1) return "大富豪";
    if (place === n) return "大貧民";
    if (n >= 4 && place === 2) return "富豪";
    if (n >= 4 && place === n - 1) return "貧民";
    return "平民";
  },
};

/* ---------- (2) ババ抜き Old Maid ---------- */
function omDiscardPairs(hand) {
  var byRank = {},
    removed = 0;
  hand.forEach(function (c) {
    if (isJoker(c)) return;
    (byRank[c.r] = byRank[c.r] || []).push(c);
  });
  for (var r in byRank) {
    var list = byRank[r];
    var pairs = Math.floor(list.length / 2) * 2;
    removeCards(hand, list.slice(0, pairs));
    removed += pairs;
  }
  return removed;
}
function omTarget(M) {
  if (M.turn < 0) return -1;
  var t = nextActive(M, M.turn, 1);
  return t === M.turn ? -1 : t;
}
var OLDMAID = {
  key: "oldmaid",
  name: "ババ抜き",
  howto: "次の人から1枚引き、ペアは捨てる。最後にジョーカーを持っていたら負け！",
  ui: "pick",
  setup: function (M) {
    var deck = shuffle(trumpDeck(1));
    dealAll(M, deck);
    var total = 0;
    M.players.forEach(function (p) {
      total += omDiscardPairs(p.hand);
      shuffle(p.hand);
    });
    M.d = { discarded: total };
    addLog(M, "捨てたペア: " + total / 2 + " 組");
    M.players.forEach(function (p, i) {
      if (!p.hand.length) finishPlayer(M, i);
    });
    if (activeCount(M) <= 1) return endMatch(M, false);
    var starters = [];
    M.players.forEach(function (p, i) {
      if (!p.out) starters.push(i);
    });
    setTurn(M, pickOne(starters));
  },
  act: function (M, pi, a) {
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (a.type !== "pick") return "引くカードを選んでください（矢印＋Z、またはカードを右クリック）。";
    var ti = omTarget(M);
    if (ti < 0) return "引ける相手がいません。";
    var p = M.players[pi],
      tg = M.players[ti];
    var idx = clamp(a.index | 0, 0, tg.hand.length - 1);
    var card = tg.hand.splice(idx, 1)[0];
    if (!card) return "そこにカードはありません。";
    var pair = null;
    if (!isJoker(card)) {
      for (var i = 0; i < p.hand.length; i++) if (!isJoker(p.hand[i]) && p.hand[i].r === card.r) pair = p.hand[i];
    }
    if (pair) {
      removeCards(p.hand, [pair]);
      M.d.discarded += 2;
    } else p.hand.push(card);
    shuffle(p.hand);
    shuffle(tg.hand);
    msg(p.pid, cardText(card) + " を引きました" + (pair ? "。ペアを捨てました。" : "。"), pair ? CFG.colors.good : CFG.colors.text);
    msg(tg.pid, p.name + " があなたの " + cardText(card) + " を引きました。", CFG.colors.dim);
    addLog(M, p.name + " が " + tg.name + " から引きました" + (pair ? "（ペア！）" : ""));
    if (!tg.hand.length) finishPlayer(M, ti);
    if (!p.hand.length) finishPlayer(M, pi);
    if (activeCount(M) <= 1) {
      M.players.forEach(function (q) {
        if (!q.out) addLog(M, q.name + " がジョーカーを持ったまま負け！", true, CFG.colors.warn);
      });
      endMatch(M, false);
      return true;
    }
    setTurn(M, nextActive(M, pi, 1));
    return true;
  },
  timeout: function (M, pi) {
    var ti = omTarget(M);
    if (ti >= 0) OLDMAID.act(M, pi, { type: "pick", index: rint(M.players[ti].hand.length) });
  },
  bot: function (M, pi) {
    OLDMAID.timeout(M, pi);
  },
  interactor: function (M, pi) {
    // ババ抜きでは「引く人」が相手の手札を右クリックで選べる
    if (M.turn < 0 || M.over) return null;
    if (omTarget(M) !== pi) return null;
    var dr = M.players[M.turn];
    return dr.pid && !dr.auto ? dr.pid : null;
  },
  interactPrompt: "このカードを引く",
  info: function (M, vpi) {
    var C = CFG.colors;
    var out = [S("捨てたペア: " + M.d.discarded / 2 + " 組\n", C.dim)];
    var ti = omTarget(M);
    if (ti >= 0 && M.turn >= 0) out.push(S(M.players[M.turn].name + " → " + M.players[ti].name + " から引く\n", C.text));
    if (vpi >= 0 && vpi === M.turn && ti >= 0) {
      var p = PL[M.players[vpi].pid];
      var n = M.players[ti].hand.length;
      var cur = p ? clamp(p.pickCur, 0, n - 1) : 0;
      out.push(S(M.players[ti].name + " から引くカード:\n", C.accent, true));
      for (var i = 0; i < n; i++) {
        out.push(S(i === cur ? ">[" + (i + 1) + "]< " : " [" + (i + 1) + "]  ", i === cur ? C.gold : C.text, i === cur));
        if (i % 8 === 7) out.push(S("\n"));
      }
      out.push(S("\n"));
    }
    return out;
  },
  center: function (M) {
    return { color: CFG.render.pileWhite, label: [S("ペア " + M.d.discarded / 2 + "組", "#333333", true)], bg: CFG.colors.tagBg };
  },
  buttons: function (M, pi) {
    if (M.turn !== pi) return [];
    return NAV_BTNS.concat([btn("play", "hand", "KeyZ", "選んだカードを引く")]);
  },
  hint: function (M, pi) {
    return M.turn === pi ? "矢印で選んで Z で引く（相手のカードを右クリックでも可）" : "自分の番を待ってください";
  },
  title: function (M, place, n) {
    if (place === n) return "負け";
    return place === 1 ? "1抜け" : "セーフ";
  },
};

/* ---------- (3) UNO ---------- */
function unoTop(M) {
  return M.d.disc[M.d.disc.length - 1];
}
function unoCanPlay(M, c) {
  if (M.d.stack) return c.v === M.d.stackV; // 重ね中は同じ +2 / +4 だけ
  return c.c === "W" || c.c === M.d.color || c.v === unoTop(M).v;
}
function unoSort(hand) {
  var co = { R: 0, B: 1, Y: 2, G: 3, W: 4 };
  var vo = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "S", "R", "D2", "W", "W4"];
  hand.sort(function (a, b) {
    return co[a.c] - co[b.c] || vo.indexOf(a.v) - vo.indexOf(b.v);
  });
}
/* ---- UNO CPU ----
 *   ・相手が山札を引いた時の色を覚えて「その色を持っていない」と推理する
 *   ・次の人が残り少ないときは +2 / +4 / スキップ / リバースで止める
 *   ・ワイルドは最後の切り札として温存し、色は「自分が多く持ち、次の人が持っていない色」を選ぶ
 *   ・大きい数字（点数の高いカード）から先に出す */
function unoNextDanger(M, pi) {
  var nx = nextActive(M, pi, M.dir);
  return nx >= 0 && nx !== pi ? M.players[nx].hand.length : 99;
}
function unoBotColor(M, pi, hand) {
  var nx = nextActive(M, pi, M.dir);
  var lacks = (M.d.lacks && M.d.lacks[nx]) || {};
  var best = null,
    bs = -1e9;
  UNO_COLORS.forEach(function (k) {
    var sc = 0;
    hand.forEach(function (c) {
      if (c.c === k) sc += 3 + (/^[0-9]$/.test(c.v) ? Number(c.v) / 10 : 1);
    });
    if (lacks[k]) sc += 4;
    sc += Math.random() * 0.5;
    if (sc > bs) {
      bs = sc;
      best = k;
    }
  });
  return best;
}
function unoBotPick(M, pi) {
  var p = M.players[pi];
  var playable = p.hand.filter(function (c) {
    return unoCanPlay(M, c);
  });
  if (!playable.length) return null;
  var nx = nextActive(M, pi, M.dir);
  var nxN = unoNextDanger(M, pi);
  var lacks = (M.d.lacks && M.d.lacks[nx]) || {};
  var colorCnt = { R: 0, B: 0, Y: 0, G: 0, W: 0 };
  p.hand.forEach(function (c) {
    colorCnt[c.c]++;
  });
  var minOpp = 99;
  M.players.forEach(function (q, qi) {
    if (qi !== pi && !q.out) minOpp = Math.min(minOpp, q.hand.length);
  });
  var best = null,
    bs = -1e9;
  playable.forEach(function (c) {
    var sc = 0,
      act = c.v === "S" || c.v === "R" || c.v === "D2" || c.v === "W4";
    if (M.d.stack) sc += 100; // 重ね返しは常に良い
    if (c.c === "W") sc -= p.hand.length <= 2 ? -5 : c.v === "W4" ? 25 : 18; // ワイルドは温存
    else {
      sc += colorCnt[c.c] * 2; // 多く持っている色を続ける
      if (lacks[c.c]) sc += 6; // 次の人が持っていない色
      if (/^[0-9]$/.test(c.v)) sc += Number(c.v) * 0.4; // 点の高いカードから
    }
    if (nxN <= 2) {
      if (act) sc += 40; // 次の人の上がりを止める
      if (c.v === "W4") sc += 30;
    } else if (act) sc -= 2; // 平時は記号カードを少し温存
    if (c.v === "R" && minOpp <= 2 && nxN > 2) sc -= 6; // 逆回りで危ない人に回さない
    // 最後の2枚: 残りが出しやすい形にする（ワイルドを残すのが理想）
    if (p.hand.length === 2) {
      var other = p.hand[0] === c ? p.hand[1] : p.hand[0];
      if (other.c === "W") sc += 20;
      if (other.c === c.c || other.v === c.v) sc += 10;
    }
    sc += Math.random();
    if (sc > bs) {
      bs = sc;
      best = c;
    }
  });
  return best;
}
function unoBestColor(hand) {
  var cnt = { R: 0, B: 0, Y: 0, G: 0 },
    best = pickOne(UNO_COLORS);
  hand.forEach(function (c) {
    if (c.c !== "W") cnt[c.c]++;
  });
  UNO_COLORS.forEach(function (k) {
    if (cnt[k] > cnt[best]) best = k;
  });
  return best;
}
function unoDraw(M, pi, n) {
  var p = M.players[pi],
    got = [];
  for (var i = 0; i < n; i++) {
    if (!M.d.draw.length) {
      var top = M.d.disc.pop();
      M.d.draw = shuffle(M.d.disc);
      M.d.disc = [top];
      if (M.d.draw.length) addLog(M, "山札を切り直しました。");
    }
    if (!M.d.draw.length) break;
    var c = M.d.draw.pop();
    p.hand.push(c);
    got.push(c);
  }
  delete M.d.declared[pi];
  delete M.d.due[pi];
  unoSort(p.hand);
  return got;
}
function unoAfterPlay(M, pi, card) {
  var g = M.opt;
  var p = M.players[pi];
  M.d.drawn = -1;
  M.d.pend = null;
  if (M.d.lacks && M.d.lacks[pi] && card.c !== "W") delete M.d.lacks[pi][card.c];
  addLog(M, p.name + ": " + cardText(card) + (card.c === "W" ? " -> " + UNO_COLOR_NAME[M.d.color] : ""));
  if (!p.hand.length) {
    finishPlayer(M, pi);
    if (!g.playUntilOne || activeCount(M) <= 1) {
      endMatch(M, true);
      return;
    }
  } else if (p.hand.length === 1) {
    if (M.d.declared[pi]) addLog(M, p.name + ": UNO！", true, CFG.colors.gold);
    else M.d.due[pi] = now() + CFG.timing.unoGraceSec * 1000;
  }
  delete M.d.declared[pi];
  var v = card.v;
  if (v === "R") {
    M.dir *= -1;
    addLog(M, "リバース！");
    if (activeCount(M) === 2 && !p.out) return setTurn(M, pi);
    return setTurn(M, nextActive(M, pi, M.dir));
  }
  if (v === "S" || v === "D2" || v === "W4") {
    var vi = nextActive(M, pi, M.dir);
    if ((v === "D2" || v === "W4") && g.stack) {
      // 重ねありルール: 次の人に回す。重ねられなければ合計を引く
      M.d.stack = (M.d.stack || 0) + (v === "D2" ? 2 : 4);
      M.d.stackV = v;
      addLog(M, M.players[vi].name + " は " + M.d.stack + " 枚引くか、" + (v === "D2" ? "+2" : "+4") + " を重ねる。", true, CFG.colors.warn);
      return setTurn(M, vi);
    }
    if (v === "D2" || v === "W4") {
      var k = v === "D2" ? 2 : 4;
      unoDraw(M, vi, k);
      addLog(M, M.players[vi].name + " は " + k + " 枚引いてスキップ。");
    } else addLog(M, M.players[vi].name + " はスキップ。");
    return setTurn(M, nextActive(M, vi, M.dir));
  }
  setTurn(M, nextActive(M, pi, M.dir));
}
var UNO = {
  key: "uno",
  name: "UNO",
  howto: "同じ色か同じ数字・記号を出す。ワイルドで色を変更。残り1枚で UNO 宣言（V）！",
  ui: "single",
  setup: function (M) {
    var deck = shuffle(unoDeck());
    var hs = M.opt.handSize || 7;
    M.players.forEach(function (p) {
      for (var i = 0; i < hs; i++) p.hand.push(deck.pop());
      unoSort(p.hand);
    });
    var first = deck.pop();
    var guard = 0;
    while (!/^[0-9]$/.test(first.v) && guard++ < 200) {
      deck.unshift(first);
      first = deck.pop();
    }
    M.d = { draw: deck, disc: [first], color: first.c, drawn: -1, pend: null, declared: {}, due: {}, stack: 0, stackV: "" };
    M.dir = 1;
    addLog(M, "最初のカード: " + cardText(first));
    setTurn(M, rint(M.players.length));
  },
  act: function (M, pi, a) {
    var p = M.players[pi];
    if (a.type === "uno") {
      if (p.hand.length === 2 && M.turn === pi) {
        M.d.declared[pi] = true;
        msg(p.pid, "UNO 宣言しました。カードを出してください。", CFG.colors.good);
        return true;
      }
      if (p.hand.length === 1 && M.d.due[pi]) {
        delete M.d.due[pi];
        addLog(M, p.name + ": UNO！", true, CFG.colors.gold);
        return true;
      }
      return "UNO は「自分の番で残り2枚のとき」か「残り1枚になった直後」に宣言できます。";
    }
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (M.phase === "color") {
      if (a.type !== "color" || UNO_COLORS.indexOf(a.color) < 0) return "先に色を選んでください（1〜4キー）。";
      M.d.color = a.color;
      unoAfterPlay(M, pi, M.d.pend);
      return true;
    }
    if (a.type === "play") {
      var cards = findCards(p.hand, a.ids || []);
      if (!cards || cards.length !== 1) return "カードを1枚選んでください。";
      var c = cards[0];
      if (M.phase === "drawn" && c.id !== M.d.drawn) return "引いたカードだけ出せます。出さない場合は X でパス。";
      if (!unoCanPlay(M, c)) return "出せません。色（" + UNO_COLOR_NAME[M.d.color] + "）か数字・記号を合わせてください。";
      removeCards(p.hand, [c]);
      M.d.disc.push(c);
      if (c.c === "W") {
        if (a.color && UNO_COLORS.indexOf(a.color) >= 0) M.d.color = a.color;
        else {
          M.d.pend = c;
          setPhase(M, "color");
          return true;
        }
      } else M.d.color = c.c;
      unoAfterPlay(M, pi, c);
      return true;
    }
    if (a.type === "draw") {
      if (M.phase !== "turn") return "もう引きました。Z で出すか X でパス。";
      if (M.d.stack) {
        var nst = M.d.stack;
        M.d.stack = 0;
        M.d.stackV = "";
        unoDraw(M, pi, nst);
        addLog(M, p.name + " は " + nst + " 枚引きました。", true, CFG.colors.dim);
        setTurn(M, nextActive(M, pi, M.dir));
        return true;
      }
      // 出せるカードがなくて引いた → その色を持っていないと推理できる（CPU の記憶）
      if (!p.hand.some(function (c) { return unoCanPlay(M, c); })) {
        M.d.lacks = M.d.lacks || {};
        (M.d.lacks[pi] = M.d.lacks[pi] || {})[M.d.color] = true;
      }
      var got = unoDraw(M, pi, 1);
      // 出せるまで引くルール
      if (M.opt.drawUntil) {
        var cnt = got.length;
        while (got.length && !unoCanPlay(M, got[0]) && cnt < 40) {
          got = unoDraw(M, pi, 1);
          cnt += got.length;
        }
        if (cnt > 1) addLog(M, p.name + " は出せるまで " + cnt + " 枚引きました。");
        if (cnt > 1 && got.length) {
          var pp2 = PL[p.pid];
          if (pp2) pp2.cursor = p.hand.indexOf(got[0]);
          M.d.drawn = got[0].id;
          setPhase(M, "drawn");
          return true;
        }
      }
      if (!got.length) {
        addLog(M, "引けるカードがありません。");
        setTurn(M, nextActive(M, pi, M.dir));
        return true;
      }
      msg(p.pid, cardText(got[0]) + " を引きました。", CFG.colors.dim);
      addLog(M, p.name + " が1枚引きました。");
      if (unoCanPlay(M, got[0])) {
        M.d.drawn = got[0].id;
        var pp = PL[p.pid];
        if (pp) pp.cursor = p.hand.indexOf(got[0]);
        setPhase(M, "drawn");
      } else setTurn(M, nextActive(M, pi, M.dir));
      return true;
    }
    if (a.type === "pass") {
      if (M.phase !== "drawn") return "先に X で1枚引いてください。";
      addLog(M, p.name + " はパス。");
      M.d.drawn = -1;
      setTurn(M, nextActive(M, pi, M.dir));
      return true;
    }
    return "Z で出す / X で引く";
  },
  tick: function (M, t) {
    for (var k in M.d.due) {
      if (t < M.d.due[k]) continue;
      var pi = Number(k);
      delete M.d.due[k];
      var p = M.players[pi];
      if (!p || p.out || p.hand.length !== 1) continue;
      var pen = M.opt.unoPenalty || 0;
      if (pen > 0) {
        unoDraw(M, pi, pen);
        addLog(M, p.name + " は UNO 宣言忘れ！ " + pen + " 枚追加。", true, CFG.colors.warn);
      } else addLog(M, p.name + " は残り1枚！", true, CFG.colors.gold);
    }
  },
  timeout: function (M, pi) {
    var p = M.players[pi];
    if (M.phase === "color") return UNO.act(M, pi, { type: "color", color: unoBestColor(p.hand) });
    if (M.phase === "drawn") return UNO.act(M, pi, { type: "pass" });
    UNO.act(M, pi, { type: "draw" });
    if (!M.over && M.turn === pi && M.phase === "drawn") UNO.act(M, pi, { type: "pass" });
  },
  bot: function (M, pi) {
    var p = M.players[pi];
    if (M.phase === "color") return UNO.act(M, pi, { type: "color", color: unoBotColor(M, pi, p.hand) });
    if (M.phase === "drawn") {
      var dc = findCards(p.hand, [M.d.drawn]);
      // 引いたカードは基本出す。+4 / ワイルドは手札が多いときは温存
      if (dc && unoCanPlay(M, dc[0]) && !(dc[0].c === "W" && p.hand.length > 4 && unoNextDanger(M, pi) > 2)) {
        if (p.hand.length === 2) M.d.declared[pi] = Math.random() < 0.97;
        var rest0 = p.hand.filter(function (c) { return c !== dc[0]; });
        return UNO.act(M, pi, { type: "play", ids: [dc[0].id], color: unoBotColor(M, pi, rest0) });
      }
      return UNO.act(M, pi, { type: "pass" });
    }
    var pick = unoBotPick(M, pi);
    if (!pick) return UNO.act(M, pi, { type: "draw" });
    if (p.hand.length === 2) M.d.declared[pi] = Math.random() < 0.97;
    var rest = p.hand.filter(function (c) {
      return c !== pick;
    });
    return UNO.act(M, pi, { type: "play", ids: [pick.id], color: unoBotColor(M, pi, rest) });
  },
  info: function (M) {
    var C = CFG.colors;
    var out = [S("場札: ", C.dim)].concat(cardToks(unoTop(M), "hud", "15px"));
    out.push(S("   色: ", C.dim));
    out.push(S(UNO_COLOR_NAME[M.d.color].toUpperCase(), C.uno[M.d.color], true));
    out.push(S("\n向き: " + (M.dir > 0 ? ">> 時計回り" : "<< 反時計回り") + "   山札: " + M.d.draw.length + "\n", C.dim));
    if (M.d.stack) out.push(S("重ね中: " + M.d.stack + " 枚\n", C.warn, true));
    return out;
  },
  center: function (M) {
    var top = unoTop(M);
    return {
      card: top,
      label: top.c === "W" ? [S("色: " + UNO_COLOR_NAME[M.d.color], "#ffffff", true)] : [],
      bg: top.c === "W" ? "#1c1c1c" : CFG.colors.uno[top.c],
      deck: "山札 " + M.d.draw.length,
    };
  },
  buttons: function (M, pi) {
    var p = M.players[pi];
    var b = [];
    var canUno = (M.turn === pi && p.hand.length === 2) || (p.hand.length === 1 && M.d.due[pi]);
    if (M.turn === pi && M.phase === "color") {
      return [
        btn("c_R", "circle", "Digit1", "赤"),
        btn("c_B", "circle", "Digit2", "青"),
        btn("c_Y", "circle", "Digit3", "黄"),
        btn("c_G", "circle", "Digit4", "緑"),
      ];
    }
    b = b.concat(NAV_BTNS);
    if (M.turn === pi) {
      if (M.phase === "drawn") {
        b.push(btn("play", "check", "KeyZ", "引いたカードを出す"));
        b.push(btn("pass", "ban", "KeyX", "パス"));
      } else {
        b.push(btn("play", "check", "KeyZ", "カードを出す"));
        b.push(btn("draw", "layer-group", "KeyX", M.d.stack ? M.d.stack + " 枚引く" : "山札から引く"));
      }
    }
    if (canUno) b.push(btn("uno", "bell", "KeyV", "UNO 宣言！"));
    return b;
  },
  hint: function (M, pi) {
    if (M.turn !== pi) return "自分の番を待ってください";
    if (M.phase === "color") return "色を選択: 1 赤  2 青  3 黄  4 緑";
    if (M.phase === "drawn") return "Z 引いたカードを出す / X パス";
    if (M.d.stack) return M.d.stack + " 枚の攻撃！ 同じカードを重ねる(Z) か X で引く";
    return "矢印で選んで Z 出す / X または山札を右クリックで引く";
  },
  title: function (M, place) {
    return place === 1 ? "優勝" : place + "位";
  },
};

/* ---------- (4) ダウト Doubt ---------- */
function dbtSort(hand) {
  hand.sort(function (a, b) {
    return a.r - b.r || (a.s < b.s ? -1 : 1);
  });
}
function dbtEnd(M) {
  M.hold = false;
  M.phase = "turn";
  M.d.bots = [];
}
function dbtNext(M, fromPi) {
  M.d.turns++;
  var lim = M.opt.maxTurns || 0;
  if (lim && M.d.turns >= lim) {
    addLog(M, "ターン上限に達しました。手札の少ない順に決着。", true, CFG.colors.gold);
    return endMatch(M, true);
  }
  M.d.rank = (M.d.rank % 13) + 1;
  setTurn(M, nextActive(M, fromPi, 1));
}
function dbtResolve(M, qi) {
  var L = M.d.last;
  if (!L) return;
  var q = M.players[qi],
    pl = M.players[L.pi];
  var lie = L.cards.some(function (c) {
    return c.r !== L.rank;
  });
  var n = M.d.pile.length;
  var taker = lie ? pl : q;
  addLog(M, q.name + " がダウト！ 中身: " + cardsText(L.cards), true, CFG.colors.accent);
  addLog(M, (lie ? "嘘でした！ " : "本当でした！ ") + taker.name + " が場の " + n + " 枚を引き取ります。", true, lie ? CFG.colors.good : CFG.colors.warn);
  // 表になったカードと、それを持っていった人を全員が覚える
  var ti = M.players.indexOf(taker);
  M.d.known = (M.d.known || []).concat(
    L.cards.map(function (c) {
      return { id: c.id, r: c.r, to: ti };
    })
  );
  taker.hand = taker.hand.concat(M.d.pile);
  dbtSort(taker.hand);
  M.d.pile = [];
  M.d.last = null;
  dbtEnd(M);
  tableSound(M.T, "uiClick", 0.6, 0.6);
  if (!lie && !pl.hand.length) {
    finishPlayer(M, L.pi);
    return endMatch(M, true);
  }
  dbtNext(M, L.pi);
}
function dbtNoDoubt(M) {
  var L = M.d.last;
  M.d.last = null;
  dbtEnd(M);
  if (L && !M.players[L.pi].hand.length) {
    finishPlayer(M, L.pi);
    return endMatch(M, true);
  }
  dbtNext(M, L ? L.pi : M.turn);
}
/* ---- ダウト CPU ----
 *   ・自分の手札と、ダウトで表になったカード（誰が持っていったか）を覚える
 *   ・宣言枚数が「残りの可能な枚数」を超えたら確実な嘘としてダウト
 *   ・それ以外は超幾何分布で「その枚数を本当に持っていた確率」を計算して判断 */
function dbtLieProb(M, bi, ci, rank, n) {
  var b = M.players[bi],
    cp = M.players[ci];
  var acc = b.hand.filter(function (c) {
    return c.r === rank;
  }).length;
  var accAll = 0;
  (M.d.known || []).forEach(function (k) {
    if (k.to === ci || k.to === bi) return;
    accAll++;
    if (k.r === rank) acc++;
  });
  var K = Math.max(0, 4 - acc); // 宣言した人が持ち得る枚数
  if (n > K) return 1;
  var N = Math.max(1, 52 - b.hand.length - accAll); // 見えていないカード
  var h = Math.min(N, cp.hand.length + n); // 出す前の手札
  // P(X >= n), X ~ 超幾何(N, K, h)
  var comb = function (a, k) {
    if (k < 0 || k > a) return 0;
    var r = 1;
    for (var i = 1; i <= k; i++) r = (r * (a - k + i)) / i;
    return r;
  };
  var tot = comb(N, h),
    pt = 0;
  for (var x = n; x <= Math.min(K, h); x++) pt += (comb(K, x) * comb(N - K, h - x)) / tot;
  return clamp(1 - pt, 0, 1);
}
function dbtChoose(M, pi, bluffy) {
  var p = M.players[pi],
    rank = M.d.rank,
    max = M.opt.maxCards || 4;
  var truth = p.hand.filter(function (c) {
    return c.r === rank;
  });
  if (truth.length) {
    var pick = truth.slice(0, max);
    // 本当のカードに嘘を1枚混ぜる（場が小さく、ばれても痛くないときだけ）。混ぜるのは次に回ってくるまで遠い数字
    if (bluffy && pick.length < max && pick.length <= 2 && p.hand.length > pick.length + 3 && M.d.pile.length < 6 && Math.random() < 0.3) {
      var far = null,
        fd = -1;
      p.hand.forEach(function (c) {
        var d = (c.r - rank + 13) % 13;
        if (c.r !== rank && d > fd) {
          fd = d;
          far = c;
        }
      });
      if (far) pick.push(far);
    }
    return pick;
  }
  // 次に回ってくるまで最も遠い数字のカードを嘘で出す
  var best = null,
    bd = -1;
  p.hand.forEach(function (c) {
    var d = (c.r - rank + 13) % 13;
    if (d > bd) {
      bd = d;
      best = c;
    }
  });
  return best ? [best] : [];
}
var DOUBT = {
  key: "doubt",
  name: "ダウト",
  howto: "指定の数字として1〜4枚を裏向きで出す。嘘もOK。怪しいと思ったら C でダウト！",
  ui: "multi",
  setup: function (M) {
    var deck = shuffle(trumpDeck(0));
    dealAll(M, deck);
    M.players.forEach(function (p) {
      dbtSort(p.hand);
    });
    M.d = { pile: [], rank: 1, last: null, end: 0, bots: [], turns: 0 };
    setTurn(M, rint(M.players.length));
  },
  act: function (M, pi, a) {
    var p = M.players[pi];
    if (a.type === "doubt") {
      if (M.phase !== "doubt" || !M.d.last) return "今はダウトできません。";
      if (M.d.last.pi === pi) return "自分にはダウトできません。";
      dbtResolve(M, pi);
      return true;
    }
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (M.phase !== "turn") return "ダウト受付が終わるまで待ってください。";
    if (a.type !== "play") return "1〜" + M.opt.maxCards + " 枚選んで Z を押してください。";
    var cards = findCards(p.hand, a.ids || []);
    if (!cards || !cards.length) return "先にカードを選んでください（上矢印 またはカードを右クリック）。";
    if (cards.length > (M.opt.maxCards || 4)) return "出せるのは最大 " + M.opt.maxCards + " 枚です。";
    removeCards(p.hand, cards);
    if (M.d.known)
      M.d.known = M.d.known.filter(function (k) {
        return !cards.some(function (c) {
          return c.id === k.id;
        });
      });
    M.d.pile = M.d.pile.concat(cards);
    M.d.last = { pi: pi, cards: cards, rank: M.d.rank };
    addLog(M, p.name + ": 「" + RANK_TXT[M.d.rank] + "」を " + cards.length + " 枚", true, CFG.colors.text);
    // ダウトできる人間がいなければ受付時間を短縮（CPU だけの待ち時間を減らす）
    var humanCanDoubt = M.players.some(function (q, qi) {
      return qi !== pi && !q.out && q.pid && !q.auto;
    });
    var win = (humanCanDoubt ? CFG.timing.doubtSec : Math.min(1.5, CFG.timing.doubtSec)) * 1000;
    M.d.end = now() + win;
    M.hold = true;
    setPhase(M, "doubt");
    // CPU のダウト判断
    M.d.bots = [];
    M.players.forEach(function (b, bi) {
      if (bi === pi || b.out || !b.bot) return;
      var pl = dbtLieProb(M, bi, pi, M.d.rank, cards.length);
      var left = p.hand.length;
      // 上がり間際は甘く、場が大きいとき（外すと痛い）は慎重に
      var th = left === 0 ? 0.3 : left <= 2 ? 0.45 : 0.6;
      th += Math.min(0.2, M.d.pile.length * 0.01);
      var sure = pl >= 0.999;
      if (sure || (pl > th && Math.random() < 0.85)) M.d.bots.push({ pi: bi, at: now() + (sure ? rnd(300, Math.min(1500, win - 200)) : rnd(Math.min(900, win / 2), win - 200)) });
    });
    return true;
  },
  tick: function (M, t) {
    if (M.phase !== "doubt") return;
    for (var i = 0; i < M.d.bots.length; i++) {
      if (t >= M.d.bots[i].at && !M.players[M.d.bots[i].pi].out) return dbtResolve(M, M.d.bots[i].pi);
    }
    if (t >= M.d.end) dbtNoDoubt(M);
  },
  timeout: function (M, pi) {
    var c = dbtChoose(M, pi, false);
    if (c.length)
      DOUBT.act(M, pi, {
        type: "play",
        ids: c.map(function (x) {
          return x.id;
        }),
      });
  },
  bot: function (M, pi) {
    var c = dbtChoose(M, pi, true);
    if (c.length)
      DOUBT.act(M, pi, {
        type: "play",
        ids: c.map(function (x) {
          return x.id;
        }),
      });
  },
  info: function (M) {
    var C = CFG.colors;
    var out = [S("次の数字: ", C.dim), S(RANK_TXT[M.d.rank], C.gold, true, "16px"), S("   場: " + M.d.pile.length + " 枚\n", C.dim)];
    if (M.phase === "doubt" && M.d.last) {
      var L = M.d.last;
      var secs = Math.max(0, Math.ceil((M.d.end - now()) / 1000));
      out.push(S(M.players[L.pi].name + " が「" + RANK_TXT[L.rank] + "」を " + L.cards.length + " 枚  ダウト？ 残り" + secs + "秒\n", C.accent, true));
    }
    return out;
  },
  center: function (M) {
    var lbl = [S("場 " + M.d.pile.length + "枚", "#ffffff", true)];
    if (M.phase === "doubt" && M.d.last) lbl.push(S("  宣言 " + RANK_TXT[M.d.last.rank] + "x" + M.d.last.cards.length, "#ffd24a", true));
    else lbl.push(S("  次 " + RANK_TXT[M.d.rank], "#ffd24a", true));
    return { color: CFG.render.backTrump, label: lbl, bg: "#1d2b5c" };
  },
  buttons: function (M, pi) {
    var b = [];
    if (M.phase === "doubt" && M.d.last && M.d.last.pi !== pi) b.push(btn("doubt", "hand", "KeyC", "ダウト！"));
    b = b.concat(NAV_BTNS, [SEL_BTN]);
    if (M.turn === pi && M.phase === "turn") b.push(btn("play", "check", "KeyZ", "「" + RANK_TXT[M.d.rank] + "」として出す"));
    return b;
  },
  hint: function (M, pi) {
    if (M.phase === "doubt") return M.d.last && M.d.last.pi !== pi ? "嘘だと思ったら C でダウト！" : "ダウト待ち...";
    return M.turn === pi ? "1〜4枚選んで Z で「" + RANK_TXT[M.d.rank] + "」として出す" : "自分の番を待ってください";
  },
  title: function (M, place) {
    return place === 1 ? "優勝" : place + "位";
  },
};

var GAME_HANDLERS = { daifugo: DAIFUGO, oldmaid: OLDMAID, uno: UNO, doubt: DOUBT };

/* =========================================================================
 * [9] RENDER  3Dメッシュ / HUD / ボタン
 * ========================================================================= */
function createMesh(type, opts, pos, info) {
  var id = null;
  // 屋内（ホールの屋根の下）では Box が暗く見えるので、色に合わせて少し自己発光させる
  var gl = CFG.render.glow;
  if (type === "Box" && gl && opts.diffuseColor && !opts.emissiveColor)
    opts.emissiveColor = opts.diffuseColor.map(function (c) {
      return Math.round(c * gl);
    });
  try {
    id = api.attemptCreateMeshEntity(type, opts, "");
  } catch (e) {
    logErr("createMesh", e);
  }
  if (!id) return null;
  try {
    api.setPosition(id, pos[0], pos[1], pos[2]);
  } catch (e) {}
  info.id = id;
  MESH[id] = info;
  MESH_COUNT++;
  hideFromOthers(id, info.t);
  if (TABLES[info.t]) TABLES[info.t].meshN++;
  return id;
}
function killMesh(id) {
  if (!id) return;
  delete VISBASE[id];
  try {
    api.deleteMeshEntity(id);
  } catch (e) {}
  if (MESH[id]) {
    if (TABLES[MESH[id].t]) TABLES[MESH[id].t].meshN--;
    delete MESH[id];
    MESH_COUNT--;
  }
}
function setAll(id, key, val) {
  try {
    api.setTargetedPlayerSettingForEveryone(id, key, val, true);
  } catch (e) {}
}
/* ---- 見える範囲: 着席中の人には自分の卓のメッシュだけを見せる（ボードゲーム卓に座っている人にはカードの卓を見せない） ----
 *   VISBASE[id] = { own: 本人だけ見える, hf: この人には見せない }（手札など、もともと見える人が決まっているメッシュ） */
var VISBASE = {};
function seatHides(pid, t) {
  if (BG.isSeated(pid)) return true;
  var p = PL[pid];
  return !!p && p.t >= 0 && p.t !== t;
}
function baseSee(id, pid) {
  var b = VISBASE[id];
  if (!b) return true;
  if (b.own) return b.own === pid;
  return b.hf !== pid;
}
function hideFromOthers(id, t) {
  for (var pid in PL) if (seatHides(pid, t)) setFor(pid, id, "canSee", false);
}
// 着席状態が変わった人だけ付け直す（updateUi から呼ぶ）
function refreshCardVis(p) {
  var key = p.t + "|" + (BG.isSeated(p.pid) ? "b" : "");
  if (key === p.visKey) return;
  p.visKey = key;
  for (var id in MESH) setFor(p.pid, id, "canSee", !seatHides(p.pid, MESH[id].t) && baseSee(id, p.pid));
}
function setFor(pid, id, key, val) {
  if (!pid) return;
  try {
    api.setOtherEntitySetting(pid, id, key, val);
  } catch (e) {}
}
function labelObj(content, bg, border) {
  var o = { content: content };
  if (bg) o.backgroundColor = bg;
  if (border && CFG.render.labelSetting === "nameTagInfo") o.border = { colour: border, style: "solid" };
  return o;
}

// 席の目印は手札の邪魔にならないよう、手札の右横に置く
function seatMarkerPos(T, si) {
  var s = T.seats[si];
  var d = snapDir(s.dir);
  var u = [-d[1], d[0]];
  var R = CFG.render;
  if (R.handFlat) {
    // 寝かせた手札の右手前（卓の縁）に置き、カメラの視界の端に来るようにする
    var fs = R.flatWidth / 2 + 0.2;
    return [T.c[0] + s.dir[0] * (T.r - 0.15) + u[0] * fs, T.c[1] + 0.2, T.c[2] + s.dir[1] * (T.r - 0.15) + u[1] * fs];
  }
  var side = R.fanWidth / 2 + 0.25;
  return [T.c[0] + s.dir[0] * (T.r - 0.3) + u[0] * side, T.c[1] + 0.2, T.c[2] + s.dir[1] * (T.r - 0.3) + u[1] * side];
}
function renderSeats(T) {
  var R = CFG.render,
    M = T.match;
  for (var si = 0; si < T.seats.length; si++) {
    var seat = T.seats[si];
    if (!seat.marker) {
      seat.marker = createMesh("BloxdBlock", { blockName: R.seatBlocks.empty, size: 0.3, hideDist: R.hideDist + 16 }, seatMarkerPos(T, si), { type: "seat", t: T.i, s: si });
      seat.mBlock = R.seatBlocks.empty;
      seat.mKey = "";
      if (!seat.marker) continue;
      setAll(seat.marker, "interactable", true);
      setAll(seat.marker, "interactionPrompt", "ここに座る");
    }
    var pl = null,
      pi = -1;
    if (M) for (var k = 0; k < M.players.length; k++) if (M.players[k].si === si) {
      pl = M.players[k];
      pi = k;
    }
    var name = pl ? pl.name : seat.pid ? prec(seat.pid).name : seat.bot || "";
    var isTurn = M && !M.over && pi >= 0 && M.turn === pi;
    var block = !name ? R.seatBlocks.empty : pl && pl.out ? R.seatBlocks.out : isTurn ? R.seatBlocks.turn : (pl && pl.bot) || (!pl && seat.bot) ? R.seatBlocks.bot : R.seatBlocks.human;
    var txt;
    if (!name) txt = M ? null : [S((si + 1) + "番席 - 空き", "#555555", true)]; // 試合中の空席はラベルを出さない
    else {
      txt = [S(si + 1 + " ", "#777777", true), S(name, "#111111", true)];
      if (pl) {
        if (pl.out) txt.push(S("  " + pl.place + "位", "#2e7d32", true));
        else txt.push(S("  [" + pl.hand.length + "]", "#1d2b5c", true));
      } else if (T.state === "vote" && T.votes[seat.pid]) txt.push(S("  投票済", "#2e7d32", true));
      if (isTurn) txt.unshift(S("> ", "#c62828", true));
    }
    var key = JSON.stringify(txt) + block + (seat.pid || "");
    if (key !== seat.mKey) {
      seat.mKey = key;
      if (block !== seat.mBlock) {
        try {
          api.updateMeshEntity(seat.marker, "BloxdBlock", { blockName: block, size: 0.3, hideDist: R.hideDist + 16 });
        } catch (e) {}
        seat.mBlock = block;
      }
      var lo = txt ? labelObj(txt, isTurn ? "#fff3b0" : "#f0f0f0", isTurn ? "#ffb300" : null) : null;
      setAll(seat.marker, R.labelSetting, lo);
      // 自分の席のラベルは自分には見せない（手札の邪魔になるため）
      if (seat.mHid && seat.mHid !== seat.pid && PL[seat.mHid]) setFor(seat.mHid, seat.marker, R.labelSetting, lo);
      seat.mHid = seat.pid || null;
      if (seat.pid) setFor(seat.pid, seat.marker, R.labelSetting, null);
    }
  }
}

/* ---- カード表面の描画（ブロックを並べたピクセル文字） ---- */
var FONT = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["1", "1", "1", "1", "1"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "001", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"],
  J: ["001", "001", "001", "101", "111"],
  Q: ["111", "101", "101", "111", "011"],
  K: ["101", "110", "100", "110", "101"],
  "+": ["000", "010", "111", "010", "000"],
};
var ICON = {
  skip: ["01110", "10011", "10101", "11001", "01110"],
  rev: ["00010", "11111", "00010", "01000", "11111", "01000"],
};
var SUIT_PIX = {
  H: ["11011", "11111", "11111", "01110", "00100"],
  D: ["00100", "01110", "11111", "01110", "00100"],
  S: ["00100", "01110", "11111", "11111", "00100"],
  C: ["01110", "01110", "11111", "11111", "00100"],
};
// UNO の記号（本家の絵柄に寄せたドット絵）
var UNO_PIX = {
  card: ["111", "111", "111", "111"], // 小さいカード（+2 / +4 の絵）
  cardIn: ["1", "1"], // 小さいカードの中の色
};
var RECT_CACHE = {};
// 1 のマスを長方形にまとめる（メッシュ数を減らす）
function pixRects(rows) {
  var key = rows.join("/");
  if (RECT_CACHE[key]) return RECT_CACHE[key];
  var h = rows.length,
    w = rows[0].length,
    used = {},
    out = [];
  var on = function (x, y) {
    return rows[y][x] === "1" && !used[y * w + x];
  };
  for (var y = 0; y < h; y++)
    for (var x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      var ww = 1;
      while (x + ww < w && on(x + ww, y)) ww++;
      var hh = 1;
      for (;;) {
        if (y + hh >= h) break;
        var ok = true;
        for (var k = 0; k < ww; k++) if (!on(x + k, y + hh)) ok = false;
        if (!ok) break;
        hh++;
      }
      for (var yy = y; yy < y + hh; yy++) for (var xx = x; xx < x + ww; xx++) used[yy * w + xx] = true;
      out.push({ x: x, y: y, w: ww, h: hh });
    }
  RECT_CACHE[key] = out;
  return out;
}
function textRows(str) {
  var rows = ["", "", "", "", ""];
  for (var i = 0; i < str.length; i++) {
    var g = FONT[str[i]];
    if (!g) continue;
    for (var r = 0; r < 5; r++) rows[r] += (i ? "0" : "") + g[r];
  }
  return rows;
}
// カード1枚の表面の設計図。
//   frame: 外側の色 / inner: 内側の面の色 / layers: { rows, block, px, x, y, z } (x,y はカード中心からの左上位置, z は重ね順)
function faceSpec(c, suits) {
  var R = CFG.render;
  var W = R.cardW,
    H = R.cardH,
    m = R.faceMargin;
  var x0 = -W / 2 + m,
    yt = H / 2 - m;
  var L = [];
  var addText = function (rows, block, y, maxW) {
    var px = Math.min(R.glyphPx, (maxW || (rows[0].length > 3 ? R.glyphW * 1.3 : R.glyphW)) / rows[0].length);
    L.push({ rows: rows, block: block, px: px, x: x0, y: y });
    return rows.length * px;
  };
  var B = R.glyphBlocks;
  if (c.t === "U") {
    var white = B.white,
      body = R.unoBody[c.c];
    var spec = { frame: R.unoEdge, inner: body, layers: L };
    if (c.v === "W" || c.v === "W4") {
      var top = yt;
      if (c.v === "W4") {
        // +4: 左上に「+4」、その下に4色の小さいカードを段違いに並べる
        top -= addText(textRows("+4"), white, yt, R.glyphW) + R.suitGap;
        var q = R.suitPx * 1.2;
        ["Y", "B", "R", "G"].forEach(function (k, i) {
          L.push({ rows: UNO_PIX.card, block: B.uno[k], px: q, x: x0 + i * q * 1.6, y: top - (i % 2 ? q * 1.3 : 0), z: i });
        });
      } else {
        // ワイルド: 4色の四角（本家の楕円の代わり）
        var q2 = R.glyphPx * 1.4;
        ["R", "B", "Y", "G"].forEach(function (k, i) {
          L.push({ rows: ["1"], block: B.uno[k], px: q2, x: x0 + (i % 2) * q2, y: top - Math.floor(i / 2) * q2 });
        });
      }
      return spec;
    }
    if (c.v === "D2") {
      // +2: 左上に「+2」、その下に白いふちの小さいカード2枚
      var t2 = yt - addText(textRows("+2"), white, yt, R.glyphW) - R.suitGap;
      var q3 = R.suitPx * 1.4;
      L.push({ rows: UNO_PIX.card, block: white, px: q3, x: x0, y: t2, z: 0 });
      L.push({ rows: UNO_PIX.card, block: white, px: q3, x: x0 + q3 * 2, y: t2 - q3 * 1.5, z: 1 });
      L.push({ rows: UNO_PIX.cardIn, block: B.uno[c.c], px: q3, x: x0 + q3 * 3, y: t2 - q3 * 2.5, z: 2 });
      return spec;
    }
    var rows = c.v === "S" ? ICON.skip : c.v === "R" ? ICON.rev : textRows(c.v);
    addText(rows, white, yt, c.v === "S" || c.v === "R" ? R.glyphW * 1.2 : null);
    return spec;
  }
  var blk = isJoker(c) ? B.joker : isRedSuit(c) ? B.red : B.black;
  // 数字は左上に大きく、マークはその下に少し離して描く
  var hgt = addText(textRows(isJoker(c) ? "JK" : RANK_TXT[c.r]), blk, yt);
  if (suits && !isJoker(c)) L.push({ rows: SUIT_PIX[c.s], block: blk, px: R.suitPx, x: x0, y: yt - hgt - R.suitGap });
  return { frame: isJoker(c) ? R.frameJoker : isRedSuit(c) ? R.frameRed : R.frameBlack, inner: R.faceWhite, layers: L };
}
var COST_CACHE = {};
function cardCost(c, suits) {
  var k = (c.t === "U" ? c.c + c.v : c.s + c.r) + (suits ? "s" : "");
  if (COST_CACHE[k] == null) {
    var n = 2;
    faceSpec(c, suits).layers.forEach(function (l) {
      n += pixRects(l.rows).length;
    });
    COST_CACHE[k] = n;
  }
  return COST_CACHE[k];
}

// 向き: upright(立てる, d=表面が向く水平方向) / flat(寝かせる)
function cardAxes(d, flat) {
  var mir = CFG.render.mirrorFaces ? -1 : 1;
  if (flat) return { N: [0, 1, 0], U: [mir, 0, 0], V: [0, 0, -1] };
  return { N: [d[0], 0, d[1]], U: [-d[1] * mir, 0, d[0] * mir], V: [0, 1, 0] };
}
// 卓の上に寝かせたカードの向き（d の席に座った人から正しく読める向き）
function flatAxes(d) {
  var a = cardAxes(d, false);
  return { N: [0, 1, 0], U: a.U, V: [-d[0], 0, -d[1]] };
}
function axisSize(ax, a, b, c) {
  return [0, 1, 2].map(function (i) {
    return Math.abs(ax.U[i]) * a + Math.abs(ax.V[i]) * b + Math.abs(ax.N[i]) * c;
  });
}
function vadd(p, ax, n, u, v) {
  return [0, 1, 2].map(function (i) {
    return p[i] + ax.N[i] * n + ax.U[i] * u + ax.V[i] * v;
  });
}
function anchorFix(off, size) {
  if (CFG.render.meshAnchor === "bottom") off[1] -= size[1] / 2;
  return off;
}
// カード1枚分のメッシュ群を作る。opt: { face, suits, owner(本人のみ表示), hideFor(この人には隠す), info }
function buildCard(T, card, pos, ax, opt) {
  var R = CFG.render;
  var g = { parts: [], pos: pos.slice(), body: null };
  var add = function (type, mopts, off, size) {
    var id = createMesh(type, mopts, [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2]], opt.info || { type: "part", t: T.i });
    if (!id) return false;
    if (opt.owner) {
      VISBASE[id] = { own: opt.owner };
      setAll(id, "canSee", false);
      setFor(opt.owner, id, "canSee", true);
    } else if (opt.hideFor) {
      VISBASE[id] = { hf: opt.hideFor };
      setFor(opt.hideFor, id, "canSee", false);
    }
    g.parts.push({ id: id, off: off });
    return id;
  };
  var spec = opt.face ? faceSpec(card, opt.suits) : null;
  var bodyCol = spec ? spec.frame : card && card.t === "U" ? R.backUno : R.backTrump;
  var bs = axisSize(ax, R.cardW, R.cardH, R.cardT);
  g.body = add("Box", { width: bs[0], height: bs[1], depth: bs[2], diffuseColor: bodyCol, hideDist: R.hideDist }, anchorFix([0, 0, 0], bs), bs);
  if (!g.body) return g;
  if (spec) {
    opt.info = { type: "part", t: T.i };
    // 枠の内側の白い面
    var is = axisSize(ax, R.cardW - 2 * R.border, R.cardH - 2 * R.border, 0.004);
    if (!add("Box", { width: is[0], height: is[1], depth: is[2], diffuseColor: spec.inner || R.faceWhite, hideDist: R.hideDist }, anchorFix(vadd([0, 0, 0], ax, R.cardT / 2 + 0.002, 0, 0), is), is)) return g;
    for (var li = 0; li < spec.layers.length; li++) {
      var L = spec.layers[li];
      var rs = pixRects(L.rows);
      for (var ri = 0; ri < rs.length; ri++) {
        var r = rs[ri];
        var cu = L.x + (r.x + r.w / 2) * L.px,
          cv = L.y - (r.y + r.h / 2) * L.px;
        var sz = axisSize(ax, r.w * L.px, r.h * L.px, R.pixT);
        var off = vadd([0, 0, 0], ax, R.cardT / 2 + 0.004 + R.pixT / 2 + (L.z || 0) * 0.003, cu, cv);
        if (!add("BloxdBlock", { blockName: L.block, size: sz, hideDist: R.hideDist }, anchorFix(off, sz), sz)) return g;
      }
    }
  }
  return g;
}
function moveCard(g, pos) {
  if (Math.abs(g.pos[0] - pos[0]) + Math.abs(g.pos[1] - pos[1]) + Math.abs(g.pos[2] - pos[2]) < 0.001) return;
  g.pos = pos.slice();
  for (var i = 0; i < g.parts.length; i++) {
    var o = g.parts[i].off;
    try {
      api.setPosition(g.parts[i].id, pos[0] + o[0], pos[1] + o[1], pos[2] + o[2]);
    } catch (e) {}
  }
}
function killCard(g) {
  if (!g) return;
  for (var i = 0; i < g.parts.length; i++) killMesh(g.parts[i].id);
  g.parts = [];
}

function seatView(T, si) {
  var v = T.view.seatv[si];
  if (!v) v = T.view.seatv[si] = { owner: null, faces: {}, stack: null, stackKey: "", cursor: null, backs: [] };
  return v;
}
function killSeatHand(T, si) {
  var v = T.view.seatv[si];
  if (!v) return;
  for (var k in v.faces) killCard(v.faces[k]);
  v.backs.forEach(killCard);
  killMesh(v.stack);
  killMesh(v.cursor);
  T.view.seatv[si] = null;
}
function clearTableView(T) {
  for (var si = 0; si < T.view.seatv.length; si++) killSeatHand(T, si);
  T.view.seatv = [];
  killCard(T.view.center);
  T.view.center = null;
  T.view.centerKey = "";
  T.view.labelKey = "";
  killMesh(T.view.pile);
  killMesh(T.view.deck);
  T.view.pile = null;
  T.view.deck = null;
  T.view.pileKey = "";
  T.view.pileCol = "";
  T.view.deckKey = "";
}

function snapDir(d) {
  return Math.abs(d[0]) >= Math.abs(d[1]) ? [d[0] > 0 ? 1 : -1, 0] : [0, d[1] > 0 ? 1 : -1];
}
// 手札の扇形（重ねて並べる）配置。左上の文字が見えるよう右のカードほど手前に置く
function fanPos(T, seat, k, n) {
  var R = CFG.render;
  var d = snapDir(seat.dir);
  var flat = R.handFlat;
  var ax = flat ? flatAxes(d) : cardAxes(d, false);
  var width = flat ? R.flatWidth : R.fanWidth,
    minStep = flat ? R.flatStep : R.minStep;
  var perRow = Math.max(1, Math.floor((width - R.cardW) / minStep) + 1);
  var rows = Math.ceil(n / perRow);
  var row = Math.floor(k / perRow);
  var inRow = row < rows - 1 ? perRow : n - row * perRow;
  var idx = k - row * perRow;
  var step = inRow > 1 ? Math.min(R.cardW + 0.03, (width - R.cardW) / (inRow - 1)) : 0;
  var off = (idx - (inRow - 1) / 2) * step;
  if (flat) {
    // 卓の上に寝かせて並べる。右のカードほど少し上に重ね、奥の段は手前の段の下にもぐらせる（左上の数字が必ず見える）
    var rr = T.r - R.fanInset - R.cardH / 2;
    var fb = [T.c[0] + seat.dir[0] * rr, T.c[1] + R.cardT / 2 + 0.006, T.c[2] + seat.dir[1] * rr];
    var lift = (rows - 1 - row) * (perRow * R.flatLayer + 0.02) + idx * R.flatLayer;
    return { pos: vadd(fb, ax, lift, off, row * R.flatRowStep), ax: ax, d: d, flat: true };
  }
  var base = [T.c[0] + seat.dir[0] * (T.r - R.fanInset), T.c[1] + R.cardH / 2 + 0.01 + row * R.rowRise, T.c[2] + seat.dir[1] * (T.r - R.fanInset)];
  return { pos: vadd(base, ax, -row * 0.3 + (idx - (inRow - 1) / 2) * R.fanDepth, off, 0), ax: ax, d: d };
}

/* 場のカードだけ大きく描くため、描画設定を一時的に拡大して呼ぶ */
function scaledRender(k, fn) {
  var R = CFG.render;
  if (k === 1) return fn();
  var big = {};
  for (var f in R) big[f] = R[f];
  ["cardW", "cardH", "border", "faceMargin", "glyphW", "glyphPx", "suitPx"].forEach(function (f) {
    big[f] = R[f] * k;
  });
  CFG.render = big;
  try {
    return fn();
  } finally {
    CFG.render = R;
  }
}
function renderCenter(T, M) {
  var R = CFG.render,
    V = T.view;
  var info = M.H.center(M);
  // 場のカード（全員に見える）を寝かせて表示。向きは「手番の人（人間）」に合わせる（CPU の番は前の向きのまま）
  var tp = M.players[M.turn];
  if (!tp || !tp.pid) tp = V.centerDir ? null : M.players.filter(function (q) {
    return q.pid;
  })[0];
  if (tp && T.seats[tp.si]) V.centerDir = snapDir(T.seats[tp.si].dir);
  var cdir = V.centerDir || [0, 1];
  var cax = flatAxes(cdir);
  var cpos = vadd([T.c[0], T.c[1] + R.cardT / 2 + 0.005, T.c[2]], cax, 0, -0.25, 0);
  var dpos = vadd([T.c[0], T.c[1] + 0.06, T.c[2]], cax, 0, 0.6, 0); // 山札は場のカードの右横
  var ck = info.card ? info.card.id + ":" + cdir : "";
  if (ck !== V.centerKey) {
    killCard(V.center);
    V.center = null;
    V.centerKey = ck;
    V.labelKey = "";
    if (info.card)
      V.center = scaledRender(R.centerScale || 1, function () {
        return buildCard(T, info.card, cpos, cax, { face: true, suits: true, info: { type: "pile", t: T.i } });
      });
  }
  // カードがないとき（ダウトの山・ババ抜きの捨て札）は箱で表示
  var col = info.color || R.pileWhite;
  if (!info.card) {
    var pos = [T.c[0], T.c[1] + 0.03, T.c[2]];
    if (!V.pile) {
      V.pile = createMesh("Box", { width: 0.3, height: 0.05, depth: 0.42, diffuseColor: col, hideDist: R.hideDist }, pos, { type: "pile", t: T.i });
      V.pileCol = JSON.stringify(col);
      V.pileKey = "";
    }
  } else if (V.pile) {
    killMesh(V.pile);
    V.pile = null;
    V.pileKey = "";
  }
  var labelTarget = info.card ? V.center && V.center.body : V.pile;
  if (labelTarget) {
    var lk = labelTarget + JSON.stringify(info.label || []) + info.bg;
    if (lk !== V.labelKey) {
      V.labelKey = lk;
      setAll(labelTarget, R.labelSetting, info.label && info.label.length ? labelObj(info.label, info.bg) : null);
    }
  }
  if (info.deck) {
    if (!V.deck) {
      V.deck = createMesh("Box", { width: 0.3, height: 0.12, depth: 0.42, diffuseColor: R.backUno, hideDist: R.hideDist }, dpos, { type: "deck", t: T.i });
      V.deckPos = dpos + "";
      if (V.deck) {
        setAll(V.deck, "interactable", true);
        setAll(V.deck, "interactionPrompt", "山札から引く");
      }
      V.deckKey = "";
    }
    if (V.deck && V.deckPos !== dpos + "") {
      V.deckPos = dpos + "";
      try {
        api.setPosition(V.deck, dpos[0], dpos[1], dpos[2]);
      } catch (e) {}
    }
    if (V.deck && V.deckKey !== info.deck) {
      V.deckKey = info.deck;
      setAll(V.deck, R.labelSetting, labelObj([S(info.deck, "#ffffff", true)], "#222222"));
    }
  } else if (V.deck) {
    killMesh(V.deck);
    V.deck = null;
  }
}

function renderHands(T, M) {
  var R = CFG.render;
  // ババ抜き: 引く人（人間）には、相手の手札を裏向きで1枚ずつ表示して選ばせる
  var omTi = -1,
    drawer = null;
  if (M.H.interactor && M.turn >= 0 && !M.over) {
    omTi = omTarget(M);
    drawer = omTi >= 0 ? M.H.interactor(M, omTi) : null;
    if (!drawer) omTi = -1;
  }
  // メッシュ予算: ロビー上限と卓上限の小さい方
  // 試合中の卓でロビー上限を均等に分ける
  var active = 0;
  TABLES.forEach(function (t2) {
    if (t2.match || seatedHumans(t2).length) active++;
  });
  var markers = 0;
  TABLES.forEach(function (t2) {
    markers += t2.seats.length;
  });
  var fair = Math.floor((R.lobbyMeshCap - markers) / Math.max(1, active)) + T.seats.length;
  var others = MESH_COUNT - (T.meshN || 0) + BG.meshCount(); // ボードゲームの分も差し引く
  var budget = Math.min(R.maxMeshesPerTable, fair, R.lobbyMeshCap - others);
  var fixed = T.seats.length + 1 + (M.H.center(M).card ? 16 : 2);
  M.players.forEach(function (p, pi) {
    if (!p.out && p.hand.length) fixed += pi === omTi ? p.hand.length + 1 : 1;
  });
  var humans = M.players.filter(function (p) {
    return p.pid && !p.out && p.hand.length;
  });
  var share = humans.length ? Math.floor(Math.max(0, budget - fixed) / humans.length) : 0;

  for (var pi = 0; pi < M.players.length; pi++) {
    var p = M.players[pi];
    var si = p.si,
      seat = T.seats[si];
    var v = T.view.seatv[si];
    if (v && v.owner !== p.pid) {
      killSeatHand(T, si);
      v = null;
    }
    v = seatView(T, si);
    v.owner = p.pid;
    var n = p.out ? 0 : p.hand.length;
    var pr = p.pid ? PL[p.pid] : null;

    // --- 本人用の表向きカード（本人にだけ見える） ---
    var plan = {};
    if (p.pid && n) {
      var left = share - 1; // カーソル分
      // まず全カードに数字を、余ったらマークも付ける（1枚ずつ）
      p.hand.forEach(function (c) {
        var cost = cardCost(c, false);
        var rest = n - Object.keys(plan).length - 1;
        if (cost + rest <= left) {
          plan[c.id] = 1;
          left -= cost;
        } else {
          plan[c.id] = 0;
          left -= 1;
        }
      });
      p.hand.forEach(function (c) {
        if (!R.suitIcons || plan[c.id] !== 1) return;
        var extra = cardCost(c, true) - cardCost(c, false);
        if (extra > 0 && extra <= left) {
          plan[c.id] = 2;
          left -= extra;
        }
      });
    }
    var keep = {};
    for (var k = 0; k < n && p.pid; k++) {
      var card = p.hand[k];
      var fp = fanPos(T, seat, k, n);
      var sel = pr && pr.sel.indexOf(card.id) >= 0;
      var pos = fp.flat ? vadd(fp.pos, fp.ax, sel ? 0.03 : 0, 0, sel ? R.liftSelected * 1.6 : 0) : [fp.pos[0], fp.pos[1] + (sel ? R.liftSelected : 0), fp.pos[2]];
      var mode = plan[card.id];
      var g = v.faces[card.id];
      if (g && (g.mode !== mode || g.d + "" !== fp.d + "")) {
        killCard(g);
        g = null;
      }
      if (!g) {
        g = buildCard(T, card, pos, fp.ax, { face: mode > 0, suits: mode === 2, owner: p.pid, info: { type: "card", t: T.i, s: si, cid: card.id } });
        g.mode = mode;
        g.d = fp.d;
        g.inter = null;
        g.lbl = "";
        v.faces[card.id] = g;
      } else moveCard(g, pos);
      keep[card.id] = true;
      if (!g.body) continue;
      // 文字が描けなかったカードは名札ラベルで表示
      if (mode === 0 && !g.lbl) {
        g.lbl = "1";
        setFor(p.pid, g.body, R.labelSetting, labelObj(cardToks(card, "tag", R.labelFont), tagBg(card)));
      }
      var who = M.H.interactor ? null : p.pid;
      if (g.inter !== who) {
        if (who) {
          setFor(who, g.body, "interactable", true);
          setFor(who, g.body, "interactionPrompt", M.H.ui === "single" ? "カードを選ぶ" : "カードを選択");
        }
        g.inter = who;
      }
    }
    for (var id in v.faces) if (!keep[id]) {
      killCard(v.faces[id]);
      delete v.faces[id];
    }

    // --- カーソル（本人にだけ見える金色の目印） ---
    var showCur = pr && n && M.H.ui !== "pick";
    if (showCur) {
      var ci = clamp(pr.cursor, 0, n - 1);
      var cfp = fanPos(T, seat, ci, n);
      // カーソルの目印はカードの手前の足元に置く（数字を隠さない）
      var cpos = cfp.flat ? vadd([cfp.pos[0], T.c[1] + 0.05, cfp.pos[2]], cfp.ax, 0, 0, -R.cardH / 2 - 0.08) : vadd([cfp.pos[0], T.c[1] + 0.04, cfp.pos[2]], cfp.ax, 0.12, 0, 0);
      if (!v.cursor) {
        v.cursor = createMesh("Box", { width: 0.08, height: 0.08, depth: 0.08, diffuseColor: [255, 200, 0], emissiveColor: [120, 90, 0], hideDist: R.hideDist }, cpos, { type: "part", t: T.i });
        if (v.cursor) {
          VISBASE[v.cursor] = { own: p.pid };
          setAll(v.cursor, "canSee", false);
          setFor(p.pid, v.cursor, "canSee", true);
        }
      } else
        try {
          api.setPosition(v.cursor, cpos[0], cpos[1], cpos[2]);
        } catch (e) {}
    } else if (v.cursor) {
      killMesh(v.cursor);
      v.cursor = null;
    }

    // --- ババ抜きで引かれる側: 裏向きカードを並べ、引く人が右クリックで選ぶ ---
    var nb = pi === omTi ? n : 0;
    while (v.backs.length > nb) killCard(v.backs.pop());
    for (var b = 0; b < nb; b++) {
      var bp = fanPos(T, seat, b, n);
      var bpos = bp.flat ? bp.pos : vadd(bp.pos, bp.ax, -0.01, 0, 0);
      var bg = v.backs[b];
      if (!bg) {
        bg = v.backs[b] = buildCard(T, p.hand[b], bpos, bp.ax, { face: false, hideFor: p.pid, info: { type: "card", t: T.i, s: si, k: b } });
        bg.inter = null;
      } else moveCard(bg, bpos);
      if (bg.body && bg.inter !== drawer) {
        if (bg.inter) setFor(bg.inter, bg.body, "interactable", false);
        setFor(drawer, bg.body, "interactable", true);
        setFor(drawer, bg.body, "interactionPrompt", M.H.interactPrompt);
        bg.inter = drawer;
      }
    }

    // --- 他の人から見える裏向きの束（本人には見えない） ---
    var showStack = n > 0 && nb === 0;
    if (showStack) {
      var sfp = fanPos(T, seat, 0, 1);
      var w = Math.min(R.fanWidth, R.cardW + Math.min(n, 13) * 0.11);
      var ss = axisSize(sfp.ax, w, R.cardH, 0.04 + Math.min(n, 20) * 0.004);
      var spos = sfp.flat ? vadd(sfp.pos, sfp.ax, ss[1] / 2 - R.cardT / 2, 0, 0) : vadd(sfp.pos, sfp.ax, -0.05, 0, 0);
      var sk = ss.join(",") + spos.join(",");
      if (v.stack && sk !== v.stackKey) {
        killMesh(v.stack);
        v.stack = null;
      }
      if (!v.stack) {
        v.stack = createMesh("Box", { width: ss[0], height: ss[1], depth: ss[2], diffuseColor: M.key === "uno" ? R.backUno : R.backTrump, hideDist: R.hideDist }, anchorFix(spos.slice(), ss), { type: "part", t: T.i });
        v.stackKey = sk;
        if (v.stack && p.pid) setFor(p.pid, v.stack, "canSee", false);
      }
    } else if (v.stack) {
      killMesh(v.stack);
      v.stack = null;
    }
  }
}

function renderTable(T) {
  if (!CFG.render.meshes || !T.ready) return;
  renderSeats(T);
  var M = T.match;
  if (!M) {
    if (T.view.pile || T.view.center || T.view.seatv.length) clearTableView(T);
    return;
  }
  renderCenter(T, M);
  renderHands(T, M);
}

/* ----- HUD (RightInfoText / middleTextLower / customButtons) ----- */
function clearHud(p) {
  p.hudKey = "";
  p.midKey = "";
  setOpt(p.pid, "RightInfoText", "");
  setOpt(p.pid, "middleTextLower", "");
}
function secsLeft(ms) {
  return Math.max(0, Math.ceil((ms - now()) / 1000));
}
function handHud(p, pl, M) {
  var C = CFG.colors;
  var out = [S("あなたの手札（" + pl.hand.length + "枚）:\n", C.accent, true)];
  var cur = clamp(p.cursor, 0, Math.max(0, pl.hand.length - 1));
  // カードが卓の上に描かれているときは、カーソルと選択中のカードだけ載せる（HUD を軽く・見やすく）
  if (CFG.render.meshes && CFG.render.shortHandHud && pl.hand.length) {
    if (M.H.ui !== "pick") {
      out.push(S("> " + (cur + 1) + "枚目: ", C.gold, true));
      out = out.concat(cardToks(pl.hand[cur], "hud", "15px"));
      out.push(S("\n"));
    }
    var sels = pl.hand.filter(function (c) {
      return p.sel.indexOf(c.id) >= 0;
    });
    if (sels.length) {
      out.push(S("選択中: ", C.good, true));
      sels.forEach(function (c) {
        out = out.concat(cardToks(c, "hud", "15px"));
        out.push(S(" "));
      });
      out.push(S("\n"));
    }
    return out;
  }
  for (var k = 0; k < pl.hand.length; k++) {
    var c = pl.hand[k];
    var sel = p.sel.indexOf(c.id) >= 0;
    var isCur = k === cur && M.H.ui !== "pick";
    var dimmed = M.key === "uno" && M.turn === playerIndex(M, p.pid) && !unoCanPlay(M, c);
    out.push(S(isCur ? ">" : " ", C.gold, true));
    out.push(S(String(k + 1) + ":", dimmed ? "#666666" : C.dim, false, "11px"));
    if (sel) out.push(S("[", C.good, true));
    out = out.concat(cardToks(c, "hud", "15px"));
    if (sel) out.push(S("]", C.good, true));
    out.push(S(k % 6 === 5 || k === pl.hand.length - 1 ? "\n" : "  "));
  }
  return out;
}
function buildHud(T, p) {
  var C = CFG.colors;
  var M = T.match;
  var out = [S("■ ", C.gold, true, "16px"), S(T.name, C.accent, true, "16px")];
  if (T.state === "idle") {
    out.push(S("  |  空き\n", C.dim));
    out.push(S("席のブロックを右クリック、または Z キーで着席\n", C.text));
    return out;
  }
  if (T.state === "vote") {
    out.push(S("  |  投票中  残り" + secsLeft(T.voteEnd) + "秒\n", C.gold, true));
    out.push(voteBar(T));
    out.push(S("\n"));
    var cnt = {};
    for (var v in T.votes) cnt[T.votes[v]] = (cnt[T.votes[v]] || 0) + 1;
    enabledGames().forEach(function (k, i) {
      var mine = T.votes[p.pid] === k;
      out.push(S((mine ? "> " : "  ") + GAME_HANDLERS[k].name + "   " + (cnt[k] || 0) + "票\n", mine ? C.good : C.text, mine));
    });
    out.push(S(CFG.menu.enabled ? "B キーで投票メニューを開く\n" : "B キーを押すたびに投票先が切り替わります\n", C.accent));
    out.push(S("参加者: " + seatedHumans(T).map(function (id) { return prec(id).name + (id === T.owner ? "（オーナー）" : ""); }).join(", ") + "\n", C.dim));
    return out;
  }
  if (!M) return out;
  out.push(S("  |  " + M.H.name + (T.state === "result" ? "  |  結果" : "") + "\n", C.gold, true));
  if (T.state === "result" && T.results) {
    T.results.forEach(function (l) {
      out.push(S(l + "\n", C.text));
    });
    out.push(S("まもなく次の投票...\n", C.dim));
    return out;
  }
  var vpi = playerIndex(M, p.pid);
  M.players.forEach(function (pl, i) {
    var turn = i === M.turn && !M.over;
    var line = (turn ? "> " : "  ") + pl.name + "  ";
    out.push(S(line, turn ? C.gold : i === vpi ? C.accent : C.text, turn));
    if (pl.pid && CFG.rank.enabled) {
      var trp = dbGet(pl.pid, "rp");
      out.push(S("[" + tierName(trp) + "] ", CFG.rank.tiers[tierOf(trp)][2], true, "11px"));
    }
    out.push(S(pl.out ? pl.place + "位" : pl.hand.length + "枚", pl.out ? C.good : C.dim));
    if (pl.auto) out.push(S("（放置）", C.warn));
    out.push(S("\n"));
  });
  out.push(S("──────────────\n", "#6b6b6b"));
  out = out.concat(M.H.info(M, vpi));
  M.log.forEach(function (l) {
    out.push(S(l + "\n", C.dim, false, "12px"));
  });
  if (vpi >= 0 && !M.players[vpi].out) {
    out.push(S("──────────────\n", "#6b6b6b"));
    out = out.concat(handHud(p, M.players[vpi], M));
  }
  return out;
}
function midText(T, p) {
  var M = T.match;
  if (T.state === "vote") return p.t === T.i ? (T.votes[p.pid] ? "投票中: " + GAME_HANDLERS[T.votes[p.pid]].name + "（B で変更）  残り" + secsLeft(T.voteEnd) + "秒" : "B キーで投票メニュー  残り" + secsLeft(T.voteEnd) + "秒") : "";
  if (!M || T.state !== "play") return "";
  var vpi = playerIndex(M, p.pid);
  var cur = M.turn >= 0 ? M.players[M.turn] : null;
  if (M.key === "doubt" && M.phase === "doubt") return (vpi >= 0 ? M.H.hint(M, vpi) + "  " : "ダウト受付中  ") + "残り" + secsLeft(M.d.end) + "秒";
  if (vpi >= 0 && vpi === M.turn) return "あなたの番  残り" + secsLeft(M.deadline) + "秒  -  " + M.H.hint(M, vpi);
  if (!cur) return "";
  var who = cur.name + " の番" + (cur.bot || cur.auto ? "" : "  残り" + secsLeft(M.deadline) + "秒");
  if (vpi < 0) return T.name + "（" + M.H.name + "）を観戦中  -  " + who;
  return who;
}
// どの状態でも G でランキング、B でメニュー（投票中は投票ボタンが B を使う）
function buttonsFor(p) {
  var b = buttonsFor0(p);
  var hasB = b.some(function (x) {
    return x.keycode === "KeyB";
  });
  if (CFG.menu.enabled && !hasB) b = b.concat([btn("menu", "bars", "KeyB", "メニュー")]);
  if (CFG.rank.enabled) b = b.concat([btn("rank", "trophy", "KeyG", "ランキング")]);
  return b;
}
function buttonsFor0(p) {
  if (p.t < 0) {
    if (p.watch >= 0) {
      var W = TABLES[p.watch];
      if ((W.state === "idle" || W.state === "vote") && nearestFreeSeat(W, null) >= 0) return [btn("sit", "user", "KeyZ", W.name + " に座る")];
    }
    return [];
  }
  var T = TABLES[p.t],
    M = T.match;
  var leave = btn("leave", "door-open", "KeyX", "離席");
  if (T.state === "vote") {
    var cur = T.votes[p.pid];
    var nextK = nextVoteKey(cur);
    if (CFG.menu.enabled) return [btn("menu", "circle-check", "KeyB", cur ? "投票メニュー（" + GAME_HANDLERS[cur].name + " に投票中）" : "投票メニューを開く"), leave];
    return [btn("vote", "circle-check", "KeyB", cur ? "投票を切替（次: " + GAME_HANDLERS[nextK].name + "）" : "投票する（" + GAME_HANDLERS[nextK].name + "）"), leave];
  }
  if (!M || T.state !== "play") return [leave];
  var pi = playerIndex(M, p.pid);
  if (pi < 0 || M.players[pi].out) return [leave];
  return M.H.buttons(M, pi);
}

/* 着席中は席ごとの固定カメラ、離席したら元のカメラに戻す */
function updateCamera(p) {
  var K = CFG.camera;
  if (!K.enabled) return;
  var T = p.t >= 0 ? TABLES[p.t] : null;
  var seat = T && T.ready ? T.seats[p.s] : null;
  var key = seat ? T.i + ":" + p.s + ":" + T.c[1] : "";
  // 同じ席でも数秒ごとに送り直す（着席直後のテレポートなどでカメラが戻されても復帰する。同じ設定の再送は何も起きない）
  if (key === p.camKey && (!key || now() - (p.camAt || 0) < 4000)) return;
  p.camKey = key;
  p.camAt = now();
  if (!seat) return setOpt(p.pid, "gameCamera", { mode: "default", blendInMs: K.blendMs });
  var d = seat.dir,
    c = T.c,
    out = T.r + K.back;
  var cam = {
    mode: "fixed",
    position: [c[0] + d[0] * out, c[1] + K.height, c[2] + d[1] * out],
    lookAt: [c[0] + d[0] * K.lookIn, c[1], c[2] + d[1] * K.lookIn],
    fov: K.fov,
    blendInMs: K.blendMs,
  };
  if (K.lookYaw || K.lookPitch) cam.playerLook = { maxYaw: K.lookYaw, maxPitch: K.lookPitch };
  setOpt(p.pid, "gameCamera", cam);
}

function updateUi(p) {
  refreshCardVis(p);
  if (!BG.isSeated(p.pid)) updateCamera(p); // ボードゲーム卓ではそちらのカメラを使う
  var T = p.t >= 0 ? TABLES[p.t] : p.watch >= 0 ? TABLES[p.watch] : null;
  if (p.lbUntil && now() >= p.lbUntil) {
    // リーダーボードを閉じたら、元の表示（カード / ボードゲーム）に戻す
    p.lbUntil = 0;
    p.hudKey = "lbclosed";
    BG.dirtyHud(p.pid);
  }
  if (p.lbUntil) {
    var lk = "lb" + LB_VER;
    if (p.hudKey !== lk) {
      p.hudKey = lk;
      setOpt(p.pid, "RightInfoText", compactToks(lbHud(p)));
    }
  } else if (!T) {
    if ((p.hudKey || p.midKey) && !BG.ownsHud(p.pid)) clearHud(p); // ボードゲーム卓の表示中は消さない
  } else {
    var hk = T.i + ":" + T.ver + ":" + p.ver + ":" + p.t + ":" + (T.state === "vote" ? secsLeft(T.voteEnd) : "") + (T.match && T.match.phase === "doubt" ? secsLeft(T.match.d.end) : "");
    if (hk !== p.hudKey) {
      p.hudKey = hk;
      var hud = compactToks(buildHud(T, p));
      // 万一クライアントに拒否されたら、色なしの文字だけで出し直す（古い表示が残らないように）
      if (!setOpt(p.pid, "RightInfoText", hud))
        setOpt(p.pid, "RightInfoText", hud.map(function (t) {
          return typeof t.str === "string" ? t.str : "";
        }).join(""));
      if (p.menuKey) refreshMenu(p.pid);
    }
    var mt = midText(T, p);
    if (mt !== p.midKey) {
      p.midKey = mt;
      setOpt(p.pid, "middleTextLower", mt ? [S(mt, mt.indexOf("あなたの番") === 0 ? CFG.colors.gold : CFG.colors.text, true)] : "");
    }
  }
  var b = buttonsFor(p);
  var bk = JSON.stringify(b);
  if (bk !== p.btnKey) {
    p.btnKey = bk;
    setOpt(p.pid, "customButtons", b.length ? b : null);
  }
}

/* 観戦対象の判定と自動離席（1秒ごと） */
function scanPlayers() {
  var ids = [];
  try {
    ids = api.getPlayerIds();
  } catch (e) {}
  for (var i = 0; i < ids.length; i++) {
    var pid = ids[i];
    var p = prec(pid);
    var pos = posOf(pid);
    if (!pos) continue;
    if (p.t >= 0) {
      p.watch = p.t;
      var T = TABLES[p.t];
      if ((T.state === "idle" || T.state === "vote") && hdist(pos, T.seats[p.s].pos) > CFG.ranges.autoLeave) {
        msg(pid, T.name + " から離れたため離席しました。", CFG.colors.dim);
        leaveSeat(pid, true);
      }
      continue;
    }
    var w = nearestTable(pos, CFG.ranges.spectate);
    if (w !== p.watch) {
      p.watch = w;
      p.hudKey = "";
    }
  }
}

/* =========================================================================
 * [10] INPUT
 * ========================================================================= */
function curHand(p) {
  if (p.t < 0) return null;
  var M = TABLES[p.t].match;
  if (!M) return null;
  var pi = playerIndex(M, p.pid);
  return pi >= 0 ? { M: M, pi: pi, pl: M.players[pi] } : null;
}
function moveCursor(p, d) {
  var h = curHand(p);
  if (!h) return;
  if (h.M.H.ui === "pick") {
    var ti = omTarget(h.M);
    var n = ti >= 0 ? h.M.players[ti].hand.length : 0;
    if (n) p.pickCur = (clamp(p.pickCur, 0, n - 1) + d + n) % n;
  } else {
    var m = h.pl.hand.length;
    if (m) p.cursor = (clamp(p.cursor, 0, m - 1) + d + m) % m;
  }
  p.ver++;
  markDirty(h.M.T);
}
function toggleSel(p, k) {
  var h = curHand(p);
  if (!h || h.M.H.ui !== "multi") return;
  var c = h.pl.hand[k == null ? p.cursor : k];
  if (!c) return;
  var i = p.sel.indexOf(c.id);
  if (i >= 0) p.sel.splice(i, 1);
  else p.sel.push(c.id);
  p.ver++;
  sound(p.pid, "uiClick", 0.3, 1.4);
  markDirty(h.M.T);
}
function primaryAction(p) {
  var h = curHand(p);
  if (!h) return;
  var H = h.M.H;
  if (H.ui === "pick") return doAction(p.pid, { type: "pick", index: p.pickCur });
  var c = h.pl.hand[clamp(p.cursor, 0, h.pl.hand.length - 1)];
  if (H.ui === "single") return c ? doAction(p.pid, { type: "play", ids: [c.id] }) : null;
  var ids = p.sel.length ? p.sel.slice() : c ? [c.id] : [];
  doAction(p.pid, { type: "play", ids: ids });
}

function onButton(pid, id) {
  var p = prec(pid);
  if (id === "sit") {
    if (p.watch >= 0) sit(pid, p.watch);
    return;
  }
  if (id === "leave") return leaveSeat(pid, false);
  if (id === "vote") return cycleVote(pid);
  if (id === "menu") return openMenu(pid);
  if (id === "rank") return openRanking(pid);
  if (id.indexOf("v_") === 0) return castVote(pid, id.slice(2));
  if (id === "left") return moveCursor(p, -1);
  if (id === "right") return moveCursor(p, 1);
  if (id === "sel") return toggleSel(p);
  if (id === "play") return primaryAction(p);
  if (id === "pass") return doAction(pid, { type: "pass" });
  if (id === "draw") return doAction(pid, { type: "draw" });
  if (id === "doubt") return doAction(pid, { type: "doubt" });
  if (id === "uno") return doAction(pid, { type: "uno" });
  if (id.indexOf("c_") === 0) return doAction(pid, { type: "color", color: id.slice(2) });
}

function onAlt(pid, x, y, z, block, eId) {
  var p = prec(pid);
  var t = now();
  if (t - p.lastAlt < 250) return; // 押しっぱなしの連続発火を抑制
  p.lastAlt = t;
  var info = eId != null ? MESH[eId] : null;
  if (info) {
    var T = TABLES[info.t];
    if (info.type === "seat") {
      if (p.t === T.i && p.s === info.s) return msg(pid, "あなたは " + (info.s + 1) + " 番席にいます。X キーで離席できます。", CFG.colors.dim);
      return sit(pid, T.i, info.s);
    }
    if (info.type === "deck") {
      if (T.match && p.t === T.i) doAction(pid, { type: "draw" });
      return;
    }
    if (info.type === "card") {
      var M = T.match;
      if (!M) return;
      var owner = null,
        oi = -1;
      for (var i = 0; i < M.players.length; i++) if (M.players[i].si === info.s) {
        owner = M.players[i];
        oi = i;
      }
      if (!owner) return;
      if (info.cid != null) {
        info.k = -1;
        for (var ck = 0; ck < owner.hand.length; ck++) if (owner.hand[ck].id === info.cid) info.k = ck;
        if (info.k < 0) return;
      }
      if (M.H.ui === "pick") {
        if (M.H.interactor(M, oi) === pid) doAction(pid, { type: "pick", index: info.k });
        return;
      }
      if (owner.pid !== pid) return;
      if (M.H.ui === "single") {
        var key = owner.hand[info.k] ? String(owner.hand[info.k].id) : "";
        if (p.cursor === info.k && p.lastAltKey === key && t - p.lastAltAt < 3000) {
          p.lastAltKey = "";
          return primaryAction(p);
        }
        p.cursor = info.k;
        p.lastAltKey = key;
        p.lastAltAt = t;
        p.ver++;
        markDirty(T);
        return;
      }
      p.cursor = info.k;
      return toggleSel(p, info.k);
    }
    return;
  }
  // 卓のブロックを右クリック -> 近くの空席に着席
  if (p.t < 0 && x != null && block && block !== "Air") {
    for (var ti = 0; ti < TABLES.length; ti++) {
      var TT = TABLES[ti];
      if (Math.abs(y + 1 - TT.c[1]) < 0.6 && hdist([x + 0.5, y, z + 0.5], TT.c) <= TT.r + 0.6) return sit(pid, ti);
    }
  }
}

var HELP = [
  "カードラウンジ - コマンド一覧（画面のボタンでも操作できます）:",
  "!sit [卓番号] 着席  !leave 離席  !vote 1-4 投票  !tables 卓一覧  !stats 戦績",
  "!play 1 3 5（手札の番号）  !pass  !draw  !doubt  !uno  !color r|b|y|g  !pick 番号",
  "ボードゲーム卓（オセロ / 将棋）: !bg でヘルプ",
  "B 投票 / 矢印 移動 / 上 選択 / Z 出す / X パス・引く / C ダウト / V UNO。自分のカードを右クリックでも選べます。",
];
function handleCommand(pid, text) {
  var parts = String(text).trim().replace(/^[!\/]/, "").split(/\s+/);
  var c = (parts[0] || "").toLowerCase();
  var args = parts.slice(1);
  var p = prec(pid);
  var h;
  switch (c) {
    case "help":
    case "cards":
      HELP.forEach(function (l, i) {
        msg(pid, l, i ? CFG.colors.text : CFG.colors.accent);
      });
      return true;
    case "sit":
    case "join":
      if (args[0]) sit(pid, Number(args[0]) - 1, args[1] ? Number(args[1]) - 1 : null);
      else {
        var pos = posOf(pid);
        var ti = pos ? nearestTable(pos, CFG.ranges.sit) : -1;
        if (ti < 0) msg(pid, "テーブルに近づくか、!sit 卓番号 と入力してください。", CFG.colors.warn);
        else sit(pid, ti);
      }
      return true;
    case "leave":
    case "stand":
      leaveSeat(pid, false);
      return true;
    case "vote":
    case "v":
      castVote(pid, args[0] || "");
      return true;
    case "tables":
      TABLES.forEach(function (T) {
        msg(pid, T.i + 1 + ". " + T.name + " - " + ({ idle: "空き", vote: "投票中", play: "試合中", result: "結果" }[T.state] || T.state) + (T.match ? "（" + T.match.H.name + "）" : "") + "  着席 " + seatedHumans(T).length + "/" + T.seats.length, CFG.colors.text);
      });
      return true;
    case "stats":
      showStats(pid);
      return true;
    case "play":
    case "p":
      h = curHand(p);
      if (!h) {
        msg(pid, "試合に参加していません。", CFG.colors.warn);
        return true;
      }
      if (h.M.H.ui === "pick") {
        doAction(pid, { type: "pick", index: Number(args[0] || 1) - 1 });
        return true;
      }
      var color = null,
        ids = [];
      args.forEach(function (a) {
        var ch = a.toLowerCase()[0];
        if (/^[0-9]+$/.test(a)) {
          var cd = h.pl.hand[Number(a) - 1];
          if (cd) ids.push(cd.id);
        } else if ("rbyg".indexOf(ch) >= 0) color = ch.toUpperCase();
      });
      if (!ids.length && args.length) {
        msg(pid, "カードの横に表示されている番号で指定してください。", CFG.colors.warn);
        return true;
      }
      if (!ids.length) {
        primaryAction(p);
        return true;
      }
      doAction(pid, { type: "play", ids: ids, color: color });
      return true;
    case "pass":
      doAction(pid, { type: "pass" });
      return true;
    case "draw":
      doAction(pid, { type: "draw" });
      return true;
    case "doubt":
    case "d":
      doAction(pid, { type: "doubt" });
      return true;
    case "uno":
      doAction(pid, { type: "uno" });
      return true;
    case "color":
    case "c":
      doAction(pid, { type: "color", color: (args[0] || "").toUpperCase()[0] });
      return true;
    case "pick":
      doAction(pid, { type: "pick", index: Number(args[0] || 1) - 1 });
      return true;
  }
  return false;
}

/* =========================================================================
 * [10.5] BOARD GAMES  2人用ボードゲーム卓（オセロ / 将棋）
 *   カードラウンジとは別の名前空間 BG に閉じ込めてあり、
 *   [11] CALLBACKS から BG.tick / BG.interact / BG.command などを呼ぶ。
 *   設定は下の BG_CFG（盤の座標など）。コインはカードと共通（"coins"）。
 * ========================================================================= */
var BG = (function () {
// ---------------------------------------------------------------------
// 1. 設定
// ---------------------------------------------------------------------
var CFG = {
  // 卓の一覧。origin を書かなければ、ホールの東に建てる別館の中に自動で並べ、床の上に直接置く。
  //   origin = 盤面（9x9）の左下隅ブロックの座標 [x, y, z] を書くとその場所に作る（別館の外）。
  boardTables: [
    { id: "A" },
    { id: "B" },
  ],

  turnTimeMs: 45000,
  maxTimeouts: 2,
  waitCpuMs: 15000,
  cpuDelayMs: 900,
  promoteAskMs: 12000,
  leaveMode: "cpu",
  awayDist: 18,
  awayGraceMs: 10000,
  viewDist: 20,
  clickReach: 24,
  resultShowMs: 8000,
  shogiMaxPly: 400,
  defaultGame: "othello",

  shogiMeshPieces: true,
  buttonLabels: true,
  maxMeshes: 240,        // ボードゲームが使うメッシュの上限（カード側はこの分を差し引いて使う）
  meshYOffset: 0.2,

  // 着席中の固定カメラ（自分の側の斜め上から盤を見下ろす）
  camera: { enabled: true, height: 11, back: 5.5, fov: 60, lookYaw: 35, lookPitch: 30, blendMs: 600 },

  // オセロの石: 平たい箱を十字に2枚重ねて、上から見ると丸（八角形）に見える形。メッシュが足りない時はブロックで代用
  disc: {
    parts: [[0.84, 0.16, 0.56], [0.56, 0.16, 0.84]], // 幅, 厚み, 奥行き
    black: [22, 22, 22], white: [242, 242, 236],
  },

  // 将棋の駒（木の駒の形の平たい箱 + 大きな漢字の名札）
  piece: {
    size: [0.74, 0.22, 0.84],              // 幅, 厚み, 奥行き
    senteBody: [236, 200, 130], goteBody: [150, 100, 55],
    senteTag: { bg: "#fff3d6", fg: "#1b1b1b", prom: "#d50000" },
    goteTag:  { bg: "#3e2723", fg: "#ffe0b2", prom: "#ff8a80" },
    font: "22px", handFont: "16px", glow: 0.35,
  },

  reward: { winHuman: 30, winCpu: 10, draw: 5, lose: 2 }, // コイン報酬（カードと共通のコイン）

  blocks: {
    frame:     ["Dark Oak Planks", "Spruce Planks", "Brown Concrete", "Stone Bricks"],
    stand:     ["Spruce Planks", "Brown Concrete", "Stone Bricks"],
    othelloA:  ["Green Concrete", "Green Wool", "Grass Block"],   // 本物の盤に近い深い緑（2色はごく近い色にしてマス目が分かる程度に）
    othelloB:  ["Green Wool", "Green Concrete", "Grass Block"],
    othelloHint: ["Lime Concrete", "Lime Wool", "Yellow Concrete"],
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
    btn0: ["White Concrete", "White Wool", "Stone Bricks"],
    btn1: ["Lime Concrete", "Green Concrete"],
    btn2: ["Orange Concrete", "Block of Gold"],
    btn3: ["Light Blue Concrete", "Blue Concrete"],
    btn4: ["Red Concrete"],
  },
};

var BTN_LABELS = ["着席 / 退席", "オセロ", "将棋", "CPU対戦", "投了"];

// ---------------------------------------------------------------------
// 2. 共通ユーティリティ（dbAdd / dbGet はカード側 [5] STATS のものを使う）
// ---------------------------------------------------------------------
var B = {};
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

var MESH_COUNT = 0;
var MESH_HIT = {};
// type: "Box" / "BloxdBlock"。tag: 名札 { content, backgroundColor }。T: その卓（見える人を決める）
function mkMesh(type, opts, tag, prompt, pos, T) {
  if (MESH_COUNT >= CFG.maxMeshes) return null;
  var id = null;
  try { id = api.attemptCreateMeshEntity(type, opts, ""); } catch (e) { id = null; }
  if (id === null || id === undefined) return null;
  MESH_COUNT++;
  try {
    api.setPosition(id, pos[0], pos[1], pos[2]);
    api.setTargetedPlayerSettingForEveryone(id, "canAttack", false, true);
    api.setTargetedPlayerSettingForEveryone(id, "interactable", true, true);
    api.setTargetedPlayerSettingForEveryone(id, "interactionPrompt", prompt || "", true);
    if (tag) api.setTargetedPlayerSettingForEveryone(id, "nameTagInfo", tag, true);
  } catch (e) {}
  if (T) hideNew(id, T);
  return id;
}
function tagObj(text, fg, bg, size) {
  return { content: [{ str: text, style: { color: fg, fontSize: size, fontWeight: "900" } }], backgroundColor: bg };
}
function boxOpts(sz, col) {
  var g = CFG.piece.glow;
  return { width: sz[0], height: sz[1], depth: sz[2], diffuseColor: col, emissiveColor: col.map(function (c) { return Math.round(c * g); }) };
}
// 箱の y 位置（カード側の設定でメッシュの基準が「底」なら底を盤面に合わせる）
function meshY(baseY, h) { return anchorHook === "bottom" ? baseY : baseY + h / 2; }

/* ---- 見える範囲: 着席中の人には自分の卓のメッシュだけを見せる（席についていない人は全部見える） ---- */
var VISKEY = {};
function canSeeT(pid, T) {
  var f = findSeat(pid);
  if (f) return f.T === T;
  return !(cardSeatHook && cardSeatHook(pid));
}
function setSee(pid, id, v) { try { api.setOtherEntitySetting(pid, id, "canSee", v); } catch (e) {} }
function hideNew(id, T) {
  var ids = api.getPlayerIds();
  for (var i = 0; i < ids.length; i++) if (!canSeeT(ids[i], T)) setSee(ids[i], id, false);
}
// 着席状態が変わった人だけ、全メッシュの見え方を付け直す
function refreshVis(force) {
  var ids = api.getPlayerIds();
  for (var i = 0; i < ids.length; i++) {
    var pid = ids[i], f = findSeat(pid);
    var key = (f ? "b" + f.T.id : "") + "|" + (cardSeatHook && cardSeatHook(pid) ? "c" : "");
    if (!force && VISKEY[pid] === key) continue;
    VISKEY[pid] = key;
    for (var id in MESH_HIT) setSee(pid, id, canSeeT(pid, MESH_HIT[id].T));
  }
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
    b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2;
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
      if (edgeR && edgeC) s += 100;
      else if (edgeR || edgeC) s += 8;
      var nr = r <= 1 ? 0 : r >= 6 ? 7 : -1, nc = c <= 1 ? 0 : c >= 6 ? 7 : -1;
      if (nr >= 0 && nc >= 0 && st.b[nr * 8 + nc] === 0 && !(edgeR && edgeC)) s -= (r !== nr && c !== nc) ? 40 : 15;
      if (s > bs) { bs = s; best = [idx]; } else if (s === bs) best.push(idx);
    }
    return randPick(best);
  },
  draw: function (T, D) {
    var st = T.st;
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var i = r * 8 + c;
      D.tile(r, c, T.hints[i] ? B.othelloHint : ((r + c) % 2 ? B.othelloA : B.othelloB));
      D.piece(r, c, st.b[i] ? {
        mesh: true, parts: CFG.disc.parts, body: st.b[i] === 1 ? CFG.disc.black : CFG.disc.white,
        prompt: st.b[i] === 1 ? "黒の石" : "白の石", block: st.b[i] === 1 ? B.black : B.white,
      } : null);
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
  if (sgDead(k, side, r)) return false;
  if (k === "P") {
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
// 駒の見た目: 先手=明るい木 + 白地に黒字、後手=濃い木 + 茶地に白字、成り駒は赤字
function sgSpec(side, text, prom, font, prompt, block) {
  var P = CFG.piece, tg = side === 0 ? P.senteTag : P.goteTag;
  return {
    mesh: CFG.shogiMeshPieces, block: block, prompt: prompt,
    body: side === 0 ? P.senteBody : P.goteBody,
    tag: tagObj(text, prom ? tg.prom : tg.fg, tg.bg, font),
  };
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
    b[1 * 9 + 1] = { s: 1, k: "R", p: false }; b[1 * 9 + 7] = { s: 1, k: "B", p: false };
    b[7 * 9 + 1] = { s: 0, k: "B", p: false }; b[7 * 9 + 7] = { s: 0, k: "R", p: false };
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
  notice: function (st) {
    for (var i = 0; i < 81; i++) {
      var q = st.b[i];
      if (q && q.k === "K" && q.s === st.turn && sgAttacked(st.b, i, 1 - st.turn)) return "王手";
    }
    return null;
  },
  cpu: function (st, side) {
    var moves = sgMoves(st, side);
    if (!moves.length) return null;
    var drops = [], normal = [], i;
    for (i = 0; i < moves.length; i++) (moves[i].drop ? drops : normal).push(moves[i]);
    while (drops.length > 50) drops.splice(Math.floor(Math.random() * drops.length), 1);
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
      var kIdx = -1, oIdx = -1;
      for (var j = 0; j < 81; j++) {
        var q = s2.b[j];
        if (q && q.k === "K") { if (q.s === side) kIdx = j; else oIdx = j; }
      }
      if (kIdx >= 0 && sgAttacked(s2.b, kIdx, op)) s -= 5000;
      if (sgAttacked(s2.b, mv.to, op)) s -= sgVal(moved) * (sgAttacked(s2.b, mv.to, side) ? 6 : 9);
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
      D.piece(r, c, p ? sgSpec(p.s, sgChar(p), p.p, CFG.piece.font, (p.s === 0 ? "先手の" : "後手の") + sgLongName(p),
        p.s === 0 ? (p.p ? B.senteProm : B.senteP) : (p.p ? B.goteProm : B.goteP)) : null);
    }
    for (var s = 0; s < 2; s++) for (i = 0; i < SG_HAND.length; i++) {
      var k = SG_HAND[i], n = st.hand[s][k];
      D.handTile(s, i, (T.sel && T.sel.drop === k && side === s) ? B.sel : B.stand);
      D.hand(s, i, n ? sgSpec(s, SG_N1[k] + (n > 1 ? "×" + n : ""), false, CFG.piece.handFont,
        (s === 0 ? "先手の持ち駒 " : "後手の持ち駒 ") + SG_LONG[k] + " x" + n, s === 0 ? B.senteP : B.goteP) : null);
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

var BOARD_GAMES = { othello: OTHELLO, shogi: SHOGI };

// ---------------------------------------------------------------------
// 5. 卓（テーブル）管理
// ---------------------------------------------------------------------
var TABLES = [];
var READY = false;

function initTables() {
  var lay = null, i;
  for (i = 0; i < CFG.boardTables.length; i++) if (!CFG.boardTables[i].origin) {
    lay = layoutHook ? layoutHook() : null;
    if (!lay) return; // カードのテーブル（＝床の高さ）が決まるまで待つ
    break;
  }
  resolveBlocks();
  for (i = 0; i < CFG.boardTables.length; i++) {
    var d = CFG.boardTables[i], o = d.origin || lay.boards[i];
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
      var id = mkMesh("BloxdBlock", { blockName: B["btn" + i], size: 0.3 }, tagObj(BTN_LABELS[i], "#ffffff", "#263238", "13px"),
        BTN_LABELS[i] + "（" + (s === 0 ? "先手席" : "後手席") + "）", [bp[0] + 0.5, T.oy + 1 + CFG.meshYOffset, bp[1] + 0.5], T);
      if (id !== null) { MESH_HIT[id] = { T: T, hit: { t: "btn", s: s, i: i } }; T.labels.push(id); }
    }
  }
  T.built = true;
  render(T);
}

function putSlot(T, key, pos, spec, hit) {
  var sig = spec ? (spec.mesh ? "m|" : "b|") + spec.block + "|" + JSON.stringify(spec.tag || "") + JSON.stringify(spec.body || "") : "";
  var cur = T.slots[key];
  if (cur && cur.sig === sig) return;
  if (cur) for (var k = 0; k < cur.eids.length; k++) delMesh(cur.eids[k]);
  delete T.slots[key];
  if (!spec) { setB(T, pos[0], pos[1], pos[2], "Air"); return; }
  if (spec.mesh) {
    // parts: 重ねる箱の大きさの一覧（オセロの石は2枚、将棋の駒は1枚）。名札は最初の箱にだけ付ける
    var parts = spec.parts || [CFG.piece.size], eids = [];
    for (var j = 0; j < parts.length; j++) {
      var sz = parts[j];
      var id = mkMesh("Box", boxOpts(sz, spec.body), j ? null : spec.tag, spec.prompt, [pos[0] + 0.5, meshY(pos[1] + 0.02, sz[1]), pos[2] + 0.5], T);
      if (id === null) break;
      MESH_HIT[id] = { T: T, hit: hit };
      eids.push(id);
    }
    if (eids.length) {
      setB(T, pos[0], pos[1], pos[2], "Air");
      T.slots[key] = { sig: sig, eids: eids };
      return;
    }
  }
  setB(T, pos[0], pos[1], pos[2], spec.block); // メッシュが足りない時はブロックで代用
  T.slots[key] = { sig: sig, eids: [] };
}
function clearSlots(T) {
  for (var k in T.slots) {
    var s = T.slots[k];
    if (s) for (var j = 0; j < s.eids.length; j++) delMesh(s.eids[j]);
  }
  T.slots = {};
  for (var x = T.ox - 2; x <= T.ox + 10; x++) for (var z = T.oz; z <= T.oz + 8; z++) setB(T, x, T.oy + 1, z, "Air");
}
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
  if (onSitHook) { try { onSitHook(pid); } catch (e) {} } // カードの席から立たせる
  if (cur) stand(pid, "席の移動");
  var takeover = seat && seat.cpu && T.phase === "play";
  T.seats[s] = { pid: pid, name: pname(pid) };
  T.timeouts[s] = 0; T.away[s] = 0;
  fixHost(T);
  var sp = T.seatPos[s];
  try { api.setPosition(pid, sp[0], sp[1], sp[2]); api.setCameraDirection(pid, [T.center[0] - sp[0], -6, T.center[2] - sp[2]]); } catch (e) {}
  setCamera(pid);
  refreshVis(false);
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
  standCleanup.push(pid);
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
  if (!f) { msg(pid, "先にボードゲーム卓の着席ボタン（白）を押すか /bgsit で座ってください", "#ff8a80"); return; }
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
  if (!f) { msg(pid, "先にボードゲーム卓に着席してください", "#ff8a80"); return; }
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
    var total = dbAdd(seat.pid, "coins", coin); // カードと共通のコイン
    msg(seat.pid, "コイン +" + coin + "（所持 " + total + "）", "#ffd54f");
    if (winner >= 0 && rankHook) try { rankHook(seat.pid, winner === s ? 0 : 1); } catch (e) {} // ボードゲームのランク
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
// ボードゲーム卓への操作なら true（カード側の処理はしない）
function onInteract(pid, x, y, z, eid) {
  if (!READY) return false;
  var found = null;
  if (eid !== null && eid !== undefined && MESH_HIT[eid]) found = MESH_HIT[eid];
  if (!found && x !== undefined && x !== null) {
    for (var i = 0; i < TABLES.length && !found; i++) { var h = hitAt(TABLES[i], x, y, z); if (h) found = { T: TABLES[i], hit: h }; }
  }
  if (!found && !findSeat(pid) && !nearestTable(pid, CFG.clickReach)) return false; // 卓の近くにいなければ視線判定しない
  if (!found) found = rayHit(pid);
  if (!found) return false;
  var t = now();
  if (lastAct[pid] && t - lastAct[pid] < 300) return true;
  lastAct[pid] = t;
  handleHit(pid, found.T, found.hit);
  return true;
}

// 右側の観戦表示（ボード卓の近くにいる人だけ。離れたら一度消してカード側に返す）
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
function hudTable(pid) {
  var f = findSeat(pid);
  return f ? f.T : nearestTable(pid, CFG.viewDist);
}
function updateInfo() {
  var ids = api.getPlayerIds();
  for (var i = 0; i < ids.length; i++) {
    var pid = ids[i], T = hudTable(pid);
    if (hudBusyHook && hudBusyHook(pid)) continue;
    if (!T) {
      if (infoCache[pid]) { delete infoCache[pid]; try { api.setClientOption(pid, "RightInfoText", ""); } catch (e) {} if (onHudRelease) try { onHudRelease(pid); } catch (e2) {} }
      continue;
    }
    var content = buildInfo(T, pid);
    var key = JSON.stringify(content);
    if (infoCache[pid] === key) continue;
    infoCache[pid] = key;
    try { api.setClientOption(pid, "RightInfoText", content); } catch (e) {}
  }
}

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
// 6. コマンド（カード側と重ならない名前。ボードゲームのコマンドなら true）
// ---------------------------------------------------------------------
var HELP = [
  "--- ボードゲーム卓（オセロ / 将棋）ヘルプ ---",
  "着席: 卓の枠にある白ボタンを右クリック / E / タップ（手前の白=先手席、奥の白=後手席）",
  "ゲーム選択: 緑ボタン=オセロ、橙ボタン=将棋（ホストが選択）。1人なら待ち時間後にCPU対戦",
  "青ボタン=今すぐCPU対戦、赤ボタン=投了",
  "対局: 盤のマスを右クリック。遠くからでも視線の先のマスを選べます",
  "将棋: 自分の駒 -> 黄色のマス。持ち駒は駒台を選んでから打つ。成りは承認=成る/拒否=成らない",
  "コマンド: /bgsit [1|2]  /bgstand  /othello  /shogi  /cpu  /resign  /nari  /narazu  /bgstats  /bgreset",
];
function command(pid, command) {
  if (!READY) return false;
  var parts = String(command || "").replace(/^[!\/]/, "").trim().split(/\s+/), cmd = (parts[0] || "").toLowerCase();
  var f = findSeat(pid);
  switch (cmd) {
    case "bg": case "boardgame": for (var i = 0; i < HELP.length; i++) msg(pid, HELP[i], i ? "#e0e0e0" : "#ffd54f"); return true;
    case "bgsit": {
      var T = nearestTable(pid, 30);
      if (!T) { msg(pid, "近くにボードゲーム卓がありません"); return true; }
      var s = parts[1] === "2" ? 1 : parts[1] === "1" ? 0 : (!T.seats[0] || T.seats[0].cpu ? 0 : 1);
      sit(pid, T, s); return true;
    }
    case "bgstand": case "bgleave": if (f) stand(pid, "退席コマンド"); else msg(pid, "ボードゲーム卓に着席していません"); return true;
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
    case "bgstats":
      msg(pid, "ボードゲーム戦績: 勝ち " + dbGet(pid, "bg_win") + " / 負け " + dbGet(pid, "bg_lose") + " / 引分 " + dbGet(pid, "bg_draw") +
        "（オセロ勝ち " + dbGet(pid, "bg_win_othello") + "、将棋勝ち " + dbGet(pid, "bg_win_shogi") + "）  コイン " + dbGet(pid, "coins"), "#ffd54f");
      return true;
    case "bgreset": {
      var RT = f ? f.T : nearestTable(pid, 30);
      if (!RT) { msg(pid, "近くにボードゲーム卓がありません"); return true; }
      if (RT.phase === "play" && !f) { msg(pid, "対局中の卓は対局者しかリセットできません"); return true; }
      sayT(RT, pname(pid) + " が卓をリセットしました");
      resetTable(RT); return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------
// 7. カード側から呼ぶ入口
// ---------------------------------------------------------------------
// 着席中は自分の側の斜め上から盤を見下ろす固定カメラ。数秒ごとに送り直す（他の処理に戻されても復帰する）
var CAMAT = {};
function setCamera(pid) {
  var K = CFG.camera, f = findSeat(pid);
  if (!K.enabled || !f) return;
  CAMAT[pid] = now();
  var T = f.T, dz = f.s === 0 ? -1 : 1, c = T.center;
  var cam = {
    mode: "fixed",
    position: [c[0], T.oy + K.height, c[2] + dz * K.back],
    lookAt: [c[0], T.oy + 1, c[2] + dz * 0.5],
    fov: K.fov, blendInMs: K.blendMs,
  };
  if (K.lookYaw || K.lookPitch) cam.playerLook = { maxYaw: K.lookYaw, maxPitch: K.lookPitch };
  try { api.setClientOption(pid, "gameCamera", cam); } catch (e) {}
}
var standCleanup = [];
function afterStand() {
  while (standCleanup.length) {
    var pid = standCleanup.pop();
    if (findSeat(pid) || !CAMAT[pid]) continue;
    delete CAMAT[pid];
    if (!(cardSeatHook && cardSeatHook(pid))) try { api.setClientOption(pid, "gameCamera", { mode: "default", blendInMs: CFG.camera.blendMs }); } catch (e) {}
  }
}

var tickAcc = 0;
var onSitHook = null, onHudRelease = null, layoutHook = null, cardSeatHook = null, anchorHook = null, hudBusyHook = null, rankHook = null;
function tick(ms) {
  if (!READY) { initTables(); if (!READY) return; }
  afterStand();
  tickAcc += ms;
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i];
    if (!T.built) { if (tickAcc >= 1000) buildTable(T); continue; }
    try { tableTick(T); } catch (e) { try { api.log("board table " + T.id + " error: " + e); } catch (e2) {} }
  }
  if (tickAcc >= 1000) {
    for (var j = 0; j < TABLES.length; j++) if (TABLES[j].built) checkAway(TABLES[j], tickAcc);
    afterStand();
    updateInfo();
    refreshVis(false);
    var ids = api.getPlayerIds();
    for (var k = 0; k < ids.length; k++) if (CAMAT[ids[k]] && now() - CAMAT[ids[k]] > 3000) setCamera(ids[k]);
    tickAcc = 0;
  }
}
function uiResponded(pid, id, response) {
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i];
    if (T.pending && T.pending.req === id && T.pending.pid === pid) { resolvePending(T, response ? 0 : 1); return true; }
  }
  return false;
}
function protects(x, y, z) {
  for (var i = 0; i < TABLES.length; i++) if (inTableArea(TABLES[i], x, y, z)) return true;
  return false;
}
function leave(pid) {
  if (READY) stand(pid, "ログアウト");
  afterStand();
  delete infoCache[pid]; delete lastAct[pid]; delete VISKEY[pid]; delete CAMAT[pid];
}
function close() {
  for (var id in MESH_HIT) { try { api.deleteMeshEntity(id); } catch (e) {} }
  MESH_HIT = {}; MESH_COUNT = 0;
}

return {
  tick: tick,
  interact: onInteract,
  command: command,
  uiResponded: uiResponded,
  protects: protects,
  leave: leave,
  close: close,
  standUp: function (pid, reason) { if (READY && findSeat(pid)) stand(pid, reason || "カード卓へ移動"); },
  isSeated: function (pid) { return READY && !!findSeat(pid); },
  ownsHud: function (pid) { return !!infoCache[pid]; },
  dirtyHud: function (pid) { if (infoCache[pid]) infoCache[pid] = "dirty"; },
  meshCount: function () { return MESH_COUNT; },
  setHooks: function (h) {
    onSitHook = h.onSit || null; onHudRelease = h.onHudRelease || null;
    layoutHook = h.layout || null; cardSeatHook = h.cardSeated || null; anchorHook = h.meshAnchor || null;
    hudBusyHook = h.hudBusy || null; rankHook = h.rank || null;
  },
  tableCount: function () { return CFG.boardTables.length; },
  _test: { TABLES: TABLES, games: BOARD_GAMES }, // tools/sim_test.js 用
};
})();

/* =========================================================================
 * [11] CALLBACKS
 * ========================================================================= */
function boot() {
  var ids = [];
  try {
    ids = api.getPlayerIds();
  } catch (e) {}
  ids.forEach(function (pid) {
    prec(pid);
  });
}

BG.setHooks({
  onSit: function (pid) {
    var p = PL[pid];
    if (p && p.t >= 0) leaveSeat(pid, false); // ボード卓に座るときはカード卓から立つ
  },
  onHudRelease: function (pid) {
    if (PL[pid]) PL[pid].hudKey = ""; // カード側の表示を出し直させる
  },
  layout: annexLayout, // 盤の位置（ホール東の別館）
  hudBusy: function (pid) {
    return !!(PL[pid] && PL[pid].lbUntil); // リーダーボード表示中はボードの表示を出さない
  },
  rank: function (pid, idx) {
    rankAward(pid, "board", idx, 2, null);
  },
  cardSeated: function (pid) {
    return !!PL[pid] && PL[pid].t >= 0;
  },
  meshAnchor: CFG.render.meshAnchor,
});

tick = function (ms) {
  safe("board", function () {
    BG.tick(ms);
  });
  safe("hall", tickHall);
  var t = now();
  if (!BOOTED) {
    BOOTED = true;
    safe("boot", boot);
  }
  TICK_N++;
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i];
    try {
      tickTable(T, t);
    } catch (e) {
      T.errs++;
      logErr("table" + i, e);
      if (T.errs > 20) {
        T.errs = 0;
        safe("abort" + i, function () {
          abortMatch(T, "テーブルでエラーが発生したため試合をリセットしました。");
        });
      }
    }
    if (T.dirty && t - T.lastRender >= 120) {
      T.dirty = false;
      T.lastRender = t;
      safe("render" + i, function () {
        renderTable(T);
      });
    }
  }
  if (TICK_N % 20 === 0) safe("scan", scanPlayers);
  if (TICK_N % 5 === 0) {
    for (var pid in PL) {
      (function (p) {
        safe("ui", function () {
          updateUi(p);
        });
      })(PL[pid]);
    }
  }
};

onPlayerJoin = function (pid) {
  safe("join", function () {
    prec(pid);
    showRankTag(pid);
    msg(pid, "カードラウンジへようこそ！ テーブルに近づいて Z キー（または席のブロックを右クリック）で着席。G キーでランキング。コマンドは !help で確認できます。", CFG.colors.accent);
  });
};

onPlayerLeave = function (pid) {
  safe("leave", function () {
    leaveSeat(pid, true, false);
    delete PL[pid];
  });
  safe("boardLeave", function () {
    BG.leave(pid);
  });
};

onPlayerPressedButton = function (pid, buttonId) {
  safe("button", function () {
    onButton(pid, buttonId);
  });
};

// B キー（Bloxd 標準）でショップが開いたときも中身を最新にする
onPlayerToggledShopMenu = function (pid, isOpen) {
  if (isOpen)
    safe("shopOpen", function () {
      refreshMenu(pid);
    });
};

onPlayerBoughtShopItem = function (pid, categoryKey, itemKey, item, userInput) {
  safe("shop", function () {
    onShopBuy(pid, categoryKey, itemKey, userInput);
  });
};

onPlayerAltAction = function (pid, x, y, z, block, targetEId) {
  safe("alt", function () {
    if (BG.interact(pid, x, y, z, targetEId)) return; // ボードゲーム卓への操作
    onAlt(pid, x, y, z, block, targetEId);
  });
};

onPlayerChat = function (pid, message) {
  if (typeof message === "string" && message.charAt(0) === "!") {
    var handled = safe("chat", function () {
      return BG.command(pid, message) || handleCommand(pid, message);
    });
    if (handled) return false;
  }
};

playerCommand = function (pid, command) {
  var handled = safe("cmd", function () {
    return BG.command(pid, command) || handleCommand(pid, command);
  });
  if (handled) return true;
};

onPlayerAttemptChangeBlock = function (pid, x, y, z) {
  if (safe("boardProtect", function () {
    return BG.protects(x, y, z);
  })) return "preventChange";
};

onUiRequestResponded = function (pid, id, response) {
  safe("boardUi", function () {
    BG.uiResponded(pid, id, response);
  });
};

onClose = function () {
  safe("boardClose", BG.close);
  for (var key in MESH) {
    try {
      api.deleteMeshEntity(MESH[key].id);
    } catch (e) {}
  }
};
