/* =========================================================================
 *  CARD LOUNGE  -  Bloxd.io World Code
 *  マルチテーブル・カードゲームラウンジ
 *    大富豪 (Daifugo) / ババ抜き (Old Maid) / UNO / ダウト (Doubt)
 *    1卓 1〜6人、足りない人数は CPU が自動補完
 *
 *  使い方: world_code.min.js の全体を World Code (F8) に貼り付けて保存する（このファイルは編集用で、長さの上限をこえているため貼り付けられない。作り直し: node tools/build.js）。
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
 *    [10.5] BOARD GAMES  2人用ボードゲーム卓（オセロ / 将棋 / チェス）
 *    [10.6] ESTATE       モノポリー（2〜6人の不動産ボードゲーム）
 *    [10.7] CATAN        カタン（2〜4人の開拓ボードゲーム）
 *    [10.8] LIFE         リアル人生ゲーム（1〜6人のすごろく。日本円・株・不動産・転職）
 *    [11] CALLBACKS      Bloxd のコールバック登録 */

/* ==== [1] CONFIG */
var CFG = {
  /* テーブル一覧。増減はこの配列を編集するだけでよい。
   *  center : [x, y, z]  卓面の中心。y は「カードを置く面の高さ」
   *           (例: 卓のブロックが y=5 にあるなら 6)
   *  radius : 卓面の半径（カードはこの範囲内に並ぶ）
   *  seatCount : 席数 1〜6（円周上に自動配置）
   *  seats  : 席の立ち位置を直接指定する場合 [[x,y,z], ...]（最大6、seatCountより優先）
   *  seatDist / floorY / angle0 : 自動配置時の 中心からの距離 / 足元の高さ / 開始角度(度) */
  tables: [
    {name: "テーブル1", center: [0.5, 6, 0.5], radius: 2.5, seatCount: 6}, {name: "テーブル2", center: [16.5, 6, 0.5], radius: 2.5, seatCount: 6},
    {name: "テーブル3", center: [0.5, 6, 16.5], radius: 2.5, seatCount: 6}, {name: "テーブル4", center: [16.5, 6, 16.5], radius: 2.5, seatCount: 6},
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
    back: -1.1, // 卓の縁からどれだけ外側に置くか（マイナスで内側 = 真上寄り）
    height: 4.5, // 卓面からの高さ（天井は卓面から 6 ブロック上なので、それより低くする）
    lookIn: 1.05, // 注視点を中心から自分側へずらす量（大きいほど手札が画面の上に寄り、下の体力バーに隠れない）
    fov: 66,
    facing: "cursor", // マウスカーソル（スマホはタップした所）でカードを直接選べる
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
    images: {daifugo: "Block of Gold", oldmaid: "Book", uno: "Red Concrete", doubt: "Moonstone"},
    blurb: {
      daifugo: ["強いカードを出して手札を早く無くす", "8切り / 革命あり / 3〜6人"], oldmaid: ["となりの人からカードを引いてペアを捨てる", "最後にジョーカーを持っていたら負け / 2〜6人"],
      uno: ["同じ色か同じ数字を出していく", "残り1枚で UNO 宣言 / 2〜6人"], doubt: ["数字を宣言して裏向きで出す（うそもOK）", "うそだと思ったらダウト / 2〜6人"],
    },
  },

  // カードの卓は、卓の上の 3D ボタンだけで操作する。true にすると、画面左のキー操作のボタンも出す
  cardKeys: false,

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
    // 大富豪のローカルルール（ロビーオーナーが「ルール設定」で変更できる）
    daifugo: {
      enabled: true, minPlayers: 3, jokers: 2, eightCut: true, revolution: true, jBack: false, shibari: false, spade3: false, fiveSkip: false,
      kaidan: false, sevenPass: false, tenDiscard: false, nineReverse: false, sandstorm: false, foulFinish: false,
    },
    // tempo: 演出の速さ（1 = ゆっくり / 2 = ふつう / 3 = はやい）
    oldmaid: {enabled: true, minPlayers: 2, tempo: 2, cpuOnly: 0.55, thinkMs: [1700, 3000]}, // cpuOnly: 人が関わらない番を短くする倍率 / thinkMs: CPU が引く前に迷う時間
    // drawUntil: 出せるまで引く / stack: +2・+4 を重ねて回せる
    uno: {enabled: true, minPlayers: 2, handSize: 7, unoPenalty: 2, playUntilOne: false, drawUntil: false, stack: false},
    doubt: {enabled: true, minPlayers: 2, maxCards: 4, maxTurns: 150}, // maxTurns 到達で手札の少ない順に決着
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
    tiers: [["木", 0, "#c08a50", "Maple Wood Planks"], ["石", 200, "#a8a8a8", "Stone"], ["鉄", 500, "#e6e6e6", "Block of Iron"], ["金", 900, "#ffd24a", "Block of Gold"], ["ダイヤ", 1400, "#5ee6ff", "Block of Diamond"]],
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
    // 座っている卓のメッシュだけを表示する。席についていない人に見えるのは「ここに座る」などの入口の案内だけ
    // true にすると、席についていない人には全部の卓のメッシュが見える（立ったまま観戦できる）
    showOthers: false,
    hideDist: 24, // カードメッシュが見える距離
    maxMeshesPerTable: 320, // 1卓あたりのメッシュ上限
    lobbyMeshCap: 390, // ロビー全体で使うメッシュの上限（Bloxd の上限は400）
    // カードの大きさ（ブロック単位）。手札は卓の上に立てて、重ねて並べる
    cardW: 0.42,
    cardH: 0.64,
    cardT: 0.012, // カードの厚み
    fanDepth: 0.026, // 重ねるとき1枚ごとに手前へずらす量（めり込み防止）
    faceMargin: 0.045, // 文字とカードの縁の間隔
    border: 0.032, // 色付きの枠の太さ
    glyphPx: 0.062, // 数字の1ドットの大きさ
    unoPx: 0.086, // UNO の数字の1ドットの大きさ
    suitPx: 0.03, // マーク（スート）の1ドットの大きさ（数字の下に離して描く）
    suitGap: 0.03, // 数字とマークの間のすき間
    pixT: 0.02, // 文字ブロックの厚み
    faceT: 0.02, // 台紙から色の面までの段差（小さすぎると面がちらつく）
    suitIcons: true, // 数字の下にスート記号を描く（メッシュが足りないと自動で省略）
    fanWidth: 2.4, // 手札を並べる幅
    minStep: 0.27, // カードの最小間隔（これより詰まると2段目に並べる）
    centerScale: 1.6, // 場のカード（中央）の大きさの倍率
    centerV: 0.33, // 場のカードを置く位置（卓の中心より奥がプラス）
    rowRise: 0.42, // 2段目の高さ
    handFlat: true, // 手札を卓の上に寝かせて並べる（上からのカメラで読みやすい）。false で立てて並べる
    flatWidth: 5.7, // 手札を並べる幅
    handScale: [1.5, 1.25], // 手札の大きさの倍率 [handBig 枚まで, それより多いとき]
    handBig: 7,
    handLift: 0.07, // 手札を卓の面からどれだけ浮かせるか（下に敷く板とちらつかないように）
    tray: [24, 30, 42], // 手札の下に敷く板の色（床や卓の模様に埋もれないように）
    trayTurn: [255, 190, 0], // 自分の番のとき、板のふちに出る色
    trayEdge: [70, 80, 96], // 自分の番でないときのふちの色
    selEdge: [40, 225, 95], // 選んだカードのふちの色
    dimCard: [0.68, 0.5, 0.68], // 今は出せないカードの暗さ [トランプ, UNO, UNO の黄色（黒い字なので控えめ）]（1 で暗くしない）
    tagLift: 0.82, // 名札がメッシュの位置からどれだけ上に出るか（実機の画面から測った値）
    tagBack: 0.086, // 同じく、どれだけ奥に出るか
    flatPerRow: 10, // 1 段に重ねずに並べる枚数。これより多いと 2 段、20 枚を超えると少しずつ重ねる
    flatGap: 0.04, // カードのすき間
    flatFront: 2.45, // 卓の中心から手札の手前の端までの距離
    flatFar: 0.55, // ババ抜きで引く相手のカードの、手前の端の位置（中心より奥がプラス）
    flatLayer: 0.06, // 重ねるときの高さの差（ちらつき防止）
    drawMs: 450, // UNO でカードを引いたとき、山札から手札へ動く時間（ミリ秒。0 で演出なし）
    drawGap: 160, // 2 枚以上引くとき、1 枚ごとにずらす時間（ミリ秒）
    stackDist: 1.75, // ほかの人の裏向きの束を置く、中心からの距離
    sideTag: [1.95, 0.24], // 左右の席の名札の位置 [横, 奥]
    ownTag: [1.95, 0.3], // 真正面の席（自分）の名札の位置
    farTag: [1.82, 0.88],
    nearTag: [1.95, -0.28], // 手前の席の名札の位置（束は手札に隠れるので、名札だけを出す）
    markerDist: 2.05, // 席の目印（名前の札）を置く、中心からの距離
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
    unoBody: {R: [215, 35, 35], B: [25, 90, 200], Y: [240, 190, 20], G: [40, 160, 60], W: [22, 22, 22]}, // UNO のカードの色
    unoEdge: [250, 250, 250], // UNO のカードの白いふち
    glyphBlocks: { red: "Red Concrete", black: "Black Concrete", joker: "Purple Concrete", white: "White Concrete", uno: {R: "Red Concrete", B: "Blue Concrete", Y: "Yellow Concrete", G: "Green Concrete"} },
    labelSetting: "nameTagInfo", // ラベルが出ない場合は "multilineTextBox" に変更
    labelFont: "20px",
    seatBlocks: {empty: "White Wool", human: "Lime Wool", bot: "Light Gray Wool", turn: "Yellow Wool", out: "Gray Wool"},
    backTrump: [35, 55, 130], // トランプ裏面の色（濃紺）
    backUno: [28, 28, 28], // UNO 裏面の色（黒）
    pileWhite: [240, 240, 240],
  },

  colors: {
    accent: "#66ccff",
    text: "#ffffff",
    dim: "#c3ccd3",
    good: "#7cfc9a",
    warn: "#ffb347",
    gold: "#ffd24a",
    // HUD（暗い背景）用: 黒スートは明るい紺、赤スートは赤
    hudBlack: "#a8bfff",
    hudRed: "#ff8078",
    // 名札用。実機の名札は文字に黒いふちが付くので、必ず「暗い地に明るい文字」にする（明るい地に黒い文字は、ふちとくっついて潰れる）
    tagBlack: "#ffffff",
    tagRed: "#ff8a80",
    tagBg: "#141c22",
    joker: "#c77dff",
    uno: {R: "#ff7b70", B: "#72a6ff", Y: "#ffd23f", G: "#3fcf6b", W: "#ffffff"},
    unoRGB: {R: [215, 40, 40], B: [40, 90, 215], Y: [235, 195, 30], G: [40, 165, 70], W: [28, 28, 28]},
  },

  // スート記号。環境によって絵文字化して見える場合は { S: "S", H: "H", D: "D", C: "C" } に変更
  suitSymbols: {S: "\u2660", H: "\u2665", D: "\u2666", C: "\u2663"},

  /* カタン卓。1 つの { } が 1 卓（ふつうは 1 卓。2 卓以上にすると、3D メッシュの上限を分け合うので盤の飾りが少なくなる）
   *  base  : 盤面基準点 [x, y, z]。12x12 の海の左下隅（x, z が一番小さいブロック）で、y は床のブロックの高さ
   *          null = ホールの西の壁につながる別館の床に自動で置く（1 番目の卓だけ）
   *          盤の中心は base の x + 6, z + 6。ボタンを置く台は、中心から x -15〜+12, z -11〜+8 の範囲を使う
   *  seats : 座席の立ち位置 [[x, y, z], ...]（最大 4）。null = 盤の奥と手前に自動で 2 席ずつ */
  catanTables: [{name: "カタン卓", base: null, seats: null}],
  catanWinReward: 100, // カタンの優勝者がもらうコイン（カードと共通のコイン。参加費は無料）

  /* リアル人生ゲームの卓（1〜6人。足りない分は Bot）
   *  base  : 盤面基準点 [x, y, z]。37x31 の盤（ふちを含む）の左下隅（x, z が一番小さいブロック）で、y は床のブロックの高さ
   *          null = ホールの北の壁につながる別館の床に自動で置く（1 番目の卓だけ）
   *          盤の左に、操作ボタンを置く台を 14 ブロック分使う（base の x - 14 から x + 36 まで）。地面は床の 2 段下まで使う
   *  seats : 座席の立ち位置 [[x, y, z], ...]（最大 6）。null = 盤の奥と手前に自動で 3 席ずつ */
  lifeTables: [{name: "人生ゲーム卓", base: null, seats: null}],
  lifeWinReward: 100, // 人生ゲームの優勝者がもらうコイン（カードと共通のコイン。参加費は無料）

  debug: false,
};

var COL = CFG.colors;
// よく使う文字の色
var WHITE = "#ffffff", YEL = "#ffd54f", ORG = "#ffcc80", PINK = "#ff8a80", MINT = "#a5d6a7", ASH = "#b0bec5", SILV = "#e0e0e0";

/* ==== [2] UTIL */
function now() { return Date.now(); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function rint(n) { return Math.floor(Math.random() * n); }
function pickOne(a) { return a[rint(a.length)]; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
// 条件に合う最初の番号（なければ -1）
function findIdx(list, fn) { for (var i = 0; i < list.length; i++) if (fn(list[i])) return i; return -1; }
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) { var j = rint(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

var ERR_LAST = {};
function logErr(tag, e) {
  var t = now();
  if (ERR_LAST[tag] && t - ERR_LAST[tag] < 10000) return;
  ERR_LAST[tag] = t;
  try { console.log(`[CardLounge] ${tag}: ${e && e.stack ? e.stack : e}`); } catch (_) {}
}
function safe(tag, fn) { try { return fn(); } catch (e) { logErr(tag, e); } }

function pname(pid) { try { return api.getEntityName(pid) || "Player"; } catch (e) { return "Player"; } }
function online(pid) {
  if (!pid) return false;
  try { return api.playerIsInGame(pid); } catch (e) { return false; }
}
function msg(pid, text, color) {
  if (!pid) return;
  text = trFor(pid, text);
  try { if (color) api.sendMessage(pid, text, {color}); else api.sendMessage(pid, text); } catch (e) {}
}
function sound(pid, name, vol, rate) { if (!pid) return; try { api.playSound(pid, name, vol || 0.5, rate || 1); } catch (e) {} }
function click(pid, vol, rate) { sound(pid, "uiClick", vol, rate); }
function boxMesh(z, col, pos, info, base) { return createMesh("Box", {width: z[0], height: z[1], depth: z[2], diffuseColor: col, hideDist: CFG.render.hideDist}, pos, info, base); }
function words(text) { return String(text || "").trim().replace(/^[!\/]/, "").trim().split(/\s+/); } // チャットのコマンドを分ける
function setOpt(pid, key, val) {
  try { api.setClientOption(pid, key, trFor(pid, val)); return true; } catch (e) { logErr("setOpt " + key, e); return false; }
}
// 同じ見た目の文字片をつなげて、送る量を減らす
function compactToks(arr) {
  var out = [];
  for (var t of arr) {
    var last = out[out.length - 1];
    if (last && typeof t.str === "string" && typeof last.str === "string" && JSON.stringify(last.style) === JSON.stringify(t.style)) last.str += t.str; else out.push(typeof t.str === "string" ? {str: t.str, style: t.style} : t);
  }
  return out;
}
// 画面の右の文字を読みやすくする: 小さい字は大きく、暗い色は明るく、長い行は折り返す。
// 文字の場所は一番長い行の幅で決まるので、行が長いと、そのぶん左の盤にかぶさる
var INFO = {min: 15, line: 290, light: 165};
function liftColor(c) {
  if (typeof c !== "string" || c.length !== 7 || c[0] !== "#") return c;
  var a = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), l = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11;
  if (!(l < INFO.light)) return c;
  return "#" + a.map((v) => ("0" + Math.round(v + (255 - v) * (INFO.light - l) / (255 - l)).toString(16)).slice(-2)).join("");
}
function tidyInfo(arr) {
  var out = [], w = 0;
  compactToks(arr).forEach((t) => {
    if (typeof t.str !== "string") { out.push(t); w += 20; return; }
    var st = {}, k, s = "", gap = -1, gapW = 0;
    for (k in t.style) st[k] = t.style[k];
    var px = Math.max(INFO.min, parseFloat(st.fontSize) || 16);
    if (st.fontSize) st.fontSize = px + "px";
    if (st.color) st.color = liftColor(st.color);
    for (var i = 0; i < t.str.length; i++) {
      var c = t.str[i], n = t.str.charCodeAt(i), cw = px * (n === 32 ? 0.3 : n < 256 ? 0.6 : 1);
      if (c === "\n") { s += c; w = 0; gap = -1; continue; }
      if (w + cw > INFO.line && "、。」）]".indexOf(c) < 0) {
        if (gap >= 0) { s = s.slice(0, gap) + "\n" + s.slice(gap + 1); w -= gapW; } else { s += "\n"; w = 0; }
        gap = -1;
        if (c === " " && !w) continue;
      }
      s += c; w += cw;
      if (c === " ") { gap = s.length - 1; gapW = w; }
    }
    out.push({str: s, style: st});
  });
  return out;
}
function hdist(a, b) { var dx = a[0] - b[0], dz = a[2] - b[2]; return Math.sqrt(dx * dx + dz * dz); }
function secsLeft(ms) { return Math.max(0, Math.ceil((ms - now()) / 1000)); }
function posOf(pid) { try { return api.getPosition(pid); } catch (e) { return null; } }

// ---- どの卓でも使う部品。API が失敗しても止まらないように、ここでまとめて受ける ----
function playerIds() { try { return api.getPlayerIds(); } catch (e) { return []; } }
function newMesh(type, opts) { try { return api.attemptCreateMeshEntity(type, opts, ""); } catch (e) { return null; } }
function dropMesh(id) { delete TAGS[id]; try { api.deleteMeshEntity(id); } catch (e) {} }
function reshape(id, type, opts) { try { api.updateMeshEntity(id, type, opts); } catch (e) {} }
function setPos(id, x, y, z) { try { api.setPosition(id, x, y, z); } catch (e) {} }
function setSee(pid, id, v) { setFor(pid, id, "canSee", v); }
function bigText(pid, text, ms) { try { api.queueMiddleTextUpper(pid, trFor(pid, text), ms); } catch (e) {} }
function lowText(pid, text, ms) { try { api.queueMiddleTextLower(pid, trFor(pid, text), ms); } catch (e) {} }
function apiLog(tag, e) { try { api.log(`${tag} error: ${e} ${e && e.stack}`); } catch (e2) {} }
function tell(pid, text, color) { msg(pid, text, color || SILV); }
function hudS(str, color, bold, size) { return S(str, color || SILV, bold, size); }
// 同じ場所に同じブロックを何度も置かない（cache: 置いた物の記録）
function putBlock(cache, x, y, z, name) {
  var k = `${x},${y},${z}`;
  if (cache[k] === name) return;
  try { api.setBlock(x, y, z, name); cache[k] = name; } catch (e) {}
}
// 候補のうち、ゲームにある最初のブロックの名前
function pickBlock(list) {
  for (var q of list) { try { if (api.blockNameToBlockId(q, true) != null) return q; } catch (e) { return q; } }
  return list[list.length - 1];
}
function pickBlocks(out, table) { for (var k in table) out[k] = pickBlock(table[k]); }
// 少し光る箱の設定（glow: 自分で光る強さ）
function glowBox(w, h, d, col, glow) { return {width: w, height: h, depth: d, diffuseColor: col, emissiveColor: col.map((c) => Math.round(c * glow))}; }
function dark(col, k) { return `rgb(${col.map((c) => Math.round(c * k)).join(",")})`; } // 名札の背景用に暗くした色
// 名札の文字の幅（全角 1 文字 = 1）と、幅 w（ブロック）に収まるいちばん大きい文字（K: { unit, pad, min, max }）
function emLen(str) { var n = 0; for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); n += c === 32 ? 0.3 : c < 256 ? 0.62 : 1; } return n; }
function fitPx(K, n, w, max) { return Math.round(Math.max(K.min, Math.min(max || K.max, (w - K.pad) / (n * K.unit)))); }
// 座っている人の固定カメラ。playerFacing が使えないときは、マウスで見回して画面の中央で狙う（look）
function lockCamera(pid, K, pos, at, look) {
  var cam = {mode: "fixed", position: pos, lookAt: at, fov: K.fov, blendInMs: K.blendMs};
  if (K.facing) cam.playerFacing = K.facing;
  try { api.setClientOption(pid, "gameCamera", cam); } catch (e) { delete cam.playerFacing; if (look) cam.playerLook = look; setOpt(pid, "gameCamera", cam); }
}
function freeCamera(pid, ms) { setOpt(pid, "gameCamera", {mode: "default", blendInMs: ms}); }
// 画面の右の文字を、変わったときだけ送る。c が null なら消して、ほかの卓に場所を譲る（onFree）
function pushHud(keys, pid, c, onFree) {
  if (!c) {
    if (keys[pid]) { delete keys[pid]; setOpt(pid, "RightInfoText", ""); if (onFree) onFree(pid); }
    return;
  }
  c = tidyInfo(trFor(pid, c));
  var k = JSON.stringify(c);
  if (keys[pid] === k) return;
  keys[pid] = k;
  setOpt(pid, "RightInfoText", c.length ? c : "");
}

/* ==== [2.5] LANG（日本語 / English）
 *   ゲームの文は全部、日本語で作る。画面やチャットへ出す直前に、見る人が英語を選んでいれば英語に直す（下の辞書 EN_WORDS / EN_FORMS）。
 *   名札は 1 つのメッシュをみんなで見るので、日本語の元を TAGS に覚えておき、英語の人にだけ英語の名札を送る。
 *   文を増やしたら、辞書にも足す（足し忘れは EN=log node tools/sim_test.js で見つかる）。
 *   EN_FORMS の英語: {} 順番どおり / {1} 番号で指定 / {$} 万円 → ¥ / {#} 順位（1st, 2nd …） */
var EN_WORDS = {
  // カードゲーム・共通
  "テーブル1": "Table 1", "テーブル2": "Table 2", "テーブル3": "Table 3", "テーブル4": "Table 4", "強いカードを出して手札を早く無くす": "Play stronger cards and empty your hand first",
  "8切り / 革命あり / 3〜6人": "8 stop / revolution / 3-6 players", "となりの人からカードを引いてペアを捨てる": "Draw from your neighbor and discard pairs",
  "最後にジョーカーを持っていたら負け / 2〜6人": "Whoever holds the Joker at the end loses / 2-6 players", "同じ色か同じ数字を出していく": "Match the color or the number",
  "残り1枚で UNO 宣言 / 2〜6人": "Call UNO with 1 card left / 2-6 players", "数字を宣言して裏向きで出す（うそもOK）": "Play face down and name a number (bluffing is OK)",
  "うそだと思ったらダウト / 2〜6人": "Call \"Doubt\" if you smell a lie / 2-6 players", "CPU太郎": "CPU Taro", "CPU花子": "CPU Hana", "CPU次郎": "CPU Jiro", "CPU桜": "CPU Sara", "CPU健太": "CPU Ken",
  "CPU美咲": "CPU Misa", "木": "Wood", "石": "Stone", "鉄": "Iron", "ダイヤ": "Diamond", "カタン卓": "Catan table", "人生ゲーム卓": "Life table", "赤": "Red", "青": "Blue", "黄": "Yellow", "緑": "Green", "ワイルド": "Wild",
  "スキップ": "Skip", "リバース": "Reverse", "ワイルド+4": "Wild+4", "ジョーカー": "Joker", "休": "Skp", "逆": "Rev", "テーブル": "Table", "勝利/試合  ": "Wins/Games  ", "そのテーブルはありません。": "That table does not exist.",
  " は準備中です。少し待ってください。": " is getting ready. Please wait a moment.", " は試合中です。近くで観戦できます（試合後に席が空きます）。": " is in a game. You can watch nearby (a seat opens after the game).",
  "すでに着席しています。「席を立つ」で離席できます。": "You are already seated. Use \"Leave seat\" to stand up.", "カード卓へ移動": "moved to a card table", " は満席です。": " is full.",
  "試合中です。5秒以内にもう一度「席を立つ」を押すと棄権します（CPUが代わりに打ちます）。": "A game is in progress. Press \"Leave seat\" again within 5 seconds to forfeit (a CPU will play for you).", " が離席しました。": " left the seat.",
  "人数（CPU を入れて最低この人数で遊ぶ）": "Players (minimum, including CPUs)",
  "人が足りないときは CPU が入ります。人がこれより多いときは全員で遊びます。": "CPUs join when there are not enough people. If there are more people than this, everyone plays.", "1ターンの持ち時間（秒）": "Time per turn (seconds)",
  "時間を過ぎると自動で行動します。": "When the time runs out, a move is made for you.", "大富豪: ジョーカーの枚数": "Daifugo: Number of Jokers",
  "ジョーカーは一番強いカード。ほかのカードと組み合わせて、どの数字の代わりにもなる。": "The Joker is the strongest card. It can also stand in for any number in a set.", "大富豪: 8切り": "Daifugo: 8 stop",
  "8 を出すと場が流れ、出した人からまた始める。": "Playing an 8 clears the pile, and the same player leads again.", "大富豪: 革命": "Daifugo: Revolution",
  "同じ数字を4枚以上出すと強さが逆になる（3 が一番強く、2 が一番弱い）。もう一度起こすと元に戻る。": "Playing 4 or more of a kind reverses the strength (3 is the strongest, 2 the weakest). Another one turns it back.",
  "大富豪: 11バック": "Daifugo: Jack back", "J を出すと、場が流れるまで強さが逆になる。": "Playing a J reverses the strength until the pile is cleared.", "大富豪: 縛り": "Daifugo: Suit lock",
  "同じマークが2回続けて出ると、場が流れるまでそのマークしか出せない。": "If the same suit is played twice in a row, only that suit can be played until the pile is cleared.", "大富豪: スペ3返し": "Daifugo: 3 of Spades",
  "ジョーカー1枚に対してだけ、スペードの3 で勝てる。勝つと場が流れる。": "Only the 3 of Spades beats a single Joker. Winning with it clears the pile.", "大富豪: 5飛ばし": "Daifugo: 5 skip",
  "5 を出すと、出した枚数だけ次の人を飛ばす。": "Playing 5s skips that many players.", "大富豪: 階段": "Daifugo: Runs",
  "同じマークで数字が3枚以上続くカード（例: 4 5 6 のハート）をまとめて出せる。次の人は同じ枚数の、より強い階段しか出せない。": "You can play 3 or more cards in a row of the same suit (like 4 5 6 of Hearts). The next player must play a stronger run of the same length.",
  "大富豪: 7渡し": "Daifugo: 7 pass", "7 を出すと、出した枚数だけ自分のカードを選んで次の人に渡す。": "Playing 7s lets you pick that many cards and give them to the next player.", "大富豪: 10捨て": "Daifugo: 10 discard",
  "10 を出すと、出した枚数だけ自分のカードを選んで捨てる。": "Playing 10s lets you pick that many cards and discard them.", "大富豪: 9リバース": "Daifugo: 9 reverse", "9 を出すと、順番が逆回りになる。": "Playing a 9 reverses the turn order.",
  "大富豪: 砂嵐": "Daifugo: Sandstorm", "3 を3枚出すと、3枚出しの場なら何にでも勝てて、場が流れる。": "Three 3s beat any set of three and clear the pile.", "大富豪: 反則上がり": "Daifugo: Foul finish",
  "最後の1手に ジョーカー・2（革命中は3）・8（8切りありのとき）・スペードの3（スペ3返しありのとき）を含めて上がると最下位になる。": "If your last play has a Joker, a 2 (a 3 in a revolution), an 8 (with 8 stop) or the 3 of Spades (with that rule), you drop to last place.",
  "UNO: 最初の手札の枚数": "UNO: Starting hand", "ゲーム開始時に配る枚数。": "Cards dealt at the start of the game.", "UNO: 出せるまで引く": "UNO: Draw until playable",
  "山札から引くとき、出せるカードが来るまで引き続ける。OFF なら1枚だけ引く。": "Keep drawing until you get a card you can play. If OFF, draw only 1.", "UNO: +2 / +4 の重ね": "UNO: Stack +2 / +4",
  "+2 には +2、+4 には +4 を重ねて次の人に回せる。重ねられない人は合計の枚数を引く。": "You can put a +2 on a +2, or a +4 on a +4, and pass it on. Whoever cannot stack draws the total.",
  "UNO: UNO 宣言忘れの罰（枚）": "UNO: Penalty for not calling UNO (cards)", "残り1枚で UNO と言わなかったときに引く枚数。0 なら罰なし。": "Cards to draw if you do not say UNO with 1 card left. 0 means no penalty.",
  "UNO: 最後まで順位を決める": "UNO: Play for every place", "ON なら1人上がっても続けて全員の順位を決める。OFF なら1人上がったら終わり。": "If ON, keep playing until every place is decided. If OFF, the game ends when 1 player goes out.",
  "ババ抜き: 演出の速さ（1 ゆっくり / 2 ふつう / 3 はやい）": "Old Maid: Pace (1 slow / 2 normal / 3 fast)", "カードを引くときやめくるときの演出の長さを変える。": "Changes how long drawing and flipping cards takes.", "最初の手札の枚数": "Starting hand",
  "手札": "Hand", " がロビーオーナーです。卓の上の「ルール設定」で人数やルールを変えられます。": " is now the lobby owner. Use \"Rules\" on the table to change players and rules.",
  "設定を変えられるのはロビーオーナーだけです。": "Only the lobby owner can change the settings.", "試合中は設定を変えられません。次の試合から変更できます。": "You cannot change settings during a game. Try again before the next one.",
  "その値は選べません。": "You cannot choose that value.", "ロビーオーナーだけが使えます。": "Only the lobby owner can use this.", "試合中です。": "A game is in progress.",
  "卓の上のボタンをクリックして投票: ": "Click a button on the table to vote: ", "B キーでメニューを開いて投票: ": "Press B to open the menu and vote: ",
  "Bキーで投票（押すたびにゲームが切り替わります）: ": "Press B to vote (each press changes the game): ", "先にテーブルに着席してください。": "Please sit at a table first.", "今は投票できません。": "You cannot vote right now.", "ゲーム投票": "Game vote",
  "大富豪のルール": "Daifugo rules", "UNO のルール": "UNO rules", "テーブル設定": "Table settings", "あなたの成績": "Your stats", "遊び方": "Help",
  "ルールは卓の上の「ルール設定」でも変更（オーナー）\n": "You can also change rules with \"Rules\" on the table (owner)\n", "投票の時間ではありません": "It is not voting time", "着席すると投票できます": "Sit down to vote", "投票中": "Voted",
  "投票する": "Vote", "受付外": "Closed", " に投票しました": ": vote counted", "なし": "None", "投票を締め切って開始": "Close the vote and start", "すぐに投票を始める": "Start voting now",
  "オーナーだけが使えます。待たずに始めたいときに押してください。": "Only the owner can use this. Press it to start without waiting.", "開始": "Start", "オーナーのみ": "Owner only", "OFF にする": "Turn OFF", "ON にする": "Turn ON",
  " にする": " - set", "コイン ": "Coins ", "記録": "Record", "着席 / 離席": "Sit / Leave", "席の四角い目印か卓をクリックで座る。「席を立つ」をクリックで離席。": "Click a square seat marker or the table to sit. Click \"Leave seat\" to stand up.",
  "投票": "Vote", "カードを出す": "Play a card", "UNO はカードをクリックで出す。大富豪とダウトはカードをクリックで選び、「出す」をクリック。": "In UNO, click a card to play it. In Daifugo and Doubt, click cards to select them, then click \"Play\".",
  "時間切れ": "Time out", "持ち時間を過ぎると自動で行動します。3回続くと放置あつかい。": "When your time runs out, a move is made for you. After 3 in a row you count as away.", "ロビーオーナー": "Lobby owner",
  "最初に座った人がオーナー。卓の上の「ルール設定」で人数・持ち時間・ルールを変えたり、「すぐ開始」で始められる。": "The first player to sit is the owner. Use \"Rules\" on the table to change players, time and rules, or \"Start now\" to begin.",
  "UNO の山札": "UNO draw pile", "卓の上の黒い山札か「引く」をクリックで引く。引いたカードを出さないなら「パス」をクリック。": "Click the black pile on the table or \"Draw\" to draw. If you do not play the drawn card, click \"Pass\".",
  "リーダーボード\n": "Leaderboard\n", "リーダーボード（G で閉じる）\n": "Leaderboard (press G to close)\n", "あなた: ": "You: ", "（最高ランク）\n": " (top rank)\n", "  まだ記録がありません\n": "  No records yet\n",
  " が退出しました。CPUが引き継ぎます。": " left. A CPU takes over.", "カードゲーム": "Card games", "ボードゲーム": "Board games", "名前": "Name", "カード": "Cards", "カードRP": "Card RP", "ボード": "Board",
  "放置状態だったため離席しました。": "You were away, so you left the seat.", "時間切れ - 自動で行動しました。": "Time out - a move was made for you.", " は放置中のため CPU が代打ちします。": " is away, so a CPU plays instead.",
  "放置状態です。卓の上のカードかボタンをクリックすると操作に戻れます。": "You are marked as away. Click a card or button on the table to come back.", "プレイヤーが全員退出したため試合を終了しました。": "Everyone left, so the game ended.",
  "もう上がっています。観戦してお待ちください。": "You are already out. Please watch and wait.", "エラーが発生しました。": "Something went wrong.", "おかえりなさい。操作に戻りました。": "Welcome back. You are in control again.", "左へ": "Move left",
  "右へ": "Move right", "カードを選択/解除": "Select / unselect card", "渡す": "Give", "捨てる": "Discard", "スペ3返し！": "3 of Spades!", "砂嵐！": "Sandstorm!", "8切り！": "8 stop!",
  "9リバース！ 順番が逆回りになりました。": "9 reverse! The turn order is reversed.", "11バック！ 場が流れるまで強さが逆になります。": "Jack back! Strength is reversed until the pile is cleared.", "大富豪": "Daifugo",
  "場と同じ枚数で強いカードを出す。3が最弱・2が最強・ジョーカーは最強。8切り、4枚出しで革命。": "Play stronger cards, the same number of cards as the pile. 3 is the weakest, 2 the strongest, the Joker beats all. 8 stop; four of a kind makes a revolution.",
  "あなたの番ではありません。": "It is not your turn.", "親なのでパスできません。好きなカードを出してください。": "You lead, so you cannot pass. Play any cards.", " はパス。": " passed.",
  "カードを選んで「出す」か「パス」をクリックしてください。": "Choose cards and click \"Play\", or click \"Pass\".", "先に出すカードをクリックして選んでください。": "Click the cards you want to play first.",
  "同じ数字か、同じマークで3枚以上続く数字（階段）を出してください。": "Play cards of the same number, or 3 or more in a row of the same suit (a run).",
  "同じ数字のカードだけ出せます（ジョーカーは代用可）。": "Only cards of the same number (Jokers can stand in).", " 枚で出してください。": " cards needed.", "より弱い（逆転中）": "weaker (reversed)", "より強い": "stronger",
  "革命！ 強さが逆転しました。": "Revolution! Strength is reversed.", "革命返し！ 強さが元に戻りました。": "Counter-revolution! Strength is back to normal.", "カードを選んでいます。": "Choosing cards.", "場: ": "Pile: ",
  "なし（何でも出せる）": "Empty (play anything)", "革命中\n": "Revolution\n", "11バック中\n": "Jack back\n", "今は弱いカードが強い\n": "Weak cards are strong now\n", "7渡し ": "7 pass ", "10捨て ": "10 discard ",
  "革命中": "Revolution", "逆転中": "Reversed", "場なし": "Empty", "選んだカードを渡す": "Give the selected cards", "選んだカードを捨てる": "Discard the selected cards", "選んだカードを出す": "Play the selected cards", "パス": "Pass",
  "明るいカードをクリックで選び「出す」 / 「パス」": "Click bright cards, then \"Play\" / or \"Pass\"", "好きなカードをクリックで選び「出す」": "Click any cards, then \"Play\"",
  "カードをクリックして先に選んでおけます": "You can click cards to select them in advance", "大貧民": "Beggar", "富豪": "Rich", "貧民": "Poor", "平民": "Middle", "……！": "......!", "えっ": "Huh?", "そ、それは…": "Th-that one...",
  "ふーん…": "Hmm...", "カードをつき出せるのは、引かれる番のときだけです。": "You can push a card forward only when someone is drawing from you.", "これ、おすすめ": "I recommend this one", "どうぞどうぞ": "Please, go ahead",
  "いいカードだよ": "This is a good card", "引いてみる？": "Want this one?", " が手札をまぜた": " shuffled their hand", "この 1 枚を引く……": "Drawing this card...",
  "ババを引いてしまった……ほかの人には黙っておこう": "You drew the Joker... keep it secret from the others", " にババを引かせた！": " was made to draw the Joker!", " が引いた……ペアなし": " drew... no pair", "ババ！！": "Joker!!",
  "ババが出ていった！": "The Joker is gone!", "うそ…": "No way...", "やられた…": "You got me...", " …ペアなし。手札に加えた": " ...no pair. Added to your hand", " はペアにならなかった": " got no pair", "ペアなし": "No pair",
  "うーん…": "Hmm...", "はずれ…": "Missed...", " のペアがそろった": " made a pair", "ペア！": "Pair!", "。ペアを捨てました。": ". You discarded a pair.", "（ペア！）": " (pair!)", " が上がり！": " is out!", "最後の一騎打ち！": "Final duel!",
  "最後に残った 1 枚は……": "The last card is...", "ババはあなた……負け！": "You have the Joker... you lose!", " がババ！": " has the Joker!", " がジョーカーを持ったまま負け！": " was left with the Joker and loses!", "ババ抜き": "Old Maid",
  "次の人から1枚引き、ペアは捨てる。最後にジョーカーを持っていたら負け！ 引かれる番のときは、自分のカードをクリックするとつき出して惑わせられます。": "Draw 1 card from the next player and discard pairs. Whoever holds the Joker at the end loses! When someone draws from you, click your cards to push them forward and tease.",
  "カードを配っています……": "Dealing cards...", "ババは、だれかの手の中に……": "The Joker is in someone's hand...", "ババを持っている……": "You have the Joker...", "ババは持っていない": "You do not have the Joker",
  "引くカードを選んでください（カードをクリック）。": "Choose a card to draw (click it).", "引ける相手がいません。": "There is nobody to draw from.", "そこにカードはありません。": "There is no card there.", "このカードを引く": "Draw this card",
  " があなたのカードを選んでいます。カードをクリックでつき出して惑わせよう": " is choosing one of your cards. Click cards to push them forward", " から引くカード:\n": ": card to draw\n", "手札をまぜる": "Shuffle hand",
  "選んだカードを引く": "Draw the selected card", "カードをつき出す / 戻す": "Push / pull back a card", " が 1 枚つき出してきた！ 引く？": " pushed a card forward! Take it?", "引きたいカードをクリック": "Click the card you want to draw",
  "自分の番を待ってください": "Please wait for your turn", "負け": "Loser", "1抜け": "1st out", "セーフ": "Safe", "山札を切り直しました。": "The draw pile was reshuffled.", ": UNO！": ": UNO!", "リバース！": "Reverse!",
  " はスキップ。": " is skipped.", "同じ色か同じ数字・記号を出す。ワイルドで色を変更。残り1枚になる前に「UNO！」をクリック": "Match the color, number or symbol. Wild changes the color. Click \"UNO!\" before you are down to 1 card",
  "最初のカード: ": "First card: ", "UNO 宣言しました。カードを出してください。": "UNO called. Now play a card.",
  "UNO は「自分の番で残り2枚のとき」か「残り1枚になった直後」に宣言できます。": "Call UNO on your turn with 2 cards left, or right after you are down to 1.", "先に中央の色をクリックして選んでください。": "Click a color in the centre first.",
  "カードを1枚選んでください。": "Choose 1 card.", "引いたカードだけ出せます。出さない場合は「パス」。": "You can only play the card you drew. If not, click \"Pass\".",
  "もう引きました。引いたカードを出すか「パス」をクリック。": "You already drew. Play that card or click \"Pass\".", "引けるカードがありません。": "There are no cards to draw.", " を引きました。": " - you drew this.", " が1枚引きました。": " drew 1 card.",
  "先に山札から1枚引いてください。": "Draw a card from the pile first.", "カードをクリックで出す / 山札をクリックで引く": "Click a card to play / click the pile to draw", " は残り1枚！": " has 1 card left!", "場札: ": "Top card: ",
  "   色: ": "   Color: ", ">> 時計回り": ">> clockwise", "<< 反時計回り": "<< counter-clockwise", "今の色: ": "Color now: ", "山札 ": "Pile ", "引いたカードを出す": "Play the drawn card", " 枚引く": " cards: draw",
  "山札から引く": "Draw from the pile", "UNO 宣言！": "Call UNO!", "中央の色をクリックして選ぶ": "Click a color in the centre", "引いたカードをクリックで出す / 「パス」をクリック": "Click the drawn card to play it / click \"Pass\"",
  " 枚の攻撃！ 同じカードをクリックで重ねる / 山札をクリックで引く": " card attack! Click the same card to stack / click the pile to draw", "明るいカードをクリックで出す / 山札をクリックで引く": "Click a bright card to play / click the pile to draw",
  "優勝": "Winner", "ターン上限に達しました。手札の少ない順に決着。": "Turn limit reached. Fewest cards wins.", " がダウト！ 中身: ": " calls doubt! Cards: ", "嘘でした！ ": "It was a lie! ", "本当でした！ ": "It was true! ", "ダウト": "Doubt",
  "指定の数字として1〜4枚を裏向きで出す。嘘もOK。怪しいと思ったら「ダウト！」をクリック": "Play 1-4 cards face down as the called number. Lying is OK. If it smells fishy, click \"Doubt!\"", "今はダウトできません。": "You cannot call doubt now.",
  "自分にはダウトできません。": "You cannot doubt yourself.", "ダウト受付が終わるまで待ってください。": "Please wait until the doubt time ends.", "次の数字: ": "Next number: ", "次に出す数字": "Next number to play", "ダウト！": "Doubt!",
  "嘘だと思ったら「ダウト！」をクリック": "If you think it is a lie, click \"Doubt!\"", "ダウト待ち...": "Waiting for doubts...", "ここに座る": "Sit here", "番席 空き": ": free seat", "  投票済": "  Voted", "枚 ": " cards ",
  "出す": "Play", "引く": "Draw", "UNO！": "UNO!", "まぜる": "Shuffle", "人数": "Players", "持ち時間": "Time", "最初の手札": "Starting hand", "出せるまで引く": "Draw until playable", "+2/+4 重ね": "Stack +2/+4",
  "UNO忘れの罰": "No-UNO penalty", "最後まで続ける": "Play to the end", "演出": "Pace", "秒": "s", "本当に？": "Really?", "席を立つ": "Leave seat", "枚 引く": " cards: draw", "枚 出す": " cards: play", "結果": "Results",
  "投票を始める": "Start voting", "すぐ開始": "Start now", "ゆっくり": "Slow", "ふつう": "Normal", "はやい": "Fast", "戻る": "Back", "投票しました（変更もできます）": "Voted (you can still change)",
  "遊びたいゲームをクリック": "Click the game you want to play", "  投票中": "  Voted", "ルール設定": "Rules", "ランキングを閉じる": "Close ranking", "ランキング・成績": "Ranking / stats", "つき出す / 戻す": "Push / pull back",
  "カードを選択": "Select card", "選択中: ": "Selected: ", "  |  空き\n": "  |  Free\n", "卓の上のボタンで投票\n": "Vote with the buttons on the table\n", "席の目印か卓をクリックして着席\n": "Click a seat marker or the table to sit\n",
  "卓の上のボタンをクリックして投票\n": "Click a button on the table to vote\n", "席の目印か卓をクリックして参加\n": "Click a seat marker or the table to join\n", "B キーで投票メニューを開く\n": "Press B to open the vote menu\n",
  "B キーを押すたびに投票先が切り替わります\n": "Each press of B changes your vote\n", "（オーナー）": " (owner)", "  |  結果": "  |  Results", "まもなく次の投票...\n": "Next vote is coming up...\n", "（放置）": " (away)",
  ": 席の四角い目印か卓をクリックして座る": ": click a square seat marker or the table to sit", "クリックで切り替え（カーソルを合わせると説明が出ます）": "Click to change (hover to see what it does)",
  "変更できるのはオーナーだけです（カーソルを合わせると説明が出ます）": "Only the owner can change these (hover to see what they do)", "ゲームをクリックすると投票が始まります": "Click a game to start voting", "投票中: ": "Your vote: ",
  "遊びたいゲームをクリックして投票": "Click the game you want to vote for", "ダウト受付中  ": "Doubt time  ", "金色の枠の物を選ぶ": "Pick the thing in the gold frame", "キー操作のボタンをしまう": "Hide the keyboard buttons",
  "キー操作のボタンを出す": "Show the keyboard buttons", "ランキング": "Ranking", "メニュー": "Menu", " に座る": ": sit here", "離席": "Leave", "投票メニューを開く": "Open the vote menu", "あなたの番": "Your turn",
  " から離れたため離席しました。": ": you walked away and left the seat.", "カードラウンジ - コマンド一覧（卓の上のボタンでも操作できます）:": "Card Lounge - commands (the buttons on the tables do the same):",
  "!sit [卓番号] 着席  !leave 離席  !vote 1-4 投票  !tables 卓一覧  !stats 戦績": "!sit [table] sit  !leave stand up  !vote 1-4 vote  !tables list tables  !stats your stats",
  "!play 1 3 5（手札の番号）  !pass  !draw  !doubt  !uno  !color r|b|y|g  !pick 番号": "!play 1 3 5 (card numbers)  !pass  !draw  !doubt  !uno  !color r|b|y|g  !pick number",
  "ボードゲーム卓（オセロ / 将棋 / チェス）: !bg でヘルプ   モノポリー: !mono でヘルプ   カタン: !catan でヘルプ   人生ゲーム: !life でヘルプ": "Board games (Othello / Shogi / Chess): !bg for help   Monopoly: !mono for help   Catan: !catan for help   Life: !life for help",
  "カードの卓は、卓の上のカードとボタンをクリックするだけで遊べます（投票・ルール設定・離席も同じ）。": "Card tables: just click the cards and buttons on the table (voting, rules and leaving too).",
  "テーブルに近づくか、!sit 卓番号 と入力してください。": "Go near a table, or type !sit and the table number.", "空き": "Free", "試合中": "In a game", "試合に参加していません。": "You are not in a game.",
  "カードの横に表示されている番号で指定してください。": "Use the number shown next to the card.", "左": "left", "右": "right", "離す": "release", "右の前": "before right", "代わり": "fallback", "キー": "key", "不明": "unknown",
  // オセロ・将棋・チェス
  "着席 / 退席": "Sit / Leave", "投了": "Resign", "オセロ": "Othello", "黒": "Black", "白": "White", "盤面のマスを選んでください": "Click a square on the board",
  "そこには置けません（緑の印のマスに置けます）": "You cannot place a disc there (use the marked squares)", "は置ける場所がないのでパスです": " has no legal move and passes", "黒の石": "Black disc", "白の石": "White disc", "玉": "K", "飛": "R",
  "角": "B", "銀": "S", "桂": "N", "香": "L", "歩": "P", "玉将": "King", "飛車": "Rook", "角行": "Bishop", "金将": "Gold", "銀将": "Silver", "桂馬": "Knight", "香車": "Lance", "歩兵": "Pawn", "龍": "+R", "馬": "+B",
  "全": "+S", "圭": "+N", "杏": "+L", "と": "+P", "成銀": "+Silver", "成桂": "+Knight", "成香": "+Lance", "王": "K", "王将": "King", "将棋": "Shogi", "先手": "Sente", "後手": "Gote",
  "相手の駒台です": "Those are your opponent's pieces", "その駒は持っていません": "You do not have that piece", "王手されています。その駒を打っても防げません": "You are in check. Dropping that piece does not stop it",
  "その駒を打てる場所がありません": "There is nowhere to drop that piece", "を成りますか？（承認=成る / 拒否=成らない）": ": promote it? (Accept = promote / Reject = do not)", "その駒は動かせません": "That piece cannot move",
  "王手されています。その駒では防げません": "You are in check. That piece cannot stop it", "その駒を動かすと王が取られてしまいます": "Moving that piece would leave your king to be captured",
  "そこには動かせません。もう一度、動かす駒を選んでください": "It cannot move there. Choose a piece again", "それは相手の駒です": "That is your opponent's piece", "が玉を取りました": " captured the king", "詰みです": "Checkmate",
  "に指せる手がありません": " has no legal move", "連続王手の千日手（王手をかけ続けた側の負け）": "Repetition by perpetual check (the checking side loses)", "千日手（同じ局面が 4 回）": "Repetition (same position 4 times)",
  "手に達したため": " moves reached", "王手": "Check", "先手の": "Sente's ", "後手の": "Gote's ", "先手の持ち駒 ": "Sente in hand ", "後手の持ち駒 ": "Gote in hand ", "あなた": "Your", "相手": "Opponent's", "紺色": "navy",
  "茶色": "brown", "黄色い字は成った駒（全 = 成銀、圭 = 成桂、杏 = 成香）\n": "Yellow letters with + are promoted pieces\n", "キング": "King", "クイーン": "Queen", "ルーク": "Rook", "ビショップ": "Bishop", "ナイト": "Knight", "ポーン": "Pawn",
  "白の": "White's ", "黒の": "Black's ", "チェス": "Chess", "ポーンが一番奥に着きました。盤の横の黄色いマスから、なる駒をクリックしてください": "Your pawn reached the last row. Click a yellow square beside the board to choose the new piece",
  "チェックされています。その駒では防げません": "You are in check. That piece cannot stop it", "その駒を動かすとキングが取られてしまいます": "Moving that piece would leave your king to be captured", "（キャスリング）": " (castling)",
  "（アンパッサンでポーンを取る）": " (en passant)", "チェックメイト（詰み）": "Checkmate", "ステイルメイト（動かせる駒がない）": "Stalemate (no legal move)", "どちらも詰ませられる駒がない": "Neither side can checkmate",
  "50 手のあいだ、駒を取る手もポーンの手もない": "50 moves without a capture or a pawn move", "同じ局面が 3 回": "Same position 3 times", "チェック（王手）": "Check", "黒い駒": "Black pieces", "白い駒": "White pieces",
  "K キング  Q クイーン\nR ルーク  B ビショップ\nN ナイト  P ポーン\n": "K King  Q Queen\nR Rook  B Bishop\nN Knight  P Pawn\n", "棒銀": "Climbing Silver", "矢倉": "Yagura", "四間飛車（美濃囲い）": "Fourth-file Rook (Mino)",
  "ゴキゲン中飛車": "Cheerful Central Rook", "三間飛車（石田流）": "Third-file Rook (Ishida)", "振り飛車穴熊": "Ranging Rook Anaguma", "右四間飛車": "Right Fourth-file Rook", "早繰り銀": "Fast Silver",
  "居飛車穴熊": "Static Rook Anaguma", "駒組み": "building", "寄せ": "closing in", "受け": "defending", "攻め": "attacking", "詰みを発見": "mate found", "イタリアン・ゲーム": "Italian Game", "ルイ・ロペス": "Ruy Lopez",
  "スコッチ・ゲーム": "Scotch Game", "シシリアン・ディフェンス": "Sicilian Defence", "フレンチ・ディフェンス": "French Defence", "カロ・カン・ディフェンス": "Caro-Kann Defence", "スカンジナビアン": "Scandinavian", "クイーンズ・ギャンビット": "Queen's Gambit",
  "スラブ・ディフェンス": "Slav Defence", "キングズ・インディアン": "King's Indian", "ニムゾ・インディアン": "Nimzo-Indian", "ロンドン・システム": "London System", "イングリッシュ": "English Opening", "先手席": "Sente seat", "後手席": "Gote seat",
  "オセロ / 将棋 / チェス": "Othello / Shogi / Chess", "ここに座って遊ぶ": "Sit here to play", "  相手を待っています": "  Waiting for a player", "今すぐ CPU と始める": "Start with a CPU now", "やめて選び直す": "Cancel and choose again",
  "2 人そろいました": "Both players are here", " CPU と対戦": " vs CPU", " 友だちと対戦": " vs Friend", "遊びたい対戦をクリック": "Click a game to play", "席が 1 つ空いています: 盤をクリックして座る": "1 seat is free: click the board to sit",
  "この卓は 2 人とも座っています": "Both seats are taken", "友だちに空いている席へ座ってもらうと始まります": "The game starts when a friend takes the other seat", "対局終了。まもなく次のゲームを選べます": "Game over. You can choose the next game soon",
  " がゲームを選んでいます": " is choosing a game", "盤の上のボタンをクリック（数字キーでも選べます）": "Click a button on the board (number keys work too)", "相手の番です（CPU が考えています）": "Opponent's turn (the CPU is thinking)",
  "相手の番です（待ってください）": "Opponent's turn (please wait)", "ポーンが成ります。盤の横の黄色いマスから、なる駒をクリック": "Your pawn is promoted. Click a yellow square beside the board to choose the new piece",
  "成るか、成らないかを選んでください": "Choose to promote or not", "緑のマスか赤のマス（駒を取る）をクリック": "Click a green square, or a red one to capture", "動かす駒をクリック": "Click a piece to move",
  "オセロ / 将棋 / チェスの卓に座る": "Sit at the Othello / Shogi / Chess table", "席を立つと CPU に交代します": "If you leave, a CPU takes over", "退席": "Leave", "空席": "Free seat",
  "すでにこの席に座っています": "You are already in this seat", "結果表示中です。少し待ってから座ってください": "Results are showing. Please wait a moment before sitting", "ボードゲーム卓へ移動": "moved to a board table", "席の移動": "changed seats",
  "盤の上の大きいボタンで、遊びたい対戦をクリックしてください（数字キーでも選べます）": "Click a big button on the board to choose a game (number keys work too)", "ホストのゲーム選択を待っています": "Waiting for the host to choose a game",
  "対局者がいなくなったため対局を中止しました": "Both players left, so the game was cancelled", "先に盤の上の「ここに座って遊ぶ」をクリックしてください": "First click \"Sit here to play\" on the board", "対局中です": "A game is in progress",
  "先にボードゲーム卓に着席してください": "Please sit at the board table first", "2人揃っているので対人戦になります。ゲームを選んでください": "Both seats are filled, so you will play each other. Please choose a game",
  "対局中ではありません": "No game is in progress", " が投了しました": " resigned", "引き分け": "Draw", "勝利": "You win", "敗北": "You lose",
  "  /nari で成る、/narazu で成らない も使えます": "  You can also type /nari (promote) or /narazu (do not promote)", "。よければ、もう一度押してください": ". Press again to confirm",
  "それは相手側のボタンです": "That is your opponent's button", "退席ボタン": "Leave button", "投了すると負けになります": "If you resign, you lose", "対局は終わりました。少し待つと次を選べます": "The game is over. You can choose the next one soon",
  "盤の上の「ここに座って遊ぶ」をクリックしてください": "Click \"Sit here to play\" on the board", "盤の上の大きいボタンで、遊びたい対戦を選んでください": "Click a big button on the board to choose a game",
  "観戦中です（着席すると対局できます）": "You are watching (sit down to play)", "相手の番です": "It is your opponent's turn", "盤の横の黄色いマスから、なる駒をクリックしてください": "Click a yellow square beside the board to choose the new piece",
  "成る / 成らない を選んでください（/nari /narazu）": "Choose promote or not (/nari or /narazu)", " の番": "'s turn", "終局": "Game over", "遊びたい対戦を選んでください": "Choose a game to play", "席が空いています": "A seat is free",
  "（あなた）": " (you)", "観戦中\n": "Watching\n", "Z: 座る": "Z: Sit", "赤いボタン: 投了   X: 席を立つ": "Red button: resign   X: leave", "盤の上のボタンをクリック\nX: 席を立つ": "Click the buttons on the board\nX: leave",
  "\n!bg: ヘルプ": "\n!bg: help", "卓から離れた": "walked away", "相手が来なかったのでCPU対戦を開始します": "Nobody came, so a CPU game starts", " の時間切れ負け": " ran out of time and loses",
  "--- ボードゲーム卓（オセロ / 将棋 / チェス）ヘルプ ---": "--- Board tables (Othello / Shogi / Chess) help ---",
  "1. 盤に近づいて Z、または盤の上の「ここに座って遊ぶ」をクリック": "1. Go near a board and press Z, or click \"Sit here to play\" on it",
  "2. 盤の上の大きいボタンで「オセロ / 将棋 / チェス」と「CPU / 友だち」を選ぶ（数字キー 1〜6 でも可）": "2. Use the big buttons to choose Othello / Shogi / Chess and CPU / Friend (number keys 1-6 work too)",
  "対局: 盤のマスを左クリックか右クリック（スマホはタップ）。赤いボタン=投了、X=席を立つ（対局中はどちらも 2 回押すと決まる）": "Play: click the squares on the board (tap on phones). Red button = resign, X = leave (press twice during a game)",
  "将棋: 自分の駒 -> 緑のマス（赤は相手の駒を取れるマス、水色は直前の手）。王手を防がない手と打ち歩詰めは指せない。持ち駒は駒台を選んでから打つ。成りは承認=成る/拒否=成らない": "Shogi: click your piece, then a green square (red = capture, light blue = last move). You must answer check; mate by dropping a pawn is not allowed. To drop, choose a piece in hand first. Promotion: accept = yes / reject = no",
  "チェス: 自分の駒 -> 緑のマス。キャスリングはキングを 2 マス横へ。ポーンが一番奥に着いたら、盤の横に並ぶ駒から選ぶ。同じ局面 3 回・50 手ルール・ステイルメイトは引き分け": "Chess: click your piece, then a green square. To castle, move the king 2 squares sideways. When a pawn reaches the last row, choose a piece beside the board. Same position 3 times, the 50-move rule and stalemate are draws",
  "コマンド: /bgsit [1|2]  /bgstand  /othello  /shogi  /chess  /cpu  /resign  /nari  /narazu  /bgstats  /bgreset": "Commands: /bgsit [1|2]  /bgstand  /othello  /shogi  /chess  /cpu  /resign  /nari  /narazu  /bgstats  /bgreset",
  "近くにボードゲーム卓がありません": "There is no board table nearby", "退席コマンド": "leave command", "ボードゲーム卓に着席していません": "You are not seated at a board table", "成りの選択待ちではありません": "There is no promotion to choose",
  "ボードゲーム戦績: 勝ち ": "Board game record: wins ", " / 負け ": " / losses ", " / 引分 ": " / draws ", "（オセロ勝ち ": " (Othello wins ", "、将棋勝ち ": ", Shogi wins ", "、チェス勝ち ": ", Chess wins ",
  "）  コイン ": ")  Coins ", "対局中の卓は対局者しかリセットできません": "Only the players can reset a table during a game", " が卓をリセットしました": " reset the table",
  // モノポリー
  "ログアウト": "logged out", "モノポリー": "Monopoly", "初期所持金": "Starting cash", "勝利目標（所持金）": "Goal (cash)", "制限時間（分）": "Time limit (minutes)", "スタート通過ボーナス": "Bonus for passing GO",
  "合計人数（足りない分は Bot）": "Players in all (Bots fill the rest)", "紫": "Purple", "橙": "Orange", "塔": "Tower", "車": "Car", "舟": "Ship", "ブロック": "Block", "ピン": "Pin", "茶": "Brown", "水色": "Light blue",
  "ピンク": "Pink", "オレンジ": "Orange", "紺": "Navy", "スタート": "GO", "さくら通り": "Sakura St.", "町内会": "Chest", "もみじ通り": "Momiji St.", "所得税": "Tax", "北駅": "N. Sta.", "みなと町": "Harbor Town",
  "チャンス": "Chance", "かもめ町": "Gull Town", "しおかぜ町": "Breeze Town", "刑務所": "Jail", "はなぞの台": "Garden Hill", "電力会社": "Power Co.", "すみれ台": "Violet Hill", "ゆりが丘": "Lily Hill", "西駅": "W. Sta.",
  "ひまわり坂": "Sunny Rd.", "あさひ坂": "Morning Rd.", "たいよう坂": "Sun Rd.", "休憩所": "Parking", "ほのお通り": "Flame St.", "べにばな通り": "Rose St.", "れんが通り": "Brick St.", "南駅": "S. Sta.",
  "こがね町": "Golden Town", "なのはな町": "Canola Town", "水道局": "Water Co.", "ひかり町": "Light Town", "逮捕": "To jail", "もりの丘": "Forest Hill", "わかば丘": "Leaf Hill", "みどり丘": "Green Hill", "東駅": "E. Sta.",
  "せいらん台": "Clear Sky Hill", "高級品税": "Luxury tax", "ほしぞら台": "Starry Hill", "さくら": "Sakura", "もみじ": "Momiji", "みなと": "Harbor", "かもめ": "Gull", "潮風": "Breeze", "はなぞの": "Garden", "電力": "Power",
  "すみれ": "Violet", "ゆり": "Lily", "ひまわり": "Sunny", "あさひ": "Morning", "たいよう": "Sun", "ほのお": "Flame", "紅花": "Rose", "れんが": "Brick", "こがね": "Golden", "菜の花": "Canola", "水道": "Water",
  "ひかり": "Light", "もり": "Forest", "わかば": "Leaf", "みどり": "Green", "せいらん": "Clear Sky", "高級税": "Lux. tax", "ほしぞら": "Starry", "スタートへ進む": "Advance to GO", "ほしぞら台へ進む": "Advance to Starry Hill",
  "ほのお通りへ進む（スタートを通過したらボーナス）": "Advance to Flame St. (collect the bonus if you pass GO)", "いちばん近い駅へ進む（持ち主がいれば通行料 2 倍）": "Go to the nearest station (if owned, pay double rent)",
  "いちばん近い公共会社へ進む（持ち主がいればサイコロの 10 倍）": "Go to the nearest company (if owned, pay 10 times the dice)", "3 マス戻る": "Go back 3 spaces", "刑務所へ行く（スタートは通過しない）": "Go to jail (do not pass GO)",
  "釈放カード（持っておける）": "Get out of jail card (you may keep it)", "銀行から配当金 $50": "The bank pays you a dividend of $50", "ローン満期 $150 を受け取る": "Your loan matures: collect $150",
  "スピード違反の罰金 $15": "Speeding fine: pay $15", "罰金": "Fine", "建物の修理: 家 1 軒 $25 / ホテル 1 軒 $100": "Building repairs: $25 per house / $100 per hotel", "修理費": "Repairs",
  "町内会長に選ばれた: 全員に $50 ずつ払う": "You are elected chairperson: pay everyone $50", "銀行の計算ミス: $200 を受け取る": "Bank error in your favor: collect $200", "医療費 $50 を払う": "Doctor's fee: pay $50",
  "医療費": "Doctor's fee", "株を売って $50 を受け取る": "You sell stock: collect $50", "誕生日: 全員から $10 ずつもらう": "It is your birthday: collect $10 from everyone", "税金の還付 $20 を受け取る": "Tax refund: collect $20",
  "保険の満期 $100 を受け取る": "Insurance matures: collect $100", "入院費 $100 を払う": "Hospital fee: pay $100", "入院費": "Hospital fee", "学費 $50 を払う": "School fee: pay $50", "学費": "Tuition",
  "道路の修理: 家 1 軒 $40 / ホテル 1 軒 $115": "Street repairs: $40 per house / $115 per hotel", "遺産 $100 を相続する": "You inherit $100", "選ぶ": "Select", "サイコロ": "Dice", "チャンスの山札": "Chance pile",
  "町内会の山札": "Chest pile", "チャ": "Chance", "抵当中": "Mortg'd", "（抵当中）": " (mortgaged)", "0人": "0", "1人": "1", "2人": "2", "3人": "3", "ホテル": "Hotel", "家": "House", "休み": "Rest", "ンス": "?", " の番  ": "'s turn  ", "残り ": "Left ", "目標 ": "Goal ",
  "青い札をクリックでルール変更": "Click a blue tag to change a rule", "  ゲーム終了": "  Game over", "  盤をクリックか Z キーで参加": "  Click the board or press Z to join", "盤をクリックか Z キーで参加": "Click the board or press Z to join",
  "（1 人でも Bot と遊べる）": " (you can play alone with Bots)", " の返事を待っています": " is thinking about the offer", "家を建てる土地をクリック": "Click a lot to build a house on",
  "建物を売る土地をクリック": "Click a lot to sell a building", "抵当にする / 戻す土地をクリック": "Click a lot to mortgage or to pay back", "渡す土地・もらう土地をクリック": "Click the lots to give and to get",
  "交渉の相手を選ぶ": "Choose who to trade with", "サイコロを振る": "Roll the dice", "刑務所から出る方法を選ぶ": "Choose how to get out of jail", "土地を買うか選ぶ": "Choose to buy the lot or not",
  "山札をクリックしてカードを引く": "Click the pile to draw a card", "カードを読む": "Read the card", "建設・抵当・交渉 / ターン終了": "Build, trade or end your turn", "支払うお金を作る": "Raise the money to pay", "移動中": "Moving",
  "盤の準備中です": "The board is getting ready", "すでに参加しています": "You have already joined", "結果表示中です。少し待ってください": "Results are showing. Please wait a moment",
  "対局中です。観戦してください（空いている Bot 枠がありません）": "A game is in progress. Please watch (no Bot seat is free)", "モノポリーへ移動": "moved to Monopoly", "満席です": "The table is full",
  "あなたがホストです。盤の中央の札をクリックしてルールを決め、「ゲーム開始」を押してください": "You are the host. Set the rules with the tags in the middle of the board, then press \"Start game\"",
  "ホストの開始を待っています": "Waiting for the host to start", "参加者がいなくなったためゲームを終了しました": "Everyone left, so the game ended", "あなたが新しいホストです": "You are the new host", "開始できる状態ではありません": "The game cannot start now",
  "開始できるのはホストだけです": "Only the host can start the game", "ゲーム開始！ 順番: ": "Game start! Order: ", "ルール: ": "Rules: ", " の性格: ": ": style: ", "初期 ": "Start ", " / 目標 ": " / goal ", " / 時間 ": " / time ",
  "分": " min", " / スタート +": " / GO +", "あなたの番です": "It is your turn", "（ゾロ目）": " (doubles)", " はゾロ目が 3 回続いたので刑務所へ": " rolled doubles 3 times in a row and goes to jail",
  "所持金が足りません": "You do not have enough cash", "釈放カードを持っていません": "You have no get out of jail card", " は釈放カードを使って出所": " used a card and left jail", " はゾロ目で出所": " rolled doubles and left jail",
  "保釈金": "Bail", "最後の 1 人になりました": "Only one player is left", "ターンが変わったため": "The turn changed", " がスタートを通過: +": " passed GO: +", " は刑務所に入りました": " went to jail",
  " は抵当中なので通行料はありません": " is mortgaged, so there is no rent", "通行料": "Rent", "支払い": "Payment", "破産のため": "Bankrupt", "ほかの全員が破産しました": "Everyone else went bankrupt",
  "交渉できるのは自分の番（サイコロの前か行動の後）です": "You can trade only on your turn (before the dice or after moving)", "返事待ちの提案があります": "An offer is still waiting for an answer",
  "交渉相手を選んでください": "Choose who to trade with", "渡すもの・もらうものを選んでください": "Choose what to give and what to get", "渡す現金が所持金より多いです": "You offer more cash than you have",
  " の所持金が足りません": " does not have enough cash", "・": ", ", " をあげる": " as a gift", " がほしい": " wanted", " が交渉を断りました": " refused the trade",
  "状況が変わったため交渉は成立しませんでした": "Things changed, so the trade was cancelled", "堅実": "Safe", "お金を残し、損な話には乗らない": "Keeps cash and avoids bad deals", "お互いに損のない話です": "This is fair for both of us",
  "それなら安心です": "Sounds safe to me", "割に合いません": "Not worth it", "これなら受けます": "I would take this", "強気": "Bold", "手持ちを使ってどんどん建てる": "Spends freely and builds a lot", "すぐ決めてくれ": "Decide quickly",
  "よし、乗った": "OK, deal", "話にならない": "No way", "この条件ならいい": "I would take these terms", "商売人": "Dealer", "だれとでも何度でも交渉する": "Trades with anyone, many times", "いい取引がありますよ": "I have a nice deal for you",
  "まいどあり": "Pleasure doing business", "もう一声ほしいです": "A little more, please", "では、これでどうです": "How about this, then", "収集家": "Collector", "同じ色をそろえるためなら高く払う": "Pays well to complete a color",
  "それを集めているんです": "I am collecting those", "うれしい取引です": "What a lovely deal", "それは手放せません": "I cannot let that go", "これなら手放します": "For this, I would let it go", "策士": "Schemer",
  "首位をじゃまして追い上げる": "Blocks the leader and catches up", "首位を止めませんか": "Shall we stop the leader?", "計画どおりです": "Just as planned", "その手には乗りません": "I will not fall for that",
  "条件を変えましょう": "Let us change the terms", "気まぐれ": "Whimsical", "ターンごとに考えが変わる": "Changes its mind every turn", "なんとなく、どう": "Just because. What do you say?", "気分がいいので": "I am in a good mood",
  "今日は気が乗らない": "Not in the mood today", "やっぱりこうしよう": "Actually, let us do this", " の提案": "'s offer", " から交渉の提案": " offers you a trade", "（相場に合わないため）": " (far from the usual price)",
  "（得が少ないため）": " (too little gain)", " が返事をしなかったので交渉は取り消されました": " did not answer, so the trade was cancelled", " は時間切れが続いたので Bot に交代します": " ran out of time too often and is replaced by a Bot",
  " の勝ち": " wins", "勝者なし": "No winner", "順位": "Ranking", "順位: ": "Ranking: ", " 分": " min", "承諾する": "Accept", "断る": "Refuse", "提案を送る": "Send offer", "渡す物かもらう物を選んでください": "Choose something to give or to get",
  "選び直す": "Choose again", "もらう": "Get", "現金は入っていません": "No cash is in the offer", "0 に戻す": "Back to 0", "本当に破産する": "Yes, go bankrupt", "もう一度振る": "Roll again", "保釈金を払う\n": "Pay bail\n", "買う\n": "Buy\n",
  "見送る": "Pass", "カードを引く": "Draw a card", "読んだ": "OK, read it", "ターン終了": "End turn", "支払う\n": "Pay\n", "自動で売って払う": "Sell things to pay", "破産する": "Go bankrupt", "家を建てる": "Build house",
  "建てられる土地がありません（同じ色を全部そろえると建てられます）": "No lot to build on (own every lot of a color to build)", "建物を売る": "Sell building", "売れる建物がありません": "You have no buildings to sell", "抵当": "Mortgage",
  "抵当に入れられる土地がありません": "You have no lot to mortgage", "交渉する": "Trade", "クリック": "Click", "通過すると +": "Pass GO: +", "税金 ": "Tax ", "何も起きない": "Nothing happens", "見学 / 収監": "Just visiting / in jail",
  "刑務所へ行く": "Go to jail", "家1〜4  ": "1-4 houses  ", "価格 ": "Price ", "通行料 25 / 50 / 100 / 200": "Rent 25 / 50 / 100 / 200", "通行料 サイコロの4倍か10倍": "Rent: 4 or 10 times the dice", "（抵当中）": " (mortgaged)",
  "（ホテル）": " (hotel)", " が渡す": " gives", "今はあなたの操作する番ではありません": "It is not your turn to act now", "引くのは反対側の山札です": "Draw from the other pile", " に参加する": ": join", "前を選ぶ": "Previous", "次を選ぶ": "Next",
  "決定: ": "OK: ", "退席（Bot に交代）": "Leave (a Bot takes over)", "ゲーム終了": "Game over", "進行中": "Playing", "まもなく次の募集に戻ります": "Back to the lobby soon", "破産": "Bankrupt", "土地 ": "Lots ", "独占 ": "Sets ",
  "釈放": "Jail card ", "ホスト": "Host", "参加中": "Joined", "持ち主 ": "Owner ", "  抵当中": "  Mortgaged", "  ホテル": "  Hotel", "通行料 ": "Rent ", "通行料 $25〜（駅の数で増える）": "Rent $25+ (more with more stations)",
  "通行料 サイコロの 4〜10 倍": "Rent 4 to 10 times the dice", "結果は上の一覧です": "See the list above", "青い札: ルールを変える": "Blue tags: change rules", "V: 席を立つ": "V: leave the seat", "参加者を募集中\n": "Waiting for players\n",
  "（ホスト）": " (host)", "盤の札をクリック: ルール変更・開始（ホスト）\nV: 退席": "Click the tags on the board: rules / start (host)\nV: leave", "Z: 参加する": "Z: Join", "ゲーム終了\n": "Game over\n", "破産\n": "Bankrupt\n",
  "  収監中": "  In jail", "  釈放券": "  Jail card", "クリックか 矢印 + Z で操作 / V: 退席": "Click, or arrows + Z / V: leave", "観戦中": "Watching",
  "制限時間になったので総資産 1 位の勝ち": "Time is up: the player with the most assets wins",
  "参加: 盤の近くで Z キー、または盤の中央をクリック（!mosit でも可）。ホストは中央の札でルールを決めて「ゲーム開始」": "Join: press Z near the board or click its middle (or type !mosit). The host sets the rules with the tags in the middle and presses \"Start game\"",
  "操作: 盤の上のボタン・サイコロ・山札・土地を直接クリック（タップ）する。左右の矢印キーで選んで Z キーで決定もできる": "Controls: click (tap) the buttons, dice, piles and lots on the board. You can also choose with the left / right arrow keys and press Z",
  "建設 / 建物を売る / 抵当: ボタンを押すと対象の土地が水色に光るので、その土地をクリック": "Build / Sell building / Mortgage: press the button, then click one of the lots that light up in light blue",
  "交渉: 相手を選び、渡す土地・もらう土地をクリックし、現金を決めて「提案を送る」": "Trade: choose a player, click the lots to give and to get, set the cash, then press \"Send offer\"",
  "ふだん土地をクリックすると、その土地の権利書カードが出ます": "Click a lot at any other time to see its deed card",
  "コマンド: !mono  !mosit  !mostand  !mostart  !mostats  !moreset": "Commands: !mono  !mosit  !mostand  !mostart  !mostats  !moreset", "盤の近くで使ってください": "Please use this near the board",
  "参加していません": "You have not joined", "対局中は参加者しかリセットできません": "Only the players can reset during a game", " がゲームをリセットしました": " reset the game", "ほかの卓へ移動": "moved to another table",
  // カタン
  "カタン": "Catan", "レンガ": "Brick", "羊": "Sheep", "麦": "Wheat", "砂漠": "Desert", "街道": "Road", "開拓地": "Settlement", "都市": "City", "騎士": "Knight", "盗賊を動かして、となりの": "Move the robber and",
  "相手から 1 枚うばう": "steal 1 card from a neighbor", "3 枚以上使うと最大騎士力 +2 点": "3 or more played: Largest Army +2", "勝利点": "VP card", "持っているだけで +1 点": "+1 point just for having it",
  "（ほかの人には見えない）": "(hidden from the others)", "街道建設": "Road card", "街道を 2 本": "Build 2 roads", "無料で建てる": "for free", "発見": "Discovery", "銀行から好きな資源を": "Take any 2 resources",
  "2 枚もらう": "from the bank", "独占": "Monopoly", "資源を 1 種類えらび": "Name 1 resource and", "全員から全部集める": "take it from everyone", "最長交易路は持ち主なしになりました": "Nobody holds the Longest Road now",
  "だれも資源をもらえません": "Nobody gets resources", "渡す資源と欲しい資源を選んでください": "Choose what to give and what you want", "同じ資源どうしは交換できません": "You cannot trade a resource for the same one", "が足りません": ": not enough",
  "渡す資源が足りません": "You do not have enough to give", "このターンはもう提案できません": "You cannot offer again this turn", "DECLINE: 全員が断りました": "DECLINE: everyone refused",
  "カタン卓の準備中です": "The Catan table is getting ready", "結果の表示中です。少し待ってください": "Results are showing. Please wait a moment", "対局中です。近くで観戦できます": "A game is in progress. You can watch nearby",
  "カタンへ移動": "moved to Catan", "あなたがホストです。左の表でルールを決めて「ゲーム開始」を押してください": "You are the host. Set the rules on the left panel and press \"Start game\"",
  "ホストがゲームを始めるのを待っています": "Waiting for the host to start the game", "参加者がいなくなったので、ゲームを終わります": "Everyone left, so the game ends", "今は開始できません": "The game cannot start now",
  "ほかの卓が混んでいて、盤を出す場所が足りません。ほかの試合が終わってから、もう一度開始してください": "Other tables are busy, so there is no room to show the board. Please start again after another game ends", "ゲーム開始  順番: ": "Game start  Order: ",
  "開拓地を置く番です  光っている場所をクリック": ": place a settlement  Click a glowing spot", " の最初の資源: ": ": first resources: ", "7  盗賊": "7  Robber", "サイコロ 7  盗賊が動きます": "Dice 7  The robber moves",
  "8 枚以上持っている人は半分捨てます: ": "Anyone with 8 or more cards discards half: ", "盗賊を動かすタイルをクリック": "Click a tile to move the robber to", "うばった資源: ": "You stole: ", "うばわれた資源: ": "You lost: ",
  "持っているだけで 1 点になります": "It gives 1 point just for having it", "このカードは持っていません": "You do not have this card", "自分の番に使えます": "You can play it on your turn",
  "サイコロを振ったあとに使えます": "You can play it after rolling the dice", "今は使えません": "You cannot play it now", "交換の返事を待っています": "Waiting for answers to a trade",
  "発展カードは 1 ターンに 1 枚までです": "Only 1 development card per turn", "買ったターンには使えません": "Not on the turn you bought it", "街道を建てられる場所がありません": "There is no place for a road",
  "銀行に資源がありません": "The bank has no resources", " が銀行からもらった資源: ": " took from the bank: ", "都市を大事にして、損な交換はしない": "Values cities and avoids bad trades", "損はしたくないので": "I do not want to lose out",
  "この条件なら": "On these terms", "開拓者": "Pioneer", "街道をのばして、よい場所を先に取る": "Extends roads and takes good spots first", "道をのばしたいんだ": "I want to extend my roads", "助かる、乗った": "Thanks, deal",
  "今はいらないな": "I do not need that now", "これなら出せる": "I could give this", "何度も交換を持ちかけて、港も使う": "Offers many trades and uses the harbors", "もう少し色をつけて": "Add a little more", "これでどうです": "How about this",
  "戦士": "Warrior", "発展カードを集めて、盗賊で攻める": "Collects development cards and attacks with the robber", "資源を回してくれ": "Send some resources my way", "話が早いな": "That was quick", "これなら受ける": "I would take this",
  "首位の人のじゃまをして、交換にも入れない": "Blocks the leader and keeps them out of trades", "あなたを勝たせる話です": "This will help you win", "気が乗らないな": "I am not in the mood", "こっちがいい": "I prefer this",
  "警戒しています": "I am being careful", "今は出せません": "Not possible now", "時間切れのため、自動で捨てました": "Time is up: cards were discarded for you", "返事の時間が終わりました": "Time to answer is over",
  "条件が合いませんでした": "Nobody agreed", "時間切れのため、自動でターンを終わります（続くと Bot に交代します）": "Time is up: your turn ends (if this goes on, a Bot takes over)", "盗賊": "Robber", "盤をクリックして座る": "Click the board to sit",
  "（2〜4 人・1 人でも Bot と遊べる）": " (2-4 players, or alone with Bots)", "盤をクリックして参加": "Click the board to join", "・・・": "...", "ホストが「ゲーム開始」を押すと始まります": "It starts when the host presses \"Start game\"",
  "優勝  ": "Winner  ", "7 が出た  ": "A 7 was rolled  ", " が捨てるカードを選んでいます": " must choose cards to discard", "  残り ": "  Left ", "開拓地を置く": "Place a settlement", "街道を置く": "Place a road",
  "盗賊を動かす": "Move the robber", "うばう相手を選ぶ": "Choose who to steal from", "建設・交換": "Build / trade", " のタイル": " tile", " のふち": " edge", " の角": " corner",
  "発展カードは売り切れです": "The development cards are sold out", "資源が足りません: ": "Not enough resources: ", "都市にできる開拓地がありません": "You have no settlement to upgrade",
  "建てられる場所がありません（自分の街道の先で、ほかの開拓地から 2 辺以上はなれた所だけ）": "No place to build (it must touch your road and be 2 or more edges away from other settlements)",
  "街道をのばせる場所がありません": "There is no place to extend a road", "－": "-", "0 枚です": "0 cards", "＋": "+", "これ以上は増やせません": "You cannot add more", "ルールを変えられるのはホストだけです": "Only the host can change the rules",
  "目標勝利点": "Points to win", "点": "pts", "1 ターンの制限時間": "Time per turn", "Bot の人数": "Bots", "合計が 2〜4 人になるように選んでください": "Choose 2-4 players in all", "  参加費なし": "  free to enter", "ゲーム開始": "Start game",
  "ホストが押すと始まります": "Starts when the host presses it", "位  ": "  ", "このあと、もう一度遊べます": "You can play again after this", "自分の番に押すと、交換の画面が開きます": "Press it on your turn to open the trade panel",
  "交換の提案": "Trade offer", " から": ": offer", "もらえる": "You get", " もう 1 枚ほしい": ": 1 more, please", "条件を返しました": "Sent new terms", "断りました": "Refused", "条件を返されました": "You got new terms",
  "返事を待っています": "Waiting for answers", "渡す: ": "Give: ", "欲しい: ": "Want: ", "この条件で交換": "Trade on these terms", "  断りました": "  refused", "  考えています": "  thinking", "取り消す": "Cancel",
  "「捨てる」を押してください": "Press \"Discard\"", "おまかせ": "Auto", "だれから 1 枚うばう？": "Steal 1 card from whom?", "盗賊を動かすタイル": "Tile for the robber", "都市にする開拓地": "Settlement to upgrade",
  "開拓地を建てる場所": "Spot for a settlement", "無料の街道の場所": "Spot for a free road", "街道を建てる場所": "Spot for a road", "盤の ": "On the board, click a ", "光っている": "glowing", "タイル": "tile", "場所": "spot", " を": ".",
  "クリックすると": "One click", "動きます": "moves it", "都市になります": "makes a city", "建ちます": "builds there", "選べる場所  ": "Spots to choose  ", " か所": " ", "置いたタイルは資源が出ない": "The tile stops giving resources",
  "となりの相手から 1 枚うばう": "You steal 1 card from a neighbor", "もらえる資源が 2 枚になる": "You get 2 cards instead of 1", "勝利点は 1 点から 2 点へ": "Worth 2 points instead of 1",
  "となりのタイルの資源がもらえる": "You get resources of nearby tiles", "ほかの開拓地から 2 辺以上はなす": "2 or more edges from other settlements", "自分の街道か開拓地につなげる": "Must touch your road or settlement",
  "街道 5 本から最長交易路": "Longest Road needs 5 roads", "やめる": "Cancel", "発展カード": "Development cards", "資源を選ぶ": "Choose resources", "使う": "Use", "「もらう」を押してください": "Press \"Get\"",
  "独占: 集める資源": "Monopoly: resource to collect", " を全員から集める": ": take from everyone", "TRADE  トレード": "TRADE", "欲しい": "Want", "銀行": "Bank",
  "銀行・港とすぐに交換できます": "The bank / harbors trade at once", "＋ と － で枚数を決める": "Set the numbers with + and -", "銀行・港と交換": "Bank trade", "全員に提案": "Offer to everyone",
  "トレード": "Trade", "資源を持っていません": "You have no resources", "次の人へ": "Next player", "5 秒以内にもう一度押すと席を立ちます（Bot が引き継ぎます）": "Press again within 5 seconds to leave (a Bot takes over)",
  "ルール変更: ": "Rule changed: ", " が提案を取り消しました": " took back the offer", "＞ ": "> ", "最長交易路  ": "Longest Road  ", "最大騎士力": "Largest Army", "銀行の残り\n": "Left in the bank\n",
  "最長交易路: 街道 5 本から\n": "Longest Road: 5 or more roads\n", "最大騎士力: 騎士 3 枚から\n": "Largest Army: 3 or more knights\n", "エラーが続いたため、ゲームをリセットしました": "Too many errors, so the game was reset",
  "--- カタンの遊び方 ---": "--- How to play Catan ---",
  "目標の点に先に届いた人の勝ち。開拓地 1 点 / 都市 2 点 / 最長交易路 2 点 / 最大騎士力 2 点 / 勝利点カード 1 点": "The first to reach the goal wins. Settlement 1 point / city 2 points / Longest Road 2 points / Largest Army 2 points / victory point card 1 point",
  "番になったらサイコロを振る。出た数字のタイルのまわりに開拓地（1 枚）・都市（2 枚）がある人が資源をもらえる": "Roll the dice on your turn. Anyone with a settlement (1 card) or city (2 cards) next to a tile with that number gets its resource",
  "7 が出たら、資源を 8 枚以上持つ人は半分捨て、番の人が盗賊を動かして 1 枚うばう。盗賊のいるタイルは資源が出ない": "On a 7, anyone with 8 or more cards discards half, then the roller moves the robber and steals 1 card. The robber's tile gives nothing",
  "建設: 下の「街道」「開拓地」「都市」を押す → 盤の上の建てられる場所が光る → 光っている場所をクリックすると、そこに建つ": "Build: press \"Road\", \"Settlement\" or \"City\" below. The spots where you can build glow. Click a glowing spot to build there",
  "費用: 街道 = 木・レンガ / 開拓地 = 木・レンガ・羊・麦 / 都市 = 麦 2・鉄 3 / 発展カード = 羊・麦・鉄": "Costs: road = wood, brick / settlement = wood, brick, sheep, wheat / city = 2 wheat, 3 iron / development card = sheep, wheat, iron",
  "交換: 「TRADE」を押し、渡す資源と欲しい資源を ＋ − で決める。「銀行・港と交換」はその場で、「全員に提案」はだれかが ACCEPT を押すと成立": "Trade: press \"TRADE\" and set what to give and what you want with + and -. \"Trade with bank / harbor\" is instant. \"Offer to everyone\" is done when someone presses ACCEPT",
  "コマンド: !catan（この説明） !ctsit !ctstand !ctstart !ctstats !ctreset": "Commands: !catan (this help) !ctsit !ctstand !ctstart !ctstats !ctreset", "カタン卓の近くで使ってください": "Please use this near a Catan table",
  "先に席に座ってください": "Please sit down first", "カタンに参加する": "Join Catan",
  // 人生ゲーム
  "人生ゲーム": "Life", "幸運": "Good luck", "出費・ハプニング": "Trouble", "ストップ": "Stop", "給料日": "Payday", "クイズ": "Quiz", "かけっこ": "Race", "ものまね": "Mimic", "学力": "Brains", "体力": "Body", "魅力": "Charm",
  "フリーター": "Part-timer", "副業の収入が 2 倍": "Side job income x2", "会社員": "Employee", "昇進が 2 倍早い": "Promoted twice as fast", "公務員": "Official", "リストラされない": "Never laid off", "料理人": "Chef",
  "毎ターン 魅力 +2": "Charm +2 every turn", "警察官": "Police", "交通事故・故障が 0円": "Car trouble costs ¥0", "エンジニア": "Engineer", "副業の成功率 +20%": "Side job success +20%",
  "給料は 300〜1,200万円": "Pay ranges ¥3M-12M", "プロスポーツ選手": "Pro athlete", "毎ターン 体力 +2": "Body +2 every turn", "弁護士": "Lawyer", "できごとの損が半分": "Event losses halved", "医者": "Doctor",
  "病気・入院が 0円": "Hospital costs ¥0", "投資家": "Investor", "給料は株価につられて変わる": "Pay follows stock prices", "会社社長": "Company owner", "起業。費用 1,000万円": "Start-up. Costs ¥10M", "教師": "Teacher",
  "子ども 1 人で給料 +60万円": "Pay +¥600K with 1 child", "政治家": "Politician", "給料日に全員から 30万円": "¥300K from all on payday", "科学者": "Scientist", "15% で大発明（給料 3 倍）": "15%: big invention (pay x3)", "看護師": "Nurse",
  "入院が 0円・リストラなし": "No hospital cost or layoff", "ゲーム開発者": "Game dev", "20% で大ヒット（給料 2.5 倍）": "20%: big hit (pay x2.5)", "俳優": "Actor", "給料は 300〜1,400万円": "Pay ranges ¥3M-14M", "歌手": "Singer",
  "15% でヒット曲（給料 3 倍）": "15%: hit song (pay x3)", "漫画家": "Artist", "20% で大ヒット（給料 3 倍）": "20%: big hit (pay x3)", "プロゲーマー": "Pro gamer", "給料は 200〜1,100万円（体力）": "Pay ¥2M-11M (by body)",
  "お笑い芸人": "Comedian", "給料は 50〜1,300万円": "Pay ranges ¥500K-13M", "消防士": "Fireman", "火事・台風・盗難が 0円": "Fire, storm, theft cost ¥0", "大工": "Carpenter", "不動産が 1 割引き": "Houses 10% off", "漁師": "Fisher",
  "給料は 100〜1,000万円（体力）": "Pay ¥1M-10M (by body)", "パイロット": "Pilot", "宇宙飛行士": "Astronaut", "毎ターン 学力 +2": "Brains +2 every turn", "美容師": "Stylist", "毎ターン 魅力 +3": "Charm +3 every turn",
  "農家": "Farmer", "不況のとき給料 1.6 倍": "Pay x1.6 in bad times", "探偵": "Detective", "給料日に 20% でお宝を発見": "20% to find treasure on payday", "会社": "Office", "専門": "Expert", "人気": "Fame", "現場": "On site",
  "独立": "Solo", "急ぐ": "Hurry", "屋台": "Food stall", "カフェ": "Cafe", "IT企業": "IT company", "大家族": "Big family", "子どもを 3 人以上育てる": "Raise 3 or more children", "大地主": "Landowner",
  "家を 4 軒以上持つ": "Own 4 or more houses", "物知り": "Wise one", "学力を 80 以上にする": "Get Brains to 80 or more", "鉄人": "Iron body", "体力を 80 以上にする": "Get Body to 80 or more", "人気者": "Popular",
  "魅力を 80 以上にする": "Get Charm to 80 or more", "高収入": "High earner", "給料を 1,200万円以上にする": "Get your pay to ¥12M or more", "お宝集め": "Treasure hunter", "お宝を 3 枚以上集める": "Collect 3 or more treasures",
  "投資の達人": "Top investor", "株と通貨で 1,000万円もうける": "Gain ¥10M with stocks and crypto", "店の主人": "Shop owner", "お店を Lv3 に育てる": "Grow a shop to Lv3", "アパート": "Flat", "マンション": "Condo", "タワマン": "Tower condo",
  "豪邸": "Mansion", "生命保険": "Life insurance", "火災保険": "Fire insurance", "自動車保険": "Car insurance", "事故・故障が 0円": "Accidents and car trouble cost ¥0", "ネット販売": "Online shop", "ブログ運営": "Blog",
  "人気アプリ": "Hit app", "古い茶わん": "Old tea bowl", "限定スニーカー": "Rare sneakers", "サインボール": "Signed ball", "初版マンガ": "First-print manga", "高級腕時計": "Luxury watch", "名器のギター": "Classic guitar",
  "有名な絵画": "Famous painting", "恐竜の化石": "Dinosaur fossil", "宝石のかんむり": "Jeweled crown", "伝説の刀": "Legendary sword", "堅実型": "Careful", "保険と貯金で手がたく進む": "plays it safe with insurance and savings",
  "ギャンブル型": "Gambler", "一発逆転をねらう": "aims for one big win", "投資家型": "Investor", "株と不動産でふやす": "grows money with stocks and houses", "SNSバズ": "Viral", "投稿が大バズりした": "Your post went viral",
  "ボーナス": "Bonus", "会社の業績が好調": "Your company did very well", "遺産相続": "Heritage", "親の遺産を相続した": "You inherited from your parents", "懸賞当選": "Lucky", "懸賞で現金が当たった": "You won cash in a prize draw",
  "資格取得": "License", "難しい資格に合格した": "You passed a hard exam", "マラソン": "Marathon", "フルマラソンを完走した": "You finished a full marathon", "握手会": "Fan event",
  "推しに会えて元気が出た": "Meeting your star gave you energy", "フリマ": "Fleas", "フリマアプリで完売した": "Everything you listed sold out", "昇進": "Raise", "働きぶりが認められた": "Your hard work was noticed",
  "ポイ活": "Points", "ためたポイントを換金した": "You cashed in your saved points", "恩返し": "Old favor", "昔助けた友人が恩返し": "A friend you once helped paid you back", "株主優待": "Perks",
  "配当と優待が届いた": "Dividends and gifts arrived", "本を出版": "Book", "書いた本がよく売れた": "Your book sold well", "市の表彰": "Award", "人助けで表彰された": "You were honored for helping someone", "断捨離": "Clean-up",
  "不用品がいい値で売れた": "Your old things sold for a good price", "健康診断": "Check-up", "結果はすべて最高評価": "All results were excellent", "出会い": "Meeting", "運命の出会いがあった": "You met someone wonderful",
  "旅行当選": "Trip", "海外旅行が当たった": "You won a trip abroad", "AI活用": "Using AI", "AI で仕事が早く終わる": "AI helps you finish work early", "特許": "Patent", "発明を特許に出した": "You filed a patent",
  "大企業が買い取った": "A big company bought it", "小さな利用料が入った": "A small fee came in", "TV出演": "On TV", "番組に呼ばれた": "A TV show invited you", "一躍人気者になった": "You became famous overnight",
  "少しだけ映った": "You were on screen for a moment", "市民大会": "Sports", "スポーツ大会に出た": "You joined a sports event", "優勝して賞金をもらった": "You won the prize money", "参加賞をもらった": "You got a small prize",
  "骨董市": "Antiques", "掘り出し物を見つけた": "You found a hidden gem", "投資勉強": "Study up", "投資の本を読みこんだ": "You read a lot about investing", "大型連休": "Holiday",
  "長い休みが取れた。何をする？": "You got a long holiday. What will you do?", "本を読む": "Read books", "学力 +12": "Brains +12", "体をきたえる": "Work out", "体力 +12": "Body +12", "旅に出る": "Travel",
  "-50万円・魅力 +16": "-¥500K, Charm +16", "同窓会": "Reunion", "昔の友人に会った": "You met old friends", "楽しく話す": "Enjoy the talk", "魅力 +10": "Charm +10", "仕事をもらう": "Get some work",
  "+250万円・体力 -4": "+¥2.5M, Body -4", "落とし物": "Lost bag", "現金の入ったかばんを拾った": "You found a bag full of cash", "交番に届ける": "Take it to the police", "お礼 +100万円・魅力 +10": "Reward +¥1M, Charm +10",
  "もらってしまう": "Keep it", "+400万円・魅力 -15": "+¥4M, Charm -15", "親の援助": "Gift", "親がお祝いをくれるという": "Your parents want to give you a gift", "現金をもらう": "Take cash", "+350万円": "+¥3.5M",
  "家宝をもらう": "Take an heirloom", "お宝カード 1 枚": "1 treasure card", "会社の紹介": "Job contact", "昇進（できなければ +200万円）": "Promotion (or +¥2M)", "スマホ紛失": "Lost phone",
  "スマホをなくして買い直し": "You lost your phone and bought a new one", "推し活": "Fan life", "推し活でグッズを大人買い": "You bought a lot of fan goods", "税務調査": "Tax audit", "申告もれを指摘された": "You had not reported some income",
  "交通事故": "Crash", "車で事故を起こした": "You had a car accident", "火事": "Fire", "家で火事が起きた": "A fire broke out at home", "入院": "Hospital", "急な病気で入院した": "You suddenly fell ill",
  "暴飲暴食": "Overate", "飲み会が続いて太った": "You ate and drank too much", "投資詐欺": "Scam", "あやしいもうけ話が来た": "You got a shady money offer", "詐欺だと見ぬいた": "You saw through the scam",
  "だまされて振りこんだ": "You were tricked and paid", "PC故障": "PC broke", "パソコンがこわれた": "Your computer broke down", "リストラ": "Layoffs", "会社が人を減らしている": "Your company is cutting jobs",
  "なんとか残れた": "You kept your job", "退職金をもらって退職": "You left with severance pay", "台風": "Typhoon", "台風で屋根がこわれた": "A typhoon damaged your roof", "結婚式": "Weddings", "友人の結婚式が続いた": "Many friends got married",
  "引っ越し": "Moving", "引っ越し代がかかった": "Moving house cost money", "歯の治療": "Dentist", "虫歯をまとめて治した": "You had all your teeth fixed", "サブスク": "Subs", "使わない契約がたまった": "Unused subscriptions piled up",
  "衝動買い": "Impulse", "ネットで買いすぎた": "You bought too much online", "炎上": "Backlash", "投稿が炎上した": "Your post was heavily criticized", "愛犬入院": "Sick dog", "ペットが手術を受けた": "Your pet had surgery",
  "車の故障": "Car fix", "車が動かなくなった": "Your car stopped working", "子どもの学費を払った": "You paid your child's school fees", "財布紛失": "Lost bag", "財布が見当たらない": "You cannot find your wallet",
  "親切な人が届けてくれた": "A kind person returned it", "見つからなかった": "It never turned up", "物価高": "Prices up", "生活費が大きく上がった": "Living costs went up a lot", "親の介護": "Care",
  "介護の費用がかかった": "Care for your parents cost money", "空き巣": "Burglary", "留守中に空き巣に入られた": "Your home was burgled while you were out", "寝不足": "No sleep", "夜ふかしで調子が悪い": "You stayed up late and feel bad",
  "残業続き": "Overtime", "仕事が終わらない。どうする？": "Work never ends. What will you do?", "休む": "Take a rest", "-80万円・体力 +5": "-¥800K, Body +5", "無理をする": "Push yourself", "+150万円・体力 -12": "+¥1.5M, Body -12",
  "貸し借り": "Lending", "友人にお金を貸してと言われた": "A friend asks you to lend money", "ことわる": "Say no", "魅力 -5": "Charm -5", "貸す": "Lend", "300万円。40% で 2 倍になる": "¥3M. 40% to get double back",
  "倍にして返してくれた": "They paid you back double", "返ってこなかった": "You never got it back", "近所もめ": "Neighbor", "となりの家ともめた": "You had a fight with a neighbor", "あやまる": "Apologize",
  "-60万円・魅力 +4": "-¥600K, Charm +4", "話し合う": "Talk it over", "学力が高いほど有利": "Higher Brains, better odds", "わかってもらえた": "They understood you", "もっともめた": "The fight got worse", "宝くじ": "Lottery",
  "宝くじを 30万円分買った": "You bought ¥300K of lottery tickets", "AI起業": "AI firm", "AI の会社に 500万円投資": "You put ¥5M into an AI company", "サービスが大ヒット": "The service was a big hit",
  "うまくいかなかった": "It did not work out", "株の急騰": "Stocks up", "株価が急に上がった": "Stock prices jumped", "通貨急騰": "Crypto up", "仮想通貨が急に上がった": "Crypto prices jumped", "暴落": "Crash",
  "世界的な不況になった": "The world economy crashed", "好景気": "Boom", "景気がぐんと良くなった": "The economy is booming", "起業": "Launch", "会社を作るチャンス": "A chance to start a company", "出資": "Funding",
  "若い会社に出資した": "You invested in a young company", "会社が大きく育った": "The company grew a lot", "会社がつぶれた": "The company went under", "上場株": "Listed", "新しい株の抽選に当たった": "You won a draw for new shares",
  "地価上昇": "Land up", "土地の値段が上がった": "Land prices went up", "地価下落": "Land fall", "土地の値段が下がった": "Land prices went down", "絵の販売": "Art sale", "作った絵を売りに出した": "You put your painting up for sale",
  "世界中で話題になった": "It became famous worldwide", "手数料だけかかった": "You only paid the fees", "競馬": "Racing", "300万円を賭けた": "You bet ¥3M", "万馬券が当たった": "A long shot came in", "はずれた": "You lost the bet",
  "補助金": "Grant", "国の補助金が出た": "You got a government grant", "投資相談": "Advice", "友人の会社に出資をたのまれた": "A friend asks you to invest", "少し出す": "Invest a little",
  "50% で +500 / -300万円": "50%: +¥5M / -¥3M", "会社が育った": "The company grew", "大きく出す": "Invest a lot", "38% で +4,000 / -1,500万円": "38%: +¥40M / -¥15M", "会社が大化けした": "The company became huge",
  "引き抜き": "Scouted", "ほかの会社にさそわれた": "Another company wants you", "今の会社に残る": "Stay where you are", "契約金をもらう": "Take the signing bonus", "+500万円・体力 -10": "+¥5M, Body -10", "競売": "Auction",
  "なぞの箱が 200万円で出ている": "A mystery box is on sale for ¥2M", "箱を買う": "Buy the box", "-200万円・お宝カード 1 枚": "-¥2M, 1 treasure card", "論文入賞": "Paper", "論文が賞を取った": "Your paper won a prize",
  "サークル": "Club", "仲間が一気に増えた": "You made many friends at once", "バイト": "Work", "深夜のバイトをがんばった": "You worked hard on night shifts", "留学": "Abroad",
  "短い留学に行った": "You studied abroad for a while", "単位不足": "Credits", "追試の勉強で徹夜した": "You studied all night for a retest", "教科書代": "Books", "教科書がとても高い": "Your textbooks are very expensive",
  "海外展開": "Global", "店を海外に広げた": "You opened shops abroad", "世界で大人気になった": "You became a hit worldwide", "赤字で引きあげた": "You pulled out with a loss", "大型買収": "Buyout",
  "ライバル会社を買った": "You bought a rival company", "業界の一位になった": "You are now number one", "借金だけが残った": "Only debts were left", "株式上場": "IPO", "会社の上場にいどんだ": "You tried to list your company",
  "上場して大金持ちに": "You listed it and got rich", "審査に落ちた": "You failed the review", "新商品": "Product", "新商品がよく売れた": "Your new product sold well", "特許収入": "Patent",
  "技術の使用料が入った": "Technology fees came in", "信用取引": "Margin", "借りた金で株を買った": "You bought stocks with borrowed money", "読みが当たった": "You guessed right", "大きく損をした": "You lost a lot",
  "新規事業": "Venture", "新しい事業を始めた": "You started a new business", "市場を取った": "You won the market", "撤退した": "You pulled out", "経営判断": "Strategy", "会社の進む道を決める": "Decide where your company goes",
  "堅実に進む": "Play it safe", "+1,000万円": "+¥10M", "攻める": "Go on the attack", "45% で +4,500 / -1,000万円": "45%: +¥45M / -¥10M", "大きく成長した": "The company grew a lot", "赤字になった": "The company made a loss",
  "倒産危機": "Crisis", "取引先がつぶれた": "A business partner went under", "粉飾発覚": "Fraud", "社員の不正が見つかった": "An employee cooked the books", "訴訟": "Lawsuit", "裁判を起こされた": "Someone took you to court",
  "裁判に勝った": "You won the case", "裁判に負けた": "You lost the case", "映画出演": "Film role", "海外映画の審査を受けた": "You tried out for a foreign film", "主役にえらばれた": "You got the lead role",
  "通行人の役だった": "You played a passer-by", "海外公演": "Tour", "公演が満員になった": "Your shows were full", "CM契約": "Ad deal", "大きな広告に出た": "You starred in a big ad", "世界大会": "Worlds",
  "世界大会に出た": "You played in the world finals", "金メダルを取った": "You won the gold medal", "予選で負けた": "You lost in the first round", "番組司会": "TV host", "人気番組の司会になった": "You host a popular show",
  "為替差益": "Weak yen", "円安でもうけが出た": "The weak yen made you money", "海外移住": "Emigrate", "海外の会社にさそわれた": "A foreign company wants you", "+900万円": "+¥9M", "修業する": "Train yourself",
  "全ステータス +10": "All stats +10", "舞台に立つ": "Go on stage", "魅力が高いほど有利": "Higher Charm, better odds", "大スターになった": "You became a big star", "小さな役だった": "It was a small role", "名品発見": "Rare find",
  "海外の市で名品を買った": "You found a rare item abroad", "カジノ": "Casino", "カジノで 800万円の勝負": "You bet ¥8M at a casino", "大勝ちした": "You won big", "全部負けた": "You lost it all", "世界配信": "Stream",
  "配信が世界で見られた": "The world watched your stream", "登録者が百万人に": "A million followers!", "少しだけ伸びた": "You grew just a little", "旅券紛失": "Passport", "パスポートをなくした": "You lost your passport",
  "欠航": "No flight", "飛行機が飛ばなくなった": "Your flight was canceled", "文化の差": "Culture", "あいさつを間違えた": "You got the greeting wrong", "就職": "Job", "結婚": "Marriage", "マイホーム": "Home", "分岐": "Fork",
  "転機": "Turning", "ゴール": "Goal", "景気が良くなりました（好景気）。株や土地が上がりやすくなります": "The economy is booming. Stocks and land tend to rise",
  "景気が悪くなりました（不況）。株や土地が下がりやすくなります": "The economy is bad. Stocks and land tend to fall", "景気が落ち着きました": "The economy is calm again", "不況": "Bad times", "仮想通貨": "Crypto", "株": "Stocks", "買い": "bought",
  "売り": "sold", "持てる家は 6 軒までです": "You can own up to 6 houses", "加入ずみです": "You already have it", "お店は 1 つまでです": "You can have only 1 shop", "お店がありません": "You have no shop",
  "一番大きくなりました": "It is already the largest", "家族旅行": "Family trip", "全ステータス +5": "All stats +5", "婚活": "Find a partner", "成功率 ": "Success ", "子育て": "Raise a child", "子ども +1 人": "Children +1",
  "結婚すると選べる": "After marriage", "結婚すると選べます": "Available after marriage", "子どもは 4 人までです": "You can have up to 4 children", "ひとり旅": "Solo trip", "魅力 +8・体力 +4": "Charm +8, Body +4",
  "一等 5,000万円": "Top prize ¥50M", "ペット": "Pet", "いっしょに暮らし中": "Living with you", "毎ターン 魅力 +1": "Charm +1 every turn", "もう飼っています": "You already have a pet", "人助け": "Help others",
  "魅力 +4・体力 +2": "Charm +4, Body +2", "暮らしの行動は 1 ターンに 1 回までです": "Only 1 life action per turn", "結婚しました  ": "Got married  ", "いい出会いはありませんでした": "You did not meet anyone special", "はずれ": "No luck",
  "家族がふえました": "A new family member", "相手を選んでください": "Choose an opponent", "勝負は 1 ターンに 1 回までです": "Only 1 match per turn", "ゴールした人とは勝負できません": "You cannot challenge a player who has finished",
  "相手は勝負を受けない設定です": "This player does not accept matches", "相手の所持金が足りません": "Your opponent does not have enough cash", "相手は勝負をしたばかりです": "This player just had a match",
  "相手は勝てそうにないので受けません": "They refuse because they would probably lose", "勝ちました": "won", "負けました": "lost", "勝った +": "won +", "負けた -": "lost -", "フリーターに昇進はありません": "Part-timers cannot be promoted",
  "もう Lv3 です": "You are already Lv3", "仕事の行動は 1 ターンに 1 回までです": "Only 1 job action per turn", "200万円いります": "You need ¥2M", "今の仕事です": "That is your job now",
  "転職活動は 1 ターンに 1 回までです": "You can change jobs only once per turn", "起業には 1,000万円いります": "A start-up costs ¥10M", "起業は失敗しました（500万円の損）": "the start-up failed (-¥5M)",
  "への転職はうまくいきませんでした": " - you did not get the job", "自己投資は 1 ターンに 1 回までです": "Only 1 self-improvement per turn", "100万円いります": "You need ¥1M", "勉強": "Study", "ジム通い": "Gym", "人脈作り": "Networking",
  "副業は一番上まで育ちました": "Your side job is at the top level", "副業は 1 ターンに 1 回までです": "Only 1 side job action per turn", "うまくいきませんでした": "it did not work out", "成功  ": "Success  ", "の特技": "'s skill",
  "で 0円になった": ": cost ¥0", "一等が当たった": "You won the top prize", "当たった": "You won", "結婚した  ": "Got married  ", "なので残れた": ": you kept your job", "もともと自由な身": "You were free anyway", "を退職": ": job lost",
  "特別手当": "Special pay", "？": "?", "人生ゲーム卓の準備中です": "The Life table is getting ready", "人生ゲームへ移動": "moved to Life", "子ども": "Children", "お宝": "Treasure",
  "通るたびに給料。ぴったり止まると 1.5 倍": "Get paid each time you pass. Land on it for x1.5", "結婚していると子どもが増える（ゴールで +1,000万円）": "If married, you get a child (+¥10M at the goal)",
  "お宝カードを 1 枚もらう（ゴールで売れる）": "Get 1 treasure card (sells at the goal)", "ビジネスか大学かを選ぶ": "Choose business or college", "必ず止まる。仕事を決めなおす": "You must stop. Choose your job again",
  "必ず止まる。結婚するかを選ぶ": "You must stop. Choose to marry or not", "必ず止まる。家を 1 割引きで買える": "You must stop. Buy a house for 10% off", "必ず止まる。3 つの道から選ぶ": "You must stop. Choose one of 3 roads",
  "必ず止まる。人生の勝負どころ": "You must stop. The big moment of your life", "先に着くほどボーナスが大きい": "The earlier you arrive, the bigger the bonus", "（どうするかを自分で選べる）": " (you choose what to do)", "家賃 +": "Rent +",
  "副業 +": "Side job +", "給料 ": "Pay ", "最初の道を選ぶ": "Choose your first road", "どちらでスタートする？": "Which way do you start?", "ビジネスコース": "Business", "すぐに就職して、早くからかせぐ": "Get a job now and earn early",
  "最初の仕事": "First job", "好きな仕事に就ける": "Get the job you like", "大学コース": "College", "奨学金 1,000万円の借金・学力 +30": "¥10M student loan, Brains +30", "人生の目標": "Life goal", "合格": "Passed", "不合格": "Failed",
  "今の仕事を続ける": "Keep your job", "就職活動": "Job hunting", "大学を卒業した。新卒は受かりやすい": "You graduated. Jobs are easier now", "仕事の転機": "Career change",
  "これからの働き方を決める": "Decide how you will work from now on", "会社員になる": "Become an employee", "給料 400万円・必ず受かる": "Pay ¥4M, always hired", "会社員として働きはじめた": "You started as an employee",
  "特別ボーナス +500万円": "Special bonus +¥5M", "特別ボーナス": "Special bonus", "長年の働きが認められた": "Your years of work were rewarded", "+500万円": "+¥5M", "今の仕事で昇進": "Get promoted", "結婚記念日": "Anniversary",
  "ふたりで旅行に行った": "You took a trip together", "お祝い +300万円": "Gift +¥3M", "大切な人と出会った。結婚する？": "You met someone special. Will you marry?", "結婚する": "Get married",
  "全員からご祝儀。給料日に +100万円": "Gifts from all. +¥1M every payday", "助手席にパートナーが乗った": "Your partner sits next to you", "しない": "No", "+200万円・ステータス全部 +6": "+¥2M, all stats +6", "自分の道": "Your own way",
  "自由な時間を自分に使った": "You used your free time for yourself", "+200万円  ステータス +6": "+¥2M  all stats +6", "（足りない分は借金）": " (the rest is debt)", "借りても足りません": "Not enough even with a loan",
  "総資産 ": "Total assets ", "買わない": "Do not buy", "引っ越しはまた今度": "Moving can wait", "今回は見送った": "Not this time", "今だけ 1 割引き。家を買う？": "10% off just now. Buy a house?", "安定した道を進む": "Take the steady road",
  "大きな勝負の道を進む": "Take the road of big bets", "世界と舞台の道を進む": "Take the road to the world stage", "堅実ルート": "Steady road", "給料日が多くて安定（外側の道）": "Many paydays, stable (outer road)",
  "起業・投資ルート": "Start-up / investor road", "数千万円の大勝ちか大損（真ん中）": "Win or lose tens of millions (middle)", "海外・芸能ルート": "World / show road", "魅力アップと大当たり（海ぞい）": "More Charm and big hits (seaside)",
  "人生の分岐": "Fork in life", "進む道を選ぶ": "Choose your road", "人生の転機": "Turning point", "ここからどう生きる？": "How will you live from here?", "こつこつ貯金": "Save little by little", "+600万円": "+¥6M", "貯金": "Savings",
  "地道にお金をためた": "You saved money steadily", "大勝負に出る": "Take a big gamble", "大成功": "Big success", "失敗": "Failed", "勝負に勝った": "You won the gamble", "勝負に負けた": "You lost the gamble", "+3,500万円": "+¥35M",
  "-1,000万円": "-¥10M", "学び直し": "Study again", "ステータス全部 +10・昇進": "All stats +10 and a promotion", "新しいことを学んだ": "You learned something new", "ステータス +10": "All stats +10", "起業のチャンス": "Start-up chance",
  "1,000万円で会社を作る？": "Start a company for ¥10M?", "会社を作る": "Start a company", "もう社長です": "You already own a company", "1,000万円いります": "You need ¥10M", "起業成功": "Start-up worked", "起業失敗": "Start-up failed",
  "会社社長になった": "You now own a company", "会社はうまくいかなかった": "The company did not work out", "-500万円": "-¥5M", "ボーナス +": "Bonus +", "ぴったり止まって 1.5 倍": "Landed on it: x1.5",
  "お宝カードを手に入れた": "You got a treasure card", "ゴールで売れる": "Sells at the goal", "おいっ子": "Nephew", "親せきの子と遊んだ": "You played with a young relative", "魅力+6": "Charm +6", "にぎやかな旅になった": "The trip got lively",
  "ふたご誕生": "Twins born", "子ども誕生": "Baby born", "後ろの席に子どもが乗った": "A child sits in the back seat", "何も起きなかった": "Nothing happened", "制限時間になりました。最終精算をします": "Time is up. Final results are next",
  "全員がゴールしました。最終精算をします": "Everyone reached the goal. Final results are next", "時間切れのため、自動で進めます（続くと Bot に交代します）": "Time is up: a move was made for you (if this goes on, a Bot takes over)", "仕事": "Job",
  "大学": "College", "海外": "World", "（1〜6 人・1 人でも Bot と遊べる）": " (1-6 players, or alone with Bots)", "大学生": "Student", "リアル人生ゲーム": "The Real Life Game",
  "全 60 マス + 3 つの分かれ道": "60 spaces + 3 ways to go", "ルーレットを回す・資産や仕事の操作": "Spin the wheel / money and job", "ルーレット": "Wheel", "できごと": "Event", "操作が終わったらターン終了": "End your turn when you are done",
  "副業": "Side job", "お店": "Shop", "制限時間": "Time limit", "1 ターンの時間": "Time per turn", "合計が 2〜6 人になるように選んでください": "Choose 2-6 players in all", "ルーレットを回して 60 マス先へ": "Spin the wheel and travel 60 spaces",
  "資産や仕事はいつでも変えられる": "Change your money and job at any time", "ゴールのあと、総資産が多い人の勝ち": "After the goal, the most assets win", "最終精算": "Final results", "所持金": "Cash", "不動産": "Houses",
  "株・仮想通貨": "Stocks / crypto", "子どもの幸福": "Children's joy", "借金の返済": "Debt paid back", "総資産": "Total assets", "位 ": " ", "所持金 ": "Cash ", "独身": "Single", "  副業 +": "  Side job +", "保険 ": "Insured ",
  "ルーレットが回っています": "The wheel is spinning", "車が進んでいます": "The car is moving", " の番です": "'s turn", "株・通貨": "Invest", "保険": "Insure", "借金": "Debt", "仮想通貨 ": "Crypto ", "株 ": "Stocks ",
  "1口 ": "1 unit ", "持っていません": "None", "全部 売る": "Sell all", "そんなに持っていません": "You do not have that many", "景気: ": "Economy: ", "  相場は毎ターン動く": "  prices move every turn", "買う": "Buy", "売る": "Sell",
  "一番高い家は自宅。2 軒目から家賃が入る": "Your best house is home. Others pay rent", "（加入中）": " (joined)", "一度入ると、ゴールまで続く": "Once you join, it lasts until the goal", "借金 ": "Debt ",
  "ゴールで返す額 ": "To pay at the goal ", "今返せば、利息 20% は付かない": "Pay now to avoid the 20% interest", "500万円 返す": "Pay back ¥5M", "借金はありません": "You have no debt", "所持金がありません": "You have no cash",
  "2,000万円 借りる": "Borrow ¥20M", "お金が足りないと自動で 2,000万円借りる": "If you run short, ¥20M is borrowed for you", "転職活動": "Change jobs", "  30 の仕事から選ぶ": "  choose from 30 jobs", "目安 ": "Needs ",
  "だれでもなれる": "Open to anyone", "特技 ": "Skill ", "200万円・受かると Lv が上がる": "¥2M. Pass to raise your Lv", "数字は成功率。ステータスが高いほど上がる": "Numbers are odds. Better stats help",
  "転職すると Lv1 から。落ちると体力 -3": "A new job starts at Lv1. If you fail, Body -3", "今の仕事を押すと、昇進試験を受けられる": "Click your job for a promotion exam", "自己投資": "Self-improvement",
  "  1 ターンに 1 回・100万円": "  once per turn, ¥1M", "ジム": "Gym", "転職・起業・できごとの成功率が上がる": "Better odds for jobs, start-ups and events", "今 ": "Now ", "していない": "None", "次 ": "Next ",
  "副業を大きくする": "Grow the side job", "副業を始める": "Start a side job", "お店を大きくする": "Grow the shop", "お店を売る": "Sell the shop", "好景気で 1.3 倍、不況で 0.7 倍になる": "x1.3 in a boom, x0.7 in bad times", "暮らし": "Life",
  "  1 ターンに 1 つ": "  1 per turn", "人生の目標 ": "Life goal ", "  達成中": "  done", "  まだ": "  not yet", "勝負": "Match", "  相手を選ぶ": "  choose an opponent", " 勝率 ": " win ",
  "ほかの人からの勝負: 受ける": "Matches from others: accept", "ほかの人からの勝負: 受けない": "Matches from others: refuse", "ルーレットを回す": "Spin the wheel", "進み方を変えるには 100万円いります": "It costs ¥1M to change your pace",
  "終わる前に、もう一度操作できます": "You can still act before you end", "資産メニュー": "Money menu", "転職・昇進": "Jobs", "副業・お店": "Side job / shop", "暮らし・目標": "Life / goal", "制限時間 ": "Time limit ",
  "景気 ": "Economy ", "  既婚": "  married", "  子": "  children ", "--- 人生ゲームの遊び方 ---": "--- How to play Life ---",
  "番になったら「ルーレットを回す」（中央のルーレットを押しても回る）。出た数だけ車が進み、止まったマスのできごとが起きる": "On your turn, click \"Spin the wheel\" (or the wheel in the middle). The car moves that many spaces, and the space you land on makes something happen",
  "赤いマスでは必ず止まって、仕事・結婚・家・進む道などを自分で選ぶ。緑のマスは通るだけで給料がもらえる": "You always stop on red spaces and choose your job, marriage, house or road. Green spaces pay you just for passing",
  "自分の番の間は、株と仮想通貨・不動産・保険・借金の返済・転職・昇進試験・副業・お店・自己投資・暮らし・勝負をいつでもできる。進み方（ゆっくり / 急ぐ）も選べる。学力・体力・魅力が高いほど成功しやすい": "On your turn you can always trade stocks and crypto, buy houses and insurance, pay back debt, change jobs, take the promotion exam, run a side job or shop, improve yourself, do life actions and play matches. You can also choose your pace (slow / hurry). Higher Brains, Body and Charm give better odds",
  "お金が足りなくなると自動で 2,000万円ずつ借りる（ゴールで 20% の利息。先に返せば利息なし）": "If you run out of money, ¥20M is borrowed for you (20% interest at the goal, none if you pay early)",
  "最初に選ぶ「人生の目標」をかなえると、精算で +2,000万円。先着ボーナスは 1 着 3,000万円 / 2 着 2,000万円 / 3 着 1,000万円。全員がゴールするか時間が来たら、総資産が一番多い人の優勝": "Reach the life goal you chose at the start for +¥20M at the end. Arrival bonus: 1st ¥30M / 2nd ¥20M / 3rd ¥10M. When everyone finishes or time runs out, the most total assets win",
  "マスをクリックすると説明が出ます": "Click a space to see what it does", "コマンド: !life（この説明） !lfsit !lfstand !lfstart !lfstats !lfreset": "Commands: !life (this help) !lfsit !lfstand !lfstart !lfstats !lfreset",
  "人生ゲーム卓の近くで使ってください": "Please use this near a Life table", "人生ゲームに参加する": "Join Life", "テーブルでエラーが発生したため試合をリセットしました。": "An error happened at the table, so the game was reset.",
  "カードラウンジへようこそ！ テーブルの席の目印か卓をクリックで着席。G キーでランキング。コマンドは !help で確認できます。": "Welcome to the Card Lounge! Click a seat marker or a table to sit. Press G for the ranking. Type !help for the commands.",
  // そのほか
  "日本語": "日本語", "言語 / Language": "Language / 言語", "English（英語）": "English", "表示する言葉を切り替えます。メニュー・名札・案内がすべて変わります。": "Changes the language of every menu, label and message.", "日本語にする": "日本語", "場 ": "Pile ", "合計人数": "Players", "言葉の切り替え: !en で英語、!ja で日本語（右のボタンとメニューの「言語」でも切り替わります）": "Language: !en for English, !ja for Japanese (the button on the right and the menu also switch it)", "勝利目標": "Goal", "通過ボーナス": "GO bonus", "ステータス": "all stats", "お祝い金": "Bonus", "ご祝儀": "Wedding gifts", "生命": "Life", "火災": "Fire", "自動車": "Car",
  "打": " drop", "成": "+", "不成": "=",
};
var EN_FORMS = [
  // カードゲーム・共通
  ["コイン: {}   試合数: {}   勝利数: {}", "Coins: {}   Games: {}   Wins: {}"], ["{} が着席しました（{}番席）。", "{} sat down (seat {})."], ["設定変更: {} を {} にしました。", "Setting changed: {} is now {}."],
  ["不明なゲームです。1〜{} で指定してください。", "Unknown game. Please choose 1-{}."], ["{} → {} に投票", "{} voted for {}"], ["ルール: {}\n", "Rules: {}\n"], ["現在 {} 票 / {} 人", "Votes: {} / {} players"],
  ["オーナー: {}\n", "Owner: {}\n"], ["試合数 {}   勝利数 {}\n", "Games {}   Wins {}\n"], ["勝率 {}%", "Win rate {}%"], ["{} 勝 / {} 試合", "{} wins / {} games"],
  ["座ると卓の上にゲームのボタンが出るので、遊びたいゲームをクリック。{}秒で締め切り。", "When you sit, game buttons appear on the table. Click the game you want to play. Voting closes in {} seconds."],
  ["コイン {}   {} 試合 {} 勝（勝率 {}%）\n", "Coins {}   {} games {} wins (win rate {}%)\n"], ["\n{} ランク\n", "\n{} rank\n"], ["（次の {} まで {}）\n", " ({} more: {})\n"], ["{} が {}位で上がり！", "{} finished {#}!"],
  ["{} は {} 人必要です。", "{} needs {} players."], ["{} 開始！（{}人）{}", "{} starts! ({} players){}"], ["CPU（{}）", "CPU ({})"], ["{}位 {}（{}）", "{#}: {} ({})"], ["結果 - {}:  {}", "Results - {}:  {}"],
  ["{} ランク: {}  {} RP（{}{}）", "{} rank: {}  {} RP ({}{})"], ["{} が{}で {} に昇格しました！", "{} was promoted in {}: now {}!"], ["{}で {} に降格しました。", "{}: demoted to {}."],
  ["+{} コイン（合計 {}）", "+{} coins (total {})"], ["全員パス。{} から再開。", "Everyone passed. {} leads again."], ["{}カードを {} 枚選んで「{}」をクリックしてください。", "{}Choose cards ({}) and click \"{}\"."],
  ["{}カードを {} 枚選んでください。", "{}Please choose cards: {}."], ["7渡し！ {} が {} に {} 枚渡しました。", "7 pass! {} gave {} cards: {}."], ["{} から {} を受け取りました。", "You got a card from {}: {}."],
  ["10捨て！ {} が {} 枚捨てました。", "10 discard! {} discarded cards: {}."], ["反則上がり！ {} は最下位になります。", "Foul finish! {} drops to last place."], ["{} 場が流れました。{} から再開。", "{} The pile is cleared. {} leads again."],
  ["5飛ばし！ {} を飛ばします。", "5 skip! Skipping {}."], ["{} が 3{} を持っているので先攻です。", "{} has the 3{} and goes first."], ["弱すぎます。{}カードが必要です。", "Too weak. You need a {} card."],
  ["縛り中です。{} のカードしか出せません。", "Suit lock: only {} cards."], ["縛り！ {} しか出せません。", "Suit lock! Only {} cards now."], ["7渡し: {} が渡すカードを選んでいます。", "7 pass: {} is choosing cards to give."], ["10捨て: {} が捨てるカードを選んでいます。", "10 discard: {} is choosing cards to discard."],
  ["縛り: {}\n", "Suit lock: {}\n"], ["{}縛り {}", "{}Lock {}"], ["{} に渡すカードを {} 枚クリックで選び「渡す」", "Give cards to {}: click {} and press \"Give\""],
  ["捨てるカードを {} 枚クリックで選び「捨てる」", "Click {} cards and press \"Discard\""], ["{} が {} を抜いた！", "{} drew {}!"], ["{} が {} から 1 枚引く……", "{} draws a card from {}..."],
  ["ペア！ {} と {} を捨てた", "Pair! Discarded {} and {}"], ["{} ペア！ {} {}", "{} pair! {} {}"], ["{} を引きました{}", "You drew {}{}"], ["{} があなたの {} を引きました。", "{} drew your {}."],
  ["{} が {} から引きました{}", "{} drew from {}{}"], ["{} が {} 位で上がり！", "{} finished {#}!"], ["{} と {}、どちらかがババを持っている……", "{} and {}: one of them has the Joker..."],
  ["ババを持っていたのは {}！", "The Joker was with {}!"], ["捨てたペア: {} 組", "Discarded pairs: {}"], ["同じ数字のペアを捨てる: 全部で {} 組", "Discarding pairs: {} in all"],
  ["ババに手がかかっている……！（{} が選んでいます）", "A hand is on the Joker...! ({} is choosing)"], ["捨てたペア: {} 組\n", "Discarded pairs: {}\n"], ["{} → {} から引く\n", "{} draws from {}\n"],
  ["{} の {} 枚のうち {} 枚目を選択中\n", "{}: {} cards, choosing no. {}\n"], ["ペア {}組", "Pairs {}"], ["{} は {} 枚引くか、{} を重ねる。", "{} must draw {} or stack a {}."],
  ["{} は {} 枚引いてスキップ。", "{} drew {} and is skipped."], ["出せません。色（{}）か数字・記号を合わせてください。", "You cannot play that. Match the color ({}) or the number / symbol."], ["{} は {} 枚引きました。", "{} drew {} cards."],
  ["{} は出せるまで {} 枚引きました。", "{} drew {} cards to find a playable one."], ["{} は UNO 宣言忘れ！ {} 枚追加。", "{} forgot to call UNO! {} extra cards."], ["\n向き: {}   山札: {}\n", "\nDirection: {}   Pile: {}\n"],
  ["重ね中: {} 枚\n", "Stacked: {} cards\n"], ["+{} が重なっています", "+{} stacked"], ["{} が場の {} 枚を引き取ります。", "{} takes the {} cards on the pile."],
  ["1〜{} 枚選んで「出す」をクリックしてください。", "Choose 1-{} cards and click \"Play\"."], ["出せるのは最大 {} 枚です。", "You can play up to {} cards."], ["{}: 「{}」を {} 枚", "{}: \"{}\" x {}"],
  ["   場: {} 枚\n", "   Pile: {} cards\n"], ["{} が「{}」を {} 枚  ダウト？ 残り{}秒\n", "{} played \"{}\" x {}  Doubt? {}s left\n"], ["「{}」を {} 枚", "\"{}\" x {}"], ["場 {}枚", "Pile {}"],
  ["「{}」として出す", "Play as \"{}\""], ["1〜4 枚クリックで選び「出す」（「{}」として出す）", "Click 1-4 cards, then \"Play\" (as \"{}\")"], ["  {}位", "  {#}"], ["{}枚 {}", "{} cards: {}"], ["あと{}枚選ぶ", "Choose {} more"],
  ["{}位 {} {}", "{#} {} {}"], ["{}票{}", "Votes {}{}"], ["あなたの手札（{}枚）\n", "Your hand ({} cards)\n"], ["> {}枚目: ", "> Card {}: "], ["  |  投票中  残り{}秒\n", "  |  Voting  {}s left\n"],
  ["{}   {}票\n", "{}   votes: {}\n"], ["参加者: {}\n", "Players: {}\n"], ["{}  残り{}秒", "{}  {}s left"], ["投票中: {}（B で変更）  残り{}秒", "Your vote: {} (B to change)  {}s left"],
  ["B キーで投票メニュー  残り{}秒", "Press B for the vote menu  {}s left"], ["{}残り{}秒", "{}{}s left"], ["あなたの番  残り{}秒  -  {}", "Your turn  {}s left  -  {}"], ["{} の番{}", "{}'s turn{}"], ["  残り{}秒", "  {}s left"],
  ["{}（{}）を観戦中  -  {}", "Watching {} ({})  -  {}"], ["投票メニュー（{} に投票中）", "Vote menu (voted for {})"], ["投票を切替（次: {}）", "Change vote (next: {})"], ["投票する（{}）", "Vote ({})"],
  ["あなたは {} 番席にいます。「席を立つ」で離席できます。", "You are in seat {}. Use \"Leave seat\" to stand up."], ["{}. {} - {}{}  着席 {}/{}", "{}. {} - {}{}  seated {}/{}"], ["（{}）", " ({})"],
  ["[照準] 目の位置 {} / 向き {} / 体 {} / ブロック {} / 枠 {}", "[aim] eye {} / direction {} / body {} / block {} / frame {}"], ["[照準] 世界 {} / 届いたクリック: {}", "[aim] world {} / clicks received: {}"],
  // オセロ・将棋・チェス
  ["{} {}（{}枚返し）", "{} {} ({} flipped)"], ["黒 {} - 白 {}", "Black {} - White {}"], ["黒 {}   白 {}\n", "Black {}   White {}\n"], ["（{}を取る）", " (takes {})"], ["{}の駒: {}\n", "{} pieces: {}\n"],
  ["  持ち駒: {}\n", "  In hand: {}\n"], ["（{}になる）", " (becomes {})"], ["  取った駒: {}{}\n", "  Captured: {}{}\n"], ["{}（{}）", "{} ({})"], ["あと {} 秒で CPU と始まります", "A CPU game starts in {} s"],
  ["遊ぶゲームをクリック（選ぶ人: {}）", "Click a game to play (chosen by {})"], ["あなたの番（{}）  黄色の印のマスをクリックして石を置く", "Your turn ({})  Click a yellow marked square to place a disc"],
  ["あなたの番（{}）  {}: 緑のマスか赤のマス（駒を取る）をクリック", "Your turn ({})  {}: click a green square, or a red one to capture"], ["あなたの番（{}）  {}", "Your turn ({})  {}"], ["[卓{}] {}", "[Table {}] {}"],
  ["その席は {} が使っています", "{} is using that seat"], ["{} がCPUから {} を引き継ぎました", "{} takes over {} from the CPU"], ["{} が{}に着席しました", "{} sat down ({})"],
  ["{} が退席（{}）したため投了扱い", "{} left ({}): counted as resigning"], ["{} が退席（{}）。CPUが {} を引き継ぎます", "{} left ({}). A CPU takes over {}"], ["{} が席を立ちました（{}）", "{} left the seat ({})"],
  ["ゲームはホスト（{}）が選びます", "The host ({}) chooses the game"],
  ["{} を選択。相手を待っています（{}秒後にCPU対戦。「今すぐ CPU と始める」ですぐ開始）", "{} chosen. Waiting for a player (CPU game in {} s; click \"Start with a CPU now\" to begin)"],
  ["{} 開始  {}: {} / {}: {}", "{} starts  {}: {} / {}: {}"], ["{}（{}）の勝ち", "{} ({}) wins"], ["終局: {}  {}", "Game over: {}  {}"], ["コイン +{}（所持 {}）", "Coins +{} (you have {})"],
  ["[卓{}] 次のゲームを盤の上のボタンで選べます", "[Table {}] Choose the next game with the buttons on the board"], ["（{} 秒でクイーンになります）", " (queen in {} s)"], ["{}  卓 {}\n", "{}  Table {}\n"],
  ["{}（{}）{}\n", "{} ({}){}\n"], [" 残り {}秒", "  {} s left"], ["相手待ち: あと {}秒でCPU対戦", "Waiting: CPU game in {} s"], ["始まり方: {}\n", "Opening: {}\n"], ["CPU（{}）の戦法: {} / {}\n", "CPU ({}) plan: {} / {}\n"],
  ["{} が時間切れ。CPUが代わりに指します（あと{}回で負け）", "{} ran out of time. A CPU moves instead ({} more and you lose)"],
  ["3. 友だちと対戦は、もう 1 人が反対側の席に座ると始まる（{} 秒来なければ CPU と開始）", "3. A game with a friend starts when someone takes the other seat (if nobody comes in {} s, a CPU plays)"],
  // モノポリー
  ["  参加者 {} 人", " {} in"], ["（いま {} 人）", " ({} now)"], ["{} が Bot から {} のコマを引き継ぎました", "{} takes over the {} piece from a Bot"], ["{} が参加しました（{} 人）", "{} joined ({} players)"],
  ["{} が退席（{}）。Bot が引き継ぎます", "{} left ({}). A Bot takes over"], ["{} が退席しました（{}）", "{} left ({})"], ["{} の性格: {}（{}）", "{} is {} ({})"], ["{} のサイコロ: {} と {}{}", "{} rolled {} and {}{}"],
  ["{}  サイコロ {} + {}{}", "{}  Dice {} + {}{}"], ["{} は保釈金 {} を払って出所", "{} paid the {} bail and left jail"], ["{} のサイコロ: {} と {}", "{} rolled {} and {}"],
  ["{} は 3 回失敗したので保釈金 {} を払って出所", "{} missed 3 times, so paid the {} bail and left jail"], ["{} は {}（{}）を買うお金がありません", "{} cannot afford {} ({})"], ["{} は {} を買えない", "{} cannot buy {}"],
  ["{} は {} の {} に止まり、通行料 {} を払います", "{0} landed on {2} (owner: {1}) and pays {3} rent"], ["{} → {}  通行料 {}", "{} -> {}  rent {}"], ["{} は {} {} を払います", "{} pays {}: {}"],
  ["{} {} が払えません。盤の「建物を売る」「抵当」で資金を作ってから「支払う」を押してください", "{} You cannot pay {}. Raise cash with \"Sell building\" or \"Mortgage\", then press \"Pay\""], ["まだ {} 足りません", "You still need {}"],
  ["{} は {} {} を支払いました", "{} paid {}: {}"], ["{} は破産しました{}", "{} went bankrupt{}"], ["（資産は {} へ）", " (everything goes to {})"], ["{} の{}カード: {}", "{} drew a {} card: {}"],
  ["{} が {} を {} で購入しました", "{} bought {} for {}"], ["{} が {} を購入", "{} bought {}"], ["{} が {} グループを独占しました（通行料 2 倍・建設できます）", "{} now owns all of {} (double rent, houses allowed)"],
  ["{} が {} を独占", "{} owns all of {}"], ["{} は {} を見送りました", "{} did not buy {}"], ["{} は {} を見送り", "{} passed on {}"], ["{} が {} に{}を建てました（{}）", "{0} built {2} on {1} ({3})"],
  ["家（{} 軒目）", "house no. {}"], ["{} が {} に{}", "{0}: {2} on {1}"], ["家 {} 軒目", "House no. {}"], ["{} が {} の建物を売りました", "{} sold a building on {}"], ["{} が {} の建物を売却", "{} sold a building on {}"],
  ["{} が {} を抵当に入れました（+{}）", "{} mortgaged {} (+{})"], ["{} が {} を抵当に", "{} mortgaged {}"], ["{} が {} の抵当を解除しました（{}）", "{} paid back the mortgage on {} ({})"], ["{} が {} の抵当を解除", "{} paid back {}"],
  ["渡す [{}] / もらう [{}]", "Give [{}] / Get [{}]"], ["{} を {} と交換", "{} for {}"], ["交渉成立: {} と {}（{}）", "Trade done: {} and {} ({})"], ["交渉成立: {} と {}", "Trade done: {} and {}"],
  ["交渉は取り消されました（{}）", "The trade was cancelled ({})"], ["{} から交渉の提案です。盤の「承諾する」「断る」を押してください（{} 秒）", "{} offers you a trade. Press \"Accept\" or \"Refuse\" on the board ({} s)"],
  ["（{} の色がそろうため）", " ({} would complete a color)"], ["時間切れのため自動で進めました（あと {} 回で Bot に交代）", "Time out: a move was made for you ({} more and a Bot takes over)"],
  ["所持金が目標の {} に達しました", "Cash reached the goal of {}"], ["ゲーム終了: {}（{}）", "Game over: {} ({})"], ["{}位 {}（資産 {}）", "{#} {} (assets {})"], ["ゲーム開始\n{} 人", "Start game\n{} players"],
  ["{}の所持金は {} なので、これ以上は増やせません", "{0} has only {1}, so you cannot add more"], ["ゾロ目に挑戦\n{} 回目", "Try doubles\n{} of 3"], ["釈放カードを使う\n{} 枚", "Use a card\n({} left)"],
  ["あと {} 足りません", " {} more needed"], ["価格 {}  通行料 {}", "Price {}  Rent {}"], ["ホテル {}  建設費 {}", "Hotel {}  House cost {}"], ["持ち主: {}{}", "Owner: {}{}"], ["（家 {}）", " (houses: {})"],
  ["ルール変更: {} {}", "Rule changed: {} {}"], ["残り {} 秒", "{} s left"], ["参加者 {} 人 / ホストが開始できます", "{} players / the host can start"], ["  家 {} 軒", "  Houses {}"],
  ["通行料 {}（独占すると {}）", "Rent {} (full set: {})"], ["参加者 {} 人\n", "{} players\n"], ["  残り {} 秒", "  {} s left"], ["制限時間 残り {}\n", "Time left {}\n"], ["  土地{}{}{}\n", "   Lots{}{}{}\n"],
  ["持ち主: {}{}\n", "Owner: {}{}\n"], ["通行料 {}\n", "Rent {}\n"], ["通行料 {}（独占 {}）\n", "Rent {} (full set {})\n"], ["\n交渉: {} → {}\n", "\nTrade: {} -> {}\n"], ["渡す: {}\n", "Gives: {}\n"],
  ["もらう: {}\n", "Gets: {}\n"], ["盤の「承諾する」「断る」を押す  残り {} 秒\n", "Press \"Accept\" or \"Refuse\" on the board  {} s left\n"], ["--- {} ヘルプ ---", "--- {} help ---"],
  ["{} 戦績: 勝ち {} / 試合 {}  コイン {}", "{} record: wins {} / games {}  Coins {}"],
  // カタン
  ["最長交易路（+2 点）: {}  街道 {} 本", "Longest Road (+2 points): {}  {} roads"], ["最大騎士力（+2 点）: {}  騎士 {} 枚", "Largest Army (+2 points): {}  {} knights"], ["{} が{}を建てました", "{0} built: {1}"],
  ["銀行の{}が足りません", "The bank is short of {}"], ["サイコロ {}  {}", "Dice {}  {}"], ["銀行に{}が足りません", "The bank is short of {}"], ["{}は {} 枚ごとに 1 枚と交換できます", "{}: {} for 1"],
  ["この枚数なら {} 枚もらえます（今は {} 枚）", "For this many you can get {} (now {})"], ["[CATAN TRADE] {} -> Bank: {} -> {}（銀行・港と交換: {} → {}）", "[CATAN TRADE] {0} -> Bank: {1} -> {2}"],
  ["[CATAN TRADE] {}: Give {} -> Want {}（渡す: {} → 欲しい: {}）", "[CATAN TRADE] {0}: Give {1} -> Want {2}"], ["ACCEPT: {}（{} の {} と {} の {} を交換）", "ACCEPT: {0} ({1}'s {2} for {3}'s {4})"],
  ["[CATAN TRADE] {}: {} の {} と {} の {} なら交換します", "[CATAN TRADE] {0}: I would trade {1}'s {2} for {3}'s {4}"], ["{} が Bot から {} を引き継ぎました", "{} takes over {} from a Bot"],
  ["{} が席を立ちました（{}）。Bot が引き継ぎます（性格: {}）", "{} left ({}). A Bot takes over (style: {})"],
  ["目標 {} 点 / 1 ターン {} 秒 / 優勝 {} コイン（参加費なし）", "Goal {} points / {} s per turn / winner gets {} coins (free to enter)"], ["{} {} 枚", "{}: {}"], ["{} が {} 枚捨てました", "{} discarded {} cards"],
  ["{} が盗賊を{} のタイルへ動かしました", "{0} moved the robber to {1}"], ["{} が {} から資源を 1 枚うばいました", "{} stole 1 resource from {}"], ["{} が発展カードを買いました（残り {} 枚）", "{} bought a development card ({} left)"],
  ["引いたカード: {}（{}）", "You drew: {} ({})"], ["{} が発展カード「{}」を使いました", "{} played the \"{}\" card"], ["{} が全員の{}を独占しました（{} 枚）", "{0} took all the {1} from everyone ({2} cards)"],
  ["優勝: {}  {} 点", "Winner: {}  {} points"], ["{}位 {} {}点", "{#} {} {} pts"], ["優勝コイン +{}（所持 {}）", "Winner coins +{} (you have {})"], ["（いま {} 人・もうすぐ始まります）", " ({} now, starting soon)"],
  ["  参加 {} 人 + Bot {} 人  ", "  {} players + {} Bots  "], ["  {} 点", "  {} points"], ["無料の街道を置く（あと {} 本）", "Place a free road ({} left)"], ["{}はもう全部使いました（{} 個まで）", "{}: all used (max {})"],
  ["合計 {} 人", "{} in all"], ["優勝すると {} コイン", "Winner gets {} coins"], ["カードを {} 枚捨てる", "Discard {} cards"], ["あと {} 枚えらぶ", "Choose {} more"], ["あと {} 枚えらんでください", "Please choose {} more"],
  ["資源 {} 枚 / {} 点", "{} resources / {} pts"], ["発見: 資源を {} 枚もらう", "Discovery: get {} resources"], ["目標勝利点 {} 点", "{} points to win"], ["制限時間 {} 秒", "{} s per turn"], ["Bot {} 人", "{} Bots"],
  ["{}  目標 {} 点\n", "{}  Goal {} points\n"], ["参加 {} 人\n", "{} players\n"], ["盤か席をクリックで参加\n優勝 {} コイン / 参加費なし", "Click the board or a seat to join\nWinner gets {} coins / free to enter"],
  ["資源 {}  発展 {}  騎士 {}  道 {}\n", "Cards {}  Dev {}  Knights {}  Roads {}\n"], ["{}\n{}  発展{}\n", "{}\n{}  Dev {}\n"], ["カタン 戦績: 優勝 {} / 試合 {}  コイン {}", "Catan record: wins {} / games {}  Coins {}"],
  // 人生ゲーム
  ["{} は約束手形で {}を借りました（借金 {}）", "{} borrowed {} with a promissory note (debt {})"], ["{} が昇進: {} Lv{}（給料 {}）", "{} was promoted: {} Lv{} (pay {})"],
  ["{} が{}になりました（給料 {}）", "{0} is now: {1} (pay {2})"], ["{} が{}を {} 口{}ました（{}）", "{0}: {3} {1} x{2} ({4})"], ["{} が{}を買いました（{}）", "{0} bought: {1} ({2})"], ["{} が{}を売りました（{}）", "{0} sold: {1} ({2})"],
  ["{} が{}に入りました", "{} joined: {}"], ["{} が借金を {}返しました（残り {}）", "{} paid back {} of debt ({} left)"], ["借金が {}をこえるので借りられません", "You cannot borrow: the debt would go over {}"],
  ["{} が {}借りました（借金 {}）", "{} borrowed {} (debt {})"], ["{} が{}を開きました", "{} opened: {}"], ["{} の{}が Lv{} になりました", "{0}: {1} is now Lv{2}"], ["子どもが {} 人になりました", "You now have {} children"],
  ["{}当たりました", "You won {}"], ["魅力 {}", "Charm {}"], ["{} が {} に{}をいどみ、{}（{}）", "{0} challenged {1} to {2}: {3} ({4})"], ["{}に勝った +{}", "Won the {}: +{}"], ["{}に負けた -{}", "Lost the {}: -{}"],
  ["{} は昇進試験に落ちました", "{} failed the promotion exam"], ["{} の{}", "{0}: {1}"], ["{} が{}（{} {}）", "{0}: {1} ({2} {3})"], ["{} の副業「{}」は{}", "{0}'s side job \"{1}\": {2}"],
  ["成功（毎ターン +{}）", "success (+{} every turn)"], ["ご祝儀 {}  お祝い金 {}", "Wedding gifts {}  Bonus {}"], ["お宝カード「{}」（ゴールで {}）", "Treasure card \"{}\" ({} at the goal)"], ["Lv{} に昇進", "Promoted to Lv{}"],
  ["お宝「{}」", "Treasure \"{}\""], ["株 {}万円", "Stocks {$}"], ["仮想通貨 {}万円", "Crypto {$}"], ["土地の値段 {}", "Land price {}"], ["（成功すると {}。{}が高いほど有利）", " (if it works: {0}. Higher {1}, better odds)"],
  ["（{}で 0円）", " ({0}: ¥0)"], ["制限時間 {} / 1 ターン {} 秒 / 優勝 {} コイン（参加費なし）", "Time limit {} / {} s per turn / winner gets {} coins (free to enter)"], ["{} は「{}」で進みます（{}）", "{0}'s style: {1} - {2}"],
  ["{} のルーレット: {}", "{} spun {}"], ["{} の仕事が大当たり（給料 {} 倍）", "{} had a great year at work (pay x{})"], ["{} が仕事中にお宝を見つけました", "{} found treasure at work"], ["{} の給料日 {}", "{}: payday {}"],
  ["{} が大学に入りました（奨学金の借金 1,000万円・学力 {}）", "{0} entered college (¥10M student loan, Brains {1})"], ["かなえると、精算で +{}", "Reach it for +{} at the end"], ["{} が人生の目標を決めました", "{} chose a life goal"],
  ["給料 {}  成功率 {}", "Pay {}  Success {}"], ["{}になった", "New job: {}"], ["{}として働きはじめた", "New job: {}"], ["給料 {}", "Pay {}"], ["{} Lv{} になる", "Become {} Lv{}"], ["{}を手に入れた", "You got: {}"],
  ["成功率 {}  +3,500万円 / -1,000万円", "Success {}  +¥35M / -¥10M"], ["成功率 {}  成功で社長 / 失敗 -500万円", "Success {}  win: owner / lose: -¥5M"],
  ["{} が借金を利息つきで返しました（{}）", "{} paid back the debt with interest ({})"], ["{} 番目にゴールした", "Reached the goal {#}"], ["  借金の返済 -{}", "  Debt paid -{}"],
  ["子ども {} 人  ゴールで +{}", "Children {}  +{} at the goal"], ["優勝: {}  総資産 {}", "Winner: {}  Total assets {}"], ["{}位 {}  {}", "{#} {}  {}"], ["{}位 ", "{#} "], ["  総資産 {}", "  Total {}"],
  ["{} マス進む", "Move {}"], ["  子ども {}  お宝 {}", "  Children {}  Treasure {}"], ["  借金 {}", "  Debt {}"], ["{} 番目にゴールしました", "Reached the goal {#}"], ["{}口 = {}", "{} units = {}"],
  ["最大{}口", "Max {}"], ["{}口 買う", "Buy {}"], ["{}口 売る", "Sell {}"], ["家賃 +{}万円  ", "Rent +{$}  "], ["{} 軒", "You own {}"], ["{} 返す", "Pay back {}"],
  ["昇進試験を受ける（{}）", "Take the promotion exam ({})"], ["応募する（成功率 {}）", "Apply (success {})"], ["{} +{}万円", "{} +{$}"], ["費用 {}  成功率 {}", "Cost {}  Success {}"], ["毎ターン {}〜{}万円", "{$}-{$} every turn"],
  ["{}で Lv{}", "{}: Lv{}"], ["{}になる", "You get {}"], [" {}万", "  {$}"], ["達成していると、精算で +{}", "If done, +{} at the end"], ["{}（{}）{}", "{} ({}){}"], ["{}万円", "{$}"], ["1 ターン {} 秒", "{} s per turn"],
  ["盤をクリックで参加\n優勝 {} コイン / 参加費なし", "Click the board to join\nWinner gets {} coins / free to enter"], ["残り時間 {}:{}\n", "Time left {}:{}\n"], ["{}着ゴール", "Finished {#}"],
  ["人生ゲーム 戦績: 優勝 {} / 試合 {}  最高総資産 {}  コイン {}", "Life record: wins {} / games {}  Best assets {}  Coins {}"],
  // そのほか
  ["{} 位で上がり！", "You finished {#}!"], ["ルール変更: 合計人数（足りない分は Bot） {}", "Rule changed: players in all {}"], ["合計人数 {} 人", "Players {}"], ["ゴールで +{}", "+{} at the goal"], ["{}番席 空き", "Seat {}: free"], ["{} の{}への転職はうまくいきませんでした", "{} did not get the job: {}"], ["{}で 0円になった", "{}: cost ¥0"],
];
var JA_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;
var JA_LET = /[\u3041-\u30fa\u3400-\u9fff]/; // かな・漢字
var LANG = {}, LANG_OUT = [], BASE_EN = false, EVER_EN = false, SYNC = []; // LANG: pid → true（英語の人だけ）, LANG_OUT: みんなと違う言葉の人
var TAGS = {}; // メッシュ id → { nameTagInfo, interactionPrompt, p: { pid → その人だけの物 } }（日本語が入っている物だけ）
var TR_CACHE = {}, TR_N = 0, TR_IDX = null, TR_JOB = null, TR_FORMS = [], TR_PICK = {}, TR_MEMO = {}, TR_NAMES = [];
var TR_MARK = {"（": " (", "）": ")", "「": "\"", "」": "\"", "、": ", ", "。": ". ", "・": ", ", "〜": "-", "！": "!", "？": "?", "：": ": ", "＋": "+", "－": "-", "＞": ">", "　": " "};
var TR_UNIT = {枚: " cards", 人: " players", 点: " points", 票: " votes", 組: " pairs", 回: " times", 本: " roads", 手: " moves", 口: " units", 軒: " houses", マス: " spaces", 秒: "s", 分: " min", 個: ""};
var TR_SHOGI = {玉: "K", 王: "K", 飛: "R", 角: "B", 金: "G", 銀: "S", 桂: "N", 香: "L", 歩: "P", 龍: "+R", 馬: "+B", 成銀: "+S", 成桂: "+N", 成香: "+L", 全: "+S", 圭: "+N", 杏: "+L", と: "+P"};
function isEn(pid) { return !!LANG[pid]; }
function enNth(n) { return n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); }
function enYen(n) { return "¥" + (n < 100 ? n * 10 + "K" : String(Math.round(n) / 100).replace(/^\d+/, (d) => d.replace(/\B(?=(\d{3})+$)/g, ",")) + "M"); } // n: 万円
function enNum(s) { return Number(String(s || "0").replace(/,/g, "")); }
// 名前に日本語が入っている人は、名前だけ訳さないで残す
function hideNames(s) { TR_NAMES.forEach((n, i) => { if (s.indexOf(n) >= 0) s = s.split(n).join(String.fromCharCode(0xe000 + i)); }); return s; }
function showNames(s) { return TR_NAMES.length ? s.replace(/[\ue000-\uf8ff]/g, (c) => TR_NAMES[c.charCodeAt(0) - 0xe000] || "") : s; }
// 辞書を引ける形にする。量が多いので、起動してから少しずつ進める（n: 進める数）
function trReady(n) {
  var J = TR_JOB || (TR_JOB = {step: 0, i: 0, idx: {}, forms: [], list: Object.keys(EN_WORDS)});
  var add = (k, v) => { if (!k.trim() || TR_SHOGI[k]) return; var a = J.idx[k[0]] = J.idx[k[0]] || []; if (!a.some((q) => q[0] === k)) a.push([k, v]); };
  var word = (k, v) => { if (JA_RE.test(k) && EN_WORDS[k] === undefined) EN_WORDS[k] = v; };
  var lines = (k, v, fn) => { var a = k.trim().split("\n"), b = v.trim().split("\n"); if (a.length > 1 && a.length === b.length) a.forEach((x, i) => fn(x, b[i])); }; // 1 行ずつでも引けるように
  var work = [(k) => { var v = EN_WORDS[k]; word(k.trim(), v.trim()); lines(k, v, word); if (/^(大富豪|UNO|ババ抜き): /.test(k)) word(k.split(": ")[1], v.split(": ")[1]); }, (k) => add(k, EN_WORDS[k]), (f) => {
    var n = 0, e = f[1].replace(/\{([$#]?)\}/g, (_, m) => `{${m}${n++}}`);
    J.forms.push([f[0].trim(), e.trim()]);
    var p = f[0].split("{}"), q = e.split(/\{[$#]?\d\}/), o = (e.match(/\d(?=\})/g) || []).join("");
    if (q.length === p.length && o === "0123456789".slice(0, o.length)) p.forEach((x, i) => { if (JA_LET.test(x) && x.trim().length > 1) add(x, q[i]); }); // ほかの文とつながっているとき用
    if (n) { var at = 0; lines(f[0], e, (x, y) => { var from = at; at += x.split("{}").length - 1; if (at === from) word(x, y); else if (JA_RE.test(x)) J.forms.push([x, y.replace(/(\{[$#]?)(\d)\}/g, (_, a, d) => a + (d - from) + "}")]); }); }
    if (/\S\n\S/.test(f[0])) J.forms.push([f[0].trim().replace(/\n/g, " "), e.trim().replace(/\n/g, " ")]);
  }, (k) => J.idx[k].sort((a, b) => b[0].length - a[0].length)];
  while (n-- > 0) {
    if (J.i < J.list.length) { work[J.step](J.list[J.i++]); continue; }
    J.i = 0; J.step++;
    if (J.step === 4) break;
    J.list = J.step === 1 ? Object.keys(EN_WORDS) : J.step === 2 ? EN_FORMS : Object.keys(J.idx);
  }
  if (J.step < 4) return;
  TR_FORMS = J.forms.map((f) => {
    var p = f[0].split("{}");
    return {p, e: f[1], n: (f[1].match(/\{[$#]\d/g) || []).map((x) => Number(x[2])), w: p.join("").replace(/[\x00-\x7f]/g, "").length};
  }).sort((a, b) => b.w - a.w);
  TR_IDX = J.idx; TR_JOB = null;
}
// 文 s が形 f に合えば、{} に入っている文の配列
function trMatch(f, s) {
  var p = f.p, out = [], at = p[0].length, n = p.length - 1, end = s.length - p[n].length;
  if (at > end || s.slice(0, at) !== p[0] || s.slice(end) !== p[n]) return null;
  for (var i = 1; i < n; i++) { var j = p[i] ? s.indexOf(p[i], at) : at; if (j < 0 || j + p[i].length > end) return null; out.push(s.slice(at, j)); at = j + p[i].length; }
  out.push(s.slice(at, end));
  return f.n.some((k) => !/^[\d,]+$/.test(out[k])) ? null : out; // お金と順位の所に文が入る形は、別の文
}
function trFill(f, args, raw) {
  return f.e.replace(/\{([$#]?)(\d)\}/g, (_, m, i) => m === "$" ? enYen(enNum(raw[i])) : m === "#" ? enNth(enNum(raw[i])) : args[i]);
}
function trMarks(s) { return s.replace(/[\u3000-\u30ff\uff00-\uffef]/g, (c) => TR_MARK[c] === undefined ? c : TR_MARK[c]).replace(/^ (?=\()/, ""); } // 記号だけの文
// 文の最初と最後の文字が合う形だけを返す（全部の形を毎回調べると重い）
function trForms(s) {
  var a = s[0], b = s[s.length - 1];
  return TR_PICK[a + b] || (TR_PICK[a + b] = TR_FORMS.filter((f) => { var q = f.p[f.p.length - 1]; return (!f.p[0] || f.p[0][0] === a) && (!q || q[q.length - 1] === b); }));
}
// 全部が分かる言葉のときだけ訳す（分からなければ null）。同じ切れはしは 1 回しか調べない
function trKnown(s, d) {
  var m = TR_MEMO[s];
  if (m && (m[0] !== null || m[1] <= d)) return m[0];
  m = trLook(s, d);
  TR_MEMO[s] = [m, d];
  return m;
}
function trLook(s, d) {
  if (!JA_LET.test(s)) return JA_RE.test(s) ? trMarks(s) : s;
  var w = EN_WORDS[s], m, q, i;
  if (TR_SHOGI[s]) return TR_SHOGI[s];
  if ((i = "ワイルド".indexOf(s)) >= 0 && s.length === 1) return "Wild"[i]; // ワイルドは 1 文字ずつ色を変えて出す
  if (w !== undefined) return w;
  m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  if (m[1] || m[3]) { w = trKnown(m[2], d); return w === null ? null : m[1] + w + m[3]; }
  if ((m = /^([+-]?)(?:([\d,]+)億)?(?:([\d,]+)万)?円?$/.exec(s))) return m[1] + enYen(enNum(m[2]) * 10000 + enNum(m[3]));
  if ((m = /^(\d+)位$/.exec(s))) return enNth(Number(m[1]));
  if ((m = /^([\d,]+) ?(\D+)$/.exec(s)) && TR_UNIT[m[2]] !== undefined) return m[1] + TR_UNIT[m[2]];
  if ((m = /^(木|石|鉄|金|ダイヤ)([ⅠⅡⅢ])$/.exec(s))) return (EN_WORDS[m[1]] || "Gold") + " " + m[2];
  if ((m = /^(成.|.)(×?\d*)$/.exec(s)) && TR_SHOGI[m[1]]) return TR_SHOGI[m[1]] + m[2];
  if ((m = /^([▲△])(\d)([一二三四五六七八九])(成.|.)(打|成|不成)?$/.exec(s)) && TR_SHOGI[m[4]]) return m[1] + TR_SHOGI[m[4]] + (m[5] === "打" ? "*" : "-") + m[2] + "abcdefghi"["一二三四五六七八九".indexOf(m[3])] + (m[5] === "成" ? "+" : m[5] === "不成" ? "=" : "");
  if ((m = /^(先手の|後手の|白の|黒の)(.+)$/.exec(s)) && (w = trKnown(m[2], d)) !== null) return EN_WORDS[m[1]] + w;
  if ((m = /^([^「]+)「(.+)」$/.exec(s)) && (q = trKnown(m[1], d)) !== null && (w = trKnown(m[2], d)) !== null) return q + " \"" + w + "\"";
  if ((m = /^([^「]+)「([^」]+)」(.+)$/.exec(s)) && (q = trKnown(m[1], d)) !== null && (w = trKnown(m[2], d)) !== null && (i = trKnown(m[3], d)) !== null) return q + " \"" + w + "\"" + (/^[:(]/.test(i) ? "" : " ") + i; // 名前「見出し」説明
  if ((m = /^(赤|青|黄|緑) ?(.+)$/.exec(s)) && (w = trKnown(m[2], d)) !== null) return EN_WORDS[m[1]] + " " + w;
  if ((m = /^([^\d+-]+)([+-]?[\d,]+)$/.exec(s)) && EN_WORDS[m[1]] !== undefined) return EN_WORDS[m[1]].trim() + " " + m[2]; // 体力+5
  if ((m = /^([^（]+)（([^）]+)）$/.exec(s)) && (q = trKnown(m[1], d + 1)) !== null && (w = trKnown(m[2], d + 1)) !== null) return q + (EN_WORDS["（" + m[2] + "）"] || " (" + w + ")");
  if (d > 4) return null;
  if ((m = /^\[([^\]]+)\]$/.exec(s))) return (q = trKnown(m[1], d + 1)) === null ? null : "[" + q + "]";
  if ((m = /^\[([^\]]+)\] ([\s\S]*)$/.exec(s)) && (q = trKnown(m[1], d + 1)) !== null && (w = trKnown(m[2], d)) !== null) return "[" + q + "] " + w; // [卓の名前] 文
  for (var f of trForms(s)) {
    var a = trMatch(f, s);
    if (!a) continue;
    q = a.map((x) => trKnown(x, d + 1));
    if (q.every((x) => x !== null)) return trFill(f, q, a);
  }
  // いくつかの文が並んでいるとき
  for (q of ["\n", "  ", " → ", ": ", " / ", ", ", "・", "、", " "]) {
    if (s.indexOf(q) < 0) continue;
    w = s.split(q).map((x) => trKnown(x, d + 1));
    if (w.every((x) => x !== null)) return w.join(q === "・" || q === "、" ? ", " : q);
  }
  return null;
}
// 分かる言葉を長い順にさがして、つなげる
function trWords(s) {
  var out = "", word = false, put = (t, w) => { if (word === "q" && /^[A-Za-z0-9¥+]/.test(t)) out += " "; else if ((w || word) && /[A-Za-z0-9)]$/.test(out) && /^[A-Za-z0-9("¥]/.test(t)) out += " "; out += t; word = w; };
  for (var i = 0; i < s.length;) {
    var c = s[i], m = null, r;
    if (!/\d/.test(s[i - 1] || "") && /[\d+-]/.test(c)) {
      r = s.slice(i, i + 24);
      if ((m = /^[+-]?(?:[\d,]+億)?(?:[\d,]+万)?円/.exec(r)) && /\d/.test(m[0]) || (m = /^\d+位/.exec(r)) || ((m = /^\d+(枚|人|点|票|組|回|本|口|軒|マス|秒|分|個)/.exec(r)))) { put(trKnown(m[0], 9), true); i += m[0].length; continue; }
    }
    if ((c === "▲" || c === "△") && (m = /^[▲△]\d[一二三四五六七八九](成[銀桂香]|.)(打|成|不成)?/.exec(s.slice(i, i + 8))) && (r = trKnown(m[0], 9)) !== null) { put(r, true); i += m[0].length; continue; }
    if ((r = s.indexOf(c === "（" ? "）" : c === "「" ? "」" : "\u0000", i)) > 0) { // かっこの中は、ひとまとまりで訳す
      m = s.slice(i, r + 1); i = r + 1;
      r = trKnown(m, 1);
      if (r === null) { r = trKnown(m.slice(1, -1), 1); r = TR_MARK[c] + (r === null ? trWords(m.slice(1, -1)) : r).trim() + TR_MARK[m[m.length - 1]]; }
      out += (/[A-Za-z0-9…+]$/.test(out) && /^["(]/.test(r) ? " " : "") + r; word = "q";
      continue;
    }
    if ((m = (TR_IDX[c] || []).filter((q) => s.slice(i, i + q[0].length) === q[0])[0])) { put(m[1], true); i += m[0].length; continue; }
    if (TR_MARK[c] !== undefined) { out += TR_MARK[c]; word = false; } else put(c, false);
    i++;
  }
  return out;
}
function tr(s) {
  if (typeof s !== "string" || !JA_RE.test(s)) return s;
  var c = TR_CACHE[s];
  if (c !== undefined) return c;
  if (!TR_IDX) trReady(1e9);
  if (++TR_N > 3000) { TR_CACHE = {}; TR_N = 1; }
  TR_MEMO = {};
  var h = hideNames(s), t = trKnown(h, 0);
  if (t === null) {
    for (var f of trForms(h)) { // 中の文に分からない言葉があっても、文の形を優先する
      var a = f.w > 5 && trMatch(f, h);
      if (a) { t = trFill(f, a.map((x) => { var q = trKnown(x, 1); return q === null ? trWords(x) : q; }), a); break; }
    }
    if (t === null) t = h.split("\n").map((x) => { var q = trKnown(x, 1); return q === null ? trWords(x) : q; }).join("\n");
  }
  t = t.replace(/ +(?='s )/g, "").replace(/(^|[^\d.,])1 (cards|players|points|votes|pairs|roads|knights|houses|spaces|units|times|wins|games|coins|resources|moves|turns)\b/g, (_, a, b) => a + "1 " + b.slice(0, -1));
  return (TR_CACHE[s] = showNames(t));
}
// 英語の文を、幅 w（全角 = 1）で単語ごとに折り返す
function foldEn(s, w) {
  var out = [];
  tr(s).split("\n").forEach((line) => {
    var a = "";
    line.split(" ").forEach((q) => { if (a && emLen(a + " " + q) > w) { out.push(a); a = q; } else a = a ? a + " " + q : q; });
    if (a.trim()) out.push(a);
  });
  return out;
}
// その卓の人の言葉。0: 日本語だけ / 1: 英語だけ / 2: 両方
function langsOf(ids) { var n = ids.filter(isEn).length; return !n ? 0 : n === ids.length ? 1 : 2; }
// 文字・名札・メニューの中の文を全部訳した写しを作る
function trAll(v) {
  if (typeof v === "string") return tr(v);
  if (!v || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(trAll);
  var o = {};
  for (var k in v) o[k] = trAll(v[k]);
  return o;
}
function trFor(pid, v) { return isEn(pid) ? trAll(v) : v; }
// 名札: { content, backgroundColor, border, fit: [K, w, max], en: 英語の中身 }。fit があれば、訳したあとの長さで文字の大きさを決め直す
function tagView(en, o) {
  if (!o || typeof o !== "object") return en ? tr(o) : o;
  var c = o.content, r = {}, n = 0, px;
  if (en && c) {
    c = (o.en || c).map((t) => ({str: tr(t.str), style: t.style}));
    if (o.fit) {
      c.forEach((t) => { n += emLen(t.str); });
      px = fitPx(o.fit[0], Math.max(0.6, n), o.fit[1], o.fit[2]) + "px";
      c.forEach((t) => { var s = {}; for (var k in t.style) s[k] = t.style[k]; s.fontSize = px; t.style = s; });
    }
  }
  r.content = c;
  if (o.backgroundColor) r.backgroundColor = o.backgroundColor;
  if (o.border) r.border = o.border;
  return r;
}
function hasJa(v) { return !!v && (typeof v === "string" ? JA_RE.test(v) : !!v.en || (v.content || []).some((t) => JA_RE.test(t.str))); }
function sendAll(id, key, val) { try { api.setTargetedPlayerSettingForEveryone(id, key, val, true); } catch (e) {} }
function sendOne(pid, id, key, val) { try { api.setOtherEntitySetting(pid, id, key, val); } catch (e) {} }
function isText(key) { return key === "nameTagInfo" || key === "interactionPrompt" || key === CFG.render.labelSetting; }
function setAll(id, key, val) {
  if (!isText(key)) return sendAll(id, key, val);
  var r = TAGS[id], ja = hasJa(val), old = r && r[key] !== undefined;
  if (r) for (var q in r.p) delete r.p[q][key];
  if (ja) { if (!r) r = TAGS[id] = {p: {}}; r[key] = val; } else if (r) delete r[key];
  sendAll(id, key, tagView(BASE_EN, val));
  if (ja || old) LANG_OUT.forEach((p) => sendOne(p, id, key, tagView(!BASE_EN, val)));
}
function setFor(pid, id, key, val) {
  if (!pid) return;
  if (!isText(key)) return sendOne(pid, id, key, val);
  var r = TAGS[id];
  if (r || hasJa(val)) { if (!r) r = TAGS[id] = {p: {}}; (r.p[pid] = r.p[pid] || {})[key] = val; }
  sendOne(pid, id, key, tagView(isEn(pid), val));
}
// 英語の人・日本語の人を数え直す。多いほうの言葉を、みんなに送る名札に使う
function countLang() {
  var ids = playerIds(), n = ids.filter(isEn).length;
  BASE_EN = n * 2 > ids.length;
  LANG_OUT = ids.filter((p) => isEn(p) !== BASE_EN);
  var names = [];
  ids.forEach((p) => { var a = pname(p); if (a.length > 1 && JA_RE.test(a)) for (var n = a.length; n > Math.min(3, a.length - 1); n--) if (names.indexOf(a.slice(0, n)) < 0) names.push(a.slice(0, n)); }); // 長い名前は途中で切って出すので、短くした形も覚える
  if (names.join() !== TR_NAMES.join()) { TR_NAMES = names.sort((a, b) => b.length - a.length); TR_CACHE = {}; }
}
// 見えている名札を、その人の言葉で送り直す（少しずつ）
function syncLang(pid) { if (EVER_EN) { SYNC = SYNC.filter((q) => q.pid !== pid); SYNC.push({pid, ids: Object.keys(TAGS)}); } }
function tickLang() {
  var q = SYNC[0], n = 60;
  if (!TR_IDX) trReady(60);
  if (!q) return;
  if (!online(q.pid)) { SYNC.shift(); return; }
  while (n-- && q.ids.length) {
    var id = q.ids.pop(), r = TAGS[id];
    if (r) ["nameTagInfo", "interactionPrompt", CFG.render.labelSetting].forEach((key, i, a) => {
      var own = r.p[q.pid], v = own && own[key] !== undefined ? own[key] : r[key];
      if (v !== undefined && a.indexOf(key) === i) sendOne(q.pid, id, key, tagView(isEn(q.pid), v));
    });
  }
  if (!q.ids.length) SYNC.shift();
}
function loadLang(pid) {
  var v = null;
  try { v = api.getPlayerDbValue(pid, CFG.rewards.dbPrefix + "lang"); } catch (e) {}
  if (v === "en") LANG[pid] = EVER_EN = true; else delete LANG[pid];
  countLang(); syncLang(pid);
}
function setLang(pid, en) {
  if (en) LANG[pid] = EVER_EN = true; else delete LANG[pid];
  try { api.setPlayerDbValue(pid, CFG.rewards.dbPrefix + "lang", en ? "en" : "ja"); } catch (e) {}
  countLang(); syncLang(pid); redrawLang(pid);
  msg(pid, en ? "Language: English. Type !ja to change back." : "表示を日本語にしました。!en で英語に変わります。", COL.accent);
}

/* ==== [3] CARDS
 *   トランプ: { id, t:"T", s:"S|H|D|C|X", r:1..13 }   (s="X" はジョーカー)
 *   UNO     : { id, t:"U", c:"R|B|Y|G|W", v:"0".."9"|"S"|"R"|"D2"|"W"|"W4" } */
var RANK_TXT = [null, "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
var UNO_COLOR_NAME = {R: "赤", B: "青", Y: "黄", G: "緑", W: "ワイルド"};
var UNO_COLORS = ["R", "B", "Y", "G"];
var CARD_SEQ = 0;

function trumpDeck(jokers) {
  var d = [], suits = ["S", "H", "D", "C"];
  for (var si = 0; si < 4; si++) for (var r = 1; r <= 13; r++) d.push({id: ++CARD_SEQ, t: "T", s: suits[si], r});
  for (var j = 0; j < (jokers || 0); j++) d.push({id: ++CARD_SEQ, t: "T", s: "X", r: 0});
  return d;
}
function unoDeck() {
  var d = [], vals = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "S", "R", "D2"];
  for (var ci = 0; ci < 4; ci++) {
    var c = UNO_COLORS[ci];
    d.push({id: ++CARD_SEQ, t: "U", c, v: "0"});
    for (var q of vals) for (var n = 0; n < 2; n++) d.push({id: ++CARD_SEQ, t: "U", c, v: q});
  }
  for (var w = 0; w < 4; w++) { d.push({id: ++CARD_SEQ, t: "U", c: "W", v: "W"}); d.push({id: ++CARD_SEQ, t: "U", c: "W", v: "W4"}); }
  return d;
}
function isJoker(c) { return c.t === "T" && c.s === "X"; }
function isRedSuit(c) { return c.s === "H" || c.s === "D"; }
function unoValTxt(v) { return v === "S" ? "スキップ" : v === "R" ? "リバース" : v === "D2" ? "+2" : v === "W" ? "ワイルド" : v === "W4" ? "ワイルド+4" : v; }
// 平文（チャット・ログ用）
function cardText(c) {
  if (c.t === "U") return c.c === "W" ? unoValTxt(c.v) : UNO_COLOR_NAME[c.c] + unoValTxt(c.v);
  if (isJoker(c)) return "ジョーカー";
  return RANK_TXT[c.r] + CFG.suitSymbols[c.s];
}
function cardsText(cards) { return cards.map(cardText).join(" "); }
// 装飾テキスト。ctx = "hud"(暗い背景) / "tag"(カードラベル)
// カードの幅に収まる短い表記（メッシュが足りないときの名札用。UNO の色は台紙と背景で分かる）
function tinyToks(c) {
  var t = c.t === "U" ? {S: "休", R: "逆", D2: "+2", W: "W", W4: "+4"}[c.v] || String(c.v) : isJoker(c) ? "JK" : RANK_TXT[c.r] + CFG.suitSymbols[c.s];
  return [{str: t, style: {color: c.t === "U" ? WHITE : isJoker(c) ? "#e0b0ff" : isRedSuit(c) ? COL.tagRed : COL.tagBlack, fontWeight: "700", fontSize: CFG.render.labelFont}}];
}
function cardToks(c, ctx, size) {
  var C = COL, st = (col) => { var s = {color: col, fontWeight: "700"}; if (size) s.fontSize = size; return s; };
  if (c.t === "U") {
    if (c.c === "W") {
      var word = c.v === "W4" ? "ワイルド+4" : "ワイルド", out = [];
      for (var i = 0; i < word.length; i++) out.push({str: word[i], style: st(C.uno[UNO_COLORS[i % 4]])});
      return out;
    }
    var txt = UNO_COLOR_NAME[c.c] + unoValTxt(c.v);
    if (ctx === "tag") return [{str: txt, style: st(WHITE)}];
    return [{str: txt, style: st(C.uno[c.c])}];
  }
  if (isJoker(c)) return [{str: "JOKER", style: st(C.joker)}];
  var red = isRedSuit(c), col = ctx === "tag" ? (red ? C.tagRed : C.tagBlack) : red ? C.hudRed : C.hudBlack;
  return [{str: RANK_TXT[c.r] + CFG.suitSymbols[c.s], style: st(col)}];
}
function tagBg(c) { if (c.t === "U") return {R: "#8e1616", B: "#143a86", Y: "#7a5c00", G: "#14602c", W: "#1c1c1c"}[c.c]; return COL.tagBg; }
function findCards(hand, ids) {
  var out = [];
  for (var q of ids) {
    var c = null;
    for (var it of hand) if (it.id === q) c = it;
    if (!c || out.indexOf(c) >= 0) return null;
    out.push(c);
  }
  return out;
}
function removeCards(hand, cards) {
  for (var q of cards) { var k = hand.indexOf(q); if (k >= 0) hand.splice(k, 1); }
}
function dealAll(M, deck) { var n = M.players.length, i = 0; while (deck.length) M.players[i++ % n].hand.push(deck.pop()); }

/* ==== [4] STATE */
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
      pid,
      name: pname(pid),
      t: -1, // 着席テーブル
      s: -1, // 席番号
      watch: -1, // 観戦中のテーブル
      cursor: 0,
      sel: [], // 選択中のカード id
      pickCur: 0, // ババ抜きで引く位置
      ver: 0,
      lastAlt: 0,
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
  TABLES = CFG.tables.map((tc, ti) => {
    var c = tc.center, r = tc.radius || 2.5, sd = tc.seatDist || r + 1.1, fy = tc.floorY != null ? tc.floorY : c[1] - 1, a0 = ((tc.angle0 || 0) * Math.PI) / 180, positions = [];
    if (tc.seats && tc.seats.length) positions = tc.seats.slice(0, 6);
    else {
      var n = clamp(tc.seatCount || 6, 1, 6);
      for (var i = 0; i < n; i++) { var a = a0 + (2 * Math.PI * i) / n; positions.push([c[0] + Math.cos(a) * sd, fy, c[2] + Math.sin(a) * sd]); }
    }
    var seats = positions.map((pos) => { var dx = pos[0] - c[0], dz = pos[2] - c[2], L = Math.sqrt(dx * dx + dz * dz) || 1; return {pos, dir: [dx / L, dz / L], pid: null, bot: null, marker: null, mKey: "", mBlock: ""}; });
    return {
      i: ti,
      name: tc.name || "テーブル" + (ti + 1),
      c,
      r,
      seats,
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
      view: {seatv: [], centers: {}, fly: []},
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
  var B = CFG.tableBuild, Hb = CFG.hall;
  // 地面を探すとき、テーブルと屋根・壁は地面と見なさない（床は地面として扱う）
  return name === B.felt || name === B.rim || name === B.rimAccent || name === B.carpet || (Hb.enabled && [Hb.roof, Hb.lamp, Hb.wall, Hb.wallBase, Hb.pillar, Hb.window, Hb.shelf, Hb.centerpiece, Hb.lantern].indexOf(name) >= 0);
}

/* ---- ホール（テーブルを置く建物） ----
 *   全テーブルの設置が終わったら、テーブルを囲む四角い建物の「作業リスト」を作り、
 *   1 tick に perTick 個ずつ処理する。今と違うブロックだけを置き換えるので、毎回起動しても安全。 */
var HALL = {state: "wait", ops: null, i: 0};
// カードのテーブルから決まるホールの範囲
function hallBounds() {
  var Hc = CFG.hall, B = CFG.tableBuild, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, top = 1e9;
  TABLES.forEach((T) => {
    var ext = T.r + (B.carpet ? B.carpetWidth || 0 : 0);
    minX = Math.min(minX, Math.floor(T.c[0] - ext));
    maxX = Math.max(maxX, Math.ceil(T.c[0] + ext));
    minZ = Math.min(minZ, Math.floor(T.c[2] - ext));
    maxZ = Math.max(maxZ, Math.ceil(T.c[2] + ext));
    top = Math.min(top, Math.floor(T.c[1]) - 1); // テーブル面の y（= 床の1つ上）
  });
  var m = Hc.margin, x0 = minX - m, x1 = maxX + m, z0 = minZ - m, z1 = maxZ + m;
  return {x0, x1, z0, z1, top, cx: Math.floor((x0 + x1) / 2), cz: Math.floor((z0 + z1) / 2)};
}
// ボードゲームの別館: ホールの東の壁に接し、入口がつながる。盤は床の上に置く
var ANNEX_GAP = 18; // 盤どうしの間隔（x 方向）
function annexLayout() {
  for (var q of TABLES) if (!q.ready) return null;
  var h = hallBounds(), n = BG.tableCount(), oz = h.cz - 4, boards = [];
  for (var k = 0; k < n; k++) boards.push([h.x1 + 6 + ANNEX_GAP * k, h.top, oz]);
  return {x0: h.x1, x1: h.x1 + 6 + ANNEX_GAP * Math.max(0, n - 1) + 14, z0: h.cz - 10, z1: h.cz + 10, top: h.top, height: roofFor(BG.cameraHeight()), cx: 0, cz: h.cz, boards};
}
// 上からの固定カメラが天井より上に出ないよう、別館の天井はカメラより 3 ブロック高くする
function roofFor(camHeight) { return Math.max(CFG.hall.height, Math.ceil(camHeight) + 3); }
// モノポリーの別館: ホールの南の壁に接し、入口がつながる。盤は床に埋め込む
var MONO_SHIFT = 2; // 右に情報パネルを置くため、盤を部屋の中央から左（x の小さい方）へずらす量
var MONO_ROOM = 34; // 部屋の 1 辺（盤の大きさを変えても部屋の壁の位置は変わらない）
function monoAnnex() {
  for (var q of TABLES) if (!q.ready) return null;
  var h = hallBounds(), w = MONO.boardSize, hw = MONO_ROOM / 2;
  // 盤のブロックは床（top - 1）と同じ高さに置く
  return {x0: h.cx - hw, x1: h.cx + hw, z0: h.z1, z1: h.z1 + MONO_ROOM, top: h.top, height: roofFor(MONO.cameraHeight()), cx: h.cx, cz: h.z1 + hw, origin: [h.cx - Math.floor(w / 2) - MONO_SHIFT, h.top - 1, h.z1 + hw - Math.floor(w / 2)]};
}
// カタンの別館: ホールの西の壁に接し、入口どうしがつながる
var CATAN_ROOM = 34;
function catanAnnex() {
  for (var q of TABLES) if (!q.ready) return null;
  var h = hallBounds(), hw = CATAN_ROOM / 2, cx = h.x0 - hw;
  // base: 盤面基準点。左の表の幅の分だけ、盤を部屋の中央より 1 ブロック右・奥に寄せる
  return {x0: h.x0 - CATAN_ROOM, x1: h.x0, z0: h.cz - hw, z1: h.cz + hw, top: h.top, height: roofFor(CATAN.cameraHeight()), cx, cz: h.cz, base: [cx - 5, h.top - 1, h.cz - 5]};
}
function catanAnnexPlan() {
  var a = CATAN.usesAnnex() ? catanAnnex() : null;
  if (!a) return [];
  var on = (x, z) => CATAN.covers(a.base, x, z);
  return boxPlan(a, ["w", "e"], on, "shelves", on);
}
// 人生ゲームの別館: ホールの北の壁に接し、入口がつながる。西のカタン・東のボードゲームの部屋とは重ならない
function lifeAnnex() {
  for (var q of TABLES) if (!q.ready) return null;
  var h = hallBounds();
  return {x0: h.x0, x1: h.x0 + 55, z0: h.z0 - 38, z1: h.z0, top: h.top, height: roofFor(LIFE.cameraHeight()), cx: h.cx, cz: h.z0 - 19, base: [h.x0 + 16, h.top - 1, h.z0 - 34]};
}
function lifeAnnexPlan() {
  var a = LIFE.usesAnnex() ? lifeAnnex() : null;
  if (!a) return [];
  var on = (x, z) => LIFE.covers(a.base, x, z);
  return boxPlan(a, ["s"], on, "shelves", on);
}
// 建物ごとの作業リストを作る関数（1 棟ずつ順番に計算する）
function hallPlans() { return [hallPlan, boardAnnexPlan, monoAnnexPlan, catanAnnexPlan, lifeAnnexPlan]; }
function hallPlan() {
  var h = hallBounds(), B = CFG.tableBuild;
  return boxPlan(h, ["n", "s", "w", "e"], (x, z) => {
    for (var T of TABLES) { if (hdist([x + 0.5, 0, z + 0.5], T.c) <= T.r + (B.carpet ? B.carpetWidth || 0 : 0) + 0.5) return true; }
    return false;
  }, true);
}
function boardAnnexPlan() {
  var a = BG.tableCount() ? annexLayout() : null;
  if (!a) return [];
  a.cx = Math.floor((a.x0 + a.x1) / 2);
  return boxPlan(a, ["w", "e"], (x, z) => {
    for (var o of a.boards) { if (x >= o[0] - 2 && x <= o[0] + 10 && z >= o[2] - 1 && z <= o[2] + 9) return true; }
    return false;
  }, "shelves");
}
function monoAnnexPlan() {
  var mb = MONO.usesAnnex() ? monoAnnex() : null;
  if (!mb) return [];
  var o = mb.origin, bw = MONO.boardSize, onBoard = (x, z) => x >= o[0] - 1 && x <= o[0] + bw && z >= o[2] - 1 && z <= o[2] + bw;
  return boxPlan(mb, ["n", "s"], onBoard, "shelves", onBoard); // 盤の部分は床を張らない（盤が床になる）
}
// 四角い建物1棟分の作業リスト。doors: 入口を開ける辺, inTable: 中を空にしない場所
// deco: true = 通路・中央の飾り・本棚 / "shelves" = 本棚だけ。noFloor: 床を張らない場所
function boxPlan(h, doors, inTable, deco, noFloor) {
  var Hc = CFG.hall, x0 = h.x0, x1 = h.x1, z0 = h.z0, z1 = h.z1, top = h.top, cx = h.cx, cz = h.cz, ops = [], put = (x, y, z, n) => { ops.push([x, y, z, n]); };
  var door = (x, z, y) => {
    // 指定された辺の中央に幅3・高さ4の入口
    var onX = ((z === z0 && doors.indexOf("n") >= 0) || (z === z1 && doors.indexOf("s") >= 0)) && Math.abs(x - cx) <= 1;
    var onZ = ((x === x0 && doors.indexOf("w") >= 0) || (x === x1 && doors.indexOf("e") >= 0)) && Math.abs(z - cz) <= 1;
    return (onX || onZ) && y < top + 4;
  };
  var fy = top - 1, // 床
    H = h.height || Hc.height,
    ry = top + H; // 天井
  for (var x = x0; x <= x1; x++) {
    for (var z = z0; z <= z1; z++) {
      var edge = x === x0 || x === x1 || z === z0 || z === z1, corner = (x === x0 || x === x1) && (z === z0 || z === z1);
      // 床（テーブルは床の1段上に置かれる）
      if (!noFloor || !noFloor(x, z)) put(x, fy, z, Hc.floor[(x + z) & 1]);
      // 天井と明かり
      put(x, ry, z, !edge && (x - x0) % 4 === 2 && (z - z0) % 4 === 2 ? Hc.lamp : Hc.roof);
      for (var y = top; y < ry; y++) {
        if (edge) {
          var along = x === x0 || x === x1 ? z - z0 : x - x0, pil = corner || along % 5 === 0, n;
          if (door(x, z, y)) n = "Air";
          else if (pil) n = h.height && (y - top) % 7 === 5 ? Hc.lamp : Hc.pillar; // 天井の高い部屋は柱にも明かり
          else if (y === top) n = Hc.wallBase;
          else if ((y - top) % 7 === 2 || (y - top) % 7 === 3) n = Hc.window; else n = Hc.wall;
          put(x, y, z, n);
        } else if (!inTable(x, z) || (h.height && y >= top + 4)) put(x, y, z, null); // 中の邪魔なブロックを消す（前の低い天井も）
      }
    }
  }
  if (deco === true) {
    // 入口から中央への赤い通路（テーブルの上は通らない）
    for (var a = x0 + 1; a < x1; a++) for (var w = -1; w <= 1; w++) if (!inTable(a, cz + w)) put(a, top, cz + w, Hc.path);
    for (var b = z0 + 1; b < z1; b++) for (var w2 = -1; w2 <= 1; w2++) if (!inTable(cx + w2, b)) put(cx + w2, top, b, Hc.path);
    // 中央の飾り（金のブロックとランタン）
    if (!inTable(cx, cz)) { put(cx, top, cz, Hc.centerpiece); put(cx, top + 1, cz, Hc.lantern); }
  }
  if (deco) {
    // 壁ぎわの本棚とランタン（入口と柱を避ける）
    for (var k = x0 + 2; k <= x1 - 2; k++) {
      if (Math.abs(k - cx) <= 2) continue;
      [z0 + 1, z1 - 1].forEach((zz) => {
        if (inTable(k, zz)) return;
        if ((k - x0) % 5 === 0) put(k, top, zz, Hc.lantern); else if ((k - x0) % 5 !== 1 && (k - x0) % 5 !== 4) put(k, top, zz, Hc.shelf);
      });
    }
    for (var k2 = z0 + 2; k2 <= z1 - 2; k2++) {
      if (Math.abs(k2 - cz) <= 2) continue;
      [x0 + 1, x1 - 1].forEach((xx) => {
        if (inTable(xx, k2)) return;
        if ((k2 - z0) % 5 === 0) put(xx, top, k2, Hc.lantern); else if ((k2 - z0) % 5 !== 1 && (k2 - z0) % 5 !== 4) put(xx, top, k2, Hc.shelf);
      });
    }
  }
  return ops;
}
function tickHall() {
  var Hc = CFG.hall;
  if (!Hc.enabled || HALL.state === "done" || typeof api.setBlock !== "function") return;
  if (HALL.state === "wait") {
    for (var q of TABLES) if (!q.ready) return;
    HALL.plans = hallPlans(); HALL.state = "build";
  }
  if (!HALL.ops) { HALL.ops = HALL.plans.shift()(); HALL.i = 0; HALL.keep = null; }
  var ops = HALL.ops, n = 0;
  // 通路・飾りが後から消されないよう、中を空にする処理は置く予定の場所を避ける
  if (!HALL.keep) { HALL.keep = {}; ops.forEach((o) => { if (o[3]) HALL.keep[`${o[0]},${o[1]},${o[2]}`] = true; }); }
  while (HALL.i < ops.length && n < Hc.perTick) {
    var o = ops[HALL.i++];
    n++;
    if (typeof api.isBlockInLoadedChunk === "function" && !api.isBlockInLoadedChunk(o[0], o[1], o[2])) {
      if ((o[4] = (o[4] || 0) + 1) < 50) ops.push(o); // 読み込まれていない場所は後でもう一度
      continue;
    }
    var cur = api.getBlock(o[0], o[1], o[2]);
    if (o[3] === null) { if (cur && cur !== "Air" && !HALL.keep[`${o[0]},${o[1]},${o[2]}`]) api.setBlock(o[0], o[1], o[2], "Air"); } else if (cur !== o[3]) api.setBlock(o[0], o[1], o[2], o[3]);
  }
  if (HALL.i >= ops.length) { if (!HALL.plans.length) HALL.state = "done"; HALL.ops = null; HALL.keep = null; }
}
function buildTable(T) {
  var B = CFG.tableBuild;
  if (!B.enabled || typeof api.getBlock !== "function") { T.ready = true; return; }
  var cx = Math.floor(T.c[0]), cz = Math.floor(T.c[2]), startY = Math.floor(T.c[1]) + 10;
  if (typeof api.isBlockInLoadedChunk === "function" && !api.isBlockInLoadedChunk(cx, startY - 10, cz)) return; // チャンク未ロード: 後で再試行
  var top = Math.floor(T.c[1]) - 1; // 卓ブロックを置く y
  if (B.autoGround) {
    for (var y = startY; y > startY - 60; y--) { var name = api.getBlock(cx, y, cz); if (name && name !== "Air" && !isTableBlock(name) && api.getBlockSolidity(cx, y, cz)) { top = y + 1; break; } }
  }
  // 卓面とカードの高さ、席の高さを地面に合わせる
  T.c[1] = top + 1;
  for (var q of T.seats) q.pos[1] = top;
  var r = T.r;
  for (var bx = Math.floor(T.c[0] - r) - 1; bx <= Math.ceil(T.c[0] + r); bx++) {
    for (var bz = Math.floor(T.c[2] - r) - 1; bz <= Math.ceil(T.c[2] + r); bz++) {
      var d = hdist([bx + 0.5, 0, bz + 0.5], T.c);
      if (d > r) continue;
      var rimB = B.rim;
      if (d > r - 0.9 && B.rimAccent) { var ang = Math.atan2(bz + 0.5 - T.c[2], bx + 0.5 - T.c[0]) / (Math.PI / 4); if (Math.abs(ang - Math.round(ang)) < 0.12) rimB = B.rimAccent; }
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

function markDirty(T) { T.dirty = true; T.ver++; }
function seatedHumans(T) {
  var out = [];
  for (var q of T.seats) if (q.pid) out.push(q.pid);
  return out;
}
function tableAudience(T) {
  var out = seatedHumans(T);
  for (var pid in PL) if (PL[pid].t < 0 && PL[pid].watch === T.i) out.push(pid);
  return out;
}
function tableMsg(T, text, color) { var aud = tableAudience(T); for (var q of aud) msg(q, `[${T.name}] ${text}`, color || COL.text); }
function tableSound(T, name, vol, rate) { var aud = seatedHumans(T); for (var q of aud) sound(q, name, vol, rate); }

/* ==== [5] STATS  (api.getPlayerDbValue / api.setPlayerDbValue) */
function dbGet(pid, key) { try { var v = api.getPlayerDbValue(pid, CFG.rewards.dbPrefix + key), n = Number(v); return isFinite(n) ? n : 0; } catch (e) { return (MEMDB[pid] && MEMDB[pid][key]) || 0; } }
function dbAdd(pid, key, d) {
  var v = dbGet(pid, key) + d;
  try { api.setPlayerDbValue(pid, CFG.rewards.dbPrefix + key, v); } catch (e) { (MEMDB[pid] = MEMDB[pid] || {})[key] = v; }
  return v;
}
function showStats(pid) {
  var C = COL;
  msg(pid, `コイン: ${dbGet(pid, "coins")}   試合数: ${dbGet(pid, "games")}   勝利数: ${dbGet(pid, "wins")}`, C.gold);
  var line = [];
  for (var k in GAME_HANDLERS) line.push(`${GAME_HANDLERS[k].name} ${dbGet(pid, "wins_" + k)}/${dbGet(pid, "plays_" + k)}`);
  msg(pid, "勝利/試合  " + line.join("   "), C.dim);
}

/* ==== [6] TABLE  着席・離席・観戦・投票 */
function seatFree(seat) { return !seat.pid && !seat.bot; }
function nearestTable(pos, maxDist) {
  var best = -1, bd = maxDist;
  for (var i = 0; i < TABLES.length; i++) { var d = hdist(pos, TABLES[i].c) - TABLES[i].r; if (d < bd && Math.abs(pos[1] - TABLES[i].c[1]) < 6) { bd = d; best = i; } }
  return best;
}
function nearestFreeSeat(T, pos) {
  var best = -1, bd = 1e9;
  for (var i = 0; i < T.seats.length; i++) {
    if (!seatFree(T.seats[i])) continue;
    var d = pos ? hdist(pos, T.seats[i].pos) : i;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function sit(pid, ti, si) {
  var p = prec(pid), T = TABLES[ti];
  if (!T) return msg(pid, "そのテーブルはありません。", COL.warn);
  if (!T.ready) return msg(pid, T.name + " は準備中です。少し待ってください。", COL.dim);
  if (T.state === "play" || T.state === "result") return msg(pid, T.name + " は試合中です。近くで観戦できます（試合後に席が空きます）。", COL.warn);
  if (p.t === ti && (si == null || si === p.s)) return msg(pid, "すでに着席しています。「席を立つ」で離席できます。", COL.dim);
  if (typeof BG !== "undefined") BG.standUp(pid, "カード卓へ移動");
  if (typeof MONO !== "undefined") MONO.standUp(pid, "カード卓へ移動");
  if (typeof CATAN !== "undefined") CATAN.standUp(pid, "カード卓へ移動");
  if (typeof LIFE !== "undefined") LIFE.standUp(pid, "カード卓へ移動");
  if (p.t >= 0 && !leaveSeat(pid, false, true)) return;
  if (si == null || !T.seats[si] || !seatFree(T.seats[si])) si = nearestFreeSeat(T, posOf(pid));
  if (si < 0) return msg(pid, T.name + " は満席です。", COL.warn);
  var seat = T.seats[si];
  seat.pid = pid;
  p.t = ti; p.s = si;
  p.watch = ti; p.page = "vote";
  p.tab = "t"; p.sel = []; p.cursor = 0;
  p.ver++;
  if (CFG.render.teleportOnSit) setPos(pid, seat.pos[0], seat.pos[1], seat.pos[2]);
  click(pid, 0.5, 1);
  tableMsg(T, `${p.name} が着席しました（${si + 1}番席）。`, COL.accent);
  if (!T.owner || !PL[T.owner] || PL[T.owner].t !== T.i) setOwner(T, pid);
  markDirty(T);
}

// force: 切断時など確認なしで離席。quiet: メッセージ省略
function leaveSeat(pid, force, quiet) {
  var p = PL[pid];
  if (!p || p.t < 0) return true;
  var T = TABLES[p.t], M = T.match, pi = M ? playerIndex(M, pid) : -1;
  if (M && !M.over && pi >= 0 && !M.players[pi].out) {
    if (!force) {
      if (now() - p.forfeitAt > 5000) {
        p.forfeitAt = now(); p.leaveAsk = true;
        markDirty(T);
        msg(pid, "試合中です。5秒以内にもう一度「席を立つ」を押すと棄権します（CPUが代わりに打ちます）。", COL.warn);
        return false;
      }
    }
    replaceWithBot(M, pi);
  }
  var seat = T.seats[p.s];
  if (seat && seat.pid === pid) seat.pid = null;
  delete T.votes[pid];
  onOwnerLeave(T, pid);
  if (!quiet) tableMsg(T, p.name + " が離席しました。", COL.dim);
  p.t = -1; p.s = -1;
  p.sel = []; p.forfeitAt = 0; p.leaveAsk = false;
  p.ver++;
  clearHud(p);
  markDirty(T);
  return true;
}

/* ----- ロビーオーナーとテーブル設定 -----
 *   最初に座った人がオーナー。B メニューの「テーブル設定」で人数・持ち時間・ルールを変えられる。
 *   RULE_OPTS: [スコープ, キー, 表示名, 選択肢(数値の配列) または null(ON/OFF), 説明] */
var RULE_OPTS = [
  ["t", "fillTo", "人数（CPU を入れて最低この人数で遊ぶ）", [2, 3, 4, 5, 6], "人が足りないときは CPU が入ります。人がこれより多いときは全員で遊びます。"], ["t", "turnSec", "1ターンの持ち時間（秒）", [15, 20, 30, 45, 60], "時間を過ぎると自動で行動します。"],
  ["daifugo", "jokers", "大富豪: ジョーカーの枚数", [0, 1, 2], "ジョーカーは一番強いカード。ほかのカードと組み合わせて、どの数字の代わりにもなる。"], ["daifugo", "eightCut", "大富豪: 8切り", null, "8 を出すと場が流れ、出した人からまた始める。"],
  ["daifugo", "revolution", "大富豪: 革命", null, "同じ数字を4枚以上出すと強さが逆になる（3 が一番強く、2 が一番弱い）。もう一度起こすと元に戻る。"], ["daifugo", "jBack", "大富豪: 11バック", null, "J を出すと、場が流れるまで強さが逆になる。"],
  ["daifugo", "shibari", "大富豪: 縛り", null, "同じマークが2回続けて出ると、場が流れるまでそのマークしか出せない。"], ["daifugo", "spade3", "大富豪: スペ3返し", null, "ジョーカー1枚に対してだけ、スペードの3 で勝てる。勝つと場が流れる。"],
  ["daifugo", "fiveSkip", "大富豪: 5飛ばし", null, "5 を出すと、出した枚数だけ次の人を飛ばす。"],
  ["daifugo", "kaidan", "大富豪: 階段", null, "同じマークで数字が3枚以上続くカード（例: 4 5 6 のハート）をまとめて出せる。次の人は同じ枚数の、より強い階段しか出せない。"],
  ["daifugo", "sevenPass", "大富豪: 7渡し", null, "7 を出すと、出した枚数だけ自分のカードを選んで次の人に渡す。"], ["daifugo", "tenDiscard", "大富豪: 10捨て", null, "10 を出すと、出した枚数だけ自分のカードを選んで捨てる。"],
  ["daifugo", "nineReverse", "大富豪: 9リバース", null, "9 を出すと、順番が逆回りになる。"], ["daifugo", "sandstorm", "大富豪: 砂嵐", null, "3 を3枚出すと、3枚出しの場なら何にでも勝てて、場が流れる。"],
  ["daifugo", "foulFinish", "大富豪: 反則上がり", null, "最後の1手に ジョーカー・2（革命中は3）・8（8切りありのとき）・スペードの3（スペ3返しありのとき）を含めて上がると最下位になる。"],
  ["uno", "handSize", "UNO: 最初の手札の枚数", [5, 7, 10], "ゲーム開始時に配る枚数。"], ["uno", "drawUntil", "UNO: 出せるまで引く", null, "山札から引くとき、出せるカードが来るまで引き続ける。OFF なら1枚だけ引く。"],
  ["uno", "stack", "UNO: +2 / +4 の重ね", null, "+2 には +2、+4 には +4 を重ねて次の人に回せる。重ねられない人は合計の枚数を引く。"],
  ["uno", "unoPenalty", "UNO: UNO 宣言忘れの罰（枚）", [0, 2, 4], "残り1枚で UNO と言わなかったときに引く枚数。0 なら罰なし。"],
  ["uno", "playUntilOne", "UNO: 最後まで順位を決める", null, "ON なら1人上がっても続けて全員の順位を決める。OFF なら1人上がったら終わり。"],
  ["oldmaid", "tempo", "ババ抜き: 演出の速さ（1 ゆっくり / 2 ふつう / 3 はやい）", [1, 2, 3], "カードを引くときやめくるときの演出の長さを変える。"],
];
function tableOpt(T) {
  if (!T.opt) {
    T.opt = {fillTo: CFG.bots.fillTo, turnSec: CFG.timing.turnSec, games: {}};
    for (var k in CFG.games) { T.opt.games[k] = {}; for (var f in CFG.games[k]) T.opt.games[k][f] = CFG.games[k][f]; }
  }
  return T.opt;
}
function gameOpt(T, key) { return tableOpt(T).games[key]; }
function optGet(T, o) { return o[0] === "t" ? tableOpt(T)[o[1]] : gameOpt(T, o[0])[o[1]]; }
function optSet(T, o, v) { if (o[0] === "t") tableOpt(T)[o[1]] = v; else gameOpt(T, o[0])[o[1]] = v; }
function optText(v) { return v === true ? "ON" : v === false ? "OFF" : String(v); }
// 有効なローカルルールの短い一覧（投票メニュー用）
function ruleSummary(T, key) {
  var out = [];
  RULE_OPTS.forEach((o) => {
    if (o[0] !== key) return;
    var v = optGet(T, o);
    if (o[3] === null) { if (v) out.push(o[2].split(": ")[1]); } else out.push(o[2].split(": ")[1].replace("最初の手札の枚数", "手札") + " " + v);
  });
  return out.join(" / ");
}
function setOwner(T, pid) {
  T.owner = pid;
  if (pid) { tableMsg(T, prec(pid).name + " がロビーオーナーです。卓の上の「ルール設定」で人数やルールを変えられます。", COL.gold); refreshMenu(pid); }
  markDirty(T);
}
function onOwnerLeave(T, pid) {
  if (T.owner !== pid) return;
  var hs = seatedHumans(T).filter((h) => h !== pid);
  if (hs.length) setOwner(T, hs[0]);
  else {
    T.owner = null;
    T.opt = null; // 誰もいなくなったら設定を元に戻す
  }
}
function changeOpt(pid, idx, input) {
  var p = prec(pid), T = p.t >= 0 ? TABLES[p.t] : null, o = RULE_OPTS[idx];
  if (!T || !o) return;
  if (T.owner !== pid) return msg(pid, "設定を変えられるのはロビーオーナーだけです。", COL.warn);
  if (T.state === "play" || T.state === "result") return msg(pid, "試合中は設定を変えられません。次の試合から変更できます。", COL.warn);
  var v;
  if (o[3] === null) v = !optGet(T, o);
  else if (input !== undefined && input !== "" && input !== null) {
    v = Number(input);
    if (o[3].indexOf(v) < 0) return msg(pid, "その値は選べません。", COL.warn);
  } else v = o[3][(o[3].indexOf(optGet(T, o)) + 1) % o[3].length]; // 押すたびに次の値へ
  optSet(T, o, v);
  tableMsg(T, `設定変更: ${o[2]} を ${optText(v)} にしました。`, COL.accent);
  shopCall("sendOverShopInfo", [pid, [T2(o[2] + ": " + optText(v), COL.good, "15px", true)]]);
  markDirty(T);
  seatedHumans(T).forEach((h) => refreshMenu(h));
}
// オーナー: すぐに投票を始める / 締め切る
function ownerStart(pid) {
  var p = prec(pid), T = p.t >= 0 ? TABLES[p.t] : null;
  if (!T || T.owner !== pid) return msg(pid, "ロビーオーナーだけが使えます。", COL.warn);
  if (T.state === "idle") { T.nextVoteAt = 0; startVote(T); } else if (T.state === "vote") resolveVote(T); else msg(pid, "試合中です。", COL.dim);
}

function startVote(T) {
  T.state = "vote"; T.votes = {}; T.voteEnd = now() + CFG.timing.voteSec * 1000;
  var list = enabledGames().map((k, i) => i + 1 + " " + GAME_HANDLERS[k].name).join("   ");
  tableMsg(T, (meshUi() ? "卓の上のボタンをクリックして投票: " : CFG.menu.enabled ? "B キーでメニューを開いて投票: " : "Bキーで投票（押すたびにゲームが切り替わります）: ") + list, COL.accent);
  markDirty(T);
}
function enabledGames() {
  var out = [];
  for (var k in GAME_HANDLERS) if (CFG.games[k] && CFG.games[k].enabled) out.push(k);
  return out;
}
var GAME_ALIASES = { daifugo: "daifugo", tycoon: "daifugo", dfg: "daifugo", president: "daifugo", oldmaid: "oldmaid", babanuki: "oldmaid", om: "oldmaid", maid: "oldmaid", uno: "uno", doubt: "doubt", cheat: "doubt", bs: "doubt" };
// B キー: 押すたびに投票先を次のゲームへ切り替える
function nextVoteKey(cur) { var list = enabledGames(); var i = list.indexOf(cur); return list[(i + 1) % list.length]; }
function cycleVote(pid) { var p = PL[pid]; if (!p || p.t < 0) return msg(pid, "先にテーブルに着席してください。", COL.warn); castVote(pid, nextVoteKey(TABLES[p.t].votes[pid])); }
function castVote(pid, key) {
  var p = PL[pid];
  if (!p || p.t < 0) return msg(pid, "先にテーブルに着席してください。", COL.warn);
  var T = TABLES[p.t];
  if (T.state !== "vote") return msg(pid, "今は投票できません。", COL.dim);
  var list = enabledGames();
  if (/^[0-9]$/.test(key)) key = list[Number(key) - 1]; else key = GAME_ALIASES[String(key).toLowerCase()];
  if (!key || list.indexOf(key) < 0) return msg(pid, `不明なゲームです。1〜${list.length} で指定してください。`, COL.warn);
  T.votes[pid] = key;
  T.lastVoteAt = now();
  click(pid, 0.4, 1.2);
  tableMsg(T, `${p.name} → ${GAME_HANDLERS[key].name} に投票`, COL.dim);
  markDirty(T);
}
/* ----- B キーのメニュー（Bloxd のショップ画面） -----
 *   カテゴリ: vote（ゲーム投票） / stats（成績） / help（遊び方）
 *   項目はプレイヤーごと（createShopItemForPlayer）。変化した時だけ作り直す。 */
var MENU_CATS = [["vote", "ゲーム投票", 30], ["rules_daifugo", "大富豪のルール", 28], ["rules_uno", "UNO のルール", 27], ["settings", "テーブル設定", 25], ["stats", "あなたの成績", 20], ["help", "遊び方", 10], ["lang", "言語 / Language", 5]];
function shopCall(fn, args) {
  if (typeof api[fn] !== "function") return false;
  try { api[fn].apply(api, args.map((a, i) => i ? trFor(args[0], a) : a)); return true; } catch (e) { logErr("shop:" + fn, e); return false; }
}
function T2(str, color, size, bold) { return S(str, color, bold, size); }
function voteBar(T) { var total = CFG.timing.voteSec * 1000; return {type: "ProgressBar", progress: clamp((T.voteEnd - now()) / total, 0, 1), colours: [COL.gold, COL.warn], backgroundColour: "rgba(255,255,255,0.15)"}; }
function menuItems(pid) {
  var C = COL, MN = CFG.menu, p = prec(pid), T = p.t >= 0 ? TABLES[p.t] : null, voting = T && T.state === "vote", cnt = {};
  if (voting) for (var v in T.votes) cnt[T.votes[v]] = (cnt[T.votes[v]] || 0) + 1;
  var items = [];
  enabledGames().forEach((k, i) => {
    var H = GAME_HANDLERS[k], mine = voting && T.votes[pid] === k, bl = MN.blurb[k] || ["", ""], rs = T ? ruleSummary(T, k) : "", desc = [T2(bl[0] + "\n", C.text, "13px"), T2(bl[1] + "\n", C.dim, "12px")];
    if (rs) desc.push(T2(`ルール: ${rs}\n`, C.accent, "12px"));
    if (RULE_OPTS.some((o) => o[0] === k)) desc.push(T2("ルールは卓の上の「ルール設定」でも変更（オーナー）\n", C.dim, "11px"));
    if (voting) desc.push(T2(`現在 ${cnt[k] || 0} 票 / ${seatedHumans(T).length} 人`, mine ? C.good : C.gold, "13px", true)); else desc.push(T2(T ? "投票の時間ではありません" : "着席すると投票できます", C.warn, "12px"));
    items.push([
      "vote",
      "g_" + k,
      {
        image: MN.images[k] || "Book", customTitle: [T2(i + 1 + ". " + H.name, mine ? C.good : C.gold, "16px", true)],
        description: desc, buyButtonText: mine ? [T2("投票中", C.good, null, true)] : voting ? "投票する" : "受付外",
        canBuy: !!voting && !mine, isSelected: mine, amount: voting ? cnt[k] || 0 : 0, onBoughtMessage: H.name + " に投票しました",
        sortPriority: 100 - i,
      },
    ]);
  });
  var own = T && T.owner === pid, canSet = own && (T.state === "idle" || T.state === "vote");
  if (T) {
    var ownerName = T.owner && PL[T.owner] ? PL[T.owner].name : "なし";
    items.push([
      "settings",
      "start",
      {
        image: "Block of Gold",
        customTitle: [T2(T.state === "vote" ? "投票を締め切って開始" : "すぐに投票を始める", C.gold, "15px", true)],
        description: [T2(`オーナー: ${ownerName}\n`, own ? C.good : C.dim, "13px", true), T2("オーナーだけが使えます。待たずに始めたいときに押してください。", C.text, "12px")],
        buyButtonText: own ? "開始" : "オーナーのみ", canBuy: !!own && (T.state === "idle" || T.state === "vote"), sortPriority: 200,
      },
    ]);
    // ルールは投票と同じく、押すだけで切り替わる（ON/OFF、または次の値へ）
    RULE_OPTS.forEach((o, i) => {
      var v = optGet(T, o), on = v !== false, nextV = o[3] === null ? !v : o[3][(o[3].indexOf(v) + 1) % o[3].length], title = o[2].indexOf(": ") > 0 ? o[2].split(": ")[1] : o[2];
      items.push([
        o[0] === "t" ? "settings" : "rules_" + o[0],
        "o" + i,
        {
          image: o[0] === "uno" ? (on ? "Red Concrete" : "Black Concrete") : o[0] === "daifugo" ? (on ? "Block of Gold" : "Stone") : "Maple Wood Planks",
          customTitle: [T2(title, on ? C.text : C.dim, "15px", true), T2("  " + optText(v), on ? C.good : C.dim, "15px", true)],
          description: [T2(o[4], C.text, "12px")],
          buyButtonText: !own ? "オーナーのみ" : o[3] === null ? (v ? "OFF にする" : "ON にする") : optText(nextV) + " にする",
          canBuy: !!canSet, isSelected: o[3] === null && !!v, sortPriority: 150 - i,
        },
      ]);
    });
  }
  var g = dbGet(pid, "games"), w = dbGet(pid, "wins");
  items.push([
    "stats",
    "total",
    {
      image: "Gold Coin", customTitle: [T2("コイン " + dbGet(pid, "coins"), C.gold, "16px", true)],
      description: [T2(`試合数 ${g}   勝利数 ${w}\n`, C.text, "13px"), T2(`勝率 ${g ? Math.round((w / g) * 100) : 0}%`, C.accent, "13px", true)],
      buyButtonText: "記録", canBuy: false, sortPriority: 100,
    },
  ]);
  enabledGames().forEach((k, i) => {
    var pl = dbGet(pid, "plays_" + k), wn = dbGet(pid, "wins_" + k);
    items.push(["stats", "s_" + k, {image: MN.images[k] || "Book", customTitle: [T2(GAME_HANDLERS[k].name, C.text, "15px", true)], description: [T2(`${wn} 勝 / ${pl} 試合`, pl ? C.good : C.dim, "13px")], buyButtonText: "記録", canBuy: false, sortPriority: 90 - i}]);
  });
  [
    ["着席 / 離席", "席の四角い目印か卓をクリックで座る。「席を立つ」をクリックで離席。", "Maple Wood Planks"], ["投票", `座ると卓の上にゲームのボタンが出るので、遊びたいゲームをクリック。${CFG.timing.voteSec}秒で締め切り。`, "Book"],
    ["カードを出す", "UNO はカードをクリックで出す。大富豪とダウトはカードをクリックで選び、「出す」をクリック。", "Red Concrete"], ["時間切れ", "持ち時間を過ぎると自動で行動します。3回続くと放置あつかい。", "Moonstone"],
    ["ロビーオーナー", "最初に座った人がオーナー。卓の上の「ルール設定」で人数・持ち時間・ルールを変えたり、「すぐ開始」で始められる。", "Block of Gold"],
    ["UNO の山札", "卓の上の黒い山札か「引く」をクリックで引く。引いたカードを出さないなら「パス」をクリック。", "Red Concrete"],
  ].forEach((h, i) => items.push(["help", "h" + i, {image: h[2], customTitle: [T2(h[0], C.accent, "15px", true)], description: [T2(h[1], C.text, "13px")], buyButtonText: "OK", canBuy: false, sortPriority: 50 - i}]));
  items.push(["lang", "lang", {image: "Book", customTitle: [T2("言語 / Language", C.gold, "16px", true)], description: [T2("表示する言葉を切り替えます。メニュー・名札・案内がすべて変わります。", C.text, "13px")], buyButtonText: isEn(pid) ? "日本語にする" : "English（英語）", canBuy: true, sortPriority: 10}]);
  return items;
}
function refreshMenu(pid, force) {
  if (!CFG.menu.enabled) return;
  var p = prec(pid), items = menuItems(pid), key = JSON.stringify(items);
  if (!force && key === p.menuKey) return;
  p.menuKey = key;
  if (!p.menuCats) { p.menuCats = true; MENU_CATS.forEach((c) => shopCall("configureShopCategoryForPlayer", [pid, c[0], {customTitle: c[1], sortPriority: c[2]}])); }
  items.forEach((it) => shopCall("createShopItemForPlayer", [pid, it[0], it[1], it[2]]));
}
function openMenu(pid) {
  var p = prec(pid);
  if (!CFG.menu.enabled || typeof api.openShop !== "function") return cycleVote(pid); // ショップが使えない時は従来の切替投票
  refreshMenu(pid, true);
  var T = p.t >= 0 ? TABLES[p.t] : null;
  // toggle は使わない: B は標準のショップキーなので、同時に押すと開いてすぐ閉じる
  shopCall("openShop", [pid, false, T && T.state === "vote" ? "vote" : T && T.owner === pid ? "settings" : "stats"]);
  click(pid, 0.4, 1);
}
// G キー: 画面右にリーダーボードを出す（もう一度 G で閉じる。一定時間で自動的に閉じる）
function openRanking(pid) {
  var p = prec(pid);
  p.lbUntil = p.lbUntil ? 0 : now() + CFG.rank.panelSec * 1000;
  if (p.t >= 0) markDirty(TABLES[p.t]);
  updateUi(p);
  click(pid, 0.4, 1.2);
}
function lbHud(p) {
  var C = COL, RK = CFG.rank.tiers, out = [S(p.t >= 0 && meshUi() ? "リーダーボード\n" : "リーダーボード（G で閉じる）\n", C.gold, true, "16px")], add = (a, b, c, d) => out.push(S(a, b, c, d));
  var gm = dbGet(p.pid, "games"), wn = dbGet(p.pid, "wins");
  add(`コイン ${dbGet(p.pid, "coins")}   ${gm} 試合 ${wn} 勝（勝率 ${gm ? Math.round((wn / gm) * 100) : 0}%）\n`, C.text);
  ["card", "board"].forEach((cat) => {
    var K = RANK_CATS[cat], my = dbGet(p.pid, K.rp);
    add(`\n${K.name} ランク\n`, C.accent, true, "14px");
    out.push(S("あなた: ", C.text, true), S(`${tierLabel(my)}  ${my} RP`, RK[tierOf(my)][2], true));
    var nx = nextSub(my);
    add(nx ? `（次の ${nx[0]} まで ${nx[1] - my}）\n` : "（最高ランク）\n", C.dim, false, "11px");
    var list = boardLoad(cat).slice(0, CFG.rank.panelRows);
    if (!list.length) add("  まだ記録がありません\n", C.dim);
    list.forEach((e, i) => { add((i + 1 < 10 ? " " : "") + (i + 1) + ". ", i < 3 ? C.gold : C.dim, true); add(e.n + "  ", C.text); add(`${tierLabel(e.rp)} ${e.rp}\n`, RK[tierOf(e.rp)][2], true); });
  });
  return out;
}
function onShopBuy(pid, cat, item, input) {
  if (cat === "settings" || String(cat).indexOf("rules_") === 0) {
    if (item === "start") ownerStart(pid); else if (/^o[0-9]+$/.test(item)) changeOpt(pid, Number(item.slice(1)), input);
    return refreshMenu(pid);
  }
  if (cat === "lang") return setLang(pid, !isEn(pid));
  if (cat !== "vote" || String(item).indexOf("g_") !== 0) return;
  castVote(pid, String(item).slice(2));
  var p = prec(pid);
  if (p.t >= 0 && TABLES[p.t].votes[pid]) shopCall("sendOverShopInfo", [pid, [T2(GAME_HANDLERS[TABLES[p.t].votes[pid]].name + " に投票しました", COL.good, "16px", true)]]);
  refreshMenu(pid);
}

function resolveVote(T) {
  var counts = {}, best = 0, cands = [], humans = seatedHumans(T);
  for (var q of humans) { var k = T.votes[q]; if (k) counts[k] = (counts[k] || 0) + 1; }
  for (var g in counts) {
    if (counts[g] > best) { best = counts[g]; cands = [g]; } else if (counts[g] === best) cands.push(g);
  }
  if (!cands.length) cands = enabledGames();
  if (!cands.length) return;
  startMatch(T, pickOne(cands));
}

/* ==== [7] MATCH ENGINE
 *   M = { key, H, T, players[], turn, dir, phase, hold, deadline, botAt, seq,
 *         places[], d{}, log[], over }
 *   player = { si, pid|null, name, bot, hand[], out, place, tmo, auto } */
function playerIndex(M, pid) {
  for (var i = 0; i < M.players.length; i++) if (M.players[i].pid === pid) return i;
  return -1;
}
function activeCount(M) {
  var n = 0;
  for (var q of M.players) if (!q.out) n++;
  return n;
}
function nextActive(M, from, dir) {
  var n = M.players.length;
  dir = dir || 1;
  for (var k = 1; k <= n; k++) { var j = (((from + dir * k) % n) + n) % n; if (!M.players[j].out) return j; }
  return -1;
}
function resetTimers(M) { M.deadline = now() + (M.turnSec || CFG.timing.turnSec) * 1000; var b = CFG.bots.thinkMs; M.botAt = now() + rnd(b[0], b[1]); markDirty(M.T); }
function setTurn(M, pi) {
  if (pi < 0) return endMatch(M, true);
  M.turn = pi; M.phase = "turn"; M.hold = false;
  M.seq++;
  resetTimers(M);
  var p = M.players[pi];
  if (p.pid && !p.auto) click(p.pid, 0.6, 0.9);
}
function setPhase(M, ph) { M.phase = ph; M.seq++; resetTimers(M); }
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
  addLog(M, `${p.name} が ${p.place}位で上がり！`, true, COL.good);
  if (p.pid) sound(p.pid, "levelup", 0.5, 1);
}

function startMatch(T, key) {
  var H = GAME_HANDLERS[key], g = CFG.games[key], humans = seatedHumans(T), minP = g.minPlayers || 2, TO = tableOpt(T), target = Math.min(T.seats.length, Math.max(minP, CFG.bots.enabled ? TO.fillTo || 0 : 0));
  if (humans.length >= target) target = humans.length;
  if (target < minP || (!CFG.bots.enabled && humans.length < minP)) { tableMsg(T, `${H.name} は ${minP} 人必要です。`, COL.warn); T.state = "idle"; T.nextVoteAt = now() + CFG.timing.restartSec * 1000; return; }
  var botsNeeded = target - humans.length, players = [], botNo = 0;
  for (var si = 0; si < T.seats.length; si++) {
    var seat = T.seats[si];
    if (seat.pid) players.push({si, pid: seat.pid, name: prec(seat.pid).name, bot: false, hand: [], out: false, place: 0, tmo: 0, auto: false}); else if (botsNeeded > 0) {
      botsNeeded--;
      var nm = CFG.bots.names[botNo++ % CFG.bots.names.length];
      seat.bot = nm;
      players.push({si, pid: null, name: nm, bot: true, hand: [], out: false, place: 0, tmo: 0, auto: false});
    }
  }
  var M = { key, H, T, players, turn: -1, dir: 1, phase: "turn", hold: false, deadline: 0, botAt: 0, seq: 0, places: [], d: {}, log: [], over: false, opt: gameOpt(T, key), turnSec: TO.turnSec || CFG.timing.turnSec };
  T.match = M; T.state = "play";
  T.votes = {}; T.results = null; T.errs = 0;
  for (var q of humans) {
    var p = prec(q);
    p.sel = []; p.cursor = 0; p.pickCur = 0;
    p.ver++;
  }
  tableMsg(T, `${H.name} 開始！（${players.length}人）${H.howto}`, COL.accent);
  tableSound(T, "levelup", 0.4, 1.3);
  H.setup(M);
  markDirty(T);
}

function replaceWithBot(M, pi) {
  var p = M.players[pi], oldName = p.name;
  p.pid = null; p.bot = true;
  p.auto = false; p.name = `CPU（${oldName}）`;
  M.T.seats[p.si].bot = p.name;
  killSeatHand(M.T, p.si);
  addLog(M, oldName + " が退出しました。CPUが引き継ぎます。", true, COL.dim);
}

// restByCards: 未上がりのプレイヤーを手札の少ない順に順位付け
function endMatch(M, restByCards) {
  if (M.over) return;
  M.over = true; M.hold = true;
  var rest = [];
  for (var i = 0; i < M.players.length; i++) if (!M.players[i].out) rest.push(i);
  if (restByCards) rest.sort((a, b) => M.players[a].hand.length - M.players[b].hand.length);
  // 反則上がりの人は最下位（先に反則した人ほど下）
  var fouls = (M.d && M.d.fouls) || [];
  for (var f = fouls.length - 1; f >= 0; f--) rest.push(fouls[f]);
  for (var q of rest) { M.places.push(q); M.players[q].place = M.places.length; M.players[q].out = true; }
  var n = M.players.length, lines = M.places.map((pi, idx) => { var p = M.players[pi]; return `${idx + 1}位 ${p.name}（${M.H.title(M, idx + 1, n)}）`; });
  M.T.results = lines;
  tableMsg(M.T, `結果 - ${M.H.name}:  ${lines.join("   ")}`, COL.gold);
  awardResults(M);
  M.T.state = "result";
  M.T.resultEnd = now() + CFG.timing.resultSec * 1000;
  markDirty(M.T);
}

/* ----- ランク（木・石・鉄・金・ダイヤ） ----- */
function tierOf(rp) {
  var t = CFG.rank.tiers, i = 0;
  for (var k = 0; k < t.length; k++) if (rp >= t[k][1]) i = k;
  return i;
}
// 各ランクを Ⅲ → Ⅱ → Ⅰ の 3 段に分ける。最上位は 1 つ下のランクと同じ幅で区切る
var SUB_TXT = ["Ⅲ", "Ⅱ", "Ⅰ"];
function tierRange(t) { var T = CFG.rank.tiers, lo = T[t][1], hi = T[t + 1] ? T[t + 1][1] : lo + (t > 0 ? lo - T[t - 1][1] : 300); return [lo, hi]; }
function subOf(rp) { var r = tierRange(tierOf(rp)); return Math.min(2, Math.floor(((rp - r[0]) * 3) / (r[1] - r[0]))); }
function tierLabel(rp) { return CFG.rank.tiers[tierOf(rp)][0] + SUB_TXT[subOf(rp)]; }
function tierName(rp) { return tierLabel(rp); }
// 次の段の [表示名, 必要 RP]（最上位の Ⅰ なら null）
function nextSub(rp) {
  var t = tierOf(rp), sb = subOf(rp), r = tierRange(t);
  if (sb < 2) { var need = r[0] + Math.ceil(((sb + 1) * (r[1] - r[0])) / 3); return [CFG.rank.tiers[t][0] + SUB_TXT[sb + 1], need]; }
  var T = CFG.rank.tiers;
  return T[t + 1] ? [T[t + 1][0] + SUB_TXT[0], T[t + 1][1]] : null;
}
// ランクの種類: カードゲームとボードゲームで RP とリーダーボードを分ける
var RANK_CATS = { card: {name: "カードゲーム", rp: "rp", board: "board", wins: ["wins"], games: ["games"]}, board: {name: "ボードゲーム", rp: "bg_rp", board: "bgboard", wins: ["bg_win"], games: ["bg_win", "bg_lose", "bg_draw"]} };
var LB_VER = 0;
function rpDelta(rp, idx, n) {
  var K = CFG.rank, ti = tierOf(rp);
  var sc = n > 1 ? (n - 1 - idx) / (n - 1) : 1; // 1位=1, 最下位=0
  var raw = K.lose + (K.win - K.lose) * sc;
  return Math.round(raw * (raw >= 0 ? K.gainMul[ti] : K.loseMul[ti]));
}
// ロビーの DB にリーダーボード（上位）を保存する
function boardLoad(cat) {
  var key = RANK_CATS[cat || "card"].board;
  try { var v = api.getLobbyDbValue(CFG.rewards.dbPrefix + key), a = v ? JSON.parse(String(v)) : []; return Array.isArray(a) ? a : []; } catch (e) { return MEMDB["_" + key] || []; }
}
function boardSave(cat, list) {
  var key = RANK_CATS[cat].board;
  LB_VER++;
  try { api.setLobbyDbValue(CFG.rewards.dbPrefix + key, JSON.stringify(list)); } catch (e) { MEMDB["_" + key] = list; }
}
function sumDb(pid, keys) { return keys.reduce((a, k) => a + dbGet(pid, k), 0); }
function playerKey(pid) {
  try { var id = api.getPlayerDbId(pid); if (id) return String(id); } catch (e) {}
  return "n:" + prec(pid).name;
}
function boardUpdate(pid, rp, cat) {
  cat = cat || "card";
  var K = RANK_CATS[cat], key = playerKey(pid), list = boardLoad(cat).filter((e) => e.k !== key);
  list.push({k: key, n: prec(pid).name, rp, w: sumDb(pid, K.wins), g: sumDb(pid, K.games)});
  list.sort((a, b) => b.rp - a.rp);
  boardSave(cat, list.slice(0, CFG.rank.boardSize));
}
function rankVals(pid) { var rp = dbGet(pid, "rp"); return {rank: tierLabel(rp), rp, bgrank: tierLabel(dbGet(pid, "bg_rp"))}; }
// Bloxd 標準のリーダーボード（Tab）にもランクを出す
function showRankTag(pid) {
  if (!CFG.rank.enabled) return;
  var t = CFG.rank.tiers[tierOf(dbGet(pid, "rp"))];
  setOpt(pid, "lobbyLeaderboardInfo", { name: {displayName: "名前", sortPriority: 0}, rank: {displayName: "カード", sortPriority: 1}, rp: {displayName: "カードRP", sortPriority: 2}, bgrank: {displayName: "ボード", sortPriority: 3} });
  try {
    var vals = rankVals(pid);
    api.setTargetedPlayerSettingForEveryone(pid, "lobbyLeaderboardValues", vals, true);
    playerIds().forEach((q) => { if (isEn(q)) sendOne(q, pid, "lobbyLeaderboardValues", trAll(vals)); });
    api.setTargetedPlayerSettingForEveryone(pid, "colorInLobbyLeaderboard", t[2], true);
  } catch (e) {}
}
function awardRank(M, p, idx) { rankAward(p.pid, "card", idx, M.players.length, (text, col) => { tableMsg(M.T, text, col); }); }
// 順位 idx（0 が 1 位）/ n 人で RP を増減し、リーダーボードを更新する
function rankAward(pid, cat, idx, n, announce) {
  if (!CFG.rank.enabled) return;
  var K = RANK_CATS[cat], rp = dbGet(pid, K.rp), nrp = Math.max(0, rp + rpDelta(rp, idx, n));
  dbAdd(pid, K.rp, nrp - rp);
  var a = tierOf(rp) * 3 + subOf(rp), b = tierOf(nrp) * 3 + subOf(nrp), col = CFG.rank.tiers[tierOf(nrp)][2];
  msg(pid, `${K.name} ランク: ${tierLabel(nrp)}  ${nrp} RP（${nrp - rp >= 0 ? "+" : ""}${nrp - rp}）`, col);
  if (b > a) { if (announce) announce(`${prec(pid).name} が${K.name}で ${tierLabel(nrp)} に昇格しました！`, col); sound(pid, "levelup", 0.7, 1.2); } else if (b < a) msg(pid, `${K.name}で ${tierLabel(nrp)} に降格しました。`, COL.warn);
  boardUpdate(pid, nrp, cat);
  showRankTag(pid);
}

function awardResults(M) {
  var R = CFG.rewards;
  M.places.forEach((pi, idx) => {
    var p = M.players[pi];
    if (p.bot || !p.pid || !online(p.pid)) return;
    var coins = (R.coinsForPlaying || 0) + (R.coinsPerPlace[idx] || 0);
    dbAdd(p.pid, "games", 1);
    dbAdd(p.pid, "plays_" + M.key, 1);
    if (idx === 0) { dbAdd(p.pid, "wins", 1); dbAdd(p.pid, "wins_" + M.key, 1); }
    var total = dbAdd(p.pid, "coins", coins);
    msg(p.pid, `+${coins} コイン（合計 ${total}）`, COL.gold);
    awardRank(M, p, idx);
  });
}

function closeMatch(T) {
  // AFK のまま試合を終えたプレイヤーは席を空ける（卓の占有を防ぐ）
  var old = T.match;
  if (old) old.players.forEach((pl) => { if (pl.pid && pl.auto && PL[pl.pid] && PL[pl.pid].t === T.i) { msg(pl.pid, "放置状態だったため離席しました。", COL.dim); leaveSeat(pl.pid, true, true); } });
  clearTableView(T);
  for (var q of T.seats) q.bot = null;
  T.match = null; T.results = null; T.state = "idle";
  T.nextVoteAt = now() + CFG.timing.restartSec * 1000;
  var hs = seatedHumans(T);
  for (var it of hs) {
    var p = prec(it);
    p.sel = []; p.cursor = 0; p.page = "vote";
    p.ver++;
  }
  markDirty(T);
}
function abortMatch(T, reason) {
  if (reason) tableMsg(T, reason, COL.warn);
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
  msg(p.pid, "時間切れ - 自動で行動しました。", COL.warn);
  M.H.timeout(M, M.turn);
  if (!M.over && M.seq === seq) setTurn(M, nextActive(M, M.turn, M.dir));
  if (p.tmo >= CFG.timing.afkTimeouts && !p.auto) { p.auto = true; addLog(M, p.name + " は放置中のため CPU が代打ちします。", true, COL.dim); msg(p.pid, "放置状態です。卓の上のカードかボタンをクリックすると操作に戻れます。", COL.warn); }
}

function tickTable(T, t) {
  if (!T.ready) {
    if (t >= T.buildTry) { T.buildTry = t + 1000; try { buildTable(T); } catch (e) { logErr("build" + T.i, e); } }
    return;
  }
  var humans = seatedHumans(T);
  if (T.state === "idle") { if (humans.length && t >= T.nextVoteAt) startVote(T); } else if (T.state === "vote") {
    if (!humans.length) { T.state = "idle"; T.votes = {}; markDirty(T); return; }
    var all = true;
    for (var q of humans) if (!T.votes[q]) all = false;
    // 全員投票済みでも、最後の切り替えから voteSettleSec 秒は待つ（B で選び直せるように）
    if ((all && t - (T.lastVoteAt || 0) >= CFG.timing.voteSettleSec * 1000) || t >= T.voteEnd) resolveVote(T);
  } else if (T.state === "play") {
    var M = T.match;
    if (!M) { T.state = "idle"; return; }
    var anyHuman = false;
    for (var it of M.players) { var hp = it.pid; if (hp && PL[hp] && PL[hp].t === T.i) anyHuman = true; }
    if (!anyHuman) return abortMatch(T, "プレイヤーが全員退出したため試合を終了しました。");
    tickMatch(M, t);
  } else if (T.state === "result") { if (t >= T.resultEnd) closeMatch(T); }
}

// ゲーム操作の共通入口（人間・Bot 共通）
function doAction(pid, a) {
  var p = PL[pid];
  if (!p || p.t < 0) return msg(pid, "先にテーブルに着席してください。", COL.warn);
  var T = TABLES[p.t], M = T.match;
  if (!M || M.over) return;
  var pi = playerIndex(M, pid);
  if (pi < 0) return;
  var pl = M.players[pi];
  if (pl.out) return msg(pid, "もう上がっています。観戦してお待ちください。", COL.dim);
  wakeUp(M, pi);
  var r;
  try { r = M.H.act(M, pi, a); } catch (e) { logErr("act:" + M.key, e); r = "エラーが発生しました。"; }
  if (r === true) { pl.tmo = 0; pruneSel(p, pl.hand); p.ver++; markDirty(T); } else if (typeof r === "string") { msg(pid, r, COL.warn); click(pid, 0.3, 0.6); }
}
// 放置で CPU が代打ちしている人が何か操作したら、すぐ本人の操作に戻す
function wakeUp(M, pi) {
  var pl = M.players[pi];
  if (!pl.auto) return;
  pl.auto = false; pl.tmo = 0;
  if (M.turn === pi) resetTimers(M);
  msg(pl.pid, "おかえりなさい。操作に戻りました。", COL.good);
}
function pruneSel(p, hand) {
  p.sel = p.sel.filter((id) => {
    for (var q of hand) if (q.id === id) return true;
    return false;
  });
  p.cursor = clamp(p.cursor, 0, Math.max(0, hand.length - 1));
}

/* ==== [8] GAME_HANDLERS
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
 *   新しいゲームはこの形のオブジェクトを GAME_HANDLERS に追加するだけでよい。 */
function btn(id, icon, key, desc) { return {id, icon, keycode: key, description: desc}; }
function S(str, color, bold, size) {
  var st = {color: color || COL.text};
  if (bold) st.fontWeight = "700";
  if (size) st.fontSize = size;
  return {str, style: st};
}
var NAV_BTNS = [btn("left", "arrow-left", "ArrowLeft", "左へ"), btn("right", "arrow-right", "ArrowRight", "右へ")];
var SEL_BTN = btn("sel", "arrow-up", "ArrowUp", "カードを選択/解除");

/* ---------- (1) 大富豪 Daifugo ---------- */
function dfgStr(c) {
  if (isJoker(c)) return 99;
  return c.r >= 3 ? c.r : c.r + 13; // 3..K=3..13, A=14, 2=15
}
function dfgSort(hand) { var so = {S: 0, H: 1, D: 2, C: 3, X: 4}; hand.sort((a, b) => dfgStr(a) - dfgStr(b) || so[a.s] - so[b.s]); }
function dfgCombo(cards, kaidan) {
  if (!cards.length || cards.length > 13) return null;
  var nj = cards.filter((c) => !isJoker(c));
  if (!nj.length) return cards.length <= 6 ? {n: cards.length, str: 99, has8: false} : null;
  var same = true;
  for (var i = 1; i < nj.length; i++) if (nj[i].r !== nj[0].r) same = false;
  if (same && cards.length <= 6) return {n: cards.length, str: dfgStr(nj[0]), has8: nj[0].r === 8, r: nj[0].r};
  // 階段: 同じマークで数字が3枚以上続く（ジョーカーで穴埋めできる）
  if (!kaidan || cards.length < 3) return null;
  var st = nj.map((c) => { if (c.s !== nj[0].s) return -1; return dfgStr(c); }).sort((a, b) => a - b);
  if (st[0] < 0) return null;
  for (var k = 1; k < st.length; k++) if (st[k] === st[k - 1]) return null;
  var lo = st[0], gaps = st[st.length - 1] - lo + 1 - st.length, jk = cards.length - nj.length;
  if (gaps > jk) return null;
  var hi = lo + cards.length - 1;
  if (hi > 15) lo -= hi - 15; // 余ったジョーカーは下に付ける
  return {n: cards.length, str: lo, seq: true, has8: lo <= 8 && lo + cards.length - 1 >= 8};
}
// 強さが逆転しているか（革命 と 11バック の組み合わせ）
function dfgRev(M) { return !!M.d.rev !== !!M.d.jb; }
// 出したカードのマーク（ジョーカー以外）を並べた文字列。縛りの判定に使う
function dfgSuits(cards) { return cards.filter((c) => !isJoker(c)).map((c) => c.s).sort().join(""); }
function dfgSuitOk(M, cards) {
  var lock = M.d.lock;
  if (!lock || !M.d.field) return true;
  var su = dfgSuits(cards);
  for (var q of su) if (lock.indexOf(q) < 0) return false;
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
function dfgIsControl(M, c) { return isJoker(c) || dfgIdx(M, c) >= 12; }
// 自分から見て、まだ見えていないカード（相手の手札にあり得るカード）の数字ごとの枚数
function dfgUnseen(M, pi) {
  var cnt = {}, jk = M.opt.jokers || 0;
  for (var r = 1; r <= 13; r++) cnt[r] = 4;
  var seen = (M.d.played || []).concat(M.players[pi].hand);
  seen.forEach((c) => { if (isJoker(c)) jk--; else cnt[c.r]--; });
  cnt.jk = Math.max(0, jk);
  return cnt;
}
// この手（同じ数字 n 枚）に勝てる手が、相手側に残っている可能性があるか
function dfgCanBeBeaten(M, pi, combo) {
  if (combo.seq) return true; // 階段は判定が難しいので慎重に
  if (M.opt.eightCut && combo.has8) return false;
  var un = dfgUnseen(M, pi);
  if (combo.str === 99) return M.opt.spade3 && combo.n === 1 && un[3] > 0 && !M.players[pi].hand.some((c) => c.s === "S" && c.r === 3);
  for (var r = 1; r <= 13; r++) { var st = r >= 3 ? r : r + 13, stronger = dfgRev(M) ? st < combo.str : st > combo.str; if (stronger && un[r] + un.jk >= combo.n) return true; }
  return un.jk >= combo.n && combo.n > 0;
}
// 今の場に出せるカード { id: true }。親のときは null = 全部出せる
function dfgPlayable(M, pi) {
  if (!M.d.field || M.phase === "give") return null;
  var hand = M.players[pi].hand, ok = {}, n = M.d.field.n, jk = hand.filter(isJoker), test = (cards) => { var k = dfgCombo(cards, M.opt.kaidan); return !!k && dfgBeats(M, k, cards) && dfgSuitOk(M, cards); };
  dfgMoves(M, pi).forEach((mv) => { if (test(mv)) mv.forEach((c) => { ok[c.id] = true; }); });
  // 同じ数字が場の枚数より多いときは、どれを使ってもよい
  if (!M.d.field.seq) hand.forEach((c) => {
    if (ok[c.id] || isJoker(c)) return;
    var mate = hand.filter((q) => q !== c && !isJoker(q) && q.r === c.r && dfgSuitOk(M, [q])), set = [c].concat(mate, jk).slice(0, n);
    if (set.length === n && test(set)) ok[c.id] = true;
  });
  return ok;
}
function dfgMoves(M, pi) {
  var p = M.players[pi], hand = p.hand, out = [], jokers = hand.filter(isJoker), groups = dfgGroups(hand), maxN = 6;
  groups.forEach((gr) => {
    for (var k = 1; k <= Math.min(gr.cards.length, maxN); k++) { out.push(gr.cards.slice(0, k)); for (var j = 1; j <= jokers.length && k + j <= maxN; j++) out.push(gr.cards.slice(0, k).concat(jokers.slice(0, j))); }
  });
  for (var j2 = 1; j2 <= jokers.length; j2++) out.push(jokers.slice(0, j2));
  if (M.opt.kaidan) {
    ["S", "H", "D", "C"].forEach((su) => {
      var cs = hand.filter((c) => c.s === su).sort((a, b) => dfgStr(a) - dfgStr(b));
      for (var i = 0; i < cs.length; i++) {
        var run = [cs[i]];
        for (var k2 = i + 1; k2 < cs.length && dfgStr(cs[k2]) === dfgStr(run[run.length - 1]) + 1; k2++) { run.push(cs[k2]); if (run.length >= 3) out.push(run.slice()); }
        // ジョーカーで1か所の穴を埋めた階段（例: 4 _ 6 + ジョーカー）
        if (jokers.length) {
          var jr = [cs[i]], used = false;
          for (var k3 = i + 1; k3 < cs.length; k3++) {
            var gap = dfgStr(cs[k3]) - dfgStr(jr[jr.length - 1]);
            if (gap === 1) jr.push(cs[k3]);
            else if (gap === 2 && !used) { used = true; jr.push(jokers[0], cs[k3]); } else break;
            if (used && jr.length >= 3) out.push(jr.slice());
          }
        }
      }
    });
  }
  // 縛りでマークが合わない場合、同じ数字の別のマークで作り直す
  if (M.d.lock && M.d.field) groups.forEach((gr) => { var ok = gr.cards.filter((c) => M.d.lock.indexOf(c.s) >= 0); if (ok.length && ok.length < gr.cards.length) out.push(ok.slice(0, M.d.field.n)); });
  return out.filter((cards) => { var combo = dfgCombo(cards, M.opt.kaidan); return combo && dfgBeats(M, combo, cards) && dfgSuitOk(M, cards); });
}
function dfgBotMove(M, pi) {
  var p = M.players[pi], hand = p.hand, f = M.d.field, g = M.opt, moves = dfgMoves(M, pi);
  if (!moves.length) return null;
  var minOpp = 99;
  M.players.forEach((q, qi) => { if (qi !== pi && !q.out) minOpp = Math.min(minOpp, q.hand.length); });
  var danger = minOpp <= 2, groupsNow = dfgGroups(hand), rankCount = {};
  hand.forEach((c) => { if (!isJoker(c)) rankCount[c.r] = (rankCount[c.r] || 0) + 1; });
  var best = null, bestScore = -1e9;
  moves.forEach((cards) => {
    var combo = dfgCombo(cards, g.kaidan), left = hand.length - cards.length, rest = hand.filter((c) => cards.indexOf(c) < 0), restGroups = dfgGroups(rest).length + (rest.some(isJoker) ? 1 : 0), sc = 0, avg = 0, ctrl = 0, jk = 0;
    cards.forEach((c) => {
      avg += dfgIdx(M, c);
      if (dfgIsControl(M, c)) ctrl++;
      if (isJoker(c)) jk++;
    });
    avg /= cards.length;
    // 上がり
    if (left === 0) { if (g.foulFinish && dfgFoul(M, cards)) sc -= 500; else sc += 1000; }
    // 弱いカードを捨てるほど良い。たくさん捨てるほど良い
    sc += (12 - avg) * 1.6 + cards.length * 2.2;
    // 組を崩すのは損（同じ数字を残す）
    if (!combo.seq) {
      var nj = cards.filter((c) => !isJoker(c));
      if (nj.length) { var have = rankCount[nj[0].r] || 0; if (nj.length < have) sc -= 6 + (have - nj.length) * 2; }
    }
    // ジョーカーを数合わせに使うのは損
    if (jk && cards.length > jk) sc -= 9 * jk;
    // 強いカードは温存（終盤・危険時は使う）
    var late = rest.length <= 4 || danger;
    if (!late) sc -= ctrl * 5 + jk * 4;
    // 最強の手（誰にも返せない）なら親を取れる
    var top = !dfgCanBeBeaten(M, pi, combo);
    if (top && left > 0) {
      sc += late ? 14 : 4;
      if (restGroups <= 2) sc += restGroups <= 1 ? 60 : 12; // 次の親で残りを全部出して上がれる
    }
    // 8切り・砂嵐・スペ3返しで親を取る
    if (g.eightCut && combo.has8 && left > 0) sc += restGroups <= 2 ? 25 : f ? 9 : 2;
    if (g.revolution && combo.n >= 4 && !combo.seq) {
      // 革命で自分が有利になるか（弱いカードが多いか）
      var weakN = rest.filter((c) => !isJoker(c) && dfgIdx(M, c) <= 5).length, strongN = rest.filter((c) => !isJoker(c) && dfgIdx(M, c) >= 8).length;
      sc += (weakN - strongN) * 4;
    }
    if (g.sevenPass && !combo.seq && combo.r === 7 && left > 0) sc += 5 * Math.min(cards.length, left);
    if (g.tenDiscard && !combo.seq && combo.r === 10 && left > 0) sc += 5 * Math.min(cards.length, left);
    if (combo.seq) sc += 6;
    if (CFG.bots.ruleAware) sc += dfgRuleBonus(M, pi, cards, combo, rest, restGroups, f); else if (g.foulFinish && rest.length && rest.length <= 2 && dfgFoul(M, rest)) sc -= 30;
    // 返しやすい場では最小限の強さで返す
    if (f) sc -= Math.max(0, avg - dfgIdx(M, f.cards.filter((c) => !isJoker(c))[0] || f.cards[0])) * 0.4;
    if (sc > bestScore) { bestScore = sc; best = cards; }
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
function dfgRuleBonus(M, pi, cards, combo, rest, restGroups, f) {
  var g = M.opt, sc = 0, rk = combo.seq ? 0 : combo.r || 0, leftN = rest.length, un = dfgUnseen(M, pi);
  var weakCount = (hand, rev) => {
    // rev=true のとき、強さが逆になった後の弱いカード数
    var w = 0;
    hand.forEach((c) => {
      if (isJoker(c)) return;
      var i = dfgIdx(M, c);
      if (rev) i = 12 - i;
      if (i <= 4) w++;
    });
    return w;
  };
  // 次の番の人・その次の人
  var nextP = nextActive(M, pi, M.dir), nextN = nextP >= 0 && nextP !== pi ? M.players[nextP].hand.length : 99;
  // 11バック: J を出すと場が流れるまで逆転。自分の残りが逆転後に強くなるなら得
  if (g.jBack && rk === 11 && leftN) { var before = weakCount(rest, false), after = weakCount(rest, true); sc += (before - after) * 3; }
  // スペ3返し: 3♠は、相手にジョーカーが残っている間はとっておく
  var hasS3 = cards.some((c) => c.s === "S" && c.r === 3);
  if (g.spade3 && hasS3) { if (f && f.str === 99 && f.n === 1) sc += 30 + (restGroups <= 2 ? 30 : 0); else if (un.jk > 0 && leftN > 2) sc -= 10; }
  // ジョーカー単体は、相手に3♠が残っているとスペ3返しされる
  if (g.spade3 && combo.str === 99 && combo.n === 1 && un[3] > 0 && !rest.some((c) => c.s === "S" && c.r === 3)) sc -= 6;
  // 砂嵐: 3 の3枚で3枚出しの場に勝って親を取る
  if (g.sandstorm && rk === 3 && combo.n === 3 && !cards.some(isJoker)) {
    if (f && f.n === 3 && !f.seq) sc += 30; else if (!f) sc -= 8; // 親のときに使うのはもったいない（最弱の3枚になる）
  }
  // 5飛ばし: 次の人が上がりそうなら飛ばせると得
  if (g.fiveSkip && rk === 5 && leftN) sc += nextN <= 2 ? 15 : 3 * cards.length;
  // 9リバース: 向きを変えると、上がりそうな人に回らないなら得
  if (g.nineReverse && rk === 9 && leftN) {
    var prevP = nextActive(M, pi, -M.dir), prevN = prevP >= 0 && prevP !== pi ? M.players[prevP].hand.length : 99;
    if (nextN <= 2 && prevN > nextN) sc += 15; else if (prevN <= 2 && nextN > prevN) sc -= 15;
  }
  // 7渡し / 10捨て: 弱いカード（自動で弱い順に選ばれる）を手放せる
  if ((g.sevenPass && rk === 7) || (g.tenDiscard && rk === 10)) {
    var gone = dfgWeakest(M, rest, cards.length);
    // 弱いカード（3〜5 くらい）を手放せるときだけ得。そうでなければ 7 / 10 は返し札
    gone.forEach((c) => { sc += Math.max(0, 4 - dfgIdx(M, c)) * 1.5 - 1; });
    // 7渡し: 上がりそうな次の人にカードを押し付けて止める
    if (rk === 7 && g.sevenPass && nextN <= 2) sc += 12;
  }
  // 縛り: 同じマークを続けて縛ると、自分がそのマークを多く持っていれば得
  if (g.shibari && f && !M.d.lock && !combo.seq) {
    var su = dfgSuits(cards);
    if (su && su.length === cards.length && su === dfgSuits(f.cards)) { var follow = rest.filter((c) => su.indexOf(c.s) >= 0 && (dfgRev(M) ? dfgStr(c) < combo.str : dfgStr(c) > combo.str)).length; sc += 4 + follow * 2; }
  }
  // 反則上がり: 最後に残すと上がれないカードは、親のうちに処理しておく
  if (g.foulFinish) {
    var bad = rest.filter((c) => dfgFoul(M, [c])).length;
    if (leftN && bad === leftN) sc -= 25 + bad * 5; // 残りが禁止カードだけになる
  }
  return sc;
}
// 手札から弱い順に n 枚
function dfgWeakest(M, hand, n) { return hand.slice().sort((a, b) => dfgWeak(M, dfgStr(a)) - dfgWeak(M, dfgStr(b))).slice(0, n); }
// 反則上がりになるカードを含むか
function dfgFoul(M, cards) { var strong = dfgRev(M) ? 3 : 2; return cards.some((c) => isJoker(c) || c.r === strong || (M.opt.eightCut && c.r === 8) || (M.opt.spade3 && c.s === "S" && c.r === 3)); }
// 場を流す（8切り・全員パス・スペ3返しなど）
function dfgClear(M) { M.d.field = null; M.d.passes = 0; M.d.lock = ""; M.d.jb = false; }
function dfgGroups(hand) {
  var map = {}, out = [];
  for (var c of hand) {
    if (isJoker(c)) continue;
    if (!map[c.r]) { map[c.r] = {str: dfgStr(c), cards: []}; out.push(map[c.r]); }
    map[c.r].cards.push(c);
  }
  return out;
}
function dfgAfterPass(M, pi) {
  var last = M.d.last, lastActive = last >= 0 && !M.players[last].out, need = activeCount(M) - (lastActive ? 1 : 0);
  if (M.d.passes >= need) {
    dfgClear(M);
    var leader = lastActive ? last : nextActive(M, last >= 0 ? last : pi, M.dir);
    addLog(M, `全員パス。${M.players[leader].name} から再開。`);
    setTurn(M, leader);
  } else setTurn(M, nextActive(M, pi, M.dir));
}

// 7渡し / 10捨て: 選んだカードを次の人に渡す・捨てる
function dfgGive(M, pi, a) {
  var p = M.players[pi], G = M.d.give, verb = G.seven ? "渡す" : "捨てる";
  if (a.type !== "play") return `${verb}カードを ${G.n} 枚選んで「${verb}」をクリックしてください。`;
  var give = a.auto ? dfgWeakest(M, p.hand, G.n) : findCards(p.hand, a.ids || []);
  if (!give || give.length !== G.n) return `${verb}カードを ${G.n} 枚選んでください。`;
  M.d.give = null;
  M.phase = "turn";
  removeCards(p.hand, give);
  if (G.seven) {
    var q = M.players[G.to];
    q.hand = q.hand.concat(give);
    dfgSort(q.hand);
    addLog(M, `7渡し！ ${p.name} が ${q.name} に ${give.length} 枚渡しました。`, true, COL.accent);
    if (q.pid) msg(q.pid, `${p.name} から ${cardsText(give)} を受け取りました。`, COL.gold);
  } else { M.d.played = M.d.played.concat(give); addLog(M, `10捨て！ ${p.name} が ${give.length} 枚捨てました。`, true, COL.accent); }
  return dfgAfterPlay(M, pi, G.play);
}
// カードを出し終わったあと: 上がり・場流し・次の人へ
function dfgAfterPlay(M, pi, k) {
  var p = M.players[pi], g = M.opt, cards = k.cards, combo = k.combo, rk = k.rk, s3 = k.s3, sand = k.sand;
  if (!p.hand.length) {
    if (g.foulFinish && dfgFoul(M, cards)) {
      // 反則上がり: ジョーカー・2（革命中は3）・8 で上がると最下位
      p.out = true; p.foul = true;
      M.d.fouls = (M.d.fouls || []).concat([pi]);
      addLog(M, `反則上がり！ ${p.name} は最下位になります。`, true, COL.warn);
    } else finishPlayer(M, pi);
  }
  if (activeCount(M) <= 1) { endMatch(M, false); return true; }
  if ((g.eightCut && combo.has8) || s3 || sand) {
    dfgClear(M);
    var lead = p.out ? nextActive(M, pi, M.dir) : pi;
    addLog(M, `${s3 ? "スペ3返し！" : sand ? "砂嵐！" : "8切り！"} 場が流れました。${M.players[lead].name} から再開。`, true, COL.accent);
    setTurn(M, lead);
    return true;
  }
  if (g.nineReverse && rk && rk.r === 9) { M.dir *= -1; addLog(M, "9リバース！ 順番が逆回りになりました。", true, COL.accent); }
  if (g.jBack && rk && rk.r === 11) { M.d.jb = !M.d.jb; addLog(M, "11バック！ 場が流れるまで強さが逆になります。", true, COL.gold); }
  var nx = nextActive(M, pi, M.dir);
  if (g.fiveSkip && rk && rk.r === 5) {
    for (var sk = 0; sk < cards.length && activeCount(M) > 2; sk++) { if (nx === pi) break; addLog(M, `5飛ばし！ ${M.players[nx].name} を飛ばします。`); nx = nextActive(M, nx, M.dir); }
  }
  setTurn(M, nx);
  return true;
}

var DAIFUGO = {
  key: "daifugo",
  name: "大富豪",
  howto: "場と同じ枚数で強いカードを出す。3が最弱・2が最強・ジョーカーは最強。8切り、4枚出しで革命。",
  ui: "multi",
  setup(M) {
    var deck = shuffle(trumpDeck(M.opt.jokers));
    dealAll(M, deck);
    M.players.forEach((p) => dfgSort(p.hand));
    M.d = {field: null, rev: false, jb: false, lock: "", last: -1, passes: 0, fouls: [], played: []}; M.dir = 1;
    var st = -1;
    M.players.forEach((p, i) => p.hand.forEach((c) => { if (c.s === "D" && c.r === 3) st = i; }));
    if (st < 0) st = rint(M.players.length);
    addLog(M, `${M.players[st].name} が 3${CFG.suitSymbols.D} を持っているので先攻です。`);
    setTurn(M, st);
  },
  act(M, pi, a) {
    var p = M.players[pi], g = M.opt;
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (M.phase === "give") return dfgGive(M, pi, a);
    if (a.type === "pass") {
      if (!M.d.field) return "親なのでパスできません。好きなカードを出してください。";
      M.d.passes++;
      addLog(M, p.name + " はパス。");
      dfgAfterPass(M, pi);
      return true;
    }
    if (a.type !== "play") return "カードを選んで「出す」か「パス」をクリックしてください。";
    var cards = findCards(p.hand, a.ids || []);
    if (!cards || !cards.length) return "先に出すカードをクリックして選んでください。";
    var combo = dfgCombo(cards, g.kaidan);
    if (!combo) return g.kaidan ? "同じ数字か、同じマークで3枚以上続く数字（階段）を出してください。" : "同じ数字のカードだけ出せます（ジョーカーは代用可）。";
    if (!dfgBeats(M, combo, cards)) { var f = M.d.field; return combo.n !== f.n ? f.n + " 枚で出してください。" : `弱すぎます。${dfgRev(M) ? "より弱い（逆転中）" : "より強い"}カードが必要です。`; }
    if (!dfgSuitOk(M, cards)) return `縛り中です。${M.d.lock.split("").map((k) => CFG.suitSymbols[k]).join("")} のカードしか出せません。`;
    var prevField = M.d.field, s3 = g.spade3 && prevField && prevField.str === 99 && prevField.n === 1 && cards.length === 1 && cards[0].s === "S" && cards[0].r === 3, su = dfgSuits(cards);
    if (g.shibari && prevField && !M.d.lock && su && su.length === cards.length && su === dfgSuits(prevField.cards)) {
      M.d.lock = su;
      addLog(M, `縛り！ ${su.split("").map((k) => CFG.suitSymbols[k]).join("")} しか出せません。`, true, COL.accent);
    }
    var sand = g.sandstorm && combo.n === 3 && combo.r === 3 && !cards.some(isJoker);
    removeCards(p.hand, cards);
    M.d.played = M.d.played.concat(cards);
    M.d.field = {n: combo.n, str: combo.str, seq: !!combo.seq, cards}; M.d.last = pi; M.d.passes = 0;
    addLog(M, p.name + ": " + cardsText(cards));
    if (g.revolution && combo.n >= 4) { M.d.rev = !M.d.rev; addLog(M, M.d.rev ? "革命！ 強さが逆転しました。" : "革命返し！ 強さが元に戻りました。", true, COL.gold); tableSound(M.T, "levelup", 0.5, 0.7); }
    var rk = combo.seq ? null : cards.filter((c) => !isJoker(c))[0];
    // 7渡し / 10捨て: 出した枚数だけ選んで渡す・捨てる（CPU と時間切れは弱い順）
    if (rk && p.hand.length && ((g.sevenPass && rk.r === 7) || (g.tenDiscard && rk.r === 10))) {
      M.d.give = {n: Math.min(cards.length, p.hand.length), seven: rk.r === 7, to: nextActive(M, pi, M.dir), play: {cards, combo, rk, s3, sand}};
      setPhase(M, "give");
      if (p.bot || p.auto || a.auto || p.hand.length <= cards.length) return dfgGive(M, pi, {type: "play", auto: true});
      addLog(M, (rk.r === 7 ? `7渡し: ${p.name} が渡す` : `10捨て: ${p.name} が捨てる`) + "カードを選んでいます。");
      return true;
    }
    return dfgAfterPlay(M, pi, {cards, combo, rk, s3, sand});
  },
  timeout(M, pi) {
    var p = M.players[pi];
    if (M.phase === "give") return dfgGive(M, pi, {type: "play", auto: true});
    if (M.d.field) return DAIFUGO.act(M, pi, {type: "pass"});
    var best = null;
    p.hand.forEach((c) => { if (!best || dfgWeak(M, dfgStr(c)) < dfgWeak(M, dfgStr(best))) best = c; });
    if (best) DAIFUGO.act(M, pi, {type: "play", ids: [best.id], auto: true});
  },
  bot(M, pi) {
    if (M.phase === "give") return dfgGive(M, pi, {type: "play", auto: true});
    var mv = dfgBotMove(M, pi);
    if (!mv) return DAIFUGO.act(M, pi, {type: "pass"});
    var r = DAIFUGO.act(M, pi, {type: "play", ids: mv.map((c) => c.id)});
    if (r !== true && M.d.field) DAIFUGO.act(M, pi, {type: "pass"});
  },
  info(M) {
    var C = COL, out = [S("場: ", C.dim)];
    if (M.d.field) M.d.field.cards.forEach((c) => { out = out.concat(cardToks(c, "hud", "15px")); out.push(S(" ")); }); else out.push(S("なし（何でも出せる）", C.dim));
    out.push(S("\n"));
    if (M.d.rev) out.push(S("革命中\n", C.gold, true));
    if (M.d.jb) out.push(S("11バック中\n", C.gold, true));
    if (dfgRev(M)) out.push(S("今は弱いカードが強い\n", C.gold));
    if (M.d.lock) out.push(S(`縛り: ${M.d.lock.split("").map((k) => CFG.suitSymbols[k]).join("")}\n`, C.accent, true));
    return out;
  },
  center(M) {
    var lbl = [];
    if (M.phase === "give") return {cards: M.d.field.cards, label: [S(M.d.give.seven ? "7渡し " : "10捨て ", "#ffd24a", true), S(M.d.give.n + "枚", WHITE, true)]};
    if (dfgRev(M)) lbl.push(S(M.d.rev && !M.d.jb ? "革命中" : "逆転中", "#ffd24a", true));
    if (M.d.lock) lbl.push(S(`${lbl.length ? "  " : ""}縛り ${M.d.lock.split("").map((k) => CFG.suitSymbols[k]).join("")}`, "#80deea", true));
    if (!M.d.field) return {cards: [], label: [S("場なし", WHITE, true)].concat(lbl.length ? [S("  ", WHITE)] : [], lbl)};
    return {cards: M.d.field.cards, label: lbl}; // 場に出ているカードは、全部を大きく並べて見せる
  },
  buttons(M, pi) {
    var b = NAV_BTNS.concat([SEL_BTN]);
    if (M.turn === pi && M.phase === "give") b.push(btn("play", "check", "KeyZ", M.d.give.seven ? "選んだカードを渡す" : "選んだカードを捨てる"));
    else if (M.turn === pi) { b.push(btn("play", "check", "KeyZ", "選んだカードを出す")); if (M.d.field) b.push(btn("pass", "ban", "KeyX", "パス")); }
    return b;
  },
  hint(M, pi) {
    var G = M.phase === "give" ? M.d.give : null;
    if (G && M.turn === pi) return G.seven ? `${M.players[G.to].name} に渡すカードを ${G.n} 枚クリックで選び「渡す」` : `捨てるカードを ${G.n} 枚クリックで選び「捨てる」`;
    return M.turn === pi ? (M.d.field ? "明るいカードをクリックで選び「出す」 / 「パス」" : "好きなカードをクリックで選び「出す」") : "カードをクリックして先に選んでおけます";
  },
  playable: dfgPlayable,
  title(M, place, n) {
    if (place === 1) return "大富豪";
    if (place === n) return "大貧民";
    if (n >= 4 && place === 2) return "富豪";
    if (n >= 4 && place === n - 1) return "貧民";
    return "平民";
  },
};

/* ---------- (2) ババ抜き Old Maid ---------- */
function omDiscardPairs(hand, out) { // out: 捨てたカードを入れる配列（なくてもよい）
  var byRank = {}, removed = 0;
  hand.forEach((c) => { if (isJoker(c)) return; (byRank[c.r] = byRank[c.r] || []).push(c); });
  for (var r in byRank) {
    var list = byRank[r], pairs = Math.floor(list.length / 2) * 2;
    removeCards(hand, list.slice(0, pairs));
    if (out) out.push.apply(out, list.slice(0, pairs));
    removed += pairs;
  }
  return removed;
}
function omTarget(M) { if (M.turn < 0) return -1; var t = nextActive(M, M.turn, 1); return t === M.turn ? -1 : t; }
/* 演出は「何ミリ秒後に何をする」の並び（cues）で進める。その間は M.hold = true で、誰も操作できない。
 *   手札が実際に動くのは最後の 1 回だけなので、途中で人が抜けてもカードの枚数はずれない。
 *   M.d: sc = 進行中の演出 / hov = 引く人が指しているカード / push = つき出されたカード / grab = 演出で列から抜けているカード / top = 最後に捨てたカード */
var OM_BEAT = "lowDrum1";
function omSpeed(M, human) { return [1.35, 1, 0.6][clamp(M.opt.tempo || 2, 1, 3) - 1] * (human ? 1 : CFG.games.oldmaid.cpuOnly); }
function omCue(M, cues) {
  M.hold = true;
  M.seq++;
  M.d.hov = null;
  M.d.sc = {t0: now(), i: 0, cues: cues.slice().sort((a, b) => a[0] - b[0])};
  markDirty(M.T);
}
function omTense(M) { var ti = omTarget(M); return ti >= 0 && activeCount(M) === 2 && M.players[ti].hand.length <= 3; }
// 画面の中央に大きく出す文字
function big(pid, text, color, ms, size) { if (!pid || !PL[pid]) return; PL[pid].bigUntil = now() + ms; setOpt(pid, "middleTextUpper", [S(text, color, true, size || "38px")]); }
function shake(pid, power, ms) { if (pid) try { api.shakePlayerCamera(pid, power, ms); } catch (e) {} }
function burst(pos, preset) { try { api.playParticleEffect({presetId: preset, pos1: [pos[0] - 0.3, pos[1], pos[2] - 0.3], pos2: [pos[0] + 0.3, pos[1] + 0.3, pos[2] + 0.3]}); } catch (e) {} }
function puff(pos, texture, n, col) {
  try {
    api.playParticleEffect({
      dir1: [-1, 1, -1], dir2: [1, 2.5, 1], pos1: [pos[0] - 0.4, pos[1], pos[2] - 0.4], pos2: [pos[0] + 0.4, pos[1] + 0.2, pos[2] + 0.4], texture,
      minLifeTime: 0.6, maxLifeTime: 1.4, minEmitPower: 0.6, maxEmitPower: 1.2, minSize: 0.18, maxSize: 0.34, manualEmitCount: n, gravity: [0, -1, 0],
      colorGradients: [{timeFraction: 0, minColor: col.concat(1), maxColor: [255, 255, 255, 1]}], velocityGradients: [{timeFraction: 0, factor: 1, factor2: 1}], blendMode: 1,
    });
  } catch (e) {}
}
function omEach(M, fn) { M.players.forEach((p, i) => { if (p.pid) fn(p.pid, i, p); }); }
function omSeatPos(M, pi) { var T = M.T, s = T.seats[M.players[pi].si]; return [T.c[0] + s.dir[0] * CFG.render.stackDist, T.c[1] + 0.3, T.c[2] + s.dir[1] * CFG.render.stackDist]; }
// CPU のひとこと（裏向きの束の札に出る）。本当の反応のことも、はったりのこともある
function omSay(M, pi, list) { if (!M.players[pi].bot) return; M.d.say = {pi, text: pickOne(list), until: now() + 1800}; markDirty(M.T); }
function omTurn(M, pi) {
  var d = M.d;
  d.sc = d.hov = d.push = d.grab = d.grab2 = null;
  stageClear(M.T);
  setTurn(M, pi);
  if (M.over || M.turn < 0) return;
  var ti = omTarget(M), p = M.players[M.turn], tg = M.players[ti], tm = CFG.games.oldmaid.thinkMs;
  if (p.pid && PL[p.pid]) PL[p.pid].pickCur = 0;
  M.botAt = now() + rnd(tm[0], tm[1]) * omSpeed(M, !!(tg && tg.pid)) * (omTense(M) ? 1.5 : 1);
  d.hovAt = now() + 350;
  d.pushAt = tg && tg.bot && p.pid && !p.auto && tg.hand.length > 1 && Math.random() < 0.5 ? now() + rnd(700, 2200) : 0;
  if (tg && tg.pid) click(tg.pid, 0.4, 0.7);
}
// 引く人の指が card の上にある: 引かれる人には、そのカードが持ち上がって見える
function omHover(M, ti, card) {
  if (!card || M.d.hov === card.id) return;
  var tg = M.players[ti];
  M.d.hov = card.id;
  sound(M.players[M.turn].pid, "uiClick", 0.2, 1.8);
  if (tg.pid) isJoker(card) ? sound(tg.pid, OM_BEAT, 0.7, 1.2) : click(tg.pid, 0.25, 1.5);
  if (!M.d.say && Math.random() < (isJoker(card) ? 0.4 : 0.1)) omSay(M, ti, ["……！", "えっ", "そ、それは…", "ふーん…"]);
  markDirty(M.T);
}
// 引く人（人間）がカードの上にカーソルを置いた・矢印で動かした
function omPoint(T, p, k) {
  var M = T.match, ti = M && M.key === "oldmaid" && !M.over && !M.d.sc && M.turn === playerIndex(M, p.pid) ? omTarget(M) : -1;
  if (ti < 0) return;
  var card = M.players[ti].hand[k];
  if (!card || (p.pickCur === k && M.d.hov === card.id)) return;
  p.pickCur = k;
  p.ver++;
  omHover(M, ti, card);
}
function omPush(M, pi, k) {
  var ti = omTarget(M), pl = M.players[pi], dr = M.players[M.turn];
  if (M.d.sc) return null;
  if (pi !== ti) return "カードをつき出せるのは、引かれる番のときだけです。";
  var card = pl.hand[clamp(k | 0, 0, pl.hand.length - 1)];
  if (!card || (M.d.push !== card.id && now() - (M.d.pushT || 0) < 250)) return null;
  M.d.pushT = now(); M.d.push = M.d.push === card.id ? null : card.id;
  sound(pl.pid, "rpgBookFlip1", 0.5, 1.3);
  if (M.d.push) { sound(dr.pid, "rpgBookFlip1", 0.6, 1.1); omSay(M, pi, ["これ、おすすめ", "どうぞどうぞ", "いいカードだよ", "引いてみる？"]); }
  markDirty(M.T);
  return true;
}
function omMix(M, pi) {
  var pl = M.players[pi];
  if (M.d.sc || now() - (pl.mixAt || 0) < 1200) return null;
  pl.mixAt = now();
  if (pi === omTarget(M)) M.d.hov = M.d.push = null;
  shuffle(pl.hand);
  M.players.forEach((q) => sound(q.pid, "rpgBookFlip2", q === pl ? 0.6 : 0.3, 1.2));
  addLog(M, pl.name + " が手札をまぜた");
  return true;
}

// 1 枚引く: 抜く → 中央へ → 間 → めくる → ペア / ババ / はずれ → 手札へ
function omDraw(M, pi, ti, idx) {
  var T = M.T, d = M.d, p = M.players[pi], tg = M.players[ti], card = tg.hand[idx], joker = isJoker(card), pair = null, C = COL;
  for (var it of p.hand) if (!joker && !isJoker(it) && it.r === card.r) pair = it;
  var sp = omSpeed(M, !!(p.pid || tg.pid)), tense = omTense(M), n = tg.hand.length, pk = p.hand.indexOf(pair), pn = p.hand.length, know = [p.pid, tg.pid].filter(Boolean);
  var t1 = 600 * sp, t2 = t1 + (tense ? 1500 : 320) * sp, t3 = t2 + 130, t4 = t3 + (pair ? 1250 : 1150) * sp, t5 = t4 + 300 * sp;
  // 見る人ごとの、抜く前の場所と、引いた人の手元
  var src = (v) => v.pid && v.pid === p.pid ? fanPos(T, T.seats[p.si], idx, n, true).pos : v.pid && v.pid === tg.pid ? fanPos(T, T.seats[tg.si], idx, n).pos : omSeatPos(M, ti);
  var home = (v, k) => v.d + "" === snapDir(T.seats[p.si].dir) + "" && (v.pid === p.pid || !v.pid) ? fanPos(T, T.seats[p.si], k, Math.max(pn, 1)).pos : omSeatPos(M, pi);
  var cap = (a, b, c) => { if (d.sc) { d.sc.cap = [a, b, c]; markDirty(T); } };
  var cues = [
    [0, () => {
      d.grab = card.id;
      cap("この 1 枚を引く……", `${p.name} が ${cardText(card)} を抜いた！`, `${p.name} が ${tg.name} から 1 枚引く……`);
      omEach(M, (q) => { sound(q, "rpgBookFlip1", know.indexOf(q) >= 0 ? 0.7 : 0.3, 1); });
      stageSet(T, "a", stageViews(T, M, know), (v) => ({card, face: !!v.pid && v.pid === tg.pid, from: src(v), to: stagePos(T, v.d, 0), ms: t1, arc: 0.35}));
    }],
    [t1, () => { stageSet(T, "a", stageViews(T, M, know), (v) => ({card, big: true, face: !!v.pid && v.pid === tg.pid, from: stagePos(T, v.d, 0), shake: tense ? 0.03 : 0})); }],
    [t2, () => { if (p.pid || pair) flip(0.55); }],
    [t2 + 65, () => { if (p.pid || pair) flip(0.14); }],
    [t3, () => {
      // めくる。引いた人と引かれた人だけに見える（ペアなら全員に見せる）
      omEach(M, (q) => { sound(q, "rpgBookFlip3", know.indexOf(q) >= 0 ? 0.7 : 0.25, 1.4); });
      if (pair) {
        d.grab2 = pair.id;
        stageSet(T, "a", stageViews(T, M, []), (v) => ({card, big: true, face: true, from: stagePos(T, v.d, 0), to: stagePos(T, v.d, -0.52), ms: 260 * sp}));
        stageSet(T, "b", stageViews(T, M, []), (v) => ({card: pair, big: true, face: true, from: home(v, pk), to: stagePos(T, v.d, 0.52), ms: 260 * sp, arc: 0.2}));
        cap(null, null, null);
        return;
      }
      stageSet(T, "a", stageViews(T, M, know), (v) => ({card, big: true, face: !!v.pid, from: stagePos(T, v.d, 0), shake: joker && v.pid ? 0.05 : 0}));
      if (joker) {
        cap("ババを引いてしまった……ほかの人には黙っておこう", p.name + " にババを引かせた！", p.name + " が引いた……ペアなし");
        big(p.pid, "ババ！！", C.joker, 2000, "56px");
        shake(p.pid, 0.6, 600);
        sound(p.pid, "horrorAccent1", 0.8, 1);
        big(tg.pid, "ババが出ていった！", C.good, 1800);
        sound(tg.pid, "exp_levelup", 0.6, 1.2);
        if (Math.random() < 0.5) omSay(M, pi, ["……！", "うそ…", "やられた…"]);
      } else {
        cap(cardText(card) + " …ペアなし。手札に加えた", p.name + " はペアにならなかった", p.name + " が引いた……ペアなし");
        big(p.pid, "ペアなし", C.dim, 1000, "28px");
        if (Math.random() < 0.25) omSay(M, pi, ["……！", "うーん…", "はずれ…"]);
      }
    }],
  ];
  function flip(k) { stageSet(T, "a", stageViews(T, M, know), (v) => v.pid === p.pid && p.pid || pair && v.pid !== tg.pid ? {card, big: true, w: k, from: stagePos(T, v.d, 0)} : null); } // 回せないので、細くしてめくれたように見せる
  if (tense) [0, 480, 960].forEach((x) => cues.push([t1 + x * sp, () => { omEach(M, (q) => { sound(q, OM_BEAT, 0.8, 1 + x / 2400); }); if (!x) big(p.pid, "……", C.gold, 1300); }]));
  if (pair) {
    cues.push([t3 + 280 * sp, () => {
      cap(`ペア！ ${cardText(card)} と ${cardText(pair)} を捨てた`, p.name + " のペアがそろった", `${p.name} ペア！ ${cardText(card)} ${cardText(pair)}`);
      omEach(M, (q) => { sound(q, "exp_collect", q === p.pid ? 0.8 : 0.4, 1.1); });
      big(p.pid, "ペア！", C.gold, 1000, "46px");
      if (p.pid) sound(p.pid, "successfulBowHit", 0.6, 1.2);
      puff([T.c[0], T.c[1] + 0.6, T.c[2]], "glint", 14, [255, 214, 90]);
    }]);
    cues.push([t4, () => { stageMove(T, "a", (v) => stagePos(T, v.d, -0.25, true), 280 * sp); stageMove(T, "b", (v) => stagePos(T, v.d, -0.25, true), 280 * sp); }]);
  } else cues.push([t4, () => { stageSet(T, "a", stageViews(T, M, know), (v) => ({card, face: !!v.pid, from: stagePos(T, v.d, 0), to: home(v, pn >> 1), ms: 300 * sp, arc: 0.1})); }]);
  cues.push([t5, () => { omSettle(M, pi, ti, card, pair); }]);
  omCue(M, cues);
}
// 手札を実際に動かす。上がり・一騎打ち・決着の演出があれば続ける
function omSettle(M, pi, ti, card, pair) {
  var p = M.players[pi], tg = M.players[ti], C = COL, outs = [], cues = [], at = 0;
  stageClear(M.T);
  M.d.grab = M.d.grab2 = null;
  if (tg.hand.indexOf(card) >= 0) { // 念のため: まだ相手の手札にあるときだけ動かす
    removeCards(tg.hand, [card]);
    if (pair) { removeCards(p.hand, [pair]); M.d.discarded += 2; M.d.top = card; } else p.hand.push(card);
  }
  shuffle(p.hand);
  shuffle(tg.hand);
  msg(p.pid, `${cardText(card)} を引きました${pair ? "。ペアを捨てました。" : "。"}`, pair ? C.good : C.text);
  msg(tg.pid, `${p.name} があなたの ${cardText(card)} を引きました。`, C.dim);
  addLog(M, `${p.name} が ${tg.name} から引きました${pair ? "（ペア！）" : ""}`);
  [ti, pi].forEach((i) => { if (!M.players[i].hand.length && !M.players[i].out) { finishPlayer(M, i); outs.push(i); } });
  outs.forEach((i) => {
    var q = M.players[i];
    cues.push([at, () => {
      M.d.sc.cap = [`${q.name} が ${q.place} 位で上がり！`];
      omEach(M, (x) => { big(x, x === q.pid ? q.place + " 位で上がり！" : q.name + " が上がり！", x === q.pid ? C.gold : C.accent, 1400, x === q.pid ? "46px" : "32px"); sound(x, "crowdCheer", x === q.pid ? 0.8 : 0.35, 1); });
      burst(omSeatPos(M, i), "yellowFirecrackerSmall");
      markDirty(M.T);
    }]);
    at += 1500 * omSpeed(M, true);
  });
  if (activeCount(M) <= 1) return omFinale(M, cues, at);
  if (activeCount(M) === 2 && !M.d.duel && M.players.length > 2) {
    M.d.duel = true;
    cues.push([at, () => {
      var two = M.players.filter((q) => !q.out);
      M.d.sc.cap = [`${two[0].name} と ${two[1].name}、どちらかがババを持っている……`];
      omEach(M, (x, i, q) => { big(x, "最後の一騎打ち！", q.out ? C.accent : "#ff5252", 1900, "46px"); sound(x, "ominousBellHit", 0.7, 1); if (!q.out) shake(x, 0.25, 400); });
      markDirty(M.T);
    }]);
    at += 2000 * omSpeed(M, true);
  }
  var next = () => { omTurn(M, nextActive(M, pi, 1)); };
  if (!cues.length) return next();
  cues.push([at, next]);
  omCue(M, cues);
}
// 決着: 残った 1 枚を中央でめくって、全員に見せる
function omFinale(M, cues, at) {
  var T = M.T, C = COL, li = -1, sp = omSpeed(M, true);
  M.players.forEach((q, i) => { if (!q.out) li = i; });
  if (li < 0) return endMatch(M, false);
  var L = M.players[li], card = L.hand.filter(isJoker)[0] || L.hand[0], show = (o) => { stageSet(T, "a", stageViews(T, M, []), (v) => ({card, big: true, face: o.face, w: o.w, from: o.from ? omSeatPos(M, li) : stagePos(T, v.d, 0), to: stagePos(T, v.d, 0), ms: o.from ? 700 * sp : 0, arc: 0.3, shake: o.shake})); };
  M.turn = li;
  cues.push([at, () => {
    M.d.grab = card.id;
    M.d.sc.cap = ["最後に残った 1 枚は……"];
    show({from: true});
    omEach(M, (x) => { sound(x, "suspenseRiser", 0.6, 1.2); });
    markDirty(T);
  }]);
  cues.push([at + 750 * sp, () => { show({shake: 0.04}); }]);
  [900, 1350].forEach((x) => cues.push([at + x * sp, () => { omEach(M, (q) => { sound(q, OM_BEAT, 0.8, 1); }); }]));
  var t = at + 1900 * sp;
  cues.push([t, () => { show({w: 0.55}); }], [t + 65, () => { show({w: 0.14}); }]);
  cues.push([t + 130, () => {
    show({face: true});
    M.d.sc.cap = [`ババを持っていたのは ${L.name}！`];
    omEach(M, (x) => {
      var me = x === L.pid;
      big(x, me ? "ババはあなた……負け！" : L.name + " がババ！", me ? "#ff5252" : C.gold, 2600, "46px");
      sound(x, me ? "horrorFright" : "laugh1", me ? 0.8 : 0.5, 1);
      if (me) shake(x, 0.8, 800);
    });
    puff(omSeatPos(M, li), "scary_face", 10, [190, 90, 255]);
    addLog(M, L.name + " がジョーカーを持ったまま負け！", true, C.warn);
    markDirty(T);
  }]);
  cues.push([t + 2700 * sp, () => { M.d.sc = null; endMatch(M, false); }]);
  omCue(M, cues);
}

var OLDMAID = {
  key: "oldmaid",
  name: "ババ抜き",
  howto: "次の人から1枚引き、ペアは捨てる。最後にジョーカーを持っていたら負け！ 引かれる番のときは、自分のカードをクリックするとつき出して惑わせられます。",
  ui: "pick",
  setup(M) {
    var deck = shuffle(trumpDeck(1)), T = M.T, C = COL, sp, most = 0, cues;
    dealAll(M, deck);
    var total = 0, away = [];
    M.players.forEach((p) => { p.pairs = omDiscardPairs(p.hand, away) / 2; total += p.pairs * 2; shuffle(p.hand); most = Math.max(most, p.hand.length); });
    M.d = {discarded: total, top: null, show: 1};
    addLog(M, `捨てたペア: ${total / 2} 組`);
    M.players.forEach((p, i) => { if (!p.hand.length) finishPlayer(M, i); });
    if (activeCount(M) <= 1) return endMatch(M, false);
    // 配る → ペアを捨てる → ババを持っている人だけが知る → 開始
    sp = omSpeed(M, true);
    var t1 = Math.max(12, most) * 90 * sp, t2 = t1 + 900 * sp;
    cues = [[0, () => {
      M.d.sc.cap = ["カードを配っています……"];
      omEach(M, (x) => { big(x, "ババ抜き", C.joker, 1500, "50px"); });
      M.players.forEach((p, i) => { for (var k = 0; k < 3; k++) omFly(M, i, false, (k * M.players.length + i) * 80 * sp, 380 * sp); });
    }]];
    for (var k = 1; k <= most; k++) ((k) => {
      cues.push([k * 90 * sp, () => { M.d.show = k; if (k % 2) omEach(M, (x) => { sound(x, "rpgBookFlip1", 0.3, 1.5); }); markDirty(T); }]);
    })(k);
    cues.push([t1, () => {
      M.d.show = 99; M.d.top = away[away.length - 1] || null;
      M.d.sc.cap = [`同じ数字のペアを捨てる: 全部で ${total / 2} 組`];
      M.players.forEach((p, i) => { for (var k = 0; k < Math.min(2, p.pairs); k++) omFly(M, i, true, k * 140 * sp, 420 * sp); });
      omEach(M, (x) => { sound(x, "exp_collect", 0.5, 0.9); });
      markDirty(T);
    }]);
    cues.push([t2, () => {
      M.d.sc.cap = ["ババは、だれかの手の中に……"];
      omEach(M, (x, i, p) => {
        var has = p.hand.some(isJoker);
        big(x, has ? "ババを持っている……" : "ババは持っていない", has ? C.joker : C.good, 1700, "34px");
        sound(x, has ? "horrorAccent1" : "uiClick", has ? 0.6 : 0.4, 1);
        if (has) shake(x, 0.3, 400);
      });
      markDirty(T);
    }]);
    cues.push([t2 + 1700 * sp, () => {
      var starters = [];
      M.players.forEach((p, i) => { if (!p.out) starters.push(i); });
      omTurn(M, pickOne(starters));
    }]);
    omCue(M, cues);
  },
  tick(M, t) {
    var d = M.d, sc = d.sc;
    if (d.say && t >= d.say.until) { d.say = null; markDirty(M.T); }
    if (sc) { while (d.sc === sc && !M.over && sc.i < sc.cues.length && t - sc.t0 >= sc.cues[sc.i][0]) sc.cues[sc.i++][1](); return; }
    var ti = omTarget(M);
    if (ti < 0) return;
    var p = M.players[M.turn], tg = M.players[ti];
    if (omTense(M) && t >= (d.beatAt || 0)) { // 一騎打ちの終盤は、鼓動が鳴り続ける
      d.beatAt = t + 950;
      omEach(M, (x) => { sound(x, OM_BEAT, 0.4, 0.9); });
    }
    if ((p.bot || p.auto) && t >= d.hovAt && M.botAt - t > 300) { // CPU は、どれを引くか迷う
      d.hovAt = t + rnd(330, 700);
      omHover(M, ti, pickOne(tg.hand));
    }
    if (d.pushAt && t >= d.pushAt) { // CPU がカードをつき出す: ババのことも、そうでないこともある
      d.pushAt = 0;
      var jk = findIdx(tg.hand, isJoker);
      if (tg.bot) omPush(M, ti, jk >= 0 && Math.random() < 0.5 ? jk : rint(tg.hand.length));
    }
  },
  act(M, pi, a) {
    if (a.type === "push") return omPush(M, pi, a.index);
    if (a.type === "mix") return omMix(M, pi);
    if (M.d.sc) return null; // 演出中
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (a.type !== "pick") return "引くカードを選んでください（カードをクリック）。";
    var ti = omTarget(M);
    if (ti < 0) return "引ける相手がいません。";
    var tg = M.players[ti];
    if (!tg.hand.length) return "そこにカードはありません。";
    omDraw(M, pi, ti, clamp(a.index | 0, 0, tg.hand.length - 1));
    return true;
  },
  timeout(M, pi) { var ti = omTarget(M); if (ti >= 0) OLDMAID.act(M, pi, {type: "pick", index: rint(M.players[ti].hand.length)}); },
  bot(M, pi) {
    var ti = omTarget(M), h = ti >= 0 ? M.players[ti].hand : [], want = M.d.push && Math.random() < 0.45 ? M.d.push : M.d.hov, k = findIdx(h, (c) => c.id === want);
    if (ti >= 0) OLDMAID.act(M, pi, {type: "pick", index: k >= 0 ? k : rint(h.length)});
  },
  interactor(M, pi) {
    // ババ抜きでは「引く人」が相手の手札をクリックで選べる
    if (M.turn < 0 || M.over) return null;
    if (omTarget(M) !== pi) return null;
    var dr = M.players[M.turn];
    return dr.pid && !dr.auto ? dr.pid : null;
  },
  interactPrompt: "このカードを引く",
  // 画面下の 1 行: 演出中の説明と、引かれる人への案内（空なら、いつもの表示）
  aside(M, vpi) {
    var sc = M.d.sc, ti = omTarget(M);
    if (sc) { if (!sc.cap) return " "; var k = sc.cap.length < 3 ? 0 : vpi === M.turn ? 0 : vpi === ti ? 1 : 2; return sc.cap[k] || " "; }
    if (vpi < 0 || vpi !== ti || M.turn < 0) return "";
    var hc = null;
    M.players[ti].hand.forEach((c) => { if (c.id === M.d.hov) hc = c; });
    if (hc && isJoker(hc)) return `ババに手がかかっている……！（${M.players[M.turn].name} が選んでいます）`;
    return M.players[M.turn].name + " があなたのカードを選んでいます。カードをクリックでつき出して惑わせよう";
  },
  info(M, vpi) {
    var C = COL, out = [S(`捨てたペア: ${M.d.discarded / 2} 組\n`, C.dim)], ti = omTarget(M);
    if (ti >= 0 && M.turn >= 0) out.push(S(`${M.players[M.turn].name} → ${M.players[ti].name} から引く\n`, C.text));
    if (vpi >= 0 && vpi === M.turn && ti >= 0 && !M.d.sc) {
      var p = PL[M.players[vpi].pid], n = M.players[ti].hand.length, cur = p ? clamp(p.pickCur, 0, n - 1) : 0;
      if (CFG.render.meshes) out.push(S(`${M.players[ti].name} の ${n} 枚のうち ${cur + 1} 枚目を選択中\n`, C.gold, true));
      else {
        out.push(S(M.players[ti].name + " から引くカード:\n", C.accent, true));
        for (var i = 0; i < n; i++) { out.push(S(i === cur ? `>[${i + 1}]< ` : ` [${i + 1}]  `, i === cur ? C.gold : C.text, i === cur)); if (i % 8 === 7) out.push(S("\n")); }
        out.push(S("\n"));
      }
    }
    return out;
  },
  center(M) {
    // 最後に捨てたカードを表向きに置く
    return {cards: M.d.top ? [M.d.top] : [], scale: 1.1, v: 0.1, label: M.d.top ? null : [S(`ペア ${M.d.discarded / 2}組`, WHITE, true)]};
  },
  buttons(M, pi) {
    var mix = btn("mix", "arrows-rotate", "KeyR", "手札をまぜる");
    if (M.d.sc || M.turn < 0) return [];
    if (M.turn === pi) return NAV_BTNS.concat([btn("play", "hand", "KeyZ", "選んだカードを引く"), mix]);
    if (omTarget(M) === pi) return NAV_BTNS.concat([btn("play", "arrow-up", "KeyZ", "カードをつき出す / 戻す"), mix]);
    return [mix];
  },
  hint(M, pi) { var ti = omTarget(M); if (M.turn === pi && M.d.push && ti >= 0) return M.players[ti].name + " が 1 枚つき出してきた！ 引く？"; return M.turn === pi ? "引きたいカードをクリック" : "自分の番を待ってください"; },
  title(M, place, n) { if (place === n) return "負け"; return place === 1 ? "1抜け" : "セーフ"; },
};

/* ---------- (3) UNO ---------- */
function unoTop(M) { return M.d.disc[M.d.disc.length - 1]; }
function unoCanPlay(M, c) {
  if (M.d.stack) return c.v === M.d.stackV; // 重ね中は同じ +2 / +4 だけ
  return c.c === "W" || c.c === M.d.color || c.v === unoTop(M).v;
}
// 今出せるカード { id: true }（出せないカードを暗く見せるのに使う）
function unoPlayable(M, pi) {
  if (M.phase === "color") return null;
  var ok = {};
  M.players[pi].hand.forEach((c) => { if (M.phase === "drawn" ? c.id === M.d.drawn : unoCanPlay(M, c)) ok[c.id] = true; });
  return ok;
}
function unoSort(hand) { var co = {R: 0, B: 1, Y: 2, G: 3, W: 4}, vo = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "S", "R", "D2", "W", "W4"]; hand.sort((a, b) => co[a.c] - co[b.c] || vo.indexOf(a.v) - vo.indexOf(b.v)); }
/* ---- UNO CPU ----
 *   ・相手が山札を引いた時の色を覚えて「その色を持っていない」と推理する
 *   ・次の人が残り少ないときは +2 / +4 / スキップ / リバースで止める
 *   ・ワイルドは最後の切り札として温存し、色は「自分が多く持ち、次の人が持っていない色」を選ぶ
 *   ・大きい数字（点数の高いカード）から先に出す */
function unoNextDanger(M, pi) { var nx = nextActive(M, pi, M.dir); return nx >= 0 && nx !== pi ? M.players[nx].hand.length : 99; }
function unoBotColor(M, pi, hand) {
  var nx = nextActive(M, pi, M.dir), lacks = (M.d.lacks && M.d.lacks[nx]) || {}, best = null, bs = -1e9;
  UNO_COLORS.forEach((k) => {
    var sc = 0;
    hand.forEach((c) => { if (c.c === k) sc += 3 + (/^[0-9]$/.test(c.v) ? Number(c.v) / 10 : 1); });
    if (lacks[k]) sc += 4;
    sc += Math.random() * 0.5;
    if (sc > bs) { bs = sc; best = k; }
  });
  return best;
}
function unoBotPick(M, pi) {
  var p = M.players[pi], playable = p.hand.filter((c) => unoCanPlay(M, c));
  if (!playable.length) return null;
  var nx = nextActive(M, pi, M.dir), nxN = unoNextDanger(M, pi), lacks = (M.d.lacks && M.d.lacks[nx]) || {}, colorCnt = {R: 0, B: 0, Y: 0, G: 0, W: 0};
  p.hand.forEach((c) => { colorCnt[c.c]++; });
  var minOpp = 99;
  M.players.forEach((q, qi) => { if (qi !== pi && !q.out) minOpp = Math.min(minOpp, q.hand.length); });
  var best = null, bs = -1e9;
  playable.forEach((c) => {
    var sc = 0, act = c.v === "S" || c.v === "R" || c.v === "D2" || c.v === "W4";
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
    if (sc > bs) { bs = sc; best = c; }
  });
  return best;
}
function unoBestColor(hand) {
  var cnt = {R: 0, B: 0, Y: 0, G: 0}, best = pickOne(UNO_COLORS);
  hand.forEach((c) => { if (c.c !== "W") cnt[c.c]++; });
  UNO_COLORS.forEach((k) => { if (cnt[k] > cnt[best]) best = k; });
  return best;
}
function unoDraw(M, pi, n) {
  var p = M.players[pi], got = [];
  for (var i = 0; i < n; i++) {
    if (!M.d.draw.length) {
      var top = M.d.disc.pop();
      M.d.draw = shuffle(M.d.disc); M.d.disc = [top];
      if (M.d.draw.length) addLog(M, "山札を切り直しました。");
    }
    if (!M.d.draw.length) break;
    var c = M.d.draw.pop();
    p.hand.push(c);
    got.push(c);
    (M.fx = M.fx || []).push({pi, id: c.id, at: now() + Math.min(i, 7) * CFG.render.drawGap}); // 山札から手札へ飛ぶ演出（[9] で描く）
  }
  delete M.d.declared[pi];
  delete M.d.due[pi];
  unoSort(p.hand);
  return got;
}
function unoAfterPlay(M, pi, card) {
  var g = M.opt, p = M.players[pi];
  M.d.drawn = -1; M.d.pend = null;
  if (M.d.lacks && M.d.lacks[pi] && card.c !== "W") delete M.d.lacks[pi][card.c];
  addLog(M, `${p.name}: ${cardText(card)}${card.c === "W" ? " -> " + UNO_COLOR_NAME[M.d.color] : ""}`);
  if (!p.hand.length) { finishPlayer(M, pi); if (!g.playUntilOne || activeCount(M) <= 1) { endMatch(M, true); return; } } else if (p.hand.length === 1) {
    if (M.d.declared[pi]) addLog(M, p.name + ": UNO！", true, COL.gold); else M.d.due[pi] = now() + CFG.timing.unoGraceSec * 1000;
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
      M.d.stack = (M.d.stack || 0) + (v === "D2" ? 2 : 4); M.d.stackV = v;
      addLog(M, `${M.players[vi].name} は ${M.d.stack} 枚引くか、${v === "D2" ? "+2" : "+4"} を重ねる。`, true, COL.warn);
      return setTurn(M, vi);
    }
    if (v === "D2" || v === "W4") { var k = v === "D2" ? 2 : 4; unoDraw(M, vi, k); addLog(M, `${M.players[vi].name} は ${k} 枚引いてスキップ。`); } else addLog(M, M.players[vi].name + " はスキップ。");
    return setTurn(M, nextActive(M, vi, M.dir));
  }
  setTurn(M, nextActive(M, pi, M.dir));
}
var UNO = {
  key: "uno",
  name: "UNO",
  howto: "同じ色か同じ数字・記号を出す。ワイルドで色を変更。残り1枚になる前に「UNO！」をクリック",
  ui: "single",
  setup(M) {
    var deck = shuffle(unoDeck()), hs = M.opt.handSize || 7;
    M.players.forEach((p) => { for (var i = 0; i < hs; i++) p.hand.push(deck.pop()); unoSort(p.hand); });
    var first = deck.pop(), guard = 0;
    while (!/^[0-9]$/.test(first.v) && guard++ < 200) { deck.unshift(first); first = deck.pop(); }
    M.d = {draw: deck, disc: [first], color: first.c, drawn: -1, pend: null, declared: {}, due: {}, stack: 0, stackV: ""};
    M.dir = 1;
    addLog(M, "最初のカード: " + cardText(first));
    setTurn(M, rint(M.players.length));
  },
  act(M, pi, a) {
    var p = M.players[pi];
    if (a.type === "uno") {
      if (p.hand.length === 2 && M.turn === pi) { M.d.declared[pi] = true; msg(p.pid, "UNO 宣言しました。カードを出してください。", COL.good); return true; }
      if (p.hand.length === 1 && M.d.due[pi]) { delete M.d.due[pi]; addLog(M, p.name + ": UNO！", true, COL.gold); return true; }
      return "UNO は「自分の番で残り2枚のとき」か「残り1枚になった直後」に宣言できます。";
    }
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (M.phase === "color") {
      if (a.type !== "color" || UNO_COLORS.indexOf(a.color) < 0) return "先に中央の色をクリックして選んでください。";
      M.d.color = a.color;
      unoAfterPlay(M, pi, M.d.pend);
      return true;
    }
    if (a.type === "play") {
      var cards = findCards(p.hand, a.ids || []);
      if (!cards || cards.length !== 1) return "カードを1枚選んでください。";
      var c = cards[0];
      if (M.phase === "drawn" && c.id !== M.d.drawn) return "引いたカードだけ出せます。出さない場合は「パス」。";
      if (!unoCanPlay(M, c)) return `出せません。色（${UNO_COLOR_NAME[M.d.color]}）か数字・記号を合わせてください。`;
      removeCards(p.hand, [c]);
      M.d.disc.push(c);
      if (c.c === "W") {
        if (a.color && UNO_COLORS.indexOf(a.color) >= 0) M.d.color = a.color;
        else { M.d.pend = c; setPhase(M, "color"); return true; }
      } else M.d.color = c.c;
      unoAfterPlay(M, pi, c);
      return true;
    }
    if (a.type === "draw") {
      if (M.phase !== "turn") return "もう引きました。引いたカードを出すか「パス」をクリック。";
      if (M.d.stack) {
        var nst = M.d.stack;
        M.d.stack = 0; M.d.stackV = "";
        unoDraw(M, pi, nst);
        addLog(M, `${p.name} は ${nst} 枚引きました。`, true, COL.dim);
        setTurn(M, nextActive(M, pi, M.dir));
        return true;
      }
      // 出せるカードがなくて引いた → その色を持っていないと推理できる（CPU の記憶）
      if (!p.hand.some((c) => unoCanPlay(M, c))) { M.d.lacks = M.d.lacks || {}; (M.d.lacks[pi] = M.d.lacks[pi] || {})[M.d.color] = true; }
      var got = unoDraw(M, pi, 1);
      // 出せるまで引くルール
      if (M.opt.drawUntil) {
        var cnt = got.length;
        while (got.length && !unoCanPlay(M, got[0]) && cnt < 40) { got = unoDraw(M, pi, 1); cnt += got.length; }
        if (cnt > 1) addLog(M, `${p.name} は出せるまで ${cnt} 枚引きました。`);
        if (cnt > 1 && got.length) {
          var pp2 = PL[p.pid];
          if (pp2) pp2.cursor = p.hand.indexOf(got[0]);
          M.d.drawn = got[0].id;
          setPhase(M, "drawn");
          return true;
        }
      }
      if (!got.length) { addLog(M, "引けるカードがありません。"); setTurn(M, nextActive(M, pi, M.dir)); return true; }
      msg(p.pid, cardText(got[0]) + " を引きました。", COL.dim);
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
      if (M.phase !== "drawn") return "先に山札から1枚引いてください。";
      addLog(M, p.name + " はパス。");
      M.d.drawn = -1;
      setTurn(M, nextActive(M, pi, M.dir));
      return true;
    }
    return "カードをクリックで出す / 山札をクリックで引く";
  },
  tick(M, t) {
    for (var k in M.d.due) {
      if (t < M.d.due[k]) continue;
      var pi = Number(k);
      delete M.d.due[k];
      var p = M.players[pi];
      if (!p || p.out || p.hand.length !== 1) continue;
      var pen = M.opt.unoPenalty || 0;
      if (pen > 0) { unoDraw(M, pi, pen); addLog(M, `${p.name} は UNO 宣言忘れ！ ${pen} 枚追加。`, true, COL.warn); } else addLog(M, p.name + " は残り1枚！", true, COL.gold);
    }
  },
  timeout(M, pi) {
    var p = M.players[pi];
    if (M.phase === "color") return UNO.act(M, pi, {type: "color", color: unoBestColor(p.hand)});
    if (M.phase === "drawn") return UNO.act(M, pi, {type: "pass"});
    UNO.act(M, pi, {type: "draw"});
    if (!M.over && M.turn === pi && M.phase === "drawn") UNO.act(M, pi, {type: "pass"});
  },
  bot(M, pi) {
    var p = M.players[pi];
    if (M.phase === "color") return UNO.act(M, pi, {type: "color", color: unoBotColor(M, pi, p.hand)});
    if (M.phase === "drawn") {
      var dc = findCards(p.hand, [M.d.drawn]);
      // 引いたカードは基本出す。+4 / ワイルドは手札が多いときは温存
      if (dc && unoCanPlay(M, dc[0]) && !(dc[0].c === "W" && p.hand.length > 4 && unoNextDanger(M, pi) > 2)) {
        if (p.hand.length === 2) M.d.declared[pi] = Math.random() < 0.97;
        var rest0 = p.hand.filter((c) => c !== dc[0]);
        return UNO.act(M, pi, {type: "play", ids: [dc[0].id], color: unoBotColor(M, pi, rest0)});
      }
      return UNO.act(M, pi, {type: "pass"});
    }
    var pick = unoBotPick(M, pi);
    if (!pick) return UNO.act(M, pi, {type: "draw"});
    if (p.hand.length === 2) M.d.declared[pi] = Math.random() < 0.97;
    var rest = p.hand.filter((c) => c !== pick);
    return UNO.act(M, pi, {type: "play", ids: [pick.id], color: unoBotColor(M, pi, rest)});
  },
  info(M) {
    var C = COL, out = [S("場札: ", C.dim)].concat(cardToks(unoTop(M), "hud", "15px"));
    out.push(S("   色: ", C.dim));
    out.push(S(UNO_COLOR_NAME[M.d.color].toUpperCase(), C.uno[M.d.color], true));
    out.push(S(`\n向き: ${M.dir > 0 ? ">> 時計回り" : "<< 反時計回り"}   山札: ${M.d.draw.length}\n`, C.dim));
    if (M.d.stack) out.push(S(`重ね中: ${M.d.stack} 枚\n`, C.warn, true));
    return out;
  },
  center(M) {
    var top = unoTop(M);
    // ワイルドの後は、カードのふちを今の色にして、色の名前も出す
    return {
      cards: [top], halo: COL.unoRGB[M.d.color],
      label: top.c === "W" && M.phase !== "color" ? [S("今の色: ", WHITE, true), S(UNO_COLOR_NAME[M.d.color], COL.uno[M.d.color], true)] : M.d.stack ? [S(`+${M.d.stack} が重なっています`, "#ffb74d", true)] : [],
      deck: "山札 " + M.d.draw.length, pickDeck: true,
    };
  },
  buttons(M, pi) {
    var p = M.players[pi], b = [], canUno = (M.turn === pi && p.hand.length === 2) || (p.hand.length === 1 && M.d.due[pi]);
    if (M.turn === pi && M.phase === "color") return [btn("c_R", "circle", "Digit1", "赤"), btn("c_B", "circle", "Digit2", "青"), btn("c_Y", "circle", "Digit3", "黄"), btn("c_G", "circle", "Digit4", "緑")];
    b = b.concat(NAV_BTNS);
    if (M.turn === pi) {
      if (M.phase === "drawn") { b.push(btn("play", "check", "KeyZ", "引いたカードを出す")); b.push(btn("pass", "ban", "KeyX", "パス")); } else { b.push(btn("play", "check", "KeyZ", "カードを出す")); b.push(btn("draw", "layer-group", "KeyX", M.d.stack ? M.d.stack + " 枚引く" : "山札から引く")); }
    }
    if (canUno) b.push(btn("uno", "bell", "KeyV", "UNO 宣言！"));
    return b;
  },
  hint(M, pi) {
    if (M.turn !== pi) return "自分の番を待ってください";
    if (M.phase === "color") return "中央の色をクリックして選ぶ";
    if (M.phase === "drawn") return "引いたカードをクリックで出す / 「パス」をクリック";
    if (M.d.stack) return M.d.stack + " 枚の攻撃！ 同じカードをクリックで重ねる / 山札をクリックで引く";
    return "明るいカードをクリックで出す / 山札をクリックで引く";
  },
  playable: unoPlayable,
  title(M, place) { return place === 1 ? "優勝" : place + "位"; },
};

/* ---------- (4) ダウト Doubt ---------- */
function dbtSort(hand) { hand.sort((a, b) => a.r - b.r || (a.s < b.s ? -1 : 1)); }
function dbtEnd(M) { M.hold = false; M.phase = "turn"; M.d.bots = []; }
function dbtNext(M, fromPi) {
  M.d.turns++;
  var lim = M.opt.maxTurns || 0;
  if (lim && M.d.turns >= lim) { addLog(M, "ターン上限に達しました。手札の少ない順に決着。", true, COL.gold); return endMatch(M, true); }
  M.d.rank = (M.d.rank % 13) + 1;
  setTurn(M, nextActive(M, fromPi, 1));
}
function dbtResolve(M, qi) {
  var L = M.d.last;
  if (!L) return;
  var q = M.players[qi], pl = M.players[L.pi], lie = L.cards.some((c) => c.r !== L.rank), n = M.d.pile.length, taker = lie ? pl : q;
  addLog(M, q.name + " がダウト！ 中身: " + cardsText(L.cards), true, COL.accent);
  addLog(M, `${(lie ? "嘘でした！ " : "本当でした！ ") + taker.name} が場の ${n} 枚を引き取ります。`, true, lie ? COL.good : COL.warn);
  // 表になったカードと、それを持っていった人を全員が覚える
  var ti = M.players.indexOf(taker);
  M.d.known = (M.d.known || []).concat(L.cards.map((c) => ({id: c.id, r: c.r, to: ti})));
  taker.hand = taker.hand.concat(M.d.pile);
  dbtSort(taker.hand);
  M.d.pile = []; M.d.last = null;
  dbtEnd(M);
  tableSound(M.T, "uiClick", 0.6, 0.6);
  if (!lie && !pl.hand.length) { finishPlayer(M, L.pi); return endMatch(M, true); }
  dbtNext(M, L.pi);
}
function dbtNoDoubt(M) {
  var L = M.d.last;
  M.d.last = null;
  dbtEnd(M);
  if (L && !M.players[L.pi].hand.length) { finishPlayer(M, L.pi); return endMatch(M, true); }
  dbtNext(M, L ? L.pi : M.turn);
}
/* ---- ダウト CPU ----
 *   ・自分の手札と、ダウトで表になったカード（誰が持っていったか）を覚える
 *   ・宣言枚数が「残りの可能な枚数」を超えたら確実な嘘としてダウト
 *   ・それ以外は超幾何分布で「その枚数を本当に持っていた確率」を計算して判断 */
function dbtLieProb(M, bi, ci, rank, n) {
  var b = M.players[bi], cp = M.players[ci], acc = b.hand.filter((c) => c.r === rank).length, accAll = 0;
  (M.d.known || []).forEach((k) => {
    if (k.to === ci || k.to === bi) return;
    accAll++;
    if (k.r === rank) acc++;
  });
  var K = Math.max(0, 4 - acc); // 宣言した人が持ち得る枚数
  if (n > K) return 1;
  var N = Math.max(1, 52 - b.hand.length - accAll); // 見えていないカード
  var h = Math.min(N, cp.hand.length + n); // 出す前の手札
  // P(X >= n), X ~ 超幾何(N, K, h)
  var comb = (a, k) => {
    if (k < 0 || k > a) return 0;
    var r = 1;
    for (var i = 1; i <= k; i++) r = (r * (a - k + i)) / i;
    return r;
  };
  var tot = comb(N, h), pt = 0;
  for (var x = n; x <= Math.min(K, h); x++) pt += (comb(K, x) * comb(N - K, h - x)) / tot;
  return clamp(1 - pt, 0, 1);
}
function dbtChoose(M, pi, bluffy) {
  var p = M.players[pi], rank = M.d.rank, max = M.opt.maxCards || 4, truth = p.hand.filter((c) => c.r === rank);
  if (truth.length) {
    var pick = truth.slice(0, max);
    // 本当のカードに嘘を 1 枚混ぜる（場が小さいときだけ）。混ぜるのは次に回ってくるまで遠い数字
    if (bluffy && pick.length < max && pick.length <= 2 && p.hand.length > pick.length + 3 && M.d.pile.length < 6 && Math.random() < 0.3) {
      var far = null, fd = -1;
      p.hand.forEach((c) => { var d = (c.r - rank + 13) % 13; if (c.r !== rank && d > fd) { fd = d; far = c; } });
      if (far) pick.push(far);
    }
    return pick;
  }
  // 次に回ってくるまで最も遠い数字のカードを嘘で出す
  var best = null, bd = -1;
  p.hand.forEach((c) => { var d = (c.r - rank + 13) % 13; if (d > bd) { bd = d; best = c; } });
  return best ? [best] : [];
}
var DOUBT = {
  key: "doubt",
  name: "ダウト",
  howto: "指定の数字として1〜4枚を裏向きで出す。嘘もOK。怪しいと思ったら「ダウト！」をクリック",
  ui: "multi",
  setup(M) {
    var deck = shuffle(trumpDeck(0));
    dealAll(M, deck);
    M.players.forEach((p) => dbtSort(p.hand));
    M.d = {pile: [], rank: 1, last: null, end: 0, bots: [], turns: 0};
    setTurn(M, rint(M.players.length));
  },
  act(M, pi, a) {
    var p = M.players[pi];
    if (a.type === "doubt") {
      if (M.phase !== "doubt" || !M.d.last) return "今はダウトできません。";
      if (M.d.last.pi === pi) return "自分にはダウトできません。";
      dbtResolve(M, pi);
      return true;
    }
    if (M.turn !== pi) return "あなたの番ではありません。";
    if (M.phase !== "turn") return "ダウト受付が終わるまで待ってください。";
    if (a.type !== "play") return `1〜${M.opt.maxCards} 枚選んで「出す」をクリックしてください。`;
    var cards = findCards(p.hand, a.ids || []);
    if (!cards || !cards.length) return "先に出すカードをクリックして選んでください。";
    if (cards.length > (M.opt.maxCards || 4)) return `出せるのは最大 ${M.opt.maxCards} 枚です。`;
    removeCards(p.hand, cards);
    if (M.d.known) M.d.known = M.d.known.filter((k) => !cards.some((c) => c.id === k.id));
    M.d.pile = M.d.pile.concat(cards); M.d.last = {pi, cards, rank: M.d.rank};
    addLog(M, `${p.name}: 「${RANK_TXT[M.d.rank]}」を ${cards.length} 枚`, true, COL.text);
    // ダウトできる人間がいなければ受付時間を短縮（CPU だけの待ち時間を減らす）
    var humanCanDoubt = M.players.some((q, qi) => qi !== pi && !q.out && q.pid && !q.auto), win = (humanCanDoubt ? CFG.timing.doubtSec : Math.min(1.5, CFG.timing.doubtSec)) * 1000;
    M.d.end = now() + win;
    M.hold = true;
    setPhase(M, "doubt");
    // CPU のダウト判断
    M.d.bots = [];
    M.players.forEach((b, bi) => {
      if (bi === pi || b.out || !b.bot) return;
      var pl = dbtLieProb(M, bi, pi, M.d.rank, cards.length), left = p.hand.length;
      // 上がり間際は甘く、場が大きいとき（外すと痛い）は慎重に
      var th = left === 0 ? 0.3 : left <= 2 ? 0.45 : 0.6;
      th += Math.min(0.2, M.d.pile.length * 0.01);
      var sure = pl >= 0.999;
      if (sure || (pl > th && Math.random() < 0.85)) M.d.bots.push({pi: bi, at: now() + (sure ? rnd(300, Math.min(1500, win - 200)) : rnd(Math.min(900, win / 2), win - 200))});
    });
    return true;
  },
  tick(M, t) {
    if (M.phase !== "doubt") return;
    for (var q of M.d.bots) { if (t >= q.at && !M.players[q.pi].out) return dbtResolve(M, q.pi); }
    if (t >= M.d.end) dbtNoDoubt(M);
  },
  timeout(M, pi) { var c = dbtChoose(M, pi, false); if (c.length) DOUBT.act(M, pi, {type: "play", ids: c.map((x) => x.id)}); },
  bot(M, pi) { var c = dbtChoose(M, pi, true); if (c.length) DOUBT.act(M, pi, {type: "play", ids: c.map((x) => x.id)}); },
  info(M) {
    var C = COL, out = [S("次の数字: ", C.dim), S(RANK_TXT[M.d.rank], C.gold, true, "16px"), S(`   場: ${M.d.pile.length} 枚\n`, C.dim)];
    if (M.phase === "doubt" && M.d.last) { var L = M.d.last, secs = secsLeft(M.d.end); out.push(S(`${M.players[L.pi].name} が「${RANK_TXT[L.rank]}」を ${L.cards.length} 枚  ダウト？ 残り${secs}秒\n`, C.accent, true)); }
    return out;
  },
  center(M) {
    // 宣言された数字か、次に出す数字を大きいカードで見せる。右は場にたまったカード
    var L = M.phase === "doubt" ? M.d.last : null, rk = L ? L.rank : M.d.rank;
    return {
      cards: [{id: "n" + rk, t: "T", s: "S", r: rk}], plain: true, halo: L ? [235, 60, 60] : null,
      label: L ? [S(`「${RANK_TXT[rk]}」を ${L.cards.length} 枚`, PINK, true)] : [S("次に出す数字", "#ffd24a", true)],
      deck: `場 ${M.d.pile.length}枚`,
    };
  },
  buttons(M, pi) {
    var b = [];
    if (M.phase === "doubt" && M.d.last && M.d.last.pi !== pi) b.push(btn("doubt", "hand", "KeyC", "ダウト！"));
    b = b.concat(NAV_BTNS, [SEL_BTN]);
    if (M.turn === pi && M.phase === "turn") b.push(btn("play", "check", "KeyZ", `「${RANK_TXT[M.d.rank]}」として出す`));
    return b;
  },
  hint(M, pi) {
    if (M.phase === "doubt") return M.d.last && M.d.last.pi !== pi ? "嘘だと思ったら「ダウト！」をクリック" : "ダウト待ち...";
    return M.turn === pi ? `1〜4 枚クリックで選び「出す」（「${RANK_TXT[M.d.rank]}」として出す）` : "自分の番を待ってください";
  },
  title(M, place) { return place === 1 ? "優勝" : place + "位"; },
};

var GAME_HANDLERS = {daifugo: DAIFUGO, oldmaid: OLDMAID, uno: UNO, doubt: DOUBT};

/* ==== [9] RENDER  3Dメッシュ / HUD / ボタン */
// base: 見える人が決まっているメッシュ（VISBASE の説明を参照）
function createMesh(type, opts, pos, info, base) {
  var id = null;
  // 屋内（ホールの屋根の下）では Box が暗く見えるので、色に合わせて少し自己発光させる
  var gl = CFG.render.glow;
  if (type === "Box" && gl && opts.diffuseColor && !opts.emissiveColor) opts.emissiveColor = opts.diffuseColor.map((c) => Math.round(c * gl));
  try { id = api.attemptCreateMeshEntity(type, opts, ""); } catch (e) { logErr("createMesh", e); }
  if (!id) return null;
  setPos(id, pos[0], pos[1], pos[2]);
  info.id = id;
  MESH[id] = info;
  MESH_COUNT++;
  if (base) VISBASE[id] = base;
  hideFromOthers(id, info.t);
  if (TABLES[info.t]) TABLES[info.t].meshN++;
  return id;
}
function killMesh(id) {
  if (!id) return;
  delete VISBASE[id];
  dropMesh(id);
  if (MESH[id]) { if (TABLES[MESH[id].t]) TABLES[MESH[id].t].meshN--; delete MESH[id]; MESH_COUNT--; }
}
/* ---- 見える範囲: 座っている卓のメッシュだけを見せる（席についていない人には、試合前の席の目印だけ。CFG.render.showOthers で全部見せる） ----
 *   VISBASE[id] = { own: 本人だけ見える, hf: この人には見せない, hs: [この人たちには見せない] }（手札など、もともと見える人が決まっているメッシュ） */
var VISBASE = {};
function showOthers() { return CFG.render.showOthers; } // ボード卓・モノポリー・カタンからも使う
function seatHides(pid, t, id) {
  if (BG.isSeated(pid) || MONO.isSeated(pid) || CATAN.isSeated(pid) || LIFE.isSeated(pid)) return true;
  var p = PL[pid];
  if (p && p.t >= 0) return p.t !== t;
  return !showOthers() && !(MESH[id] && MESH[id].type === "seat" && !TABLES[t].match);
}
function baseSee(id, pid) {
  if (nearHide(pid, id)) return false;
  if (MESH[id] && MESH[id].type === "seat" && meshUi() && PL[pid] && PL[pid].t === MESH[id].t && !TABLES[MESH[id].t].match) return false;
  var b = VISBASE[id];
  if (!b) return true;
  if (b.own) return b.own === pid;
  if (b.hs) return b.hs.indexOf(pid) < 0;
  return b.hf !== pid;
}
function hideFromOthers(id, t) {
  setAll(id, "canSee", false); // あとから入ってきた人にも見えないように、全員に隠してから、見せる人にだけ見せる
  for (var pid in PL) if (!seatHides(pid, t, id) && baseSee(id, pid)) setFor(pid, id, "canSee", true);
}
// 立っている人の右側に出すのは、いちばん近い卓の様子だけ（取り合いにならないように）
function nearGame(pid) {
  var p = PL[pid], a, k, b = "", d = 1e9;
  if (BG.isSeated(pid) || MONO.isSeated(pid) || CATAN.isSeated(pid) || LIFE.isSeated(pid) || (p && p.t >= 0)) return "";
  if (p && p.watch >= 0) return "card";
  a = {bg: BG.dist(pid), mono: MONO.dist(pid), catan: CATAN.dist(pid), life: LIFE.dist(pid)};
  for (k in a) if (a[k] < d) { d = a[k]; b = k; }
  return b;
}
// 表示を手放したとき: 次に出す卓が、同じ内容でも書き直すようにする
function hudFreed(pid) {
  if (PL[pid]) PL[pid].hudKey = "";
  BG.dirtyHud(pid); MONO.dirtyHud(pid); CATAN.dirtyHud(pid); LIFE.dirtyHud(pid);
}
// 着席状態が変わった人だけ付け直す（updateUi から呼ぶ）
function refreshCardVis(p) {
  var key = `${p.t}:${p.s}${p.t >= 0 && TABLES[p.t].match ? "m" : ""}|${BG.isSeated(p.pid) ? "b" : ""}${MONO.isSeated(p.pid) ? "m" : ""}${CATAN.isSeated(p.pid) ? "c" : ""}${LIFE.isSeated(p.pid) ? "l" : ""}`;
  // 立っている人: 試合が始まった卓の席の目印を隠し、終わったらまた見せる
  var open = p.t < 0 ? TABLES.map((T) => T.match ? 1 : 0).join("") : "", all = key !== p.visKey;
  if (!all && open === p.visOpen) return;
  p.visKey = key; p.visOpen = open;
  for (var id in MESH) if (all || MESH[id].type === "seat") setFor(p.pid, id, "canSee", !seatHides(p.pid, MESH[id].t, id) && baseSee(id, p.pid));
}
function labelObj(content, bg, border) {
  var o = {content};
  if (content.fit) o.fit = content.fit;
  if (content.en) o.en = content.en;
  if (bg) o.backgroundColor = bg;
  if (border && CFG.render.labelSetting === "nameTagInfo") o.border = {colour: border, style: "solid"};
  return o;
}

// 席の目印
function seatMarkerPos(T, si) {
  var s = T.seats[si], R = CFG.render;
  if (R.handFlat) return [T.c[0] + s.dir[0] * R.markerDist, T.c[1] + 0.2, T.c[2] + s.dir[1] * R.markerDist];
  var d = snapDir(s.dir), u = [-d[1], d[0]], side = R.fanWidth / 2 + 0.25;
  return [T.c[0] + s.dir[0] * (T.r - 0.3) + u[0] * side, T.c[1] + 0.2, T.c[2] + s.dir[1] * (T.r - 0.3) + u[1] * side];
}
// 着席中の人には、手札を並べる場所にある席の目印・裏向きの束を見せない
function nearHide(pid, id) {
  var m = MESH[id], p = PL[pid];
  if (!m || !p) return false;
  var T = TABLES[m.t];
  if (m.cd != null) {
    var vs = p.t === m.t ? T.seats[p.s] : null; // 場のカード: 自分の向きの組だけ見せる
    if (vs && T.match && playerIndex(T.match, pid) >= 0) return snapDir(vs.dir) + "" !== m.cd;
    return !m.c0;
  }
  if (m.sd == null || p.t !== m.t || !CFG.render.handFlat) return false;
  if (!T.seats[p.s]) return false;
  var d = snapDir(T.seats[p.s].dir), o = T.seats[m.sd].dir;
  return d[0] * o[0] + d[1] * o[1] > 0.4;
}
function renderSeats(T) {
  var R = CFG.render, M = T.match;
  for (var si = 0; si < T.seats.length; si++) {
    var seat = T.seats[si];
    if (!seat.marker) {
      seat.marker = createMesh("BloxdBlock", {blockName: R.seatBlocks.empty, size: 0.3, hideDist: R.hideDist + 16}, seatMarkerPos(T, si), {type: "seat", t: T.i, s: si, sd: si});
      seat.mBlock = R.seatBlocks.empty + 0.3; seat.mKey = "";
      if (!seat.marker) continue;
      setAll(seat.marker, "interactable", true);
      setAll(seat.marker, "interactionPrompt", "ここに座る");
    }
    var pl = null, pi = -1;
    if (M) for (var k = 0; k < M.players.length; k++) if (M.players[k].si === si) { pl = M.players[k]; pi = k; }
    var name = pl ? pl.name : seat.pid ? prec(seat.pid).name : seat.bot || "", isTurn = M && !M.over && pi >= 0 && M.turn === pi;
    var block = !name ? R.seatBlocks.empty : pl && pl.out ? R.seatBlocks.out : isTurn ? R.seatBlocks.turn : (pl && pl.bot) || (!pl && seat.bot) ? R.seatBlocks.bot : R.seatBlocks.human, txt;
    if (pl && !pl.out) txt = null; // 試合中は、裏向きの束の上に名前と枚数を出す
    else if (!name) txt = M ? null : [S((si + 1) + "番席 空き", "#c3ccd3", true)]; // 試合中の空席はラベルを出さない
    else {
      txt = [S(si + 1 + " ", "#c3ccd3", true), S(name, WHITE, true)];
      if (pl) txt.push(S(`  ${pl.place}位`, "#9ccc65", true)); else if (T.state === "vote" && T.votes[seat.pid]) txt.push(S("  投票済", "#9ccc65", true));
      if (isTurn) txt.unshift(S("> ", "#ffd24a", true));
    }
    if (M && R.handFlat) txt = null; // 試合中の名前・枚数・順位は、中央の組（renderCenterFor）で出す
    if (txt) txt.forEach((q) => { q.style.fontSize = "17px"; });
    var msz = M && R.handFlat ? 0.02 : 0.3, look = block + msz, key = JSON.stringify(txt) + look + (seat.pid || "");
    if (key !== seat.mKey) {
      seat.mKey = key;
      if (look !== seat.mBlock) { try { api.updateMeshEntity(seat.marker, "BloxdBlock", {blockName: block, size: msz, hideDist: R.hideDist + 16}); } catch (e) {} seat.mBlock = look; }
      var lo = txt ? labelObj(txt, isTurn ? "#6a4300" : COL.tagBg, isTurn ? "#ffb300" : null) : null;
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
  "0": ["111", "101", "101", "101", "111"], "1": ["1", "1", "1", "1", "1"], "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"], "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "001", "010", "010"], "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"], A: ["010", "101", "111", "101", "101"], J: ["001", "001", "001", "101", "111"],
  Q: ["1110", "1010", "1010", "1110", "0011"], K: ["101", "110", "100", "110", "101"], "+": ["000", "010", "111", "010", "000"],
};
var ICON = {
  skip: ["01110", "10011", "10101", "11001", "01110"],
  rev: ["00100000100", "01110000100", "11111000100", "00100000100", "00100000100", "00100000100", "00100000100", "00100011111", "00100001110", "00100000100"], // 上向きと下向きの矢印
};
// マークは長方形 [左, 上, 幅, 高さ] を重ねて描く（7×7 ドット）
var SUIT_RECTS = {
  H: [[0, 0, 3, 3], [4, 0, 3, 3], [1, 1, 5, 3], [2, 3, 3, 2], [3, 5, 1, 1]], D: [[3, 0, 1, 7], [2, 1, 3, 5], [1, 2, 5, 3], [0, 3, 7, 1]],
  S: [[3, 0, 1, 7], [2, 1, 3, 4], [1, 2, 5, 3], [0, 3, 7, 2]], C: [[2, 0, 3, 2], [0, 2, 3, 3], [4, 2, 3, 3], [3, 1, 1, 6]],
};
var SUIT_PIX = {
  J: ["0111110", "1111111", "1001001", "1001001", "1111111", "0101010", "0101010"], // ジョーカー（ババ）: どくろ
};
var RECT_CACHE = {};
// 1 のマスを長方形にまとめる（メッシュ数を減らす）
function pixRects(rows) {
  var key = rows.join("/");
  if (RECT_CACHE[key]) return RECT_CACHE[key];
  var a = rowRects(rows), b = rowRects(rows[0].split("").map((_, x) => rows.map((r) => r[x]).join("")));
  return (RECT_CACHE[key] = b.length < a.length ? b.map((r) => ({x: r.y, y: r.x, w: r.h, h: r.w})) : a);
}
function rowRects(rows) {
  var h = rows.length, w = rows[0].length, used = {}, out = [], on = (x, y) => rows[y][x] === "1" && !used[y * w + x];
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
      out.push({x, y, w: ww, h: hh});
    }
  return out;
}
// 文字の色の部品だけで描く（on）か、板に台紙の色を重ねて穴に見せる（off）か、部品が少ないほう
function pixParts(rows) {
  var on = pixRects(rows), off = pixRects(rows.map((r) => r.replace(/./g, (c) => c === "1" ? "0" : "1")));
  if (off.length + 1 >= on.length) return {on, off: []};
  return {on: [{x: 0, y: 0, w: rows[0].length, h: rows.length}], off};
}
// 1 つの絵の部品（rects があればそのまま、なければマス目 rows から作る）
function layerParts(l) { return l.rects ? {on: l.rects.map((q) => ({x: q[0], y: q[1], w: q[2], h: q[3]})), off: []} : pixParts(l.rows); }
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
//   left: 重ねて並べるとき（右側が次のカードに隠れるので、左に寄せる）
function faceSpec(c, suits, lite, left) {
  var R = CFG.render, W = R.cardW, H = R.cardH, m = R.faceMargin, x0 = -W / 2 + m, yt = H / 2 - m, L = [];
  // 横の中央にそろえて描く。大きさはカードの幅に収まるまで
  var addText = (rows, block, y, px0) => { var px = Math.min(px0 || R.glyphPx, (W - 2 * m) / rows[0].length); L.push({rows, block, px, x: left ? x0 : (-rows[0].length * px) / 2, y}); return rows.length * px; }, B = R.glyphBlocks;
  if (c.t === "U") {
    var white = c.c === "Y" ? B.black : B.white, // 黄色の上の白い字は見づらいので黒にする
      body = R.unoBody[c.c];
    var spec = {frame: R.unoEdge, inner: body, layers: L};
    if (c.v === "W" || c.v === "W4") {
      // 4色の四角（本家の楕円の代わり）。+4 はその上に「+4」と書く
      var h4 = c.v === "W4" ? addText(textRows("+4"), white, yt, 1) + R.suitGap : 0, q2 = Math.min((W - 2 * m) / 2, (H - 2 * m - h4) / 2);
      if (lite && h4) return spec;
      ["R", "B", "Y", "G"].forEach((k, i) => L.push({rows: ["1"], block: B.uno[k], px: q2, x: (left ? x0 : -q2) + (i % 2) * q2, y: (h4 ? yt - h4 : q2) - Math.floor(i / 2) * q2}));
      return spec;
    }
    if (c.v === "D2") { var two = textRows("+2"); addText(two, white, left ? yt : ((W - 2 * m) / two[0].length) * 2.5, 1); return spec; }
    var rows = c.v === "S" ? ICON.skip : c.v === "R" ? ICON.rev : textRows(c.v), px = left ? R.unoPx * 0.75 : R.unoPx;
    addText(rows, white, left ? yt : (Math.min(px, (W - 2 * m) / rows[0].length) * rows.length) / 2, px);
    return spec;
  }
  var blk = isJoker(c) ? B.joker : isRedSuit(c) ? B.red : B.black;
  // 上に数字、その下にマークを、どちらも大きく描く
  var hgt = addText(textRows(isJoker(c) ? "JK" : RANK_TXT[c.r]), blk, yt, suits ? null : R.glyphPx * 1.35), sx = left ? x0 : -R.suitPx * 3.5, sy = yt - hgt - R.suitGap;
  if (suits) L.push(isJoker(c) ? {rows: SUIT_PIX.J, block: blk, px: R.suitPx, x: sx, y: sy} : {rects: SUIT_RECTS[c.s], block: blk, px: R.suitPx, x: sx, y: sy});
  return {frame: isJoker(c) ? R.frameJoker : isRedSuit(c) ? R.frameRed : R.frameBlack, inner: R.faceWhite, layers: L};
}
var COST_CACHE = {};
function cardCost(c, suits, lite) {
  var k = (c.t === "U" ? c.c + c.v : c.s + c.r) + (suits ? "s" : lite ? "l" : "");
  if (COST_CACHE[k] == null) {
    var n = lite ? 1 : 2; // 台紙 +（ふちがあるときは）内側の面
    faceSpec(c, suits, lite).layers.forEach((l) => { var pp = layerParts(l); n += pp.on.length + pp.off.length; });
    COST_CACHE[k] = n;
  }
  return COST_CACHE[k];
}

// 向き: upright(立てる, d=表面が向く水平方向) / flat(寝かせる)
function cardAxes(d, flat) { var mir = CFG.render.mirrorFaces ? -1 : 1; if (flat) return {N: [0, 1, 0], U: [mir, 0, 0], V: [0, 0, -1]}; return {N: [d[0], 0, d[1]], U: [-d[1] * mir, 0, d[0] * mir], V: [0, 1, 0]}; }
// 卓の上に寝かせたカードの向き（d の席に座った人から正しく読める向き）
function flatAxes(d) { var a = cardAxes(d, false); return {N: [0, 1, 0], U: a.U, V: [-d[0], 0, -d[1]]}; }
function axisSize(ax, a, b, c) { return [0, 1, 2].map((i) => Math.abs(ax.U[i]) * a + Math.abs(ax.V[i]) * b + Math.abs(ax.N[i]) * c); }
function vadd(p, ax, n, u, v) { return [0, 1, 2].map((i) => p[i] + ax.N[i] * n + ax.U[i] * u + ax.V[i] * v); }
function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function anchorFix(off, size) { if (CFG.render.meshAnchor === "bottom") off[1] -= size[1] / 2; return off; }
// カード1枚分のメッシュ群を作る。opt: { face, suits, owner(本人のみ表示), hideFor(この人には隠す), info }
function buildCard(T, card, pos, ax, opt) {
  var R = CFG.render, g = {parts: [], pos: pos.slice(), body: null};
  var add = (type, mopts, off, size) => {
    var id = createMesh(type, mopts, [pos[0] + off[0], pos[1] + off[1], pos[2] + off[2]], opt.info || {type: "part", t: T.i},
      opt.owner ? {own: opt.owner} : opt.hideFor ? {hf: opt.hideFor} : opt.hs && opt.hs.length ? {hs: opt.hs} : null);
    if (!id) return false;
    g.parts.push({id, off, box: type === "Box" ? mopts : null});
    return id;
  };
  var spec = opt.face ? faceSpec(card, opt.suits, opt.lite, opt.left) : null;
  var plain = !spec && opt.tagFace ? faceSpec(card, false) : null; // メッシュが足りない札: 面の色だけ塗って、文字は名札で出す
  var bodyCol = spec ? (opt.lite ? spec.inner : spec.frame) : plain ? plain.inner : card && card.t === "U" ? R.backUno : R.backTrump, bs = axisSize(ax, R.cardW, R.cardH, R.cardT);
  g.body = add("Box", {width: bs[0], height: bs[1], depth: bs[2], diffuseColor: bodyCol, hideDist: R.hideDist}, anchorFix([0, 0, 0], bs), bs);
  if (!g.body) return g;
  g.edge = !!spec && !opt.lite;
  g.uno = !card || card.t !== "U" ? 0 : card.c === "Y" ? 2 : 1; // 暗くするときの dimCard の番号
  if (plain && opt.tagAt) g.tag = add("Box", {width: 0.04, height: 0.02, depth: 0.04, diffuseColor: bodyCol, hideDist: R.hideDist}, vsub(opt.tagAt, opt.goal || pos), [0.04, 0.02, 0.04]);
  if (spec) {
    opt.info = {type: "part", t: T.i, cd: (opt.info || {}).cd, c0: (opt.info || {}).c0};
    // 枠の内側の白い面
    var is = axisSize(ax, R.cardW - 2 * R.border, R.cardH - 2 * R.border, R.faceT);
    if (!opt.lite && !add("Box", {width: is[0], height: is[1], depth: is[2], diffuseColor: spec.inner || R.faceWhite, hideDist: R.hideDist}, anchorFix(vadd([0, 0, 0], ax, R.cardT / 2 + R.faceT / 2, 0, 0), is), is)) return g;
    for (var L of spec.layers) {
      var pp = layerParts(L), rs = pp.on.concat(pp.off);
      for (var ri = 0; ri < rs.length; ri++) {
        var r = rs[ri], hole = ri >= pp.on.length, cu = L.x + (r.x + r.w / 2) * L.px, cv = L.y - (r.y + r.h / 2) * L.px, sz = axisSize(ax, r.w * L.px, r.h * L.px, R.pixT);
        var off = vadd([0, 0, 0], ax, R.cardT / 2 + R.faceT + R.pixT / 2 + (L.z || 0) * 0.012 + (hole ? 0.012 : 0), cu, cv);
        if (hole) { if (!add("Box", {width: sz[0], height: sz[1], depth: sz[2], diffuseColor: spec.inner || R.faceWhite, hideDist: R.hideDist}, anchorFix(off, sz), sz)) return g; continue; }
        if (!add("BloxdBlock", {blockName: L.block, size: sz, hideDist: R.hideDist}, anchorFix(off, sz), sz)) return g;
      }
    }
  }
  return g;
}
// カードの色を変える。"" = ふつう / "dim" = 今は出せない（暗く） / "sel" = 選んだカード（ふちを緑に）
function tintCard(g, tint) {
  if ((g.tint || "") === tint) return;
  g.tint = tint;
  g.parts.forEach((q, i) => {
    if (!q.box) return; // 字は動かさない（暗い面の上でも読めるように）
    var R = CFG.render, o = {}, col = tint === "sel" && !i && g.edge ? R.selEdge : q.box.diffuseColor.map((c) => Math.round(c * (tint === "dim" ? R.dimCard[g.uno || 0] : 1)));
    for (var k in q.box) o[k] = q.box[k];
    o.diffuseColor = col;
    o.emissiveColor = col.map((c) => Math.round(c * (R.glow || 0)));
    reshape(q.id, "Box", o);
  });
}
function moveCard(g, pos) {
  if (Math.abs(g.pos[0] - pos[0]) + Math.abs(g.pos[1] - pos[1]) + Math.abs(g.pos[2] - pos[2]) < 0.001) return;
  g.pos = pos.slice();
  for (var q of g.parts) { var o = q.off; setPos(q.id, pos[0] + o[0], pos[1] + o[1], pos[2] + o[2]); }
}
/* ---- 引いたカードの演出: 山札 → 手札。本人には表向きのカードが、ほかの人には裏向きのカードが飛ぶ ---- */
var DECK = {u: 0.5, w: 0.52}; // 山札の位置（中心から右へ）と大きさ
function deckPos(T, d) { return vadd(T.c.slice(), flatAxes(d), 0.18, DECK.u, CFG.render.centerV); }
// 席の向き d の人から、名札が卓の上の点（右 u, 奥 v）に重なって見える置き場所
function tagSpot(T, d, u, v) { var R = CFG.render, K = CFG.camera, y = 0.02, k = (y + R.tagLift) / K.height, back = -(T.r + K.back); return vadd(T.c.slice(), flatAxes(d), y, u - u * k, v + (back - v) * k - R.tagBack); }
function flyAt(a, from, to) {
  var k = clamp((now() - a.t0) / Math.max(1, a.ms || CFG.render.drawMs), 0, 1), e = 1 - (1 - k) * (1 - k); // 最後をゆっくり
  return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + Math.sin(k * Math.PI) * 0.35, from[2] + (to[2] - from[2]) * e];
}
function animTable(T) {
  var V = T.view;
  stageTick(T);
  for (var i = V.fly.length - 1; i >= 0; i--) {
    var f = V.fly[i], p = flyAt(f, f.from, f.to);
    if (now() >= f.t0 + (f.ms || CFG.render.drawMs)) { killMesh(f.id); V.fly.splice(i, 1); } else if (now() >= f.t0) setPos(f.id, p[0], p[1], p[2]);
  }
  for (var v of V.seatv) {
    if (v && v.moving) {
      v.moving = false;
      for (var id in v.faces) {
        var g = v.faces[id];
        if (!g.anim) continue;
        moveCard(g, flyAt(g.anim, g.anim.from, g.goal));
        if (now() >= g.anim.t0 + CFG.render.drawMs) { g.anim = null; moveCard(g, g.goal); } else v.moving = true;
      }
    }
  }
}
// ほかの人から見える裏向きのカードを飛ばす（見る向きごとに 1 枚）
function renderFx(T, M) {
  var R = CFG.render, fx = M.fx || [];
  M.fx = [];
  if (!R.drawMs) return;
  fx.forEach((f) => {
    var p = M.players[f.pi], seat = p && T.seats[p.si];
    if (!seat) return;
    if (p.pid) click(p.pid, 0.4, 1.5);
    centerDirs(T, M).forEach((d, i) => {
      if (T.view.fly.length >= 12) return;
      var from = deckPos(T, d), bs = axisSize(flatAxes(d), R.cardW, R.cardH, 0.03), id = boxMesh(bs, M.key === "uno" ? R.backUno : R.backTrump, from, {type: "part", t: T.i, cd: d + "", c0: !i}, p.pid ? {hs: [p.pid]} : null);
      if (!id) return;
      T.view.fly.push({id, from, to: [T.c[0] + seat.dir[0] * R.stackDist, T.c[1] + 0.12, T.c[2] + seat.dir[1] * R.stackDist], t0: f.at});
    });
  });
}
/* ---- ババ抜きの演出（中央で大きく見せるカード）----
 *   view: { pid, d } = その人だけに見える 1 組 / { d, hs, c0 } = 同じ向きに座っている人たちに見える 1 組（hs の人には見せない） */
function stageViews(T, M, know) {
  var out = [];
  know.forEach((pid) => { var p = PL[pid], s = p && p.t === T.i ? T.seats[p.s] : null; if (s) out.push({pid, d: snapDir(s.dir)}); });
  centerDirs(T, M).forEach((d, i) => {
    var other = M.players.some((q) => q.pid && know.indexOf(q.pid) < 0 && T.seats[q.si] && snapDir(T.seats[q.si].dir) + "" === d + "");
    if (other || !i) out.push({pid: null, d, hs: know, c0: !i}); // 先頭の組は、席についていない人にも見せる
  });
  return out;
}
function stagePos(T, d, u, low) { return vadd(T.c.slice(), flatAxes(d), low ? 0.12 : 0.55, u, low ? 0 : 0.12); }
function stageKill(T, name) {
  T.view.stage = (T.view.stage || []).filter((q) => { if (name && q.name !== name) return true; killCard(q.g); return false; });
}
function stageClear(T) { stageKill(T, null); }
// fn(view) -> { card, face, big, w(幅の倍率), from, to, ms, arc, shake } か null（その人の分は今のまま）
function stageSet(T, name, views, fn) {
  if (!CFG.render.meshes) return;
  var made = [];
  views.forEach((v) => {
    var o = fn(v), vk = v.pid || "d" + v.d;
    if (!o) return;
    var fresh = scaledRender(o.big ? 2 : CFG.render.handScale[1], () => {
      if (o.w) CFG.render.cardW *= o.w;
      return buildCard(T, o.card, o.from, flatAxes(v.d), {face: !!o.face, suits: views.length < 4, owner: v.pid, hs: v.hs, info: {type: "part", t: T.i, cd: v.d + "", c0: !!v.c0}});
    });
    made.push({name, vk, v, g: fresh, from: o.from, to: o.to || o.from, t0: now(), ms: o.ms || 0, arc: o.arc || 0, shake: o.shake || 0});
  });
  // 新しいカードを出してから古いカードを消す（ちらつき防止）
  var kinds = {}, whole = false;
  made.forEach((q) => { kinds[q.vk] = 1; });
  whole = made.length === views.length;
  T.view.stage = (T.view.stage || []).filter((q) => { if (q.name !== name || !(whole || kinds[q.vk])) return true; killCard(q.g); return false; }).concat(made);
}
function stageMove(T, name, to, ms) {
  (T.view.stage || []).forEach((q) => {
    if (q.name !== name) return;
    q.from = q.g.pos.slice(); q.to = to(q.v); q.t0 = now(); q.ms = ms; q.arc = 0; q.shake = 0;
  });
}
function stageTick(T) {
  (T.view.stage || []).forEach((q) => {
    var k = q.ms ? clamp((now() - q.t0) / q.ms, 0, 1) : 1, e = 1 - (1 - k) * (1 - k), s = q.shake ? Math.sin(now() / 28) * q.shake : 0;
    moveCard(q.g, [0, 1, 2].map((i) => q.from[i] + (q.to[i] - q.from[i]) * e + (i === 1 ? Math.sin(k * Math.PI) * q.arc : s)));
  });
}
// 裏向きのカードを、中央と席のあいだで飛ばす（配る・ペアを捨てる）
function omFly(M, pi, back, wait, ms) {
  var R = CFG.render, T = M.T, seat = T.seats[M.players[pi].si];
  if (!R.meshes || !R.drawMs || !seat || T.view.fly.length >= 18) return;
  var bs = axisSize(flatAxes(snapDir(seat.dir)), R.cardW, R.cardH, 0.03), a = [T.c[0], T.c[1] + 0.15, T.c[2]], b = omSeatPos(M, pi), id = boxMesh(bs, R.backTrump, back ? b : a, {type: "part", t: T.i});
  if (id) T.view.fly.push({id, from: back ? b : a, to: back ? a : b, t0: now() + wait, ms});
}
function killCard(g) {
  if (!g) return;
  for (var q of g.parts) killMesh(q.id);
  g.parts = [];
}

function seatView(T, si) { var v = T.view.seatv[si]; if (!v) v = T.view.seatv[si] = {owner: null, faces: {}, stack: null, stackKey: "", cursor: null, backs: []}; return v; }
function killSeatHand(T, si) {
  var v = T.view.seatv[si];
  if (!v) return;
  for (var k in v.faces) killCard(v.faces[k]);
  v.backs.forEach(killCard);
  killMesh(v.stack);
  killMesh(v.cursor);
  killMesh(v.tray);
  killMesh(v.rim);
  killButtons(v);
  T.view.seatv[si] = null;
}
function clearTableView(T) {
  for (var si = 0; si < T.view.seatv.length; si++) killSeatHand(T, si);
  T.view.seatv = [];
  for (var k in T.view.centers) killCenter(T, k);
  T.view.fly.forEach((f) => killMesh(f.id));
  T.view.fly = [];
  stageClear(T);
}

function snapDir(d) { return Math.abs(d[0]) >= Math.abs(d[1]) ? [d[0] > 0 ? 1 : -1, 0] : [0, d[1] > 0 ? 1 : -1]; }
// 手札の大きさの倍率: 枚数が少ないほど大きくする
function handK(n, far) {
  var R = CFG.render;
  if (!R.handFlat) return 1;
  if (far) return n <= R.flatPerRow ? R.handScale[1] : 1;
  return R.handScale[n <= R.handBig ? 0 : 1];
}
// 手札の並べ方。flat: 左から右・上の段から下の段へ、まっすぐ並べる（多いときだけ少し重ねる）
//   far: 見る人（seat）から見て卓の奥に並べる（ババ抜きで引く相手のカード）
function fanPos(T, seat, k, n, far) {
  var R = CFG.render, d = snapDir(seat.dir), flat = R.handFlat, ax = flat ? flatAxes(d) : cardAxes(d, false), k0 = handK(n, far), cw = R.cardW * k0, ch = R.cardH * k0, width = flat ? R.flatWidth : R.fanWidth;
  var perRow = flat ? Math.max(n <= R.flatPerRow ? n : Math.ceil(n / 2), 1) : Math.max(1, Math.floor((width - R.cardW) / R.minStep) + 1);
  var rows = Math.ceil(n / perRow), row = Math.floor(k / perRow), inRow = row < rows - 1 ? perRow : n - row * perRow, idx = k - row * perRow, gap = flat ? R.flatGap : 0.03;
  var step = perRow > 1 ? Math.min(cw + gap, (width - cw) / ((flat ? perRow : inRow) - 1 || 1)) : 0, off = (idx - (inRow - 1) / 2) * step;
  if (flat) {
    var rh = ch + gap;
    var v = (far ? R.flatFar : -R.flatFront) + ch / 2 + (rows - 1 - row) * rh; // + が奥
    var lift = R.handLift + (step < cw ? idx * R.flatLayer : 0);
    return {pos: vadd([T.c[0], T.c[1] + R.cardT / 2, T.c[2]], ax, lift, off, v), ax, d, flat: true, k: k0, w: step * (perRow - 1) + cw, h: rows * rh - gap, u: off, v, left: step < cw * 0.8};
  }
  var base = [T.c[0] + seat.dir[0] * (T.r - R.fanInset), T.c[1] + R.cardH / 2 + 0.01 + row * R.rowRise, T.c[2] + seat.dir[1] * (T.r - R.fanInset)];
  return {pos: vadd(base, ax, -row * 0.3 + (idx - (inRow - 1) / 2) * R.fanDepth, off, 0), ax, d, k: 1};
}

/* 場のカードだけ大きく描くため、描画設定を一時的に拡大して呼ぶ */
function scaledRender(k, fn) {
  var R = CFG.render;
  if (k === 1) return fn();
  var big = {};
  for (var f in R) big[f] = R[f];
  ["cardW", "cardH", "border", "faceMargin", "glyphPx", "unoPx", "suitPx", "suitGap"].forEach((f) => { big[f] = R[f] * k; });
  CFG.render = big;
  try { return fn(); } finally { CFG.render = R; }
}
// 場のカードと山札は、見る人の向きごとに 1 組ずつ作り、同じ向きの人にだけ見せる
function killCenter(T, k) {
  var C = T.view.centers[k];
  if (!C) return;
  C.cards.forEach(killCard);
  ["halo", "tag", "deck", "deckTag"].forEach((f) => killMesh(C[f]));
  for (var i in C.names) killMesh(C.names[i].id);
  delete T.view.centers[k];
}
function fitted(toks, w, max) { toks.fit = [{min: 14, pad: 0.3, unit: 0.0105}, w, max]; return toks; } // 英語にしたときの幅と大きさの上限を覚えておく
// 幅 w（ブロック）に収まるいちばん大きい文字にする
function fitToks(toks, w, max) {
  var n = 0;
  toks.forEach((t) => { for (var i = 0; i < t.str.length; i++) n += t.str[i] === " " ? 0.3 : t.str.charCodeAt(i) < 256 ? 0.62 : 1; });
  var px = Math.round(clamp((w - 0.3) / (Math.max(1, n) * 0.0105), 14, max)) + "px";
  toks.forEach((t) => { t.style.fontSize = px; });
  return fitted(toks, w, max);
}
function tagName(name) { return name.slice(0, /^[\x00-\xff]*$/.test(name) ? 9 : 6); }
function countTok(pl) { var n = pl.hand.length; return pl.out ? S(pl.place + "位", "#9ccc65", true) : S(n + "枚", n <= 1 ? "#ff9a8f" : n <= 3 ? "#ffb74d" : WHITE, true); }
// 席 si の名札を出す所 [右, 奥]（席の向き d の人から見て）
function nameSpot(T, d, si) {
  var R = CFG.render, o = T.seats[si].dir, ax = flatAxes(d), u = o[0] * ax.U[0] + o[1] * ax.U[2], v = o[0] * ax.V[0] + o[1] * ax.V[2], s = u < 0 ? -1 : 1;
  if (v > 0.4 && Math.abs(u) > 0.7) return [s * R.farTag[0], R.farTag[1]]; // 奥の斜めの席
  if (v > 0.4) return [Math.abs(u) > 0.2 ? s * Math.max(Math.abs(u) * R.stackDist, 1.02) : 0, v * R.stackDist];
  if (v < -0.9) return R.ownTag; // 真正面の席
  var q = v < -0.4 ? R.nearTag : R.sideTag;
  return [s * q[0], q[1]];
}
// 試合中の人間の席の向き（重複なし）
function centerDirs(T, M) {
  var out = [];
  M.players.forEach((p) => {
    if (!p.pid || !T.seats[p.si]) return;
    var d = snapDir(T.seats[p.si].dir);
    if (!out.some((o) => o + "" === d + "")) out.push(d); // 同じ向きの人は 1 組を共有する
  });
  return out.length ? out : [[0, 1]];
}
function renderCenter(T, M) {
  var V = T.view, dirs = centerDirs(T, M), keep = {};
  dirs.forEach((d, i) => { keep[d + (i ? "" : "*")] = d; }); // * = 席についていない人にも見せる組
  for (var k in V.centers) if (!keep[k]) killCenter(T, k);
  for (var j in keep) renderCenterFor(T, M, j, keep[j]);
}
// 中央に並べるカードの大きさと間隔 [倍率, 間隔]（左右の席の名札にかからない幅に収める）
function centerFit(n, scale) { var W = CFG.render.cardW, k = scale || (n <= 2 ? CFG.render.centerScale : n === 3 ? 1.5 : n <= 5 ? 1.3 : 1.1); return [k, n > 1 ? Math.min(W * k + 0.05, (1.86 - W * k) / (n - 1)) : 0]; }
// 中央のカードを何枚まで並べるか（見る向きが多いときは代表の 1 枚だけ）
function centerCards(T, M, info) { var c = info.cards || [], most = Math.floor(9 / centerDirs(T, M).length); if (c.length <= Math.max(1, most)) return c; return [c.filter((q) => !isJoker(q))[0] || c[0]]; }
function centerCost(T, M) { var info = M.H.center(M); return centerDirs(T, M).length * (centerCards(T, M, info).length * 13 + 5 + M.players.length); }
function renderCenterFor(T, M, key, cdir) {
  var R = CFG.render, C = T.view.centers[key] || (T.view.centers[key] = {cards: [], key: "", halo: null, haloKey: "", tag: null, tagKey: "", deck: null, deckTag: null, deckKey: "", names: {}});
  var info = M.H.center(M), mi = (type) => ({type, t: T.i, cd: cdir + "", c0: key.indexOf("*") >= 0}), cax = flatAxes(cdir), base = T.c.slice(), spot = (u, v) => tagSpot(T, cdir, u, v);
  var dot = (u, v) => createMesh("Box", {width: 0.04, height: 0.02, depth: 0.04, diffuseColor: [20, 28, 34], hideDist: R.hideDist}, spot(u, v), mi("part"));
  var cards = centerCards(T, M, info), fit = centerFit(cards.length, info.scale), cv = info.v == null ? R.centerV : info.v, cu = info.deck ? -0.36 : 0;
  // 場のカード
  var ck = cards.map((c) => c.id).join() + "|" + fit;
  if (ck !== C.key) {
    C.cards.forEach(killCard);
    C.key = ck;
    C.cards = cards.map((c, i) => scaledRender(fit[0], () => buildCard(T, c, vadd(base, cax, 0.05 + i * 0.05, cu + (i - (cards.length - 1) / 2) * fit[1], cv), cax, {face: true, suits: !info.plain, info: mi("pile")})));
  }
  // カードのまわりの色のふち（UNO の今の色など）
  var hk = info.halo && cards.length ? info.halo.join() : "";
  if (hk !== C.haloKey) {
    killMesh(C.halo);
    C.halo = null; C.haloKey = hk;
    if (hk) { var hs = axisSize(cax, R.cardW * fit[0] + 0.24, R.cardH * fit[0] + 0.24, 0.02); C.halo = boxMesh(hs, info.halo, vadd(base, cax, 0.025, cu, cv), mi("part")); }
  }
  // 場の説明の札（カードの奥。カードがないときは中央）
  var label = info.label && info.label.length ? info.label : null, half = cards.length ? (R.cardH * fit[0]) / 2 + 0.3 : 0, many = info.cards && cards.length < info.cards.length;
  if (many) label = [S(info.cards.length + "枚 ", WHITE, true)].concat(info.cards.reduce((a, c) => a.concat(cardToks(c, "tag"), [S(" ", WHITE)]), []), label || []);
  var lk = label ? JSON.stringify(label) + half : "";
  if (lk !== C.tagKey) {
    if (C.tag && (C.tagHalf !== half || !label)) { killMesh(C.tag); C.tag = null; }
    C.tagKey = lk; C.tagHalf = half;
    if (label && !C.tag) C.tag = dot(info.deck && cards.length ? -0.1 : 0, cv + half);
    if (C.tag) setAll(C.tag, R.labelSetting, labelObj(fitToks(label, cards.length ? 2.6 : 1.9, 20), info.bg || COL.tagBg));
  }
  // 山札（ダウトでは、場にたまったカード）
  if (info.deck) {
    if (!C.deck) {
      var ds = axisSize(cax, DECK.w, R.cardH * 1.25, 0.14);
      C.deck = boxMesh(ds, M.key === "uno" ? R.backUno : R.backTrump, vadd(base, cax, 0.07, DECK.u, cv), mi(info.pickDeck ? "deck" : "part"));
      C.deckTag = dot(DECK.u, cv); C.deckKey = "";
    }
    if (C.deckTag && C.deckKey !== info.deck) {
      C.deckKey = info.deck;
      var dt = info.deck.split(" ");
      dt = fitToks([S(dt[0] + " ", "#c3ccd3", true), S(dt[1], WHITE, true)], 1, 17);
      dt.en = [dt[0], {str: info.deck.replace(/\D/g, ""), style: dt[1].style}];
      setAll(C.deckTag, R.labelSetting, labelObj(dt, "#11161b"));
    }
  }
  // 全員の名前と残り枚数（手番の人は金色、ババ抜きで引かれる人は赤）
  var tgt = M.key === "oldmaid" && M.turn >= 0 && !M.over ? omTarget(M) : -1;
  M.players.forEach((p, pi) => {
    if (!T.seats[p.si]) return;
    var N = C.names[pi] || (C.names[pi] = {id: null, key: ""}), sp = nameSpot(T, cdir, p.si), turn = pi === M.turn && !M.over && !p.out, say = M.d.say && M.d.say.pi === pi ? M.d.say.text : "";
    var nk = [p.name, p.hand.length, p.out, p.place, turn, pi === tgt, say].join("|");
    if (nk === N.key) return;
    if (!N.id) N.id = dot(sp[0], sp[1]);
    if (!N.id) return;
    N.key = nk;
    var tok = say ? [S(`「${say}」`, "#ffe082", true)] : [S(tagName(p.name) + " ", turn ? "#ffd24a" : WHITE, true), countTok(p)];
    if (!say && !p.out) tok.en = [tok[0], {str: "" + p.hand.length, style: tok[1].style}]; // 英語の名札は枚数を数字だけにする（長いとボタンに重なる）
    setAll(N.id, R.labelSetting, labelObj(fitToks(tok, 1.95, 19), say ? "#5b2a86" : turn ? "#6a4300" : pi === tgt ? "#7a1c1c" : COL.tagBg, turn ? "#ffd24a" : pi === tgt ? PINK : null));
  });
}

// 手札の下に敷く板（本人にだけ見える）。自分の番のときはふちが金色になる
function drawTray(T, v, p, fp, turn) {
  var R = CFG.render, on = fp && fp.flat, z = null, sig = "";
  if (on) { z = [Math.max(fp.w, 1.6) + 0.26, fp.h + 0.22]; sig = z.map((a) => a.toFixed(2)).join() + fp.d; }
  if (v.traySig !== sig) {
    killMesh(v.tray);
    killMesh(v.rim);
    v.tray = v.rim = null; v.rimOn = null; v.traySig = sig;
    if (on) [["rim", 0.1, 0.012, R.trayEdge], ["tray", 0, 0.03, R.tray]].forEach((q) => {
      var s = axisSize(fp.ax, z[0] + q[1], z[1] + q[1], 0.012), o = {width: s[0], height: s[1], depth: s[2], diffuseColor: q[3], hideDist: R.hideDist};
      var id = v[q[0]] = createMesh("Box", o, vadd(T.c.slice(), fp.ax, q[2], 0, -R.flatFront + fp.h / 2), {type: "part", t: T.i}, {own: p.pid});
      if (!id) return;
      v[q[0] + "O"] = o;
    });
  }
  if (v.rim && v.rimOn !== turn) {
    v.rimOn = turn;
    var o = v.rimO, col = turn ? R.trayTurn : R.trayEdge;
    reshape(v.rim, "Box", {width: o.width, height: o.height, depth: o.depth, hideDist: o.hideDist, diffuseColor: col, emissiveColor: col.map((c) => Math.round(c * (R.glow || 0)))});
  }
}

/* ---- 卓の上の 3D ボタン（本人にだけ見える）: 試合中の操作、投票、ルール設定、結果 ----
 *   ボタン 1 つ = { id: 押したときの動作（onButton に渡す）, txt, sub: 2 行目, on: 押せる色か, px, col, u, v, w, h, y, plain: 字だけ, plate: 板だけ } */
var GREY = [95, 105, 120], DARK = [70, 78, 88], GREEN = [30, 150, 70], RED = [205, 45, 45], BLUE = [40, 100, 200], GOLD = [190, 125, 20];
var TBTN = {play: ["出す", GREEN], draw: ["引く", BLUE], pass: ["パス", GREY], doubt: ["ダウト！", RED], uno: ["UNO！", RED], mix: ["まぜる", GREY]};
var GAME_COL = {daifugo: GOLD, oldmaid: [120, 60, 170], uno: [200, 45, 45], doubt: BLUE};
var OPT_SHORT = {fillTo: "人数", turnSec: "持ち時間", jokers: "ジョーカー", handSize: "最初の手札", drawUntil: "出せるまで引く", stack: "+2/+4 重ね", unoPenalty: "UNO忘れの罰", playUntilOne: "最後まで続ける", tempo: "演出"};
var OPT_EN = {fillTo: "Players", turnSec: "Time", jokers: "Jokers", handSize: "Hand", drawUntil: "Redraw", stack: "Stack", unoPenalty: "UNO fine", playUntilOne: "Play all", tempo: "Pace"}; // ボタンの英語は短く
var OPT_UNIT = {fillTo: "人", turnSec: "秒", jokers: "枚", handSize: "枚", unoPenalty: "枚"};
// カードの卓を 3D ボタンだけで操作するか（メッシュを使えない設定のときはキー操作のボタンを出す）
function meshUi() { return CFG.render.meshes && CFG.render.handFlat; }
function leaveBtn(pr) { var ask = pr.leaveAsk; return {id: "leave", txt: ask ? "本当に？" : "席を立つ", on: true, px: 15, col: ask ? RED : GREY, u: -3.4, v: 0.3, w: 1.05, h: 0.36, y: 0.06}; }
function tableButtons(T, M, pi, pr, n) {
  var list = [], R = CFG.render;
  if (!pr || !meshUi()) return list;
  if (T.state === "result") return resultBoard(T, M).concat(leaveBtn(pr));
  if (M.over || M.players[pi].out) return [leaveBtn(pr)];
  if (M.phase === "color") { // 中央に 4 色を大きく並べる
    if (pi === M.turn) UNO_COLORS.forEach((k, i) => list.push({id: "c_" + k, txt: UNO_COLOR_NAME[k], on: true, px: 22, col: COL.unoRGB[k], u: i % 2 ? 0.42 : -0.42, v: R.centerV + (i < 2 ? 0.32 : -0.32), w: 0.8, h: 0.6, y: 0.2}));
    return list.concat(leaveBtn(pr));
  }
  var give = M.phase === "give" && pi === M.turn ? M.d.give : null;
  M.H.buttons(M, pi).forEach((b) => {
    if (!TBTN[b.id] || (b.id === "play" && M.H.ui !== "multi")) return; // UNO とババ抜きはカードのクリックでそのまま出す・引く
    var s = pr.sel.length, on = b.id !== "play" || (give ? s === give.n : s > 0);
    var txt = b.id === "draw" && M.d.stack ? M.d.stack + "枚 引く" : b.id !== "play" ? TBTN[b.id][0] : give ? (on ? `${give.n}枚 ${give.seven ? "渡す" : "捨てる"}` : `あと${give.n - s}枚選ぶ`) : s ? s + "枚 出す" : "出す";
    list.push({id: b.id, txt, on, px: 20, col: on ? TBTN[b.id][1] : DARK, w: give ? 1.7 : 0.9, y: 0.06});
  });
  var one = n <= R.flatPerRow; // 手札が 1 段のときは場所が空くので大きくする
  list.forEach((b, i) => { b.u = (i - (list.length - 1) / 2) * 1; b.h = one ? 0.46 : 0.27; b.v = one ? -0.56 : -0.45; });
  return list.concat(leaveBtn(pr));
}
// 結果: 中央の板に順位を並べる（ババ抜きの最後の演出が残っている間は出さない）
function resultBoard(T, M) {
  if ((T.view.stage || []).length) return [];
  var n = M.places.length, dv = 0.26, top = 0.28 + (n * dv) / 2;
  return [
    {id: "plate", txt: "", on: true, plate: true, col: [20, 28, 34], u: 0, v: 0.28, w: 1.66, h: (n + 1) * dv + 0.12, y: 0.2},
    {id: "head", txt: "結果", on: true, plain: true, px: 18, tc: "#ffd24a", u: 0, v: top, w: 1.5, h: dv, y: 0.2},
  ].concat(M.places.map((pi, i) => {
    var p = M.players[pi], en = enNth(i + 1) + " " + tagName(p.pid ? p.name : tr(p.name)), et = " " + tr(M.H.title(M, i + 1, n));
    return {id: "r" + i, en: en.length + et.length < 19 ? en + et : en, txt: `${i + 1}位 ${tagName(p.name)} ${M.H.title(M, i + 1, n)}`, on: true, plain: true, fit: 1.86, px: 17, tc: i ? WHITE : "#ffd24a", u: 0, v: top - (i + 1) * dv, w: 1.5, h: dv, y: 0.2};
  }));
}
// 試合前: 投票の画面と、ルール設定の画面
function lobbyButtons(T, pid, pr) {
  var own = T.owner === pid, L = [], cnt = {}, start = {id: "start", txt: T.state === "idle" ? "投票を始める" : "すぐ開始", on: own, px: 20, col: own ? GREEN : DARK};
  var put = (list, v, h, w) => { list.forEach((b, i) => { b.u = (i - (list.length - 1) / 2) * (w + 0.1); b.v = v; b.w = w; b.h = h; b.y = 0.06; L.push(b); }); };
  if (pr.page === "rules") {
    var tab = pr.tab || "t";
    put([["t", "テーブル"], ["daifugo", "大富豪"], ["uno", "UNO"], ["oldmaid", "ババ抜き"]].map((q) => ({id: "tab_" + q[0], txt: q[1], on: true, px: 17, col: q[0] === tab ? GOLD : DARK})), 1.05, 0.4, 1.05);
    var k = 0;
    RULE_OPTS.forEach((o, i) => {
      if (o[0] !== tab) return;
      var v = optGet(T, o), txt = `${OPT_SHORT[o[1]] || o[2].split(": ")[1]} ${o[1] === "tempo" ? ["", "ゆっくり", "ふつう", "はやい"][v] : optText(v) + (OPT_UNIT[o[1]] || "")}`;
      L.push({id: "o" + i, txt, en: OPT_EN[o[1]] && OPT_EN[o[1]] + " " + (o[1] === "tempo" ? ["", "slow", "normal", "fast"][v] : optText(v)), tip: o[4], on: own, fit: 1.52, px: 17, col: v === false ? GREY : o[3] ? BLUE : GREEN, u: ((k % 3) - 1) * 1.6, v: 0.5 - Math.floor(k / 3) * 0.5, w: 1.52, h: 0.42, y: 0.06});
      k++;
    });
    put([{id: "page_vote", txt: "戻る", on: true, px: 20, col: GREY}, start], -2.05, 0.44, 1.5);
    return L;
  }
  for (var q in T.votes) cnt[T.votes[q]] = (cnt[T.votes[q]] || 0) + 1;
  L.push({id: "head", txt: T.votes[pid] ? "投票しました（変更もできます）" : "遊びたいゲームをクリック", on: true, plain: true, px: 20, tc: "#ffd24a", u: 0, v: 1.22, w: 3, h: 0.3, y: 0.06});
  enabledGames().forEach((g, i) => {
    var mine = T.votes[pid] === g;
    L.push({id: "v_" + g, txt: GAME_HANDLERS[g].name, sub: `${cnt[g] || 0}票${mine ? "  投票中" : ""}`, hot: mine, on: true, px: 28, col: mine ? GREEN : GAME_COL[g] || BLUE, u: i % 2 ? 1.1 : -1.1, v: 0.5 - Math.floor(i / 2) * 0.98, w: 2.1, h: 0.9, y: 0.06});
  });
  put([start, {id: "page_rules", txt: "ルール設定", on: true, px: 20, col: BLUE}], -1.4, 0.48, 2.1);
  put([{id: "rank", txt: pr.lbUntil ? "ランキングを閉じる" : "ランキング・成績", on: true, px: 17, col: GOLD}, {id: "leave", txt: "席を立つ", on: true, px: 17, col: GREY}], -1.98, 0.44, 2.1);
  return L;
}
function killButtons(v) {
  (v.btns || []).forEach((b) => { killMesh(b.id); killMesh(b.tag); killMesh(b.sub); });
  v.btns = []; v.btnSig = "";
}
// 名札の幅を測って、ボタンからはみ出さない文字の大きさにする
function btnToks(b, txt, px, col, lite) { var t = [S(txt, col, true, px + "px")]; if (b.en && txt === b.txt) t.en = [{str: b.en, style: t[0].style}]; return b.fit || lite ? fitToks(t, b.fit || Math.max(b.w, 1), px) : fitted(t, Math.max(b.w, 1), px); }
// v: 作ったメッシュを覚えておく所, d: 本人の席の向き, lite: メッシュを節約する（名札だけで作る）
function drawBtnList(T, v, pid, d, list, lite) {
  var R = CFG.render, ax = flatAxes(d), K = CFG.camera, back = -(T.r + K.back), sig = pid + d + (lite ? "l" : "") + list.map((b) => [b.id, b.u, b.v, b.w, b.h, b.sub != null]).join("|"), own = {own: pid};
  if (v.btnSig !== sig) {
    killButtons(v);
    v.btnSig = sig;
    v.btns = list.map((b) => {
      var s = axisSize(ax, b.w, b.h, 0.08), top = b.y + 0.04, k = top / (K.height - top), pos = vadd(T.c.slice(), ax, b.y, b.u, b.v);
      var info = () => b.plain || b.plate ? {type: "part", t: T.i} : {type: "btn", t: T.i, own: pid, act: b.id, rect: cardRect(pos, d, b.w, b.h), y: pos[1] + 0.04};
      var o = {width: s[0], height: s[1], depth: s[2], diffuseColor: b.col, hideDist: R.hideDist};
      var dot = (dv, inf) => { // 名札は、ボタンの上の面にちょうど重なって見える所に置く
        return createMesh("Box", {width: 0.012, height: 0.01, depth: 0.012, diffuseColor: b.col || [20, 28, 34], hideDist: R.hideDist}, tagSpot(T, d, b.u * (1 + k), b.v + dv + (b.v + dv - back) * k), inf, own);
      };
      var q = {o, key: "", id: null, tag: null, sub: null};
      if (!b.plain && (!lite || b.plate)) q.id = createMesh("Box", o, pos, info(), own);
      if (q.id && !b.plate) { setFor(pid, q.id, "interactable", true); setFor(pid, q.id, "interactionPrompt", b.txt); }
      if (!b.plate) q.tag = dot(b.sub != null && !lite ? b.h * 0.16 : 0, q.id ? {type: "part", t: T.i} : info());
      if (b.sub != null && !lite) q.sub = dot(-b.h * 0.27, {type: "part", t: T.i});
      return q;
    });
  }
  list.forEach((b, i) => {
    var q = v.btns[i], key = [b.txt, b.sub, b.on, b.col, b.px, b.tc].join();
    if (q.key === key) return;
    q.key = key;
    if (q.id) {
      var o = {};
      for (var f in q.o) o[f] = q.o[f];
      o.diffuseColor = b.col;
      o.emissiveColor = b.col.map((c) => Math.round(c * (R.glow || 0)));
      reshape(q.id, "Box", o);
    }
    var bg = b.plain ? COL.tagBg : `rgb(${b.col.map((c) => Math.round(c * 0.62)).join()})`, col = b.tc || (b.on ? WHITE : "#c3ccd3");
    var clear = b.plain && b.y > 0.1; // 板の上の字は、地の色なし
    if (q.tag) setAll(q.tag, R.labelSetting, labelObj(btnToks(b, b.txt + (lite && b.sub ? " " + b.sub : ""), b.px, col, lite), clear ? "rgba(20, 28, 34, 0)" : bg));
    if (q.sub) setAll(q.sub, R.labelSetting, labelObj(fitted([S(b.sub, b.hot ? "#ffe03a" : WHITE, true, "16px")], b.w, 16), bg));
  });
}
function drawButtons(T, M, pi, v, pr, n) {
  var p = M.players[pi], d = snapDir(T.seats[p.si].dir), list = p.pid ? tableButtons(T, M, pi, pr, n) : [];
  drawBtnList(T, v, p.pid, d, list);
  // 中央に重なるボタン・結果を出しているあいだは、下にある名札を本人にだけ隠す
  var C = T.view.centers[d + ""] || T.view.centers[d + "*"], hide = [];
  if (C && list.some((b) => b.plate)) hide = [C.deckTag, C.tag]; else if (C && M.phase === "color" && pi === M.turn) hide = [C.deckTag];
  hide = hide.filter((id) => !!id);
  if ((v.hidTags || []).join() !== hide.join()) {
    (v.hidTags || []).forEach((old) => { if (hide.indexOf(old) >= 0 || !MESH[old]) return; delete VISBASE[old]; setFor(p.pid, old, "canSee", !seatHides(p.pid, T.i, old) && baseSee(old, p.pid)); });
    hide.forEach((id) => { VISBASE[id] = {hf: p.pid}; setFor(p.pid, id, "canSee", false); });
    v.hidTags = hide;
  }
}
// 試合をしていないときの画面（投票・ルール設定）。座っている人ごとに出す
function renderLobby(T, off) {
  var V = T.view.lobby || (T.view.lobby = []), R = CFG.render, busy = 0, hs = seatedHumans(T).length;
  TABLES.forEach((t2) => { if (t2.match || seatedHumans(t2).length) busy++; });
  // 使えるメッシュを卓で分け、足りなければ名札だけの軽いボタンにする
  var room = (R.lobbyMeshCap - TABLES.length * 6 - BG.meshCount() - MONO.meshCount() - CATAN.reserve() - LIFE.reserve() - AIM.count()) / Math.max(1, busy);
  for (var si = 0; si < T.seats.length; si++) {
    var pid = off || !meshUi() ? null : T.seats[si].pid, v = V[si];
    if (v && v.pid !== pid) { killButtons(v); v = V[si] = null; }
    if (!pid) continue;
    if (!v) v = V[si] = {pid, btns: [], btnSig: ""};
    drawBtnList(T, v, pid, snapDir(T.seats[si].dir), lobbyButtons(T, pid, prec(pid)), hs * 46 > room);
  }
}

function renderHands(T, M) {
  var R = CFG.render;
  // ババ抜き: 引く人（人間）には、相手の手札を裏向きで1枚ずつ表示して選ばせる
  var omTi = -1, drawer = null;
  if (M.H.interactor && M.turn >= 0 && !M.over) { omTi = omTarget(M); drawer = omTi >= 0 ? M.H.interactor(M, omTi) : null; if (!drawer) omTi = -1; }
  // メッシュ予算: ロビー上限と卓上限の小さい方
  // 試合中の卓でロビー上限を均等に分ける
  var active = 0;
  TABLES.forEach((t2) => { if (t2.match || seatedHumans(t2).length) active++; });
  var markers = 0;
  TABLES.forEach((t2) => { markers += t2.seats.length; });
  var fair = Math.floor((R.lobbyMeshCap - markers) / Math.max(1, active)) + T.seats.length;
  var others = MESH_COUNT - (T.meshN || 0) + BG.meshCount() + MONO.meshCount() + CATAN.reserve() + LIFE.reserve() + AIM.count(); // ボードゲーム・モノポリー・カタン・人生ゲームの分も差し引く
  var budget = Math.min(R.maxMeshesPerTable, fair, R.lobbyMeshCap - others), fixed = T.seats.length + 1 + centerCost(T, M);
  M.players.forEach((p, pi) => { if (!p.out && p.hand.length) fixed += pi === omTi ? p.hand.length + 2 : 1; });
  var om = M.key === "oldmaid", pushTi = om && !M.over && !M.d.sc ? omTarget(M) : -1; // pushTi: 今引かれる人（自分のカードをつき出せる）
  if (om) fixed += (centerDirs(T, M).length < 3 ? 36 : 24) * centerDirs(T, M).length; // 中央で大きく見せるカードの分を空けておく
  var humans = M.players.filter((p) => p.pid && !p.out && p.hand.length);
  fixed += M.key === "uno" ? 8 + 2 * humans.length : M.key === "doubt" ? 4 + 2 * humans.length : om ? 2 * humans.length : 4; // 卓の上のボタンの分
  fixed += 2 * humans.length; // 「席を立つ」
  var share = humans.length ? Math.floor(Math.max(0, budget - fixed) / humans.length) : 0;

  for (var pi = 0; pi < M.players.length; pi++) {
    var p = M.players[pi], si = p.si, seat = T.seats[si], v = T.view.seatv[si];
    if (v && v.owner !== p.pid) { killSeatHand(T, si); v = null; }
    v = seatView(T, si);
    v.owner = p.pid;
    var n = p.out ? 0 : om && M.d.show ? Math.min(M.d.show, p.hand.length) : p.hand.length; // ババ抜きの配り始めは 1 枚ずつ増える
    var pr = p.pid ? PL[p.pid] : null;

    // --- 本人用の表向きカード（本人にだけ見える） ---
    var plan = {};
    if (p.pid && n) {
      var left = share - 3; // カーソルと、下に敷く板の分
      // 0: 名札の文字 / 1: 数字だけ（ふちなし） / 2: ふち付き / 3: ふち + マーク。全部に数字を描けなければ、そろえて名札にする
      var all = p.hand.slice(0, n), lite = all.reduce((a, c) => a + cardCost(c, false, true), 0), lv0 = lite <= left ? 1 : 0;
      all.forEach((c) => { plan[c.id] = lv0; });
      left = lv0 ? left - lite : 0;
      [2, 3].forEach((lv) => {
        if (lv === 3 && !R.suitIcons) return;
        p.hand.forEach((c) => {
          if (plan[c.id] !== lv - 1) return;
          var extra = cardCost(c, lv === 3) - cardCost(c, false, lv === 2);
          if (extra > left || (lv === 3 && extra <= 0)) return;
          plan[c.id] = lv;
          left -= extra;
        });
      });
    }
    var keep = {}, myTurn = pi === M.turn && !M.over, play = p.pid && myTurn && M.H.playable ? M.H.playable(M, pi) : null;
    drawTray(T, v, p, n && p.pid ? fanPos(T, seat, 0, n) : null, myTurn);
    for (var k = 0; k < n && p.pid; k++) {
      var card = p.hand[k];
      if (om && (card.id === M.d.grab || card.id === M.d.grab2)) continue; // 演出で中央へ動いているカード
      var fp = fanPos(T, seat, k, n), sel = pr && pr.sel.indexOf(card.id) >= 0;
      var up = pi !== pushTi ? 0 : M.d.push === card.id ? 0.3 : M.d.hov === card.id ? 0.13 : 0; // 引く人が指しているカード・つき出したカードは持ち上がる
      var pos = up && fp.flat ? vadd(fp.pos, fp.ax, 0.09, 0, up) : fp.flat ? vadd(fp.pos, fp.ax, sel ? 0.07 : 0, 0, sel ? R.liftSelected * 1.6 : 0) : [fp.pos[0], fp.pos[1] + (sel ? R.liftSelected : 0), fp.pos[2]];
      var mode = plan[card.id], g = v.faces[card.id], an = g ? g.anim : null;
      if (!g && R.drawMs && R.handFlat) (M.fx || []).forEach((f) => { if (f.pi === pi && f.id === card.id) an = {from: deckPos(T, fp.d), t0: f.at}; });
      if (g && (g.mode !== mode || g.k !== fp.k || g.left !== fp.left || g.d + "" !== fp.d + "")) { killCard(g); g = null; }
      if (!g) {
        g = scaledRender(fp.k, () => buildCard(T, card, an ? flyAt(an, an.from, pos) : pos, fp.ax, {face: mode > 0, lite: mode === 1, tagFace: true, left: fp.left, goal: pos, tagAt: fp.flat ? tagSpot(T, fp.d, fp.u, fp.v) : null, suits: mode === 3, owner: p.pid, info: {type: "card", t: T.i, s: si, cid: card.id, k0: fp.k}}));
        g.mode = mode; g.k = fp.k;
        g.left = fp.left; g.d = fp.d;
        g.inter = null; g.lbl = ""; g.anim = an;
        v.faces[card.id] = g;
      } else if (!g.anim) moveCard(g, pos);
      g.goal = pos;
      if (g.anim) v.moving = true;
      keep[card.id] = true;
      if (!g.body) continue;
      tintCard(g, sel ? "sel" : play && !play[card.id] ? "dim" : "");
      // 文字が描けなかったカードは名札ラベルで表示
      if (mode === 0 && !g.lbl) { g.lbl = "1"; setFor(p.pid, g.tag || g.body, R.labelSetting, labelObj(tinyToks(card), tagBg(card))); }
      var who = M.H.interactor && pi !== pushTi ? null : p.pid;
      if (g.inter !== who) {
        if (!who) setFor(g.inter, g.body, "interactable", false);
        if (who) { setFor(who, g.body, "interactable", true); setFor(who, g.body, "interactionPrompt", om ? "つき出す / 戻す" : M.H.ui === "single" ? "カードを出す" : "カードを選択"); }
        g.inter = who;
      }
    }
    for (var id in v.faces) if (!keep[id]) { killCard(v.faces[id]); delete v.faces[id]; }

    drawButtons(T, M, pi, v, pr, n);
    // --- カーソル（本人にだけ見える金色の目印） ---
    var showCur = pr && n && (M.H.ui !== "pick" || pi === pushTi);
    if (showCur) {
      var ci = clamp(pr.cursor, 0, n - 1), cfp = fanPos(T, seat, ci, n);
      // 寝かせた手札: カードのまわりに金色の枠を出す。立てた手札: 足元に目印
      var csel = pr.sel.indexOf(p.hand[ci].id) >= 0, cup = om && M.d.push === p.hand[ci].id ? 0.3 : om && M.d.hov === p.hand[ci].id ? 0.13 : 0;
      var cs = cfp.flat ? axisSize(cfp.ax, R.cardW * cfp.k + 0.15, R.cardH * cfp.k + 0.15, 0.016) : [0.08, 0.08, 0.08];
      var cpos = cfp.flat ? vadd(cfp.pos, cfp.ax, -R.cardT / 2 - 0.012 + (csel ? 0.07 : cup ? 0.09 : 0), 0, csel ? R.liftSelected * 1.6 : cup) : vadd([cfp.pos[0], T.c[1] + 0.04, cfp.pos[2]], cfp.ax, 0.12, 0, 0);
      if (v.cursor && v.curK !== cfp.k) { // 手札の大きさが変わったら、枠も作り直す
        killMesh(v.cursor);
        v.cursor = null;
      }
      v.curK = cfp.k;
      if (!v.cursor) v.cursor = createMesh("Box", {width: cs[0], height: cs[1], depth: cs[2], diffuseColor: [255, 170, 0], emissiveColor: [200, 110, 0], hideDist: R.hideDist}, cpos, {type: "part", t: T.i}, {own: p.pid}); else
        setPos(v.cursor, cpos[0], cpos[1], cpos[2]);
    } else if (v.cursor) { killMesh(v.cursor); v.cursor = null; }

    // --- ババ抜きで引かれる側: 裏向きカードを並べ、引く人が右クリックで選ぶ ---
    var nb = pi === omTi ? n : 0;
    while (v.backs.length > nb) killCard(v.backs.pop());
    for (var b = 0; b < nb; b++) {
      var bp = R.handFlat ? fanPos(T, T.seats[PL[drawer] ? PL[drawer].s : si] || seat, b, n, true) : fanPos(T, seat, b, n); // 引く人の正面に並べる
      var bpos = bp.flat ? bp.pos : vadd(bp.pos, bp.ax, -0.01, 0, 0), bg = v.backs[b], bid = p.hand[b].id, base = bpos;
      if (bid === M.d.grab) { // 抜かれたカードの場所は空けておく
        killCard(bg);
        v.backs[b] = null;
        continue;
      }
      if (bp.flat && !M.d.sc) bpos = vadd(bpos, bp.ax, M.d.push === bid || M.d.hov === bid ? 0.1 : 0, 0, M.d.push === bid ? -0.26 : 0); // つき出されたカードは引く人の方へ、指しているカードは少し浮く
      var bk = bp.d + (R.handFlat ? drawer : "") + bp.k; // 並べたカードは引く人にだけ見せる（ほかの人の手札と重なるため）
      if (bg && bg.d !== bk) { killCard(bg); bg = null; }
      if (!bg) {
        bg = v.backs[b] = scaledRender(bp.k, () => buildCard(T, p.hand[b], bpos, bp.ax, {face: false, owner: R.handFlat ? drawer : null, hideFor: p.pid, info: {type: "card", t: T.i, s: si, k: b, k0: bp.k}}));
        bg.k = bp.k; bg.inter = null; bg.d = bk;
      } else moveCard(bg, bpos);
      bg.base = base;
      if (bg.body && bg.inter !== drawer) {
        if (bg.inter) setFor(bg.inter, bg.body, "interactable", false);
        setFor(drawer, bg.body, "interactable", true);
        setFor(drawer, bg.body, "interactionPrompt", M.H.interactPrompt);
        bg.inter = drawer;
      }
    }

    // --- 他の人から見える裏向きの束（本人には見えない） ---
    var showStack = n > 0 && (nb === 0 || R.handFlat);
    var hideS = [p.pid, omTi >= 0 && R.handFlat && drawer !== p.pid ? drawer : null].filter(Boolean); // 引く人には、並べたカードと重なる束を見せない
    if (showStack) {
      var sfp = fanPos(T, seat, 0, 1);
      if (sfp.flat) sfp.pos = [T.c[0] + seat.dir[0] * R.stackDist, T.c[1] + R.cardT / 2, T.c[2] + seat.dir[1] * R.stackDist];
      var w = Math.min(R.fanWidth, R.cardW + Math.min(n, 13) * (sfp.flat ? 0.05 : 0.11)), ss = axisSize(sfp.ax, w, R.cardH, 0.04 + Math.min(n, 20) * 0.004);
      var spos = sfp.flat ? vadd(sfp.pos, sfp.ax, ss[1] / 2 - R.cardT / 2, 0, 0) : vadd(sfp.pos, sfp.ax, -0.05, 0, 0), sk = ss.join(",") + spos.join(",") + hideS;
      if (v.stack && sk !== v.stackKey) { killMesh(v.stack); v.stack = null; }
      if (!v.stack) { v.stack = boxMesh(ss, M.key === "uno" ? R.backUno : R.backTrump, anchorFix(spos.slice(), ss), {type: "part", t: T.i, sd: si}, {hs: hideS}); v.stackKey = sk; }
    } else if (v.stack) { killMesh(v.stack); v.stack = null; }
  }
}

function renderTable(T) {
  if (!CFG.render.meshes || !T.ready) return;
  renderSeats(T);
  var M = T.match;
  if (!M) { if (Object.keys(T.view.centers).length || T.view.seatv.length) clearTableView(T); renderLobby(T); return; }
  renderLobby(T, true);
  renderCenter(T, M);
  renderHands(T, M);
  renderFx(T, M);
}

/* ----- HUD (RightInfoText / middleTextLower / customButtons) ----- */
function clearHud(p) { p.hudKey = ""; p.midKey = ""; setOpt(p.pid, "RightInfoText", ""); setOpt(p.pid, "middleTextLower", ""); }
function handHud(p, pl, M) {
  var C = COL, out = [S(`あなたの手札（${pl.hand.length}枚）\n`, C.accent, true)], cur = clamp(p.cursor, 0, Math.max(0, pl.hand.length - 1));
  // カードが卓の上にあるときは、カーソルと選択中のカードだけ載せる
  if (CFG.render.meshes && CFG.render.shortHandHud && pl.hand.length) {
    if (M.H.ui !== "pick" && PRESS.keys(p.pid)) { out.push(S(`> ${cur + 1}枚目: `, C.gold, true)); out = out.concat(cardToks(pl.hand[cur], "hud", "15px")); out.push(S("\n")); }
    var sels = pl.hand.filter((c) => p.sel.indexOf(c.id) >= 0);
    if (sels.length) {
      out.push(S("選択中: ", C.good, true));
      sels.forEach((c) => { out = out.concat(cardToks(c, "hud", "15px")); out.push(S(" ")); });
      out.push(S("\n"));
    }
    return out;
  }
  for (var k = 0; k < pl.hand.length; k++) {
    var c = pl.hand[k], sel = p.sel.indexOf(c.id) >= 0, isCur = k === cur && M.H.ui !== "pick", dimmed = M.key === "uno" && M.turn === playerIndex(M, p.pid) && !unoCanPlay(M, c);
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
  var C = COL, M = T.match, out = [S("■ ", C.gold, true, "16px"), S(T.name, C.accent, true, "16px")];
  if (T.state === "idle") { out.push(S("  |  空き\n", C.dim)); out.push(S(p.t === T.i ? "卓の上のボタンで投票\n" : "席の目印か卓をクリックして着席\n", C.text)); return out; }
  if (T.state === "vote") {
    out.push(S(`  |  投票中  残り${secsLeft(T.voteEnd)}秒\n`, C.gold, true));
    out.push(voteBar(T));
    out.push(S("\n"));
    var cnt = {};
    for (var v in T.votes) cnt[T.votes[v]] = (cnt[T.votes[v]] || 0) + 1;
    enabledGames().forEach((k, i) => { var mine = T.votes[p.pid] === k; out.push(S(`${(mine ? "> " : "  ") + GAME_HANDLERS[k].name}   ${cnt[k] || 0}票\n`, mine ? C.good : C.text, mine)); });
    out.push(S(meshUi() ? (p.t === T.i ? "卓の上のボタンをクリックして投票\n" : "席の目印か卓をクリックして参加\n") : CFG.menu.enabled ? "B キーで投票メニューを開く\n" : "B キーを押すたびに投票先が切り替わります\n", C.accent));
    out.push(S(`参加者: ${seatedHumans(T).map((id) => prec(id).name + (id === T.owner ? "（オーナー）" : "")).join(", ")}\n`, C.dim));
    return out;
  }
  if (!M) return out;
  out.push(S(`  |  ${M.H.name}${T.state === "result" ? "  |  結果" : ""}\n`, C.gold, true));
  if (T.state === "result" && T.results) { T.results.forEach((l) => out.push(S(l + "\n", C.text))); out.push(S("まもなく次の投票...\n", C.dim)); return out; }
  var vpi = playerIndex(M, p.pid);
  M.players.forEach((pl, i) => {
    var turn = i === M.turn && !M.over, line = (turn ? "> " : "  ") + pl.name + "  ";
    out.push(S(line, turn ? C.gold : i === vpi ? C.accent : C.text, turn));
    if (pl.pid && CFG.rank.enabled) { var trp = dbGet(pl.pid, "rp"); out.push(S(`[${tierName(trp)}] `, CFG.rank.tiers[tierOf(trp)][2], true, "13px")); }
    out.push(S(pl.out ? pl.place + "位" : pl.hand.length + "枚", pl.out ? C.good : C.text));
    if (pl.auto) out.push(S("（放置）", C.warn));
    out.push(S("\n"));
  });
  out.push(S("──────────────\n", "#6b6b6b"));
  out = out.concat(M.H.info(M, vpi));
  M.log.forEach((l) => out.push(S(l + "\n", C.dim, false, "13px")));
  if (vpi >= 0 && !M.players[vpi].out) { out.push(S("──────────────\n", "#6b6b6b")); out = out.concat(handHud(p, M.players[vpi], M)); }
  return out;
}
function midText(T, p) {
  var M = T.match;
  if (p.t < 0 && (T.state === "idle" || T.state === "vote") && meshUi()) return nearestFreeSeat(T, null) >= 0 ? T.name + ": 席の四角い目印か卓をクリックして座る" : "";
  if (meshUi() && p.t === T.i && (T.state === "idle" || T.state === "vote")) {
    var ho = p.page === "rules" && /^o[0-9]+$/.test(p.hovAct || "") ? RULE_OPTS[Number(p.hovAct.slice(1))] : null;
    if (ho) return ho[4];
    if (p.page === "rules") return T.owner === p.pid ? "クリックで切り替え（カーソルを合わせると説明が出ます）" : "変更できるのはオーナーだけです（カーソルを合わせると説明が出ます）";
    if (T.state === "idle") return "ゲームをクリックすると投票が始まります";
    return `${T.votes[p.pid] ? "投票中: " + GAME_HANDLERS[T.votes[p.pid]].name : "遊びたいゲームをクリックして投票"}  残り${secsLeft(T.voteEnd)}秒`;
  }
  if (T.state === "vote") return p.t === T.i ? (T.votes[p.pid] ? `投票中: ${GAME_HANDLERS[T.votes[p.pid]].name}（B で変更）  残り${secsLeft(T.voteEnd)}秒` : `B キーで投票メニュー  残り${secsLeft(T.voteEnd)}秒`) : "";
  if (!M || T.state !== "play") return "";
  var vpi = playerIndex(M, p.pid), cur = M.turn >= 0 ? M.players[M.turn] : null;
  if (M.key === "doubt" && M.phase === "doubt") return `${vpi >= 0 ? M.H.hint(M, vpi) + "  " : "ダウト受付中  "}残り${secsLeft(M.d.end)}秒`;
  var alt = M.H.aside ? M.H.aside(M, vpi) : "";
  if (alt) return alt;
  if (vpi >= 0 && vpi === M.turn) return `あなたの番  残り${secsLeft(M.deadline)}秒  -  ${M.H.hint(M, vpi)}`;
  if (!cur) return "";
  var who = `${cur.name} の番${cur.bot || cur.auto ? "" : `  残り${secsLeft(M.deadline)}秒`}`;
  if (vpi < 0) return `${T.name}（${M.H.name}）を観戦中  -  ${who}`;
  return who;
}
// どの状態でも G でランキング、B でメニュー（投票中は投票ボタンが B を使う）
function buttonsFor(p) {
  var b = buttonsFor1(p);
  // ピースフルの世界ではクリックが届かないことがあるので、キーでも選べるようにする
  if (AIM.seated(p.pid) && PRESS.calm(p.pid)) {
    b = b.concat([btn("press", "hand", "KeyF", "金色の枠の物を選ぶ")]);
    if (p.t >= 0 && !CFG.cardKeys && meshUi()) b.push(btn("keys", "bars", "KeyH", PRESS.keys(p.pid) ? "キー操作のボタンをしまう" : "キー操作のボタンを出す"));
  }
  return b;
}
function buttonsFor1(p) {
  if (CATAN.isSeated(p.pid)) return CATAN.spare(p.pid); // カタンは盤のまわりの 3D ボタンで操作する（出せなかった物だけ右に出す）
  if (LIFE.isSeated(p.pid)) return LIFE.spare(p.pid);
  if (BG.isSeated(p.pid)) return BG.buttons(p.pid).concat(CFG.rank.enabled ? [btn("rank", "trophy", "KeyG", "ランキング")] : []);
  var b = MONO.isSeated(p.pid) || (p.t < 0 && p.watch < 0 && MONO.near(p.pid)) ? MONO.buttons(p.pid) : buttonsFor0(p);
  if (p.t >= 0 && meshUi() && !PRESS.keys(p.pid) && !MONO.isSeated(p.pid)) return []; // カードの卓は 3D ボタンだけで操作する
  var hasB = b.some((x) => x.keycode === "KeyB");
  if (CFG.menu.enabled && !hasB && !MONO.isSeated(p.pid)) b = b.concat([btn("menu", "bars", "KeyB", "メニュー")]);
  if (CFG.rank.enabled) b = b.concat([btn("rank", "trophy", "KeyG", "ランキング")]);
  if (!AIM.seated(p.pid)) b = b.concat([btn("lang", "globe", "KeyL", isEn(p.pid) ? "日本語" : "English（英語）")]);
  return b;
}
function buttonsFor0(p) {
  if (p.t < 0) {
    if (p.watch >= 0) {
      var W = TABLES[p.watch];
      if (meshUi() && !CFG.cardKeys) return [];
      if ((W.state === "idle" || W.state === "vote") && nearestFreeSeat(W, null) >= 0) return [btn("sit", "user", "KeyZ", W.name + " に座る")];
    }
    return p.watch < 0 ? BG.buttons(p.pid).concat(CATAN.buttons(p.pid), LIFE.buttons(p.pid)) : [];
  }
  var T = TABLES[p.t], M = T.match, leave = btn("leave", "door-open", "KeyX", "離席");
  if (T.state === "vote") {
    var cur = T.votes[p.pid], nextK = nextVoteKey(cur);
    if (CFG.menu.enabled) return [btn("menu", "circle-check", "KeyB", cur ? `投票メニュー（${GAME_HANDLERS[cur].name} に投票中）` : "投票メニューを開く"), leave];
    return [btn("vote", "circle-check", "KeyB", cur ? `投票を切替（次: ${GAME_HANDLERS[nextK].name}）` : `投票する（${GAME_HANDLERS[nextK].name}）`), leave];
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
  var T = p.t >= 0 ? TABLES[p.t] : null, seat = T && T.ready ? T.seats[p.s] : null, key = seat ? `${T.i}:${p.s}:${T.c[1]}` : "";
  // 同じ席でも数秒ごとに送り直す（テレポートなどで戻されても復帰する）
  if (key === p.camKey && (!key || now() - (p.camAt || 0) < 4000)) return;
  p.camKey = key; p.camAt = now();
  if (!seat) return setOpt(p.pid, "gameCamera", {mode: "default", blendInMs: K.blendMs});
  var d = snapDir(seat.dir), // カードは回せないので、カメラを卓の辺にまっすぐ合わせる
    c = T.c,
    out = T.r + K.back;
  var cam = { mode: "fixed", position: [c[0] + d[0] * out, c[1] + K.height, c[2] + d[1] * out], lookAt: [c[0] + d[0] * K.lookIn, c[1], c[2] + d[1] * K.lookIn], fov: K.fov, blendInMs: K.blendMs };
  if (K.lookYaw || K.lookPitch) cam.playerLook = {maxYaw: K.lookYaw, maxPitch: K.lookPitch};
  if (K.facing) cam.playerFacing = K.facing;
  if (!setOpt(p.pid, "gameCamera", cam) && K.facing) { delete cam.playerFacing; setOpt(p.pid, "gameCamera", cam); }
}

function updateUi(p) {
  if (p.bigUntil && now() >= p.bigUntil) { p.bigUntil = 0; setOpt(p.pid, "middleTextUpper", ""); }
  if (p.leaveAsk && now() - p.forfeitAt > 5000) { p.leaveAsk = false; if (p.t >= 0) markDirty(TABLES[p.t]); }
  refreshCardVis(p);
  if (!BG.isSeated(p.pid) && !MONO.isSeated(p.pid) && !CATAN.isSeated(p.pid) && !LIFE.isSeated(p.pid)) updateCamera(p); // ボードゲーム卓・モノポリー・カタン・人生ゲームではそちらのカメラを使う
  var T = p.t >= 0 ? TABLES[p.t] : nearGame(p.pid) === "card" ? TABLES[p.watch] : null;
  if (p.lbUntil && now() >= p.lbUntil) {
    // リーダーボードを閉じたら、元の表示（カード / ボードゲーム）に戻す
    p.lbUntil = 0; p.hudKey = "lbclosed";
    if (p.t >= 0) markDirty(TABLES[p.t]);
    BG.dirtyHud(p.pid);
    MONO.dirtyHud(p.pid);
    CATAN.dirtyHud(p.pid);
    LIFE.dirtyHud(p.pid);
  }
  if (p.lbUntil) { var lk = "lb" + LB_VER; if (p.hudKey !== lk) { p.hudKey = lk; setOpt(p.pid, "RightInfoText", tidyInfo(trFor(p.pid, lbHud(p)))); } } else if (!T) {
    if ((p.hudKey || p.midKey) && !BG.ownsHud(p.pid) && !MONO.ownsHud(p.pid) && !CATAN.ownsHud(p.pid) && !LIFE.ownsHud(p.pid)) clearHud(p); // ボードゲーム卓・モノポリーの表示中は消さない
  } else {
    var hk = `${T.i}:${T.ver}:${p.ver}:${p.t}:${T.state === "vote" ? secsLeft(T.voteEnd) : ""}${T.match && T.match.phase === "doubt" ? secsLeft(T.match.d.end) : ""}`;
    if (hk !== p.hudKey) {
      p.hudKey = hk;
      var hud = tidyInfo(trFor(p.pid, buildHud(T, p)));
      // 拒否されたら、色なしの文字だけで出し直す
      if (!setOpt(p.pid, "RightInfoText", hud)) setOpt(p.pid, "RightInfoText", hud.map((t) => typeof t.str === "string" ? t.str : "").join(""));
      if (p.menuKey) refreshMenu(p.pid);
    }
    var mt = midText(T, p);
    if (mt !== p.midKey) { p.midKey = mt; setOpt(p.pid, "middleTextLower", mt ? [S(mt, mt.indexOf("あなたの番") === 0 ? COL.gold : COL.text, true)] : ""); }
  }
  var b = buttonsFor(p), bk = JSON.stringify(b);
  if (bk !== p.btnKey) { p.btnKey = bk; setOpt(p.pid, "customButtons", b.length ? b : null); }
}

// 言葉を切り替えたとき: 画面の文字・ボタン・メニュー・ランクの表を作り直す
function redrawLang(pid) {
  var p = prec(pid);
  p.hudKey = "lang"; p.midKey = p.btnKey = p.menuKey = ""; p.menuCats = false;
  [BG, MONO, CATAN, LIFE].forEach((g) => g.dirtyHud(pid));
  showRankTag(pid);
  if (CFG.rank.enabled) playerIds().forEach((q) => sendOne(pid, q, "lobbyLeaderboardValues", trFor(pid, rankVals(q))));
  if (p.t >= 0) markDirty(TABLES[p.t]);
  refreshMenu(pid, true);
}

/* 観戦対象の判定と自動離席（1秒ごと） */
function scanPlayers() {
  var ids = [];
  try { ids = api.getPlayerIds(); } catch (e) {}
  for (var pid of ids) {
    var p = prec(pid), pos = posOf(pid);
    if (!pos) continue;
    if (p.t >= 0) {
      p.watch = p.t;
      var T = TABLES[p.t];
      if ((T.state === "idle" || T.state === "vote") && hdist(pos, T.seats[p.s].pos) > CFG.ranges.autoLeave) { msg(pid, T.name + " から離れたため離席しました。", COL.dim); leaveSeat(pid, true); }
      continue;
    }
    var w = LIFE.dist(pid) < 9 ? -1 : nearestTable(pos, CFG.ranges.spectate); // 人生ゲームの部屋に入ったら、カード卓の案内は出さない
    if (w !== p.watch) { p.watch = w; p.hudKey = ""; }
  }
}

/* ==== [10] INPUT */
function curHand(p) {
  if (p.t < 0) return null;
  var M = TABLES[p.t].match;
  if (!M) return null;
  var pi = playerIndex(M, p.pid);
  return pi >= 0 ? {M, pi, pl: M.players[pi]} : null;
}
function moveCursor(p, d) {
  var h = curHand(p);
  if (!h) return;
  wakeUp(h.M, h.pi);
  if (h.M.H.ui === "pick" && h.pi !== omTarget(h.M)) {
    var ti = omTarget(h.M), n = ti >= 0 ? h.M.players[ti].hand.length : 0;
    if (n && h.M.turn === h.pi) omPoint(h.M.T, p, (clamp(p.pickCur, 0, n - 1) + d + n) % n);
    p.hoverHold = p.hoverCid;
  } else { var m = h.pl.hand.length; if (m) p.cursor = (clamp(p.cursor, 0, m - 1) + d + m) % m; p.hoverHold = p.hoverCid; }
  p.ver++;
  markDirty(h.M.T);
}
function toggleSel(p, k) {
  var h = curHand(p);
  if (!h || h.M.H.ui !== "multi") return;
  wakeUp(h.M, h.pi);
  var c = h.pl.hand[k == null ? p.cursor : k];
  if (!c) return;
  var i = p.sel.indexOf(c.id);
  if (i >= 0) p.sel.splice(i, 1);
  else { p.sel.push(c.id); if (h.M.phase === "give" && h.M.turn === h.pi) while (p.sel.length > h.M.d.give.n) p.sel.shift(); }
  p.ver++;
  click(p.pid, 0.3, 1.4);
  markDirty(h.M.T);
}
function primaryAction(p) {
  var h = curHand(p);
  if (!h) return;
  var H = h.M.H;
  if (H.ui === "pick") return doAction(p.pid, h.pi === omTarget(h.M) ? {type: "push", index: p.cursor} : {type: "pick", index: p.pickCur});
  pruneSel(p, h.pl.hand); // 時間切れの自動行動などで、もう手札にないカードが選ばれたままになるのを防ぐ
  var c = h.pl.hand[clamp(p.cursor, 0, h.pl.hand.length - 1)];
  if (H.ui === "single") return c ? doAction(p.pid, {type: "play", ids: [c.id]}) : null;
  var ids = p.sel.length ? p.sel.slice() : c ? [c.id] : [];
  doAction(p.pid, {type: "play", ids});
}

function onButton(pid, id) {
  var p = prec(pid);
  if (id === "sit") { if (p.watch >= 0) sit(pid, p.watch); return; }
  if (id === "press") return PRESS.key(pid);
  if (id === "keys") return PRESS.toggle(pid);
  if (id === "leave") return leaveSeat(pid, false);
  if (id === "vote") return cycleVote(pid);
  if (id === "lang") return setLang(pid, !isEn(pid));
  if (id.indexOf("bg_") === 0) return BG.button(pid, id);
  if (id.indexOf("mo_") === 0) return MONO.button(pid, id);
  if (id.indexOf("ct_") === 0) return CATAN.button(pid, id);
  if (id.indexOf("lf_") === 0) return LIFE.button(pid, id);
  if (id === "menu") return MONO.isSeated(pid) || BG.isSeated(pid) || CATAN.isSeated(pid) || LIFE.isSeated(pid) ? undefined : openMenu(pid); // モノポリーは盤の上の 3D ボタンで操作する
  if (id === "rank") return openRanking(pid);
  if (id.indexOf("v_") === 0) {
    var VT = p.t >= 0 ? TABLES[p.t] : null;
    if (VT && VT.state === "idle") startVote(VT); // 次の投票を待たずに選べる
    return castVote(pid, id.slice(2));
  }
  if (id === "start") return ownerStart(pid);
  if (id.indexOf("page_") === 0 || id.indexOf("tab_") === 0) {
    if (id[0] === "p") p.page = id.slice(5); else p.tab = id.slice(4);
    click(pid, 0.4, 1.2);
    if (p.t >= 0) markDirty(TABLES[p.t]);
    return;
  }
  if (/^o[0-9]+$/.test(id)) { click(pid, 0.4, 1.2); return changeOpt(pid, Number(id.slice(1))); }
  if (id === "left") return moveCursor(p, -1);
  if (id === "right") return moveCursor(p, 1);
  if (id === "sel") return toggleSel(p);
  if (id === "play") return primaryAction(p);
  if (id === "pass") return doAction(pid, {type: "pass"});
  if (id === "draw") return doAction(pid, {type: "draw"});
  if (id === "doubt") return doAction(pid, {type: "doubt"});
  if (id === "uno" || id === "mix") return doAction(pid, {type: id});
  if (id.indexOf("c_") === 0) return doAction(pid, {type: "color", color: id.slice(2)});
}

function onAlt(pid, x, y, z, block, eId) {
  var p = prec(pid), t = now();
  var held = t - p.lastAlt < 200; // 押しっぱなしの間は、最初の 1 回だけ受け付ける
  p.lastAlt = t;
  if (held) return;
  var info = eId != null ? MESH[eId] : null;
  if (info) {
    var T = TABLES[info.t];
    if (info.type === "seat") { if (p.t === T.i && p.s === info.s) return msg(pid, `あなたは ${info.s + 1} 番席にいます。「席を立つ」で離席できます。`, COL.dim); return sit(pid, T.i, info.s); }
    if (info.type === "deck") { if (T.match && p.t === T.i) doAction(pid, {type: "draw"}); return; }
    if (info.type === "btn") { // 卓の上の 3D ボタン
      if (info.own !== pid || p.t !== T.i) return;
      p.hovAct = info.act;
      if (info.act === "play" && !p.sel.length) return msg(pid, "先に出すカードをクリックして選んでください。", COL.warn);
      return onButton(pid, info.act);
    }
    if (info.type === "card") {
      var M = T.match;
      if (!M) return;
      var owner = null, oi = -1;
      for (var i = 0; i < M.players.length; i++) if (M.players[i].si === info.s) { owner = M.players[i]; oi = i; }
      if (!owner) return;
      if (info.cid != null) {
        info.k = -1;
        for (var ck = 0; ck < owner.hand.length; ck++) if (owner.hand[ck].id === info.cid) info.k = ck;
        if (info.k < 0) return;
      }
      if (M.H.ui === "pick") {
        if (info.cid != null) { // 自分のカード: 引かれる番なら、つき出す
          if (owner.pid === pid && oi === omTarget(M)) doAction(pid, {type: "push", index: info.k});
        } else if (M.H.interactor(M, oi) === pid) doAction(pid, {type: "pick", index: info.k});
        return;
      }
      if (owner.pid !== pid) return;
      if (M.H.ui === "single") {
        // UNO: 自分の番なら、クリックしたカードをそのまま出す（ダブルクリックで続けて出ないように間を空ける）
        p.cursor = info.k;
        p.ver++;
        markDirty(T);
        if (M.turn !== oi || M.over || t - p.lastAltAt < 600) return;
        p.lastAltAt = t;
        primaryAction(p);
        return;
      }
      p.cursor = info.k;
      return toggleSel(p, info.k);
    }
    return;
  }
  // 卓のブロックを右クリック -> 近くの空席に着席
  if (p.t < 0 && x != null && block && block !== "Air") {
    for (var ti = 0; ti < TABLES.length; ti++) { var TT = TABLES[ti]; if (Math.abs(y + 1 - TT.c[1]) < 0.6 && hdist([x + 0.5, y, z + 0.5], TT.c) <= TT.r + 0.6) return sit(pid, ti); }
  }
}

var HELP = [
  "カードラウンジ - コマンド一覧（卓の上のボタンでも操作できます）:", "!sit [卓番号] 着席  !leave 離席  !vote 1-4 投票  !tables 卓一覧  !stats 戦績",
  "!play 1 3 5（手札の番号）  !pass  !draw  !doubt  !uno  !color r|b|y|g  !pick 番号", "ボードゲーム卓（オセロ / 将棋 / チェス）: !bg でヘルプ   モノポリー: !mono でヘルプ   カタン: !catan でヘルプ   人生ゲーム: !life でヘルプ",
  "カードの卓は、卓の上のカードとボタンをクリックするだけで遊べます（投票・ルール設定・離席も同じ）。",
  "言葉の切り替え: !en で英語、!ja で日本語（右のボタンとメニューの「言語」でも切り替わります）",
];
function handleCommand(pid, text) {
  var parts = words(text), c = (parts[0] || "").toLowerCase(), args = parts.slice(1), p = prec(pid), h;
  if (c === "aim") { AIM.report(pid); PRESS.report(pid); return true; }
  switch (c) {
    case "en":
    case "english": setLang(pid, true); return true;
    case "ja":
    case "jp": setLang(pid, false); return true;
    case "lang":
    case "language": setLang(pid, args[0] ? /^en/i.test(args[0]) : !isEn(pid)); return true;
    case "help":
    case "cards": HELP.forEach((l, i) => msg(pid, l, i ? COL.text : COL.accent)); return true;
    case "sit":
    case "join":
      if (args[0]) sit(pid, Number(args[0]) - 1, args[1] ? Number(args[1]) - 1 : null);
      else { var pos = posOf(pid), ti = pos ? nearestTable(pos, CFG.ranges.sit) : -1; if (ti < 0) msg(pid, "テーブルに近づくか、!sit 卓番号 と入力してください。", COL.warn); else sit(pid, ti); }
      return true;
    case "leave":
    case "stand": leaveSeat(pid, false); return true;
    case "vote":
    case "v": castVote(pid, args[0] || ""); return true;
    case "tables":
      TABLES.forEach((T) => msg(pid, `${T.i + 1}. ${T.name} - ${{idle: "空き", vote: "投票中", play: "試合中", result: "結果"}[T.state] || T.state}${T.match ? `（${T.match.H.name}）` : ""}  着席 ${seatedHumans(T).length}/${T.seats.length}`, COL.text));
      return true;
    case "stats": showStats(pid); return true;
    case "play":
    case "p":
      h = curHand(p);
      if (!h) { msg(pid, "試合に参加していません。", COL.warn); return true; }
      if (h.M.H.ui === "pick") { doAction(pid, {type: "pick", index: Number(args[0] || 1) - 1}); return true; }
      var color = null, ids = [];
      args.forEach((a) => {
        var ch = a.toLowerCase()[0];
        if (/^[0-9]+$/.test(a)) { var cd = h.pl.hand[Number(a) - 1]; if (cd) ids.push(cd.id); } else if ("rbyg".indexOf(ch) >= 0) color = ch.toUpperCase();
      });
      if (!ids.length && args.length) { msg(pid, "カードの横に表示されている番号で指定してください。", COL.warn); return true; }
      if (!ids.length) { primaryAction(p); return true; }
      doAction(pid, {type: "play", ids, color});
      return true;
    case "pass": doAction(pid, {type: "pass"}); return true;
    case "draw": doAction(pid, {type: "draw"}); return true;
    case "doubt":
    case "d": doAction(pid, {type: "doubt"}); return true;
    case "uno": doAction(pid, {type: "uno"}); return true;
    case "color":
    case "c": doAction(pid, {type: "color", color: (args[0] || "").toUpperCase()[0]}); return true;
    case "pick": doAction(pid, {type: "pick", index: Number(args[0] || 1) - 1}); return true;
  }
  return false;
}

/* =========================================================================
 * AIM  マウスカーソル（スマホはタップした所）が指している物を調べ、金色の枠で示す
 *   固定カメラ + playerFacing: "cursor" では、視線は上空のカメラではなく「座っている体の目」からカーソルの先へ
 *   向かうことがある。浅い角度で飛ぶので、箱に当てて調べると手前の物に当たってずれる。
 *   そこで、盤の面と視線が交わる 1 点を求めて、その点の下にある物を選ぶ（どこから見た視線でも同じ点になる）。
 *   そのため、押せる物は薄くし、背の高い物（サイコロ・駒・山札）は狙いを止めないように interactable を付けない。 */
var AIM = (() => {
  var RING = {}, REACH = {}, COUNT = 0, IDS = {};
  // 高さ y の面の上でカーソルが指す点 [x, z]。b: ゲーム側が教えてくれた、狙っているブロック
  function point(pid, y, b) {
    var f = null, P = null, q;
    try { f = api.getPlayerFacingInfo(pid); } catch (e) {}
    if (f && f.camPos && f.dir && f.dir[1] < -0.003) { var t = (y - f.camPos[1]) / f.dir[1]; if (t > 0 && t < 120) P = [f.camPos[0] + f.dir[0] * t, f.camPos[2] + f.dir[2] * t]; }
    if (!b) try { q = api.getPlayerTargetInfo(pid); b = q && q.position; } catch (e2) {}
    // 面のすぐ下のブロックを狙っているなら、視線の誤差をそのブロックの範囲に収める
    if (b && Math.floor(b[1]) === Math.floor(y + 0.001) - 1) {
      var x0 = Math.floor(b[0]), z0 = Math.floor(b[2]);
      P = P ? [Math.max(x0 - 0.15, Math.min(x0 + 1.15, P[0])), Math.max(z0 - 0.15, Math.min(z0 + 1.15, P[1]))] : [x0 + 0.5, z0 + 0.5];
    }
    return P;
  }
  function inside(P, r, m) { m = m || 0; return P[0] >= r[0] - m && P[0] <= r[1] + m && P[1] >= r[2] - m && P[1] <= r[3] + m; }
  // カーソルの点から選んだ物 a と、ゲームが教えた物 b が違うとき: b のすぐ近くなら a、遠ければ b
  function choose(a, b, P, rb, tol) { return !b ? a : !a || !P ? b : !rb || inside(P, rb, tol) ? a : b; }
  function kill(pid) {
    var R = RING[pid];
    if (!R) return;
    R.ids.forEach((id) => { dropMesh(id); delete IDS[id]; COUNT--; });
    delete RING[pid];
  }
  // 本人だけに見える金色の枠。r: [x0, x1, z0, z1], y: 枠の下の高さ, w: 線の太さ
  function ring(pid, r, y, w) {
    if (!r) return kill(pid);
    var key = r.concat(y, w).map((v) => v.toFixed(3)).join(), R = RING[pid];
    if (R && R.key === key) return;
    var cx = (r[0] + r[1]) / 2, cz = (r[2] + r[3]) / 2, lx = r[1] - r[0] + 2 * w, lz = r[3] - r[2], h = 0.05,
      py = CFG.render.meshAnchor === "bottom" ? y : y + h / 2,
      bars = [[lx, w, cx, r[2] - w / 2], [lx, w, cx, r[3] + w / 2], [w, lz, r[0] - w / 2, cz], [w, lz, r[1] + w / 2, cz]],
      size = `${lx.toFixed(3)},${lz.toFixed(3)},${w}`;
    if (R && R.size !== size) { kill(pid); R = null; } // 大きさが違うときは作り直す
    if (!R) {
      R = RING[pid] = {ids: [], size};
      bars.forEach((b) => {
        var id = null;
        id = newMesh("Box", {width: b[0], height: h, depth: b[1], diffuseColor: [255, 214, 0], emissiveColor: [255, 190, 0]});
        if (id == null) return;
        COUNT++; IDS[id] = true; R.ids.push(id);
        try { api.setTargetedPlayerSettingForEveryone(id, "canSee", false, true); api.setTargetedPlayerSettingForEveryone(id, "canAttack", false, true); api.setOtherEntitySetting(pid, id, "canSee", true); } catch (e2) {}
      });
      if (R.ids.length < 4) { kill(pid); return; }
    }
    R.key = key;
    bars.forEach((b, i) => setPos(R.ids[i], b[2], py, b[3]));
  }
  // 座っている間だけ、遠い側のマスまで狙いが届くようにする（標準は 6 ブロック）
  function reach(pid, on) {
    if (on === (pid in REACH)) return;
    if (on) {
      var old = 6;
      try { var v = api.getClientOption(pid, "blockReach"); if (typeof v === "number") old = v; } catch (e) {}
      REACH[pid] = old;
      setOpt(pid, "blockReach", 20);
    } else { setOpt(pid, "blockReach", REACH[pid]); delete REACH[pid]; }
  }
  function tick() {
    playerIds().forEach((pid) => {
      var mod = MONO.isSeated(pid) ? MONO : BG.isSeated(pid) ? BG : CATAN.isSeated(pid) ? CATAN : LIFE.isSeated(pid) ? LIFE : null, card = !mod && cardSeated(pid);
      reach(pid, !!(mod || card));
      var h = mod ? mod.hover(pid) : card ? hoverCard(pid) : null;
      ring(pid, h && h.r, h && h.y, h && h.w);
    });
  }
  return {
    point, inside, choose, tick,
    seated(pid) { return pid in REACH; },
    leave(pid) { kill(pid); delete REACH[pid]; },
    close() { for (var pid in RING) kill(pid); },
    count() { return COUNT; },
    owns(id) { return !!IDS[id]; },
    // !aim: ずれるときに原因を調べるための表示
    report(pid) {
      var f = null, q = null, n = (a) => a ? a.map((v) => Number(v).toFixed(2)).join(", ") : "なし";
      try { f = api.getPlayerFacingInfo(pid); } catch (e) {}
      try { q = api.getPlayerTargetInfo(pid); } catch (e2) {}
      msg(pid, `[照準] 目の位置 ${n(f && f.camPos)} / 向き ${n(f && f.dir)} / 体 ${n(api.getPosition(pid))} / ブロック ${n(q && q.position)} / 枠 ${RING[pid] ? RING[pid].key : "なし"}`, "#80deea");
    },
  };
})();

/* =========================================================================
 * PRESS  クリックの受け取り。世界の種類（ピースフルなど）や端末によって、届く知らせが違っても選べるようにする
 *   ふつうは onPlayerClick（左）と onPlayerAltAction（右・E・タップ）。どちらも来ないまま
 *   「ボタンを離した」「右クリックしようとした」だけが届いたときは、それを 1 回のクリックとして扱う。 */
var PRESS = (() => {
  var ST = {};
  function of(pid) { return ST[pid] || (ST[pid] = {open: false, at: -1e9, late: null, n: {}, keys: false, mode: "", modeAt: -1e9}); }
  function count(s, k) { s.n[k] = (s.n[k] || 0) + 1; }
  return {
    // ふつうのクリックが届いた
    real(pid, k) { var s = of(pid); count(s, k); s.open = true; s.at = now(); s.late = null; },
    // 離した / 右クリックしようとした。ふつうのクリックが来なければ、代わりにする
    maybe(pid, k, x, y, z, block, eId) {
      var s = of(pid), t = now();
      count(s, k);
      var done = s.open && t - s.at < 10000;
      if (k === "up") s.open = false;
      if (done || t - s.at < 300 || s.late || !AIM.seated(pid)) return;
      s.late = {t, a: [x, y, z, block, eId]};
    },
    tick() {
      for (var pid in ST) {
        var s = ST[pid], q = s.late;
        if (!q || now() - q.t < 120) continue;
        s.late = null; s.at = now();
        count(s, "late");
        if (AIM.seated(pid)) pressAt(pid, q.a[0], q.a[1], q.a[2], q.a[3], q.a[4]);
      }
    },
    // ピースフルの世界にいるか（2 秒ごとに調べ直す）
    calm(pid) {
      var s = of(pid);
      if (now() - s.modeAt > 2000) { s.modeAt = now(); try { s.mode = String(api.getPlayerGamemode(pid) || ""); } catch (e) { s.mode = ""; } }
      return /peaceful/i.test(s.mode);
    },
    keys(pid) { return CFG.cardKeys || of(pid).keys; },
    toggle(pid) { var s = of(pid); s.keys = !s.keys; },
    leave(pid) { delete ST[pid]; },
    report(pid) {
      var s = of(pid), out = [];
      PRESS.calm(pid);
      for (var k in s.n) out.push({click: "左", alt: "右", up: "離す", "try": "右の前", late: "代わり", key: "キー"}[k] + " " + s.n[k]);
      msg(pid, `[照準] 世界 ${s.mode || "不明"} / 届いたクリック: ${out.join("、") || "なし"}`, "#80deea");
    },
    key(pid) { count(of(pid), "key"); pressAt(pid, null, null, null, "", null); },
  };
})();
// ---- 卓どうしのつなぎ（BG / MONO / CATAN / LIFE から呼ぶ。me: 自分のモジュール）----
function cardSeated(pid) { return !!PL[pid] && PL[pid].t >= 0; }
function seatedElse(pid, me) { return cardSeated(pid) || (me !== BG && BG.isSeated(pid)) || (me !== MONO && MONO.isSeated(pid)) || (me !== CATAN && CATAN.isSeated(pid)) || (me !== LIFE && LIFE.isSeated(pid)); } // ほかのゲームに座っている
function leaveOthers(pid, me, why) { if (cardSeated(pid)) leaveSeat(pid, false); [BG, MONO, CATAN, LIFE].forEach((g) => { if (g !== me) g.standUp(pid, why); }); } // 座る前に、ほかの卓から立つ
function hudBusy(pid) { return !!(PL[pid] && PL[pid].lbUntil); } // リーダーボードを出している間は、右の表示を出さない
function meshY(y, h) { return CFG.render.meshAnchor === "bottom" ? y : y + h / 2; } // 箱の y 位置（メッシュの基準が「底」なら底を盤面に合わせる）
function estateRoom() { return CFG.render.lobbyMeshCap - MESH_COUNT - BG.meshCount() - CATAN.reserve() - LIFE.reserve() - AIM.count(); } // モノポリーが使えるメッシュの数
// 座っている人のクリックを、その人の卓へ渡す
function pressAt(pid, x, y, z, block, eId) {
  if (MONO.isSeated(pid)) MONO.interact(pid, x, y, z, eId);
  else if (CATAN.isSeated(pid)) CATAN.interact(pid, x, y, z, eId);
  else if (LIFE.isSeated(pid)) LIFE.interact(pid, x, y, z, eId);
  else if (BG.isSeated(pid)) BG.interact(pid, x, y, z, eId); else if (cardSeated(pid)) clickCard(pid, x, y, z, block, eId != null && MESH[eId] && MESH[eId].type === "seat" ? null : eId);
}
// 立っている人（とカード卓の人）のクリックを、オセロ / 将棋 / チェス・モノポリー・カタン・人生ゲームの盤へ渡す
function pressBoards(pid, x, y, z, eId) { return BG.interact(pid, x, y, z, eId) || MONO.interact(pid, x, y, z, eId) || CATAN.interact(pid, x, y, z, eId) || LIFE.interact(pid, x, y, z, eId); }

// カード卓: カーソルが指している手札・山札・引く相手のカード（メッシュ）
function cardRect(pos, d, w, h) { var z = axisSize(flatAxes(d), w, h, 0.01); return [pos[0] - z[0] / 2, pos[0] + z[0] / 2, pos[2] - z[2] / 2, pos[2] + z[2] / 2]; }
function aimCard(pid, b) {
  var p = PL[pid], T = p && p.t >= 0 ? TABLES[p.t] : null, M = T && T.match, R = CFG.render, best = null, d;
  if (!T || !R.handFlat || !T.seats[p.s]) return null;
  var add = (id, r, y, top) => {
    var P = id && AIM.point(pid, y, b);
    if (!P || !AIM.inside(P, r, R.flatGap / 2)) return;
    var s = top * 1000 - Math.abs(P[0] - (r[0] + r[1]) / 2) - Math.abs(P[1] - (r[2] + r[3]) / 2);
    if (!best || s > best.s) best = {id, r, y, s};
  };
  var mine = M ? T.view.seatv[p.s] : (T.view.lobby || [])[p.s];
  if (mine) (mine.btns || []).forEach((q) => { var id = q.id || q.tag, m = id && MESH[id]; if (m && m.type === "btn" && m.own === pid) add(id, m.rect, m.y, 1000); });
  if (!M) return best;
  for (var si in T.view.seatv) {
    var v = T.view.seatv[si], g;
    if (!v) continue;
    if (Number(si) === p.s && (M.H.ui !== "pick" || (omTarget(M) >= 0 && M.players[omTarget(M)].pid === pid && !M.d.sc))) for (var c in v.faces) {
      g = v.faces[c];
      if (g.goal) add(g.body, cardRect(g.goal, g.d, R.cardW * g.k, R.cardH * g.k), g.goal[1] + R.cardT / 2 + R.faceT, g.goal[1]);
    }
    d = snapDir(T.seats[p.s].dir);
    (v.backs || []).forEach((q) => { if (q && q.inter === pid && !M.d.sc) add(q.body, cardRect(q.base || q.pos, d, R.cardW * q.k, R.cardH * q.k), (q.base || q.pos)[1] + R.cardT / 2, (q.base || q.pos)[1]); });
  }
  d = snapDir(T.seats[p.s].dir);
  for (var k in T.view.centers) if (M.key === "uno" && T.view.centers[k].deck && k.replace("*", "") === d + "") add(T.view.centers[k].deck, cardRect(deckPos(T, d), d, DECK.w, R.cardH * 1.25), T.c[1] + 0.02, 0);
  return best;
}
// ババ抜きで引く番の人: 今選んでいるカードの枠（矢印キーで選んでいるときも出す）
function omRing(p) {
  var M = p.t >= 0 && TABLES[p.t].match, ti = M && M.key === "oldmaid" && !M.over && !M.d.sc && M.turn >= 0 && M.players[M.turn].pid === p.pid ? omTarget(M) : -1;
  var v = ti >= 0 ? TABLES[p.t].view.seatv[M.players[ti].si] : null, q = v && v.backs[p.pickCur];
  return q && q.base ? {r: cardRect(q.base, snapDir(TABLES[p.t].seats[p.s].dir), CFG.render.cardW * q.k, CFG.render.cardH * q.k), y: q.base[1] + CFG.render.cardT / 2, w: 0.05} : null;
}
// マウスを動かすと、金色の枠がその下のカードへ移る
function hoverCard(pid) {
  var p = PL[pid], h = aimCard(pid), info = h && MESH[h.id];
  p.hovAct = info && info.type === "btn" ? info.act : null;
  if (!info) { p.hoverHold = null; return omRing(p); }
  if (info.cid == null) {
    if (info.type !== "card") return {r: h.r, y: h.y, w: 0.05};
    p.hoverCid = "b" + info.k; // ババ抜きで引く相手のカード
    if (p.hoverHold !== p.hoverCid) { p.hoverHold = null; omPoint(TABLES[p.t], p, info.k); }
    return omRing(p) || {r: h.r, y: h.y, w: 0.05};
  }
  var T = TABLES[p.t], pl = null;
  T.match.players.forEach((q) => { if (q.pid === pid) pl = q; });
  if (p.hoverHold === info.cid || !pl) return null;
  for (var i = 0; i < pl.hand.length; i++) if (pl.hand[i].id === info.cid && p.cursor !== i) { p.cursor = i; p.ver++; markDirty(T); }
  p.hoverCid = info.cid;
  return null;
}
function clickCard(pid, x, y, z, block, eId) {
  var h = aimCard(pid, x == null ? null : [x, y, z]), info = eId != null ? MESH[eId] : null, id = eId;
  if (h) {
    var own = info && (info.type === "card" || info.type === "deck" || info.type === "btn"), q = null;
    if (own) try { q = api.getPosition(eId); } catch (e) {}
    var P = q && AIM.point(pid, h.y, x == null ? null : [x, y, z]);
    id = AIM.choose(h.id, own ? eId : null, P, q && info.rect || q && cardRect(q, snapDir(TABLES[PL[pid].t].seats[PL[pid].s].dir), CFG.render.cardW * (info.k0 || 1.25), CFG.render.cardH * (info.k0 || 1.25)), 0.3);
  }
  onAlt(pid, x, y, z, block, id);
}

/* ==== [10.5] BOARD GAMES  2人用ボードゲーム卓（オセロ / 将棋 / チェス）
 *   カードラウンジとは別の名前空間 BG に閉じ込めてあり、
 *   [11] CALLBACKS から BG.tick / BG.interact / BG.command などを呼ぶ。
 *   設定は下の BG_CFG（盤の座標など）。コインはカードと共通（"coins"）。 */
var BG = (() => {
// ---- 1. 設定 ----
var CFG = {
  // 卓の一覧。origin を書かなければ、ホールの東に建てる別館の中に自動で並べ、床の上に直接置く。
  //   origin = 盤面（9x9）の左下隅ブロックの座標 [x, y, z] を書くとその場所に作る（別館の外）。
  boardTables: [{id: "A"}, {id: "B"}],

  turnTimeMs: 45000,
  maxTimeouts: 2,
  waitCpuMs: 15000,
  cpuDelayMs: 1500,      // CPU が指すまでの間（短いと相手の番だったことが分からない）
  // CPU の強さ（先読み）。nodes = 1 手で読む局面の数の上限（大きいほど強く、考える時間が長い）
  //   msPerTick / nodesPerTick = 1 tick（0.05 秒）に使う量の上限（全部の卓の合計）。重いときは下げる。maxMs まで考えたら、そこまでの一番良い手を指す
  think: {othelloNodes: 12000, shogiNodes: 16000, chessNodes: 30000, msPerTick: 8, nodesPerTick: 1500, maxMs: 6000},
  turnGuardMs: 350,      // 相手が指した直後は、この間クリックを受け付けない（相手の番に押したクリックが次の手にならないように）
  confirmMs: 4000,       // 対局中の投了・退席は、この時間内にもう一度押すと決まる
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
  seatStep: true, // 席の足元に踏み台を 1 段置く（マウスの狙いが安定する）
  // look: 注視点を手前にずらす量（下の体力バーに枠のボタンが隠れないように）。facing: マウスカーソル（スマホはタップした所）で盤を直接選ぶ
  camera: {enabled: true, height: 11, back: 3.5, look: 1.85, fov: 62, facing: "cursor", lookYaw: 0, lookPitch: 0, blendMs: 600},

  // オセロの石: 平たい箱を十字に 2 枚重ねる。メッシュが足りない時はブロックで代用
  disc: {
    parts: [[0.84, 0.16, 0.56], [0.56, 0.155, 0.84]], // 幅, 厚み, 奥行き
    black: [22, 22, 22], white: [242, 242, 236],
  },

  // 将棋の駒（平たい箱 + 漢字）。漢字は別の小さな粒に付け、カメラから見て駒の真ん中に重ねる
  //   labelLift / labelBack: 名札が粒の位置からどれだけ上・奥に出るか（実機の画面から測った値）
  piece: {
    size: [0.74, 0.22, 0.84],              // 幅, 厚み, 奥行き
    // 実機の名札は文字に黒いふちが付くので、駒はどちらも「暗い色に明るい字」にする（明るい駒に黒い字は、ふちとくっついて潰れる）
    senteBody: [150, 84, 32], goteBody: [34, 44, 84],   // 先手 = 茶色の駒、後手 = 紺色の駒
    senteTag: {bg: "#8a4a18", fg: "#ffffff", prom: "#ffe03a"}, // 成った駒は黄色い字
    goteTag:  {bg: "#1c2748", fg: "#ffffff", prom: "#ffe03a"},
    font: "66px", handFont: "44px", handFontN: "33px", weight: "700", glow: 0.35,
    labelLift: 0.82, labelBack: 0.086, tagFont: "44px", tagHandFont: "30px", // tagFont: 粒を作れないときに箱へ直接付ける文字
  },

  // チェスの駒: 白は白い駒に茶色の札、黒は黒い駒に黄色い字。形（箱の重ね方 [幅, 厚み, 奥行き]）と厚みは駒ごとに変える
  chess: {
    white: [242, 242, 236], black: [26, 26, 30], whiteTag: "#7a4316", blackText: "#ffd54f", font: "50px", pawnFont: "42px",
    parts: {
      K: [[0.94, 0.3, 0.66], [0.66, 0.295, 0.94]], Q: [[0.92, 0.26, 0.62], [0.62, 0.255, 0.92]], R: [[0.84, 0.22, 0.84]],
      B: [[0.62, 0.22, 0.92], [0.84, 0.215, 0.56]], N: [[0.92, 0.22, 0.6], [0.6, 0.215, 0.8]], P: [[0.68, 0.16, 0.68]],
    },
  },

  reward: {winHuman: 30, winCpu: 10, draw: 5, lose: 2}, // コイン報酬（カードと共通のコイン）

  blocks: {
    // 名前はゲームにあるものを書く（無い名前は飛ばして次を使う）。印の色（hint / sel / last）は盤の色とはっきり違う色にする
    frame:     ["Brown Concrete", "Stone Bricks"],
    stand:     ["Brown Baked Clay", "Brown Concrete", "Stone Bricks"],
    othelloA:  ["Green Concrete", "Green Wool", "Grass Block"],   // 本物の盤に近い深い緑（マス目は黒い線で分ける）
    othelloB:  ["Green Concrete", "Green Wool", "Grass Block"],
    othelloHint: ["Yellow Concrete", "Yellow Wool", "Lime Concrete"], // 置ける所の印（緑の盤の上で目立つ黄色）
    othelloLine: ["Black Concrete", "Black Wool"],         // マス目の線
    shogiA:    ["Maple Wood Planks", "Sandstone", "Dirt"],
    shogiB:    ["Aspen Wood Planks", "Smooth Sandstone", "Dirt"],
    chessA:    ["Light Gray Baked Clay", "Jungle Wood Planks", "Dirt"],  // チェス盤の暗いマス（白い駒も黒い駒も見える中間の色）
    chessB:    ["Aspen Wood Planks", "Smooth Sandstone", "Sandstone"],
    check:     ["Orange Concrete", "Orange Wool"],          // チェックされているキング
    hint:      ["Lime Concrete", "Lime Wool"],              // 動かせるマス
    take:      ["Red Concrete", "Red Wool"],                // 駒を取れるマス
    sel:       ["Yellow Concrete", "Block of Gold"],        // 選んでいる駒
    last:      ["Light Blue Concrete", "Light Blue Wool"],  // 直前の手（動く前と後）
    label0:    ["Maple Wood Planks", "Sandstone"],          // 漢字を付ける粒（同じ種類は近い 100 個までなので、席ごとに別のブロック）
    label1:    ["Aspen Wood Planks", "Smooth Sandstone"],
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

// 枠に置くボタン（番号は btnPos の位置）。ゲームの選択は盤の上の大きいボタン（menuOf）で行う
var BTN_LABELS = {0: "着席 / 退席", 4: "投了"};

// ---- 2. 共通ユーティリティ（dbAdd / dbGet はカード側 [5] STATS のものを使う） ----
var B = {};

var msg = tell, ppos = posOf;
function dist2(a, b) { var dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; return dx * dx + dy * dy + dz * dz; }
function randPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

var MESH_COUNT = 0;
var MESH_HIT = {};
// type: "Box" / "BloxdBlock"。tag: 名札 { content, backgroundColor }。T: その卓（見える人を決める）
function mkMesh(type, opts, tag, prompt, pos, T, noHit) {
  if (MESH_COUNT >= CFG.maxMeshes) return null;
  var id = newMesh(type, opts);
  if (id == null) return null;
  MESH_COUNT++;
  setPos(id, pos[0], pos[1], pos[2]);
  setAll(id, "canAttack", false); setAll(id, "interactable", !noHit); setAll(id, "interactionPrompt", prompt || "");
  if (tag) setAll(id, "nameTagInfo", tag);
  if (T) hideNew(id, T);
  return id;
}
// 幅 w（ブロック）に収まるいちばん大きい文字の名札。parts: [[文字, 色], ...]
function fitTag(parts, bg, w, max) {
  var n = 0;
  parts.forEach((p) => { n += emLen(p[0]); });
  var K = {min: 14, max: 36, pad: 0.3, unit: 0.0105}, px = fitPx(K, Math.max(1, n), w, max) + "px";
  return {content: parts.map((p) => ({str: p[0], style: {color: p[1], fontSize: px, fontWeight: "700"}})), backgroundColor: bg, fit: [K, w, max]};
}
function tagObj(text, fg, bg, size) { return {content: [{str: text, style: {color: fg, fontSize: size, fontWeight: "900"}}], backgroundColor: bg}; }
function boxOpts(z, col) { return glowBox(z[0], z[1], z[2], col, CFG.piece.glow); }

/* ---- 見える範囲: 座っている卓のメッシュだけを見せる（席についていない人には、入口の案内だけ） ---- */
var VISKEY = {};
function outside(pid) { return !findSeat(pid) && !seatedElse(pid, BG); } // どの卓にも座っていない
function canSeeT(pid, T) { var f = findSeat(pid); return f ? f.T === T : showOthers() && outside(pid); }
function hideNew(id, T) {
  var ids = api.getPlayerIds();
  setAll(id, "canSee", false);
  for (var q of ids) if (canSeeT(q, T)) setSee(q, id, true);
}
// どちらの席から見た向きの文字を見せるか（観戦の人は、座っている人の側に合わせる）
function sideOf(T, pid) { var s = seatIndex(T, pid); return s >= 0 ? s : T.seats[0] && !T.seats[0].cpu ? 0 : T.seats[1] && !T.seats[1].cpu ? 1 : 0; }
// m.who: 入口の案内（1: 座っていない人にも見せる / 2: 座っていない人にだけ見せる）
function canSeeM(pid, m) { return (m.who && outside(pid) || (m.who !== 2 && canSeeT(pid, m.T))) && (m.v === undefined || sideOf(m.T, pid) === m.v) && (m.only === undefined || m.only === pid); }
function hideM(id) { var ids = api.getPlayerIds(); for (var q of ids) setSee(q, id, canSeeM(q, MESH_HIT[id])); }
// 着席状態が変わった人だけ、全メッシュの見え方を付け直す
function refreshVis(force) {
  var ids = api.getPlayerIds();
  for (var pid of ids) {
    var f = findSeat(pid), key = `${f ? "b" + f.T.id : ""}|${TABLES.map((T) => sideOf(T, pid)).join("")}|${seatedElse(pid, BG) ? "c" : ""}`;
    if (!force && VISKEY[pid] === key) continue;
    VISKEY[pid] = key;
    for (var id in MESH_HIT) setSee(pid, id, canSeeM(pid, MESH_HIT[id]));
  }
}
function delMesh(id) {
  if (id == null) return;
  dropMesh(id);
  delete MESH_HIT[id];
  MESH_COUNT = Math.max(0, MESH_COUNT - 1);
}

// ---- 3. ゲームロジック: オセロ ----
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
  init() {
    var b = []; for (var i = 0; i < 64; i++) b.push(0);
    b[27] = 2; b[28] = 1; b[35] = 1; b[36] = 2;
    return {b, turn: 0, over: false};
  },
  turn(st) { return st.turn; },
  onTurn(T, isHuman) {
    T.sel = null; T.hints = {};
    if (isHuman) { var l = otLegal(T.st.b, T.st.turn); for (var q of l) T.hints[q] = true; }
  },
  click(T, side, hit) {
    if (hit.t !== "sq") return {err: "盤面のマスを選んでください"};
    var idx = hit.r * 8 + hit.c;
    if (!otFlips(T.st.b, idx, side).length) return {err: "そこには置けません（緑の印のマスに置けます）"};
    return {move: idx};
  },
  apply: function (st, idx) {
    var side = st.turn, f = otFlips(st.b, idx, side), notes = [];
    st.b[idx] = side + 1;
    for (var q of f) st.b[q] = side + 1;
    var nx = 1 - side;
    if (otLegal(st.b, nx).length) st.turn = nx;
    else if (otLegal(st.b, side).length) notes.push(this.sideNames[nx] + "は置ける場所がないのでパスです"); else st.over = true;
    return {text: `${this.sideNames[side]} ${otName(idx)}（${f.length}枚返し）`, notes};
  },
  result(st) { if (!st.over) return null; var n = otCount(st.b), w = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : -1; return {winner: w, text: `黒 ${n[0]} - 白 ${n[1]}`}; },
  cpu(st, side) {
    var l = otLegal(st.b, side); if (!l.length) return null;
    var best = [], bs = -1e9;
    for (var idx of l) {
      var r = (idx / 8) | 0, c = idx % 8, s = otFlips(st.b, idx, side).length + Math.random() * 0.5, edgeR = r === 0 || r === 7, edgeC = c === 0 || c === 7;
      if (edgeR && edgeC) s += 100; else if (edgeR || edgeC) s += 8;
      var nr = r <= 1 ? 0 : r >= 6 ? 7 : -1, nc = c <= 1 ? 0 : c >= 6 ? 7 : -1;
      if (nr >= 0 && nc >= 0 && st.b[nr * 8 + nc] === 0 && !(edgeR && edgeC)) s -= (r !== nr && c !== nc) ? 40 : 15;
      if (s > bs) { bs = s; best = [idx]; } else if (s === bs) best.push(idx);
    }
    return randPick(best);
  },
  draw(T, D) {
    var st = T.st;
    D.lines(8);
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var i = r * 8 + c;
      D.tile(r, c, T.last === i ? B.last : ((r + c) % 2 ? B.othelloA : B.othelloB));
      D.mark(r, c, T.hints[i] ? B.othelloHint : null); // 置ける所の印は、手番の人にだけ見せる
      D.piece(r, c, st.b[i] ? { mesh: true, parts: CFG.disc.parts, body: st.b[i] === 1 ? CFG.disc.black : CFG.disc.white, prompt: st.b[i] === 1 ? "黒の石" : "白の石", block: st.b[i] === 1 ? B.black : B.white } : null);
    }
  },
  text(T) { var n = otCount(T.st.b); return [{str: `黒 ${n[0]}   白 ${n[1]}\n`, style: {color: WHITE, fontWeight: "700", fontSize: "24px"}}]; },
};

// ---- 4. ゲームロジック: 将棋 ----
var SG_HAND = ["R", "B", "G", "S", "N", "L", "P"], SG_N1 = {K: "玉", R: "飛", B: "角", G: "金", S: "銀", N: "桂", L: "香", P: "歩"}, SG_LONG = {K: "玉将", R: "飛車", B: "角行", G: "金将", S: "銀将", N: "桂馬", L: "香車", P: "歩兵"};
var SG_P1 = {R: "龍", B: "馬", S: "全", N: "圭", L: "杏", P: "と"}, SG_PL = {R: "龍", B: "馬", S: "成銀", N: "成桂", L: "成香", P: "と"};
var SG_VAL = {K: 1000, R: 10, B: 8, G: 6, S: 5, N: 4, L: 3, P: 1}, SG_PVAL = {R: 13, B: 11, S: 6, N: 6, L: 6, P: 6};
var ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], GOLD = [[1, 0], [1, -1], [1, 1], [0, -1], [0, 1], [-1, 0]];
var SG_STEP = {K: ORTH.concat(DIAG), G: GOLD, S: [[1, 0], [1, -1], [1, 1], [-1, -1], [-1, 1]], N: [[2, -1], [2, 1]], P: [[1, 0]]}, SG_SLIDE = {R: ORTH, B: DIAG, L: [[1, 0]]}, KANJI_NUM = "一二三四五六七八九";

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
      if (!q) out.push(rr * 9 + cc);
      else { if (q.s !== p.s || withOwn) out.push(rr * 9 + cc); break; }
      rr += f * d[0]; cc += d[1];
    }
  }
  return out;
}
function sgAttacked(b, idx, bySide) {
  for (var i = 0; i < 81; i++) { var p = b[i]; if (p && p.s === bySide && sgTargets(b, i, true).indexOf(idx) >= 0) return true; }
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
      if (ps >= 1) out.push({from: i, to: t[j], promo: true});
      if (ps <= 1) out.push({from: i, to: t[j], promo: false});
    }
  }
  for (j = 0; j < SG_HAND.length; j++) {
    var k = SG_HAND[j];
    if (!st.hand[side][k]) continue;
    for (i = 0; i < 81; i++) if (sgDropOk(b, k, side, i)) out.push({drop: k, to: i});
  }
  return out;
}
function sgKing(b, side) { for (var i = 0; i < 81; i++) if (b[i] && b[i].k === "K" && b[i].s === side) return i; return -1; }
function sgInCheck(b, side) { var k = sgKing(b, side); return k >= 0 && sgAttacked(b, k, 1 - side); }
// 反則ではない手か: 自分の王が取られる形になる手と、打ち歩詰めは指せない
function sgLegal(st, side, mv, noMate) {
  var s2 = sgClone(st);
  s2.turn = side;
  SHOGI.apply(s2, mv);
  if (sgInCheck(s2.b, side)) return false;
  return !(mv.drop === "P" && !noMate && sgInCheck(s2.b, 1 - side) && !sgAny(s2, 1 - side, true));
}
// 指せる手が 1 つでもあれば、その手（なければ null = 詰み）
function sgAny(st, side, noMate) {
  var b = st.b, i, j, t;
  for (i = 0; i < 81; i++) {
    if (!b[i] || b[i].s !== side) continue;
    t = sgTargets(b, i, false);
    for (j = 0; j < t.length; j++) { var mv = {from: i, to: t[j], promo: sgPromo(b, i, t[j]) === 2}; if (sgLegal(st, side, mv, true)) return mv; }
  }
  for (j = SG_HAND.length - 1; j >= 0; j--) if (st.hand[side][SG_HAND[j]]) for (i = 0; i < 81; i++) {
    if (!sgDropOk(b, SG_HAND[j], side, i)) continue;
    var d = {drop: SG_HAND[j], to: i};
    if (sgLegal(st, side, d, noMate)) return d;
  }
  return null;
}
function sgClone(st) {
  var h = [{}, {}];
  for (var s = 0; s < 2; s++) for (var k in st.hand[s]) h[s][k] = st.hand[s][k];
  return {b: st.b.slice(), hand: h, turn: st.turn, winner: st.winner, ply: st.ply};
}
// 駒の見た目: 先手 = 茶色、後手 = 紺色。字は白、成った駒は黄色
function sgSpec(side, text, prom, font, prompt, block) {
  var P = CFG.piece, tg = side === 0 ? P.senteTag : P.goteTag;
  return {
    mesh: CFG.shogiMeshPieces, block, prompt,
    body: side === 0 ? P.senteBody : P.goteBody,
    tag: tagObj(text, prom ? tg.prom : tg.fg, tg.bg, font === P.font ? P.tagFont : P.tagHandFont),
    label: {content: [{str: text, style: {color: prom ? tg.prom : tg.fg, fontSize: font, fontWeight: P.weight}}], backgroundColor: "rgba(0,0,0,0)"},
  };
}
function sgSq(idx) { return (9 - (idx % 9)) + KANJI_NUM[(idx / 9) | 0]; }

var SHOGI = {
  id: "shogi", name: "将棋", N: 9, sideNames: ["先手", "後手"], usesHands: true,
  init() {
    var b = [], i, back = ["L", "N", "S", "G", "K", "G", "S", "N", "L"];
    for (i = 0; i < 81; i++) b.push(null);
    for (i = 0; i < 9; i++) { b[0 * 9 + i] = {s: 1, k: back[i], p: false}; b[8 * 9 + i] = {s: 0, k: back[i], p: false}; b[2 * 9 + i] = {s: 1, k: "P", p: false}; b[6 * 9 + i] = {s: 0, k: "P", p: false}; }
    b[1 * 9 + 1] = {s: 1, k: "R", p: false}; b[1 * 9 + 7] = {s: 1, k: "B", p: false};
    b[7 * 9 + 1] = {s: 0, k: "B", p: false}; b[7 * 9 + 7] = {s: 0, k: "R", p: false};
    var hand = [{}, {}];
    for (i = 0; i < SG_HAND.length; i++) { hand[0][SG_HAND[i]] = 0; hand[1][SG_HAND[i]] = 0; }
    return {b, hand, turn: 0, winner: null, ply: 0};
  },
  turn(st) { return st.turn; },
  onTurn(T) { T.sel = null; T.hints = {}; },
  click(T, side, hit) {
    var st = T.st, b = st.b, i, t;
    if (hit.t === "hand") {
      if (hit.s !== side) return {err: "相手の駒台です"};
      var k = SG_HAND[hit.i];
      if (!st.hand[side][k]) return {err: "その駒は持っていません"};
      T.sel = {drop: k}; T.hints = {};
      for (i = 0; i < 81; i++) if (sgDropOk(b, k, side, i) && sgLegal(st, side, {drop: k, to: i})) T.hints[i] = true;
      if (!Object.keys(T.hints).length) { T.sel = null; return {err: sgInCheck(b, side) ? "王手されています。その駒を打っても防げません" : "その駒を打てる場所がありません"}; }
      return {};
    }
    if (hit.t !== "sq") return {};
    var idx = hit.r * 9 + hit.c, p = b[idx];
    if (T.sel && T.hints[idx]) {
      if (T.sel.drop) return {move: {drop: T.sel.drop, to: idx}};
      var ps = sgPromo(b, T.sel.from, idx);
      if (ps === 2) return {move: {from: T.sel.from, to: idx, promo: true}};
      if (ps === 1) return { title: SG_LONG[b[T.sel.from].k] + "を成りますか？（承認=成る / 拒否=成らない）", choices: [{move: {from: T.sel.from, to: idx, promo: true}}, {move: {from: T.sel.from, to: idx, promo: false}}] };
      return {move: {from: T.sel.from, to: idx, promo: false}};
    }
    if (p && p.s === side) {
      T.sel = {from: idx}; T.hints = {};
      t = sgTargets(b, idx, false);
      for (i = 0; i < t.length; i++) if (sgLegal(st, side, {from: idx, to: t[i], promo: false})) T.hints[t[i]] = true;
      if (Object.keys(T.hints).length) return {};
      return {err: !t.length ? "その駒は動かせません" : sgInCheck(b, side) ? "王手されています。その駒では防げません" : "その駒を動かすと王が取られてしまいます"};
    }
    var was = T.sel;
    T.sel = null; T.hints = {};
    return was ? {err: "そこには動かせません。もう一度、動かす駒を選んでください"} : p ? {err: "それは相手の駒です"} : {};
  },
  apply(st, mv) {
    var side = st.turn, mark = side === 0 ? "▲" : "△", text;
    if (mv.drop) { st.b[mv.to] = {s: side, k: mv.drop, p: false}; st.hand[side][mv.drop]--; text = mark + sgSq(mv.to) + SG_N1[mv.drop] + "打"; } else {
      var p = st.b[mv.from], cap = st.b[mv.to], ps = sgPromo(st.b, mv.from, mv.to);
      if (cap) { if (cap.k === "K") st.winner = side; else st.hand[side][cap.k]++; }
      st.b[mv.to] = {s: side, k: p.k, p: p.p || !!mv.promo};
      st.b[mv.from] = null;
      text = mark + sgSq(mv.to) + sgLabel(p) + (ps === 1 ? (mv.promo ? "成" : "不成") : "") + (cap ? `（${sgLongName(cap)}を取る）` : "");
    }
    st.turn = 1 - side; st.ply++;
    return {text, notes: []};
  },
  result: function (st) {
    if (st.winner !== null) return {winner: st.winner, text: this.sideNames[st.winner] + "が玉を取りました"};
    var me = st.turn, chk = sgInCheck(st.b, me);
    if (!sgAny(st, me)) return {winner: 1 - me, text: chk ? "詰みです" : this.sideNames[me] + "に指せる手がありません"};
    // 千日手: 同じ局面が 4 回で引き分け（ずっと王手をかけ続けていたら、かけた側の負け）
    var key = me + JSON.stringify(st.b.map((q) => q ? q.s + q.k + (q.p ? "+" : "") : 0)) + JSON.stringify(st.hand), R = st.rep = st.rep || {}, q = R[key] = R[key] || [0, 0];
    q[0]++; if (chk) q[1]++;
    if (q[0] >= 4) return q[1] === q[0] ? {winner: me, text: "連続王手の千日手（王手をかけ続けた側の負け）"} : {winner: -1, text: "千日手（同じ局面が 4 回）"};
    if (st.ply >= CFG.shogiMaxPly) return {winner: -1, text: CFG.shogiMaxPly + "手に達したため"};
    return null;
  },
  notice(st) {
    for (var i = 0; i < 81; i++) { var q = st.b[i]; if (q && q.k === "K" && q.s === st.turn && sgAttacked(st.b, i, 1 - st.turn)) return "王手"; }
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
      if (kIdx >= 0 && sgAttacked(s2.b, kIdx, op)) continue; // 自分の王が取られる手は反則
      if (mv.drop === "P" && oIdx >= 0 && sgAttacked(s2.b, oIdx, side) && !sgAny(s2, op)) continue; // 打ち歩詰め
      if (sgAttacked(s2.b, mv.to, op)) s -= sgVal(moved) * (sgAttacked(s2.b, mv.to, side) ? 6 : 9);
      if (oIdx >= 0 && sgAttacked(s2.b, oIdx, side)) s += 4;
      if (s > bs) { bs = s; best = mv; }
    }
    return best || sgAny(st, side);
  },
  draw(T, D) {
    var st = T.st, side = st.turn, r, c, i, p;
    for (r = 0; r < 9; r++) for (c = 0; c < 9; c++) {
      i = r * 9 + c; p = st.b[i];
      var tile = (r + c) % 2 ? B.shogiA : B.shogiB;
      if (T.last && (T.last.to === i || T.last.from === i)) tile = B.last;
      if (T.hints[i]) tile = p ? B.take : B.hint;
      if (T.sel && T.sel.from === i) tile = B.sel;
      D.tile(r, c, tile);
      D.piece(r, c, p ? sgSpec(p.s, sgChar(p), p.p, CFG.piece.font, (p.s === 0 ? "先手の" : "後手の") + sgLongName(p), p.s === 0 ? (p.p ? B.senteProm : B.senteP) : (p.p ? B.goteProm : B.goteP)) : null);
    }
    for (var s = 0; s < 2; s++) for (i = 0; i < SG_HAND.length; i++) {
      var k = SG_HAND[i], n = st.hand[s][k];
      D.handTile(s, i, (T.sel && T.sel.drop === k && side === s) ? B.sel : B.stand);
      D.hand(s, i, n ? sgSpec(s, SG_N1[k] + (n > 1 ? "×" + n : ""), false, n > 1 ? CFG.piece.handFontN : CFG.piece.handFont, (s === 0 ? "先手の持ち駒 " : "後手の持ち駒 ") + SG_LONG[k] + " x" + n, s === 0 ? B.senteP : B.goteP) : null);
    }
  },
  text(T, viewSide) {
    var st = T.st, me = viewSide === 1 ? 1 : 0, out = [];
    [me, 1 - me].forEach((s) => {
      var t = SG_HAND.filter((k) => st.hand[s][k]).map((k) => SG_N1[k] + (st.hand[s][k] > 1 ? st.hand[s][k] : "")).join(" ");
      out.push({str: `${viewSide < 0 ? (s ? "後手" : "先手") : s === me ? "あなた" : "相手"}の駒: ${s ? "紺色" : "茶色"}\n`, style: {color: s ? "#9db8ff" : "#ffb877", fontWeight: "700"}});
      out.push({str: `  持ち駒: ${t || "なし"}\n`, style: {color: WHITE}});
    });
    out.push({str: "黄色い字は成った駒（全 = 成銀、圭 = 成桂、杏 = 成香）\n", style: {color: "#c3ccd3", fontSize: "13px"}});
    return out;
  },
};

// ---- 4.4 ゲームロジック: チェス ----
//   盤は b[段 x 8 + 列]。段 0 が黒の側、段 7 が白の側。駒 = {s: 0 白 / 1 黒, k: K Q R B N P}
var CS_NAME = {K: "キング", Q: "クイーン", R: "ルーク", B: "ビショップ", N: "ナイト", P: "ポーン"}, CS_PICK = ["Q", "R", "B", "N"], CS_ALL = ["Q", "R", "B", "N", "P"];
var CS_KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], CS_VAL = {K: 0, Q: 9, R: 5, B: 3, N: 3, P: 1};
function csSq(i) { return "abcdefgh"[i % 8] + (8 - ((i / 8) | 0)); }
function csAt(b, r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8 ? b[r * 8 + c] : undefined; }
// マス i に by の駒が利いているか
function csHit(b, i, by) {
  var r = (i / 8) | 0, c = i % 8, f = by === 0 ? 1 : -1, d, k, q, is = (p, ks) => p && p.s === by && ks.indexOf(p.k) >= 0;
  if (is(csAt(b, r + f, c - 1), "P") || is(csAt(b, r + f, c + 1), "P")) return true;
  for (d of CS_KN) if (is(csAt(b, r + d[0], c + d[1]), "N")) return true;
  for (d of OT_DIRS) for (k = 1; k < 8; k++) {
    q = csAt(b, r + d[0] * k, c + d[1] * k);
    if (q === undefined) break;
    if (!q) continue;
    if (is(q, (d[0] && d[1] ? "QB" : "QR") + (k === 1 ? "K" : ""))) return true;
    break;
  }
  return false;
}
function csCheck(b, s) { var k = findIdx(b, (p) => p && p.k === "K" && p.s === s); return k >= 0 && csHit(b, k, 1 - s); }
// 駒 i が動ける先（反則の手も入る）
function csGo(st, i) {
  var b = st.b, p = b[i], r = (i / 8) | 0, c = i % 8, out = [], f = p.s === 0 ? -1 : 1, d, k, q;
  function add(rr, cc) { q = csAt(b, rr, cc); if (q === undefined || (q && q.s === p.s)) return false; out.push(rr * 8 + cc); return !q; }
  if (p.k === "P") {
    if (csAt(b, r + f, c) === null) { out.push((r + f) * 8 + c); if (r === (p.s === 0 ? 6 : 1) && !csAt(b, r + 2 * f, c)) out.push((r + 2 * f) * 8 + c); }
    for (d = -1; d < 2; d += 2) { q = csAt(b, r + f, c + d); if (q !== undefined && (q ? q.s !== p.s : st.ep === (r + f) * 8 + c + d)) out.push((r + f) * 8 + c + d); }
    return out;
  }
  if (p.k === "N") { for (d of CS_KN) add(r + d[0], c + d[1]); return out; }
  for (d of OT_DIRS) if (p.k === "K" || p.k === "Q" || (p.k === "B") === !!(d[0] && d[1])) for (k = 1; k < (p.k === "K" ? 2 : 8) && add(r + d[0] * k, c + d[1] * k); k++) ;
  // キャスリング: 王とルークがまだ動いていなくて、間が空いていて、王が利きの中を通らない
  if (p.k === "K" && !csHit(b, i, 1 - p.s)) for (d = 0; d < 2; d++) if (st.castle[p.s][d]) {
    var step = d ? -1 : 1, rook = r * 8 + (d ? 0 : 7), ok = true;
    for (k = i + step; k !== rook; k += step) if (b[k]) ok = false;
    if (ok && !csHit(b, i + step, 1 - p.s)) out.push(i + 2 * step);
  }
  return out;
}
// 駒を動かす（b だけ）。取った駒を返す
function csPut(st, mv) {
  var b = st.b, p = b[mv.from], cap = b[mv.to], d = mv.to - mv.from;
  if (p.k === "P" && mv.to === st.ep && d % 8) { var q = mv.to + (p.s === 0 ? 8 : -8); cap = b[q]; b[q] = null; }
  if (p.k === "K" && Math.abs(d) === 2) { b[mv.from + d / 2] = b[mv.from + (d > 0 ? 3 : -4)]; b[mv.from + (d > 0 ? 3 : -4)] = null; }
  b[mv.to] = mv.promo ? {s: p.s, k: mv.promo} : p; b[mv.from] = null;
  return cap;
}
function csSafe(st, mv) { var s = st.b[mv.from].s, q = {b: st.b.slice(), ep: st.ep}; csPut(q, mv); return !csCheck(q.b, s); }
function csLegal(st, i) { return csGo(st, i).filter((to) => csSafe(st, {from: i, to})); }
function csAny(st, s) { for (var i = 0; i < 64; i++) if (st.b[i] && st.b[i].s === s && csLegal(st, i).length) return true; return false; }
function csPromo(b, from, to) { return b[from].k === "P" && (to < 8 || to > 55); }
function csMoves(st, s) {
  var out = [];
  for (var i = 0; i < 64; i++) if (st.b[i] && st.b[i].s === s) csLegal(st, i).forEach((to) => { if (csPromo(st.b, i, to)) CS_PICK.forEach((k) => out.push({from: i, to, promo: k})); else out.push({from: i, to}); });
  return out;
}
// どちらも詰ませられない駒しか残っていないか
function csDead(b) {
  var minor = 0, col = {}, i, p;
  for (i = 0; i < 64; i++) if ((p = b[i]) && p.k !== "K") { if (p.k !== "B" && p.k !== "N") return false; minor++; col[p.k === "N" ? "N" : (((i / 8) | 0) + i) % 2] = 1; }
  return minor < 2 || (!col.N && Object.keys(col).length === 1);
}
// 白 = 白い駒、黒 = 黒い駒。字は、実機の名札の黒いふちで潰れないように、暗い地に明るい色
function csSpec(side, k, n) {
  var P = CFG.chess, big = k !== "P", t = k + (n > 1 ? "×" + n : ""), font = n > 1 ? "36px" : big ? P.font : P.pawnFont;
  return {
    mesh: true, parts: P.parts[k], body: side === 0 ? P.white : P.black, block: side === 0 ? B.white : B.black, prompt: (side === 0 ? "白の" : "黒の") + CS_NAME[k],
    tag: tagObj(t, side === 0 ? WHITE : P.blackText, side === 0 ? P.whiteTag : P.blackTag, "40px"),
    label: {content: [{str: t, style: {color: side === 0 ? WHITE : P.blackText, fontSize: font, fontWeight: "700"}}], backgroundColor: side === 0 ? P.whiteTag : "rgba(0,0,0,0)"},
  };
}

var CHESS = {
  id: "chess", name: "チェス", N: 8, sideNames: ["白", "黒"], usesHands: false, stand: true,
  init() {
    var b = [], i, back = "RNBQKBNR";
    for (i = 0; i < 64; i++) b.push(i < 8 ? {s: 1, k: back[i]} : i < 16 ? {s: 1, k: "P"} : i > 55 ? {s: 0, k: back[i - 56]} : i > 47 ? {s: 0, k: "P"} : null);
    return {b, turn: 0, castle: [[true, true], [true, true]], ep: -1, half: 0, ply: 0, cap: [{}, {}], log: ""};
  },
  turn(st) { return st.turn; },
  onTurn(T) { T.sel = null; T.hints = {}; },
  click(T, side, hit) {
    var st = T.st, b = st.b;
    if (hit.t !== "sq") return {};
    var i = hit.r * 8 + hit.c, p = b[i];
    if (T.sel && T.hints[i]) {
      var from = T.sel.from;
      if (!csPromo(b, from, i)) return {move: {from, to: i}};
      return {title: "ポーンが一番奥に着きました。盤の横の黄色いマスから、なる駒をクリックしてください", pick: true, choices: CS_PICK.map((k) => ({move: {from, to: i, promo: k}}))};
    }
    if (p && p.s === side) {
      T.sel = {from: i}; T.hints = {};
      csLegal(st, i).forEach((to) => { T.hints[to] = true; });
      if (Object.keys(T.hints).length) return {};
      return {err: !csGo(st, i).length ? "その駒は動かせません" : csCheck(b, side) ? "チェックされています。その駒では防げません" : "その駒を動かすとキングが取られてしまいます"};
    }
    var was = T.sel;
    T.sel = null; T.hints = {};
    return was ? {err: "そこには動かせません。もう一度、動かす駒を選んでください"} : p ? {err: "それは相手の駒です"} : {};
  },
  apply(st, mv) {
    var s = st.turn, p = st.b[mv.from], ep = p.k === "P" && mv.to === st.ep, cap = csPut(st, mv), d = mv.to - mv.from, notes = [];
    var text = `${s ? "黒" : "白"} ${CS_NAME[p.k]} ${csSq(mv.from)}→${csSq(mv.to)}`;
    if (p.k === "K" && Math.abs(d) === 2) text += "（キャスリング）";
    if (cap) { st.cap[s][cap.k] = (st.cap[s][cap.k] || 0) + 1; text += ep ? "（アンパッサンでポーンを取る）" : `（${CS_NAME[cap.k]}を取る）`; }
    if (mv.promo) text += `（${CS_NAME[mv.promo]}になる）`;
    if (p.k === "K") st.castle[s] = [false, false];
    [[56, 0, 1], [63, 0, 0], [0, 1, 1], [7, 1, 0]].forEach((q) => { if (mv.from === q[0] || mv.to === q[0]) st.castle[q[1]][q[2]] = false; });
    st.ep = p.k === "P" && Math.abs(d) === 16 ? mv.from + d / 2 : -1;
    st.half = cap || p.k === "P" ? 0 : st.half + 1;
    st.log += (st.log ? " " : "") + csSq(mv.from) + csSq(mv.to);
    st.turn = 1 - s; st.ply++;
    return {text, notes};
  },
  result(st) {
    var me = st.turn, b = st.b;
    if (!csAny(st, me)) return csCheck(b, me) ? {winner: 1 - me, text: "チェックメイト（詰み）"} : {winner: -1, text: "ステイルメイト（動かせる駒がない）"};
    if (csDead(b)) return {winner: -1, text: "どちらも詰ませられる駒がない"};
    if (st.half >= 100) return {winner: -1, text: "50 手のあいだ、駒を取る手もポーンの手もない"};
    var epOk = st.ep >= 0 && [0, 1, 2, 3, 4, 5, 6, 7].some((c) => { var i = (me === 0 ? 24 : 32) + c, p = b[i]; return p && p.s === me && p.k === "P" && Math.abs(c - st.ep % 8) === 1 && csSafe(st, {from: i, to: st.ep}); });
    var key = me + b.map((q) => q ? (q.s ? q.k.toLowerCase() : q.k) : "-").join("") + st.castle.join() + (epOk ? st.ep : ""), R = st.rep = st.rep || {};
    R[key] = (R[key] || 0) + 1;
    return R[key] >= 3 ? {winner: -1, text: "同じ局面が 3 回"} : null;
  },
  notice(st) { return csCheck(st.b, st.turn) ? "チェック（王手）" : null; },
  // 1 手だけ読む簡単な CPU（先読みが使えないとき・時間切れのとき）
  cpu(st, side) {
    var best = null, bs = -1e9;
    csMoves(st, side).forEach((mv) => {
      var p = st.b[mv.from], cap = st.b[mv.to], q = {b: st.b.slice(), ep: st.ep}, v = mv.promo || p.k, s = Math.random() + (cap ? CS_VAL[cap.k] * 10 : 0) + (mv.promo ? CS_VAL[mv.promo] * 9 : 0);
      csPut(q, mv);
      if (csHit(q.b, mv.to, 1 - side)) s -= CS_VAL[v] * (csHit(q.b, mv.to, side) ? 5 : 10);
      if (csHit(st.b, mv.from, 1 - side)) s += CS_VAL[p.k] * 4;
      s += 3 - Math.max(Math.abs(mv.to % 8 - 3.5), Math.abs(((mv.to / 8) | 0) - 3.5)) - (p.k === "K" && Math.abs(mv.to - mv.from) !== 2 ? 3 : 0);
      var foe = {b: q.b, castle: [[false, false], [false, false]], ep: -1};
      if (csCheck(q.b, 1 - side)) s += csAny(foe, 1 - side) ? 2 : 1e6;
      if (s > bs) { bs = s; best = mv; }
    });
    return best;
  },
  draw(T, D) {
    var st = T.st, side = st.turn, pick = T.pending && T.pending.pick ? T.pending : null, chk = T.phase === "play" && csCheck(st.b, side), r, c, i, p, s;
    for (r = 0; r < 8; r++) for (c = 0; c < 8; c++) {
      i = r * 8 + c; p = st.b[i];
      var tile = (r + c) % 2 ? B.chessA : B.chessB;
      if (T.last && (T.last.to === i || T.last.from === i)) tile = B.last;
      if (chk && p && p.k === "K" && p.s === side) tile = B.check;
      if (T.hints[i]) tile = p || (i === st.ep && T.sel && st.b[T.sel.from].k === "P") ? B.take : B.hint;
      if ((T.sel && T.sel.from === i) || (pick && (pick.choices[0].move.from === i || pick.choices[0].move.to === i))) tile = B.sel;
      D.tile(r, c, tile);
      D.piece(r, c, p ? csSpec(p.s, p.k) : null);
    }
    // 盤の横: ふだんは取った駒、ポーンが奥に着いたときは、なれる駒を並べる
    for (s = 0; s < 2; s++) for (i = 0; i < 7; i++) {
      var ch = pick && pick.side === s && i < 4, k = ch ? CS_PICK[i] : CS_ALL[i], n = k && !ch ? st.cap[s][k] || 0 : 0;
      D.handTile(s, i, ch ? B.sel : B.stand);
      D.hand(s, i, ch ? csSpec(s, k) : n ? csSpec(1 - s, k, n) : null);
    }
  },
  text(T, viewSide) {
    var st = T.st, me = viewSide === 1 ? 1 : 0, out = [], sum = (s) => CS_ALL.reduce((a, k) => a + (st.cap[s][k] || 0) * CS_VAL[k], 0);
    [me, 1 - me].forEach((s) => {
      var t = CS_ALL.filter((k) => st.cap[s][k]).map((k) => k + (st.cap[s][k] > 1 ? st.cap[s][k] : "")).join(" ");
      out.push({str: `${viewSide < 0 ? (s ? "黒" : "白") : s === me ? "あなた" : "相手"}の駒: ${s ? "黒い駒" : "白い駒"}\n`, style: {color: s ? "#ffd977" : WHITE, fontWeight: "700"}});
      out.push({str: `  取った駒: ${t || "なし"}${sum(s) > sum(1 - s) ? "  +" + (sum(s) - sum(1 - s)) : ""}\n`, style: {color: WHITE}});
    });
    out.push({str: "K キング  Q クイーン\nR ルーク  B ビショップ\nN ナイト  P ポーン\n", style: {color: "#c3ccd3", fontSize: "13px"}});
    return out;
  },
};

var BOARD_GAMES = {othello: OTHELLO, shogi: SHOGI, chess: CHESS};

// --------------------
// 4.5 CPU の思考（オセロ・将棋・チェス共通の先読み + それぞれの局面の評価）
//   反復深化（1 手読み、2 手読み…と深くする）のアルファベータ探索。1 回の処理で終わらせず、毎 tick 少しずつ進めて途中から再開する。
//   強さは CFG.think で変えられる（nodes を増やすほど深く読む）
// --------------------
var AI_INF = 1e6, AI_MATE = 1e5;
// g: ゲームごとの部品 { check, eval, leaf, gen, make, unmake, none, key, nullOn, nullOff }
// o: { root: 最初の手の一覧, bonus: { 手: 点 }, nodes: 読む局面の数, depth: 深さの上限, sel: 読む手を絞る, noNull: パスの読みを使わない, win: [下限, 上限], step: 深さの増え方 }
function aiSearch(g, o) {
  var F = [], p = 0, R = 0, i, tt = g.tt, HS = g.hist, KL = g.kill, bonus = o.bonus || {};
  for (i = 0; i < 80; i++) F.push({d: 0, a: 0, b: 0, a0: 0, best: 0, bm: 0, mv: [], sc: [], i: 0, st: 0, chk: false, cnt: 0, m: 0, q: false, r: 0, full: true, e: 0, nul: false, k1: 0, k2: 0});
  var S = {nodes: 0, depth: 0, best: o.root[0] || 0, score: 0, done: !o.root.length, list: o.root.map((m) => [m, 0]), step, stop};
  g.gen_ = (g.gen_ || 0) + 1;
  function iter(d) {
    var f = F[0]; p = 0;
    f.d = d; f.a = f.a0 = o.win ? o.win[0] : -AI_INF; f.b = o.win ? o.win[1] : AI_INF; f.best = -AI_INF; f.bm = 0; f.cnt = 0; f.i = 0; f.st = 1; f.chk = g.check(); f.nul = false; f.e = 0;
    f.mv.length = f.sc.length = 0;
    for (var k = 0; k < S.list.length; k++) { f.mv.push(S.list[k][0]); f.sc.push(1e7 - k); S.list[k][1] = -AI_INF; }
  }
  function push(d, a, b, nul) { var f = F[++p]; f.d = d; f.a = f.a0 = a; f.b = b; f.st = 0; f.nul = nul; }
  function ret(v) { // この局面の点が決まった: 記録して 1 つ上に戻る
    var f = F[p];
    R = v;
    if (p === 0) {
      S.depth = f.d; S.score = v;
      if (f.bm) S.best = f.bm;
      S.list.sort((x, y) => (y[0] === S.best) - (x[0] === S.best) || y[1] - x[1]);
      if (Math.abs(v) > AI_MATE - 300 || f.d >= (o.depth || 30) || S.nodes > o.nodes * 0.55 || S.list.length === 1 && !o.win) S.done = true; else iter(f.d + (o.step || 1));
      return;
    }
    if (f.k1 !== undefined && f.d > 0) {
      var h = aiSlot(tt, f.k1);
      if (tt.g[h] !== g.gen_ || tt.d[h] <= f.d) { tt.k[h] = f.k1; tt.k2[h] = f.k2; tt.d[h] = f.d; tt.v[h] = v; tt.m[h] = f.bm; tt.f[h] = v >= f.b ? 1 : v > f.a0 ? 0 : 2; tt.g[h] = g.gen_; }
    }
    p--;
  }
  // 途中でやめる: 盤を考え始める前の形に戻す
  function stop() {
    for (; p >= 0; p--) { if (F[p].st === 3) g.unmake(F[p].m); else if (F[p].st === 2) g.nullOff(); F[p].st = 1; }
    p = 0;
    S.done = true;
  }
  function begin(f) { f.mv.length = f.sc.length = 0; f.i = 0; f.cnt = 0; f.best = -AI_INF; f.bm = 0; f.st = 1; g.gen(f, p); }
  function step() {
    var f = F[p], m, v, k, j, h, bn;
    if (f.st === 0) {
      S.nodes++;
      f.chk = g.check();
      if (f.chk && o.ext !== 0 && p < F[0].d * 2 + 2) f.d++; // 王手には 1 手深く読む
      g.key(f);
      h = tt.s[f.k1 & tt.mask]; f.ttm = 0;
      if (h && tt.k[h] === f.k1 && tt.k2[h] === f.k2) {
        f.ttm = tt.m[h];
        if (tt.g[h] === g.gen_ && tt.d[h] >= f.d && f.d > 0) { v = tt.v[h]; k = tt.f[h]; if (k === 0 || (k === 1 && v >= f.b) || (k === 2 && v <= f.a)) { R = v; p--; return; } }
      }
      if (f.d <= 0 || p > 60) { f.d = 0; R = g.leaf(f.a, f.b, p); p--; return; }
      if (o.sel && !f.chk) {
        f.e = g.eval();
        if (f.d >= 2 && !f.nul && !o.noNull && f.e >= f.b && f.b < AI_MATE - 300) { f.st = 2; g.nullOn(); push(f.d - 3, -f.b, -f.b + 1, true); return; }
      }
      begin(f); return;
    }
    if (f.st === 2) { g.nullOff(); if (-R >= f.b) { f.bm = 0; ret(f.b); return; } begin(f); return; }
    if (f.st === 1) {
      if (f.i >= f.mv.length) { ret(f.cnt ? f.best : g.none(p)); return; }
      for (k = f.i, j = k + 1; j < f.mv.length; j++) if (f.sc[j] > f.sc[k]) k = j;
      m = f.mv[k]; v = f.sc[k]; f.mv[k] = f.mv[f.i]; f.sc[k] = f.sc[f.i]; f.mv[f.i] = m; f.sc[f.i] = v; f.i++;
      f.q = v < 85e4;
      // 残りは静かな手だけ: 浅い所では、見込みのある手だけ読む
      if (o.sel && p && f.q && !f.chk && f.cnt && f.best > -AI_MATE + 300 && (f.cnt >= (f.d <= 1 ? 6 : f.d === 2 ? 12 : f.d === 3 ? 24 : 60) || (f.d <= 2 && f.e + 130 * f.d <= f.a))) { ret(f.best); return; }
      if (!g.make(m)) return;
      f.m = m; f.cnt++; f.st = 3;
      f.r = o.sel && f.q && !f.chk && f.d >= 2 && f.cnt > 3 ? (f.cnt > 24 && f.d > 3 ? 3 : f.cnt > 9 && f.d > 2 ? 2 : 1) : 0;
      if (!p && o.sel && f.d >= 3 && f.cnt > 10 && !f.chk) f.r = 1;
      f.full = f.cnt === 1;
      bn = p ? 0 : bonus[m] || 0;
      if (f.full) push(f.d - 1, -(f.b - bn), -(f.a - bn), false); else push(f.d - 1 - f.r, -(f.a - bn) - 1, -(f.a - bn), false);
      return;
    }
    // f.st === 3: 1 手先の点が戻ってきた
    m = f.m; bn = p ? 0 : bonus[m] || 0; v = -R + bn;
    if (v > f.a && f.r > 0) { f.r = 0; push(f.d - 1, -(f.a - bn) - 1, -(f.a - bn), false); return; }
    if (v > f.a && v < f.b && !f.full) { f.full = true; push(f.d - 1, -(f.b - bn), -(f.a - bn), false); return; }
    g.unmake(m); f.st = 1;
    if (!p) for (k = 0; k < S.list.length; k++) if (S.list[k][0] === m) S.list[k][1] = v;
    if (v > f.best) { f.best = v; f.bm = m; if (!p) { S.best = m; S.live = v; } }
    if (v > f.a) f.a = v;
    if (v >= f.b) {
      if (f.q || f.sc[f.i - 1] < 9e5) { if (KL[p * 2] !== m) { KL[p * 2 + 1] = KL[p * 2]; KL[p * 2] = m; } k = g.hi(m); HS[k] = Math.min(4e5, (HS[k] || 0) + f.d * f.d * 40); }
      ret(f.best);
    }
  }
  if (!S.done) iter(o.start || 1);
  return S;
}
// Bloxd には Int32Array などの専用配列・findIndex・fill が無いので、ふつうの配列と関数だけで書く
function aiZeros(n) { var a = []; while (n-- > 0) a.push(0); return a; }
// 一度読んだ局面の記録。s[位置] = 記録の番号（0 = なし）で、記録は使った分だけ増える
function aiTable(bits) { return {mask: (1 << bits) - 1, s: aiZeros(1 << bits), k: [0], k2: [0], d: [0], v: [0], m: [0], f: [0], g: [0]}; }
function aiSlot(tt, k1) {
  var h = k1 & tt.mask, e = tt.s[h];
  if (!e) { e = tt.s[h] = tt.k.length; tt.k.push(0); tt.k2.push(0); tt.d.push(0); tt.v.push(0); tt.m.push(0); tt.f.push(0); tt.g.push(-1); }
  return e;
}
function aiRand() { return (Math.random() * 4294967296) | 0; }

// ---- オセロ ----
//   考えること: 角、角の隣の危ないマス、置ける場所の多さ、相手に囲まれた石の少なさ、取り返されない石。終盤は最後まで読み切る
var OT_D = [-11, -10, -9, -1, 1, 9, 10, 11], OT_SQ = [], OT_W = [], OT_Z = null;
(() => {
  var W = [[90, -30, 12, 8], [-30, -60, -4, -3], [12, -4, 4, 2], [8, -3, 2, 1]];
  for (var i = 0; i < 100; i++) OT_W.push(0);
  for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) { OT_SQ.push((r + 1) * 10 + c + 1); OT_W[(r + 1) * 10 + c + 1] = W[r > 3 ? 7 - r : r][c > 3 ? 7 - c : c]; }
})();
function otEngine() {
  var b = aiZeros(100), me = 1, k1 = 0, k2 = 0, empt = 0, fl = [], ST = [], i;
  if (!OT_Z) { OT_Z = []; for (i = 0; i < 602; i++) OT_Z.push(aiRand()); }
  function flips(q, s, act) {
    var o = 3 - s, n = 0;
    for (var d = 0; d < 8; d++) {
      var D = OT_D[d], x = q + D;
      if (b[x] !== o) continue;
      do x += D; while (b[x] === o);
      if (b[x] !== s) continue;
      if (!act) return 1;
      for (x -= D; x !== q; x -= D) { b[x] = s; fl.push(x); k1 ^= OT_Z[x] ^ OT_Z[100 + x]; k2 ^= OT_Z[200 + x] ^ OT_Z[300 + x]; n++; }
    }
    return n;
  }
  function moves(s) { var n = 0; for (var j = 0; j < 64; j++) if (b[OT_SQ[j]] === 0 && flips(OT_SQ[j], s, false)) n++; return n; }
  function final() { var n = 0; for (var j = 0; j < 64; j++) { var v = b[OT_SQ[j]]; if (v) n += v === me ? 1 : -1; } return n === 0 ? 0 : n > 0 ? 50000 + n * 100 : -50000 + n * 100; }
  var EDGE = [[11, 1, 10], [18, -1, 10], [81, 1, -10], [88, -1, -10]];
  function value() {
    var s = 0, mm = 0, om = 0, fm = 0, fo = 0, j, d, x, y, v, e, k, a, o, D;
    for (j = 0; j < 64; j++) {
      x = OT_SQ[j]; v = b[x];
      if (v) { s += v === me ? OT_W[x] : -OT_W[x]; continue; }
      // 空きマスを 1 回見るだけで、両方の「置けるか」と「囲んでいる石」を数える
      a = o = 0;
      for (d = 0; d < 8; d++) {
        D = OT_D[d]; v = b[y = x + D];
        if (v !== 1 && v !== 2) continue;
        if (v === me) { fm++; if (o) continue; } else { fo++; if (a) continue; }
        do y += D; while (b[y] === v);
        if (b[y] === 3 - v) { if (v === me) o = 1; else a = 1; }
      }
      mm += a; om += o;
    }
    if (!mm && !om) return final();
    for (j = 0; j < 4; j++) {
      e = EDGE[j]; v = b[e[0]];
      if (!v) continue;
      k = v === me ? 1 : -1;
      s += k * 150;
      // 角を取ったあとは、隣のマスはもう危なくない。角から続く自分の石は取り返されない
      if (b[e[0] + e[1]] === v) s += 30 * k; else if (b[e[0] + e[1]]) s -= 30 * k;
      if (b[e[0] + e[2]] === v) s += 30 * k; else if (b[e[0] + e[2]]) s -= 30 * k;
      if (b[e[0] + e[1] + e[2]] === v) s += 60 * k; else if (b[e[0] + e[1] + e[2]]) s -= 60 * k;
      for (x = e[0] + e[1], d = 0; d < 6 && b[x] === v; d++, x += e[1]) s += 22 * k;
      for (x = e[0] + e[2], d = 0; d < 6 && b[x] === v; d++, x += e[2]) s += 22 * k;
    }
    s += Math.round((mm - om) * 100 / (mm + om + 2) * (empt > 20 ? 1.6 : 1.2)) - (fm - fo) * 3;
    if (!mm) s -= 60; if (!om) s += 60;
    return s;
  }
  var g = {
    tt: aiTable(14), hist: [], kill: [],
    load(st) {
      for (var z = 0; z < 100; z++) b[z] = 3;
      k1 = k2 = 0; empt = 0; fl.length = ST.length = 0; g.hist = []; g.kill = [];
      for (var j = 0; j < 64; j++) { var x = OT_SQ[j], v = st.b[j]; b[x] = v; if (!v) empt++; else { k1 ^= OT_Z[(v - 1) * 100 + x]; k2 ^= OT_Z[200 + (v - 1) * 100 + x]; } }
      me = st.turn + 1;
    },
    check() { return false; },
    key(f) { f.k1 = me === 1 ? k1 : k1 ^ OT_Z[600]; f.k2 = k2 ^ me; },
    hi(m) { return me * 128 + m; },
    eval: value, leaf: value,
    none: final,
    gen(f, p) {
      for (var j = 0; j < 64; j++) {
        var x = OT_SQ[j];
        if (b[x] !== 0 || !flips(x, me, false)) continue;
        f.mv.push(x);
        f.sc.push(x === f.ttm ? 1e7 : OT_W[x] === 90 ? 95e4 : (x === g.kill[p * 2] || x === g.kill[p * 2 + 1] ? 5e5 : 0) + OT_W[x] * 1000 + (g.hist[me * 128 + x] || 0));
      }
      if (!f.mv.length && moves(3 - me)) { f.mv.push(99); f.sc.push(0); }
    },
    make(m) {
      ST.push(fl.length, k1, k2);
      if (m !== 99) { flips(m, me, true); b[m] = me; empt--; k1 ^= OT_Z[(me - 1) * 100 + m]; k2 ^= OT_Z[200 + (me - 1) * 100 + m]; }
      me = 3 - me;
      return true;
    },
    unmake(m) {
      me = 3 - me; k2 = ST.pop(); k1 = ST.pop();
      var n = ST.pop();
      while (fl.length > n) b[fl.pop()] = 3 - me;
      if (m !== 99) { b[m] = 0; empt++; }
    },
    empties() { return empt; },
  };
  return g;
}
// 考え始める。返り値の run(stop) を done になるまで何度も呼び、move() で手を受け取る
function otThink(T, st, side) {
  var g = T.brainO = T.brainO || otEngine(), f = {mv: [], sc: [], ttm: 0}, bonus = {};
  g.load(st); g.gen(f, 0);
  // 序盤は少しだけばらつかせて、毎回同じ展開にならないようにする
  f.mv.forEach((m) => { bonus[m] = g.empties() > 50 ? Math.round(Math.random() * 16) : 0; });
  var order = f.mv.map((m, i) => [m, f.sc[i]]).sort((a, b) => b[1] - a[1]).map((a) => a[0]), S = aiSearch(g, {root: order, bonus, nodes: CFG.think.othelloNodes, depth: g.empties()});
  return {
    done() { return S.done; }, nodes() { return S.nodes; }, depth() { return S.depth; },
    run(stop) { while (!S.done && S.nodes < CFG.think.othelloNodes && !stop(S)) S.step(); if (S.nodes >= CFG.think.othelloNodes) S.stop(); },
    move() { S.stop(); return S.best && S.best !== 99 ? ((S.best / 10 | 0) - 1) * 8 + S.best % 10 - 1 : null; },
  };
}

// ---- 将棋 ----
//   駒の番号: 歩1 香2 桂3 銀4 金5 角6 飛7 玉8、成り駒は +8。先手は正、後手は負の数で盤に入れる
//   手の番号: 元のマス（打つときは 81 + 駒の番号） + 行き先 x 128 + 成り x 16384
var SK = {P: 1, L: 2, N: 3, S: 4, G: 5, B: 6, R: 7, K: 8}, SKN = " PLNSGBRK";
var SGV = [0, 100, 280, 320, 480, 540, 800, 980, 0, 430, 440, 470, 520, 0, 1120, 1300], SGH = [0, 118, 310, 350, 530, 600, 880, 1080];
// 動きの表。長いので、sgBuild を呼ぶたびに少しずつ作る
var SGX = {at: 0, done: false, step: [], ray: [], zone: [], kn: [[], []], ad: [[], []], z: [], z2: [], zh: [], zh2: [], ln: []};
function sgBuild() {
  var X = SGX, u = X.at++, t, s, q, r, c, i, l, d, a, k, dirs = ORTH.concat(DIAG), inB = (a, b) => a >= 0 && a < 9 && b >= 0 && b < 9;
  if (u < 31) { // 駒の番号 t = u - 15 の動き
    t = u - 15; a = Math.abs(t); k = SKN[a > 8 ? a - 8 : a];
    var pr = a > 8, f = t > 0 ? -1 : 1, gold = pr && a <= 12, st = gold ? GOLD : pr && k === "R" ? DIAG : pr && k === "B" ? ORTH : SG_STEP[k] || [], sl = gold ? [] : SG_SLIDE[k] || [];
    for (q = 0; q < 81; q++) {
      r = (q / 9) | 0; c = q % 9;
      X.z.push(aiRand()); X.z2.push(aiRand());
      var ss = [], rs = [];
      for (i = 0; i < st.length; i++) if (inB(r + f * st[i][0], c + st[i][1])) ss.push((r + f * st[i][0]) * 9 + c + st[i][1]);
      for (d = 0; d < sl.length; d++) { for (l = [], i = 1; inB(r + f * sl[d][0] * i, c + sl[d][1] * i); i++) l.push((r + f * sl[d][0] * i) * 9 + c + sl[d][1] * i); if (l.length) rs.push(l); }
      X.step.push(ss); X.ray.push(rs);
    }
  } else if (u < 40) { // 段 u - 31 の各マス: 王の周り（2 マス以内）、8 方向の線、桂馬が当たるマス
    r = u - 31;
    for (c = 0; c < 9; c++) {
      for (l = [], i = -2; i <= 2; i++) for (d = -2; d <= 2; d++) if ((i || d) && inB(r + i, c + d)) l.push([(r + i) * 9 + c + d, Math.max(Math.abs(i), Math.abs(d))]);
      X.zone.push(l);
      for (a = [], k = 0; k < 8; k++) { for (l = [], i = 1; inB(r + dirs[k][0] * i, c + dirs[k][1] * i); i++) l.push((r + dirs[k][0] * i) * 9 + c + dirs[k][1] * i); a.push(l); }
      X.ln.push(a);
      for (s = 0; s < 2; s++) {
        for (l = [], i = -1; i <= 1; i += 2) { d = r + (s === 0 ? 2 : -2); if (inB(d, c + i)) l.push(d * 9 + c + i); }
        X.kn[s].push(l);
      }
    }
  } else { // ad[手番][方向] = その方向の [となり, 遠く] から当たる駒のビット
    for (i = 0; i < 2 * 8 * 20; i++) { X.zh.push(aiRand()); X.zh2.push(aiRand()); }
    for (s = 0; s < 2; s++) for (i = 0; i < 8; i++) {
      var near = 0, far = 0;
      q = 40 + dirs[i][0] * 9 + dirs[i][1]; // 真ん中のマスのとなりに置いて調べる
      for (t = 1; t <= 15; t++) {
        if (t === 13) continue;
        a = ((s === 0 ? t : -t) + 15) * 81 + q;
        if (X.step[a].indexOf(40) >= 0) near |= 1 << t;
        for (l = X.ray[a], k = 0; k < l.length; k++) if (l[k][0] === 40) { near |= 1 << t; far |= 1 << t; }
      }
      X.ad[s].push([near, far]);
    }
    X.done = true;
  }
}
function sgTables() { while (!SGX.done) sgBuild(); return SGX; }
// 王の近くにいる駒の重み [となり, 2 マス先]: 攻め / 守り
var SGA = [0, [14, 8], [10, 8], [16, 22], [36, 22], [40, 24], [26, 18], [34, 22], [0, 0], [40, 22], [36, 20], [38, 20], [38, 22], 0, [52, 36], [62, 42]];
var SGD = [0, [9, 5], [7, 3], [7, 3], [26, 13], [32, 17], [8, 5], [2, 1], [0, 0], [26, 12], [24, 11], [24, 11], [26, 13], 0, [34, 20], [18, 12]];
var SGHD = [0, 5, 10, 13, 22, 28, 22, 32]; // 持ち駒の攻めの力
function sgEngine() {
  var X = sgTables(), b = aiZeros(81), h = [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]], K = [-1, -1], me = 0, ev = 0, k1 = 0, k2 = 0, ST = [], PS = aiZeros(31 * 81), wt = [1, 1], mate = -1, lastM = 0, chkS = -1, chkN = 0, btw = [];
  // マス q に side の駒が当たっているか
  function att(q, side) {
    var L = X.ln[q], A = X.ad[side], sg = side === 0 ? 1 : -1, i, j, l, v;
    for (i = 0; i < 8; i++) {
      l = L[i];
      for (j = 0; j < l.length; j++) {
        v = b[l[j]];
        if (!v) continue;
        v *= sg;
        if (v > 0 && A[i][j ? 1 : 0] >> v & 1) return true;
        break;
      }
    }
    l = X.kn[side][q];
    for (i = 0; i < l.length; i++) if (b[l[i]] === 3 * sg) return true;
    return false;
  }
  // 王手をかけている駒: chkN = 数, chkS = マス, btw = 間のマス
  function checkers(q, side) {
    var L = X.ln[q], A = X.ad[side], sg = side === 0 ? 1 : -1, i, j, l, v;
    chkN = 0; btw.length = 0;
    for (i = 0; i < 8; i++) {
      l = L[i];
      for (j = 0; j < l.length; j++) {
        v = b[l[j]] * sg;
        if (!v) continue;
        if (v > 0 && A[i][j ? 1 : 0] >> v & 1) { chkN++; chkS = l[j]; btw.length = 0; for (v = 0; v < j; v++) btw.push(l[v]); }
        break;
      }
    }
    l = X.kn[side][q];
    for (i = 0; i < l.length; i++) if (b[l[i]] === 3 * sg) { chkN++; chkS = l[i]; btw.length = 0; }
  }
  // 王の危なさ: 敵の駒が近いほど大きく、守りの金銀が近いほど小さい
  function danger(s) {
    var Z = X.zone[K[s]], sg = s === 0 ? 1 : -1, u = 0, d = 0, n = 0, i, v, H = h[1 - s];
    for (i = 0; i < Z.length; i++) {
      v = b[Z[i][0]] * sg;
      if (v > 0) d += SGD[v][Z[i][1] - 1]; else if (v < 0) { u += SGA[-v][Z[i][1] - 1]; n++; }
    }
    for (i = 1; i < 8; i++) if (H[i]) u += SGHD[i] * (H[i] > 2 ? 2.5 : H[i]);
    // 飛車・角・香が遠くから王の近くを見ている
    return u * u * (n > 1 ? 4.4 : n ? 3.4 : 1.6) / (80 + 2 * d) - d * 0.8;
  }
  function value() { var v = ev + danger(1) * wt[1] - danger(0) * wt[0]; return Math.round(me === 0 ? v : -v) + 12; }
  function hv(s, t, d) { // 持ち駒を増やす / 減らす
    var z = (s * 8 + t) * 20;
    k1 ^= X.zh[z + h[s][t]]; k2 ^= X.zh2[z + h[s][t]];
    h[s][t] += d;
    k1 ^= X.zh[z + h[s][t]]; k2 ^= X.zh2[z + h[s][t]];
    ev += (s === 0 ? d : -d) * SGH[t];
  }
  function put(q, v) { // マス q の中身を v にする
    var o = b[q], z;
    if (o) { z = (o + 15) * 81 + q; ev -= PS[z]; k1 ^= X.z[z]; k2 ^= X.z2[z]; }
    b[q] = v;
    if (v) { z = (v + 15) * 81 + q; ev += PS[z]; k1 ^= X.z[z]; k2 ^= X.z2[z]; if (v === 8) K[0] = q; else if (v === -8) K[1] = q; }
  }
  function make(m) {
    var fr = m & 127, to = m >> 7 & 127, sg = me === 0 ? 1 : -1, c = b[to], v;
    ST.push(c, ev, k1, k2, lastM);
    if (fr >= 81) { hv(me, fr - 81, -1); put(to, (fr - 81) * sg); }
    else {
      v = b[fr];
      if (c) hv(me, (c = Math.abs(c)) > 8 ? c - 8 : c, 1);
      put(fr, 0); put(to, m >> 14 ? v + 8 * sg : v);
    }
    lastM = m; me = 1 - me;
    if (c !== 8 && !att(K[1 - me], me)) return true;
    unmake(m); return false;
  }
  function unmake(m) {
    var fr = m & 127, to = m >> 7 & 127, sg, v = b[to], c;
    me = 1 - me; sg = me === 0 ? 1 : -1;
    lastM = ST.pop(); var a2 = ST.pop(), a1 = ST.pop(), e = ST.pop(); c = ST.pop();
    b[to] = c;
    if (fr >= 81) h[me][fr - 81]++;
    else {
      if (m >> 14) v -= 8 * sg;
      b[fr] = v;
      if (v === 8) K[0] = fr; else if (v === -8) K[1] = fr;
      if (c) { c = Math.abs(c); h[me][c > 8 ? c - 8 : c]--; }
    }
    ev = e; k1 = a1; k2 = a2;
  }
  // この手は王手になるか（開き王手は数えない）
  function gives(m) {
    var fr = m & 127, to = m >> 7 & 127, sg = me === 0 ? 1 : -1, t = fr >= 81 ? (fr - 81) * sg : b[fr] + (m >> 14 ? 8 * sg : 0), k = K[1 - me], z = (t + 15) * 81 + to, l, i, j;
    if (X.step[z].indexOf(k) >= 0) return true;
    l = X.ray[z];
    for (i = 0; i < l.length; i++) for (j = 0; j < l[i].length; j++) { if (l[i][j] === k) return true; if (b[l[i][j]] && l[i][j] !== fr) break; }
    return false;
  }
  var OUT = null, OSC = null, TTM = 0, PLY = 0, CAPS = false;
  function add(fr, to, pr) {
    var m = fr | to << 7 | (pr ? 16384 : 0), c = b[to], s, v;
    if (mate === me && !gives(m)) return;
    if (m === TTM) s = 1e7;
    else if (c) {
      c = Math.abs(c); v = Math.abs(b[fr]);
      s = 9e5 + SGV[c] * 10 - (SGV[v] >> 1) + (pr ? 900 : 0) + (c === 8 ? 5e6 : 0);
      if (!CAPS && SGV[v] > SGV[c] + 60 && v !== 8 && att(to, 1 - me)) s = 3e5 + SGV[c]; // 損な取り方は後回し
    } else if (pr) s = 86e4;
    else {
      s = (g.hist[g.hi(m)] || 0) + (m === g.kill[PLY * 2] ? 84e4 : m === g.kill[PLY * 2 + 1] ? 83e4 : 0);
      if (fr < 81) { v = (b[fr] + 15) * 81; s += (me === 0 ? 1 : -1) * (PS[v + to] - PS[v + fr]) * 300 + 3000; }
      if (mate < 0 && gives(m)) s += 6e4;
    }
    OUT.push(m); OSC.push(s);
  }
  function piece(fr, to) { // 動ける手を足す（成り・不成）
    var v = Math.abs(b[fr]), rf = (fr / 9) | 0, rt = (to / 9) | 0, z = v < 8 && v !== 5 && (me === 0 ? rf < 3 || rt < 3 : rf > 5 || rt > 5), d = me === 0 ? rt : 8 - rt;
    if (z) add(fr, to, true);
    if (!z || (v === 4 || (v === 3 && d > 1) || (v === 2 && d === 2))) add(fr, to, false); // 歩・角・飛は成る方が必ず得
  }
  function dropsTo(q) {
    var H = h[me], d = me === 0 ? (q / 9) | 0 : 8 - ((q / 9) | 0), c, i;
    for (var t = 7; t > 0; t--) {
      if (!H[t] || (t < 3 && d < 1) || (t === 3 && d < 2)) continue;
      if (t === 1) { c = q % 9; i = 0; while (i < 9 && b[i * 9 + c] !== (me === 0 ? 1 : -1)) i++; if (i < 9) continue; }
      add(81 + t, q, false);
    }
  }
  function gen(f, p) {
    var sg = me === 0 ? 1 : -1, q, i, j, l, v, only = null;
    OUT = f.mv; OSC = f.sc; TTM = f.ttm || 0; PLY = p; CAPS = false;
    if (f.chk) { checkers(K[me], 1 - me); only = {}; if (chkN === 1) { only[chkS] = 1; for (i = 0; i < btw.length; i++) only[btw[i]] = 1; } }
    var bw = only && chkN === 1 ? btw.slice() : null;
    for (q = 0; q < 81; q++) {
      v = b[q];
      if (v * sg <= 0) continue;
      var kg = v === 8 || v === -8;
      l = X.step[(v + 15) * 81 + q];
      for (i = 0; i < l.length; i++) if (b[l[i]] * sg <= 0 && (!only || kg || only[l[i]])) piece(q, l[i]);
      l = X.ray[(v + 15) * 81 + q];
      for (i = 0; i < l.length; i++) for (j = 0; j < l[i].length; j++) {
        var to = l[i][j], c = b[to] * sg;
        if (c > 0) break;
        if (!only || only[to]) piece(q, to);
        if (c < 0) break;
      }
    }
    if (bw) for (i = 0; i < bw.length; i++) dropsTo(bw[i]);
    else if (!only) for (q = 0; q < 81; q++) if (!b[q]) dropsTo(q);
  }
  // 静かになるまで、駒の取り合いだけを読む
  function quiet(a, be, dep) {
    var v = value(), sg = me === 0 ? 1 : -1, L, C, q, i, j, k, l, m, s;
    if (v >= be || dep > 6) return v;
    if (v > a) a = v;
    var best = v, e0 = v;
    L = QM[dep]; C = QS[dep]; L.length = C.length = 0;
    OUT = L; OSC = C; TTM = 0; CAPS = true;
    for (q = 0; q < 81; q++) {
      v = b[q];
      if (v * sg <= 0) continue;
      l = X.step[(v + 15) * 81 + q];
      for (i = 0; i < l.length; i++) if (b[l[i]] * sg < 0) { piece(q, l[i]); if (L.length && C[C.length - 1] > 4e6) return AI_MATE; }
      if (v === sg && !b[q - 9 * sg] && (sg > 0 ? q < 36 : q > 44)) add(q, q - 9 * sg, true); // と金作り
      l = X.ray[(v + 15) * 81 + q];
      for (i = 0; i < l.length; i++) for (j = 0; j < l[i].length; j++) if ((k = b[l[i][j]] * sg)) { if (k < 0) { piece(q, l[i][j]); if (C[C.length - 1] > 4e6) return AI_MATE; } break; }
    }
    for (i = 0; i < L.length; i++) {
      for (k = i, j = i + 1; j < L.length; j++) if (C[j] > C[k]) k = j;
      m = L[k]; s = C[k]; L[k] = L[i]; C[k] = C[i]; L[i] = m; C[i] = s;
      var c = Math.abs(b[m >> 7 & 127]), w = Math.abs(b[m & 127]), gain = c ? SGV[c] + SGH[c > 8 ? c - 8 : c] : 0;
      if (m >> 14) gain += SGV[w + 8] - SGV[w];
      if (e0 + gain + 80 <= a) continue; // 取っても足りない
      if (c && SGV[w] > SGV[c] + 40 && w !== 8 && att(m >> 7 & 127, 1 - me)) continue; // 損な取り方
      if (!make(m)) continue;
      v = -quiet(-be, -a, dep + 1);
      unmake(m);
      if (v > best) best = v;
      if (v > a) a = v;
      if (v >= be) break;
    }
    return best;
  }
  var QM = [], QS = []; for (var z = 0; z < 10; z++) { QM.push([]); QS.push([]); }
  var g = {
    tt: aiTable(15), hist: [], kill: [], danger, moves: gen, gives,
    // st: 対局の状態。ps(駒の番号, マス, 手番) = 置き場所の点
    load(st, ps, w) {
      var i, v, s, k;
      for (i = 0; i < 81; i++) b[i] = 0;
      for (s = 0; s < 2; s++) for (i = 0; i < 8; i++) h[s][i] = 0;
      for (v = 1; v < 16; v++) if (v !== 13) for (i = 0; i < 81; i++) { PS[(v + 15) * 81 + i] = SGV[v] + ps(v, i, 0); PS[(15 - v) * 81 + i] = -SGV[v] - ps(v, 80 - i, 1); }
      ev = k1 = k2 = 0; ST.length = 0; g.hist = []; g.kill = []; mate = -1; me = st.turn; wt = w || [1, 1]; lastM = 0;
      for (i = 0; i < 81; i++) if ((v = st.b[i])) put(i, (SK[v.k] + (v.p ? 8 : 0)) * (v.s === 0 ? 1 : -1));
      for (s = 0; s < 2; s++) for (k in st.hand[s]) for (i = 0; i < st.hand[s][k]; i++) hv(s, SK[k], 1);
    },
    check() { return att(K[me], 1 - me); },
    key(f) { f.k1 = (me ? k1 ^ 0x5bd1e995 : k1) ^ (mate >= 0 ? 0x2545f491 : 0); f.k2 = k2; },
    hash() { return k1 + ":" + k2; },
    hi(m) { var fr = m & 127; return ((fr >= 81 ? fr - 81 : Math.abs(b[fr])) * 2 + me) * 81 + (m >> 7 & 127); },
    eval: value,
    leaf(a, be) { return mate >= 0 ? 0 : quiet(a, be, 0); },
    none(p) { return mate === me ? 0 : (lastM & 127) === 82 ? AI_MATE - p : -AI_MATE + p; }, // 歩を打って詰ませるのは反則
    gen, make, unmake,
    nullOn() { me = 1 - me; }, nullOff() { me = 1 - me; },
    mate(s) { mate = s; },
    legal() { var f = {mv: [], sc: [], chk: att(K[me], 1 - me), ttm: 0}; gen(f, 70); var o = f.mv.map((m, i) => [m, f.sc[i]]).filter((x) => { if (!make(x[0])) return false; unmake(x[0]); return true; }); o.sort((x, y) => y[1] - x[1]); return o.map((x) => x[0]); },
    toMove(m) { var fr = m & 127, to = m >> 7 & 127; return fr >= 81 ? {drop: SKN[fr - 81], to} : {from: fr, to, promo: !!(m >> 14)}; },
    side() { return me; },
  };
  return g;
}

// 戦法: 先手から見た駒組みの順番（元のマス - 行き先。数字は 筋・段）。後手なら 180 度回して使う
//   vs: 相手が 居飛車（i）/ 振り飛車（f）のときに使う   w: [守り, 攻め] の重み
var SG_PLANS = [
  {name: "棒銀", vs: "if", w: [0.95, 1.2], s: "27-26 26-25 77-76 69-78 39-38 38-27 27-26 59-69 17-16 49-58 26-15 25-24"},
  {name: "矢倉", vs: "i", w: [1.1, 1], s: "77-76 79-68 67-66 68-77 57-56 39-48 69-78 49-58 59-69 58-67 88-79 79-68 69-79 79-88 27-26 26-25 37-36 48-37 17-16 29-17 37-46"},
  {name: "四間飛車（美濃囲い）", vs: "i", w: [1, 1.05], s: "77-76 67-66 28-68 79-78 59-48 48-38 38-28 39-38 69-58 78-67 88-77 17-16 47-46 58-47 37-36 29-37 67-56 66-65"},
  {name: "ゴキゲン中飛車", vs: "i", w: [1, 1.15], s: "57-56 77-76 28-58 59-48 48-38 38-28 39-38 79-68 68-57 56-55 57-56 69-78 88-77 17-16"},
  {name: "三間飛車（石田流）", vs: "i", w: [1, 1.15], s: "77-76 67-66 28-78 59-48 48-38 38-28 39-38 79-68 68-67 69-58 76-75 78-76 88-77 17-16 47-46"},
  {name: "振り飛車穴熊", vs: "i", w: [1.2, 1.05], s: "77-76 67-66 28-68 59-48 48-38 38-28 19-18 28-19 39-28 49-39 79-78 78-67 88-77 69-58 58-48 48-38 66-65"},
  {name: "右四間飛車", vs: "if", w: [0.95, 1.2], s: "77-76 47-46 39-48 48-47 47-56 28-48 59-68 68-78 49-58 37-36 29-37 97-96 46-45"},
  {name: "早繰り銀", vs: "f", w: [1, 1.15], s: "27-26 77-76 59-68 68-78 39-48 57-56 49-58 26-25 37-36 48-37 37-46 36-35"},
  {name: "居飛車穴熊", vs: "f", w: [1.2, 1.05], s: "27-26 77-76 59-68 68-78 39-48 57-56 49-58 88-77 78-88 99-98 88-99 79-88 69-79 67-66 58-67 26-25"},
];
function sgPlan(i) { // 手順を、駒の番号とマスに直す
  var P = SG_PLANS[i];
  if (P.step) return P;
  var b = SHOGI.init().b, cnt = {};
  P.goal = {};
  P.step = P.s.split(" ").map((t) => {
    var q = (a) => (Number(a[1]) - 1) * 9 + 9 - Number(a[0]), f = q(t), to = q(t.slice(3)), p = b[f], v = SK[p.k];
    b[to] = p; b[f] = null;
    var k = v + ":" + f, n = (cnt[k] || 0) + 1; cnt[v + ":" + to] = n; // 同じ駒は、手順の先へ進むほど点を高く
    P.goal[v * 81 + to] = Math.min(48, (v === 1 ? 6 : 15) * n);
    return [v, f, to];
  });
  return P;
}
var SG_KC = [16, 14, 2, -14, -24, -14, 2, 14, 16], SG_KR = [-150, -150, -150, -150, -140, -110, -45, 2, 0];
// 置き場所の点（先手から見たマス）
function sgPlace(v, i) {
  var r = (i / 9) | 0, c = i % 9, mid = 4 - Math.abs(4 - c);
  if (v === 1) return [0, 0, 26, 18, 12, 5, 0][r] || 0;
  if (v === 2) return r < 8 && r > 3 ? 3 : 0;
  if (v === 3) return r === 6 ? 8 : r < 6 ? -4 : 0;
  if (v === 4) return [4, 8, 14, 18, 20, 18, 12, 6, 0][r] + mid * 2;
  if (v === 5) return [4, 6, 6, 0, -6, -4, 5, 9, 0][r] + mid;
  if (v === 6) return r > 6 ? 0 : 8;
  if (v === 7) return r < 3 ? 40 : r === 7 ? 6 : 0;
  if (v === 8) return SG_KR[r] + SG_KC[c];
  if (v < 13) return r > 4 ? -70 : r > 3 ? -30 : 0;
  return v === 14 ? mid * 2 : r < 4 ? 20 : 0;
}
function sgThink(T, st, side) {
  var g = T.brainS = T.brainS || sgEngine(), think = CFG.think, i, s, v, P = null, cap = 0, R = null, C = null, best = 0, done = false, total = 0;
  T.plans = T.plans || [null, null];
  // 局面の進み具合: 1 = 駒組み、0 = 終盤
  for (s = 0; s < 2; s++) for (v in st.hand[s]) cap += st.hand[s][v];
  for (i = 0; i < 81; i++) if (st.b[i] && st.b[i].p) cap++;
  var open = Math.max(0, Math.min(1, 1.15 - cap * 0.08 - Math.max(0, st.ply - 34) * 0.012));
  // 戦法を選ぶ。相手の飛車が左へ動いたら（振り飛車）、それに合う戦法に切り替える
  var swing = false, now_ = T.plans[side];
  for (i = 0; i < 81; i++) if (st.b[i] && st.b[i].k === "R" && !st.b[i].p && st.b[i].s !== side) { var oc = side === 0 ? 8 - i % 9 : i % 9; swing = oc <= 4; }
  var fits = (k) => SG_PLANS[k].vs.indexOf(swing ? "f" : "i") >= 0;
  if (!now_ || (st.ply < 14 && swing && !fits(now_.k))) {
    var L = SG_PLANS.map((x, k) => k).filter(fits), old = now_ ? now_.k : T.lastPlan;
    if (L.length > 1) L = L.filter((k) => k !== old);
    now_ = T.plans[side] = {k: randPick(L), mode: "駒組み"};
    T.lastPlan = now_.k;
  }
  P = sgPlan(now_.k);
  var ps = (v, i, s) => sgPlace(v, i) + (s === side ? Math.round((P.goal[v * 81 + i] || 0) * open) : 0);
  g.load(st, ps);
  // 今は攻めるか、守るか: 両方の王の危なさを比べて、評価の重みを変える
  var my = g.danger(side), op = g.danger(1 - side), wd = P.w[0], wa = P.w[1];
  if (op > 170 && op > my - 40) { now_.mode = "寄せ"; wa *= 1.3; wd *= 0.95; }
  else if (my > 60 && my > op + 50) { now_.mode = "受け"; wd *= 1.35; wa *= 0.9; }
  else if (open > 0.5) now_.mode = "駒組み"; else { now_.mode = "攻め"; wa *= 1.15; }
  g.load(st, ps, side === 0 ? [wd, wa] : [wa, wd]);
  var root = g.legal().filter((m) => (m & 127) !== 82 || !g.gives(m) || sgLegal(st, side, g.toMove(m))), bonus = {}, left = [46, 30, 18];
  root.forEach((m) => { bonus[m] = Math.round(Math.random() * 8 * open); });
  // 駒組みの次の手に点を足す（損をする手なら、先読みの点が下がるので選ばれない）
  if (open > 0) for (i = 0; i < P.step.length && left.length; i++) {
    var q = P.step[i], fr = side === 0 ? q[1] : 80 - q[1], to = side === 0 ? q[2] : 80 - q[2], pc = st.b[fr];
    if (!pc || pc.s !== side || pc.p || SK[pc.k] !== q[0] || (st.b[to] && st.b[to].s === side) || root.indexOf(fr | to << 7) < 0) continue;
    bonus[fr | to << 7] += Math.round(left.shift() * open);
  }
  // 同じ局面の繰り返しは避ける
  T.seen = T.seen || {};
  root.forEach((m) => { if (g.make(m)) { bonus[m] -= Math.min(4, T.seen[g.hash()] || 0) * 60; g.unmake(m); } });
  if (root.length < 2) { best = root[0] || 0; done = true; }
  // 1) 詰みを探す（王手だけを読む） 2) 本読み 3) 指す手のあと、自分が詰まされないか確かめる
  var N = think.shogiNodes, cand = null, ci = 0;
  function mateRoot() { return g.legal().filter((m) => g.gives(m)); }
  function startMate() { g.mate(side); C = aiSearch(g, {root: mateRoot(), nodes: N * 0.35, depth: 8, start: 2, step: 2, win: [0, 1], ext: 0}); C.cap = N * 0.2; }
  function startMain() { g.mate(-1); C = R = aiSearch(g, {root, bonus, nodes: N, sel: true}); C.cap = N; }
  function startSafe() { // 候補 ci を指したあとの、相手からの詰み
    var m = cand[ci];
    g.mate(-1); g.make(m); g.mate(1 - side);
    var rt = mateRoot();
    C = aiSearch(g, {root: rt, nodes: N * 0.12, depth: 6, start: 2, step: 2, win: [0, 1], ext: 0}); C.cap = N * 0.07;
  }
  var stage = 0;
  function next() {
    if (stage === 0) { stage = 1; startMate(); return; }
    if (stage === 1) {
      if (C.score > AI_MATE - 300 && C.depth) { best = C.best; now_.mode = "詰みを発見"; done = true; return; }
      stage = 2; startMain(); return;
    }
    if (stage === 2) {
      best = R.best;
      cand = [best].concat(R.list.filter((x) => x[0] !== best && x[1] > -AI_MATE + 300 && x[1] > R.score - 900).sort((a, b) => b[1] - a[1]).map((x) => x[0])).slice(0, 6);
      if (R.score > AI_MATE - 300 || R.score < -AI_MATE + 300 || (my < 0 && open > 0.6)) { done = true; return; }
      stage = 3; ci = 0; startSafe(); return;
    }
    var bad = C.score > AI_MATE - 300 && C.depth;
    g.mate(-1); g.unmake(cand[ci]);
    if (!bad) { best = cand[ci]; done = true; return; }
    if (++ci >= cand.length) { done = true; return; }
    startSafe();
  }
  return {
    done() { return done; }, nodes() { return total + (C ? C.nodes : 0); }, depth() { return best || root.length < 2 ? 1 : R ? R.depth : 0; },
    // part: 使った時間の割合（0〜1）。詰み探しで時間を使い切らないようにする
    run: function (stop, part) {
      if (!C && !done) next();
      while (!done && !stop(this)) {
        if (C.done || C.nodes >= C.cap || (stage === 1 && part > 0.15) || (stage === 2 && part > 0.85 && C.depth)) { C.stop(); total += C.nodes; C.nodes = 0; next(); }
        else C.step();
      }
    },
    // 時間切れのときも、そこまでの一番良い手を返す
    move() {
      if (!done && C) { C.stop(); g.mate(-1); if (stage === 3) g.unmake(cand[ci]); }
      var m = best || (R && R.best) || root[0], h;
      done = true;
      if (!m) return null;
      if (g.make(m)) { h = g.hash(); T.seen[h] = (T.seen[h] || 0) + 1; g.unmake(m); } // 自分が作った局面を覚えておき、同じ局面の繰り返しを避ける
      return g.toMove(m);
    },
  };
}
// ---- チェス ----
//   盤は 10x12 の番兵付き（(段 + 2) x 10 + 列 + 1）。駒の番号: ポーン1 ナイト2 ビショップ3 ルーク4 クイーン5 キング6。白は正、黒は負、盤の外は 9
//   手の番号: 元のマス + 行き先 x 128 + なる駒 x 16384
var CK = {P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6}, CKN = " PNBRQK", CSV = [0, 100, 320, 335, 500, 960, 0], CS_PH = [0, 0, 1, 1, 2, 4, 0];
var CS_DIR = [null, null, [-21, -19, -12, -8, 8, 12, 19, 21], [-11, -9, 9, 11], [-10, -1, 1, 10], [-11, -10, -9, -1, 1, 9, 10, 11], [-11, -10, -9, -1, 1, 9, 10, 11]];
// 置き場所の点 [序盤・中盤, 終盤]。r = 自分の側から数えた段（0〜7）
var CSP = {p: [[0, -2, 0, 8, 18, 34, 70, 0], [0, 4, 6, 14, 30, 62, 110, 0]], n: [-22, -8, 4, 12, 18, 20, 8, -12], k: [0, -28, -55, -70, -80, -85, -90, -90], kc: [22, 32, 14, -8, 0, -4, 34, 24], pass: [0, 4, 8, 18, 36, 64, 100, 0]};
function csPlace(k, r, c) {
  var m = 3 - Math.floor(Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5))), f = c > 3 ? 7 - c : c;
  if (k === 1) return [CSP.p[0][r] + (f === 3 ? (r === 1 ? -16 : r === 3 || r === 4 ? 16 : 6) : f === 2 ? (r === 3 ? 6 : 0) : f ? 0 : -3), CSP.p[1][r]];
  if (k === 2) return [CSP.n[r] + m * 7 - (f ? 0 : 14), m * 9 - 14];
  if (k === 3) return [m * 6 + (r ? 0 : -12) + (r === 1 && f === 1 ? 12 : 0), m * 5 - 6];
  if (k === 4) return [(r === 6 ? 16 : 0) + (!r && f === 3 ? 8 : 0), r === 6 ? 14 : 0];
  if (k === 5) return [r === 0 ? 0 : r < 3 ? 3 : -3, m * 8 - 6];
  return [CSP.k[r] + (r < 2 ? CSP.kc[c] : 0), m * 16 - 20];
}
var CSX = null;
function csTables() {
  if (CSX) return CSX;
  var X = CSX = {mg: [], eg: [], z: [], z2: []}, v, i;
  for (v = -6; v <= 6; v++) for (i = 0; i < 120; i++) {
    var r = ((i / 10) | 0) - 2, c = i % 10 - 1, k = Math.abs(v), on = v && r >= 0 && r < 8 && c >= 0 && c < 8, p = on ? csPlace(k, v > 0 ? 7 - r : r, c) : [0, 0], g = v < 0 ? -1 : 1;
    X.mg.push(on ? g * (CSV[k] + p[0] - (k === 1 ? 12 : 0)) : 0); X.eg.push(on ? g * (CSV[k] + p[1] + (k === 1 ? 14 : k === 2 ? -10 : k === 4 ? 25 : 0)) : 0);
    X.z.push(aiRand()); X.z2.push(aiRand());
  }
  for (i = 0; i < 140; i++) { X.z.push(aiRand()); X.z2.push(aiRand()); } // 1560〜: アンパッサンのマス、1680〜: キャスリングの権利
  return X;
}
function csEngine() {
  var X = csTables(), b = aiZeros(120), K = [0, 0], me = 0, mg = 0, eg = 0, ph = 0, k1 = 0, k2 = 0, ep = 0, ca = 0, ST = [], QM = [], QS = [], i, PF = [aiZeros(10), aiZeros(10)], PR = [aiZeros(10), aiZeros(10)];
  for (i = 0; i < 12; i++) { QM.push([]); QS.push([]); }
  function put(q, v) {
    var o = b[q], z;
    if (o) { z = (o + 6) * 120 + q; mg -= X.mg[z]; eg -= X.eg[z]; k1 ^= X.z[z]; k2 ^= X.z2[z]; ph -= CS_PH[o < 0 ? -o : o]; }
    b[q] = v;
    if (v) { z = (v + 6) * 120 + q; mg += X.mg[z]; eg += X.eg[z]; k1 ^= X.z[z]; k2 ^= X.z2[z]; ph += CS_PH[v < 0 ? -v : v]; if (v === 6) K[0] = q; else if (v === -6) K[1] = q; }
  }
  function att(q, side) {
    var g = side === 0 ? 1 : -1, d, D, x, v, j;
    if (b[q + 9 * g] === g || b[q + 11 * g] === g) return true;
    D = CS_DIR[2]; for (j = 0; j < 8; j++) if (b[q + D[j]] === 2 * g) return true;
    D = CS_DIR[5];
    for (j = 0; j < 8; j++) {
      d = D[j]; x = q + d; v = b[x];
      if (v === 6 * g) return true;
      while (v === 0) v = b[x += d];
      v *= g;
      if (v === 5 || v === (d === 1 || d === -1 || d === 10 || d === -10 ? 4 : 3)) return true;
    }
    return false;
  }
  var CA = {95: 3, 98: 1, 91: 2, 25: 12, 28: 4, 21: 8}; // このマスが動く・取られると消えるキャスリングの権利
  function setEp(q) { if (ep) { k1 ^= X.z[1560 + ep]; k2 ^= X.z2[1560 + ep]; } ep = q; if (ep) { k1 ^= X.z[1560 + ep]; k2 ^= X.z2[1560 + ep]; } }
  function setCa(v) { k1 ^= X.z[1680 + ca] ^ X.z[1680 + v]; k2 ^= X.z2[1680 + ca] ^ X.z2[1680 + v]; ca = v; }
  function make(m) {
    var fr = m & 127, to = m >> 7 & 127, pr = m >> 14, g = me === 0 ? 1 : -1, v = b[fr], c = b[to], e0 = ep, d = to - fr;
    ST.push(c, mg, eg, k1, k2, ep, ca, ph);
    setEp(0);
    if (c) put(to, 0);
    put(fr, 0); put(to, pr ? pr * g : v);
    if (v === g) {
      if (to === e0 && !c && d % 10) put(to + 10 * g, 0);
      else if ((d === 20 || d === -20) && (b[to - 1] === -g || b[to + 1] === -g)) setEp(fr + d / 2);
    } else if (v === 6 * g && (d === 2 || d === -2)) { put(d > 0 ? fr + 3 : fr - 4, 0); put(fr + d / 2, 4 * g); }
    if (ca && (CA[fr] || CA[to])) setCa(ca & ~(CA[fr] || 0) & ~(CA[to] || 0));
    me = 1 - me;
    if (!att(K[1 - me], me)) return true;
    unmake(m); return false;
  }
  function unmake(m) {
    var fr = m & 127, to = m >> 7 & 127, d = to - fr, v = b[to], g;
    me = 1 - me; g = me === 0 ? 1 : -1;
    ph = ST.pop(); ca = ST.pop(); ep = ST.pop(); k2 = ST.pop(); k1 = ST.pop(); eg = ST.pop(); mg = ST.pop();
    if (m >> 14) v = g;
    b[fr] = v; b[to] = ST.pop();
    if (v === g && to === ep && d % 10) b[to + 10 * g] = -g;
    if (v === 6 * g) { K[me] = fr; if (d === 2 || d === -2) { b[fr + d / 2] = 0; b[d > 0 ? fr + 3 : fr - 4] = 4 * g; } }
  }
  function value() {
    var s = 0, e = 0, q, v, a, g, sd, c, r, j, d, D, x, n, bp = [0, 0], full = Math.min(24, ph), at = [0, 0];
    for (c = 0; c < 10; c++) { PF[0][c] = PF[1][c] = 0; PR[0][c] = 99; PR[1][c] = 0; }
    // ポーンの列ごとの数と、一番うしろの位置
    for (q = 31; q < 89; q++) { v = b[q]; if (v === 1) { c = q % 10; PF[0][c]++; r = (q / 10) | 0; if (r > PR[0][c] || PR[0][c] === 99) PR[0][c] = r; } else if (v === -1) { c = q % 10; PF[1][c]++; r = (q / 10) | 0; if (!PR[1][c] || r < PR[1][c]) PR[1][c] = r; } }
    for (var y = 20; y < 100; y += 10) for (var z = 1; z < 9; z++) {
      v = b[q = y + z];
      if (!v) continue;
      a = v < 0 ? -v : v; g = v < 0 ? -1 : 1; sd = v < 0 ? 1 : 0; c = z; r = y / 10;
      if (a === 1) {
        if (PF[sd][c] > 1) { s -= 6 * g; e -= 12 * g; }
        if (!PF[sd][c - 1] && !PF[sd][c + 1]) { s -= 11 * g; e -= 14 * g; }
        // 前と両隣の列に、止める相手のポーンがない
        for (j = c - 1, x = true; j <= c + 1 && x; j++) if (j > 0 && j < 9 && PF[1 - sd][j] && (sd === 0 ? PR[1][j] < r : PR[0][j] > r)) x = false;
        if (x) { n = CSP.pass[sd === 0 ? 9 - r : r - 2]; s += n * 0.5 * g; e += n * 1.3 * g; if (b[q - 10 * g]) e -= n * 0.5 * g; }
      } else if (a < 6) {
        D = CS_DIR[a]; n = 0; var kq = K[1 - sd], kn = 0;
        for (j = 0; j < D.length; j++) {
          d = D[j]; x = q + d;
          do {
            v = b[x];
            if (v === 9 || v * g > 0) break;
            if (!(a > 2 && a < 6 ? 0 : b[x - 9 * g] === -g || b[x - 11 * g] === -g)) n++;
            if (x - kq < 12 && kq - x < 12 && (x - kq < 2 && kq - x < 2 || x - kq > 8 || kq - x > 8)) kn++;
            if (v) break;
            x += d;
          } while (a > 2);
        }
        if (a === 2) { s += (n - 4) * 4 * g; e += (n - 4) * 4 * g; } else if (a === 3) { s += (n - 6) * 4 * g; e += (n - 6) * 4 * g; bp[sd]++; }
        else if (a === 4) { s += (n - 7) * 2 * g; e += (n - 7) * 4 * g; if (!PF[sd][c]) s += (PF[1 - sd][c] ? 10 : 22) * g; } else { s += (n - 13) * g; e += (n - 13) * 2 * g; }
        if (kn) at[sd] += kn * (a === 5 ? 5 : a === 4 ? 4 : 3) + 4;
      }
    }
    s += (at[0] * at[0] - at[1] * at[1]) * 0.09;
    if (bp[0] > 1) { s += 26; e += 42; } if (bp[1] > 1) { s -= 26; e -= 42; }
    // 王の前のポーン
    for (sd = 0; sd < 2; sd++) {
      g = sd === 0 ? 1 : -1; q = K[sd]; r = sd === 0 ? 9 - ((q / 10) | 0) : ((q / 10) | 0) - 2; n = 0;
      if (r < 2) for (j = -1; j < 2; j++) { v = b[q - 10 * g + j]; x = b[q - 20 * g + j]; if (v !== 9) n += v === g ? 11 : x === g ? 7 : PF[sd][q % 10 + j] ? 0 : -14; }
      else n = -20;
      s += n * g;
    }
    s = ((mg + s) * full + (eg + e) * (24 - full)) / 24;
    // 大きく勝っている終盤: 相手の王を端へ追い、自分の王を近づける
    if (full < 9 && (s > 350 || s < -350)) {
      sd = s > 0 ? 0 : 1; q = K[1 - sd]; x = K[sd];
      var dr = Math.abs(((q / 10) | 0) - ((x / 10) | 0)), dc = Math.abs(q % 10 - x % 10);
      n = Math.max(Math.abs(((q / 10) | 0) - 5.5), Math.abs(q % 10 - 4.5)) * 14 + Math.min(Math.abs(((q / 10) | 0) - 5.5), Math.abs(q % 10 - 4.5)) * 5 + (14 - dr - dc) * 6;
      s += sd ? -n : n;
    }
    return Math.round(me === 0 ? s : -s) + 10;
  }
  // マス to に置いた駒 a（自分の番号）が、相手の王に当たるか
  function gives(a, fr, to) {
    var k = K[1 - me], e = k - to, D, j, x;
    if (a === 1) return e === (me === 0 ? -9 : 9) || e === (me === 0 ? -11 : 11);
    D = CS_DIR[a];
    if (a === 2) return D.indexOf(e) >= 0;
    if (a === 6) return false;
    for (j = 0; j < D.length; j++) {
      if (D[j] * e < 0 || (D[j] === 1 || D[j] === -1 ? e > 7 || e < -7 : e % D[j])) continue;
      x = to + D[j]; while (b[x] === 0 || x === fr) x += D[j];
      if (x === k) return true;
    }
    return false;
  }
  var OUT = null, OSC = null, TTM = 0, PLY = 0, CAPS = false;
  function add(fr, to, pr) {
    var m = fr | to << 7 | pr << 14, c = b[to], v = b[fr], s, z;
    if (c < 0) c = -c; if (v < 0) v = -v;
    if (m === TTM) s = 1e7;
    else if (c || pr) {
      s = 9e5 + (c ? CSV[c] * 10 - CSV[v] / 10 : 0) + (pr === 5 ? 9000 : pr ? -7e5 : 0);
      if (c && CSV[v || 0] > CSV[c] + 60 && !CAPS && att(to, 1 - me)) s = 3e5 + CSV[c]; // 損な取り方は後回し
    } else if (gives(v, fr, to)) s = 85e4 + 10 - v; // 王手は省かずに読む
    else {
      z = me === 0 ? 1 : -1;
      s = (g.hist[g.hi(m)] || 0) + (m === g.kill[PLY * 2] ? 84e4 : m === g.kill[PLY * 2 + 1] ? 83e4 : 0) + z * (X.mg[(b[fr] + 6) * 120 + to] - X.mg[(b[fr] + 6) * 120 + fr]) * 100 + 8000;
    }
    OUT.push(m); OSC.push(s);
  }
  function pawn(fr, to) { if (to < 30 || to > 90) { add(fr, to, 5); if (!CAPS) { add(fr, to, 2); add(fr, to, 4); add(fr, to, 3); } } else add(fr, to, 0); }
  function gen(f, p) { OUT = f.mv; OSC = f.sc; TTM = f.ttm || 0; PLY = p; CAPS = false; walk(); }
  function walk() {
    var sg = me === 0 ? 1 : -1, y, z, q, v, a, D, j, d, x, f = -10 * sg;
    for (y = 20; y < 100; y += 10) for (z = 1; z < 9; z++) {
      v = b[q = y + z]; a = v * sg;
      if (a <= 0) continue;
      if (a === 1) {
        if (b[q + f] === 0) { x = q + f < 30 || q + f > 90; if (x || !CAPS) pawn(q, q + f); if (!CAPS && b[q + 2 * f] === 0 && (sg > 0 ? y === 80 : y === 30)) add(q, q + 2 * f, 0); }
        for (d = -1; d < 2; d += 2) { x = b[q + f + d]; if (x !== 9 && (x * sg < 0 || (ep && q + f + d === ep && !x))) pawn(q, q + f + d); }
        continue;
      }
      D = CS_DIR[a];
      for (j = 0; j < D.length; j++) {
        d = D[j]; x = q + d;
        while (b[x] === 0) { if (!CAPS) add(q, x, 0); if (a === 2 || a === 6) break; x += d; }
        if (b[x] !== 9 && b[x] * sg < 0 && (a !== 2 && a !== 6 || x === q + d)) add(q, x, 0);
      }
    }
    if (CAPS || !ca) return;
    q = K[me];
    if (ca & (me ? 4 : 1) && !b[q + 1] && !b[q + 2] && !att(q, 1 - me) && !att(q + 1, 1 - me)) add(q, q + 2, 0);
    if (ca & (me ? 8 : 2) && !b[q - 1] && !b[q - 2] && !b[q - 3] && !att(q, 1 - me) && !att(q - 1, 1 - me)) add(q, q - 2, 0);
  }
  function quiet(a, be, dep) { // 静かになるまで、駒の取り合いだけを読む
    var v = value(), best, L, C, i, j, k, m, s, c, w, e0 = v;
    if (v >= be || dep > 8) return v;
    if (v > a) a = v;
    best = v;
    L = QM[dep]; C = QS[dep]; L.length = C.length = 0; OUT = L; OSC = C; TTM = 0; CAPS = true; walk();
    for (i = 0; i < L.length; i++) {
      for (k = i, j = i + 1; j < L.length; j++) if (C[j] > C[k]) k = j;
      m = L[k]; s = C[k]; L[k] = L[i]; C[k] = C[i]; L[i] = m; C[i] = s;
      c = Math.abs(b[m >> 7 & 127]); w = Math.abs(b[m & 127]);
      if (e0 + CSV[c] + (m >> 14 ? 860 : c ? 0 : 100) + 120 <= a) continue; // 取っても足りない
      if (c && w !== 6 && CSV[w] > CSV[c] + 60 && att(m >> 7 & 127, 1 - me)) continue; // 損な取り方
      if (!make(m)) continue;
      v = -quiet(-be, -a, dep + 1);
      unmake(m);
      if (v > best) best = v;
      if (v > a) a = v;
      if (v >= be) break;
    }
    return best;
  }
  var g = {
    tt: aiTable(15), hist: [], kill: [],
    load(st) {
      var i, p;
      for (i = 0; i < 120; i++) b[i] = i > 20 && i < 99 && i % 10 && i % 10 < 9 ? 0 : 9;
      mg = eg = ph = k1 = k2 = ep = ca = 0; ST.length = 0; g.hist = []; g.kill = []; me = st.turn;
      for (i = 0; i < 64; i++) if ((p = st.b[i])) put(((i / 8 | 0) + 2) * 10 + i % 8 + 1, CK[p.k] * (p.s ? -1 : 1));
      setCa((st.castle[0][0] ? 1 : 0) | (st.castle[0][1] ? 2 : 0) | (st.castle[1][0] ? 4 : 0) | (st.castle[1][1] ? 8 : 0));
      if (st.ep >= 0) { p = ((st.ep / 8 | 0) + 2) * 10 + st.ep % 8 + 1; i = me === 0 ? 10 : -10; if (b[p + i - 1] === (me ? -1 : 1) || b[p + i + 1] === (me ? -1 : 1)) setEp(p); }
    },
    check() { return att(K[me], 1 - me); },
    key(f) { f.k1 = me ? k1 ^ 0x5bd1e995 : k1; f.k2 = k2; },
    hash() { return me + ":" + k1 + ":" + k2; },
    hi(m) { return ((b[m & 127] + 6) * 120) + (m >> 7 & 127); },
    eval: value,
    leaf(a, be) { return quiet(a, be, 0); },
    none(p) { return att(K[me], 1 - me) ? -AI_MATE + p : 0; },
    gen, make, unmake,
    nullOn() { ST.push(ep, k1, k2); setEp(0); me = 1 - me; }, nullOff() { me = 1 - me; k2 = ST.pop(); k1 = ST.pop(); ep = ST.pop(); },
    // 駒が少ない終盤は、パスを仮定する読みの省略が間違いになりやすい
    phase() { return ph; },
    legal() { var f = {mv: [], sc: [], ttm: 0}; gen(f, 70); var o = f.mv.map((m, i) => [m, f.sc[i]]).filter((x) => { if (!make(x[0])) return false; unmake(x[0]); return true; }); o.sort((x, y) => y[1] - x[1]); return o.map((x) => x[0]); },
    toMove(m) { var q = (x) => ((x / 10 | 0) - 2) * 8 + x % 10 - 1, o = {from: q(m & 127), to: q(m >> 7 & 127)}; if (m >> 14) o.promo = CKN[m >> 14]; return o; },
  };
  return g;
}
// 定跡: 最初の数手は、ここから選ぶ（毎回ちがう始まり方になる）
var CS_BOOK = [
  ["イタリアン・ゲーム", "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6"], ["ルイ・ロペス", "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6"],
  ["スコッチ・ゲーム", "e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 d4c6 b7c6"], ["シシリアン・ディフェンス", "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6"], ["シシリアン・ディフェンス", "e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5"],
  ["フレンチ・ディフェンス", "e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7"], ["カロ・カン・ディフェンス", "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6"], ["スカンジナビアン", "e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6"],
  ["クイーンズ・ギャンビット", "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8"], ["スラブ・ディフェンス", "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5"], ["キングズ・インディアン", "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8"],
  ["ニムゾ・インディアン", "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5"], ["ロンドン・システム", "d2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 c7c5 c2c3 b8c6"], ["イングリッシュ", "c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5"],
];
function csBook(T, st) {
  var L = CS_BOOK.filter((x) => (x[1] + " ").indexOf(st.log ? st.log + " " : "") === 0 && x[1].length > st.log.length), x, t, q = (a) => (8 - Number(a[1])) * 8 + "abcdefgh".indexOf(a[0]);
  if (!L.length || st.ply > 13) return null;
  x = randPick(L); t = x[1].slice(st.log ? st.log.length + 1 : 0).split(" ")[0]; T.book = x[0];
  return {from: q(t), to: q(t.slice(2))};
}
function csThink(T, st, side) {
  var bk = csBook(T, st), N = CFG.think.chessNodes;
  if (bk) return {done() { return true; }, nodes() { return 0; }, depth() { return 1; }, run() {}, move() { return bk; }};
  var g = T.brainC = T.brainC || csEngine(), bonus = {}, S, e;
  g.load(st); e = g.eval(); T.seen = T.seen || {};
  T.seen[g.hash()] = (T.seen[g.hash()] || 0) + 1;
  var root = g.legal();
  // 勝っているときは同じ局面に戻る手を避け、負けているときは引き分けをねらう
  root.forEach((m) => { bonus[m] = st.ply < 12 ? Math.round(Math.random() * 12) : 0; g.make(m); var n = T.seen[g.hash()] || 0; g.unmake(m); if (n) bonus[m] += e > -80 ? -90 * n : 120 * n; });
  S = aiSearch(g, {root, bonus, nodes: N, sel: true, noNull: g.phase() < 5});
  return {
    done() { return S.done; }, nodes() { return S.nodes; }, depth() { return S.depth; },
    run(stop) { while (!S.done && S.nodes < N && !stop(S)) S.step(); if (S.nodes >= N) S.stop(); },
    move() { S.stop(); if (!S.best) return null; g.make(S.best); T.seen[g.hash()] = (T.seen[g.hash()] || 0) + 1; g.unmake(S.best); return g.toMove(S.best); },
  };
}
OTHELLO.think = otThink;
CHESS.think = csThink;
CHESS.prep = (T) => { if (T.brainC) return false; if (!CSX) csTables(); else T.brainC = csEngine(); return true; };
SHOGI.think = sgThink;
// 準備（動きの表と盤）。まだ途中なら true
SHOGI.prep = (T) => {
  if (T.brainS) return false;
  if (SGX.done) T.brainS = sgEngine();
  else for (var i = 0; i < 12 && !SGX.done && Date.now() < BUDGET.end; i++) sgBuild();
  return true;
};
OTHELLO.prep = (T) => { if (T.brainO) return false; T.brainO = otEngine(); return true; };

// CPU の考えを少しずつ進める（量は全部の卓で分け合う）。手が決まったら { mv } を返す
var BUDGET = {nodes: 0, end: 0, n: 0};
function outOfTime() {
  if (--BUDGET.nodes < 0) return true;
  if (++BUDGET.n % 4) return false;
  if (Date.now() >= BUDGET.end) return true;
  try { return !!api.isNearInterrupt(); } catch (e) { return false; }
}
function newBudget() { BUDGET.nodes = CFG.think.nodesPerTick; BUDGET.end = Date.now() + CFG.think.msPerTick; BUDGET.n = 0; }
function cpuThink(T, G, s) {
  var k = T.brain, t = now();
  if (!k || k.st !== T.st || k.s !== s || k.turn !== T.turnNo) k = T.brain = {st: T.st, s, turn: T.turnNo, t0: t, b: null, busy: false, bad: !G.think};
  if (k.busy) { k.bad = true; T.brainO = T.brainS = T.brainC = null; } // 前の tick が途中で止められた: 盤が壊れているので作り直す
  if (k.bad) return t < T.cpuAt ? null : {mv: G.cpu(T.st, s)}; // 先読みが使えないときは 1 手だけ見て指す
  try {
    k.busy = true;
    if (G.prep && G.prep(T)) { k.busy = false; return null; } // 最初の 1 回だけ: 準備と考え始めを別の tick に分ける
    if (!k.b) k.b = G.think(T, T.st, s); else if (!k.b.done() && BUDGET.nodes > 0) k.b.run(outOfTime, (t - k.t0) / CFG.think.maxMs);
    k.busy = false;
    if (t < T.cpuAt || (!k.b.done() && t - k.t0 < CFG.think.maxMs)) return null;
    var mv = k.b.depth() ? k.b.move() : G.cpu(T.st, s); // 1 手分も読み切れないほど遅いときは、1 手だけ見る簡単な方法で指す
    T.brain = null;
    return {mv};
  } catch (e) {
    k.busy = false; k.bad = true; T.brainO = T.brainS = T.brainC = null;
    apiLog("cpu think", e);
    return null;
  }
}

// ---- 5. 卓（テーブル）管理 ----
var TABLES = [], READY = false;

function initTables() {
  var lay = null, i;
  for (i = 0; i < CFG.boardTables.length; i++) if (!CFG.boardTables[i].origin) {
    lay = annexLayout();
    if (!lay) return; // カードのテーブル（＝床の高さ）が決まるまで待つ
    break;
  }
  pickBlocks(B, CFG.blocks);
  for (i = 0; i < CFG.boardTables.length; i++) {
    var d = CFG.boardTables[i], o = d.origin || lay.boards[i];
    TABLES.push({
      id: d.id || String(i + 1), ox: o[0], oy: o[1], oz: o[2],
      seatPos: d.seats || [[o[0] + 4.5, o[1], o[2] - 2.5], [o[0] + 4.5, o[1], o[2] + 11.5]],
      center: [o[0] + 4.5, o[1], o[2] + 4.5],
      seats: [null, null], host: null, gameId: null, st: null, phase: "idle",
      sel: null, hints: {}, last: null, pending: null,
      turnEnd: 0, cpuAt: 0, waitUntil: 0, endAt: 0, timeouts: [0, 0], away: [0, 0],
      bc: {}, slots: {}, marks: {}, openAt: 0, sure: null, labels: [], built: false,
    });
  }
  READY = true;
}

function setB(T, x, y, z, name) { putBlock(T.bc, x, y, z, name); }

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
    var onBoard = x >= T.ox && x <= T.ox + 8 && z >= T.oz && z <= T.oz + 8, onFrame = x >= T.ox - 1 && x <= T.ox + 9;
    if (!onBoard && onFrame) setB(T, x, T.oy, z, B.frame); else if (!onBoard) setB(T, x, T.oy, z, "Air");
  }
  for (var s = 0; s < 2; s++) for (var i = 0; i < 7; i++) { var hp = handPos(T, s, i); setB(T, hp[0], T.oy, hp[1], B.stand); }
  for (s = 0; s < 2; s++) for (i = 0; i < 5; i++) {
    if (!BTN_LABELS[i]) continue;
    var bp = btnPos(T, s, i);
    setB(T, bp[0], T.oy, bp[1], B["btn" + i]);
    if (CFG.buttonLabels) {
      var id = mkMesh("BloxdBlock", {blockName: B["btn" + i], size: 0.3}, fitTag([[BTN_LABELS[i], WHITE]], "#263238", 1.9),
        `${BTN_LABELS[i]}（${s === 0 ? "先手席" : "後手席"}）`, [bp[0] + 0.5, T.oy + 1 + CFG.meshYOffset, bp[1] + 0.5], T);
      if (id !== null) { MESH_HIT[id] = {T, hit: {t: "btn", s, i}}; T.labels.push(id); }
    }
  }
  T.built = true;
  render(T);
}

// 漢字の粒を置く位置: 席 v のカメラから見て、名札が (x, 駒の上面, z) に重なる所
function labelPos(T, v, x, z) {
  var K = CFG.camera, P = CFG.piece, away = v === 0 ? 1 : -1, y = T.oy + 1.05, top = T.oy + 1.02 + P.size[1], k = (y + P.labelLift - top) / (T.oy + K.height - top), cx = T.center[0], cz = T.center[2] - away * K.back;
  return [x + (cx - x) * k, y, z + (cz - z) * k - P.labelBack * away];
}
// 人が座っている席（漢字はその席の数だけ用意する）
function humanSides(T) { var o = []; for (var s = 0; s < 2; s++) if (T.seats[s] && !T.seats[s].cpu) o.push(s); return o.length ? o : [0]; }
// マス目の線（n × n マス。細い板を縦と横に並べる）
function putLines(T, n) {
  if (T.lines) return;
  T.lines = [];
  for (var i = 1; i < n; i++) for (var a = 0; a < 2; a++) {
    var id = mkMesh("BloxdBlock", {blockName: B.othelloLine, size: a ? [n, 0.02, 0.06] : [0.06, 0.02, n]}, null, "", [T.ox + (a ? n / 2 : i), meshY(T.oy + 1.002, 0.02), T.oz + (a ? i : n / 2)], T, true);
    if (id !== null) { MESH_HIT[id] = {T, hit: {t: "none"}}; T.lines.push(id); }
  }
}
function clearLines(T) { (T.lines || []).forEach(delMesh); T.lines = null; }
// 置ける所の印（手番の人だけに見える薄い板）
function putMark(T, r, c, name) {
  var k = r + "," + c, cur = T.marks[k], pid = (T.seats[gameOf(T).turn(T.st)] || {}).pid, sig = name ? name + "|" + pid : "";
  if ((cur ? cur.sig : "") === sig) return;
  if (cur) delMesh(cur.id);
  delete T.marks[k];
  if (!name) return;
  var p = cellXZ(T, r, c), id = mkMesh("BloxdBlock", {blockName: name, size: [0.46, 0.04, 0.46]}, null, "", [p[0] + 0.5, meshY(T.oy + 1.005, 0.04), p[1] + 0.5], T, true);
  if (id === null) return;
  MESH_HIT[id] = {T, hit: {t: "sq", r, c}, only: pid};
  hideM(id);
  T.marks[k] = {sig, id};
}
function clearMarks(T) { for (var k in T.marks) delMesh(T.marks[k].id); T.marks = {}; }

function putSlot(T, key, pos, spec, hit) {
  var own = spec && spec.mesh && spec.label && CFG.camera.enabled, sides = own ? humanSides(T) : [];
  var sig = spec ? `${(spec.mesh ? "m|" : "b|") + sides.join("")}|${JSON.stringify(spec.label || "")}${spec.block}|${JSON.stringify(spec.tag || "")}${JSON.stringify(spec.body || "")}` : "", cur = T.slots[key];
  if (cur && cur.sig === sig) return;
  if (cur) for (var q of cur.eids) delMesh(q);
  delete T.slots[key];
  if (!spec) { setB(T, pos[0], pos[1], pos[2], "Air"); return; }
  if (spec.mesh) {
    // parts: 重ねる箱の大きさ（石は 2 枚、駒は 1 枚）。名札は最初の箱にだけ付ける
    var parts = spec.parts || [CFG.piece.size], eids = [];
    for (var j = 0; j < parts.length; j++) {
      var sz = parts[j];
      // 2 枚目からは同じ色のブロックで作る（同じ種類は近い 100 個しか表示されない）
      var id = mkMesh(j ? "BloxdBlock" : "Box", j ? {blockName: spec.block, size: sz} : boxOpts(sz, spec.body), j || own ? null : spec.tag, spec.prompt, [pos[0] + 0.5, meshY(pos[1] + 0.02, sz[1]), pos[2] + 0.5], T, true); // 駒は狙いを止めない（下のマスで判定）
      if (id === null) break;
      MESH_HIT[id] = {T, hit};
      eids.push(id);
    }
    for (var v = 0; v < sides.length && eids.length; v++) {
      var lb = mkMesh("BloxdBlock", {blockName: B["label" + sides[v]], size: 0.01}, spec.label, "", labelPos(T, sides[v], pos[0] + 0.5, pos[2] + 0.5), T, true);
      if (lb === null) { setAll(eids[0], "nameTagInfo", spec.tag); break; } // 足りないときは箱に直接付ける
      MESH_HIT[lb] = {T, hit, v: sides[v]};
      hideM(lb);
      eids.push(lb);
    }
    if (eids.length) { setB(T, pos[0], pos[1], pos[2], "Air"); T.slots[key] = {sig, eids}; return; }
  }
  setB(T, pos[0], pos[1], pos[2], spec.block); // メッシュが足りない時はブロックで代用
  T.slots[key] = {sig, eids: []};
}
function clearSlots(T) {
  for (var k in T.slots) {
    var s = T.slots[k];
    if (s) for (var q of s.eids) delMesh(q);
  }
  T.slots = {};
  clearMarks(T);
  clearLines(T);
  for (var x = T.ox - 2; x <= T.ox + 10; x++) for (var z = T.oz; z <= T.oz + 8; z++) setB(T, x, T.oy + 1, z, "Air");
}
function paintBase(T) {
  var G = gameOf(T), N = G && T.st ? G.N : 9;
  for (var x = T.ox; x <= T.ox + 8; x++) for (var z = T.oz; z <= T.oz + 8; z++) { if (x - T.ox >= N || z - T.oz >= N) setB(T, x, T.oy, z, B.frame); }
  for (var s = 0; s < 2; s++) for (var i = 0; i < 7; i++) { var hp = handPos(T, s, i); setB(T, hp[0], T.oy, hp[1], G && T.st && (G.usesHands || G.stand) ? B.stand : B.frame); }
}
function render(T) {
  if (!T.built) return;
  var G = gameOf(T);
  if (!G || !T.st) {
    for (var r = 0; r < 9; r++) for (var c = 0; c < 9; c++) setB(T, T.ox + c, T.oy, T.oz + r, (r + c) % 2 ? B.shogiA : B.shogiB);
    return;
  }
  var D = {
    tile(r, c, name) { var p = cellXZ(T, r, c); setB(T, p[0], T.oy, p[1], name); }, mark(r, c, name) { putMark(T, r, c, name); }, lines(n) { putLines(T, n); },
    piece(r, c, spec) { var p = cellXZ(T, r, c); putSlot(T, `p${r},${c}`, [p[0], T.oy + 1, p[1]], spec, {t: "sq", r, c}); },
    hand(s, i, spec) { var p = handPos(T, s, i); putSlot(T, `h${s},${i}`, [p[0], T.oy + 1, p[1]], spec, {t: "hand", s, i}); },
    handTile(s, i, name) { var p = handPos(T, s, i); setB(T, p[0], T.oy, p[1], name); },
  };
  G.draw(T, D);
}

// ---- 盤の上の大きいボタン（対局していないとき）----
// 席の人数に合わせたメニュー（座る / ゲームと相手を選ぶ / すぐ始める・やめる）
//   u: 左から, v: 手前からのマス（両端を含む）
var GREEN = [46, 125, 50], ORANGE = [214, 106, 20], BLUE = [38, 98, 190], GRAY = [105, 112, 120];
function menuOf(T) {
  var n = humans(T), G = gameOf(T);
  if (T.phase === "play" || T.phase === "over") return null;
  if (!n) return {who: 1, title: "オセロ / 将棋 / チェス", items: [{a: "sit", label: "ここに座って遊ぶ", col: BLUE, u: [1, 7], v: [3, 5]}]};
  if (T.phase === "wait") return {
    title: G.name + "  相手を待っています", sub: `あと ${secsLeft(T.waitUntil)} 秒で CPU と始まります`,
    items: [{a: "cpu", label: "今すぐ CPU と始める", col: GREEN, u: [1, 7], v: [3, 4]}, {a: "cancel", label: "やめて選び直す", col: GRAY, u: [1, 7], v: [1, 1]}],
  };
  if (n === 2) return {title: "2 人そろいました", sub: `遊ぶゲームをクリック（選ぶ人: ${pname(T.host)}）`, items: [
    {a: "othello", label: "オセロ", col: GREEN, u: [0, 2], v: [2, 4]}, {a: "shogi", label: "将棋", col: ORANGE, u: [3, 5], v: [2, 4]}, {a: "chess", label: "チェス", col: BLUE, u: [6, 8], v: [2, 4]}]};
  // 1 段に 1 つのゲーム。左の列が CPU、右の列が友だち
  var it = [];
  ["othello", "shogi", "chess"].forEach((k, i) => it.push({a: k + "_cpu", label: BOARD_GAMES[k].name + " CPU と対戦", col: [GREEN, ORANGE, BLUE][i], u: [0, 3], v: [5 - i * 2, 6 - i * 2]}, {a: k, label: BOARD_GAMES[k].name + " 友だちと対戦", col: [GREEN, ORANGE, BLUE][i], u: [5, 8], v: [5 - i * 2, 6 - i * 2]}));
  return {title: "遊びたい対戦をクリック", items: it};
}
function killMenu(T) { if (T.menu) T.menu.ids.forEach(delMesh); T.menu = null; }
function drawMenu(T) {
  var m = menuOf(T), flip = !(T.seats[0] && !T.seats[0].cpu) && !!T.seats[1]; // 奥の席の人だけなら、その人から見た向きに並べる
  var sig = m ? JSON.stringify([m.items, flip, m.title]) : "", who = m && m.who;
  if ((T.menu ? T.menu.sig : "") !== sig) {
    killMenu(T);
    if (!m) return;
    var M = T.menu = {sig, ids: [], zones: [], sub: null, subText: ""}, pos = (u, v) => [T.ox + (flip ? 8 - u : u) + 0.5, T.oz + (flip ? 8 - v : v) + 0.5];
    var line = (v, tag, w) => {
      var p = pos(4, v), id = mkMesh("Box", boxOpts([0.04, 0.02, 0.04], [30, 40, 46]), tag, "", [p[0], T.oy + 1.02, p[1]], T, true);
      if (id !== null) { MESH_HIT[id] = {T, hit: {t: "none"}, who: w || who}; if (w || who) hideM(id); M.ids.push(id); }
      return id;
    };
    if (humans(T) === 1 && !showOthers()) line(4, fitTag([["席が 1 つ空いています: 盤をクリックして座る", WHITE]], "#1b2a31", 9, 56), 2);
    line(7.4, fitTag([[m.title, YEL]], "#1b2a31", 9, 56));
    if (m.sub) M.sub = line(6.3, null);
    m.items.forEach((it) => {
      var a = pos(it.u[0], it.v[0]), b = pos(it.u[1], it.v[1]), w = Math.abs(a[0] - b[0]) + 1, d = Math.abs(a[1] - b[1]) + 1;
      M.zones.push({a: it.a, x0: Math.min(a[0], b[0]) - 0.5 - T.ox, x1: Math.max(a[0], b[0]) - 0.5 - T.ox, z0: Math.min(a[1], b[1]) - 0.5 - T.oz, z1: Math.max(a[1], b[1]) - 0.5 - T.oz});
      var id = mkMesh("Box", boxOpts([w - 0.12, 0.06, d - 0.12], it.col), fitTag([[it.label, WHITE]], "#10181c", w - 0.2, 52), it.label, [(a[0] + b[0]) / 2, meshY(T.oy + 1.01, 0.06), (a[1] + b[1]) / 2], T);
      if (id !== null) { MESH_HIT[id] = {T, hit: {t: "menu", a: it.a}, who}; if (who) hideM(id); M.ids.push(id); }
    });
  }
  if (m && T.menu.sub !== null && T.menu.subText !== m.sub) { T.menu.subText = m.sub; setAll(T.menu.sub, "nameTagInfo", fitTag([[m.sub, WHITE]], "#1b2a31", 9, 34)); }
}
function freeSeat(T) { for (var s = 0; s < 2; s++) if (!T.seats[s] || T.seats[s].cpu) return s; return -1; }
function menuAct(pid, T, a) {
  var s = seatIndex(T, pid);
  if (s < 0) {
    var f = freeSeat(T);
    if (f < 0) msg(pid, "この卓は 2 人とも座っています"); else sit(pid, T, f);
    return;
  }
  if (a === "cancel") { if (T.phase === "wait") { T.phase = "idle"; T.gameId = null; } }
  else if (a === "cpu") cpuStart(pid);
  else if (/_cpu$/.test(a)) { T.gameId = a.slice(0, -4); cpuStart(pid); }
  else if (BOARD_GAMES[a]) chooseGame(pid, a);
}
// 画面下の案内（座っている人だけ）。今すること 1 つだけを出す
function guideText(T, s) {
  var G = gameOf(T);
  if (T.phase === "wait") return "友だちに空いている席へ座ってもらうと始まります";
  if (T.phase === "over") return "対局終了。まもなく次のゲームを選べます";
  if (T.phase !== "play") return humans(T) === 2 && T.host !== T.seats[s].pid ? pname(T.host) + " がゲームを選んでいます" : "盤の上のボタンをクリック（数字キーでも選べます）";
  if (G.turn(T.st) !== s) return T.seats[1 - s] && T.seats[1 - s].cpu ? "相手の番です（CPU が考えています）" : "相手の番です（待ってください）";
  if (T.pending) return T.pending.pick ? "ポーンが成ります。盤の横の黄色いマスから、なる駒をクリック" : "成るか、成らないかを選んでください";
  if (G.id === "othello") return `あなたの番（${G.sideNames[s]}）  黄色の印のマスをクリックして石を置く`;
  if (G === CHESS && T.sel) return `あなたの番（${G.sideNames[s]}）  ${CS_NAME[T.st.b[T.sel.from].k]}: 緑のマスか赤のマス（駒を取る）をクリック`;
  return `あなたの番（${G.sideNames[s]}）  ${T.sel != null ? "緑のマスか赤のマス（駒を取る）をクリック" : "動かす駒をクリック"}`;
}
var MID = {};
function updateMid() {
  for (var q of TABLES) for (var s = 0; s < 2; s++) {
    var st = q.seats[s];
    if (!st || st.cpu) continue;
    var t = guideText(q, s);
    if (MID[st.pid] === t) continue;
    MID[st.pid] = t;
    setOpt(st.pid, "middleTextLower", [{str: t, style: {color: t.indexOf("あなたの番") === 0 ? YEL : WHITE, fontWeight: "700"}}]);
  }
  for (var pid in MID) if (!findSeat(pid)) { delete MID[pid]; setOpt(pid, "middleTextLower", ""); }
}
// 画面のボタンとキー（[9] の buttonsFor から）
function keyButtons(pid) {
  var f = findSeat(pid), mk = (id, icon, key, d) => ({id, icon, keycode: key, description: d});
  if (!f) { var N = nearestTable(pid, 8); return N && N.phase !== "over" && freeSeat(N) >= 0 ? [mk("bg_sit", "user", "KeyZ", "オセロ / 将棋 / チェスの卓に座る")] : []; }
  var m = menuOf(f.T), out = m ? m.items.map((it, i) => mk("bg_" + it.a, "play", "Digit" + (i + 1), it.label)) : [];
  return out.concat([mk("bg_leave", "door-open", "KeyX", "席を立つ")]);
}
function keyPress(pid, id) {
  var f = findSeat(pid), a = id.slice(3);
  if (a === "leave") { if (!f || sure(pid, f.T, "leave", "席を立つと CPU に交代します")) stand(pid, "退席"); return; }
  if (f) { var m = menuOf(f.T); if (m && m.items.some((it) => it.a === a)) menuAct(pid, f.T, a); return; }
  var N = nearestTable(pid, 8);
  if (a === "sit" && N) menuAct(pid, N, "sit");
}

function hitAt(T, x, y, z) {
  if (!T.built || (y !== T.oy && y !== T.oy + 1)) return null;
  var N = boardN(T), c = x - T.ox, rr = z - T.oz;
  if (T.menu && T.phase !== "play") for (var q of T.menu.zones) { if (c >= q.x0 && c <= q.x1 && rr >= q.z0 && rr <= q.z1) return {t: "menu", a: q.a}; }
  if (c >= 0 && c < N && rr >= 0 && rr < N) return {t: "sq", r: N - 1 - rr, c};
  if (x === T.ox + 10 && rr >= 0 && rr < 7) return {t: "hand", s: 0, i: rr};
  if (x === T.ox - 2 && 8 - rr >= 0 && 8 - rr < 7) return {t: "hand", s: 1, i: 8 - rr};
  if (rr === -1 && BTN_LABELS[c - 2]) return {t: "btn", s: 0, i: c - 2};
  if (rr === 9 && BTN_LABELS[6 - c]) return {t: "btn", s: 1, i: 6 - c};
  return null;
}
function rayHit(pid) {
  var f;
  try { f = api.getPlayerFacingInfo(pid); } catch (e) { return null; }
  if (!f || !f.camPos || !f.dir || f.dir[1] > -0.02) return null;
  var best = null;
  for (var T of TABLES) {
    var t = (T.oy + 1 - f.camPos[1]) / f.dir[1];
    if (t <= 0 || t > CFG.clickReach) continue;
    var h = hitAt(T, Math.floor(f.camPos[0] + f.dir[0] * t), T.oy, Math.floor(f.camPos[2] + f.dir[2] * t));
    if (h && (!best || t < best.t)) best = {T, hit: h, t};
  }
  return best;
}
// 押せる物の範囲 [x0, x1, z0, z1]（枠を出す所）
function hitRect(T, h) {
  var x, z;
  if (h.t === "menu") { var q = T.menu && T.menu.zones.filter((v) => v.a === h.a)[0]; return q ? [T.ox + q.x0 + 0.06, T.ox + q.x1 + 0.94, T.oz + q.z0 + 0.06, T.oz + q.z1 + 0.94] : null; }
  if (h.t === "sq") { var c = cellXZ(T, h.r, h.c); x = c[0]; z = c[1]; }
  else if (h.t === "hand" || h.t === "btn") { var p = (h.t === "hand" ? handPos : btnPos)(T, h.s, h.i); x = p[0]; z = p[1]; }
  else return null;
  return [x + 0.06, x + 0.94, z + 0.06, z + 0.94];
}
// カーソルの下にある物。盤の上のボタンはその表面、マスは盤の面の高さで調べる
function cursorHit(pid, T, b) {
  var P = AIM.point(pid, T.oy + 1.07, b), h = P && T.menu ? hitAt(T, Math.floor(P[0]), T.oy, Math.floor(P[1])) : null;
  if (h && h.t === "menu") return {h, P};
  P = AIM.point(pid, T.oy + 1, b);
  h = P && hitAt(T, Math.floor(P[0]), T.oy, Math.floor(P[1]));
  return {h: h && h.t !== "menu" ? h : null, P};
}
function hover(pid) {
  var T = findSeat(pid).T, h = T.built ? cursorHit(pid, T).h : null;
  if (!h || (h.t !== "menu" && h.t !== "btn" && !usable(T, seatIndex(T, pid), h))) return null; // 押しても何も起きない所には枠を出さない
  return {r: hitRect(T, h), y: T.oy + 1.02, w: 0.06};
}
function inTableArea(T, x, y, z) { return x >= T.ox - 3 && x <= T.ox + 11 && z >= T.oz - 2 && z <= T.oz + 10 && y >= T.oy - 1 && y <= T.oy + 3; }

function viewersOf(T) {
  var ids = api.getPlayerIds(), out = [], d2 = CFG.viewDist * CFG.viewDist;
  for (var q of ids) { var p = ppos(q); if (seatIndex(T, q) >= 0 || (p && dist2(p, T.center) <= d2 && outside(q))) out.push(q); }
  return out;
}
function sayT(T, text, color) { var v = viewersOf(T); for (var q of v) msg(q, `[卓${T.id}] ${text}`, color); }

function seatIndex(T, pid) {
  for (var s = 0; s < 2; s++) if (T.seats[s] && T.seats[s].pid === pid) return s;
  return -1;
}
function findSeat(pid) {
  for (var q of TABLES) { var s = seatIndex(q, pid); if (s >= 0) return {T: q, s}; }
  return null;
}
function nearestTable(pid, maxDist) {
  var p = ppos(pid); if (!p) return null;
  var best = null, bd = maxDist * maxDist;
  for (var q of TABLES) { var d = dist2(p, q.center); if (q.built && d <= bd) { bd = d; best = q; } }
  return best;
}
function humans(T) { var n = 0; for (var s = 0; s < 2; s++) if (T.seats[s] && !T.seats[s].cpu) n++; return n; }
function seatName(T, s) { var st = T.seats[s]; return st ? (st.cpu ? "CPU" : st.name) : "空席"; }
function sideLabel(T, s) { var G = gameOf(T); return G ? G.sideNames[s] : (s === 0 ? "先手" : "後手"); }
function fixHost(T) {
  if (T.host !== null && seatIndex(T, T.host) >= 0) return;
  T.host = null;
  for (var s = 0; s < 2; s++) if (T.seats[s] && !T.seats[s].cpu) { T.host = T.seats[s].pid; return; }
}

function sit(pid, T, s) {
  var cur = findSeat(pid);
  if (cur && cur.T === T && cur.s === s) return msg(pid, "すでにこの席に座っています");
  var seat = T.seats[s];
  if (seat && !seat.cpu) return msg(pid, `その席は ${seat.name} が使っています`, PINK);
  if (T.phase === "over") return msg(pid, "結果表示中です。少し待ってから座ってください");
  leaveOthers(pid, BG, "ボードゲーム卓へ移動");
  if (cur) stand(pid, "席の移動");
  var takeover = seat && seat.cpu && T.phase === "play";
  T.seats[s] = {pid, name: pname(pid)};
  T.timeouts[s] = 0; T.away[s] = 0;
  fixHost(T);
  var sp = T.seatPos[s];
  // 踏み台: 目を高くして、カーソルの位置がぶれないようにする
  if (CFG.seatStep) try { api.setBlock(Math.floor(sp[0]), Math.floor(sp[1]), Math.floor(sp[2]), B.frame); sp = [sp[0], sp[1] + 1, sp[2]]; } catch (e) {}
  try { api.setPosition(pid, sp[0], sp[1], sp[2]); api.setCameraDirection(pid, [T.center[0] - sp[0], -6, T.center[2] - sp[2]]); } catch (e) {}
  setCamera(pid);
  refreshVis(false);
  if (takeover) {
    sayT(T, `${pname(pid)} がCPUから ${sideLabel(T, s)} を引き継ぎました`, "#80cbc4");
    var G = gameOf(T); if (G.turn(T.st) === s) { G.onTurn(T, true); T.turnEnd = now() + CFG.turnTimeMs; }
    render(T);
    return;
  }
  sayT(T, `${pname(pid)} が${s === 0 ? "先手席" : "後手席"}に着席しました`, "#80cbc4");
  if (T.phase === "wait" && humans(T) === 2) { startGame(T); return; }
  if (T.phase === "idle") msg(pid, T.host === pid ? "盤の上の大きいボタンで、遊びたい対戦をクリックしてください（数字キーでも選べます）" : "ホストのゲーム選択を待っています", "#ffee58");
}

function stand(pid, reason) {
  var f = findSeat(pid); if (!f) return;
  var T = f.T, s = f.s, name = T.seats[s].name;
  standCleanup.push(pid);
  if (T.phase === "play") {
    if (CFG.leaveMode === "resign") { T.seats[s] = null; fixHost(T); finishGame(T, 1 - s, `${name} が退席（${reason}）したため投了扱い`); return; }
    T.seats[s] = {cpu: true, name: "CPU"};
    fixHost(T);
    if (humans(T) === 0) { sayT(T, "対局者がいなくなったため対局を中止しました"); resetTable(T); return; }
    sayT(T, `${name} が退席（${reason}）。CPUが ${sideLabel(T, s)} を引き継ぎます`, ORG);
    if (T.pending && T.pending.side === s) resolvePending(T, 0);
    if (gameOf(T).turn(T.st) === s) { T.hints = {}; T.sel = null; T.cpuAt = now() + CFG.cpuDelayMs; }
    render(T); // 漢字の向きは座っている人に合わせるので、席が変わったら描き直す
    return;
  }
  T.seats[s] = null; fixHost(T);
  sayT(T, `${name} が席を立ちました（${reason}）`);
  if (T.phase === "wait" && humans(T) === 0) { T.phase = "idle"; T.gameId = null; }
}

function chooseGame(pid, gameId) {
  var f = findSeat(pid);
  if (!f) return msg(pid, "先に盤の上の「ここに座って遊ぶ」をクリックしてください", PINK);
  var T = f.T;
  if (T.phase === "play" || T.phase === "over") return msg(pid, "対局中です");
  if (T.host !== pid && humans(T) === 2) return msg(pid, `ゲームはホスト（${pname(T.host)}）が選びます`);
  T.gameId = gameId;
  if (humans(T) === 2) { startGame(T); return; }
  T.phase = "wait"; T.waitUntil = now() + CFG.waitCpuMs;
  sayT(T, `${BOARD_GAMES[gameId].name} を選択。相手を待っています（${Math.round(CFG.waitCpuMs / 1000)}秒後にCPU対戦。「今すぐ CPU と始める」ですぐ開始）`, "#ffee58");
}
function cpuStart(pid) {
  var f = findSeat(pid);
  if (!f) return msg(pid, "先にボードゲーム卓に着席してください", PINK);
  var T = f.T;
  if (T.phase === "play" || T.phase === "over") return msg(pid, "対局中です");
  if (humans(T) === 2) return msg(pid, "2人揃っているので対人戦になります。ゲームを選んでください");
  if (!T.gameId) T.gameId = CFG.defaultGame;
  startGame(T);
}
function resign(pid) { var f = findSeat(pid); if (!f || f.T.phase !== "play") return msg(pid, "対局中ではありません"); finishGame(f.T, 1 - f.s, f.T.seats[f.s].name + " が投了しました"); }

function startGame(T) {
  var G = gameOf(T); if (!G) return;
  for (var s = 0; s < 2; s++) if (!T.seats[s]) T.seats[s] = {cpu: true, name: "CPU"};
  clearSlots(T);
  T.st = G.init(); T.phase = "play"; T.sel = null; T.hints = {}; T.last = null; T.pending = null;
  T.timeouts = [0, 0]; T.away = [0, 0]; T.brain = null; T.plans = [null, null]; T.book = ""; T.seen = {}; T.turnNo = 0;
  paintBase(T);
  sayT(T, `${G.name} 開始  ${G.sideNames[0]}: ${seatName(T, 0)} / ${G.sideNames[1]}: ${seatName(T, 1)}`, MINT);
  beginTurn(T);
}
function beginTurn(T) {
  var G = gameOf(T), s = G.turn(T.st), seat = T.seats[s];
  T.turnEnd = now() + CFG.turnTimeMs; T.turnNo++;
  T.openAt = now() + CFG.turnGuardMs;
  G.onTurn(T, !seat.cpu);
  if (seat.cpu) T.cpuAt = now() + CFG.cpuDelayMs;
  render(T);
}
function commit(T, mv) {
  var G = gameOf(T), res = G.apply(T.st, mv);
  T.last = mv;
  T.sel = null; T.hints = {}; T.pending = null;
  sayT(T, res.text, SILV);
  for (var q of res.notes) sayT(T, q, ORG);
  var r = G.result(T.st), nt = !r && G.notice ? G.notice(T.st) : null;
  if (nt) sayT(T, nt, PINK);
  if (r) { render(T); finishGame(T, r.winner, r.text); return; }
  beginTurn(T);
}
function finishGame(T, winner, reason) {
  var G = gameOf(T);
  T.phase = "over"; T.endAt = now() + CFG.resultShowMs; T.pending = null; T.hints = {}; T.sel = null;
  var head = winner < 0 ? "引き分け" : (`${G.sideNames[winner]}（${seatName(T, winner)}）の勝ち`);
  sayT(T, `終局: ${head}  ${reason}`, YEL);
  for (var s = 0; s < 2; s++) {
    var seat = T.seats[s]; if (!seat || seat.cpu) continue;
    var opp = T.seats[1 - s], vsCpu = !opp || opp.cpu, coin;
    if (winner < 0) { dbAdd(seat.pid, "bg_draw", 1); coin = CFG.reward.draw; }
    else if (winner === s) { dbAdd(seat.pid, "bg_win", 1); dbAdd(seat.pid, "bg_win_" + G.id, 1); coin = vsCpu ? CFG.reward.winCpu : CFG.reward.winHuman; }
    else { dbAdd(seat.pid, "bg_lose", 1); coin = CFG.reward.lose; }
    var total = dbAdd(seat.pid, "coins", coin); // カードと共通のコイン
    msg(seat.pid, `コイン +${coin}（所持 ${total}）`, YEL);
    if (winner >= 0) rankAward(seat.pid, "board", winner === s ? 0 : 1, 2, null); // ボードゲームのランク
    bigText(seat.pid, winner < 0 ? "引き分け" : winner === s ? "勝利" : "敗北", 2500);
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
  if (T.host !== null) msg(T.host, `[卓${T.id}] 次のゲームを盤の上のボタンで選べます`, "#ffee58");
}

function askChoice(T, side, r) {
  var seat = T.seats[side];
  T.pending = {side, pid: seat.pid, choices: r.choices, until: now() + CFG.promoteAskMs, req: null, pick: !!r.pick};
  if (r.pick) { render(T); msg(seat.pid, r.title + `（${Math.round(CFG.promoteAskMs / 1000)} 秒でクイーンになります）`, "#ffee58"); return; } // 盤の横に並ぶ駒から選ぶ
  try { T.pending.req = api.addUiRequest(seat.pid, {type: "standard", title: trFor(seat.pid, r.title)}, CFG.promoteAskMs); } catch (e) {}
  msg(seat.pid, r.title + "  /nari で成る、/narazu で成らない も使えます", "#ffee58");
}
function resolvePending(T, k) {
  var p = T.pending; if (!p) return;
  T.pending = null;
  if (p.req !== null) try { api.deleteUiRequest(p.pid, p.req); } catch (e) {}
  commit(T, p.choices[k].move);
}

var lastAct = {};
// 対局中の投了・退席は、押し間違いで終わらないように 2 回目で決まる
function sure(pid, T, what, text) {
  if (T.phase !== "play") return true;
  var q = T.sure, t = now();
  if (q && q.pid === pid && q.what === what && t < q.until) { T.sure = null; return true; }
  T.sure = {pid, what, until: t + CFG.confirmMs};
  msg(pid, text + "。よければ、もう一度押してください", ORG);
  return false;
}
// 今このマス・持ち駒を押して意味があるか（枠を出すかどうか）
function usable(T, s, h) {
  var G = gameOf(T), st = T.st;
  if (T.phase !== "play" || now() < T.openAt || G.turn(st) !== s) return false;
  if (T.pending) return !!T.pending.pick && h.t === "hand" && h.s === s && h.i < T.pending.choices.length;
  if (h.t === "hand") return G.usesHands && h.s === s && !!st.hand[s][SG_HAND[h.i]];
  if (h.t !== "sq") return false;
  var i = h.r * G.N + h.c;
  return !!T.hints[i] || (G !== OTHELLO && !!st.b[i] && st.b[i].s === s);
}
function handleHit(pid, T, hit) {
  if (hit.t === "none") return;
  if (hit.t === "menu") { if (T.phase !== "play" && T.phase !== "over") menuAct(pid, T, hit.a); return; }
  if (hit.t === "btn") {
    var f = findSeat(pid);
    if (f && f.T === T && f.s !== hit.s && T.phase === "play") return msg(pid, "それは相手側のボタンです");
    if (hit.i === 0) { if (f && f.T === T && f.s === hit.s) { if (sure(pid, T, "leave", "席を立つと CPU に交代します")) stand(pid, "退席ボタン"); } else sit(pid, T, hit.s); }
    else if (hit.i === 4 && (!f || sure(pid, f.T, "resign", "投了すると負けになります"))) resign(pid);
    return;
  }
  if (T.phase !== "play" && T.phase !== "over" && !findSeat(pid) && freeSeat(T) >= 0) { sit(pid, T, freeSeat(T)); return; } // 盤のどこをクリックしても座れる
  if (T.phase !== "play") return msg(pid, T.phase === "over" ? "対局は終わりました。少し待つと次を選べます" : seatIndex(T, pid) < 0 ? "盤の上の「ここに座って遊ぶ」をクリックしてください" : "盤の上の大きいボタンで、遊びたい対戦を選んでください");
  var s = seatIndex(T, pid);
  if (s < 0) return msg(pid, "観戦中です（着席すると対局できます）");
  var G = gameOf(T);
  if (G.turn(T.st) !== s) return msg(pid, "相手の番です");
  if (now() < T.openAt) return; // 相手が指した直後
  if (T.pending && T.pending.pick) { if (hit.t === "hand" && hit.s === s && T.pending.choices[hit.i]) resolvePending(T, hit.i); else msg(pid, "盤の横の黄色いマスから、なる駒をクリックしてください"); return; }
  if (T.pending) return msg(pid, "成る / 成らない を選んでください（/nari /narazu）");
  var r = G.click(T, s, hit) || {};
  if (r.err) msg(pid, r.err, PINK);
  if (r.move !== undefined) { commit(T, r.move); return; }
  if (r.choices) { render(T); askChoice(T, s, r); return; }
  render(T);
}
// ボードゲーム卓への操作なら true（カード側の処理はしない）
function onInteract(pid, x, y, z, eid) {
  if (!READY) return false;
  var found = null, seat = findSeat(pid);
  if (eid != null && MESH_HIT[eid]) found = MESH_HIT[eid];
  if (seat && seat.T.built) { // 座っている人: カーソルが指す点の下にある物を選ぶ
    var ST = seat.T, ch = cursorHit(pid, ST, x == null ? null : [x, y, z]), m = found && found.T === ST && found.hit.t !== "none" ? found.hit : null, g = AIM.choose(ch.h, m, ch.P, m && hitRect(ST, m), 0.6);
    if (g) found = {T: ST, hit: g};
  }
  if (!found && x !== undefined && x !== null) {
    for (var i = 0; i < TABLES.length && !found; i++) { var h = hitAt(TABLES[i], x, y, z); if (h) found = {T: TABLES[i], hit: h}; }
  }
  if (!found && !findSeat(pid) && !nearestTable(pid, CFG.clickReach)) return false; // 卓の近くにいなければ視線判定しない
  if (!found) found = rayHit(pid);
  if (!found) return false;
  // 押しっぱなしの連続発火と、1 回の操作で左右両方のコールバックが来る場合をまとめる（離すまでは最初の 1 回だけ）
  var t = now(), held = lastAct[pid] && t - lastAct[pid] < 220;
  lastAct[pid] = t;
  if (held) return true;
  handleHit(pid, found.T, found.hit);
  return true;
}

// 右側の観戦表示（ボード卓の近くにいる人だけ。離れたら一度消してカード側に返す）
var infoCache = {};
function buildInfo(T, pid) {
  var G = gameOf(T), out = [], s = seatIndex(T, pid);
  out.push({str: `${G ? G.name : "オセロ / 将棋 / チェス"}  卓 ${T.id}\n`, style: {color: YEL, fontWeight: "700", fontSize: "18px"}});
  if (G === OTHELLO && T.st) out = out.concat(G.text(T, s));
  if (T.phase === "play") {
    var ts = G.turn(T.st), left = secsLeft(T.turnEnd), mine = ts === s;
    out.push({str: `${mine ? "あなたの番" : seatName(T, ts) + " の番"}（${G.sideNames[ts]}）${T.seats[ts].cpu ? "" : ` 残り ${left}秒`}\n`, style: {color: mine ? "#ffe03a" : WHITE, fontWeight: "700", fontSize: "16px"}});
  } else out.push({str: (T.phase === "wait" ? `相手待ち: あと ${secsLeft(T.waitUntil)}秒でCPU対戦` : T.phase === "over" ? "終局" : s >= 0 ? "遊びたい対戦を選んでください" : "席が空いています") + "\n", style: {color: "#80e0d4", fontWeight: "700"}});
  [0, 1].forEach((q) => out.push({str: `${sideLabel(T, q)}: ${seatName(T, q)}${q === s ? "（あなた）" : ""}\n`, style: {color: WHITE}}));
  if (s < 0) out.push({str: "観戦中\n", style: {color: "#c3ccd3"}});
  if (G && G !== OTHELLO && T.st) out = out.concat(G.text(T, s));
  if (G === CHESS && T.st && T.book && T.st.ply > 3) out.push({str: `始まり方: ${T.book}\n`, style: {color: ORG}});
  if (G === SHOGI && T.st) for (var ps = 0; ps < 2; ps++) if (T.plans[ps] && T.st.ply > 5 && T.seats[ps] && T.seats[ps].cpu) out.push({str: `CPU（${G.sideNames[ps]}）の戦法: ${SG_PLANS[T.plans[ps].k].name} / ${T.plans[ps].mode}\n`, style: {color: ORG}});
  out.push({str: (s < 0 ? "Z: 座る" : T.phase === "play" ? "赤いボタン: 投了   X: 席を立つ" : "盤の上のボタンをクリック\nX: 席を立つ") + "\n!bg: ヘルプ", style: {color: "#c3ccd3", fontSize: "13px"}});
  return out;
}
function hudTable(pid) { var f = findSeat(pid); return f ? f.T : nearGame(pid) === "bg" ? nearestTable(pid, CFG.viewDist) : null; }
function updateInfo() { playerIds().forEach((pid) => { var T = hudTable(pid); if (!hudBusy(pid)) pushHud(infoCache, pid, T && buildInfo(T, pid), hudFreed); }); }

function checkAway(T, ms) {
  for (var s = 0; s < 2; s++) {
    var seat = T.seats[s];
    if (!seat || seat.cpu) { T.away[s] = 0; continue; }
    var p = ppos(seat.pid);
    if (p && dist2(p, T.center) > CFG.awayDist * CFG.awayDist) { T.away[s] += ms; if (T.away[s] >= CFG.awayGraceMs) { T.away[s] = 0; stand(seat.pid, "卓から離れた"); } } else T.away[s] = 0;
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
    var th = cpuThink(T, G, s), mv = th && th.mv;
    if (!th) return;
    if (mv == null) { finishGame(T, 1 - s, G.sideNames[s] + "に指せる手がありません"); return; }
    commit(T, mv);
    return;
  }
  if (t >= T.turnEnd) {
    T.timeouts[s]++;
    if (T.timeouts[s] >= CFG.maxTimeouts) { finishGame(T, 1 - s, seat.name + " の時間切れ負け"); return; }
    sayT(T, `${seat.name} が時間切れ。CPUが代わりに指します（あと${CFG.maxTimeouts - T.timeouts[s]}回で負け）`, ORG);
    var auto = G.cpu(T.st, s);
    if (auto == null) { finishGame(T, 1 - s, G.sideNames[s] + "に指せる手がありません"); return; }
    commit(T, auto);
  }
}

// ---- 6. コマンド（カード側と重ならない名前。ボードゲームのコマンドなら true） ----
var HELP = [
  "--- ボードゲーム卓（オセロ / 将棋 / チェス）ヘルプ ---", "1. 盤に近づいて Z、または盤の上の「ここに座って遊ぶ」をクリック", "2. 盤の上の大きいボタンで「オセロ / 将棋 / チェス」と「CPU / 友だち」を選ぶ（数字キー 1〜6 でも可）",
  `3. 友だちと対戦は、もう 1 人が反対側の席に座ると始まる（${Math.round(CFG.waitCpuMs / 1000)} 秒来なければ CPU と開始）`,
  "対局: 盤のマスを左クリックか右クリック（スマホはタップ）。赤いボタン=投了、X=席を立つ（対局中はどちらも 2 回押すと決まる）",
  "将棋: 自分の駒 -> 緑のマス（赤は相手の駒を取れるマス、水色は直前の手）。王手を防がない手と打ち歩詰めは指せない。持ち駒は駒台を選んでから打つ。成りは承認=成る/拒否=成らない",
  "チェス: 自分の駒 -> 緑のマス。キャスリングはキングを 2 マス横へ。ポーンが一番奥に着いたら、盤の横に並ぶ駒から選ぶ。同じ局面 3 回・50 手ルール・ステイルメイトは引き分け",
  "コマンド: /bgsit [1|2]  /bgstand  /othello  /shogi  /chess  /cpu  /resign  /nari  /narazu  /bgstats  /bgreset",
];
function command(pid, command) {
  if (!READY) return false;
  var parts = words(command), cmd = (parts[0] || "").toLowerCase(), f = findSeat(pid);
  switch (cmd) {
    case "bg": case "boardgame": for (var i = 0; i < HELP.length; i++) msg(pid, HELP[i], i ? SILV : YEL); return true;
    case "bgsit": {
      var T = nearestTable(pid, 30);
      if (!T) { msg(pid, "近くにボードゲーム卓がありません"); return true; }
      var s = parts[1] === "2" ? 1 : parts[1] === "1" ? 0 : (!T.seats[0] || T.seats[0].cpu ? 0 : 1);
      sit(pid, T, s); return true;
    }
    case "bgstand": case "bgleave": if (f) stand(pid, "退席コマンド"); else msg(pid, "ボードゲーム卓に着席していません"); return true;
    case "othello": case "shogi": case "chess": chooseGame(pid, cmd); if (parts[1] === "cpu") cpuStart(pid); return true;
    case "cpu": cpuStart(pid); return true;
    case "resign": resign(pid); return true;
    case "nari": case "narazu": if (f && f.T.pending && !f.T.pending.pick && f.T.pending.side === f.s) resolvePending(f.T, cmd === "nari" ? 0 : 1); else msg(pid, "成りの選択待ちではありません"); return true;
    case "bgstats":
      msg(pid, "ボードゲーム戦績: 勝ち " + dbGet(pid, "bg_win") + " / 負け " + dbGet(pid, "bg_lose") + " / 引分 " + dbGet(pid, "bg_draw") +
        "（オセロ勝ち " + dbGet(pid, "bg_win_othello") + "、将棋勝ち " + dbGet(pid, "bg_win_shogi") + "、チェス勝ち " + dbGet(pid, "bg_win_chess") + "）  コイン " + dbGet(pid, "coins"), YEL);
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

// ---- 7. カード側から呼ぶ入口 ----
// 着席中の固定カメラ。数秒ごとに送り直す
var CAMAT = {};
function setCamera(pid) {
  var K = CFG.camera, f = findSeat(pid);
  if (!K.enabled || !f) return;
  CAMAT[pid] = now();
  var T = f.T, dz = f.s === 0 ? -1 : 1, c = T.center;
  lockCamera(pid, K, [c[0], T.oy + K.height, c[2] + dz * K.back], [c[0], T.oy + 1, c[2] + dz * K.look]);
}
var standCleanup = [];
function afterStand() {
  while (standCleanup.length) {
    var pid = standCleanup.pop();
    if (findSeat(pid) || !CAMAT[pid]) continue;
    delete CAMAT[pid];
    if (!seatedElse(pid, BG)) freeCamera(pid, CFG.camera.blendMs);
  }
}

var tickAcc = 0, TURN0 = 0;
function tick(ms) {
  if (!READY) { initTables(); if (!READY) return; }
  afterStand();
  tickAcc += ms;
  newBudget();
  for (var i = 0, n0 = ++TURN0; i < TABLES.length; i++) {
    var T = TABLES[(i + n0) % TABLES.length]; // CPU の考える量を取り合うので、先に見る卓を順番に替える
    if (!T.built) { if (tickAcc >= 1000) buildTable(T); continue; }
    try { tableTick(T); } catch (e) { apiLog("board table " + T.id, e); }
  }
  for (i = 0; i < TABLES.length; i++) if (TABLES[i].built) drawMenu(TABLES[i]);
  updateMid();
  if (tickAcc >= 1000) {
    for (var q of TABLES) if (q.built) checkAway(q, tickAcc);
    afterStand();
    updateInfo();
    refreshVis(false);
    var ids = api.getPlayerIds();
    for (var it of ids) if (CAMAT[it] && now() - CAMAT[it] > 3000) setCamera(it);
    tickAcc = 0;
  }
}
function uiResponded(pid, id, response) {
  for (var T of TABLES) { if (T.pending && T.pending.req === id && T.pending.pid === pid) { resolvePending(T, response ? 0 : 1); return true; } }
  return false;
}
function protects(x, y, z) {
  for (var q of TABLES) if (inTableArea(q, x, y, z)) return true;
  return false;
}
function leave(pid) {
  if (READY) stand(pid, "ログアウト");
  afterStand();
  delete infoCache[pid]; delete lastAct[pid]; delete VISKEY[pid]; delete CAMAT[pid]; delete MID[pid];
}
function close() {
  for (var id in MESH_HIT) dropMesh(id);
  MESH_HIT = {}; MESH_COUNT = 0;
}

return {
  tick,
  interact: onInteract,
  hover,
  command,
  uiResponded,
  protects,
  leave,
  close,
  standUp(pid, reason) { if (READY && findSeat(pid)) stand(pid, reason || "カード卓へ移動"); },
  buttons: keyButtons,
  button: keyPress,
  isSeated(pid) { return READY && !!findSeat(pid); },
  dist(pid) { var T = nearestTable(pid, CFG.viewDist); return T ? Math.sqrt(dist2(ppos(pid), T.center)) : 1e9; },
  ownsHud(pid) { return !!infoCache[pid]; },
  dirtyHud(pid) { if (infoCache[pid]) infoCache[pid] = "dirty"; delete MID[pid]; },
  meshCount() { return MESH_COUNT; },
  tableCount() { return CFG.boardTables.length; },
  owns(id) { return !!MESH_HIT[id]; },
  cameraHeight() { return CFG.camera.enabled ? CFG.camera.height : 0; },
  _test: {TABLES, games: BOARD_GAMES, plans: SG_PLANS, cfg: CFG, legal: sgLegal, chess: {moves: csMoves, put: csPut, engine: csEngine, book: CS_BOOK, check: csCheck}, blocks() { return B; }}, // tools/sim_test.js 用
};
})();

/* ==== [10.6] ESTATE  モノポリー（2〜6人の不動産ボードゲーム。足りない分は Bot）
 *   名前空間 MONO に閉じ込めてあり、[11] CALLBACKS から MONO.tick などを呼ぶ。
 *   盤は 1 辺 11 マス（角 4 + 辺 9 x 4 = 全 40 マス）、18x18 ブロック。盤のブロックは床と同じ高さ。
 *   操作はすべて盤の上のメッシュ（ボタン・サイコロ・山札・土地）をクリックして行う。
 *   CFG.boardOrigin が null ならホールの南に建てる別館の床に自動で置く。コインはカードと共通（"coins"）。 */
var MONO = (() => {
// ---- 1. 設定 ----
var CFG = {
  // 盤の左下隅（x, z が一番小さい角）のブロック座標 [x, y, z]。盤は x, z とも +0〜+17 に作られる。
  //   y は「床のブロックの高さ」: 盤のブロックがその高さの床と置き換わり、床と同じ面になる（プレイヤーは y+1 に立つ）
  //   null = ホールの南の壁につながる別館の床に自動で置く
  //   例: boardOrigin: [100, 4, 100]（周囲 4 ブロックは空けておく。座席は盤の外側 2〜3 ブロック）
  boardOrigin: null,

  title: "モノポリー",
  turnTimeMs: 45000,     // サイコロ前・行動後の持ち時間
  actExtendMs: 20000,    // 盤の上のボタンや土地を押すたびに、残り時間を最低この長さまで延ばす
  drawTimeMs: 8000,      // カードの山札を引くまで / 読み終わるまでの時間（過ぎたら自動で進む）
  inspectMs: 7000,       // 土地をクリックしたとき、権利書カードを出しておく時間
  buyTimeMs: 25000,      // 購入するかどうか
  debtTimeMs: 45000,     // 支払いが足りないとき、売却・抵当で資金を作る時間
  tradeTimeMs: 30000,    // 交渉の返事を待つ時間
  maxTimeouts: 3,        // 時間切れがこの回数に達したら Bot に交代
  botDelayMs: 1000,
  stepMs: 200,           // コマが 1 マス進む時間
  diceMs: 900,           // サイコロを転がす演出の時間
  awayDist: 28,          // 盤の中心からこれ以上離れると離席あつかい
  awayGraceMs: 15000,
  viewDist: 30,          // この距離以内なら観戦の HUD を出す
  restDist: 26,          // この距離以内にだれもいなければ、盤のメッシュを片付けておく
  joinDist: 16,          // 盤の中心からこの距離以内なら Z キーで参加できる
  resultShowMs: 15000,
  maxMeshes: 240,        // モノポリーが使うメッシュの上限（カード側はこの分を差し引く）
  // ↑ 1 人に見えるのは「同じ種類」の近い 100 体まで。家と色の帯は BloxdBlock なので、箱（札・ボタン・コマ）とは別に数えられる
  jailFine: 50,
  bankHouses: 32, bankHotels: 12,
  reward: {win: 60, play: 10},   // コイン（カードと共通）

  // ホストが変えられるルール [キー, 名前, 値の候補, 初期値]
  ruleOpts: [
    ["startCash", "初期所持金", [1500, 2000, 3000, 5000], 1500], ["goal", "勝利目標（所持金）", [0, 3000, 5000, 10000], 0],
    ["timeLimit", "制限時間（分）", [0, 15, 20, 30], 0], ["goBonus", "スタート通過ボーナス", [200, 300, 400], 200],
    ["players", "合計人数（足りない分は Bot）", [2, 3, 4, 5, 6], 4],
  ],

  // 真上寄りの固定カメラ。facing: "cursor" でマウスカーソル（スマホは最後にタップした所）の先を狙える
  // 別館の天井は height に合わせて自動で高くなる
  // look: 注視点を手前にずらす量（下の体力バーに手前の列が隠れないように）
  // 全員が同じ向き（スタートが右下）で見るので、どの席でも文字やボタンの並びは同じ
  // side: 盤と右の情報パネルの両方が画面に入るように、視点を右へずらす量
  camera: {enabled: true, height: 20, back: 3, look: 1.7, side: 1.2, fov: 62, facing: "cursor", blendMs: 700},
  // 名札の文字。unit: 文字 1px がワールドで何ブロックになるか（実機の画面から測った値）、pad: 名札の左右の余白（ブロック）
  // 名札は 1 行しか出せないので、行ごとに別のメッシュに付ける
  // lift / back: 名札がメッシュの位置からどれだけ上・奥に出るか
  text: {unit: 0.0105, pad: 0.3, max: 48, min: 14, lift: 0.82, back: 0.086},
  // マスの幅と奥行き（ブロック）。盤の 1 辺 = 奥行き x 2 + 幅 x 9 = 18
  tileW: 14 / 9, tileD: 2,
  tokenScale: 1.3,

  // プレイヤーの色 [名前, 文字色, メッシュ RGB]
  colors: [["赤", "#ff8080", [230, 60, 60]], ["青", "#8ab6ff", [60, 110, 235]], ["緑", "#69f0ae", [50, 190, 100]], ["黄", "#ffd740", [240, 200, 40]], ["紫", "#ee9bff", [170, 70, 210]], ["橙", "#ffab40", [245, 140, 40]]],
  // コマの形（箱の組み合わせ）[名前, [[幅, 高さ, 奥行き, 下からの高さ], ...]]
  tokens: [
    ["ポーン", [[0.5, 0.3, 0.5, 0], [0.3, 0.3, 0.3, 0.3]]], ["塔", [[0.34, 0.75, 0.34, 0], [0.5, 0.12, 0.5, 0.75]]],
    ["車", [[0.72, 0.22, 0.42, 0], [0.4, 0.2, 0.34, 0.22]]], ["舟", [[0.78, 0.18, 0.36, 0], [0.08, 0.55, 0.08, 0.18]]],
    ["ブロック", [[0.46, 0.46, 0.46, 0], [0.22, 0.22, 0.22, 0.46]]], ["ピン", [[0.6, 0.1, 0.6, 0], [0.2, 0.55, 0.2, 0.1]]],
  ],
  glow: 0.35,
  hlTag: {on: "#006978", sel: "#ad1457", focus: "#e65100"}, // 同じく名札の背景
  // 盤の上の 3D ボタンの色
  btnColors: {go: [60, 175, 90], act: [60, 120, 215], warn: [215, 75, 65], plain: [120, 130, 140], off: [70, 74, 78], cash: [200, 160, 60]},
  hl: {on: [60, 245, 255], sel: [255, 60, 150], focus: [255, 120, 30]}, // 選べる土地 / 選んだ土地 / キーボードで選んでいる物

  blocks: {
    center: ["Lime Wool", "Lime Concrete", "Green Wool", "Grass Block"], ring: ["Black Concrete", "Black Wool", "Block of Coal"],
    g0: ["Brown Concrete", "Brown Wool"], g1: ["Light Blue Concrete", "Light Blue Wool", "Cyan Concrete"],
    g2: ["Pink Concrete", "Pink Wool", "Magenta Concrete"], g3: ["Orange Concrete", "Orange Wool"],
    g4: ["Red Concrete", "Red Wool"], g5: ["Yellow Concrete", "Yellow Wool"], g6: ["Green Concrete", "Green Wool"],
    g7: ["Blue Concrete", "Blue Wool"], slab: ["White Concrete", "White Wool"],
    house: ["Lime Concrete", "Lime Wool", "Green Concrete"], roof: ["Green Concrete", "Green Wool"],
    hotel: ["Red Concrete", "Red Wool"], hotelRoof: ["Brown Concrete", "Brown Wool"],
  },
};

// ---- 2. 盤のデータ（40 マス: 角 4 + 辺 9 x 4） ----
// カラーグループ [名前, 文字色, メッシュ RGB, 家の値段]
var GROUPS = [
  ["茶", "#e0b090", [120, 80, 50], 50], ["水色", "#81d4fa", [120, 200, 240], 50],
  ["ピンク", "#f48fb1", [230, 110, 170], 100], ["オレンジ", "#ffb74d", [245, 150, 50], 100],
  ["赤", PINK, [220, 50, 50], 150], ["黄", "#fff176", [240, 220, 60], 150],
  ["緑", "#81e088", [60, 160, 80], 200], ["紺", "#a5b4ff", [40, 60, 160], 200],
];
function P_(name, g, price, rent) { return {t: "prop", name, g, price, rent}; }
function S_(name) { return {t: "station", name, price: 200}; }
function U_(name) { return {t: "util", name, price: 150}; }
var TILES = [
  {t: "go", name: "スタート"}, P_("さくら通り", 0, 60, [2, 10, 30, 90, 160, 250]), {t: "chest", name: "町内会"},
  P_("もみじ通り", 0, 60, [4, 20, 60, 180, 320, 450]), {t: "tax", name: "所得税", tax: 200}, S_("北駅"),
  P_("みなと町", 1, 100, [6, 30, 90, 270, 400, 550]), {t: "chance", name: "チャンス"},
  P_("かもめ町", 1, 100, [6, 30, 90, 270, 400, 550]), P_("しおかぜ町", 1, 120, [8, 40, 100, 300, 450, 600]),
  {t: "jail", name: "刑務所"}, P_("はなぞの台", 2, 140, [10, 50, 150, 450, 625, 750]), U_("電力会社"),
  P_("すみれ台", 2, 140, [10, 50, 150, 450, 625, 750]), P_("ゆりが丘", 2, 160, [12, 60, 180, 500, 700, 900]), S_("西駅"),
  P_("ひまわり坂", 3, 180, [14, 70, 200, 550, 750, 950]), {t: "chest", name: "町内会"},
  P_("あさひ坂", 3, 180, [14, 70, 200, 550, 750, 950]), P_("たいよう坂", 3, 200, [16, 80, 220, 600, 800, 1000]),
  {t: "park", name: "休憩所"}, P_("ほのお通り", 4, 220, [18, 90, 250, 700, 875, 1050]), {t: "chance", name: "チャンス"},
  P_("べにばな通り", 4, 220, [18, 90, 250, 700, 875, 1050]), P_("れんが通り", 4, 240, [20, 100, 300, 750, 925, 1100]), S_("南駅"),
  P_("こがね町", 5, 260, [22, 110, 330, 800, 975, 1150]), P_("なのはな町", 5, 260, [22, 110, 330, 800, 975, 1150]), U_("水道局"),
  P_("ひかり町", 5, 280, [24, 120, 360, 850, 1025, 1200]), {t: "gojail", name: "逮捕"},
  P_("もりの丘", 6, 300, [26, 130, 390, 900, 1100, 1275]), P_("わかば丘", 6, 300, [26, 130, 390, 900, 1100, 1275]),
  {t: "chest", name: "町内会"}, P_("みどり丘", 6, 320, [28, 150, 450, 1000, 1200, 1400]), S_("東駅"),
  {t: "chance", name: "チャンス"}, P_("せいらん台", 7, 350, [35, 175, 500, 1100, 1300, 1500]),
  {t: "tax", name: "高級品税", tax: 100}, P_("ほしぞら台", 7, 400, [50, 200, 600, 1400, 1700, 2000]),
];
// 盤の大きさ: 角と角のあいだのマス数 SIDE、全マス数 NT、1 辺のブロック数 W
var SIDE = 9, NT = 4 * (SIDE + 1), TW = CFG.tileW, TD = CFG.tileD, W = Math.round(2 * TD + TW * SIDE);
var JAIL = SIDE + 1;
// 盤の札に出す短い名前（4 文字まで。大きい文字で出すため）
var SHORT = ["スタート", "さくら", "町内会", "もみじ", "所得税", "北駅", "みなと", "チャンス", "かもめ", "潮風", "刑務所", "はなぞの", "電力", "すみれ", "ゆり", "西駅", "ひまわり", "町内会", "あさひ", "たいよう",
  "休憩所", "ほのお", "チャンス", "紅花", "れんが", "南駅", "こがね", "菜の花", "水道", "ひかり", "逮捕", "もり", "わかば", "町内会", "みどり", "東駅", "チャンス", "せいらん", "高級税", "ほしぞら"];
function buyable(i) { var t = TILES[i].t; return t === "prop" || t === "station" || t === "util"; }
var BUYABLE = [];
for (var _i = 0; _i < NT; _i++) if (buyable(_i)) BUYABLE.push(_i);
function groupTiles(g) { var out = []; for (var i = 0; i < NT; i++) if (TILES[i].t === "prop" && TILES[i].g === g) out.push(i); return out; }
var TILE_COLOR = {go: [255, 235, 140], jail: [200, 200, 200], park: [170, 225, 255], gojail: [255, 170, 170], chance: [255, 214, 150], chest: [180, 210, 255], tax: [215, 215, 215], station: [235, 235, 235], util: [235, 235, 235], prop: [252, 248, 236]};

// チャンス / 町内会のカード（各 13 枚）。fn(P, done) は処理のあと必ず done() を呼ぶ
var CHANCE = [
  ["スタートへ進む", (P, d) => moveTo(P, 0, d)], ["ほしぞら台へ進む", (P, d) => moveTo(P, NT - 1, d)],
  ["ほのお通りへ進む（スタートを通過したらボーナス）", (P, d) => moveTo(P, 2 * (SIDE + 1) + 1, d)],
  ["いちばん近い駅へ進む（持ち主がいれば通行料 2 倍）", (P, d) => moveTo(P, nextOf(P.pos, "station"), d, {stationX2: true})],
  ["いちばん近い公共会社へ進む（持ち主がいればサイコロの 10 倍）", (P, d) => moveTo(P, nextOf(P.pos, "util"), d, {util10: true})],
  ["3 マス戻る", (P, d) => { moveSteps(P, -3, () => { landOn(P, {}, d); }); }],
  ["刑務所へ行く（スタートは通過しない）", (P, d) => { toJail(P); d(); }],
  ["釈放カード（持っておける）", (P, d) => { P.jailCards++; d(); }], ["銀行から配当金 $50", (P, d) => gain(P, 50, d)],
  ["ローン満期 $150 を受け取る", (P, d) => gain(P, 150, d)],
  ["スピード違反の罰金 $15", (P, d) => pay(P, 15, -1, "罰金", d)],
  ["建物の修理: 家 1 軒 $25 / ホテル 1 軒 $100", (P, d) => pay(P, repairCost(P, 25, 100), -1, "修理費", d)],
  ["町内会長に選ばれた: 全員に $50 ずつ払う", (P, d) => payEach(P, 50, d)],
];
var CHEST = [
  ["スタートへ進む", (P, d) => moveTo(P, 0, d)], ["銀行の計算ミス: $200 を受け取る", (P, d) => gain(P, 200, d)],
  ["医療費 $50 を払う", (P, d) => pay(P, 50, -1, "医療費", d)], ["株を売って $50 を受け取る", (P, d) => gain(P, 50, d)],
  ["釈放カード（持っておける）", (P, d) => { P.jailCards++; d(); }], ["刑務所へ行く（スタートは通過しない）", (P, d) => { toJail(P); d(); }],
  ["誕生日: 全員から $10 ずつもらう", (P, d) => collectEach(P, 10, d)], ["税金の還付 $20 を受け取る", (P, d) => gain(P, 20, d)],
  ["保険の満期 $100 を受け取る", (P, d) => gain(P, 100, d)], ["入院費 $100 を払う", (P, d) => pay(P, 100, -1, "入院費", d)],
  ["学費 $50 を払う", (P, d) => pay(P, 50, -1, "学費", d)], ["道路の修理: 家 1 軒 $40 / ホテル 1 軒 $115", (P, d) => pay(P, repairCost(P, 40, 115), -1, "修理費", d)],
  ["遺産 $100 を相続する", (P, d) => gain(P, 100, d)],
];

// ---- 3. 共通ユーティリティ ----
var msg = tell, ppos = posOf, rnd = rint, S = hudS;
function dist2(a, b) { var dx = a[0] - b[0], dz = a[2] - b[2]; return dx * dx + dz * dz; }
function money(n) { return "$" + n; }

var B = {};

// ---- 4. メッシュ（上限管理・見える人の制御） ----
var MESH_COUNT = 0;
var MESHES = {}; // eid -> true
var VISKEY = {};
function boxOpts(w, h, d, col) { return glowBox(w, h, d, col, CFG.glow); }
var PRIV = {}; // eid -> その人だけに見えるメッシュの持ち主
var SIGN = {}; // eid -> 立っている人にも見せる案内
var HIT = {};  // eid -> 押したときの対象 { t: "btn" / "tile" / "dice" / "deck" / "card", k }
// opt: { block: ブロック名（BloxdBlock で作る）, hit: 押せる対象, prompt: 照準の横の文字, pid: この人だけに見せる }
function mkBox(w, h, d, col, pos, opt) {
  if (MESH_COUNT >= CFG.maxMeshes) return null;
  opt = opt || {};
  var id = opt.block ? newMesh("BloxdBlock", {blockName: opt.block, size: [w, h, d]}) : newMesh("Box", boxOpts(w, h, d, col));
  if (id == null) return null;
  MESH_COUNT++;
  MESHES[id] = true;
  if (opt.pid) PRIV[id] = opt.pid;
  if (opt.sign) SIGN[id] = true;
  movMesh(id, pos[0], pos[1], pos[2], h);
  setAll(id, "canAttack", false);
  if (opt.hit) setHit(id, opt.hit, opt.prompt, opt.tall);
  hideNew(id);
  return id;
}
// 押せるメッシュにする。押せない物（コマ・家など）には付けない
// tall: 背の高い物。狙いを止めないように interactable を付けず、下の面の位置で判定する
function setHit(id, hit, prompt, tall) {
  if (id == null) return;
  var isNew = !HIT[id];
  HIT[id] = hit;
  if (isNew && !tall) setAll(id, "interactable", true);
  setAll(id, "interactionPrompt", prompt || "選ぶ");
}
// 大きさと色を変える
function recolor(id, w, h, d, col) { if (id != null) reshape(id, "Box", boxOpts(w, h, d, col)); }
function delMesh(id) {
  if (id == null || !MESHES[id]) return;
  dropMesh(id);
  delete MESHES[id]; delete TAGKEY[id]; delete PRIV[id]; delete SIGN[id]; delete HIT[id];
  MESH_COUNT = Math.max(0, MESH_COUNT - 1);
}
function movMesh(id, x, y, z, h) { if (id != null) setPos(id, x, meshY(y, h), z); }
var TAGKEY = {};
function setTag(id, content, bg, fit, en) {
  if (id == null) return;
  var o = content ? {content, backgroundColor: bg || "#263238"} : null, k;
  if (o && fit) o.fit = fit;
  if (o && en) o.en = en;
  k = JSON.stringify(o);
  if (TAGKEY[id] === k) return;
  TAGKEY[id] = k;
  setAll(id, "nameTagInfo", o);
}
// 盤の上の点 p に名札が重なって見える、メッシュの置き場所（カメラの位置から逆算する）
function lab(p) {
  var K = CFG.camera, X = CFG.text, t = M.view, k = X.lift / (K.height - 1.02), cx = M.center[0] + t[0] * K.back - t[1] * K.side, cz = M.center[2] + t[1] * K.back + t[0] * K.side;
  return [p[0] + (cx - p[0]) * k + t[0] * X.back, p[1], p[2] + (cz - p[2]) * k + t[1] * X.back];
}
// 1 行の名札を、幅 w（ブロック）に収まるいちばん大きい文字で付ける。parts: S() の配列
function fitTag(id, parts, bg, w, max) {
  var K = CFG.text, n = 0;
  parts.forEach((p) => { p.str = p.str.replace(/\n/g, " "); n += emLen(p.str); });
  var px = fitPx(K, Math.max(1, n), w, max);
  setTag(id, parts.map((p) => ({str: p.str, style: {color: p.style.color, fontWeight: "700", fontSize: px + "px"}})), bg, [K, w, max], parts.en);
}
// 名札だけを出すための小さいメッシュ
function mkText(pos, pid) { return mkBox(0.04, 0.02, 0.04, null, pos, {block: B.slab, pid}); }
// 席の人だけに見せる。立っている人には、参加できる間だけ入口の案内（SIGN）を見せる
// "1": 参加者 / "0": ほかの卓に座っている / "s", "s1": 立っている人（s1 は案内を出す間）
function visOf(pid) { return seatOf(pid) >= 0 ? "1" : seatedElse(pid, MONO) ? "0" : showOthers() ? "1" : M && (M.phase === "idle" || M.phase === "lobby") ? "s1" : "s"; }
function sees(pid, id) { var v = visOf(pid); return SIGN[id] ? v === "s1" : v === "1" && (!PRIV[id] || PRIV[id] === pid); }
function hideNew(id) {
  var ids = api.getPlayerIds();
  setAll(id, "canSee", false);
  for (var q of ids) if (sees(q, id)) setSee(q, id, true);
}
function refreshVis() {
  var ids = api.getPlayerIds();
  for (var pid of ids) {
    var key = visOf(pid), was = VISKEY[pid];
    if (was === key) continue;
    VISKEY[pid] = key;
    for (var id in (was && was[0] === "s" && key[0] === "s" ? SIGN : MESHES)) setSee(pid, id, sees(pid, id));
  }
}

// ---- 5. 盤の形（マスの範囲・向き） ----
var M = null; // 卓（1 つ）
// だれも座っていない間の飾り: 盤のふちを、土地の色の本物のブロックで描く
function paintRing() {
  var on = M.phase === "idle" && !showOthers(), c = M.center;
  if (M.ringOn === on) return;
  M.ringOn = on;
  for (var x = M.ox; x < M.ox + W; x++) for (var z = M.oz; z < M.oz + W; z++) {
    var i = tileAt(x + 0.5, z + 0.5), T = TILES[i];
    if (T && Math.max(Math.abs(x + 0.5 - c[0]), Math.abs(z + 0.5 - c[2])) > W / 2 - TD) setB(x, M.oy, z, !on ? B.ring : T.t === "prop" ? B["g" + T.g] : B.slab);
  }
}
// マス i の範囲 { x0, x1, z0, z1（小数の座標）, cx, cz, inw: 内向き, al: 辺に沿う向き, corner }
function rect(i) {
  var n = SIDE + 1, side = Math.floor(i / n), k = i % n, r;
  var a0 = k === 0 ? W - TD : W - TD - TW * k, a1 = k === 0 ? W : a0 + TW; // 手前の辺（右から左）で見た位置
  if (side === 0) r = [a0, a1, 0, TD];
  else if (side === 1) r = [0, TD, W - a1, W - a0];
  else if (side === 2) r = [W - a1, W - a0, W - TD, W]; else r = [W - TD, W, a0, a1];
  var inw = [[0, 1], [1, 0], [0, -1], [-1, 0]][side], al = [[1, 0], [0, 1], [1, 0], [0, 1]][side];
  return {x0: M.ox + r[0], x1: M.ox + r[1], z0: M.oz + r[2], z1: M.oz + r[3], cx: M.ox + (r[0] + r[1]) / 2, cz: M.oz + (r[2] + r[3]) / 2, inw, al, corner: k === 0};
}
// マスの中の点（a: 辺に沿う方向, d: 内向き方向。中心からのずれ）
function pt(i, a, d) { var R = rect(i); return [R.cx + R.al[0] * a + R.inw[0] * d, M.oy + 1, R.cz + R.al[1] * a + R.inw[1] * d]; }
// 辺に沿う長さ a・内向きの長さ d の箱の [幅, 奥行き]
function along(i, a, d) { return rect(i).al[0] ? [a, d] : [d, a]; }
function tileAt(x, z) { for (var i = 0; i < NT; i++) { var R = rect(i); if (x >= R.x0 && x < R.x1 && z >= R.z0 && z < R.z1) return i; } return -1; }
// コマの置き場所（同じマスに最大 6 個）
function tokenSpot(i, slot, jailed) {
  var a = -0.6 + (slot % 3) * 0.6, k = slot < 3 ? 0 : 1;
  if (i === JAIL && jailed) return pt(i, a, 0.7 - k * 0.4); // 収監中はマスの内側
  return pt(i, a, -TD / 2 + 0.05 - k * 0.5); // 札の文字を隠さないよう、マスの外側のふちに立てる
}
// 盤の中央の置き場所。画面で見て u: 右, v: 手前
function sideOf() { return M.view; }
function at(t, u, v) { return [M.center[0] - t[1] * u + t[0] * v, M.oy + 1.02, M.center[2] + t[0] * u + t[1] * v]; }
function dims(t, u, v) { return t[0] ? [v, u] : [u, v]; }

// ---- 6. 卓の生成と描画 ----
var BC = {};
function setB(x, y, z, name) { putBlock(BC, x, y, z, name); }
function initTable() {
  var o = CFG.boardOrigin;
  if (!o) { o = (monoAnnex() || {}).origin; if (!o) return false; }
  pickBlocks(B, CFG.blocks);
  M = {
    ox: o[0], oy: o[1], oz: o[2], center: [o[0] + W / 2, o[1], o[2] + W / 2],
    seats: [null, null, null, null, null, null], host: null, phase: "idle", rules: defaultRules(),
    built: false, plates: [], plateBase: [], bands: [], vals: [], names: [], statusL: [], dice: [], decks: {}, status: null, houseM: {}, side: {}, sideOk: false,
    view: [0, -1], ui: {mode: "main"}, btnM: [], hl: {}, cardM: null, card: null, inspect: {},
    players: [], turn: 0, own: {}, diceV: [1, 1], doubles: 0, q: [], log: [],
    deadline: 0, botAt: 0, trade: null, debt: null, startAt: 0, endAt: 0, rolled: false, rolling: 0,
  };
  // 座席: 盤の外側（盤のブロックは床と同じ高さなので、立つ高さは oy + 1）
  var y1 = M.oy + 1, c = W / 2;
  M.seatPos = [
    [M.ox + c - 3.5, y1, M.oz - 2.5], [M.ox + c + 3.5, y1, M.oz - 2.5], [M.ox + c + 7.5, y1, M.oz - 2.5], // 右はパネルがあるので、手前に並ぶ
   
    [M.ox + c + 3.5, y1, M.oz + W + 2.5], [M.ox + c - 3.5, y1, M.oz + W + 2.5], [M.ox - 2.5, y1, M.oz + c],
  ];
  return true;
}
function defaultRules() { var r = {}; CFG.ruleOpts.forEach((o) => { r[o[0]] = o[3]; }); return r; }
function buildBoard() {
  var b;
  try { b = api.getBlock(M.ox, M.oy, M.oz); } catch (e) { return; }
  if (b === "Unloaded") return;
  var x, z, y;
  // 盤のまわりとマスの札の下は黒、中央は緑。盤の上は空ける
  for (x = M.ox - 1; x <= M.ox + W; x++) for (z = M.oz - 1; z <= M.oz + W; z++) {
    for (y = M.oy + 1; y <= M.oy + 3; y++) setB(x, y, z, "Air");
    var inner = x >= M.ox + TD && x < M.ox + W - TD && z >= M.oz + TD && z < M.oz + W - TD;
    if (!M.ringOn) setB(x, M.oy, z, inner ? B.center : B.ring); // 作り直しのときは、飾りの色のまま
  }
  // マスの札（名前・値段・持ち主）と、土地のグループの色の帯（内側のふち）
  // 名札はマスの幅いっぱいの 2 行（名前 / 値段か持ち主）。色の帯は内側へ張り出させる
  for (var i = 0; i < NT; i++) {
    var T = TILES[i], sz = plateSize(i), p = pt(i, 0, 0), R = rect(i), side = Math.floor(i / (SIDE + 1));
    var top = side === 2 && !R.corner, low = side === 0 && !R.corner, two = T.t === "chance" ? top || low : T.t !== "chest" && T.t !== "jail" && T.t !== "gojail";
    M.plateBase[i] = TILE_COLOR[T.t];
    M.plates[i] = mkBox(sz[0], 0.05, sz[1], M.plateBase[i], [p[0], p[1] + 0.01, p[2]], {hit: {t: "tile", k: i}, prompt: T.name});
    // 左右の列の端では、上下の列の帯と重ならないように短くする
    var e = side % 2 ? (i % (SIDE + 1) === 1 ? 1 : i % (SIDE + 1) === SIDE ? -1 : 0) * (side === 1 ? 0.2 : -0.2) : 0;
    if (T.t === "prop" || (two && top && T.t !== "chance")) { var bs = along(i, TW - 0.08 - 2 * Math.abs(e), 0.8), bp = pt(i, e, TD / 2); M.bands[i] = mkBox(bs[0], 0.05, bs[1], null, [bp[0], bp[1] + 0.03, bp[2]], {block: T.t === "prop" ? B["g" + T.g] : B.slab}); }
    var txt = (dv) => mkText(lab([p[0] + M.view[0] * dv - (i === 20 ? 0.25 : 0), p[1] + 0.03, p[2] + M.view[1] * dv])); // 20 番の角は、となりの名札とくっつかないように外側へ
    // 名札を付ける物: 上の列は札と帯、下の列の値段は札、ほかは小さいメッシュ
    M.names[i] = top || (low && !two) ? M.plates[i] : txt(!two ? 0 : low ? -0.5 : -0.38);
    M.vals[i] = !two ? null : top ? M.bands[i] || txt(0.45) : low ? M.plates[i] : txt(0.38);
  }
  // 中央: サイコロ 2 個・状況ボード・カードの山札 2 つ
  for (var k = 0; k < 2; k++) M.dice[k] = mkBox(DICE.s, DICE.s, DICE.s, DICE.col, M.center, {hit: {t: "dice"}, prompt: "サイコロ", tall: true});
  M.status = mkBox(STATUS.w, 0.08, STATUS.d, [20, 50, 30], M.center, {hit: {t: "status"}, prompt: CFG.title});
  M.statusL = [mkText(M.center), mkText(M.center)];
  // 立っている人にだけ見せる入口の案内（横から読むので、縦に並べて浮かせる）
  M.sign = [3.2, 1.9].map((y) => mkBox(0.04, 0.02, 0.04, null, [M.center[0], M.oy + y, M.center[2]], {block: B.slab, sign: true}));
  fitTag(M.sign[0], [S(CFG.title, YEL)], "#14324a", 12, 90);
  M.decks.chance = mkBox(1.9, 0.4, 1.3, DECK_COLOR.chance, M.center, {hit: {t: "deck", k: "chance"}, prompt: "チャンスの山札", tall: true});
  M.decks.chest = mkBox(1.9, 0.4, 1.3, DECK_COLOR.chest, M.center, {hit: {t: "deck", k: "chest"}, prompt: "町内会の山札", tall: true});
  M.built = true; M.plateKey = [];
  placeCenter();
  render();
}
// 中央の物の大きさと場所（u: 右, v: 手前。単位はブロック）
var STATUS = {w: 12.6, d: 2, v: -5.6}, DICE = {s: 1.3, u: 1.05, v: 2.1, col: [190, 28, 36]}, DECK = {w: 1.9, d: 1.5, u: 5.6, v: -3.6}, DECK_COLOR = {chance: [240, 140, 40], chest: [70, 130, 225]};
function plateSize(i) { return rect(i).corner ? [TD - 0.08, TD - 0.08] : along(i, TW - 0.08, TD - 0.08); }
// 札の色: キーボードで選択中 > 選べる / 選んだ > ふだんの色
function paintPlate(i) {
  var L = M.plateTag && M.plateTag[i];
  if (L) {
    var hl = M.hl[i] ? CFG.hlTag[M.hl[i]] : null, w = rect(i).corner ? TD - 0.2 : rect(i).al[0] ? TW + 0.2 : TD + 0.05;
    var half = TILES[i].t === "chance" && M.vals[i]; // 幅のせまい列のチャンスは「チャ / ンス」の 2 行にして大きく出す
    fitTag(M.names[i], [S(half ? "チャ" : SHORT[i], WHITE)], hl || "#1b1b1b", w, 46);
    if (M.vals[i]) fitTag(M.vals[i], [hl ? S(L.str, WHITE) : L], hl || L.bg || "#1b1b1b", w, 40);
  }
  var c = M.hl[i] ? CFG.hl[M.hl[i]] : M.plateBase[i], k = c.join();
  if (M.plateNow && M.plateNow[i] === k) return;
  (M.plateNow = M.plateNow || {})[i] = k;
  var sz = plateSize(i);
  recolor(M.plates[i], sz[0], 0.05, sz[1], c);
}
// 中央の物を、今操作する人の向きに合わせて置く
function placeCenter() {
  var t = M.view, k, p, d;
  placeDice();
  d = dims(t, STATUS.w, STATUS.d); p = at(t, 0, STATUS.v);
  recolor(M.status, d[0], 0.08, d[1], [20, 50, 30]); movMesh(M.status, p[0], p[1], p[2], 0.08);
  for (k = 0; k < 2; k++) { p = lab(at(t, 0, STATUS.v - 0.42 + 0.94 * k)); movMesh(M.statusL[k], p[0], p[1] + 0.06, p[2], 0.02); }
  d = dims(t, DECK.w, DECK.d);
  [["chance", -DECK.u], ["chest", DECK.u]].forEach((x) => { p = at(t, x[1], DECK.v); recolor(M.decks[x[0]], d[0], 0.4, d[1], DECK_COLOR[x[0]]); movMesh(M.decks[x[0]], p[0], p[1], p[2], 0.4); });
}
// サイコロは対局中だけ出す（ルール選びと交渉では、ボタンに重なるので隠す）
function diceHidden() { return M.phase !== "play" || M.ui.mode === "trade"; }
function placeDice() {
  var hide = diceHidden();
  if (M.diceHid === hide + "" + M.view) return;
  M.diceHid = hide + "" + M.view;
  for (var k = 0; k < 2; k++) { var p = at(M.view, -DICE.u + 2 * DICE.u * k, DICE.v); movMesh(M.dice[k], p[0], hide ? M.oy - 4 : p[1], p[2], DICE.s); }
}

function ownerOf(i) { var o = M.own[i]; return o ? o.o : -1; }
function render() {
  if (!M.built) return;
  var i, P;
  // 札: 持ち主の色、抵当は灰色。1 行目に名前、2 行目に値段か持ち主・家の数
  for (i = 0; i < NT; i++) {
    var T = TILES[i], o = M.own[i], own = o && o.o >= 0 ? M.players[o.o] : null, val, col = TILE_COLOR[T.t];
    if (own) {
      col = o.m ? [120, 120, 120] : CFG.colors[own.c][2];
      val = S(o.m ? "抵当中" : o.h === 5 ? "ホテル" : o.h ? "家" + o.h : shortName(own), o.m ? "#d5dade" : WHITE);
      val.bg = o.m ? "#4a4f54" : dark(CFG.colors[own.c][2], 0.55); // 持ち主の色
    } else val = S(buyable(i) ? money(T.price) : T.t === "tax" ? "-" + money(T.tax) : T.t === "park" ? "休み" : T.t === "go" ? "+" + money(M.rules.goBonus) : T.t === "chance" ? "ンス" : "", T.t === "chance" ? WHITE : YEL);
    var key = JSON.stringify([col, val]);
    if (M.plateKey[i] !== key) { M.plateBase[i] = col; M.plateKey[i] = key; (M.plateTag = M.plateTag || {})[i] = val; paintPlate(i); }
  }
  // 家・ホテル
  for (i = 0; i < NT; i++) {
    if (TILES[i].t !== "prop") continue;
    var h = M.own[i] && M.own[i].o >= 0 ? M.own[i].h : 0, cur = M.houseM[i];
    if (cur && cur.h === h) continue;
    if (cur) cur.ids.forEach(delMesh);
    var ids = [];
    if (h === 5) {
      var hp = pt(i, 0, 1.12), hd = along(i, 1.1, 0.5), hr = along(i, 1.2, 0.6);
      ids.push(mkBox(hd[0], 0.5, hd[1], null, hp, {block: B.hotel}), mkBox(hr[0], 0.12, hr[1], null, [hp[0], hp[1] + 0.5, hp[2]], {block: B.hotelRoof}));
    } else for (var k = 0; k < h; k++) {
      var p2 = pt(i, -0.54 + k * 0.36, 1.12);
      ids.push(mkBox(0.26, 0.22, 0.26, null, p2, {block: B.house}));
      // メッシュが残り少ないときは屋根を省く
      if (CFG.maxMeshes - MESH_COUNT > 20) ids.push(mkBox(0.32, 0.1, 0.32, null, [p2[0], p2[1] + 0.22, p2[2]], {block: B.roof}));
    }
    M.houseM[i] = {h, ids};
  }
  // コマの名札
  for (var pi = 0; pi < M.players.length; pi++) {
    P = M.players[pi];
    // 名札はコマの色を暗くした地に白い字。ふだんは頭文字だけ、手番の人は大きく名前を出す
    var on = M.phase === "play" && pi === M.turn;
    setTag(P.tag, P.out ? null : [S(on ? shortName(P) : /^Bot\d/.test(P.name) ? "B" + P.name[3] : P.name.slice(0, 2), on ? "#ffe03a" : WHITE, true, on ? "46px" : "38px")], dark(CFG.colors[P.c][2], 0.55));
  }
  renderCenter();
}
function shortName(P) { return /^Bot\d/.test(P.name) ? P.name.slice(0, 4) : P.name.slice(0, /^[\x00-\xff]*$/.test(P.name.slice(0, 5)) ? 5 : 3); }
function renderCenter() {
  if (!M.built) return;
  var cur = M.phase === "play" ? M.players[M.turn] : null, a, b = [];
  if (cur) {
    a = [S(cur.name, CFG.colors[cur.c][1]), S(" の番  ", WHITE), S(guide(), MINT)];
    if (M.rules.timeLimit) b.push("残り " + clock(M.startAt + M.rules.timeLimit * 60000 - now()));
    if (M.rules.goal) b.push("目標 " + money(M.rules.goal));
  } else if (M.phase === "lobby") {
    a = [S(CFG.title, YEL), S(`  参加者 ${humansSeated()} 人`, WHITE)];
    b.push("青い札をクリックでルール変更");
  } else a = [S(CFG.title, YEL), S(M.phase === "over" ? "  ゲーム終了" : "  盤をクリックか Z キーで参加", WHITE)];
  placeDice();
  var h = humansSeated();
  fitTag(M.sign[1], [S("盤をクリックか Z キーで参加", WHITE), S(h ? `（いま ${h} 人）` : "（1 人でも Bot と遊べる）", "#b9d6ea")], "#14324a", 14, 50);
  fitTag(M.statusL[0], a, "#142a1b", STATUS.w, 74);
  if (b.length) fitTag(M.statusL[1], [S(b.join("   "), YEL)], "#142a1b", STATUS.w, 48); else setTag(M.statusL[1], null);
  for (var k = 0; k < 2; k++) { var v = M.rolling > now() ? 1 + rnd(6) : M.diceV[k]; setTag(M.dice[k], diceHidden() ? null : [S(String(v), WHITE, true, "92px")], dark(DICE.col, 1)); }
}
function clock(ms) { ms = Math.max(0, ms); var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

// 今することの短い説明（状況ボードと HUD に出す）
function guide() {
  if (M.trade) return M.players[M.trade.to].name + " の返事を待っています";
  var m = M.ui.mode;
  if (m === "build") return "家を建てる土地をクリック";
  if (m === "sell") return "建物を売る土地をクリック";
  if (m === "mort") return "抵当にする / 戻す土地をクリック";
  if (m === "trade") return "渡す土地・もらう土地をクリック";
  if (m === "opp") return "交渉の相手を選ぶ";
  return {roll: "サイコロを振る", jail: "刑務所から出る方法を選ぶ", buy: "土地を買うか選ぶ", draw: "山札をクリックしてカードを引く", read: "カードを読む", post: "建設・抵当・交渉 / ターン終了", debt: "支払うお金を作る", moving: "移動中"}[M.sub] || "";
}

// コマ
function makeToken(P) {
  var z = CFG.tokenScale, shape = CFG.tokens[P.c][1].map((s) => s.map((v) => v * z)), col = CFG.colors[P.c][2], p = spotOf(P);
  P.tok = []; P.tokOff = [];
  for (var s of shape) { var id = mkBox(s[0], s[1], s[2], col, [p[0], p[1] + s[3], p[2]]); if (id !== null) { P.tok.push(id); P.tokOff.push(s); } }
  P.tag = P.tok.length ? mkText(tagAt(p)) : null; P.at = p.slice();
}
// コマの名札は、コマの外側（盤の黒いふちの上）に出して、マスの文字と重ならないようにする
function tagAt(p) { var x = p[0] - M.center[0], z = p[2] - M.center[2], a = Math.abs(x) > Math.abs(z); return lab([p[0] + (a ? (x > 0 ? 0.5 : -0.85) : 0), M.oy + 1.02, p[2] + (a ? 0 : (z > 0 ? 1 : -1) * 0.62)]); }
function killToken(P) { (P.tok || []).forEach(delMesh); delMesh(P.tag); P.tag = null; P.tok = []; P.tokOff = []; P.anim = null; }
function slotOf(P) {
  var n = 0;
  for (var Q of M.players) { if (Q === P) break; if (!Q.out && Q.pos === P.pos) n++; }
  return n;
}
function spotOf(P) { return tokenSpot(P.pos, slotOf(P), P.jail > 0); }
function placeToken(P, p) {
  P.at = p.slice();
  for (var k = 0; k < P.tok.length; k++) movMesh(P.tok[k], p[0], p[1] + P.tokOff[k][3], p[2], P.tokOff[k][1]);
  if (P.tag) { var q = tagAt(p); movMesh(P.tag, q[0], q[1], q[2], 0.02); }
}
// なめらかに次の位置へ（tick で補間）
function glide(P, dur) { P.anim = {from: P.at.slice(), to: spotOf(P), t0: now(), dur}; }
function animTokens() {
  var t = now();
  for (var P of M.players) {
    if (!P.anim || !P.tok.length) continue;
    var a = P.anim, k = Math.min(1, (t - a.t0) / a.dur), hop = Math.sin(k * Math.PI) * 0.35;
    placeToken(P, [a.from[0] + (a.to[0] - a.from[0]) * k, a.from[1] + (a.to[1] - a.from[1]) * k + hop, a.from[2] + (a.to[2] - a.from[2]) * k]);
    if (k >= 1) { placeToken(P, a.to); P.anim = null; }
  }
}
// 同じマスのコマを並べ直す
function settleTokens() { M.players.forEach((P) => { if (!P.out && P.tok.length && !P.anim) glide(P, 150); }); }

// ---- 7. 座席・参加 ----
function seatOf(pid) {
  if (!M) return -1;
  for (var s = 0; s < 6; s++) if (M.seats[s] && M.seats[s].pid === pid) return s;
  return -1;
}
function playerOf(pid) {
  if (!M || M.phase !== "play") return null;
  for (var q of M.players) if (q.pid === pid && !q.bot) return q;
  return null;
}
function humansSeated() { var n = 0; for (var s = 0; s < 6; s++) if (M.seats[s]) n++; return n; }
function viewers() {
  var ids = api.getPlayerIds(), out = [], d2 = CFG.viewDist * CFG.viewDist;
  for (var q of ids) { var p = ppos(q); if (seatOf(q) >= 0 || (p && dist2(p, M.center) <= d2 && !seatedElse(q, MONO))) out.push(q); }
  return out;
}
// brief: パネルのログに出す短い文（無ければ同じ文）
function say(text, color, brief) {
  M.log.push([brief || text, color || SILV]);
  if (M.log.length > 6) M.log.shift();
  var v = viewers(), minor = [SILV, ASH, ORG, MINT, "#90caf9"].indexOf(color || SILV) >= 0;
  for (var q of v) if (!minor || !M.sideOk || seatOf(q) < 0) msg(q, `[${CFG.title}] ${text}`, color);
}
function near(pid, d) { var p = ppos(pid); return !!(M && M.built && p && dist2(p, M.center) <= d * d); }

function sit(pid) {
  if (!M || !M.built) return msg(pid, "盤の準備中です");
  if (seatOf(pid) >= 0) return msg(pid, "すでに参加しています");
  var free = -1;
  for (var s = 0; s < 6; s++) if (!M.seats[s]) { free = s; break; }
  if (M.phase === "over") return msg(pid, "結果表示中です。少し待ってください");
  if (M.phase === "play") {
    // 試合中は Bot の代わりに入れる
    var bi = -1;
    for (var i = 0; i < M.players.length; i++) if (M.players[i].bot && !M.players[i].out && M.players[i].si < 0) { bi = i; break; }
    if (bi < 0 || free < 0) return msg(pid, "対局中です。観戦してください（空いている Bot 枠がありません）");
    leaveOthers(pid, MONO, "モノポリーへ移動");
    M.seats[free] = {pid, name: pname(pid)};
    var P = M.players[bi];
    P.bot = false; P.pid = pid; P.si = free; P.name = pname(pid); P.timeouts = 0;
    if (M.host === null) M.host = pid;
    if (P === cur()) M.deadline = now() + CFG.turnTimeMs; // 引き継いだ直後に時間切れにならないように
    seatPlayer(pid, free);
    say(`${P.name} が Bot から ${CFG.colors[P.c][0]} のコマを引き継ぎました`, "#80cbc4");
    render();
    return;
  }
  if (free < 0) return msg(pid, "満席です");
  leaveOthers(pid, MONO, "モノポリーへ移動");
  M.seats[free] = {pid, name: pname(pid)};
  if (M.host === null) M.host = pid;
  M.phase = "lobby";
  seatPlayer(pid, free);
  say(`${pname(pid)} が参加しました（${humansSeated()} 人）`, "#80cbc4");
  msg(pid, M.host === pid ? "あなたがホストです。盤の中央の札をクリックしてルールを決め、「ゲーム開始」を押してください" : "ホストの開始を待っています", "#ffee58");
  renderCenter();
}
function seatPlayer(pid, s) { var sp = M.seatPos[s]; setPos(pid, sp[0], sp[1], sp[2]); setCamera(pid); refreshVis(); }
function stand(pid, reason) {
  var s = seatOf(pid); if (s < 0) return;
  var name = M.seats[s].name;
  M.seats[s] = null;
  standCleanup.push(pid);
  if (M.phase === "play") {
    var P = null;
    for (var q of M.players) if (q.pid === pid && !q.bot) P = q;
    if (P) {
      P.bot = true; P.si = -1; P.name = name + "(Bot)";
      say(`${name} が退席（${reason}）。Bot が引き継ぎます`, ORG);
      if (M.trade && (M.trade.to === M.players.indexOf(P))) botAnswerTrade();
      M.botAt = now() + CFG.botDelayMs;
    }
    if (humansSeated() === 0) { say("参加者がいなくなったためゲームを終了しました"); resetGame(); }
  } else {
    say(`${name} が退席しました（${reason}）`);
    if (humansSeated() === 0) resetGame(); // 結果の表示中でも、コマと家を片付けてから待機に戻る
  }
  fixHost();
  render();
}
// ホストが席にいなくなったら、残っている人に引き継ぐ
function fixHost() {
  if (M.host !== null && seatOf(M.host) >= 0) return;
  M.host = null;
  for (var k = 0; k < 6; k++) if (M.seats[k]) { M.host = M.seats[k].pid; msg(M.host, "あなたが新しいホストです", "#ffee58"); break; }
}

// ---- 8. 試合の進行 ----
function startGame(pid) {
  if (M.phase !== "lobby") return msg(pid, "開始できる状態ではありません");
  if (pid !== M.host) return msg(pid, "開始できるのはホストだけです");
  var list = [];
  for (var s = 0; s < 6; s++) if (M.seats[s]) list.push({pid: M.seats[s].pid, name: M.seats[s].name, si: s, bot: false});
  var total = Math.max(list.length, Math.max(2, M.rules.players)), bn = 1;
  while (list.length < total && list.length < 6) list.push({pid: null, name: "Bot" + bn++, si: -1, bot: true});
  shuffle(list);
  M.players.forEach(killToken); // 前の試合のコマが残らないように
  M.players = list.map((x, i) => ({pid: x.pid, name: x.name, si: x.si, bot: x.bot, c: i, cash: M.rules.startCash, pos: 0, jail: 0, jailCards: 0, out: false, outAt: 0, timeouts: 0, tok: [], tokOff: [], at: null, anim: null}));
  M.own = {};
  BUYABLE.forEach((i) => { M.own[i] = {o: -1, h: 0, m: false}; });
  M.bankH = CFG.bankHouses; M.bankHotel = CFG.bankHotels;
  M.q = []; M.trade = null; M.debt = null; M.card = null; M.log = []; M.drafts = {};
  M.piles = {chance: shuffle(CHANCE.slice()), chest: shuffle(CHEST.slice())};
  M.phase = "play"; M.turn = 0; M.startAt = now(); M.tn = M.made = 0;
  // 性格は、みんな違うように配る（人の分は、Bot に代わったときに使う）
  var kinds = shuffle(MIND.map((m, i) => i));
  M.players.forEach((P, i) => { P.mind = kinds[i % kinds.length]; makeToken(P); });
  say("ゲーム開始！ 順番: " + M.players.map((P) => `${P.name}(${CFG.colors[P.c][0]})`).join(" → "), MINT);
  say("ルール: " + rulesText(), ASH);
  M.players.forEach((P) => { if (P.bot) say(`${P.name} の性格: ${MIND[P.mind].n}（${MIND[P.mind].d}）`, "#80cbc4", P.name + " の性格: " + MIND[P.mind].n); });
  beginTurn();
}
function rulesText() { var r = M.rules; return "初期 " + money(r.startCash) + " / 目標 " + (r.goal ? money(r.goal) : "なし") + " / 時間 " + (r.timeLimit ? r.timeLimit + "分" : "なし") + " / スタート +" + money(r.goBonus); }
function cur() { return M.players[M.turn]; }
function live() { return M.players.filter((P) => !P.out); }
function setPhase(ph, ms) { M.sub = ph; M.deadline = now() + (ms || CFG.turnTimeMs); M.botAt = now() + CFG.botDelayMs; }
function beginTurn() {
  var P = cur();
  M.doubles = 0; M.rolled = false;
  M.tn++; M.whim = rnd(MIND.length - 1);
  setPhase(P.jail ? "jail" : "roll");
  if (!P.bot) lowText(P.pid, "あなたの番です", 1500);
  render();
}
function busy() { return M.q.length > 0 || M.rolling > now(); }
function later(ms, fn) { var last = M.q.length ? M.q[M.q.length - 1].at : now(); M.q.push({at: Math.max(last, now()) + ms, fn}); }
function runQueue() {
  while (M.q.length && M.q[0].at <= now()) {
    var it = M.q.shift();
    it.fn();
    if (M.phase !== "play") { M.q = []; return; }
  }
}

// サイコロ
function rollDice(cb) {
  var a = 1 + rnd(6), b = 1 + rnd(6);
  M.rolling = now() + CFG.diceMs; M.diceV = [a, b];
  later(CFG.diceMs, () => { renderCenter(); cb(a, b); });
}
function actRoll() {
  var P = cur();
  if (M.sub !== "roll" || busy()) return;
  M.rolled = true; M.sub = "moving";
  rollDice((a, b) => {
    var dbl = a === b;
    say(`${P.name} のサイコロ: ${a} と ${b}${dbl ? "（ゾロ目）" : ""}`, SILV, `${P.name}  サイコロ ${a} + ${b}${dbl ? "（ゾロ目）" : ""}`);
    if (dbl) {
      M.doubles++;
      if (M.doubles >= 3) { say(P.name + " はゾロ目が 3 回続いたので刑務所へ", PINK); toJail(P); endAction(); return; }
    } else M.doubles = 0; // ゾロ目でなければ、行動のあとは「ターン終了」だけ
    M.lastDice = a + b;
    moveSteps(P, a + b, () => landOn(P, {}, endAction));
  });
}
// 刑務所での行動: k = "roll" / "pay" / "card"
function actJail(k) {
  var P = cur();
  if (M.sub !== "jail" || busy()) return;
  if (k === "pay") {
    if (P.cash < CFG.jailFine) return msg(P.pid, "所持金が足りません");
    P.cash -= CFG.jailFine;
    P.jail = 0; say(`${P.name} は保釈金 ${money(CFG.jailFine)} を払って出所`, "#80cbc4");
    settleTokens(); setPhase("roll"); render(); return;
  }
  if (k === "card") {
    if (!P.jailCards) return msg(P.pid, "釈放カードを持っていません");
    P.jailCards--; P.jail = 0; say(P.name + " は釈放カードを使って出所", "#80cbc4");
    settleTokens(); setPhase("roll"); render(); return;
  }
  M.sub = "moving";
  rollDice((a, b) => {
    say(`${P.name} のサイコロ: ${a} と ${b}`, SILV);
    if (a === b) {
      P.jail = 0; say(P.name + " はゾロ目で出所", "#80cbc4");
      M.rolled = true; M.doubles = 3; // 出所のゾロ目では振り直さない
      M.lastDice = a + b;
      moveSteps(P, a + b, () => landOn(P, {}, endAction));
      return;
    }
    P.jail++;
    if (P.jail > 3) {
      say(`${P.name} は 3 回失敗したので保釈金 ${money(CFG.jailFine)} を払って出所`, ORG);
      pay(P, CFG.jailFine, -1, "保釈金", () => {
        if (P.out) return endAction();
        P.jail = 0; M.rolled = true; M.doubles = 3; M.lastDice = a + b;
        moveSteps(P, a + b, () => landOn(P, {}, endAction));
      });
      return;
    }
    M.rolled = true; M.doubles = 3;
    endAction();
  });
}
// 行動が終わったら: ゾロ目ならもう一度、そうでなければ「ターン終了」待ち
function endAction() {
  if (M.phase !== "play") return;
  var P = cur();
  if (P.out) { nextTurn(); return; }
  if (checkGoal()) return;
  if (M.doubles > 0 && M.doubles < 3 && !P.jail) { setPhase("roll"); render(); return; }
  setPhase("post"); render();
}
function actEnd() { if (M.sub !== "post" || busy()) return; nextTurn(); }
function nextTurn() {
  if (M.phase !== "play") return;
  if (live().length <= 1) { finish(live()[0] || null, "最後の 1 人になりました"); return; }
  if (checkGoal()) return;
  if (M.trade) cancelTrade("ターンが変わったため");
  do { M.turn = (M.turn + 1) % M.players.length; } while (M.players[M.turn].out);
  beginTurn();
}

// 移動
function moveSteps(P, n, done) {
  var dir = n < 0 ? -1 : 1, cnt = Math.abs(n);
  for (var k = 0; k < cnt; k++) later(CFG.stepMs, () => {
    P.pos = (P.pos + dir + NT) % NT;
    if (dir > 0 && P.pos === 0) { gain(P, M.rules.goBonus); say(P.name + " がスタートを通過: +" + money(M.rules.goBonus), MINT); }
    glide(P, CFG.stepMs);
  });
  later(CFG.stepMs + 60, () => { settleTokens(); done(); });
}
function moveTo(P, target, done, opt) {
  var n = (target - P.pos + NT) % NT;
  if (n === 0) n = NT;
  moveSteps(P, n, () => { landOn(P, opt || {}, done); });
}
function nextOf(pos, type) { for (var k = 1; k <= NT; k++) { var i = (pos + k) % NT; if (TILES[i].t === type) return i; } return pos; }
function toJail(P) {
  P.pos = JAIL; P.jail = 1; M.doubles = 3;
  glide(P, 500);
  say(P.name + " は刑務所に入りました", PINK);
}

// 止まったマスの処理
function landOn(P, opt, done) {
  var i = P.pos, T = TILES[i];
  if (buyable(i)) {
    var o = M.own[i];
    if (o.o < 0) {
      if (P.bot && P.cash < T.price && T.t === "prop" && same(i).some((k) => M.own[k].o >= 0 && heldIn(i, M.own[k].o) === same(i).length - 1) && P.cash + spare(M.players.indexOf(P)).reduce((a, k) => a + TILES[k].price / 2, 0) >= T.price) {
        spare(M.players.indexOf(P)).forEach((k) => { if (P.cash < T.price) doMortgage(M.players.indexOf(P), k); });
      }
      if (P.cash >= T.price) { M.offer = i; setPhase("buy", CFG.buyTimeMs); M.buyDone = done; render(); return; }
      say(`${P.name} は ${T.name}（${money(T.price)}）を買うお金がありません`, ASH, `${P.name} は ${T.name} を買えない`);
      return done();
    }
    if (o.o === M.players.indexOf(P)) return done();
    if (o.m) { say(T.name + " は抵当中なので通行料はありません", ASH); return done(); }
    var r = rentOf(i, opt), owner = M.players[o.o];
    say(`${P.name} は ${owner.name} の ${T.name} に止まり、通行料 ${money(r)} を払います`, ORG, `${P.name} → ${owner.name}  通行料 ${money(r)}`);
    return pay(P, r, o.o, "通行料", done);
  }
  if (T.t === "tax") { say(`${P.name} は ${T.name} ${money(T.tax)} を払います`, ORG); return pay(P, T.tax, -1, T.name, done); }
  if (T.t === "chance" || T.t === "chest") {
    // 山札をクリックして引く → カードを読む → 効果（actDraw / actRead）
    M.drawKind = T.t; M.drawDone = done;
    setPhase("draw", CFG.drawTimeMs);
    render(); return;
  }
  if (T.t === "gojail") { toJail(P); return done(); }
  done();
}
function countOwned(pi, type) { var n = 0; BUYABLE.forEach((i) => { if (TILES[i].t === type && M.own[i].o === pi) n++; }); return n; }
function hasGroup(pi, g) { return groupTiles(g).every((i) => M.own[i].o === pi); }
function rentOf(i, opt) {
  var T = TILES[i], o = M.own[i];
  opt = opt || {};
  if (T.t === "station") { var r = 25 * Math.pow(2, countOwned(o.o, "station") - 1); return opt.stationX2 ? r * 2 : r; }
  if (T.t === "util") { var d = M.lastDice || 7; return d * (opt.util10 || countOwned(o.o, "util") === 2 ? 10 : 4); }
  if (o.h > 0) return T.rent[o.h];
  return T.rent[0] * (hasGroup(o.o, T.g) ? 2 : 1);
}

// お金
function gain(P, n, done) { P.cash += n; if (done) done(); }
function repairCost(P, house, hotel) {
  var pi = M.players.indexOf(P), sum = 0;
  BUYABLE.forEach((i) => { var o = M.own[i]; if (o.o === pi) sum += o.h === 5 ? hotel : o.h * house; });
  return sum;
}
function payEach(P, n, done) {
  var others = live().filter((Q) => Q !== P), k = 0;
  (function nx() { if (k >= others.length || P.out) return done(); pay(P, n, M.players.indexOf(others[k++]), "支払い", nx); })();
}
function collectEach(P, n, done) {
  var pi = M.players.indexOf(P);
  live().forEach((Q) => {
    if (Q === P) return;
    // ほかの人の支払いは、足りなければ自動で売却・抵当（それでも足りなければ破産）
    if (Q.cash < n) autoRaise(Q, n);
    if (Q.cash >= n) { Q.cash -= n; P.cash += n; } else bankrupt(Q, pi);
  });
  done();
}
// to: プレイヤー番号 / -1（銀行）
function pay(P, n, to, reason, done) {
  if (n <= 0) return done();
  if (P.cash >= n) { transfer(P, n, to); render(); return done(); }
  if (P !== cur() || P.bot) {
    autoRaise(P, n);
    if (P.cash >= n) { transfer(P, n, to); render(); return done(); }
    bankrupt(P, typeof to === "number" ? to : -1);
    return done();
  }
  // 自分の番の人間: 売却・抵当で資金を作る時間をあげる
  M.debt = {n, to, reason, done};
  setPhase("debt", CFG.debtTimeMs);
  msg(P.pid, `${reason} ${money(n)} が払えません。盤の「建物を売る」「抵当」で資金を作ってから「支払う」を押してください`, PINK);
  render();
}
function transfer(P, n, to) { P.cash -= n; if (typeof to === "number" && M.players[to]) M.players[to].cash += n; }
function actPayDebt(auto) {
  var P = cur(), D = M.debt;
  if (M.sub !== "debt" || !D) return;
  if (auto) autoRaise(P, D.n);
  if (P.cash < D.n) {
    if (auto) { bankrupt(P, typeof D.to === "number" ? D.to : -1); M.debt = null; M.sub = "moving"; return D.done(); }
    msg(P.pid, `まだ ${money(D.n - P.cash)} 足りません`, PINK); return;
  }
  transfer(P, D.n, D.to);
  M.debt = null; M.sub = "moving";
  say(`${P.name} は ${D.reason} ${money(D.n)} を支払いました`, SILV);
  render();
  D.done();
}
function actBankrupt() {
  var P = cur(), D = M.debt;
  if (M.sub !== "debt" || !D) return;
  bankrupt(P, typeof D.to === "number" ? D.to : -1);
  M.debt = null; M.sub = "moving";
  D.done();
}
// 足りない分を自動で作る: 失う通行料がいちばん少ない物から、抵当に入れるか家を売る
function autoRaise(P, need) {
  var pi = M.players.indexOf(P), guard = 0, H = horizon();
  while (P.cash < need && guard++ < 200) {
    var best = -1, bv = 1e9, sell = false;
    BUYABLE.forEach((i) => {
      var T = TILES[i], o = M.own[i], v;
      if (canMortgage(pi, i)) {
        v = (earn(pi, i, 0) * H + T.price * 0.05) / (T.price / 2) + (T.t === "prop" && hasGroup(pi, T.g) ? 3 : 0);
        if (v < bv) { bv = v; best = i; sell = false; }
      }
      if (canSell(pi, i)) {
        var c = GROUPS[T.g][3] / 2;
        v = ((earn(pi, i, o.h) - earn(pi, i, o.h - 1)) * H + c) / c;
        if (v < bv) { bv = v; best = i; sell = true; }
      }
    });
    if (best < 0) break;
    if (sell) doSell(pi, best); else doMortgage(pi, best);
  }
  render();
}
function bankrupt(P, toIdx) {
  if (P.out) return;
  var pi = M.players.indexOf(P), cred = toIdx >= 0 ? M.players[toIdx] : null;
  // 建物は銀行へ（半額）、土地は債権者へ（いなければ銀行へ戻る）
  BUYABLE.forEach((i) => {
    var o = M.own[i];
    if (o.o !== pi) return;
    if (o.h) { if (o.h === 5) M.bankHotel++; else M.bankH += o.h; P.cash += Math.floor((o.h * GROUPS[TILES[i].g][3]) / 2); o.h = 0; }
    if (cred) o.o = toIdx; else { o.o = -1; o.m = false; }
  });
  if (cred) cred.cash += Math.max(0, P.cash);
  P.cash = 0; P.out = true; P.outAt = now();
  killToken(P);
  say(`${P.name} は破産しました${cred ? `（資産は ${cred.name} へ）` : ""}`, "#ff8a80");
  if (M.trade && (M.trade.from === pi || M.trade.to === pi)) cancelTrade("破産のため");
  render();
  if (live().length <= 1) later(300, () => { finish(live()[0] || null, "ほかの全員が破産しました"); });
}

// カードを引く / 読み終わって効果を出す
function actDraw() {
  if (M.sub !== "draw") return;
  var P = cur(), deck = M.piles[M.drawKind], card = deck.shift(), name = M.drawKind === "chance" ? "チャンス" : "町内会";
  deck.push(card);
  M.card = {kind: M.drawKind, name, text: card[0], fn: card[1]};
  say(`${P.name} の${name}カード: ${card[0]}`, M.drawKind === "chance" ? ORG : "#90caf9");
  setPhase("read", CFG.drawTimeMs);
  M.botAt = now() + CFG.botDelayMs * 1.8;
  render();
}
function actRead() {
  if (M.sub !== "read" || !M.card) return;
  var c = M.card, done = M.drawDone;
  M.card = null; M.drawDone = null; M.sub = "moving";
  c.fn(cur(), () => { render(); done(); });
}

// 購入
function actBuy(yes) {
  var P = cur(), i = M.offer;
  if (M.sub !== "buy") return;
  var done = M.buyDone;
  M.offer = null; M.buyDone = null; M.sub = "moving";
  if (yes && P.cash >= TILES[i].price) {
    P.cash -= TILES[i].price;
    M.own[i].o = M.players.indexOf(P);
    say(`${P.name} が ${TILES[i].name} を ${money(TILES[i].price)} で購入しました`, MINT, `${P.name} が ${TILES[i].name} を購入`);
    if (TILES[i].t === "prop" && hasGroup(M.players.indexOf(P), TILES[i].g)) say(`${P.name} が ${GROUPS[TILES[i].g][0]} グループを独占しました（通行料 2 倍・建設できます）`, YEL, `${P.name} が ${GROUPS[TILES[i].g][0]} を独占`);
  } else say(`${P.name} は ${TILES[i].name} を見送りました`, ASH, `${P.name} は ${SHORT[i]} を見送り`);
  render();
  done();
}

// 建設・売却・抵当（pi = プレイヤー番号）
function groupBusy(g) { return groupTiles(g).some((i) => M.own[i].h > 0); }
function canBuild(pi, i) {
  var T = TILES[i], o = M.own[i];
  if (T.t !== "prop" || o.o !== pi || o.h >= 5 || !hasGroup(pi, T.g)) return false;
  var gt = groupTiles(T.g);
  if (gt.some((k) => M.own[k].m)) return false;
  var min = Math.min.apply(null, gt.map((k) => M.own[k].h));
  if (o.h !== min) return false; // 均等に建てる
  if (o.h === 4 ? M.bankHotel <= 0 : M.bankH <= 0) return false;
  return M.players[pi].cash >= GROUPS[T.g][3];
}
function canSell(pi, i) {
  var T = TILES[i], o = M.own[i];
  if (T.t !== "prop" || o.o !== pi || o.h <= 0) return false;
  var max = Math.max.apply(null, groupTiles(T.g).map((k) => M.own[k].h));
  if (o.h !== max) return false;
  return true;
}
function canMortgage(pi, i) { var o = M.own[i]; return o.o === pi && !o.m && !(TILES[i].t === "prop" && groupBusy(TILES[i].g)); }
function unmortCost(i) { return Math.ceil(TILES[i].price * 0.55); }
function canUnmortgage(pi, i) { var o = M.own[i]; return o.o === pi && o.m && M.players[pi].cash >= unmortCost(i); }
function doBuild(pi, i) {
  var o = M.own[i], c = GROUPS[TILES[i].g][3], P = M.players[pi];
  P.cash -= c;
  if (o.h === 4) { M.bankHotel--; M.bankH += 4; } else M.bankH--;
  o.h++;
  say(`${P.name} が ${TILES[i].name} に${o.h === 5 ? "ホテル" : `家（${o.h} 軒目）`}を建てました（${money(c)}）`, MINT, `${P.name} が ${SHORT[i]} に${o.h === 5 ? "ホテル" : `家 ${o.h} 軒目`}`);
}
function doSell(pi, i) {
  var o = M.own[i], c = GROUPS[TILES[i].g][3], P = M.players[pi];
  if (o.h === 5) {
    M.bankHotel++;
    if (M.bankH >= 4) { M.bankH -= 4; o.h = 4; P.cash += Math.floor(c / 2); }
    else { o.h = 0; P.cash += Math.floor((c * 5) / 2); } // 家が足りないときは全部売る
  } else { o.h--; M.bankH++; P.cash += Math.floor(c / 2); }
  say(`${P.name} が ${TILES[i].name} の建物を売りました`, ASH, `${P.name} が ${SHORT[i]} の建物を売却`);
}
function doMortgage(pi, i) { var P = M.players[pi]; M.own[i].m = true; P.cash += TILES[i].price / 2; say(`${P.name} が ${TILES[i].name} を抵当に入れました（+${money(TILES[i].price / 2)}）`, ASH, `${P.name} が ${SHORT[i]} を抵当に`); }
function doUnmortgage(pi, i) { var P = M.players[pi], c = unmortCost(i); M.own[i].m = false; P.cash -= c; say(`${P.name} が ${TILES[i].name} の抵当を解除しました（${money(c)}）`, ASH, `${P.name} が ${SHORT[i]} の抵当を解除`); }
// 管理の操作ができるか（自分の番で、サイコロ前・行動後・支払い中）
function canManage(P) { return P && P === cur() && !busy() && (M.sub === "roll" || M.sub === "post" || M.sub === "debt" || M.sub === "jail"); }

// ---- 9. 交渉（トレード） ----
function draftOf(pid) { return (M.drafts[pid] = M.drafts[pid] || {to: -1, give: {}, get: {}, giveCash: 0, getCash: 0}); }
function tradable(i) { return !(TILES[i].t === "prop" && groupBusy(TILES[i].g)); }
function proposeTrade(P) {
  var pi = M.players.indexOf(P), d = draftOf(P.pid);
  if (!canManage(P) || M.sub === "debt") return msg(P.pid, "交渉できるのは自分の番（サイコロの前か行動の後）です");
  if (M.trade) return msg(P.pid, "返事待ちの提案があります");
  var Q = M.players[d.to];
  if (!Q || Q.out || d.to === pi) return msg(P.pid, "交渉相手を選んでください");
  var give = Object.keys(d.give).map(Number).filter((i) => M.own[i].o === pi && tradable(i)), get = Object.keys(d.get).map(Number).filter((i) => M.own[i].o === d.to && tradable(i));
  if (!give.length && !get.length && !d.giveCash && !d.getCash) return msg(P.pid, "渡すもの・もらうものを選んでください");
  if (d.giveCash > P.cash) return msg(P.pid, "渡す現金が所持金より多いです");
  if (d.getCash > Q.cash) return msg(P.pid, Q.name + " の所持金が足りません");
  M.drafts[P.pid] = null;
  openTrade(pi, d.to, give, get, d.giveCash - d.getCash, "");
}
function tradeText(t) {
  var a = t.give.map((i) => TILES[i].name), b = t.get.map((i) => TILES[i].name);
  if (t.giveCash) a.push(money(t.giveCash));
  if (t.getCash) b.push(money(t.getCash));
  return `渡す [${a.join("、") || "なし"}] / もらう [${b.join("、") || "なし"}]`;
}
function tradeBrief(t) {
  var f = (L, c) => L.map((i) => SHORT[i]).concat(c ? [money(c)] : []).join("・"), a = f(t.give, t.giveCash), b = f(t.get, t.getCash);
  return a && b ? `${a} を ${b} と交換` : a ? a + " をあげる" : b + " がほしい";
}
function answerTrade(ok) {
  var t = M.trade; if (!t) return;
  var A = M.players[t.from], Bp = M.players[t.to];
  endTradeWait();
  if (!ok) { say(Bp.name + " が交渉を断りました", ASH); render(); return; }
  // 承諾時にもう一度確かめる
  var valid = t.give.every((i) => M.own[i].o === t.from && tradable(i)) && t.get.every((i) => M.own[i].o === t.to && tradable(i)) && A.cash >= t.giveCash && Bp.cash >= t.getCash;
  if (!valid) { say("状況が変わったため交渉は成立しませんでした", PINK); render(); return; }
  t.give.forEach((i) => { M.own[i].o = t.to; });
  t.get.forEach((i) => { M.own[i].o = t.from; });
  A.cash += t.getCash - t.giveCash; Bp.cash += t.giveCash - t.getCash; M.made++;
  say(`交渉成立: ${A.name} と ${Bp.name}（${tradeText(t)}）`, MINT, `交渉成立: ${A.name} と ${Bp.name}`);
  render();
}
// 返事を待っていた時間は、手番の人の持ち時間から引かない
function endTradeWait() {
  if (!M.trade) return;
  M.deadline = now() + Math.max(CFG.actExtendMs, M.trade.rest); M.botAt = now() + CFG.botDelayMs; M.trade = null;
}
function cancelTrade(why) { if (!M.trade) return; endTradeWait(); say(`交渉は取り消されました（${why}）`, ASH); }
// ---- 10. Bot の考え方と性格、時間切れ ----
// どの Bot も、色をそろえる（独占）ことを一番の目標にし、そろったらすぐに 3 軒目まで家を建てる。そのやり方が性格で違う。
// Bot の性格。1 試合の中では、なるべく違う性格になる
//   keep: 手元に残すお金の倍率 / push: 家を建てるのに要るもうけ（小さいほどどんどん建てる） / lend: 土地を抵当に入れてまで建てるか
//   deal: 1 ターンに交渉を持ちかける回数の見込み / margin: 承諾に要る得（動く金額との割合） / give: 余った得を相手にゆずる割合
//   want: 色をそろえることへの熱 / block: 首位の人を勝たせたくない気持ち
var MIND = [
  {n: "堅実", d: "お金を残し、損な話には乗らない", keep: 1.1, push: 0.9, lend: 1, deal: 1.5, margin: 0.12, give: 0.35, want: 1.05, block: 0.3, ask: "お互いに損のない話です", ok: "それなら安心です", no: "割に合いません", back: "これなら受けます"},
  {n: "強気", d: "手持ちを使ってどんどん建てる", keep: 0.45, push: 0.35, lend: 1, deal: 2, margin: 0.08, give: 0.3, want: 1.1, block: 0.1, ask: "すぐ決めてくれ", ok: "よし、乗った", no: "話にならない", back: "この条件ならいい"},
  {n: "商売人", d: "だれとでも何度でも交渉する", keep: 0.8, push: 0.6, lend: 1, deal: 3.5, margin: 0.03, give: 0.5, want: 1.05, block: 0, ask: "いい取引がありますよ", ok: "まいどあり", no: "もう一声ほしいです", back: "では、これでどうです"},
  {n: "収集家", d: "同じ色をそろえるためなら高く払う", keep: 0.7, push: 0.6, lend: 1, deal: 2.5, margin: 0.05, give: 0.6, want: 1.35, block: 0.1, ask: "それを集めているんです", ok: "うれしい取引です", no: "それは手放せません", back: "これなら手放します"},
  {n: "策士", d: "首位をじゃまして追い上げる", keep: 0.9, push: 0.7, lend: 1, deal: 2, margin: 0.08, give: 0.3, want: 1.05, block: 0.9, ask: "首位を止めませんか", ok: "計画どおりです", no: "その手には乗りません", back: "条件を変えましょう"},
  {n: "気まぐれ", d: "ターンごとに考えが変わる", mix: true, ask: "なんとなく、どう", ok: "気分がいいので", no: "今日は気が乗らない", back: "やっぱりこうしよう"},
];
var PLAIN = {keep: 1, push: 1, lend: 0, deal: 0, margin: 0.08, give: 0.4, want: 1, block: 0}; // 人（と、性格を見ないとき）
function mindOf(P) { return !P.bot ? PLAIN : MIND[P.mind].mix ? MIND[M.whim || 0] : MIND[P.mind]; }
function voice(P, k) { return `${P.name}「${MIND[P.mind][k]}」`; }

// 止まりやすさ: 1 ターンにそのマスへ止まる確率。最初に 1 回だけ計算する
var LF = null, GT = [0, 1, 2, 3, 4, 5, 6, 7].map(groupTiles);
function landFreq() {
  if (LF) return LF;
  var p = [], q, i, s, r;
  function hop(t, v) {
    var k = TILES[t].t, u = v / 13;
    if (k === "gojail") { q[JAIL] += v; return; }
    if (k === "chance") { [0, NT - 1, 2 * (SIDE + 1) + 1, nextOf(t, "station"), nextOf(t, "util"), t - 3, JAIL].forEach((x) => { q[x] += u; }); v -= 7 * u; }
    if (k === "chest") { q[0] += u; q[JAIL] += u; v -= 2 * u; }
    q[t] += v;
  }
  for (i = 0; i < NT; i++) p[i] = 1 / NT;
  for (r = 0; r < 14; r++) {
    q = p.map(() => 0);
    for (i = 0; i < NT; i++) for (s = 2; s <= 12; s++) hop((i + s) % NT, (p[i] * (6 - Math.abs(7 - s))) / 36);
    p = q;
  }
  LF = p.map((v) => v * 1.17); // ゾロ目でもう一度進む分
  return LF;
}
// この先、何周ぐらい続くと見るか（人数が少ないほど長引く）
function horizon() { var left = M.rules.timeLimit ? (M.startAt + M.rules.timeLimit * 60000 - now()) / (9000 * live().length) : 99; return Math.max(2, Math.min(60, 84 / Math.max(1, live().length - 1), left)); }
// 持っている物の値打ち（$）: 現金 + 土地の値段 + これから入る通行料
function worth(pi, cash) {
  var f = landFreq(), P = M.players[pi], m = mindOf(P), n = Math.max(1, live().length - 1), H = horizon(), v = cash, inc = 0, st = [], ut = [], purse = cash * 0.8 + 150, rich = n * 2500;
  M.players.forEach((Q, qi) => { if (qi !== pi && !Q.out) rich += Q.cash; });
  BUYABLE.forEach((i) => {
    var o = M.own[i], T = TILES[i];
    if (o.o !== pi) return;
    v += T.price * (o.m ? 0.4 : 1);
    if (T.t === "station") st.push(i); else if (T.t === "util") ut.push(i);
  });
  // 通行料の値打ち。相手の払える額には限りがあるので、多くなるほど伸びは小さくなる
  function gainOf(x) { return rich * (1 - Math.exp((-H * n * x) / rich)); }
  st.forEach((i) => { inc += f[i] * 25 * Math.pow(2, st.length - 1) * (M.own[i].m ? 0.5 : 1); });
  ut.forEach((i) => { inc += f[i] * 7 * (ut.length === 2 ? 10 : 4) * (M.own[i].m ? 0.5 : 1); });
  var half = [];
  // そろっている色から先に、家に使うお金を割り当てる
  for (var g = 7; g >= 0; g--) look(g, false);
  half.forEach((x) => look(x, true));
  function look(g, part) {
    var L = GT[g], mine = 0, free = 0, h = 0, dead = 0, rate = [0, 0, 0, 0, 0, 0], base = 0, k, z, hp = GROUPS[g][3] * L.length;
    for (k = 0; k < L.length; k++) {
      var o = M.own[L[k]], R = TILES[L[k]].rent;
      if (o.o === pi) { mine++; h += o.h / L.length; if (o.m) dead += TILES[L[k]].price * 0.55; else base += f[L[k]] * R[0]; } else if (o.o < 0) free++;
      for (z = 0; z < 6; z++) rate[z] += f[L[k]] * R[z] * (z ? 1 : 2);
    }
    if (!mine) return;
    if (!part && mine < L.length) { half.push(g); return; }
    // q: そろう見込み。lv: 今の家の数。家は、手持ちで届くところまで建てた形で見る（これから入るお金で建てる分は割り引く）
    var need = L.length - mine, q = !need ? 1 : need === 1 ? (free ? 0.4 : 0.24) : free === need ? 0.12 : 0.07, lv = need ? 0 : Math.floor(h);
    var best = need ? rate[0] : rate[lv] + (lv < 5 ? (rate[lv + 1] - rate[lv]) * (h - lv) : 0), top = gainOf(inc + best * m.want), cost = 0;
    for (k = lv + 1; k <= 5; k++) {
      var c = (k - h) * hp + dead, e;
      c += Math.max(0, c - purse) * 0.7;
      e = gainOf(inc + rate[k] * m.want) - c;
      if (c <= purse + 1500 && e > top) { top = e; best = rate[k]; cost = c; }
    }
    v += (need ? 0 : h * hp * 0.5) - cost * q; purse = Math.max(0, purse - cost * q); inc += best * m.want * q + base * (1 - q);
  }
  return v + gainOf(inc);
}
// 勝ちに近い度合い（全員の合計が 1）。skip: { 番号: 値打ち } で、計算済みの値を使う
function power(w) { return Math.pow(Math.max(1, w), 1.5); }
function allWorth() { return M.players.map((P, i) => P.out ? 0 : worth(i, P.cash)); }
function sumPower(W) { return W.reduce((a, w) => a + (w ? power(w) : 0), 0); }
// 交渉のあとの、両者の勝ちに近い度合いの変化 [持ちかけた側, 受ける側]。c: 持ちかけた側が渡す現金（マイナスはもらう）
function tradeGain(t, c, W, sum) {
  var a = t.from, b = t.to, A = M.players[a], Q = M.players[b];
  t.give.forEach((i) => { M.own[i].o = b; }); t.get.forEach((i) => { M.own[i].o = a; });
  var x = power(worth(a, A.cash - c)), y = power(worth(b, Q.cash + c));
  t.give.forEach((i) => { M.own[i].o = a; }); t.get.forEach((i) => { M.own[i].o = b; });
  var pa = power(W[a]), pb = power(W[b]), s2 = sum - pa - pb + x + y;
  return [x / s2 - pa / sum, y / s2 - pb / sum];
}
// 承諾に要る得: 動く金額の割合ぶん。首位の相手が得をするときは、策士ほど多く求める
// m: 性格（持ちかける側は相手の性格を知らないので、ふつうの人だと思って見積もる。だから断られたり、条件を変えて返されたりする）
function needFor(me, other, t, c, W, otherGain, m) {
  m = m || mindOf(M.players[me]);
  var v = Math.abs(c), all = W.reduce((a, b) => a + b, 0), lead = W.every((w, i) => i === other || w <= W[other]);
  t.give.concat(t.get).forEach((i) => { v += TILES[i].price; });
  return (m.margin * v) / all + (lead || live().length === 2 ? m.block : m.block * 0.3) * Math.max(0, otherGain);
}
// 受ける側がちょうど納得する現金を探す（増やすほど受ける側の得）。lo〜hi に無ければ null
function fairCash(t, W, sum, lo, hi, want) {
  if (hi < lo || want(hi) < 0) return null;
  if (want(lo) >= 0) return lo;
  for (var k = 0; k < 9 && hi - lo > 5; k++) { var c = (lo + hi) / 2; if (want(c) >= 0) hi = c; else lo = c; }
  return Math.ceil(hi / 10) * 10;
}
// ---- 相場: 勝ちやすさの計算だけに任せると、色がそろう 1 枚に手持ちのほとんどを出してしまう。定価をもとに、まともな値段の幅を決めておく ----
// 色がそろう土地の割り増しは、その色の土地の値段の合計に対する割合。pay: 払う側の上限（断られるたびに more ずつ、top まで上げる） / sell: 売る側の下限 / ask: 売る側がふっかけてよい上限 / purse: 1 回に出してよい手持ちの割合
var MARKET = {pay: 0.4, sell: 0.2, ask: 0.6, more: 0.06, top: 0.6, purse: 0.5};
function listPrice(i) { return TILES[i].price * (M.own[i].m ? 0.5 : 1); }
function groupPrice(i) { return same(i).reduce((a, k) => a + TILES[k].price, 0); }
// L に入っている土地で、i と同じ色の枚数
function mates(L, i) { return L.filter((k) => same(k) === same(i)).length; }
// 所持金の目標があるルールでは、目標に近いほど土地よりお金が大事
function landLove(P) { var g = M.rules.goal; return g ? clamp(1.6 * (1 - P.cash / g), 0, 1) : 1; }
// pi が L をもらうとき、払ってよい上限（up: 断られた回数。少しずつ上げる）
function payMax(L, pi, up) {
  var P = M.players[pi], k = landLove(P);
  return L.reduce((a, i) => {
    var T = TILES[i], b = listPrice(i), h = heldIn(i, pi) + mates(L, i) - 1;
    if (T.t === "station") return a + b * (1 + 0.12 * h * k);
    if (T.t === "util") return a + b * (1 + 0.2 * h * k);
    if (h + 1 === same(i).length) return a + b + (groupPrice(i) * Math.min(MARKET.top, (MARKET.pay + MARKET.more * Math.min(3, up || 0)) * mindOf(P).want) * k) / mates(L, i);
    return a + b * (h && openGroup(pi, i) ? 1 + 0.3 * k : 1);
  }, 0);
}
// pi が L を to に渡すとき、受け取りたい額。k: 相手の色がそろうときの割り増し
function sellFor(L, pi, to, k) {
  return L.reduce((a, i) => {
    var b = listPrice(i), n = mates(L, i), h = heldIn(i, pi) - n;
    if (TILES[i].t !== "prop") return a + b * (1 + 0.1 * h);
    if (heldIn(i, to) + n === same(i).length) return a + b + (groupPrice(i) * k) / n;
    return a + b * (h ? 1.25 : 1);
  }, 0);
}
// 1 回の交渉で出してよい現金: 手持ちの半分まで。色がそろうなら、家を建てるお金も残す
function purseOf(pi, get) {
  var P = M.players[pi], c = P.cash - reserve(P), i = get.filter((k) => TILES[k].t === "prop" && heldIn(k, pi) + mates(get, k) === same(k).length)[0];
  if (i != null) c -= Math.min(300, GROUPS[TILES[i].g][3] * GT[TILES[i].g].length);
  return Math.max(0, Math.min(P.cash * (MARKET.purse + (mindOf(P).keep < 0.6 ? 0.1 : 0)), c));
}
// 持ちかけた側が渡す現金の、まともな幅 [受ける側の下限, 持ちかけた側の上限]
function band(t, up) {
  return [sellFor(t.get, t.to, t.from, MARKET.sell) - payMax(t.give, t.to), Math.min(purseOf(t.from, t.get), payMax(t.get, t.from, up) - sellFor(t.give, t.from, t.to, MARKET.sell))];
}
// 受ける側（t.to）が、これだけもらえるなら文句なしと思う額
function askMax(t) {
  var m = mindOf(M.players[t.to]);
  return sellFor(t.get, t.to, t.from, MARKET.ask + m.block * 0.3) - payMax(t.give, t.to);
}
// 次のサイコロで払うことになりそうな額（確率 risk を超えて起きる範囲の最大）
function danger(P, risk) {
  var pi = M.players.indexOf(P), L = [], acc_ = 0, k;
  for (k = 2; k <= 12; k++) { var i = (P.pos + k) % NT, o = M.own[i], T = TILES[i]; L.push([T.t === "tax" ? T.tax : o && o.o >= 0 && o.o !== pi && !o.m ? rentOf(i) : 0, (6 - Math.abs(7 - k)) / 36]); }
  L.sort((a, b) => b[0] - a[0]);
  for (k = 0; k < L.length; k++) { acc_ += L[k][1]; if (acc_ > risk) return L[k][0]; }
  return 0;
}
// すぐ現金にできる額（そろっていない土地の抵当）
function spare(pi) { return BUYABLE.filter((i) => canMortgage(pi, i) && !(TILES[i].t === "prop" && hasGroup(pi, TILES[i].g))); }
function reserve(P) { var m = mindOf(P), soft = spare(M.players.indexOf(P)).reduce((a, i) => a + TILES[i].price / 2, 0); return Math.max(60 * m.keep, danger(P, 0.12) * m.keep - soft * 0.6); }
// そろっていて、まだ全部に 3 軒ずつ建っていない色
function halfBuilt(pi) { return GROUPS.map((G, g) => g).filter((g) => hasGroup(pi, g) && GT[g].some((i) => M.own[i].h < 3)); }
// あと 1 枚でそろう色を持っているか
function nearGroup(pi) { return GT.some((L) => heldIn(L[0], pi) === L.length - 1); }
// その色を、まだ自分がそろえられそうか（別々の相手に分かれて持たれていない）
function openGroup(pi, i) { var who = {}; same(i).forEach((k) => { var o = M.own[k].o; if (o >= 0 && o !== pi) who[o] = 1; }); return Object.keys(who).length < 2; }
// マス i の、1 周あたりの通行料の見込み（h: 家の数）
function earn(pi, i, h) {
  var T = TILES[i], n = live().length - 1;
  return landFreq()[i] * n * (T.t === "station" ? 25 * Math.pow(2, countOwned(pi, "station") - 1) : T.t === "util" ? (countOwned(pi, "util") === 2 ? 70 : 28) : h ? T.rent[h] : T.rent[0] * (hasGroup(pi, T.g) ? 2 : 1));
}
// 次に建てるなら一番もうかる土地 { i, v: かけたお金に対する見込みの倍率, h }
function bestBuild(pi) {
  var out = null, H = horizon() * 0.7;
  GROUPS.forEach((G, g) => {
    var L = GT[g].filter((i) => canBuild(pi, i)), v = 0;
    if (!L.length) return;
    var h = M.own[L[0]].h;
    for (var t = h + 1; t <= 5; t++) { var up = 0; GT[g].forEach((i) => { up += earn(pi, i, t) - earn(pi, i, h); }); v = Math.max(v, (up * H) / (G[3] * GT[g].length * (t - h))); }
    // もうすぐ相手が来る所を先に建てる
    L.forEach((i) => {
      var near_ = 0;
      M.players.forEach((Q, qi) => { var d = (i - Q.pos + NT) % NT; if (qi !== pi && !Q.out && d >= 2 && d <= 12) near_ += (6 - Math.abs(7 - d)) / 36; });
      var s = v * (1 + near_) + TILES[i].rent[3] * 1e-4;
      if (!out || s > out.s) out = {i, v, h, s};
    });
  });
  return out;
}
function botManage(P) {
  var pi = M.players.indexOf(P), m = mindOf(P), guard = 0, goal = M.rules.goal, keep, b, c;
  if (goal) {
    // 目標の現金に届くなら、全部売って勝ちに行く。もう少しなら使わずにためる
    if (P.cash + cashable(pi) >= goal) { autoRaise(P, goal); return; }
    if (P.cash > goal * 0.8) return;
  }
  keep = reserve(P);
  // そろった色が抵当に入っていると家を建てられないので、まず解除する
  BUYABLE.filter((i) => M.own[i].o === pi && M.own[i].m && TILES[i].t === "prop" && hasGroup(pi, TILES[i].g)).forEach((i) => {
    var c = unmortCost(i);
    if (P.cash - c < keep * 0.55 && m.lend) spare(pi).forEach((k) => { if (P.cash - c < keep * 0.55) doMortgage(pi, k); });
    if (P.cash - c >= keep * 0.55) doUnmortgage(pi, i);
  });
  while (guard++ < 40 && (b = bestBuild(pi)) && (b.h < 3 || b.v >= m.push)) {
    c = GROUPS[TILES[b.i].g][3];
    // 通行料が大きく上がる 3 軒目までは最優先: 残すお金を減らし、使っていない土地を抵当に入れてでも建てる
    var low = b.h < 3 ? Math.max(100, keep * 0.8) : Math.max(150, keep);
    if (P.cash - c < low && m.lend && b.h < 3) spare(pi).sort((x, y) => earn(pi, x, 0) - earn(pi, y, 0)).forEach((i) => { if (P.cash - c < low) doMortgage(pi, i); });
    if (P.cash - c < low) break;
    doBuild(pi, b.i);
  }
  if (halfBuilt(pi).length) return render(); // 家を建て終わるまでは、ほかの抵当の解除よりも家のためにお金をためる
  // 抵当の解除: そろっている色 → 通行料の見込みが大きい順
  BUYABLE.filter((i) => M.own[i].o === pi && M.own[i].m).map((i) => [i, (TILES[i].t === "prop" && hasGroup(pi, TILES[i].g) ? 100 : 0) + earn(pi, i, 0)])
    .sort((a, z) => z[1] - a[1]).forEach((x) => { if (P.cash - unmortCost(x[0]) > keep + (x[1] >= 100 ? 0 : 200 * m.keep)) doUnmortgage(pi, x[0]); });
  render();
}
// 残すお金を変えた何通りかの建て方を早送りでくらべ、一番勝てる建て方を選ぶ。true: まだ考えている
function botPlan(P) {
  var pi = M.players.indexOf(P), goal = M.rules.goal;
  if (goal && P.cash + cashable(pi) >= goal) { autoRaise(P, goal); return false; }
  simInfo();
  var L, seen = {}, r = simThink("plan" + M.tn + ":" + M.made, () => {
    P.plans = [];
    var Z0 = simNow(), out = [];
    [[1e9, 0, false], [30, 5, true], [120, 5, true], [250, 5, true], [400, 5, true], [600, 5, false], [120, 5, false], [120, 3, true], [250, 4, false]].forEach((x) => {
      var Z = simCopy(Z0), ops = [];
      simBuild(Z, pi, x[0], x[1], x[2], ops);
      var k = JSON.stringify(ops);
      if (seen[k]) return;
      seen[k] = true; P.plans.push(ops); out.push(Z);
    });
    return out;
  });
  if (P.plans.length > 1 && !r) return true;
  M.sim = null;
  if (P.plans.length > 1 && !r.ok) { botManage(P); return false; }
  // 勝つ割合がほとんど同じなら、待たずに建てる。強気な性格ほどたくさん建て、堅実な性格ほどお金を残す
  var b = 0, m = mindOf(P), s = P.plans.map((q, k) => (r ? r.w[k][pi] : 0) + (q.some((o) => o[0] === 2) ? 0.012 : 0) + (0.8 - m.keep) * 0.002 * q.length);
  s.forEach((v, k) => { if (v > s[b]) b = k; });
  P.plans[b].forEach((o) => { (o[0] === 0 ? doMortgage : o[0] === 1 ? doUnmortgage : doBuild)(pi, o[1]); });
  render();
  return false;
}
// 家と土地を全部手放したときに作れる現金
function cashable(pi) { return BUYABLE.reduce((a, i) => { var o = M.own[i]; return o.o !== pi ? a : a + (o.m ? 0 : TILES[i].price / 2) + (o.h ? (o.h * GROUPS[TILES[i].g][3]) / 2 : 0); }, 0); }
function wantBuy(P, i) {
  var pi = M.players.indexOf(P), m = mindOf(P), T = TILES[i], W = allWorth(), sum = sumPower(W), s0 = power(W[pi]) / sum, left = P.cash - T.price;
  // 自分の色がそろう土地と、相手の色がそろうのを止める土地は、必ず買う
  if (T.t === "prop" && M.players.some((Q, k) => !Q.out && heldIn(i, k) === same(i).length - 1)) return true;
  // 家を建てている途中なら、関係ない土地にはお金を使わない
  var hb = halfBuilt(pi);
  if (hb.length && !heldIn(i, pi) && left < GROUPS[hb[0]][3] * GT[hb[0]].length) return false;
  if (T.t === "prop" && openGroup(pi, i) && left >= reserve(P) * 0.4) return true; // まだ独占を狙える色は買っておく
  M.own[i].o = pi;
  var W2 = M.players.map((Q, k) => Q.out ? 0 : worth(k, k === pi ? left : Q.cash)), s1 = power(W2[pi]) / sumPower(W2), short = Math.max(0, reserve(P) - left);
  M.own[i].o = -1;
  return s1 - s0 + 0.01 > (short * 0.5 * m.keep) / W.reduce((a, b) => a + b, 0);
}
// 刑務所: 買える土地が残っているうちは早く出る。相手の家が増えたら、中で待つほうが得
function wantOut(P) {
  var free = BUYABLE.filter((i) => M.own[i].o < 0).length, risk = 0, pi = M.players.indexOf(P);
  for (var k = 2; k <= 12; k++) { var i = (JAIL + k) % NT, o = M.own[i]; if (o && o.o >= 0 && o.o !== pi && !o.m) risk += (rentOf(i) * (6 - Math.abs(7 - k))) / 36; }
  return risk * mindOf(P).keep < 30 + free * 9;
}

// ---- 早送り: 今の盤をまねた小さい盤で、この先を何百回も遊んでみて、勝つ割合をくらべる ----
// Z: own / h / m = マスごとの持ち主・家・抵当、cash / pos / jail / out = 人ごと、bh / bt = 銀行に残る家とホテル
var SIM = null, SEED = 1;
function dieOf() { SEED = (SEED * 48271) % 2147483647; return SEED; }
function simInfo() {
  if (SIM) return SIM;
  var f = landFreq();
  SIM = {k: TILES.map((T) => ({prop: 1, station: 2, util: 3, tax: 4, chance: 5, chest: 6, gojail: 7})[T.t] || 0), st: BUYABLE.filter((i) => TILES[i].t === "station"), ut: BUYABLE.filter((i) => TILES[i].t === "util")};
  // roi[g][家の数]: 次の 1 軒の値打ち（3 軒目までは、3 軒目までの平均）
  SIM.roi = GT.map((L, g) => [0, 1, 2, 3, 4].map((h) => { var a = h < 3 ? 0 : h, b = h < 3 ? 3 : h + 1; return L.reduce((s, i) => s + f[i] * (TILES[i].rent[b] - TILES[i].rent[a]), 0) / (GROUPS[g][3] * L.length * (b - a)); }));
  return SIM;
}
function simNow() {
  var Z = {own: [], h: [], m: [], cash: [], pos: [], jail: [], out: [], bh: M.bankH, bt: M.bankHotel}, i;
  for (i = 0; i < NT; i++) { var o = M.own[i]; Z.own.push(o ? o.o : -2); Z.h.push(o ? o.h : 0); Z.m.push(!!(o && o.m)); }
  M.players.forEach((P) => { Z.cash.push(P.cash); Z.pos.push(P.pos); Z.jail.push(P.jail); Z.out.push(P.out); });
  return Z;
}
function simCopy(Z) { return {own: Z.own.slice(), h: Z.h.slice(), m: Z.m.slice(), cash: Z.cash.slice(), pos: Z.pos.slice(), jail: Z.jail.slice(), out: Z.out.slice(), bh: Z.bh, bt: Z.bt, stay: Z.stay, first: Z.first}; }
function simFull(Z, g, p) { var L = GT[g]; return Z.own[L[0]] === p && Z.own[L[1]] === p && (L.length < 3 || Z.own[L[2]] === p); }
function simCount(Z, L, p) { var n = 0; for (var k = 0; k < L.length; k++) if (Z.own[L[k]] === p) n++; return n; }
function simRent(Z, i, d, x) {
  var o = Z.own[i], T = TILES[i];
  if (SIM.k[i] === 1) return Z.h[i] ? T.rent[Z.h[i]] : T.rent[0] * (simFull(Z, T.g, o) ? 2 : 1);
  if (SIM.k[i] === 2) return 25 * (1 << (simCount(Z, SIM.st, o) - 1)) * (x ? 2 : 1);
  return d * (x || simCount(Z, SIM.ut, o) === 2 ? 10 : 4);
}
// 足りないお金を作る: 使っていない土地の抵当 → 安い色の家 → 残りの抵当
function simRaise(Z, p, need) {
  var k, i, g;
  for (k = 0; k < BUYABLE.length && Z.cash[p] < need; k++) { i = BUYABLE[k]; if (Z.own[i] === p && !Z.m[i] && (SIM.k[i] !== 1 || !simFull(Z, TILES[i].g, p))) { Z.m[i] = true; Z.cash[p] += TILES[i].price / 2; } }
  for (g = 0; g < 8 && Z.cash[p] < need; g++) if (simFull(Z, g, p)) {
    for (;;) {
      i = -1; GT[g].forEach((q) => { if (Z.h[q] && (i < 0 || Z.h[q] > Z.h[i])) i = q; });
      if (i < 0 || Z.cash[p] >= need) break;
      if (Z.h[i] === 5) { Z.bt++; Z.bh -= 4; } else Z.bh++;
      Z.h[i]--; Z.cash[p] += GROUPS[g][3] / 2;
    }
    GT[g].forEach((q) => { if (Z.cash[p] < need && !Z.m[q]) { Z.m[q] = true; Z.cash[p] += TILES[q].price / 2; } });
  }
}
function simPay(Z, p, n, to) {
  if (Z.cash[p] < n) simRaise(Z, p, n);
  if (Z.cash[p] >= n) { Z.cash[p] -= n; if (to >= 0) Z.cash[to] += n; return; }
  if (to >= 0) Z.cash[to] += Z.cash[p];
  Z.cash[p] = 0; Z.out[p] = true;
  for (var k = 0; k < BUYABLE.length; k++) { var i = BUYABLE[k]; if (Z.own[i] === p) { Z.own[i] = to >= 0 ? to : -1; if (to < 0) Z.m[i] = false; } }
}
// p が keep だけ残して家を建てる。top: 何軒目まで / lend: 使っていない土地を抵当に入れるか / ops: したことの記録
function simBuild(Z, p, keep, top, lend, ops) {
  var g, k, i, L, any = false, G = [];
  for (g = 0; g < 8; g++) if (Z.own[GT[g][0]] === p && simFull(Z, g, p)) G.push(g);
  if (!G.length && Z.cash[p] <= keep + 233) return;
  function loan(want) { for (var k = 0; k < BUYABLE.length && Z.cash[p] < want; k++) { var i = BUYABLE[k]; if (Z.own[i] === p && !Z.m[i] && (SIM.k[i] !== 1 || !simFull(Z, TILES[i].g, p))) { Z.m[i] = true; Z.cash[p] += TILES[i].price / 2; if (ops) ops.push([0, i]); } } }
  function free(i) { var c = unmortCost(i); if (Z.cash[p] - c < keep) return false; Z.cash[p] -= c; Z.m[i] = false; if (ops) ops.push([1, i]); return true; }
  for (k = 0; k < G.length; k++) for (L = GT[G[k]], g = 0; g < L.length; g++) if (Z.m[L[g]]) { if (lend) loan(keep + unmortCost(L[g])); free(L[g]); }
  for (var guard = 0; G.length && guard < 60; guard++) {
    var best = -1, bv = 0, bg = 0;
    for (k = 0; k < G.length; k++) {
      L = GT[G[k]]; i = L[L.length - 1];
      if (Z.m[L[0]] || Z.m[L[1]] || Z.m[i]) continue;
      for (g = L.length - 2; g >= 0; g--) if (Z.h[L[g]] < Z.h[i]) i = L[g];
      if (Z.h[i] >= top || (Z.h[i] === 4 ? Z.bt <= 0 : Z.bh <= 0)) continue;
      var v = SIM.roi[G[k]][Z.h[i]];
      if (v > bv) { bv = v; best = i; bg = G[k]; }
    }
    if (best < 0) break;
    var c = GROUPS[bg][3];
    if (lend && Z.h[best] < 3 && Z.cash[p] - c < keep) loan(c + keep);
    if (Z.cash[p] - c < keep) { any = Z.h[best] < 3; break; }
    Z.cash[p] -= c;
    if (Z.h[best] === 4) { Z.bt--; Z.bh += 4; } else Z.bh--;
    Z.h[best]++;
    if (ops) ops.push([2, best]);
  }
  if (!any && Z.cash[p] > keep + 233) for (k = BUYABLE.length - 1; k >= 0; k--) { i = BUYABLE[k]; if (Z.own[i] === p && Z.m[i] && Z.cash[p] - unmortCost(i) >= keep + 200) free(i); }
}
function simLand(Z, p, d, x) {
  var i = Z.pos[p], k = SIM.k[i], T = TILES[i], r, q;
  if (!k) return;
  if (k < 4) {
    q = Z.own[i];
    if (q === -1) { if (Z.cash[p] >= T.price + 20) { Z.cash[p] -= T.price; Z.own[i] = p; } } else if (q !== p && !Z.m[i]) simPay(Z, p, simRent(Z, i, d, x), q);
    return;
  }
  if (k === 4) return simPay(Z, p, T.tax, -1);
  if (k === 7) { Z.pos[p] = JAIL; Z.jail[p] = 1; return; }
  r = dieOf() % 13;
  function go(t, x) { if (t <= Z.pos[p]) Z.cash[p] += M.rules.goBonus; Z.pos[p] = t; simLand(Z, p, d, x); }
  if (k === 5) {
    if (r === 0) return go(0);
    if (r === 1) return go(NT - 1);
    if (r === 2) return go(2 * (SIDE + 1) + 1);
    if (r === 3) return go(nextOf(i, "station"), true);
    if (r === 4) return go(nextOf(i, "util"), true);
    if (r === 5) { Z.pos[p] = i - 3; return simLand(Z, p, d); }
    if (r === 6) { Z.pos[p] = JAIL; Z.jail[p] = 1; return; }
    if (r === 11) return simPay(Z, p, simFix(Z, p, 25, 100), -1);
    r = [0, 50, 150, -15, 0, -50 * (M.players.length - 1)][r - 7];
  } else {
    if (r === 0) return go(0);
    if (r === 5) { Z.pos[p] = JAIL; Z.jail[p] = 1; return; }
    if (r === 11) return simPay(Z, p, simFix(Z, p, 40, 115), -1);
    r = [0, 200, -50, 50, 0, 0, 30, 20, 100, -100, -50, 0, 100][r];
  }
  if (r < 0) simPay(Z, p, -r, -1); else Z.cash[p] += r;
}
// p がどこかの色をあと 1 枚でそろえられるなら、持ち主から相場で買う（早送りの中の交渉）
function simDeal(Z, p) {
  for (var g = 7, L, k, i, q, c; g >= 0; g--) {
    L = GT[g]; i = -1; q = 0;
    for (k = 0; k < L.length; k++) if (Z.own[L[k]] === p) q++; else i = L[k];
    if (q !== L.length - 1 || Z.own[i] < 0) continue;
    c = TILES[i].price + groupPrice(i) * 0.4; q = Z.own[i];
    if (Z.cash[p] < c + 150) continue;
    Z.cash[p] -= c; Z.cash[q] += c; Z.own[i] = p;
    return;
  }
}
function simFix(Z, p, a, b) { var n = 0; for (var k = 0; k < BUYABLE.length; k++) { var i = BUYABLE[k]; if (Z.own[i] === p) n += Z.h[i] === 5 ? b : Z.h[i] * a; } return n; }
function simTurn(Z, p, keep) {
  var a, b, n = 0;
  do {
    a = 1 + dieOf() % 6; b = 1 + dieOf() % 6;
    if (Z.jail[p]) {
      if (a !== b && !Z.stay && Z.bh > 24 && Z.cash[p] > 300 || Z.jail[p] > 3) { simPay(Z, p, CFG.jailFine, -1); if (Z.out[p]) return; Z.jail[p] = 0; } else if (a !== b) { Z.jail[p]++; break; } else { Z.jail[p] = 0; n = 3; }
    } else if (a === b && n === 2) { Z.pos[p] = JAIL; Z.jail[p] = 1; break; }
    Z.pos[p] += a + b;
    if (Z.pos[p] >= NT) { Z.pos[p] -= NT; Z.cash[p] += M.rules.goBonus; }
    simLand(Z, p, a + b);
    if (Z.out[p]) return;
    n++;
  } while (a === b && n < 3 && !Z.jail[p]);
  if (!M.rules.goal || simLiquid(Z, p, M.rules.goal * 0.8) < M.rules.goal * 0.8) simBuild(Z, p, keep, 5, true, null);
}
// 全部売ったときの現金（want に届いたら、そこで数えるのをやめる）
function simLiquid(Z, p, want) {
  var v = Z.cash[p];
  for (var k = 0; k < BUYABLE.length && v < want; k++) { var i = BUYABLE[k]; if (Z.own[i] === p) { if (!Z.m[i]) v += TILES[i].price / 2; if (Z.h[i]) v += (Z.h[i] * GROUPS[TILES[i].g][3]) / 2; } }
  return v;
}
function simWealth(Z, p, inc) {
  var v = Z.cash[p], f = landFreq();
  for (var k = 0; k < BUYABLE.length; k++) { var i = BUYABLE[k]; if (Z.own[i] === p) { v += Z.m[i] ? TILES[i].price / 2 : TILES[i].price; if (Z.h[i]) v += Z.h[i] * GROUPS[TILES[i].g][3]; if (inc && !Z.m[i]) v += inc * f[i] * simRent(Z, i, 7); } }
  return v;
}
// p の次の人から始めて最後まで遊び、pi ごとの勝ちの割合を out に足す
function simPlay(Z, p, out, seed) {
  var n = Z.cash.length, left = simRounds() * n, goal = M.rules.goal, a, k, alive;
  SEED = (seed * 7919 + 17) % 2147483646 + 1;
  if (Z.first) p = (p + n - 1) % n;
  while (left-- > 0) {
    if (goal && !Z.out[p] && simLiquid(Z, p, goal) >= goal) { out[p]++; return; }
    p = (p + 1) % n;
    if (Z.out[p]) continue;
    if (n > 2 && dieOf() % 100 < SIMC.swap) simDeal(Z, p);
    simTurn(Z, p, goal ? 150 : 120); Z.stay = false;
    if (Z.out[p]) { for (alive = -1, a = 0, k = 0; k < n; k++) if (!Z.out[k]) { a++; alive = k; } if (a < 2) { out[alive]++; return; } }
  }
  var w = [], s = 0, lim = M.rules.timeLimit;
  for (k = 0; k < n; k++) { a = Z.out[k] ? 0 : Math.pow(goal ? simLiquid(Z, k, goal) : simWealth(Z, k, lim ? 0 : 20 * n), lim || goal ? 4 : 2); w.push(a); s += a; }
  for (k = 0; k < n; k++) out[k] += w[k] / s;
}
function simRounds() { return M.rules.timeLimit ? Math.max(1, Math.min(SIMC.rounds, Math.round((M.startAt + M.rules.timeLimit * 60000 - now()) / (9000 * live().length)))) : M.rules.goal ? SIMC.goalRounds : SIMC.rounds; }
// rounds: 何周先まで / n: 何回遊ぶか / ms: 1 回に使う時間（ミリ秒） / max: 考える時間の上限 / least: これより少ない回数しか遊べなかったら（サーバーが重いとき）、式だけで決める
// deals: 調べる交渉の数 / gain: 持ちかけるのに要る得 / bear, last: 交渉を受けるときにがまんできる損 [安いとき, 高く買ってくれるときの上乗せ]（last: 相手の色がそろうとき） / cold: 相手も Bot のときに、がまんする損を何倍にするか / swap: 早送りの中で交渉が起きる割合（%）
var SIMC = {rounds: 12, goalRounds: 30, n: 200, ms: 5, max: 1800, least: 40, deals: 12, gain: 0.01, bear: [0.02, 0.04], last: [0.01, 0.05], cold: 0, swap: 10};
// 交渉のあとの盤。c: 持ちかけた側が渡す現金
function simSwap(Z, t, c) {
  Z = simCopy(Z);
  t.give.forEach((i) => { Z.own[i] = t.to; }); t.get.forEach((i) => { Z.own[i] = t.from; });
  Z.cash[t.from] -= c; Z.cash[t.to] += c;
  return Z;
}
// いくつかの盤 L を同じサイコロの目で遊びくらべる。まだ考えている間は null、終わったら [盤ごとの、人ごとの勝つ割合]
function simThink(key, make) {
  var K = M.sim, t0 = Date.now();
  simInfo();
  if (!K || K.key !== key) { K = M.sim = {key, at: t0, n: 0, j: 0, L: make()}; K.w = K.L.map(() => M.players.map(() => 0)); }
  function one() { simPlay(simCopy(K.L[K.j]), M.turn, K.w[K.j], K.n + 1); if (++K.j === K.L.length) { K.j = 0; K.n++; } }
  while (K.n < SIMC.n && Date.now() - t0 < SIMC.ms) one();
  if (K.n < SIMC.n && Date.now() - K.at < SIMC.max) return null;
  while (K.j) one(); // 途中で時間切れなら、全部の盤の回数をそろえて終わる
  return {ok: K.n >= SIMC.least, w: K.w.map((a) => a.map((x) => x / K.n))};
}
// 交渉を持ちかける
function same(i) { var T = TILES[i]; return T.t === "prop" ? GT[T.g] : BUYABLE.filter((k) => TILES[k].t === T.t); }
function heldIn(i, pi) { return same(i).filter((k) => M.own[k].o === pi).length; }
// L の土地をもらうと、pi の色がそろうか
function completes(L, pi) { return L.some((i) => TILES[i].t === "prop" && heldIn(i, pi) + L.filter((k) => same(k) === same(i)).length === same(i).length); }
function dealKey(t) { return `${t.from}>${t.to}:${t.give.join()}/${t.get.join()}`; }
// 相手 qi との交渉の案を作って、調べる仕事を D.jobs に並べる
function planDeals(D, P, qi) {
  var pi = M.players.indexOf(P), Q = M.players[qi], m = mindOf(P), W = D.W, sum = D.sum, wants = [], gives = [], L = [], keep = D.keep;
  BUYABLE.forEach((i) => {
    var o = M.own[i].o;
    if (!tradable(i)) return;
    if (o === qi && heldIn(i, pi)) wants.push([heldIn(i, pi) / same(i).length + TILES[i].price / 4000, i]);
    if (o === pi) gives.push([heldIn(i, qi) / same(i).length - heldIn(i, pi) / same(i).length / 2, i]);
  });
  if (!wants.length && !gives.length) return;
  var top = (A, n) => A.sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);
  wants = top(wants, 4); gives = top(gives, 5);
  var gets = wants.map((i) => [i]), outs = [[]].concat(gives.map((i) => [i]));
  gets.push([]); // 相手がほしがりそうな土地を、現金で売る話
  for (var a = 0; a < wants.length; a++) for (var b = a + 1; b < wants.length; b++) if (same(wants[a])[0] === same(wants[b])[0]) gets.push([wants[a], wants[b]]);
  if (gives.length > 1) outs.push([gives[0], gives[1]]);
  if (gives.length > 2) outs.push([gives[0], gives[2]], [gives[1], gives[2]]);
  gets.forEach((g) => {
    outs.forEach((u) => {
      if (!g.length && !u.some((i) => heldIn(i, qi))) return;
      if (g.length && u.some((i) => TILES[i].t === "prop" && same(i)[0] === same(g[0])[0])) return;
      var t = {from: pi, to: qi, give: u, get: g};
      if (P.no && P.no[dealKey(t)] > M.tn) return; // 断られた話は、少し間をあける
      D.jobs.push(() => { var r = tradeGain(t, 0, W, sum); if (r[0] + r[1] > 0.001) L.push([r[0] + r[1], t]); });
    });
  });
  // 二人の得の合計が大きい案から、相手がちょうど納得する現金を決める（性格に合わせて少し上乗せする）。Bot どうしは控えめな額から始めて、
  // 相手が条件を変えて返すのを待つ。断られた話は、値段を上げてもう一度持っていく（up: 断られた回数）
  D.jobs.push(() => {
    L.sort((x, y) => y[0] - x[0]).slice(0, 4).forEach((x) => {
      D.jobs.push(() => {
        var t = x[1], up = (P.up && P.up[dealKey(t)]) || 0, B = band(t, up), hi = B[1], lo = Math.max(B[0], -purseOf(qi, t.give));
        if (hi < lo) return;
        if (!Q.bot) lo += (hi - lo) * Math.min(0.6, 0.2 + 0.15 * up); // 人には、限度いっぱいの額をいきなり求めない。断られるほどゆずる
        var c = fairCash(t, W, sum, lo, hi, (v) => { var r = tradeGain(t, v, W, sum); return r[1] - needFor(qi, pi, t, v, W, r[0], PLAIN) * (Q.bot ? 0.3 : 1) - x[0] * m.give * 0.3 - up * 0.004; });
        // 計算では納得しそうになくても、相場の範囲なら人には聞いてみる。それより高い値段は付けない
        if (c === null) { if (Q.bot || !completes(t.get, pi)) return; c = hi; }
        c = Math.round(Math.max(lo, Math.min(hi, c)) / 10) * 10;
        var r2 = tradeGain(t, c, W, sum), s = r2[0] - needFor(pi, qi, t, c, W, r2[1]);
        // 自分の色がそろう話を一番に、次に人との話を持っていく
        if (s > 0.001) {
          s *= (completes(t.get, pi) ? 2.5 : completes(t.give, qi) ? 0.6 : 1) * (Q.bot ? 1 : 1.5);
          t.cash = c; D.deals.push({s, t});
          // 気前よくゆずった形も、早送りでくらべる
          c = Math.floor((c + hi) / 20) * 10;
          if (c > t.cash) D.deals.push({s: s * 0.98, t: {from: pi, to: qi, give: t.give, get: t.get, cash: c}});
        }
      });
    });
  });
}
// 自分のターンの最後に、持ちかける話を探す（1 回に 6 ミリ秒まで）
// true: まだ考えている / 持ちかけたところ
function botDeal(P) {
  var pi = M.players.indexOf(P), D = P.think, m = mindOf(P), t0 = Date.now();
  if (!D || D.tn !== M.tn) D = P.think = {tn: M.tn, left: live().length > 2 ? Math.floor(m.deal + (nearGroup(pi) ? 1 : 0) + Math.random()) : 0, jobs: null};
  if (D.left <= 0) return false;
  if (!D.jobs || D.made !== M.made) {
    D.jobs = []; D.deals = []; D.seen = false; D.made = M.made; D.W = allWorth(); D.sum = sumPower(D.W); D.keep = reserve(P);
    // 人には、続けて何度も来ないように、半周あける
    M.players.forEach((Q, i) => { if (i !== pi && !Q.out && (Q.bot || (Q.askAt || 0) <= M.tn)) planDeals(D, P, i); });
  }
  while (D.jobs.length && Date.now() - t0 < 6) D.jobs.shift()();
  if (D.jobs.length) return true;
  // 良さそうな話を早送りで確かめ、自分の勝つ割合が本当に上がる話だけを残す
  if (!D.seen && D.deals.length) {
    D.deals.sort((a, b) => b.s - a.s);
    if (D.cut !== D.made) { D.cut = D.made; D.deals = D.deals.slice(0, SIMC.deals); }
    var R = simThink("deal" + M.tn + ":" + M.made, () => { var Z = simNow(); return [Z].concat(D.deals.map((d) => simSwap(Z, d.t, d.t.cash))); });
    if (!R) return true;
    if (R.ok) D.deals.forEach((d, k) => { d.up = R.w[k + 1][pi] - R.w[0][pi]; d.s = d.up * (R.w[k + 1][d.t.to] >= R.w[0][d.t.to] - 0.02 ? 1 : 0.4); });
    if (R.ok) D.deals = D.deals.filter((d) => d.up > SIMC.gain);
    D.seen = true; // 相手がはっきり損をする話は、断られやすいので後回し
  }
  D.left--;
  D.deals.sort((a, b) => b.s - a.s);
  var d = D.deals.shift(), t = d && d.t, Q = t && M.players[t.to];
  if (!d) { D.left = 0; return false; }
  D.deals = D.deals.filter((x) => x.t.to !== t.to); // 断られたら、次は別の人に
  if (!Q.bot) Q.askAt = M.tn + Math.ceil(live().length / 2);
  var key = dealKey(t), n = (P.up = P.up || {})[key] = (P.up[key] || 0) + 1;
  (P.no = P.no || {})[key] = M.tn + live().length * (n < 4 ? 1 : 8);
  openTrade(t.from, t.to, t.give, t.get, t.cash, "ask");
  return true;
}
// 交渉を始める。c: from が渡す現金（マイナスはもらう）。how: "ask" 持ちかけ / "back" 条件を変えて返す
function openTrade(from, to, give, get, c, how) {
  var P = M.players[from], Q = M.players[to];
  M.trade = {from, to, give, get, giveCash: Math.max(0, c), getCash: Math.max(0, -c), rest: M.deadline - now(), until: now() + CFG.tradeTimeMs, botAt: now() + CFG.botDelayMs * 1.8, back: how === "back"};
  say(`${P.bot && how ? voice(P, how) : P.name} → ${Q.name}: ${tradeText(M.trade)}`, YEL, `${P.bot && how ? voice(P, how) : P.name + " の提案"}\n→ ${Q.name}: ${tradeBrief(M.trade)}`);
  if (!Q.bot) { msg(Q.pid, `${P.name} から交渉の提案です。盤の「承諾する」「断る」を押してください（${Math.round(CFG.tradeTimeMs / 1000)} 秒）`, "#ffee58"); bigText(Q.pid, P.name + " から交渉の提案", 2500); }
  render();
}
// Bot の返事: 得なら承諾、少し足りなければ条件を変えて返し、だめなら理由を言って断る
function botAnswerTrade() {
  var t = M.trade; if (!t) return;
  var A = M.players[t.from], P = M.players[t.to], W = allWorth(), sum = sumPower(W), c = t.giveCash - t.getCash, r = tradeGain(t, c, W, sum), need = needFor(t.to, t.from, t, c, W, r[0]), low = band(t)[0], top = Math.max(low, askMax(t));
  // 相手も Bot なら、相手が受けられる額をこえて求めない（こえると、両方が得をする話までこわれる）
  if (A.bot) top = Math.max(low, Math.min(top, Math.floor(-band({from: t.to, to: t.from, give: t.get, get: t.give})[0] / 10) * 10));
  // 受けたとき・断ったとき・条件を変えたときを早送りでくらべる
  var L = [c, low, (low + top) / 2, top].map((x, k) => k ? Math.ceil(x / 10) * 10 : x).filter((x, k) => !k || (x > c && x <= A.cash)), R = simThink("ans" + M.tn + ":" + t.from + t.to + dealKey(t) + c, () => { var Z = simNow(); return [Z].concat(L.map((x) => simSwap(Z, t, x))); });
  if (!R) return;
  if (R.ok) {
    // 早送りの見積もりには誤差があるので、小さな損なら値段で決める。高く買ってくれるほど、がまんできる損も大きくなる
    var full = completes(t.get, t.from), full2 = completes(t.give, t.to), up = L.map((x, k) => R.w[k + 1][t.to] - R.w[0][t.to]);
    // Bot どうしはきびしめに、首位の相手（勝つ割合が平均の 1.4 倍以上）にもきびしめにする
    var soft = (A.bot ? SIMC.cold : 1) * (R.w[0][t.from] * live().length > 1.4 ? 0.5 : 1);
    var bear = (x) => { var g = clamp((x - low) / Math.max(30, top - low), 0, 2); return soft * (full ? SIMC.last[0] + SIMC.last[1] * g : SIMC.bear[0] + SIMC.bear[1] * g); };
    var ok = (k) => up[k] >= -bear(L[k]) && L[k] >= low - 5 && -L[k] <= purseOf(t.to, t.give);
    if ((!t.get.length && !t.getCash) || ok(0)) { say(voice(P, "ok"), MINT); return answerTrade(true); }
    // いちばん安く納得できる条件にして返す（相手がひどく損をする条件は返さない）。ふつうの土地なら、少なくとも上限の値段は伝える
    if (!t.back && (t.give.length || t.get.length)) for (var k = 1; k < L.length; k++) if ((ok(k) || (k === L.length - 1 && !full && !full2 && t.get.length && L[k] >= low)) && (!A.bot || R.w[k + 1][t.from] > R.w[0][t.from])) { endTradeWait(); return openTrade(t.to, t.from, t.get, t.give, -L[k], "back"); }
    return refuse(c < low);
  }
  // 相場より悪い話には乗らない。相場よりずっと良い話なら、相手の色がそろっても乗る
  if ((!t.get.length && !t.getCash) || (c >= low && t.getCash <= purseOf(t.to, t.give) && (r[1] >= need || (c >= top && t.get.length)))) { say(voice(P, "ok"), MINT); return answerTrade(true); }
  if (!t.back && (t.give.length || t.get.length)) {
    var from = Math.max(c, low, -purseOf(t.to, t.give)), c2 = from > top ? null : fairCash(t, W, sum, from, top, (x) => { var g = tradeGain(t, x, W, sum); return g[1] - needFor(t.to, t.from, t, x, W, g[0]) - 0.001; });
    if (c2 === null && t.get.length && from <= top) c2 = Math.ceil(top / 10) * 10; // ふっかけるのは相場の上限まで
    if (c2 !== null) c2 = Math.ceil(c2 / 10) * 10;
    if (c2 > A.cash) c2 = null;
    // 相手がひどく損をする条件は、返さずに断る
    if (c2 !== null && c2 > c && c2 <= A.cash && P.cash + c2 >= 0 && tradeGain(t, c2, W, sum)[0] > (A.bot ? 0 : -0.03)) { endTradeWait(); return openTrade(t.to, t.from, t.get, t.give, -c2, "back"); }
  }
  refuse(c < low || r[1] < 0);
  function refuse(cheap) {
    say(voice(P, "no") + (completes(t.get, t.from) ? `（${A.name} の色がそろうため）` : cheap ? "（相場に合わないため）" : "（得が少ないため）"), ASH);
    answerTrade(false);
  }
}
function autoAct(P, isBot) {
  switch (M.sub) {
    case "jail":
      var can = P.jailCards || P.cash > CFG.jailFine + 20;
      if (isBot && can) {
        var q = simThink("jail" + M.tn, () => { var Z = simNow(), Y = simCopy(Z); Y.jail[M.turn] = 0; if (!P.jailCards) Y.cash[M.turn] -= CFG.jailFine; Z.stay = Z.first = Y.first = true; return [Z, Y]; });
        if (!q) return;
        can = q.ok ? q.w[1][M.turn] >= q.w[0][M.turn] : wantOut(P);
      }
      return actJail(!can || (!isBot && !P.jailCards) ? "roll" : P.jailCards ? "card" : "pay");
    case "roll": return actRoll(); // 家を建てるのは動き終わってから（先に使うと、止まった所の通行料が払えなくなる）
    case "buy":
      if (!isBot) return actBuy(false);
      var i = M.offer, r = null;
      // 相手の色がそろうのを止める土地と、自分の色がそろう土地は必ず買う。ほかは、買ったときと見送ったときを早送りでくらべる
      if (!M.players.some((Q, k) => !Q.out && heldIn(i, k) === same(i).length - 1)) {
        r = simThink("buy" + M.tn + ":" + i + M.doubles, () => { var Z = simNow(), Y = simCopy(Z); Y.own[i] = M.turn; Y.cash[M.turn] -= TILES[i].price; return [Z, Y]; });
        if (!r) return;
      }
      return actBuy(r && r.ok ? r.w[1][M.turn] > r.w[0][M.turn] - 0.02 : wantBuy(P, i));
    case "draw": return actDraw();
    case "read": return actRead();
    case "post":
      if (isBot) { if (botDeal(P) || botPlan(P)) return; }
      return actEnd();
    case "debt": return actPayDebt(true);
  }
}
function timers() {
  var t = now(), P = cur();
  if (M.trade) {
    var Q = M.players[M.trade.to];
    if (Q.bot && t >= M.trade.botAt) botAnswerTrade();
    else if (t >= M.trade.until) { say(Q.name + " が返事をしなかったので交渉は取り消されました", ASH); endTradeWait(); render(); }
    return;
  }
  if (busy() || M.sub === "moving") return;
  if (P.bot) { if (t >= M.botAt) autoAct(P, true); return; }
  if (t >= M.deadline) {
    if (M.sub === "draw" || M.sub === "read") return autoAct(P, false); // カードは時間切れでも回数に数えない
    P.timeouts++;
    if (P.timeouts >= CFG.maxTimeouts) {
      say(P.name + " は時間切れが続いたので Bot に交代します", ORG);
      var s = P.si; P.bot = true; P.name += "(Bot)";
      if (s >= 0 && M.seats[s] && M.seats[s].pid === P.pid) { M.seats[s] = null; standCleanup.push(P.pid); }
      P.si = -1;
      fixHost();
      if (humansSeated() === 0) { say("参加者がいなくなったためゲームを終了しました"); resetGame(); return; }
    } else msg(P.pid, `時間切れのため自動で進めました（あと ${CFG.maxTimeouts - P.timeouts} 回で Bot に交代）`, ORG);
    autoAct(P, false);
  }
}

// ---- 11. 勝敗 ----
function assets(P) {
  var pi = M.players.indexOf(P), v = P.cash;
  BUYABLE.forEach((i) => {
    var o = M.own[i];
    if (o.o !== pi) return;
    v += o.m ? TILES[i].price / 2 : TILES[i].price;
    if (TILES[i].t === "prop") v += o.h * GROUPS[TILES[i].g][3];
  });
  return v;
}
function checkGoal() {
  if (!M.rules.goal) return false;
  var w = live().filter((P) => P.cash >= M.rules.goal)[0];
  if (w) { finish(w, `所持金が目標の ${money(M.rules.goal)} に達しました`); return true; }
  return false;
}
function finish(winner, reason) {
  if (M.phase !== "play") return;
  M.phase = "over"; M.endAt = now() + CFG.resultShowMs; M.q = []; M.trade = null; M.debt = null; M.card = null;
  // 順位: 生き残りは総資産の多い順、そのあと破産が遅い順
  var order = M.players.slice().sort((a, b) => {
    if (a === winner) return -1;
    if (b === winner) return 1;
    if (a.out !== b.out) return a.out ? 1 : -1;
    if (!a.out) return assets(b) - assets(a);
    return b.outAt - a.outAt;
  });
  say(`ゲーム終了: ${winner ? winner.name + " の勝ち" : "勝者なし"}（${reason}）`, YEL);
  say("順位: " + order.map((P, k) => `${k + 1}位 ${P.name}（資産 ${money(assets(P))}）`).join("  "), YEL);
  order.forEach((P, k) => {
    if (P.bot || !P.pid) return;
    var coin = CFG.reward.play + (k === 0 ? CFG.reward.win : 0);
    dbAdd(P.pid, "mono_play", 1);
    if (k === 0) dbAdd(P.pid, "mono_win", 1);
    var total = dbAdd(P.pid, "coins", coin);
    msg(P.pid, `コイン +${coin}（所持 ${total}）`, YEL);
    bigText(P.pid, k === 0 ? "勝利" : k + 1 + "位", 3000);
    rankAward(P.pid, "board", k, order.length, null);
  });
  M.sub = "over";
  render();
}
function resetGame() {
  M.players.forEach(killToken);
  M.players = []; M.own = {}; M.q = []; M.trade = null; M.debt = null; M.card = null; M.log = [];
  M.phase = humansSeated() ? "lobby" : "idle";
  if (!humansSeated()) { M.host = null; M.rules = defaultRules(); }
  render();
}

// ---- 12. 盤の上の操作（3D ボタン・土地・サイコロ・山札・カード）と HUD ----
// ルールの値の表示（お金は $ 付き、0 は「なし」）
function fmtRule(key, v) {
  if (typeof v === "boolean") return v ? "ON" : "OFF";
  if (v === 0) return "なし";
  if (key === "timeLimit") return v + " 分";
  if (key === "players") return v + " 人";
  return money(v);
}
// 今、盤を操作できる人（いなければ null）
function operator() {
  if (M.phase === "lobby") return M.host;
  if (M.phase !== "play") return null;
  if (M.trade) { var Q = M.players[M.trade.to]; return Q.bot ? null : Q.pid; }
  var P = cur();
  return P.bot || busy() || M.sub === "moving" ? null : P.pid;
}
// 今の状態で出すボタンと、選べる土地。
//   btns: { id, label, c: 色, r: 段（0 が手前）, off: 押せない理由 }   tiles: { マス番号: "on" / "sel" }
function panel() {
  var op = operator(), b = [], tiles = {}, m;
  function add(r, id, label, c, off) { b.push({id, label, c: off ? "off" : c, r, off: off || ""}); }
  var out = {op, btns: b, tiles};
  if (op === null) { M.ui = {mode: "main"}; M.uiKey = ""; return out; }
  // 手番や場面が変わったら最初の画面に戻す
  var key = [op, M.phase, M.turn, M.sub, !!M.trade].join("|");
  if (M.uiKey !== key) { M.uiKey = key; M.ui = {mode: "main"}; M.focus = 0; M.kb = false; }
  m = M.ui.mode;
  if (M.phase === "lobby") {
    add(0, "start", `ゲーム開始\n${Math.max(humansSeated(), M.rules.players)} 人`, "go");
    CFG.ruleOpts.forEach((o, k) => add(k < 3 ? 2 : 1, "rule:" + k, o[1].replace(/（.*|^スタート(?=通過)/g, "") + "\n" + fmtRule(o[0], M.rules[o[0]]), "act"));
    return out;
  }
  if (M.trade) { add(0, "tyes", "承諾する", "go"); add(0, "tno", "断る", "warn"); return out; }
  var P = cur(), pi = M.turn;
  if (m === "build" || m === "sell" || m === "mort") {
    BUYABLE.forEach((i) => { if (modeCan(m, pi, i)) tiles[i] = "on"; });
    add(0, "back", "戻る", "plain");
    return out;
  }
  if (m === "opp") {
    M.players.forEach((Q, qi) => { if (Q !== P && !Q.out) add(1, "opp:" + qi, Q.name + "\n" + money(Q.cash), "act"); });
    add(0, "back", "戻る", "plain");
    return out;
  }
  if (m === "trade") {
    var d = draftOf(P.pid), Q = M.players[d.to];
    BUYABLE.forEach((i) => { var o = M.own[i].o; if ((o === pi || o === d.to) && tradable(i)) tiles[i] = (o === pi ? d.give : d.get)[i] ? "sel" : "on"; });
    add(0, "send", "提案を送る", "go", draftEmpty(d) ? "渡す物かもらう物を選んでください" : "");
    add(0, "clear", "選び直す", "plain"); add(0, "back", "戻る", "plain");
    // 現金: 今の額をボタンにも出す。上限は、渡す人の持っているお金
    [["g", "渡す", d.giveCash, P.cash, 1, "あなた"], ["r", "もらう", d.getCash, Q.cash, 2, Q.name]].forEach((c) => {
      var full = c[2] >= c[3] ? `${c[5]}の所持金は ${money(c[3])} なので、これ以上は増やせません` : "", none = c[2] ? "" : "現金は入っていません";
      [10, 50, 200].forEach((n) => add(c[4], c[0] + "c:" + n, c[1] + "\n+$" + n, "cash", full));
      add(c[4], c[0] + "c:0", "0 に戻す", "plain", none);
    });
    return out;
  }
  if (m === "bk") { add(0, "back", "戻る", "plain"); add(0, "dbk!", "本当に破産する", "warn"); return out; }
  // 最初の画面
  if (M.sub === "roll") add(0, "roll", M.doubles ? "もう一度振る" : "サイコロを振る", "go");
  if (M.sub === "jail") {
    add(0, "jroll", `ゾロ目に挑戦\n${P.jail} 回目`, "go");
    add(0, "jpay", "保釈金を払う\n" + money(CFG.jailFine), "act", P.cash < CFG.jailFine ? "所持金が足りません" : "");
    if (P.jailCards) add(0, "jcard", `釈放カードを使う\n${P.jailCards} 枚`, "act");
  }
  if (M.sub === "buy") { add(0, "buy", "買う\n" + money(TILES[M.offer].price), "go"); add(0, "pass", "見送る", "plain"); }
  if (M.sub === "draw") add(0, "draw", "カードを引く", "go");
  if (M.sub === "read") add(0, "read", "読んだ", "go");
  if (M.sub === "post") add(0, "end", "ターン終了", "go");
  if (M.sub === "debt") { add(0, "dpay", "支払う\n" + money(M.debt.n), "go", P.cash < M.debt.n ? `あと ${money(M.debt.n - P.cash)} 足りません` : ""); add(0, "dauto", "自動で売って払う", "act"); add(0, "dbk", "破産する", "warn"); }
  if (canManage(P)) {
    var any = (f) => BUYABLE.some((i) => f(pi, i));
    if (M.sub !== "debt") add(1, "mode:build", "家を建てる", "act", any(canBuild) ? "" : "建てられる土地がありません（同じ色を全部そろえると建てられます）");
    add(1, "mode:sell", "建物を売る", "act", any(canSell) ? "" : "売れる建物がありません");
    add(1, "mode:mort", "抵当", "act", any((a, i) => modeCan("mort", a, i)) ? "" : "抵当に入れられる土地がありません");
    if (M.sub !== "debt") add(1, "mode:opp", "交渉する", "act");
  }
  return out;
}
function modeCan(m, pi, i) { return m === "build" ? canBuild(pi, i) : m === "sell" ? canSell(pi, i) : canMortgage(pi, i) || canUnmortgage(pi, i); }
function draftEmpty(d) { return !Object.keys(d.give).length && !Object.keys(d.get).length && !d.giveCash && !d.getCash; }
// 矢印キーで選ぶ順番: 土地を選ぶ画面では土地が先
function targets(p) { var t = Object.keys(p.tiles).map((i) => "tile:" + i); return t.concat(p.btns.filter((x) => !x.off).map((x) => x.id)); }
function focusOf(p) { var t = targets(p); return t.length ? t[Math.min(M.focus || 0, t.length - 1)] : null; }

var BTN = {w: 4.3, wide: 6.4, h: 0.06, d: 1.42, gap: 0.14, v0: 5.78, dv: 1.56}; // wide: 1 つだけの段の幅
function drawPanel(force) {
  if (!M.built) return;
  var p = panel(), foc = M.kb ? focusOf(p) : null, i, k;
  if (p.op !== null) {
    var side = sideOf(p.op);
    if (side !== M.view) { M.view = side; placeCenter(); M.cardKey = ""; }
  }
  var key = JSON.stringify([p, foc, M.view, M.phase, M.sub, M.offer, !!M.trade, M.ui.mode, cardContent()]); // 中央のカードの中身（渡す現金など）が変わったときも、すぐ描き直す
  if (key === M.panelKey && !force) return;
  M.panelKey = key; M.panel = p;
  // ボタン（操作する人にだけ見える）
  if (M.btnOp !== p.op) { M.btnM.forEach((x) => delMesh(x.id)); M.btnM = []; M.btnOp = p.op; }
  while (M.btnM.length > p.btns.length) delMesh(M.btnM.pop().id);
  var cnt = {}, seen = {};
  p.btns.forEach((x) => { cnt[x.r] = (cnt[x.r] || 0) + 1; });
  M.zones = [];
  for (k = 0; k < p.btns.length; k++) {
    var x = p.btns[k], n = seen[x.r] = seen[x.r] === undefined ? 0 : seen[x.r] + 1, f = foc === x.id, bw = Math.min(cnt[x.r] === 1 ? BTN.wide : BTN.w, 13.1 / cnt[x.r] - BTN.gap), d = dims(M.view, bw, BTN.d);
    var pos = at(M.view, (n - (cnt[x.r] - 1) / 2) * (bw + BTN.gap), BTN.v0 - x.r * BTN.dv), col = f ? CFG.hl.focus : CFG.btnColors[x.c], text = x.label.split("\n");
    if (f) pos[1] += 0.03;
    if (!M.btnM[k]) M.btnM[k] = {id: mkBox(d[0], BTN.h, d[1], col, pos, {pid: p.op})}; else { movMesh(M.btnM[k].id, pos[0], pos[1], pos[2], BTN.h); recolor(M.btnM[k].id, d[0], BTN.h, d[1], col); }
    setHit(M.btnM[k].id, {t: "btn", k: x.id}, x.off || text.join(" "));
    fitTag(M.btnM[k].id, text.map((s, j) => S((j ? " " : "") + s, x.off ? "#b4bec5" : j ? YEL : WHITE)), f ? "#e65100" : x.off ? "#2b3338" : "#102027", bw, 76);
    M.zones.push({hit: {t: "btn", k: x.id}, a: [pos[0] - d[0] / 2, pos[1], pos[2] - d[1] / 2], b: [pos[0] + d[0] / 2, pos[1] + BTN.h, pos[2] + d[1] / 2]});
  }
  // 選べる土地を光らせる
  M.hl = {};
  for (i in p.tiles) M.hl[i] = foc === "tile:" + i ? "focus" : p.tiles[i];
  for (i = 0; i < NT; i++) paintPlate(i);
  // 引く山札を目立たせる
  ["chance", "chest"].forEach((kind) => {
    var on = M.phase === "play" && M.sub === "draw" && M.drawKind === kind;
    fitTag(M.decks[kind], [S(on ? "クリック" : kind === "chance" ? "チャンス" : "町内会", on ? "#ffee58" : WHITE)], on ? "#b71c1c" : "#263238", on ? 2.4 : 2.2, 50);
  });
  drawCard();
  renderCenter();
}

// 中央のカード（全員に見える）: 買うか選んでいる土地の権利書 / 引いたカード / 交渉の内容
function deedLines(i) {
  var T = TILES[i], o = M.own[i] || {o: -1}, ow = o.o >= 0 ? M.players[o.o] : null, L = [[S(T.name, WHITE)]];
  function row(a, c) { L.push([S(a, c || "#eceff1")]); }
  if (!buyable(i)) { row({go: "通過すると +" + money(M.rules.goBonus), tax: "税金 " + money(T.tax || 0), park: "何も起きない", jail: "見学 / 収監", gojail: "刑務所へ行く", chance: "カードを引く", chest: "カードを引く"}[T.t]); return L; }
  if (T.t === "prop") {
    L[0].push(S("  " + GROUPS[T.g][0], GROUPS[T.g][1]));
    row(`価格 ${money(T.price)}  通行料 ${money(T.rent[0])}`, YEL);
    row("家1〜4  " + T.rent.slice(1, 5).join(" / "));
    row(`ホテル ${money(T.rent[5])}  建設費 ${money(GROUPS[T.g][3])}`);
  } else { row("価格 " + money(T.price), YEL); row(T.t === "station" ? "通行料 25 / 50 / 100 / 200" : "通行料 サイコロの4倍か10倍"); }
  row(`持ち主: ${ow ? ow.name : "なし"}${o.m ? "（抵当中）" : o.h === 5 ? "（ホテル）" : o.h ? `（家 ${o.h}）` : ""}`, ow ? CFG.colors[ow.c][1] : ASH);
  return L;
}
// 長い文を 1 行 n 文字までに分ける（かっこの前で優先して改行）
function wrap(text, n) {
  var out = [];
  text.split(/(?=（)/).forEach((t) => { while (t.length > n + 2) { out.push(t.slice(0, n)); t = t.slice(n); } out.push(t); });
  return out;
}
// カードの説明を行に分ける。英語の人もいるときは、英語の行（en）も付ける
function cardRows(text) {
  var L = tableLang(), en = L ? foldEn(text, 15.5) : [], ja = L === 1 ? en : wrap(text, 15), out = [];
  for (var k = 0; k < Math.max(ja.length, L === 2 ? en.length : 0); k++) { out.push([S(ja[k] || " ", WHITE)]); if (L === 2) out[k].en = [S(en[k] || " ", WHITE)]; }
  return out;
}
function tableLang() { return langsOf(M.seats.filter((x) => x).map((x) => x.pid)); }
function deedCol(i) { return TILES[i].t === "prop" ? GROUPS[TILES[i].g][2] : [150, 160, 170]; }
function cardContent() {
  if (M.phase !== "play") return null;
  if (M.sub === "buy" && buyable(M.offer)) return {k: "deed" + M.offer, col: deedCol(M.offer), lines: deedLines(M.offer)};
  if (M.sub === "read" && M.card) return {k: "card", deck: M.card.kind, hit: true, col: DECK_COLOR[M.card.kind], lines: [[S(M.card.name, M.card.kind === "chance" ? "#ffb74d" : "#90caf9")]].concat(cardRows(M.card.text))};
  var t = M.trade, P = cur();
  if (!t && M.ui.mode === "trade" && !P.bot) { var d = draftOf(P.pid); t = {from: M.turn, to: d.to, give: Object.keys(d.give).map(Number), get: Object.keys(d.get).map(Number), giveCash: d.giveCash, getCash: d.getCash}; }
  if (!t) return null;
  var A = M.players[t.from], Q = M.players[t.to], L = [];
  [[A, t.give, t.giveCash], [Q, t.get, t.getCash]].forEach((x) => {
    L.push([S(x[0].name, CFG.colors[x[0].c][1]), S(" が渡す", WHITE)]);
    L.push([S(x[1].map((i) => SHORT[i]).concat(x[2] ? [money(x[2])] : []).join("・") || "なし", YEL)]);
  });
  return {k: "trade", col: [205, 170, 90], lines: L};
}
var CARD = {w: 9, d: 5.5, v: -1.75, dv: 1.02, rows: 5};
// カード 1 枚分（台紙 + 行ごとの名札）を作る。pid を渡すとその人だけに見える
function mkCard(c, pid) {
  var t = M.view, d = dims(t, CARD.w, CARD.d), p = at(t, 0, CARD.v), o = {pid};
  if (c.hit) { o.hit = {t: "card"}; o.prompt = "読んだ"; }
  return {id: mkBox(d[0], 0.08, d[1], c.col, p, o), L: [], pid};
}
function setCard(C, lines) {
  while (C.L.length > lines.length) delMesh(C.L.pop());
  lines.slice(0, CARD.rows).forEach((row, k) => {
    var p = lab(at(M.view, 0, CARD.v + (k - (Math.min(lines.length, CARD.rows) - 1) / 2) * CARD.dv));
    p[1] += 0.08;
    if (!C.L[k]) C.L[k] = mkText(p, C.pid); else movMesh(C.L[k], p[0], p[1], p[2], 0.02);
    fitTag(C.L[k], row, "#1b1b1b", CARD.w - 0.2, k ? 52 : 62);
  });
}
function delCard(C) { if (!C) return; delMesh(C.id); C.L.forEach(delMesh); }
function drawCard() {
  var c = cardContent(), key = c ? c.k + c.col : "";
  if (key !== M.cardKey) {
    M.cardKey = key;
    delCard(M.cardC);
    M.cardC = null; M.cardM = null; M.cardAnim = null;
    if (c) {
      for (var pid in M.inspect) closeInspect(pid); // 同じ場所に出している権利書は閉じる
      M.cardC = mkCard(c); M.cardM = M.cardC.id;
      if (c.deck) { // 山札から中央へすべらせ、着いたら文字を出す
        M.cardAnim = {from: at(M.view, c.deck === "chance" ? -DECK.u : DECK.u, DECK.v), to: at(M.view, 0, CARD.v), t0: now(), lines: c.lines};
        animCard();
      }
    }
  }
  if (c && M.cardC && !M.cardAnim) setCard(M.cardC, c.lines);
}
function animCard() {
  var a = M.cardAnim;
  if (!a || !M.cardM) return;
  var k = Math.min(1, (now() - a.t0) / 450);
  movMesh(M.cardM, a.from[0] + (a.to[0] - a.from[0]) * k, a.from[1] + Math.sin(k * Math.PI) * 1.2, a.from[2] + (a.to[2] - a.from[2]) * k, 0.08);
  if (k >= 1) { M.cardAnim = null; setCard(M.cardC, a.lines); }
}
// 土地をクリックしたときの権利書カード（押した人にだけ見える。中央を使っているときはチャット）
function deedText(i) { return deedLines(i).map((r) => r.map((p) => p.str).join("")).join("  "); }
function inspect(pid, i) {
  var I = M.inspect[pid];
  closeInspect(pid);
  if (I && I.i === i) return; // 同じ土地をもう一度押したら閉じる
  if (M.cardC) return msg(pid, deedText(i), YEL);
  var C = mkCard({col: deedCol(i)}, pid);
  setCard(C, deedLines(i));
  M.inspect[pid] = {C, i, until: now() + CFG.inspectMs};
}
function closeInspect(pid) { if (M.inspect[pid]) { delCard(M.inspect[pid].C); delete M.inspect[pid]; } }
function dropInspect() { for (var pid in M.inspect) if (now() >= M.inspect[pid].until || seatOf(pid) < 0) closeInspect(pid); }

// ボタン・土地を押したときの処理。id は panel() の btns の id か "tile:番号"
function press(pid, id) {
  var p = panel(), a = id.split(":"), arg = Number(a[1]), P = playerOf(pid), d;
  if (p.op !== pid) return;
  if (a[0] === "tile") { if (!p.tiles[arg]) return; }
  else {
    var x = p.btns.filter((y) => y.id === id)[0];
    if (!x) return; // もう出ていないボタン
    if (x.off) return msg(pid, x.off, ORG);
  }
  if (P) { P.timeouts = 0; if (P === cur() && !M.trade) M.deadline = Math.max(M.deadline, now() + CFG.actExtendMs); }
  switch (a[0]) {
    case "start": startGame(pid); break;
    case "rule": { var o = CFG.ruleOpts[arg]; M.rules[o[0]] = o[2][(o[2].indexOf(M.rules[o[0]]) + 1) % o[2].length]; say(`ルール変更: ${o[1]} ${fmtRule(o[0], M.rules[o[0]])}`, ASH); break; }
    case "tyes": answerTrade(true); break;
    case "tno": answerTrade(false); break;
    case "roll": actRoll(); break;
    case "jroll": actJail("roll"); break;
    case "jpay": actJail("pay"); break;
    case "jcard": actJail("card"); break;
    case "buy": actBuy(true); break;
    case "pass": actBuy(false); break;
    case "draw": actDraw(); break;
    case "read": actRead(); break;
    case "end": actEnd(); break;
    case "dpay": actPayDebt(false); break;
    case "dauto": actPayDebt(true); break;
    case "dbk": setMode("bk"); break;
    case "dbk!": actBankrupt(); break;
    case "mode": setMode(a[1]); break;
    case "back": setMode(M.ui.mode === "trade" ? "opp" : "main"); break;
    case "opp":
      d = draftOf(pid);
      if (d.to !== arg) { M.drafts[pid] = null; draftOf(pid).to = arg; }
      setMode("trade"); break;
    case "gc": case "rc": { d = draftOf(pid); var f = a[0] === "gc" ? "giveCash" : "getCash"; d[f] = arg ? Math.max(0, Math.min(f === "giveCash" ? P.cash : M.players[d.to].cash, d[f] + arg)) : 0; break; }
    case "clear": d = draftOf(pid).to; M.drafts[pid] = null; draftOf(pid).to = d; break;
    case "send": proposeTrade(P); break;
    case "tile": pressTile(pid, M.turn, arg); break;
  }
  drawPanel();
}
function setMode(m) { M.ui = {mode: m}; M.focus = 0; }
function pressTile(pid, pi, i) {
  var m = M.ui.mode;
  if (m === "build") doBuild(pi, i);
  else if (m === "sell") doSell(pi, i);
  else if (m === "mort") { if (M.own[i].m) doUnmortgage(pi, i); else doMortgage(pi, i); }
  else if (m === "trade") {
    var d = draftOf(pid), set = M.own[i].o === pi ? d.give : d.get;
    if (set[i]) delete set[i]; else set[i] = true;
    return;
  }
  render();
}

// カーソルが指す点の下にある物を調べる
function hitRect(h) {
  var t = M.view, q, c, d;
  if (h.t === "btn") { q = M.zones.filter((z) => z.hit.k === h.k)[0]; return q ? [q.a[0], q.b[0], q.a[2], q.b[2]] : null; }
  if (h.t === "tile") { q = rect(h.k); return [q.x0 + 0.06, q.x1 - 0.06, q.z0 + 0.06, q.z1 - 0.06]; }
  if (h.t === "deck") { c = at(t, h.k === "chance" ? -DECK.u : DECK.u, DECK.v); d = dims(t, DECK.w, DECK.d); }
  else if (h.t === "card") { c = at(t, 0, CARD.v); d = dims(t, CARD.w, CARD.d); }
  else if (h.t === "dice") { c = at(t, 0, DICE.v); d = dims(t, 2 * DICE.u + DICE.s, DICE.s); } else return null;
  return [c[0] - d[0] / 2, c[0] + d[0] / 2, c[2] - d[1] / 2, c[2] + d[1] / 2];
}
// top: 札・ボタンの表面 / low: 盤の面（サイコロと山札は狙いを止めないので、下の面の位置で調べる）
function cursorAt(pid, b) { return {top: AIM.point(pid, M.oy + 1.08, b), low: AIM.point(pid, M.oy + 1, b)}; }
function pickAt(pid, C) {
  var P = C.top;
  if (!P) return null;
  var L = M.panel && M.panel.op === pid ? M.zones.map((z) => z.hit) : [];
  if (M.cardM) L.push({t: "card"});
  if (!diceHidden()) L.push({t: "dice"});
  L.push({t: "deck", k: "chance"}, {t: "deck", k: "chest"});
  for (var i = 0; i < L.length; i++) { var r = hitRect(L[i]); if (r && AIM.inside(L[i].t === "dice" || L[i].t === "deck" ? C.low : P, r, 0.05)) return L[i]; }
  i = tileAt(P[0], P[1]);
  return i >= 0 ? {t: "tile", k: i} : null;
}
// マウスの下にある、押せる物に枠を出す
function hover(pid) {
  var h = M && M.built ? pickAt(pid, cursorAt(pid)) : null, p = M && M.panel;
  if (!h) return null;
  if (h.t !== "btn" && h.t !== "tile") {
    if (M.phase !== "play" || !p || p.op !== pid) return null;
    if (h.t === "dice" && (M.ui.mode !== "main" || (M.sub !== "roll" && M.sub !== "jail"))) return null;
    if (h.t === "deck" && (M.sub !== "draw" || h.k !== M.drawKind)) return null;
    if (h.t === "card" && M.sub !== "read") return null;
  }
  return {r: hitRect(h), y: M.oy + 1.04, w: 0.09};
}
var LASTHIT = {};
function interact(pid, x, y, z, eid) {
  if (!M || !M.built) return false;
  var seated = seatOf(pid) >= 0, hasPos = x != null, inBoard = hasPos && x >= M.ox - 1 && x <= M.ox + W && z >= M.oz - 1 && z <= M.oz + W && y >= M.oy - 1 && y <= M.oy + 3, mesh = eid != null && MESHES[eid];
  if (!seated && !inBoard && !mesh) return false;
  // 押しっぱなしの連続発火と、1 回の操作で左右両方のコールバックが来る場合をまとめる
  var t = now(), last = LASTHIT[pid];
  LASTHIT[pid] = t;
  if (last && t - last < 220) return true;
  var hit = (mesh && HIT[eid]) || null;
  if (seated) { var P = cursorAt(pid, hasPos ? [x, y, z] : null); hit = AIM.choose(pickAt(pid, P), hit, P.top, hit && hitRect(hit), 0.6); }
  if (!hit && inBoard) { var i = tileAt(x + 0.5, z + 0.5); if (i >= 0) hit = {t: "tile", k: i}; }
  if (!seated) { if (showOthers() && M.phase === "play" && hit && hit.t === "tile") msg(pid, deedText(hit.k), YEL); else sit(pid); return true; }
  if (hit) click(pid, hit);
  return true;
}
function click(pid, hit) {
  var p = panel(), mine = p.op === pid;
  if (hit.t === "btn") press(pid, hit.k);
  else if (hit.t === "tile") { if (mine && p.tiles[hit.k]) press(pid, "tile:" + hit.k); else inspect(pid, hit.k); }
  else if (M.phase !== "play") return;
  else if (!mine) { if (hit.t === "dice" || hit.t === "deck") msg(pid, "今はあなたの操作する番ではありません", ASH); }
  else if (hit.t === "dice") { if (M.ui.mode === "main") press(pid, M.sub === "jail" ? "jroll" : "roll"); }
  else if (hit.t === "deck") { if (M.sub === "draw") { if (hit.k === M.drawKind) press(pid, "draw"); else msg(pid, "引くのは反対側の山札です", ORG); } }
  else if (hit.t === "card") press(pid, "read");
}

// キー: 参加と退席、クリックできない環境のための矢印（選ぶ）+ Z（決定）
function buttons(pid) {
  if (seatOf(pid) < 0) return near(pid, CFG.joinDist) ? [btn("mo_join", "user", "KeyZ", CFG.title + " に参加する")] : [];
  var b = [], p = M.panel, foc = p && p.op === pid ? focusOf(p) : null;
  if (foc) {
    if (targets(p).length > 1) b.push(btn("mo_prev", "arrow-left", "ArrowLeft", "前を選ぶ"), btn("mo_next", "arrow-right", "ArrowRight", "次を選ぶ"));
    var x = p.btns.filter((y) => y.id === foc)[0];
    b.push(btn("mo_ok", "check", "KeyZ", "決定: " + (x ? x.label.replace("\n", " ") : TILES[Number(foc.slice(5))].name)));
  }
  b.push(btn("mo_leave", "door-open", "KeyV", M.phase === "play" ? "退席（Bot に交代）" : "退席"));
  return b;
}
function button(pid, id) {
  if (!M) return;
  if (id === "mo_join") return sit(pid);
  if (id === "mo_leave") return stand(pid, "退席ボタン");
  var p = panel(), n = targets(p).length;
  if (p.op !== pid || !n) return;
  if (id === "mo_ok") return press(pid, focusOf(p));
  if (M.kb) M.focus = ((M.focus || 0) + (id === "mo_next" ? 1 : n - 1)) % n; else { M.kb = true; M.focus = id === "mo_next" && n > 1 ? 1 : id === "mo_next" ? 0 : n - 1; }
  drawPanel();
}

// ---- 12.5 盤の右の情報パネル（座っている人に見える。画面の文字と違って背景があり、盤に重ならない） ----
var SP = {u: 13.75, w: 7.2, v: -0.1, d: 18.6, max: 6}; // 中央の u, 幅, 中央の v, 奥行き, ログの行数
// 文字の並び: l（左端）か r（右端）をそろえて、幅 w に収まる大きさで出す
function sideItems() {
  var o = {}, play = M.phase === "play", c = play ? cur() : null, C = CFG.colors, L = SP.u - SP.w / 2 + 0.2, R = SP.u + SP.w / 2 - 0.2, W0 = SP.w - 0.4, t = now();
  function box(k, u, v, w, d, col, y) { o[k] = {b: [u, v, w, d, y || 0.08], c: col}; }
  function text(k, parts, bg, side, x, v, w, px, en) { o[k] = {t: parts, bg, s: side, x, v, w, px, en}; }
  box("base", SP.u, SP.v, SP.w, SP.d, [16, 26, 38], 0.02);
  // 1. だれの番か・残り時間・今すること
  var tc = c ? C[c.c][2] : [40, 90, 130], td = dark(tc, 0.4), wait = M.trade ? M.trade.until : M.deadline, who = M.trade ? M.players[M.trade.to] : c;
  box("top", SP.u, -8.6, SP.w - 0.2, 1.4, tc.map((x) => Math.round(x * 0.4)));
  var timed = c && !who.bot && !busy() && M.sub !== "moving";
  text("turn", c ? [S(timed ? clip(c.name, 5.5) : c.name, WHITE), S(" の番", WHITE)] : [S(M.phase === "over" ? "ゲーム終了" : CFG.title, YEL)], td, "l", L, -8.6, timed ? 4.4 : W0, 84);
  if (timed) { var s = secsLeft(wait); text("time", [S(`残り ${s} 秒`, s <= 10 ? "#ffee58" : WHITE)], td, "r", R, -8.6, 2.3, 56); }
  text("todo", [S(c ? guide() || "進行中" : M.phase === "over" ? "まもなく次の募集に戻ります" : `参加者 ${humansSeated()} 人 / ホストが開始できます`, "#b9f6ca")], "#101a26", "l", L, -7.35, W0, 48);
  // 2. 全員のお金と土地。動いたお金は、すぐに増減を出す
  var rows = play || M.phase === "over" ? M.players.map((P, i) => {
    var g = [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => hasGroup(i, x)).length, n = countAll(i), a = [];
    if (P.out) a.push("破産"); else { a.push("土地 " + n); if (g) a.push("独占 " + g); if (P.jail) a.push("刑務所"); if (P.jailCards) a.push("釈放" + P.jailCards); }
    if (P.bot) a.push(MIND[P.mind].n);
    return {c: P.c, name: P.name, cash: P.out ? "" : money(P.cash), info: a.join("  "), on: play && P === c, out: P.out, dl: P.dl && P.dl.until > t && !P.out ? P.dl.n : 0};
  }) : M.seats.map((x, i) => x && {c: i, name: x.name, cash: "", info: x.pid === M.host ? "ホスト" : "参加中", dl: 0}).filter((x) => x);
  var ph = Math.min(1.95, 7.9 / Math.max(1, rows.length)), big = ph > 1.6 ? 76 : 54, small = ph > 1.6 ? 48 : 40;
  rows.forEach((r, i) => {
    var v = -6.7 + ph * (i + 0.5), rgb = r.out ? [70, 74, 78] : C[r.c][2], col = rgb.map((x) => Math.round(x * (r.on ? 0.5 : 0.26))), bg = dark(rgb, r.on ? 0.5 : 0.26), v1 = v - ph * 0.2, v2 = v + ph * 0.24;
    box("row" + i, SP.u, v, SP.w - 0.2, ph - 0.14, col);
    text("name" + i, [S(clip(r.name, 9), r.out ? "#b4bec5" : r.on ? "#ffee58" : WHITE)], bg, "l", L, v1, r.cash ? 4 : W0, big);
    if (r.cash) text("cash" + i, [S(r.cash, WHITE)], bg, "r", R, v1, 2.7, big);
    text("info" + i, [S(r.info, "#e3eaee")], bg, "l", L, v2, r.dl ? 4.7 : W0, small);
    if (r.dl) text("move" + i, [S((r.dl > 0 ? "+" : "-") + money(Math.abs(r.dl)), r.dl > 0 ? "#69f0ae" : "#ff9e80")], "#101a26", "r", R, v2, 2, small + 6);
  });
  // 3. 今いるマス（買うか選んでいるときは、その土地）
  if (c && M.phase === "play") {
    var i = M.sub === "buy" && M.offer != null ? M.offer : c.pos, T = TILES[i], ow = ownerOf(i) >= 0 ? M.players[ownerOf(i)] : null, tb = "#24313f", h = M.own[i];
    box("tile", SP.u, 2.85, SP.w - 0.2, 2.7, [36, 49, 63]);
    if (T.t === "prop") box("tband", SP.u, 1.62, SP.w - 0.2, 0.24, GROUPS[T.g][2], 0.14);
    text("t1", [S(T.name, WHITE)], tb, "l", L, 2.18, buyable(i) ? 4.4 : W0, 60);
    if (buyable(i)) {
      text("t1b", [S(money(T.price), YEL)], tb, "r", R, 2.18, 2.3, 60);
      text("t2", [S("持ち主 ", "#cfd8dc"), S(ow ? ow.name : "なし", ow ? C[ow.c][1] : WHITE), S(h.m ? "  抵当中" : h.h === 5 ? "  ホテル" : h.h ? `  家 ${h.h} 軒` : "", WHITE)], tb, "l", L, 3.02, W0, 46);
      text("t3", ow && !h.m ? [S("通行料 " + money(rentOf(i)), "#ff9e80")] : T.t === "prop" ? [S(`通行料 ${money(T.rent[0])}（独占すると ${money(T.rent[0] * 2)}）`, "#cfd8dc")] : [S(T.t === "station" ? "通行料 $25〜（駅の数で増える）" : "通行料 サイコロの 4〜10 倍", "#cfd8dc")], tb, "l", L, 3.8, W0, 46);
    } else text("t2", [S({go: "通過すると +" + money(M.rules.goBonus), tax: "税金 " + money(T.tax || 0), park: "何も起きない", jail: "見学 / 収監", gojail: "刑務所へ行く"}[T.t] || "カードを引く", "#cfd8dc")], tb, "l", L, 3.2, W0, 46);
  } else {
    box("tile", SP.u, 2.85, SP.w - 0.2, 2.7, [36, 49, 63]);
    [play || M.phase === "over" ? "結果は上の一覧です" : "青い札: ルールを変える", "V: 席を立つ"].forEach((x, k) => text("t" + (k + 1), [S(x, WHITE)], "#24313f", "l", L, 2.4 + k, W0, 50));
  }
  // 4. できごと: 新しい物が下。長い文は折り返す
  var LN = tableLang(), logs = (en) => {
    var lines = [];
    for (var q = M.log.length - 1; q >= 0; q--) { var w = (en ? foldEn : fold)(M.log[q][0], 15.8); if (lines.length + w.length > SP.max) break; lines = w.map((x) => [x, M.log[q][1]]).concat(lines); }
    return lines;
  }, A = logs(LN === 1), E = LN === 2 ? logs(true) : [];
  for (var k = 0; k < Math.max(A.length, E.length); k++) { var x = A[k] || [" ", WHITE], e = E[k] || [" ", WHITE]; text("log" + k, [S(x[0], x[1])], "#101a26", "l", L, 4.72 + k * 0.74, W0, 40, LN === 2 ? [S(e[0], e[1])] : null); }
  return o;
}
function countAll(pi) { var n = 0; BUYABLE.forEach((i) => { if (M.own[i].o === pi) n++; }); return n; }
// 文字の幅（全角 = 1）で切る / 折り返す（\n でも改行。かっこの前後では切らない）
function clip(s, max) { var w = 0, i = 0; while (i < s.length && (w += emLen(s[i])) <= max) i++; return i < s.length ? s.slice(0, Math.max(1, i - 1)) + "…" : s; }
function fold(s, max) {
  var out = [];
  s.split("\n").forEach((line) => {
    var a = "", w = 0;
    for (var q of line) {
      var c = emLen(q), open = "（「[$".indexOf(q) >= 0 ? 1.5 : 0;
      if (w + c + open > max && "、。」）]".indexOf(q) < 0) { out.push(a); a = ""; w = 0; }
      a += q; w += c;
    }
    if (a) out.push(a);
  });
  return out;
}
function drawSide() {
  if (!M.built || !M.side) return;
  var seen_ = M.phase !== "idle" && humansSeated() > 0, want = seen_ ? sideItems() : {}, k, t = M.view;
  for (k in M.side) if (!want[k]) { delMesh(M.side[k].id); delete M.side[k]; }
  M.sideOk = seen_;
  // 文字の大きさと、幅の半分（fitTag と同じ計算）
  var LN = tableLang(), size = (t, x) => { var n = t.reduce((a, q) => a + emLen(q.str), 0), px = Math.round(Math.max(CFG.text.min, Math.min(x.px, (x.w - 0.1) / (Math.max(1, n) * CFG.text.unit)))); return [px, (n * px * CFG.text.unit) / 2 + 0.05]; };
  var toks = (t, px) => t.map((q) => ({str: q.str, style: {color: q.style.color, fontWeight: "700", fontSize: px + "px"}}));
  for (k in want) {
    var x = want[k], had = M.side[k], sig = LN + JSON.stringify(x), p, d;
    if (had && had.sig === sig) continue;
    if (x.b) {
      p = at(t, x.b[0], x.b[1]); d = dims(t, x.b[2], x.b[3]); p[1] += x.b[4];
      if (!had) had = {id: mkBox(d[0], 0.05, d[1], x.c, p)}; else { movMesh(had.id, p[0], p[1], p[2], 0.05); recolor(had.id, d[0], 0.05, d[1], x.c); }
    } else {
      // 端がそろう位置に置く。日本語と英語の人がいるときは、長いほうに合わせる
      var ja = LN === 1 ? trAll(x.t) : x.t, en = LN === 2 ? x.en || trAll(x.t) : null, a = size(ja, x), b = en ? size(en, x) : a, half = Math.max(a[1], b[1]);
      p = lab(at(t, x.s === "l" ? x.x + half : x.x - half, x.v)); p[1] += 0.16;
      if (!had) had = {id: mkBox(0.04, 0.02, 0.04, null, p, {block: B.ring})}; else movMesh(had.id, p[0], p[1], p[2], 0.02);
      setTag(had.id, toks(ja, a[0]), x.bg, null, en && toks(en, b[0]));
    }
    if (had.id === null) { M.sideOk = false; delete M.side[k]; continue; } // メッシュが足りないときは、画面の文字に戻す
    had.sig = sig; M.side[k] = had;
  }
}
// お金が動いた瞬間に、金額と増減を出す
function watchCash() {
  var hit = false, t = now();
  M.players.forEach((P) => {
    if (P.cash === P.sc) return;
    if (P.sc !== undefined) P.dl = {n: P.cash - P.sc + (P.dl && P.dl.until - t > 1900 ? P.dl.n : 0), until: t + 2600};
    P.sc = P.cash; hit = true;
  });
  return hit;
}

// 画面の右の文字（席にいない人と、パネルを出せないとき用）
var HUDKEY = {};
function hud(pid) {
  if (seatOf(pid) >= 0 && M.sideOk) return [];
  var out = [S(CFG.title + "\n", YEL, true, "18px")], add = (a, b, c, d) => out.push(S(a, b, c, d)), P = playerOf(pid), C = CFG.colors, dim = "#c3ccd3";
  if (M.phase === "idle" || M.phase === "lobby") {
    add((M.phase === "idle" ? "参加者を募集中\n" : `参加者 ${humansSeated()} 人\n`), "#80e0d4", true, "16px");
    for (var s = 0; s < 6; s++) if (M.seats[s]) add(`  ${M.seats[s].name}${M.seats[s].pid === M.host ? "（ホスト）" : ""}\n`, WHITE);
    CFG.ruleOpts.forEach((o) => out.push(S(o[1].replace(/（足りない.*/, "") + ": ", dim, false, "14px"), S(fmtRule(o[0], M.rules[o[0]]) + "\n", WHITE, true, "14px")));
    add((seatOf(pid) >= 0 ? "盤の札をクリック: ルール変更・開始（ホスト）\nV: 退席" : "Z: 参加する") + "\n", dim, false, "13px");
    return out;
  }
  var c = cur();
  if (M.phase === "play") {
    out.push(S(c.name + " の番", C[c.c][1], true, "17px"), S((c.bot ? "" : `  残り ${secsLeft(M.deadline)} 秒`) + "\n", WHITE, true, "17px"));
    if (M.rules.timeLimit) add(`制限時間 残り ${clock(M.startAt + M.rules.timeLimit * 60000 - now())}\n`, dim, false, "14px");
  } else add("ゲーム終了\n", YEL, true, "17px");
  M.players.forEach((Q, qi) => {
    var props = BUYABLE.filter((i) => M.own[i].o === qi).length;
    out.push(S("■ ", C[Q.c][1], true, "16px"), S(Q.name + "  ", Q.out ? "#9aa5ab" : Q === c ? "#ffe03a" : WHITE, true, "16px"));
    add(Q.out ? "破産\n" : money(Q.cash), Q.out ? "#9aa5ab" : WHITE, true, "16px");
    if (!Q.out) add(`  土地 ${props}${Q.jail ? "  収監中" : ""}${Q.jailCards ? "  釈放券" + Q.jailCards : ""}\n`, dim, false, "14px");
  });
  // 今いるマスの情報（自分の番なら自分、それ以外は手番の人）
  var i = c.pos, T = TILES[i];
  if (M.sub === "buy" && M.offer != null) i = M.offer, T = TILES[i];
  add("\n" + T.name, T.t === "prop" ? GROUPS[T.g][1] : WHITE, true, "16px");
  if (buyable(i)) {
    var o = M.own[i], ow = o.o >= 0 ? M.players[o.o] : null;
    add(`  ${money(T.price)}\n`, YEL, true, "16px");
    add(`持ち主: ${ow ? ow.name : "なし"}${o.m ? "（抵当中）" : o.h === 5 ? "  ホテル" : o.h ? `  家 ${o.h} 軒` : ""}\n`, ow ? C[ow.c][1] : WHITE, false, "14px");
    if (ow && !o.m) add(`通行料 ${money(rentOf(i))}\n`, PINK, true, "14px"); else if (T.t === "prop") add(`通行料 ${money(T.rent[0])}（独占 ${money(T.rent[0] * 2)}）\n`, dim, false, "14px");
  } else add("\n");
  if (M.trade) {
    var A = M.players[M.trade.from], Bq = M.players[M.trade.to];
    add(`\n交渉: ${A.name} → ${Bq.name}\n`, YEL, true, "15px");
    add(`渡す: ${M.trade.give.map((k) => TILES[k].name).concat(M.trade.giveCash ? [money(M.trade.giveCash)] : []).join("、") || "なし"}\n`, WHITE, false, "14px");
    add(`もらう: ${M.trade.get.map((k) => TILES[k].name).concat(M.trade.getCash ? [money(M.trade.getCash)] : []).join("、") || "なし"}\n`, WHITE, false, "14px");
    if (P && Bq === P) add(`盤の「承諾する」「断る」を押す  残り ${secsLeft(M.trade.until)} 秒\n`, "#69f0ae", true, "14px");
  }
  add("\n");
  M.log.slice(-3).forEach((l) => add(l[0] + "\n", l[1], false, "13px"));
  add(seatOf(pid) >= 0 ? "クリックか 矢印 + Z で操作 / V: 退席" : "観戦中", dim, false, "13px");
  return out;
}
function updateHud() { playerIds().forEach((pid) => { if (!hudBusy(pid)) pushHud(HUDKEY, pid, (seatOf(pid) >= 0 || nearGame(pid) === "mono") && hud(pid), hudFreed); }); }

// カメラ: 席の側から盤全体を見下ろす
var CAMAT = {}, standCleanup = [];
function setCamera(pid) {
  var K = CFG.camera, s = seatOf(pid);
  if (!K.enabled || s < 0) return;
  CAMAT[pid] = now();
  var t = M.view, c = M.center, at = (k) => [c[0] + t[0] * k - t[1] * K.side, c[2] + t[1] * k + t[0] * K.side], a = at(K.back), b = at(K.look); // どの席でも同じ向きで見下ろす
  lockCamera(pid, K, [a[0], M.oy + K.height, a[1]], [b[0], M.oy + 1, b[1]], {maxYaw: 40, maxPitch: 35});
}
function afterStand() {
  while (standCleanup.length) {
    var pid = standCleanup.pop();
    if (seatOf(pid) >= 0 || !CAMAT[pid]) continue;
    delete CAMAT[pid];
    if (!seatedElse(pid, MONO)) freeCamera(pid, CFG.camera.blendMs);
    refreshVis();
  }
}
function checkAway(ms) {
  for (var s = 0; s < 6; s++) {
    var st = M.seats[s];
    if (!st) continue;
    var p = ppos(st.pid);
    if (p && dist2(p, M.center) > CFG.awayDist * CFG.awayDist) { st.away = (st.away || 0) + ms; if (st.away >= CFG.awayGraceMs) stand(st.pid, "卓から離れた"); } else st.away = 0;
  }
}

// ---- 13. 入口（カード側から呼ぶ） ----
var acc = 0;
// この盤の近くにだれもいない間は、盤のメッシュを片付けておく（近づくと作り直す）
function restNow() { return M.phase === "idle" && (!showOthers() || CATAN.active() || LIFE.active()) && !playerIds().some((pid) => { var p = ppos(pid); return p && dist2(p, M.center) <= CFG.restDist * CFG.restDist; }); }
function putAway() {
  close();
  TAGKEY = {};
  M.built = false; M.asleep = true;
  M.plates = []; M.bands = []; M.names = []; M.vals = []; M.statusL = []; M.dice = []; M.decks = {}; M.status = null; M.houseM = {}; M.side = {}; M.sideOk = false; M.btnM = []; M.inspect = {};
  M.plateNow = {}; M.plateKey = []; M.cardC = null; M.cardM = null; M.cardKey = ""; M.cardAnim = null; M.diceHid = null; M.panelKey = null; M.btnOp = null;
}
function tick(ms) {
  if (!M) { if (!initTable()) return; }
  acc += ms;
  if (!M.built) {
    if (acc < 1000) return;
    acc = 0;
    if (M.asleep) updateHud(); // 片付けたあとも、離れた人の右の表示は消す
    if (M.asleep && restNow()) return;
    if (M.asleep && !M.asked && estateRoom() < 155) { M.asked = true; CATAN.shrink(); LIFE.shrink(); return; } // 盤を出す場所が足りなければ空けてもらう
    M.asleep = false; M.asked = false;
    buildBoard();
    return;
  }
  paintRing();
  if (acc >= 500 && restNow()) { putAway(); return; }
  afterStand();
  if (M.phase === "play") {
    runQueue();
    if (M.phase === "play") {
      animTokens();
      if (M.rolling + 200 > now() && now() - (M.diceTagAt || 0) >= 150) { M.diceTagAt = now(); renderCenter(); }
      timers();
      if (M.phase === "play" && M.rules.timeLimit && now() >= M.startAt + M.rules.timeLimit * 60000) { var best = live().sort((a, b) => assets(b) - assets(a))[0]; finish(best, "制限時間になったので総資産 1 位の勝ち"); }
    }
  } else if (M.phase === "over" && now() >= M.endAt) resetGame();
  if (now() - (M.panelAt || 0) >= 150) { M.panelAt = now(); drawPanel(); }
  if (watchCash()) { drawSide(); updateHud(); M.sideAt = now(); }
  else if (now() - (M.sideAt || 0) >= 200) { M.sideAt = now(); drawSide(); }
  animCard();
  dropInspect();
  if (acc >= 500) {
    checkAway(acc);
    acc = 0;
    updateHud();
    refreshVis();
    if (M.phase === "play" && M.rules.timeLimit) renderCenter();
    var ids = api.getPlayerIds();
    for (var q of ids) { if (CAMAT[q] && now() - CAMAT[q] > 3000) setCamera(q); }
  }
}
var HELP = [
  `--- ${CFG.title} ヘルプ ---`, "参加: 盤の近くで Z キー、または盤の中央をクリック（!mosit でも可）。ホストは中央の札でルールを決めて「ゲーム開始」",
  "操作: 盤の上のボタン・サイコロ・山札・土地を直接クリック（タップ）する。左右の矢印キーで選んで Z キーで決定もできる",
  "建設 / 建物を売る / 抵当: ボタンを押すと対象の土地が水色に光るので、その土地をクリック", "交渉: 相手を選び、渡す土地・もらう土地をクリックし、現金を決めて「提案を送る」",
  "ふだん土地をクリックすると、その土地の権利書カードが出ます", "コマンド: !mono  !mosit  !mostand  !mostart  !mostats  !moreset",
];
function command(pid, text) {
  if (!M) return false;
  var parts = words(text), c = (parts[0] || "").toLowerCase();
  switch (c) {
    case "mono": case "estate": for (var i = 0; i < HELP.length; i++) msg(pid, HELP[i], i ? SILV : YEL); return true;
    case "mosit": if (!near(pid, 40)) msg(pid, "盤の近くで使ってください"); else sit(pid); return true;
    case "mostand": if (seatOf(pid) >= 0) stand(pid, "退席コマンド"); else msg(pid, "参加していません"); return true;
    case "mostart": startGame(pid); return true;
    case "mostats": msg(pid, `${CFG.title} 戦績: 勝ち ${dbGet(pid, "mono_win")} / 試合 ${dbGet(pid, "mono_play")}  コイン ${dbGet(pid, "coins")}`, YEL); return true;
    case "moreset":
      if (M.phase === "play" && seatOf(pid) < 0) { msg(pid, "対局中は参加者しかリセットできません"); return true; }
      say(pname(pid) + " がゲームをリセットしました"); resetGame(); return true;
  }
  return false;
}
function close() { for (var id in MESHES) dropMesh(id); MESHES = {}; HIT = {}; PRIV = {}; SIGN = {}; MESH_COUNT = 0; }

return {
  tick(ms) { try { tick(ms); } catch (e) { apiLog("estate", e); } },
  interact,
  hover,
  command,
  buttons(pid) { return M ? buttons(pid) : []; },
  button,
  isSeated(pid) { return seatOf(pid) >= 0; },
  near(pid) { return !!M && near(pid, CFG.joinDist); },
  dist(pid) { return near(pid, CFG.viewDist) ? Math.sqrt(dist2(ppos(pid), M.center)) : 1e9; },
  ownsHud(pid) { return !!HUDKEY[pid]; },
  dirtyHud(pid) { if (HUDKEY[pid]) HUDKEY[pid] = "dirty"; },
  meshCount() { return MESH_COUNT; },
  standUp(pid, reason) { if (M && seatOf(pid) >= 0) stand(pid, reason || "ほかの卓へ移動"); },
  leave(pid) { if (M) stand(pid, "ログアウト"); afterStand(); delete HUDKEY[pid]; delete VISKEY[pid]; delete CAMAT[pid]; delete LASTHIT[pid]; if (M) closeInspect(pid); },
  protects(x, y, z) { return !!M && x >= M.ox - 1 && x <= M.ox + W && z >= M.oz - 1 && z <= M.oz + W && y >= M.oy - 1 && y <= M.oy + 3; },
  boardSize: W,
  owns(id) { return !!MESHES[id]; },
  // 自分で決めた場所に置いた盤の範囲（前の大きい盤の分も含めて広めに）
  boardRect() { var o = CFG.boardOrigin; return o ? {x0: o[0] - 4, x1: o[0] + 28, z0: o[2] - 4, z1: o[2] + 28} : null; },
  cameraHeight() { return CFG.camera.enabled ? CFG.camera.height : 0; },
  close,
  usesAnnex() { return !CFG.boardOrigin; },
  _test() { M.tiles = TILES; return M; },
};
})();

/* ==== [10.7] CATAN  カタン（2〜4人。足りない分は Bot）
 *   名前空間 CATAN に閉じ込めてあり、[11] CALLBACKS から CATAN.tick などを呼ぶ。
 *   卓の場所は [1] CONFIG の CFG.catanTables、優勝のコインは CFG.catanWinReward。
 *   盤は 12x12 ブロックの海の上に、六角形タイル 19 枚（3-4-5-4-3）。だれも座っていない間は盤のメッシュを出さない。
 *   建てる場所と盗賊の行き先は、盤の上で光っている場所をそのままクリックする。ほかの操作は盤のまわりの 3D ボタンで行う。
 *   盤の上の位置は u（画面の右）と v（画面の手前）で表す。単位はブロック、(0, 0) が盤の中心。 */
var CATAN = (() => {
// ---- 1. 設定 ----
var C = {
  title: "カタン",
  vpOpts: [6, 8, 10, 12, 15], turnOpts: [45, 60, 90], botOpts: [0, 1, 2, 3],
  def: {vp: 10, turn: 60, bots: 3}, // 最初の設定（bots は席の数に合わせて自動で減る）
  discardMs: 25000,   // 7 が出たとき、捨てるカードを選ぶ時間
  offerMs: 20000,     // 交換の提案に返事をする時間
  diceMs: 900,        // サイコロを転がす演出
  botDelayMs: 900,    // Bot が 1 つ行動するごとの間
  botReplyMs: 2600,   // Bot が交換の返事をするまで（人が先に選べるように少し待つ）
  resultMs: 20000,    // 結果を出しておく時間
  maxTimeouts: 3,     // 時間切れがこの回数続いたら Bot に交代
  maxOffers: 6,       // 1 ターンに提案できる回数
  awayDist: 30, awayGraceMs: 15000, viewDist: 26, joinDist: 15,
  maxMeshes: 320,     // カタンが使うメッシュの上限（全体の上限は 400）
  reserve: [235, 195, 160], // 対局中、ほかの卓から空けておいてもらう数（細かさ 0 / 1 / 2 のとき）
  others: [90, 200],  // ほかの卓が使うメッシュがこれを超えたら、盤を 1 段・2 段と簡単にする
  minRoom: 115,       // 開始に必要な空き
  lobbyCap: 396,
  // 真上寄りの固定カメラ。どの席からも同じ向きで見える（文字がいつもまっすぐ）
  camera: {enabled: true, height: 16.2, back: 3, look: 2.3, fov: 62, facing: "cursor", blendMs: 700},
  // 名札の文字（実機の画面から測った値。モノポリーと同じ）
  text: {unit: 0.0105, pad: 0.3, max: 60, min: 14, lift: 0.82, back: 0.086},
  glow: 0.35,
  // 置ける場所の光: 明暗の色と切り替わる時間。many: 光がこの数より多いときは、箱ではなく光るブロックで出す（盤の細かさ 0 / 1 / 2 のとき）
  spot: {on: [255, 245, 90], off: [255, 70, 190], ms: 600, many: [24, 40, 80]},
  // プレイヤーの色 [名前, 文字色, RGB, ブロック]
  colors: [
    ["赤", "#ff8a80", [214, 48, 44], ["Red Concrete", "Red Wool"]], ["青", "#8ab6ff", [44, 84, 214], ["Blue Concrete", "Blue Wool"]],
    ["白", "#ffffff", [240, 240, 240], ["White Concrete", "White Wool"]], ["橙", "#ffb347", [240, 130, 30], ["Orange Concrete", "Orange Wool"]],
  ],
  blocks: {
    sea: ["Light Blue Concrete", "Light Blue Wool", "Cyan Concrete"],
    frame: ["Maple Wood Planks"],
    mat: ["Brown Concrete", "Brown Wool"],
    mark: ["Gray Concrete", "Gray Wool"],   // 盤の上の文字を出すための小さいメッシュ
    mark2: ["Black Concrete", "Black Wool"], // 自分だけに見える文字用
    pier: ["Pine Wood Planks", "Maple Wood Planks"],
    robber: ["Black Wool", "Black Concrete"],
    spot1: ["Yellow Neon", "Yellow Concrete", "Yellow Wool"], spot0: ["Magenta Neon", "Magenta Concrete", "Magenta Wool"], // 置ける場所の光
    isle0: ["Green Concrete", "Green Wool"], isle1: ["Bricks"], isle2: ["Lime Concrete", "Lime Wool"], isle3: ["Yellow Concrete", "Yellow Wool"], isle4: ["Stone"], isle5: ["Sandstone", "Sand"],
  },
};
// 資源 [短い名前, 英語, タイルの色, 文字色, 名札の地の色, 飾り [ブロック, 幅, 高さ, 奥行き]]
var RES = [
  ["木", "Wood", [30, 104, 48], "#9be8a4", "#12401f", ["Pine Leaves", 0.3, 0.5, 0.3]], ["レンガ", "Brick", [146, 66, 42], "#ffb59b", "#5c2413", ["Bricks", 0.36, 0.2, 0.26]],
  ["羊", "Wool", [150, 210, 76], "#d3f58f", "#33520f", ["White Wool", 0.34, 0.22, 0.22]], ["麦", "Grain", [240, 190, 44], "#ffe27a", "#5a4300", ["Hay Bale", 0.3, 0.3, 0.3]],
  ["鉄", "Ore", [92, 98, 110], "#cfd8e6", "#2b303a", ["Stone", 0.34, 0.42, 0.34]],
];
var DESERT = ["砂漠", "Desert", [226, 206, 156], "#ffe9b8", "#4f452b", ["Cactus", 0.18, 0.44, 0.18]], COST = {road: [1, 1, 0, 0, 0], settle: [1, 1, 1, 1, 0], city: [0, 0, 0, 2, 3], dev: [0, 0, 1, 1, 1]};
var LIMIT = {road: 15, settle: 5, city: 4}, BANK = 19, KIND_JA = {road: "街道", settle: "開拓地", city: "都市"};
// 発展カード [名前, 英語, 枚数, 説明の行]
var DEV = [
  ["騎士", "Knight", 14, ["盗賊を動かして、となりの", "相手から 1 枚うばう", "3 枚以上使うと最大騎士力 +2 点"]],
  ["勝利点", "Victory Point", 5, ["持っているだけで +1 点", "（ほかの人には見えない）"]], ["街道建設", "Road Building", 2, ["街道を 2 本", "無料で建てる"]],
  ["発見", "Year of Plenty", 2, ["銀行から好きな資源を", "2 枚もらう"]], ["独占", "Monopoly", 2, ["資源を 1 種類えらび", "全員から全部集める"]],
];

// ---- 2. 盤の形（タイル 19・頂点 54・辺 72） ----
var HW = 1.06, HR = 2 * HW / Math.sqrt(3); // 六角形の横幅の半分と、1 辺の長さ（ブロック）
var GEO = (() => {
  var tiles = [], verts = [], edges = [], vk = {}, ek = {};
  [3, 4, 5, 4, 3].forEach((n, r) => { for (var i = 0; i < n; i++) tiles.push({u: (2 * i - (n - 1)) * HW, v: 1.5 * HR * (r - 2), vs: [], es: [], nb: []}); });
  function vert(u, v, t) {
    var k = Math.round(u * 10) + "," + Math.round(v * 10);
    if (vk[k] === undefined) { vk[k] = verts.length; verts.push({u, v, ts: [], es: [], nb: []}); }
    verts[vk[k]].ts.push(t);
    return vk[k];
  }
  tiles.forEach((t, ti) => {
    [[0, -1], [1, -0.5], [1, 0.5], [0, 1], [-1, 0.5], [-1, -0.5]].forEach((d) => t.vs.push(vert(t.u + d[0] * HW, t.v + d[1] * HR, ti)));
    for (var k = 0; k < 6; k++) {
      var a = t.vs[k], b = t.vs[(k + 1) % 6], key = Math.min(a, b) + "_" + Math.max(a, b);
      if (ek[key] === undefined) {
        ek[key] = edges.length;
        edges.push({a, b, ts: [], u: (verts[a].u + verts[b].u) / 2, v: (verts[a].v + verts[b].v) / 2});
        verts[a].es.push(ek[key]); verts[b].es.push(ek[key]); verts[a].nb.push(b); verts[b].nb.push(a);
      }
      edges[ek[key]].ts.push(ti); t.es.push(ek[key]);
    }
  });
  edges.forEach((e) => { if (e.ts.length === 2) { tiles[e.ts[0]].nb.push(e.ts[1]); tiles[e.ts[1]].nb.push(e.ts[0]); } });
  var coast = [];
  edges.forEach((e, i) => { if (e.ts.length === 1) coast.push(i); });
  coast.sort((a, b) => Math.atan2(edges[a].v, edges[a].u) - Math.atan2(edges[b].v, edges[b].u));
  return {tiles, verts, edges, coast};
})();
function otherEnd(e, v) { var E = GEO.edges[e]; return E.a === v ? E.b : E.a; }
function pips(n) { return n ? 6 - Math.abs(7 - n) : 0; }

// 盤をでたらめに作る。6 と 8 がとなり合わないように並べ直す
function makeBoard(T) {
  var kinds = [], nums, tries = 0, i;
  [4, 3, 4, 4, 3].forEach((n, r) => { for (var k = 0; k < n; k++) kinds.push(r); });
  kinds.push(-1); // 砂漠
  shuffle(kinds);
  do {
    nums = shuffle([2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
    T.tiles = kinds.map((r) => ({r, n: r < 0 ? 0 : nums.pop()}));
  } while (tries++ < 400 && !T.tiles.every((t, k) => pips(t.n) < 5 || GEO.tiles[k].nb.every((j) => pips(T.tiles[j].n) < 5)));
  for (i = 0; i < 19; i++) if (T.tiles[i].r < 0) T.robber = i;
  // 港 9 つ: 海岸の 30 辺に 3〜4 辺おきに置く（3:1 が 4 つ、2:1 が資源ごとに 1 つ）
  var types = shuffle([-1, -1, -1, -1, 0, 1, 2, 3, 4]), at = rnd(30);
  T.ports = [0, 3, 7, 10, 13, 17, 20, 23, 27].map((d, k) => { var e = GEO.coast[(at + d) % 30]; return {e, a: GEO.edges[e].a, b: GEO.edges[e].b, r: types[k]}; });
  T.V = {}; T.E = {}; // 頂点 / 辺の持ち主 { o: プレイヤー番号, city }
  T.boardNo = (T.boardNo || 0) + 1;
}

// ---- 3. 共通ユーティリティ ----
var TB = [], B = {}, msg = tell, ppos = posOf, rnd = rint, pids = playerIds;
function sum(a) { return a.reduce((x, y) => x + y, 0); }
function zero() { return [0, 0, 0, 0, 0]; }
function S(str, color) { return {str: String(str), style: {color: color || WHITE}}; }
function resolveBlocks() { pickBlocks(B, C.blocks); B.p = C.colors.map((c) => pickBlock(c[3])); }
function cname(P) { return C.colors[P.c][0] + " " + P.name; }
function ccol(P) { return C.colors[P.c][1]; }
// 資源の並びを文字にする: [1,0,2,0,0] → 「木 1  羊 2」
function resText(a) { var out = []; a.forEach((n, r) => { if (n) out.push(RES[r][0] + " " + n); }); return out.join("  ") || "なし"; }
function resEn(a) { var out = []; a.forEach((n, r) => { if (n) out.push(RES[r][1] + " x" + n); }); return out.join(" + ") || "Nothing"; }
function has(P, cost) { return cost.every((n, r) => P.res[r] >= n); }

// ---- 4. ルール ----
function cur(T) { return T.players[T.turn]; }
function owns(T, v, pi) { return T.V[v] && T.V[v].o === pi; }
function farOk(v, T) { return !T.V[v] && GEO.verts[v].nb.every((n) => !T.V[n]); } // ほかの開拓地から 2 辺以上
function countOf(T, pi, kind) {
  var n = 0, k;
  if (kind === "road") { for (k in T.E) if (T.E[k].o === pi) n++; } else for (k in T.V) if (T.V[k].o === pi && !!T.V[k].city === (kind === "city")) n++;
  return n;
}
// 建てられる場所の一覧
function spots(T, pi, kind, setup) {
  var out = [], i;
  if (countOf(T, pi, kind) >= LIMIT[kind]) return out;
  if (kind === "road") {
    for (i = 0; i < GEO.edges.length; i++) {
      if (T.E[i]) continue;
      var E = GEO.edges[i];
      if (setup !== undefined) { if (E.a === setup || E.b === setup) out.push(i); continue; }
      if ([E.a, E.b].some((v) => owns(T, v, pi) || (!T.V[v] && GEO.verts[v].es.some((e) => T.E[e] && T.E[e].o === pi)))) out.push(i);
    }
  } else for (i = 0; i < GEO.verts.length; i++) {
    if (kind === "city") { if (owns(T, i, pi) && !T.V[i].city) out.push(i); }
    else if (farOk(i, T) && (setup || GEO.verts[i].es.some((e) => T.E[e] && T.E[e].o === pi))) out.push(i);
  }
  return out;
}
function give(T, pi, a, k) { a.forEach((n, r) => { T.players[pi].res[r] += n * k; T.bank[r] -= n * k; }); } // 銀行とのやりとり（k: 1 でもらう / -1 で払う）
function points(T, pi, open) { var P = T.players[pi], n = countOf(T, pi, "settle") + 2 * countOf(T, pi, "city") + (T.lr === pi ? 2 : 0) + (T.la === pi ? 2 : 0); return n + (open ? 0 : P.dev.filter((d) => d.k === 1).length); }
// 一番長い街道（相手の開拓地・都市で途切れる）
function roadLen(T, pi) {
  var used = {}, best = 0;
  function walk(v, n) {
    if (n > best) best = n;
    if (n && T.V[v] && T.V[v].o !== pi) return;
    GEO.verts[v].es.forEach((e) => {
      if (used[e] || !T.E[e] || T.E[e].o !== pi) return;
      used[e] = true; walk(otherEnd(e, v), n + 1); used[e] = false;
    });
  }
  for (var e in T.E) if (T.E[e].o === pi) { walk(GEO.edges[e].a, 0); walk(GEO.edges[e].b, 0); }
  return best;
}
function awardRoad(T) {
  var L = T.players.map((P, i) => (P.len = roadLen(T, i))), top = Math.max.apply(null, L), old = T.lr, who = [];
  L.forEach((n, i) => { if (n === top) who.push(i); });
  if (top < 5) T.lr = -1; else if (old < 0 || L[old] < top) T.lr = who.length === 1 ? who[0] : -1; // 同じ長さで並んだら、持っていた人のまま（途切れて並んだら空き）
  if (T.lr !== old) { say(T, T.lr >= 0 ? `最長交易路（+2 点）: ${cname(T.players[T.lr])}  街道 ${top} 本` : "最長交易路は持ち主なしになりました", YEL); if (T.lr >= 0) soundAll(T, "exp_levelup", 0.5, 1); }
}
function awardArmy(T, pi) {
  var P = T.players[pi];
  if (P.knights < 3 || T.la === pi || (T.la >= 0 && T.players[T.la].knights >= P.knights)) return;
  T.la = pi;
  say(T, `最大騎士力（+2 点）: ${cname(P)}  騎士 ${P.knights} 枚`, YEL);
  soundAll(T, "exp_levelup", 0.5, 0.9);
}
// 建てる。free: 費用なし（初期配置・街道建設カード）
function build(T, pi, kind, id, free) {
  var P = T.players[pi];
  if (!free) give(T, pi, COST[kind], -1);
  if (kind === "road") T.E[id] = {o: pi};
  else if (kind === "city") T.V[id].city = true; else T.V[id] = {o: pi, city: false};
  if (kind !== "city") awardRoad(T); // 開拓地は相手の街道を途切れさせることがある
  say(T, `${cname(P)} が${KIND_JA[kind]}を建てました`, ccol(P));
  soundAll(T, "successfulBowHit", 0.4, kind === "road" ? 1.3 : kind === "city" ? 0.8 : 1);
  T.dirty = true;
}
// 出た目の資源を配る。銀行の残りが足りない資源は、もらう人が 1 人だけのときに限り残りを渡す
function produce(T, n) {
  var gain = T.players.map(zero), out = [];
  T.tiles.forEach((t, ti) => {
    if (t.n !== n || t.r < 0 || ti === T.robber) return;
    GEO.tiles[ti].vs.forEach((v) => { var o = T.V[v]; if (o) gain[o.o][t.r] += o.city ? 2 : 1; });
  });
  for (var r = 0; r < 5; r++) {
    var need = sum(gain.map((g) => g[r])), who = gain.filter((g) => g[r] > 0);
    if (need <= T.bank[r]) continue;
    if (who.length === 1) who[0][r] = T.bank[r]; else who.forEach((g) => { g[r] = 0; });
    out.push(`銀行の${RES[r][0]}が足りません`);
  }
  gain.forEach((g, i) => {
    if (!sum(g)) return;
    give(T, i, g, 1);
    out.unshift(cname(T.players[i]) + ": " + resText(g));
    if (T.players[i].pid && !T.players[i].bot) sound(T.players[i].pid, "exp_collect", 0.5, 1.2);
  });
  T.flash = {n, until: now() + 2200};
  say(T, `サイコロ ${n}  ${out.join(" / ") || "だれも資源をもらえません"}`, MINT);
}
function rate(T, pi, r) {
  var best = 4;
  T.ports.forEach((p) => { if ((p.r === -1 || p.r === r) && (owns(T, p.a, pi) || owns(T, p.b, pi))) best = Math.min(best, p.r === r ? 2 : 3); });
  return best;
}
// 銀行・港と交換できる組み合わせなら null、だめなら理由
function bankBad(T, pi, g, w) {
  var P = T.players[pi], n = 0, i;
  if (!sum(g) || !sum(w)) return "渡す資源と欲しい資源を選んでください";
  for (i = 0; i < 5; i++) {
    if (g[i] && w[i]) return "同じ資源どうしは交換できません";
    if (g[i] > P.res[i]) return RES[i][0] + "が足りません";
    if (w[i] > T.bank[i]) return `銀行に${RES[i][0]}が足りません`;
    if (g[i] % rate(T, pi, i)) return `${RES[i][0]}は ${rate(T, pi, i)} 枚ごとに 1 枚と交換できます`;
    n += g[i] / rate(T, pi, i);
  }
  return n === sum(w) ? null : `この枚数なら ${n} 枚もらえます（今は ${sum(w)} 枚）`;
}
function doBank(T, pi, g, w) {
  if (bankBad(T, pi, g, w)) return false;
  give(T, pi, g, -1); give(T, pi, w, 1);
  say(T, `[CATAN TRADE] ${T.players[pi].name} -> Bank: ${resEn(g)} -> ${resEn(w)}（銀行・港と交換: ${resText(g)} → ${resText(w)}）`, "#ffe082");
  T.dirty = true;
  return true;
}
function offerBad(T, pi, g, w) {
  var P = T.players[pi];
  if (!sum(g) || !sum(w)) return "渡す資源と欲しい資源を選んでください";
  if (g.some((n, i) => n && w[i])) return "同じ資源どうしは交換できません";
  if (!has(P, g)) return "渡す資源が足りません";
  if (T.offers >= C.maxOffers) return "このターンはもう提案できません";
  return null;
}
function propose(T, pi, g, w) {
  if (T.offer || offerBad(T, pi, g, w)) return false;
  T.offers++;
  var st = {}, A = T.players[pi], m = mindOf(A), wait = C.offerMs;
  T.players.forEach((Q, i) => {
    if (i === pi) return;
    // Bot からの話: 払えない人は返事を待たない。策士は首位の人を交換に入れない（out）
    st[i] = !A.bot ? "wait" : m.foe > 2 && isTop(T, i) ? "out" : Q.bot || has(Q, w) ? "wait" : "no";
    if (A.bot && !Q.bot && st[i] === "wait") wait = Math.min(wait, Q.quiet > 1 ? C.offerMs * 0.3 : C.offerMs * 0.7); // 返事がない人を何度も長く待たない
  });
  if (Object.keys(st).every((k) => st[k] !== "wait")) { T.offers--; T.tried = T.tried || {}; T.tried[g.join("") + ">" + w.join("")] = true; return false; }
  T.offer = {from: pi, give: g.slice(), get: w.slice(), st, back: {}, why: {}, until: now() + wait, botAt: now() + (T.players.some((Q, i) => !Q.bot && st[i] === "wait") || !A.bot ? C.botReplyMs + rnd(900) : C.botDelayMs)}; // Bot どうしの話は早く進める
  say(T, `[CATAN TRADE] ${voice(A, "ask")}: Give ${resEn(g)} -> Want ${resEn(w)}（渡す: ${resText(g)} → 欲しい: ${resText(w)}）`, "#ffe082");
  T.players.forEach((Q, i) => { if (st[i] === "wait" && !Q.bot) sound(Q.pid, "exp_collect", 0.6, 0.9); });
  T.dirty = true;
  return true;
}
function endOffer(T, text) {
  if (!T.offer) return;
  T.offer = null; T.botAt = now() + C.botDelayMs;
  if (text) say(T, "[CATAN TRADE] " + text, "#ffe082");
  T.dirty = true;
}
function deal(T, qi, give_, get) {
  var A = T.players[T.offer.from], Q = T.players[qi];
  for (var r = 0; r < 5; r++) { var d = give_[r] - get[r]; A.res[r] -= d; Q.res[r] += d; }
  T.deals = (T.deals || 0) + 1;
  endOffer(T, `ACCEPT: ${voice(Q, "ok")}（${A.name} の ${resText(give_)} と ${Q.name} の ${resText(get)} を交換）`);
  soundAll(T, "levelup", 0.35, 1.3);
}
// 返事。back: 条件を変えた案 { give, get }（向きは持ちかけた人から見たもの）、why: 断る理由（Bot だけ）
function answer(T, pi, yes, back, why) {
  var o = T.offer;
  if (!o || o.st[pi] !== "wait") return;
  var A = T.players[o.from], Q = T.players[pi];
  Q.quiet = 0;
  if (yes && has(Q, o.get) && has(A, o.give)) return deal(T, pi, o.give, o.get);
  if (back && has(Q, back.get)) {
    o.st[pi] = "back"; o.back[pi] = back;
    say(T, `[CATAN TRADE] ${voice(Q, "back")}: ${A.name} の ${resText(back.give)} と ${Q.name} の ${resText(back.get)} なら交換します`, "#ffe082");
    if (!A.bot) { sound(A.pid, "exp_collect", 0.6, 1.1); o.until = Math.max(o.until, now() + C.offerMs * 0.7); }
  } else { o.st[pi] = "no"; o.why[pi] = why || ""; if (why && !A.bot) msg(A.pid, `${voice(Q, "no")}（${why}）`, "#cfd8dc"); }
  o.botAt = now() + 700;
  if (!waiting(T).length && !backs(T).length) endOffer(T, "DECLINE: 全員が断りました");
  T.dirty = true;
}
function inOffer(T, s) { return Object.keys(T.offer.st).filter((k) => T.offer.st[k] === s).map(Number); }
function waiting(T) { return inOffer(T, "wait"); }
function backs(T) { return inOffer(T, "back"); }
// 返された条件で交換する（持ちかけた人が選ぶ）
function takeBack(T, qi) {
  var o = T.offer, b = o && o.st[qi] === "back" ? o.back[qi] : null;
  if (!b) return;
  if (has(T.players[o.from], b.give) && has(T.players[qi], b.get)) return deal(T, qi, b.give, b.get);
  if (!T.players[o.from].bot) msg(T.players[o.from].pid, "渡す資源が足りません", ORG);
}
// 人が Bot の話に「もう 1 枚」と返すときの案
function moreOf(o) { var a = o.give.slice(); a[a.indexOf(Math.max.apply(null, a))]++; return {give: a, get: o.get.slice()}; }

// ---- 5. 座席・参加 ----
function tableOf(pid) { for (var q of TB) if (seatIn(q, pid) >= 0) return q; return null; }
function seatIn(T, pid) { for (var s = 0; s < 4; s++) if (T.seats[s] && T.seats[s].pid === pid) return s; return -1; }
function playerIn(T, pid) { for (var i = 0; i < T.players.length; i++) if (T.players[i].pid === pid && !T.players[i].bot) return i; return -1; }
function humans(T) { return T.seats.filter((s) => !!s).length; }
function dist(T, p) { var dx = p[0] - T.cx, dz = p[2] - T.cz; return Math.sqrt(dx * dx + dz * dz); }
function nearTable(pid, d) {
  var p = ppos(pid), best = null, bd = d;
  if (p) TB.forEach((T) => { var q = dist(T, p); if (q <= bd && Math.abs(p[1] - T.oy) < 12) { bd = q; best = T; } });
  return best;
}
function viewers(T) { return pids().filter((pid) => { var p = ppos(pid); return seatIn(T, pid) >= 0 || (p && dist(T, p) <= C.viewDist && !tableOf(pid) && !elsewhere(pid)); }); }
function say(T, text, color) { T.log.push([text, color || SILV]); if (T.log.length > 6) T.log.shift(); viewers(T).forEach((pid) => msg(pid, `[${C.title}] ${text}`, color)); }
function soundAll(T, name, vol, r) { T.seats.forEach((s) => { if (s) sound(s.pid, name, vol, r); }); }
function botsOf(T) { var h = humans(T); return Math.max(Math.max(0, 2 - h), Math.min(4 - h, T.rules.bots)); } // 合計が 2〜4 人になる数

function sit(pid, T, want) {
  if (!T || !T.ready) return msg(pid, "カタン卓の準備中です");
  if (tableOf(pid)) return msg(pid, "すでに参加しています");
  var free = want >= 0 && !T.seats[want] ? want : -1, i;
  for (i = 0; i < T.seatPos.length && free < 0; i++) if (!T.seats[i]) free = i;
  if (T.phase === "over") return msg(pid, "結果の表示中です。少し待ってください");
  var bi = -1;
  if (T.phase === "play") {
    // 対局中は、Bot の代わりに入れる
    T.players.forEach((P, k) => { if (P.bot && bi < 0) bi = k; });
    if (bi < 0) return msg(pid, "対局中です。近くで観戦できます");
    free = T.players[bi].c; // 席と色は同じ番号
    if (T.seats[free] || free >= T.seatPos.length) return msg(pid, "対局中です。近くで観戦できます");
  }
  if (free < 0) return msg(pid, "満席です");
  leaveOthers(pid, CATAN, "カタンへ移動");
  var name = pname(pid);
  T.seats[free] = {pid, name};
  if (!T.host) T.host = pid;
  if (bi >= 0) {
    var P = T.players[bi];
    P.bot = false; P.pid = pid; P.name = name; P.timeouts = 0;
    if (T.turn === bi) { T.deadline = Math.max(T.deadline, now() + 30000); T.rush = false; }
    if (T.disc && T.disc[bi]) T.discEnd = now() + C.discardMs;
    say(T, `${name} が Bot から ${C.colors[P.c][0]} を引き継ぎました`, "#80cbc4");
  } else {
    if (T.phase === "idle") { T.phase = "lobby"; makeBoard(T); changed(); }
    say(T, `${name} が参加しました（${humans(T)} 人）`, "#80cbc4");
    msg(pid, T.host === pid ? "あなたがホストです。左の表でルールを決めて「ゲーム開始」を押してください" : "ホストがゲームを始めるのを待っています", "#ffee58");
  }
  var sp = T.seatPos[free];
  setPos(pid, sp[0], sp[1], sp[2]);
  click(pid, 0.5, 1);
  setCamera(T, pid);
  refreshVis();
  T.dirty = true;
}
function stand(pid, reason) {
  var T = tableOf(pid);
  if (!T) return;
  var s = seatIn(T, pid), name = T.seats[s].name, pi = playerIn(T, pid);
  T.seats[s] = null;
  dropUi(pid);
  LEFT.push(pid);
  if (T.phase === "play") {
    if (pi >= 0) {
      var P = T.players[pi];
      P.bot = true; P.pid = null; P.name = name + "(Bot)";
      T.botAt = now() + C.botDelayMs;
      if (T.offer) T.offer.botAt = now() + C.botDelayMs;
      say(T, `${name} が席を立ちました（${reason}）。Bot が引き継ぎます（性格: ${MIND[P.mind].name}）`, ORG);
    }
    if (!humans(T)) { say(T, "参加者がいなくなったので、ゲームを終わります"); reset(T); }
  } else { say(T, `${name} が席を立ちました（${reason}）`); if (!humans(T)) reset(T); }
  fixHost(T);
  T.dirty = true;
}
function fixHost(T) {
  if (T.host && seatIn(T, T.host) >= 0) return;
  T.host = null;
  T.seats.forEach((s) => { if (s && !T.host) { T.host = s.pid; msg(s.pid, "あなたが新しいホストです", "#ffee58"); } });
}
function changed() { TABLES.forEach(markDirty); } // カードの卓は、残りのメッシュの数に合わせて描き直す

// ---- 6. 試合の進行 ----
// sub: setS / setR（初期配置の開拓地 / 街道） roll（サイコロ前） wait（演出中） discard robber steal main free（街道建設カード）
function startGame(T, pid) {
  if (T.phase !== "lobby") return msg(pid, "今は開始できません");
  if (pid !== T.host) return msg(pid, "開始できるのはホストだけです", ORG);
  if (C.lobbyCap - others() < C.minRoom) return say(T, "ほかの卓が混んでいて、盤を出す場所が足りません。ほかの試合が終わってから、もう一度開始してください", ORG);
  var list = [], n = botsOf(T), s;
  for (s = 0; s < 4; s++) if (T.seats[s]) list.push({pid: T.seats[s].pid, name: T.seats[s].name, c: s, bot: false});
  for (s = 0; s < 4 && n > 0; s++) if (!T.seats[s]) { n--; list.push({pid: null, name: "Bot" + (s + 1), c: s, bot: true}); }
  shuffle(list);
  T.players = list.map((x) => ({pid: x.pid, name: x.name, c: x.c, bot: x.bot, res: zero(), dev: [], knights: 0, len: 0, timeouts: 0, mind: 0, whim: rnd(MIND.length - 1), mad: -1, quiet: 0}));
  var kinds = shuffle(MIND.map((m, i) => i));
  T.players.forEach((P, i) => { P.mind = kinds[i % kinds.length]; });
  makeBoard(T);
  T.bank = [BANK, BANK, BANK, BANK, BANK]; T.deck = [];
  DEV.forEach((d, k) => { for (var i = 0; i < d[2]; i++) T.deck.push(k); });
  shuffle(T.deck);
  T.lr = -1; T.la = -1; T.q = []; T.log = []; T.offer = null; T.disc = null; T.dice = null; T.flash = null; T.turnNo = 0; T.free = 0; T.offers = 0; T.rush = false; T.devUsed = false;
  T.order = T.players.map((P, i) => i);
  T.order = T.order.concat(T.order.slice().reverse()); // 1→2→3→4→4→3→2→1
  T.step = 0; T.phase = "play";
  changed();
  say(T, "ゲーム開始  順番: " + T.players.map(cname).join(" → "), MINT);
  T.players.forEach((P) => { if (P.bot) say(T, `${cname(P)} の性格: ${MIND[P.mind].name}（${MIND[P.mind].tip}）`, ccol(P)); });
  say(T, `目標 ${T.rules.vp} 点 / 1 ターン ${T.rules.turn} 秒 / 優勝 ${reward()} コイン（参加費なし）`, ASH);
  setupTurn(T);
}
function reward() { var n = Number(CFG.catanWinReward); return isFinite(n) && n > 0 ? Math.floor(n) : 0; }
function setSub(T, sub) { T.sub = sub; T.botAt = now() + C.botDelayMs; T.dirty = true; }
function setupTurn(T) {
  T.turn = T.order[T.step];
  T.deadline = now() + T.rules.turn * 1000; T.rush = false;
  setSub(T, "setS");
  callTurn(T, "開拓地を置く番です  光っている場所をクリック");
}
function callTurn(T, text) {
  var P = cur(T);
  if (P.bot) return;
  lowText(P.pid, text, 1800);
  sound(P.pid, "levelup", 0.4, 1.1);
}
function placeSetup(T, id) {
  var pi = T.turn;
  if (T.sub === "setS") {
    build(T, pi, "settle", id, true);
    T.setV = id;
    if (T.step >= T.players.length) { // 2 つ目の開拓地のまわりのタイルから 1 枚ずつもらう
      var g = zero();
      GEO.verts[id].ts.forEach((t) => { if (T.tiles[t].r >= 0) g[T.tiles[t].r]++; });
      give(T, pi, g, 1);
      say(T, cname(cur(T)) + " の最初の資源: " + resText(g), ccol(cur(T)));
    }
    setSub(T, "setR");
    return;
  }
  build(T, pi, "road", id, true);
  if (++T.step < T.order.length) return setupTurn(T);
  T.turn = 0;
  beginTurn(T);
}
function beginTurn(T) {
  T.turnNo++;
  T.devUsed = false; T.rush = false; T.offers = 0; T.free = 0; T.offer = null; T.tried = {};
  cur(T).whim = rnd(MIND.length - 1);
  T.deadline = now() + T.rules.turn * 1000;
  setSub(T, "roll");
  if (checkWin(T)) return; // ほかの人の番の間に最長交易路が移って目標に届いていた場合
  callTurn(T, "あなたの番です");
}
function endTurn(T) { if (T.sub !== "main") return; T.turn = (T.turn + 1) % T.players.length; beginTurn(T); }
function later(T, ms, fn) { T.q.push({at: now() + ms, fn}); }
function doRoll(T) {
  if (T.sub !== "roll") return;
  var a = 1 + rnd(6), b = 1 + rnd(6);
  setSub(T, "wait");
  T.dice = [a, b]; T.rolling = now() + C.diceMs;
  soundAll(T, "lowDrum1", 0.35, 1.6);
  later(T, C.diceMs, () => { rolled(T, a + b); });
}
function rolled(T, n) {
  T.seats.forEach((s) => { if (s) bigText(s.pid, n === 7 ? "7  盗賊" : String(n), 1500); });
  if (n !== 7) { produce(T, n); setSub(T, "main"); return; }
  say(T, "サイコロ 7  盗賊が動きます", PINK);
  soundAll(T, "horrorAccent1", 0.35, 1.2);
  T.disc = {};
  T.players.forEach((P, i) => { var k = sum(P.res); if (k > 7) T.disc[i] = Math.floor(k / 2); });
  if (!Object.keys(T.disc).length) { T.disc = null; toRobber(T, "main"); return; }
  say(T, "8 枚以上持っている人は半分捨てます: " + Object.keys(T.disc).map((i) => `${T.players[i].name} ${T.disc[i]} 枚`).join(" / "), ORG);
  T.discAt = now(); T.discEnd = now() + C.discardMs;
  setSub(T, "discard");
}
function discard(T, pi, a) {
  if (T.sub !== "discard" || !T.disc[pi] || sum(a) !== T.disc[pi] || !has(T.players[pi], a)) return false;
  give(T, pi, a, -1);
  delete T.disc[pi];
  say(T, `${cname(T.players[pi])} が ${sum(a)} 枚捨てました`, ASH);
  if (!Object.keys(T.disc).length) { T.disc = null; T.deadline += now() - T.discAt; toRobber(T, "main"); }
  T.dirty = true;
  return true;
}
function toRobber(T, after) { T.after = after; setSub(T, "robber"); callTurn(T, "盗賊を動かすタイルをクリック"); }
function robTargets(T, ti) {
  var out = [];
  GEO.tiles[ti].vs.forEach((v) => { var o = T.V[v]; if (o && o.o !== T.turn && out.indexOf(o.o) < 0 && sum(T.players[o.o].res)) out.push(o.o); });
  return out;
}
function moveRobber(T, ti) {
  if (T.sub !== "robber" || ti === T.robber) return;
  T.robber = ti;
  say(T, `${cname(cur(T))} が盗賊を${T.tiles[ti].r < 0 ? "砂漠" : RES[T.tiles[ti].r][0] + " " + T.tiles[ti].n} のタイルへ動かしました`, ccol(cur(T)));
  T.robTo = robTargets(T, ti);
  if (T.robTo.length > 1) { setSub(T, "steal"); return; }
  steal(T, T.robTo.length ? T.robTo[0] : -1);
}
function steal(T, qi) {
  var P = cur(T), Q = T.players[qi];
  if (Q && sum(Q.res)) {
    var bag = [];
    Q.res.forEach((n, r) => { for (var k = 0; k < n; k++) bag.push(r); });
    var r = bag[rnd(bag.length)];
    Q.res[r]--; P.res[r]++; Q.mad = T.players.indexOf(P); // うばわれた人は覚えている
    say(T, `${cname(P)} が ${cname(Q)} から資源を 1 枚うばいました`, PINK);
    if (!P.bot) msg(P.pid, "うばった資源: " + RES[r][0], YEL);
    if (!Q.bot) { msg(Q.pid, "うばわれた資源: " + RES[r][0], PINK); sound(Q.pid, "horrorAccent1", 0.4, 1.4); }
  }
  setSub(T, T.after);
  checkWin(T);
}
function buyDev(T) {
  var pi = T.turn, P = cur(T);
  if (T.sub !== "main" || !T.deck.length || !has(P, COST.dev)) return;
  give(T, pi, COST.dev, -1);
  var k = T.deck.pop();
  P.dev.push({k, t: T.turnNo});
  say(T, `${cname(P)} が発展カードを買いました（残り ${T.deck.length} 枚）`, ccol(P));
  if (!P.bot) { msg(P.pid, `引いたカード: ${DEV[k][0]}（${DEV[k][3].join("")}）`, YEL); sound(P.pid, "rpgBookFlip1", 0.6, 1); }
  T.dirty = true;
  checkWin(T);
}
// 今そのカードを使えない理由。使えるなら null
function devBad(T, pi, k) {
  var P = T.players[pi], mine = P.dev.filter((d) => d.k === k);
  if (k === 1) return "持っているだけで 1 点になります";
  if (!mine.length) return "このカードは持っていません";
  if (T.turn !== pi) return "自分の番に使えます";
  if (T.sub !== "main" && !(T.sub === "roll" && k === 0)) return T.sub === "roll" ? "サイコロを振ったあとに使えます" : "今は使えません";
  if (T.offer) return "交換の返事を待っています";
  if (T.devUsed) return "発展カードは 1 ターンに 1 枚までです";
  if (!mine.some((d) => d.t < T.turnNo)) return "買ったターンには使えません";
  if (k === 2 && !spots(T, pi, "road").length) return "街道を建てられる場所がありません";
  if (k === 3 && !sum(T.bank)) return "銀行に資源がありません";
  return null;
}
// 発展カードを使う。a: 発見でもらう資源 / r: 独占する資源
function useDev(T, k, a, r) {
  var pi = T.turn, P = cur(T), i;
  if (devBad(T, pi, k)) return false;
  if (k === 3 && (!a || sum(a) !== Math.min(2, sum(T.bank)) || a.some((n, x) => n > T.bank[x]))) return false;
  if (k === 4 && !(r >= 0 && r < 5)) return false;
  for (i = 0; i < P.dev.length; i++) if (P.dev[i].k === k && P.dev[i].t < T.turnNo) { P.dev.splice(i, 1); break; }
  T.devUsed = true;
  say(T, `${cname(P)} が発展カード「${DEV[k][0]}」を使いました`, ccol(P));
  soundAll(T, "rpgBookFlip2", 0.5, 1);
  if (k === 0) { P.knights++; awardArmy(T, pi); if (!checkWin(T)) toRobber(T, T.sub); }
  else if (k === 2) { T.free = 2; setSub(T, "free"); }
  else if (k === 3) { give(T, pi, a, 1); say(T, cname(P) + " が銀行からもらった資源: " + resText(a), ccol(P)); }
  else {
    var n = 0;
    T.players.forEach((Q, qi) => { if (qi !== pi) { n += Q.res[r]; P.res[r] += Q.res[r]; Q.res[r] = 0; } });
    say(T, `${cname(P)} が全員の${RES[r][0]}を独占しました（${n} 枚）`, PINK);
  }
  T.dirty = true;
  return true;
}
function freeRoad(T, id) {
  build(T, T.turn, "road", id, true);
  T.free--;
  if (checkWin(T)) return;
  if (T.free <= 0 || !spots(T, T.turn, "road").length) { T.free = 0; setSub(T, "main"); } else setSub(T, "free");
}
// 選んだ場所に建てる / 盗賊を動かす。kind: road settle city robber
function place(T, pid, kind, id) {
  var pi = T.turn;
  if (T.sub === "setS" || T.sub === "setR") return placeSetup(T, id);
  if (T.sub === "free") return freeRoad(T, id);
  if (kind === "robber") return moveRobber(T, id);
  if (T.sub !== "main" || !has(cur(T), COST[kind]) || spots(T, pi, kind).indexOf(id) < 0) return;
  build(T, pi, kind, id);
  checkWin(T);
}
function checkWin(T) { if (T.phase !== "play" || points(T, T.turn) < T.rules.vp || T.sub === "setS" || T.sub === "setR") return false; finish(T, T.turn); return true; }
function finish(T, wi) {
  T.phase = "over"; T.sub = "over"; T.endAt = now() + C.resultMs; T.q = []; T.offer = null; T.disc = null; T.winner = wi;
  var W = T.players[wi], order = T.players.map((P, i) => i).sort((a, b) => a === wi ? -1 : b === wi ? 1 : points(T, b) - points(T, a));
  T.rank = order;
  say(T, `優勝: ${cname(W)}  ${points(T, wi)} 点`, YEL);
  say(T, order.map((i, k) => `${k + 1}位 ${T.players[i].name} ${points(T, i)}点`).join("  "), YEL);
  order.forEach((i, k) => {
    var P = T.players[i];
    if (P.bot || !P.pid) return;
    dbAdd(P.pid, "catan_play", 1);
    if (!k) { dbAdd(P.pid, "catan_win", 1); if (reward()) msg(P.pid, `優勝コイン +${reward()}（所持 ${dbAdd(P.pid, "coins", reward())}）`, YEL); }
    bigText(P.pid, k ? k + 1 + "位" : "優勝", 3000);
    sound(P.pid, k ? "exp_levelup" : "crowdCheer", 0.6, 1);
    rankAward(P.pid, "board", k, order.length, null);
  });
  T.dirty = true;
}
function reset(T) {
  T.players = []; T.q = []; T.offer = null; T.disc = null; T.dice = null; T.flash = null; T.log = []; T.V = {}; T.E = {};
  T.phase = humans(T) ? "lobby" : "idle"; T.sub = "";
  if (T.phase === "idle") { T.host = null; T.rules = defRules(); clearTable(T); } else makeBoard(T);
  T.dirty = true;
  changed();
}
function defRules() { return {vp: C.def.vp, turn: C.def.turn, bots: C.def.bots}; }

// ---- 7. Bot（時間切れの代打ちにも使う） ----
// 性格。like: 最初の場所選びで好む資源（木 土 羊 麦 鉄）、settle / city / road / dev: 建てたい気持ち、trade: 1 ターンに持ちかける回数、
// margin: 得がこれより大きければ交換する、keep: 手札が 8 枚以上になるのをどれだけ嫌うか、foe: 勝ちそうな人への警戒、raid: 騎士をどれだけ攻めに使うか、
// ask / ok / no / back: 持ちかける・受ける・断る・条件を返すときの言葉
var MIND = [
  {name: "堅実", tip: "都市を大事にして、損な交換はしない", like: [0.9, 0.9, 0.85, 1.25, 1.3], port: 1, settle: 1, city: 1.2, road: 0.5, dev: 0.9, trade: 2, margin: 0.05, keep: 1.8, foe: 1, raid: 0.3,
    ask: "お互いに損のない話です", ok: "それなら安心です", no: "損はしたくないので", back: "この条件なら"},
  {name: "開拓者", tip: "街道をのばして、よい場所を先に取る", like: [1.2, 1.2, 0.95, 1.1, 0.95], port: 1, settle: 1.15, city: 1, road: 1, dev: 0.85, trade: 3, margin: 0.02, keep: 1, foe: 0.8, raid: 0.3,
    ask: "道をのばしたいんだ", ok: "助かる、乗った", no: "今はいらないな", back: "これなら出せる"},
  {name: "商売人", tip: "何度も交換を持ちかけて、港も使う", like: [1, 1, 1, 1.1, 1.05], port: 2.2, settle: 1, city: 1, road: 0.65, dev: 0.9, trade: 5, margin: 0.005, keep: 0.9, foe: 0.7, raid: 0.3,
    ask: "いい取引がありますよ", ok: "まいどあり", no: "もう少し色をつけて", back: "これでどうです"},
  {name: "戦士", tip: "発展カードを集めて、盗賊で攻める", like: [0.8, 0.8, 1.15, 1.2, 1.3], port: 1, settle: 0.95, city: 1, road: 0.5, dev: 1.6, trade: 3, margin: 0.03, keep: 1, foe: 1.1, raid: 1,
    ask: "資源を回してくれ", ok: "話が早いな", no: "断る", back: "これなら受ける"},
  {name: "策士", tip: "首位の人のじゃまをして、交換にも入れない", like: [1, 1, 0.9, 1.15, 1.15], port: 1.2, settle: 1, city: 1.05, road: 0.7, dev: 1.1, trade: 3, margin: 0.03, keep: 1.2, foe: 2.4, raid: 0.6,
    ask: "首位を止めませんか", ok: "計画どおりです", no: "あなたを勝たせる話です", back: "条件を変えましょう"},
  {name: "気まぐれ", tip: "ターンごとに考えが変わる", mix: true, ask: "なんとなく、どう", ok: "気分がいいので", no: "気が乗らないな", back: "こっちがいい"},
];
var PLAIN = {like: [1, 1, 0.9, 1.1, 1.1], port: 1, settle: 1, city: 1, road: 0.6, dev: 1, trade: 3, margin: 0.02, keep: 1, foe: 1, raid: 0.4}; // 時間切れの人の代打ち
function mindOf(P) { var m = P.bot ? MIND[P.mind] : null; return !m ? PLAIN : m.mix ? MIND[P.whim || 0] : m; }
function voice(P, k) { var m = P.bot ? MIND[P.mind] : null; return m ? `${P.name}「${m[k]}」` : P.name; }
function income(T, pi) {
  var g = zero();
  T.tiles.forEach((t, ti) => { if (t.r >= 0 && ti !== T.robber) GEO.tiles[ti].vs.forEach((v) => { var o = T.V[v]; if (o && o.o === pi) g[t.r] += pips(t.n) * (o.city ? 2 : 1); }); });
  return g;
}
function best(list, f) { var b = null, bs = -1e9; list.forEach((x) => { var s = f(x) + Math.random() * 0.02; if (s > bs) { bs = s; b = x; } }); return b; }
// 頂点の良さ: 出やすい目・まだ出ない資源・港。inc: 今の収入
function vertWorth(T, v, inc, m) {
  var s = 0, seen = {}, has2 = (a) => inc[a] || seen[a];
  GEO.verts[v].ts.forEach((ti) => {
    var t = T.tiles[ti];
    if (t.r < 0) return;
    s += pips(t.n) * m.like[t.r] + (has2(t.r) ? 0 : 1.6);
    seen[t.r] = true;
  });
  if ((has2(0) && has2(1)) || (has2(3) && has2(4))) s += 0.8; // 木と土、麦と鉄は、そろうと使いやすい
  T.ports.forEach((p) => { if (p.a === v || p.b === v) s += m.port * (p.r < 0 ? 1.1 : 0.4 + (inc[p.r] || 0) * 0.3); });
  return s;
}
// 街道を伸ばす先の良さ（最初の街道と、行き先が決まらないとき）
function roadWorth(T, e, pi, from) {
  var E = GEO.edges[e], b = 0, inc = income(T, pi), m = mindOf(T.players[pi]);
  [E.a, E.b].forEach((n) => {
    if (n === from || (T.V[n] && T.V[n].o !== pi) || (from === undefined && GEO.verts[n].es.some((x) => T.E[x] && T.E[x].o === pi))) return;
    if (farOk(n, T)) b = Math.max(b, vertWorth(T, n, inc, m));
    GEO.verts[n].nb.forEach((q) => { if (farOk(q, T) && q !== from && !T.E[edgeOf(n, q)]) b = Math.max(b, vertWorth(T, q, inc, m) * 0.7); });
  });
  return b;
}
function edgeOf(a, b) { return GEO.verts[a].es.filter((e) => otherEnd(e, a) === b)[0]; }
// あと何点でどれだけ警戒するか（0〜。手の内の勝利点カードは見えない）
function threat(T, i, m) { var left = T.rules.vp - points(T, i, true); return m.foe * (left <= 2 ? 2 : left <= 4 ? 1 : 0.4 + points(T, i, true) / T.rules.vp); }
function isTop(T, i) { var n = points(T, i, true); return n > 3 && T.players.every((Q, k) => k === i || points(T, k, true) < n); }
// 自分の街道から、あいている場所までの道のり: [{ v, d: 要る街道の数, e: 最初に置く街道 }]
function reach(T, pi, max) {
  var D = {}, Q = [], out = [], v, i;
  for (v = 0; v < GEO.verts.length; v++) if (owns(T, v, pi) || (!T.V[v] && GEO.verts[v].es.some((e) => T.E[e] && T.E[e].o === pi))) { D[v] = {v, d: 0, e: -1}; Q.push(D[v]); }
  for (i = 0; i < Q.length; i++) {
    var x = Q[i];
    if (x.d && farOk(x.v, T)) out.push(x);
    if (x.d >= max) continue;
    GEO.verts[x.v].es.forEach((e) => {
      var n = otherEnd(e, x.v);
      if (T.E[e] || D[n] || T.V[n]) return;
      D[n] = {v: n, d: x.d + 1, e: x.d ? x.e : e}; Q.push(D[n]);
    });
  }
  return out;
}
function lack(P, cost) { return cost.map((n, r) => Math.max(0, n - P.res[r])); }
function mulCost(c, k, d) { return c.map((n, r) => n * k + (d ? d[r] : 0)); }
// 今の盤での見通し。L: 建てたい物の一覧 { kind, id, now: 今払う分, cost: 仕上がるまでの分, v: 点と収入の値打ち }、p: 自分の番までに入る資源の見込み
function outlook(T, pi) {
  var P = T.players[pi], m = mindOf(P), n = T.players.length, inc = income(T, pi), W = {m, inc, rate: [], p: [], L: []}, r, x, left = T.rules.vp - points(T, pi), top = 0;
  T.players.forEach((Q, i) => { if (i !== pi) top = Math.max(top, points(T, i, true)); });
  var late = Math.max(0.15, Math.min(1, (Math.min(left, T.rules.vp - top) - 1) / (T.rules.vp - 3))), win = (k) => k >= left ? 40 : 0; // late: 1 = 序盤（収入が大事）
  for (r = 0; r < 5; r++) W.rate.push(rate(T, pi, r));
  for (r = 0; r < 5; r++) { var side = 0; for (x = 0; x < 5; x++) if (x !== r) side += inc[x] / W.rate[x]; W.p.push(n / 36 * (inc[r] + side * 0.5) + 0.05); }
  var add = (kind, id, now_, cost, v) => { W.L.push({kind, id, now: now_, cost, v}); }, by = (L, f) => L.map((y) => ({y, s: f(y)})).sort((a, b) => b.s - a.s);
  by(spots(T, pi, "settle"), (v) => vertWorth(T, v, inc, m)).slice(0, 2).forEach((z) => add("settle", z.y, COST.settle, COST.settle, (1 + 0.13 * late * z.s) * m.settle + win(1)));
  by(spots(T, pi, "city"), (v) => GEO.verts[v].ts.reduce((a, ti) => { var t = T.tiles[ti]; return a + (t.r < 0 ? 0 : pips(t.n) * m.like[t.r] * (ti === T.robber ? 0.5 : 1)); }, 0))
    .slice(0, 1).forEach((z) => add("city", z.y, COST.city, COST.city, (1 + 0.15 * late * z.s) * m.city + win(1)));
  var roads = LIMIT.road - countOf(T, pi, "road");
  if (countOf(T, pi, "settle") < LIMIT.settle && roads > 0) by(reach(T, pi, Math.min(3, roads)), (y) => (1 + 0.13 * late * vertWorth(T, y.v, inc, m)) * Math.pow(0.86, y.d) - y.d * 0.12)
    .slice(0, 2).forEach((z) => add("road", z.y.e, COST.road, mulCost(COST.road, z.y.d, COST.settle), (z.s + z.y.d * 0.12) * m.settle * (0.8 + 0.2 * m.road)));
  // 最長交易路: あと 3 本までで取れる（または守れる）とき
  var lead = 4, own = T.lr === pi;
  T.players.forEach((Q, i) => { if (i !== pi && (own || T.lr === i)) lead = Math.max(lead, Q.len); });
  var k = own ? (lead >= P.len ? 1 : 0) : lead + 1 - P.len;
  if (k > 0 && k <= Math.min(3, roads)) {
    var E = spots(T, pi, "road").map((e) => { T.E[e] = {o: pi}; var len = roadLen(T, pi); delete T.E[e]; return {e, len}; }).sort((a, b) => b.len - a.len)[0];
    if (E && E.len > P.len) add("road", E.e, COST.road, mulCost(COST.road, k), (own ? 1 : (2 + (T.lr >= 0 ? 0.4 * threat(T, T.lr, m) : 0)) * Math.pow(0.75, k - 1)) * m.road + (own ? 0 : win(2)));
  }
  if (T.deck.length) {
    var kn = (T.la >= 0 && T.la !== pi ? T.players[T.la].knights + 1 : 3) - P.knights - P.dev.filter((d) => d.k === 0).length;
    add("dev", 0, COST.dev, COST.dev, (0.75 + (T.la !== pi && kn > 0 && kn <= 3 ? 0.75 / kn : 0) + (left <= 2 ? 0.4 : 0)) * m.dev);
  }
  return W;
}
// res から cost までそろうのにかかる、自分のターン数の見込み。余った資源は銀行・港で足りない分に回せる
function eta(W, res, cost) {
  var t = [], swap = 0, r, l, k, sum2 = 0;
  for (r = 0; r < 5; r++) { l = cost[r] - res[r]; t.push(l > 0 ? l : 0); if (l < 0) swap += Math.floor(-l / W.rate[r]); }
  while (swap-- > 0) { k = -1; for (r = 0; r < 5; r++) if (t[r] && (k < 0 || t[r] / W.p[r] > t[k] / W.p[k])) k = r; if (k < 0) return 0; t[k]--; sum2 += 0.05; }
  for (l = 0, r = 0; r < 5; r++) { k = t[r] / W.p[r]; sum2 += k * 0.3; if (k > l) l = k; }
  return l * 0.7 + sum2;
}
// 手札の値打ち: 一番よい計画と 2 番目の計画に、どれだけ早く届くか。skip: 今やってしまう計画
function handVal(W, res, skip) {
  var a = 0, b = 0, n = 0, kinds = 0, i, s;
  for (i = 0; i < W.L.length; i++) { if (W.L[i] === skip) continue; s = W.L[i].v / (1 + 0.45 * eta(W, res, W.L[i].cost)); if (s > a) { b = a; a = s; } else if (s > b) b = s; }
  for (i = 0; i < 5; i++) { n += res[i]; if (res[i]) kinds++; }
  return a + b * 0.35 + 0.03 * Math.min(n, 7) + 0.02 * kinds - (n > 7 ? (n - 7) * 0.05 * W.m.keep : 0);
}
function moved(res, plus, minus) { return res.map((n, r) => n + plus[r] - minus[r]); }
function one(r, n) { var a = zero(); a[r] = n === undefined ? 1 : n; return a; }
// 相手がその資源を持っていそうな度合い（0〜1）。手札の中身は見えないので、枚数と出やすさから考える
function likely(T, qi, r) { var inc = income(T, qi), n = sum(T.players[qi].res); return n ? 1 - Math.pow(1 - (inc[r] + 0.6) / (sum(inc) + 3), n) : 0; }
function botRobber(T) {
  var pi = T.turn, m = mindOf(T.players[pi]), W = outlook(T, pi), all = GEO.tiles.map((t, i) => i).filter((i) => i !== T.robber);
  return best(all, (ti) => {
    var s = 0, t = T.tiles[ti], hands = 0;
    GEO.tiles[ti].vs.forEach((v) => {
      var o = T.V[v];
      if (!o) return;
      if (o.o === pi) { s -= 4 * (pips(t.n) + 0.5) * (o.city ? 2 : 1); return; }
      s += (threat(T, o.o, m) + (T.players[pi].mad === o.o ? 0.3 : 0)) * (pips(t.n) + 0.5) * (o.city ? 2 : 1);
      hands = Math.max(hands, Math.min(8, sum(T.players[o.o].res)));
    });
    return s + hands * (0.25 + 0.4 * m.raid) + (t.r >= 0 && hands ? Math.max(0, 1 - W.p[t.r]) : 0);
  });
}
function botVictim(T) {
  var pi = T.turn, m = mindOf(T.players[pi]), W = outlook(T, pi), base = handVal(W, T.players[pi].res);
  return best(T.robTo, (i) => {
    var inc = income(T, i), all = sum(inc) + 3, s = 0;
    for (var r = 0; r < 5; r++) s += (inc[r] + 0.6) / all * (handVal(W, moved(T.players[pi].res, one(r), zero())) - base);
    return s * 4 + threat(T, i, m) + Math.min(8, sum(T.players[i].res)) * 0.1 * (0.5 + m.raid);
  });
}
function autoDiscard(T, pi, n) {
  var res = T.players[pi].res.slice(), out = zero(), W = outlook(T, pi);
  while (n-- > 0) { var r = best([0, 1, 2, 3, 4].filter((x) => res[x] > 0), (x) => handVal(W, moved(res, zero(), one(x))) + res[x] * 0.01); res[r]--; out[r]++; }
  return out;
}

// ---- 交渉 ----
// 交換で自分がどれだけ得をするか。払えないときは -9
function tradeGain(T, pi, W, get, out) { var a = moved(T.players[pi].res, get, out); return a.some((n) => n < 0) ? -9 : handVal(W, a) - handVal(W, T.players[pi].res); }
// 相手 qi と交換するときに、最低でもほしい得。勝ちそうな人・前にうばってきた人には厳しい
function needFor(T, pi, qi, m) {
  var P = T.players[pi], left = T.rules.vp - points(T, qi, true), ahead = points(T, qi, true) - points(T, pi, true);
  return m.margin + (left <= 1 ? 3 : left <= 2 ? 0.4 * m.foe : 0) + (ahead > 1 ? 0.02 * ahead * m.foe : 0) + (m.foe > 2 && isTop(T, qi) ? 0.5 : 0) + (P.mad === qi ? 0.05 : 0) + (T.players.length === 2 ? 0.12 : 0);
}
function has1(a) { return a.some((n) => n > 0); }
// 来た提案への返事: "yes"、{ give, get }（条件を変えた案）、または断る理由
function botReply(T, pi) {
  var o = T.offer, P = T.players[pi], m = mindOf(P), W = outlook(T, pi), need = needFor(T, pi, o.from, m), g = tradeGain(T, pi, W, o.give, o.get), res = T.players[o.from].res, L = [];
  if (g > need) return "yes";
  if (need > 1 || (m.foe > 2 && isTop(T, o.from))) return "警戒しています";
  // もう 1 枚もらう・渡す枚数を減らす・別の資源と替える、のうち、相手の負担が軽くて自分も得をする案
  var inc = income(T, o.from), can = (x, n) => inc[x] || o.give[x] ? sum(res) >= sum(o.give) + n : false;
  for (var x = 0; x < 5; x++) {
    if (!o.get[x] && can(x, 1)) L.push([moved(o.give, one(x), zero()), o.get, 1]);
    if (o.get[x] && sum(o.get) > 1) L.push([o.give, moved(o.get, zero(), one(x)), 0.6]);
    for (var y = 0; y < 5; y++) if (o.give[y] && x !== y && !o.get[x] && can(x, 0)) L.push([moved(o.give, one(x), one(y)), o.get, 0.4]);
  }
  L = L.filter((c) => { c.g = has1(c[0]) && has1(c[1]) ? tradeGain(T, pi, W, c[0], c[1]) : -9; return c.g > need && c.g < 30; });
  if (!L.length) return has(P, o.get) ? "割に合いません" : "今は出せません";
  var c = best(L, (q) => -q[2] + Math.min(0.3, q.g) * 0.5);
  return {give: c[0], get: c[1]};
}
// 自分の番の Bot が持ちかける案。自分の得と、だれかが受けそうな度合いの両方で選ぶ
function botOffer(T, pi, W) {
  var P = T.players[pi], m = W.m, tried = T.tried || (T.tried = {}), base = handVal(W, P.res), L = [], r, x, y;
  if (T.offers >= Math.min(m.trade, C.maxOffers) || T.players.length < 2) return null;
  var ask = [0, 1, 2, 3, 4].map((k) => { // その資源を出してくれそうな度合い
    return 1 - T.players.reduce((a, Q, i) => i === pi || needFor(T, pi, i, m) > 1 ? a : a * (1 - likely(T, i, k) * 0.7), 1);
  }), like = [0, 1, 2, 3, 4].map((k) => 1 / (1 + T.players.reduce((a, Q, i) => i === pi ? a : a + income(T, i)[k], 0) / 3 / (T.players.length - 1)));
  var push = (g, w, n) => {
    var key = g.join("") + ">" + w.join("");
    if (tried[key] || !has(P, g)) return;
    var gain = handVal(W, moved(P.res, w, g)) - base;
    if (gain <= m.margin) return;
    var love = 0; g.forEach((c, k) => { love += c * (0.3 + like[k]); });
    L.push({g, w, s: Math.min(gain, 2) * Math.max(0.05, Math.min(1, ask[r] * (0.25 + love * 0.6) * Math.pow(0.6, n - 1) * Math.pow(0.7, tried["w" + r] || 0)))});
  };
  for (r = 0; r < 5; r++) {
    if (ask[r] < 0.08) continue;
    for (x = 0; x < 5; x++) {
      if (x === r || !P.res[x]) continue;
      push(one(x), one(r), 1); push(one(x, 2), one(r), 1);
      if (P.res[x] > 1) push(one(x, 2), one(r, 2), 2);
      for (y = x + 1; y < 5; y++) if (y !== r) push(moved(one(x), one(y), zero()), one(r), 1);
    }
  }
  var q = L.length ? best(L, (z) => z.s) : null;
  return q && q.s > 0.3 / m.trade ? q : null; // だれも受けそうにない話は持ちかけない
}
function botPropose(T, pi, W) {
  var q = botOffer(T, pi, W);
  if (!q || !propose(T, pi, q.g, q.w)) return false;
  T.tried[q.g.join("") + ">" + q.w.join("")] = true;
  for (var r = 0; r < 5; r++) if (q.w[r]) T.tried["w" + r] = (T.tried["w" + r] || 0) + 1;
  return true;
}
// 条件を返してきた人の中から、Bot が一番得になる案を選ぶ（なければ null）
function bestBack(T) {
  var o = T.offer, pi = o.from, W = outlook(T, pi), b = null, bs = 0;
  for (var i in o.back) { var c = o.back[i], g = tradeGain(T, pi, W, c.get, c.give) - needFor(T, pi, Number(i), W.m); if (o.st[i] === "back" && has(T.players[i], c.get) && g > bs) { bs = g; b = Number(i); } }
  return b;
}

// ---- 自分の番 ----
// 発展カードを使うか
function botDev(T, pi, W) {
  var P = T.players[pi], m = W.m, r, base = handVal(W, P.res);
  if (!devBad(T, pi, 0)) {
    var need = (T.la >= 0 && T.la !== pi ? T.players[T.la].knights + 1 : 3) - P.knights, hand = P.dev.filter((d) => d.k === 0).length;
    if (income(T, pi).join() !== incomeFree(T, pi).join() || (T.la !== pi && need <= hand) || hand > 1 || T.players.some((Q, i) => i !== pi && T.rules.vp - points(T, i, true) <= 2) || Math.random() < m.raid) return useDev(T, 0) || true;
  }
  if (T.sub !== "main") return false;
  if (!devBad(T, pi, 2) && W.L.some((g) => g.kind === "road")) return useDev(T, 2);
  if (!devBad(T, pi, 3) && sum(T.bank) > 1) {
    var c = null, cs = 0;
    for (r = 0; r < 5; r++) for (var x = r; x < 5; x++) {
      var a = moved(one(r), one(x), zero());
      if (a.some((n, k) => n > T.bank[k])) continue;
      var s = handVal(W, moved(P.res, a, zero())) - base;
      if (s > cs && W.L.some((g) => g.kind !== "dev" && has({res: moved(P.res, a, zero())}, g.now) && !has(P, g.now))) { cs = s; c = a; }
    }
    if (c && useDev(T, 3, c)) return true;
  }
  if (!devBad(T, pi, 4)) {
    var b = -1, bs = 0.45;
    for (r = 0; r < 5; r++) {
      var n = 0;
      T.players.forEach((Q, i) => { if (i !== pi) { var inc = income(T, i); n += sum(Q.res) * (inc[r] + 0.6) / (sum(inc) + 3); } }); // 手札は見えないので、出やすさから見積もる
      n = Math.floor(n);
      var v = n < 2 ? 0 : handVal(W, moved(P.res, one(r, n), zero())) - base + 0.08 * n;
      if (v > bs) { bs = v; b = r; }
    }
    if (b >= 0) return useDev(T, 4, null, b);
  }
  return false;
}
// 今払える中で、やったほうがよい建設（待ったほうがよければ null）
function botBuildNow(W, res) {
  var base = handVal(W, res), b = null, bs = 0;
  W.L.forEach((g) => {
    if (!has({res}, g.now)) return;
    var a = moved(res, zero(), g.now), rest = moved(g.cost, zero(), g.now), s;
    s = g.kind === "road" ? Math.max(g.v / (1 + 0.45 * eta(W, a, rest)), handVal(W, a, g)) + 0.35 * Math.min(g.v / (1 + 0.45 * eta(W, a, rest)), handVal(W, a, g)) + 0.12 * W.m.road : g.v + handVal(W, a, g);
    s -= base;
    if (s > bs) { bs = s; b = g; }
  });
  return b;
}
// 銀行・港と交換して、今すぐ建てられるようにする（手札が多いときは、近づくだけでもよい）
function botBank(T, pi, W) {
  var P = T.players[pi], res = P.res, base = handVal(W, res), b = null, bs = 0;
  W.L.forEach((g) => {
    var lack = g.now.map((n, r) => Math.max(0, n - res[r])), m = sum(lack), can = 0;
    if (!m) return;
    var over = res.map((n, r) => Math.max(0, n - g.now[r]));
    over.forEach((n, r) => { can += Math.floor(n / W.rate[r]); });
    if (!can || (can < m && sum(res) <= 7)) return;
    var r = lack.indexOf(Math.max.apply(null, lack));
    if (!T.bank[r]) return;
    over.forEach((n, x) => {
      if (n < W.rate[x] || x === r) return;
      var a = moved(res, one(r), one(x, W.rate[x])), s = (can >= m ? g.v * 0.5 : 0) + handVal(W, a) - base + n * 0.01;
      if (can >= m && !botBuildNow(W, moved(res, lack, zero()))) return;
      if (s > bs) { bs = s; b = [one(x, W.rate[x]), one(r)]; }
    });
  });
  return !!b && doBank(T, pi, b[0], b[1]);
}
// 自分の番の Bot: 1 回呼ばれるごとに 1 つだけ行動する
function botMain(T) {
  var pi = T.turn, P = cur(T), W = outlook(T, pi);
  if (P.dev.length && botDev(T, pi, W)) return;
  var g = botBuildNow(W, P.res);
  if (g) { if (g.kind === "dev") return buyDev(T); return botBuild(T, g.kind, g.id); }
  if (botPropose(T, pi, W) || botBank(T, pi, W)) return;
  endTurn(T);
}
function incomeFree(T, pi) { var k = T.robber, g; T.robber = -1; g = income(T, pi); T.robber = k; return g; } // 盗賊がいないときの収入
function botBuild(T, kind, id) { build(T, T.turn, kind, id); checkWin(T); }
// 今の場面を 1 つ進める（Bot の番と、時間切れの人の代わり）
function auto(T, isBot) {
  var pi = T.turn, P = cur(T), m = mindOf(P), inc, L;
  switch (T.sub) {
    case "setS": inc = income(T, pi); return placeSetup(T, best(spots(T, pi, "settle", true), (v) => vertWorth(T, v, inc, m)));
    case "setR": return placeSetup(T, best(spots(T, pi, "road", T.setV), (e) => roadWorth(T, e, pi, T.setV)));
    case "roll":
      if (isBot && !devBad(T, pi, 0) && income(T, pi).join() !== incomeFree(T, pi).join()) return useDev(T, 0); // 自分のタイルに盗賊がいる
      return doRoll(T);
    case "robber": return moveRobber(T, botRobber(T));
    case "steal": return steal(T, botVictim(T));
    case "free":
      L = spots(T, pi, "road");
      if (!L.length) { T.free = 0; return setSub(T, "main"); }
      var W = outlook(T, pi), g = W.L.filter((x) => x.kind === "road").sort((a, b) => b.v - a.v)[0];
      return freeRoad(T, g ? g.id : best(L, (e) => roadWorth(T, e, pi)));
    case "main": return isBot ? botMain(T) : endTurn(T);
  }
}
function toBot(T, pi) { var P = T.players[pi], pid = P.pid; say(T, P.name + " は時間切れが続いたので Bot に交代します", ORG); stand(pid, "時間切れ"); }
function timers(T) {
  var t = now(), P = cur(T), i;
  while (T.q.length && T.q[0].at <= t && T.phase === "play") T.q.shift().fn();
  if (T.phase !== "play" || T.q.length) return;
  if (T.sub === "discard") {
    for (i in T.disc) {
      var Q = T.players[i];
      if (Q.bot ? t >= T.botAt : t >= T.discEnd) { if (!Q.bot) msg(Q.pid, "時間切れのため、自動で捨てました", ORG); discard(T, Number(i), autoDiscard(T, Number(i), T.disc[i])); return; }
    }
    return;
  }
  if (T.offer) {
    var o = T.offer, end = t >= o.until || (!P.bot && t >= T.deadline), W = waiting(T);
    if (!end && t < o.botAt) return;
    for (i = 0; i < W.length && !end; i++) if (T.players[W[i]].bot) { o.botAt = t + 500; var a = botReply(T, W[i]); return answer(T, W[i], a === "yes", typeof a === "string" ? null : a, a); }
    if (!end && (W.length || !P.bot)) return; // 人の返事や、条件を返された人の決定を待つ
    if (end) W.forEach((k) => { T.players[k].quiet = (T.players[k].quiet || 0) + 1; });
    if (P.bot) { i = bestBack(T); if (i !== null) return takeBack(T, i); }
    endOffer(T, end && !backs(T).length ? "返事の時間が終わりました" : "条件が合いませんでした");
    return;
  }
  if (P.bot) {
    if (t < T.botAt) return;
    T.botAt = t + C.botDelayMs;
    auto(T, true);
    T.dirty = true;
    return;
  }
  if (!T.rush && t >= T.deadline) { T.rush = true; if (++P.timeouts >= C.maxTimeouts) return toBot(T, T.turn); msg(P.pid, "時間切れのため、自動でターンを終わります（続くと Bot に交代します）", ORG); }
  if (T.rush) auto(T, false);
}

// ---- 8. メッシュ（上限の管理・見える人の制御） ----
// MESHES: eid -> その卓
var COUNT = 0, MESHES = {}, PRIV = {}, SIGN = {}, TAGKEY = {}, HIT = {}, VISKEY = {}, FULL = false;
// あと何体作れるか（ほかのゲームの分を引いた残り）
function others() { return MESH_COUNT + BG.meshCount() + MONO.meshCount() + LIFE.meshCount() + AIM.count(); }
function room() { return Math.min(C.maxMeshes, C.lobbyCap - others()) - COUNT; }
// col: [赤, 緑, 青, 自分で光る強さ（なければ C.glow）]
function boxOpts(z, col) { return glowBox(z[0], z[1], z[2], col.slice(0, 3), col[3] || C.glow); }
// z: [幅, 高さ, 奥行き]、look: RGB か ブロック名、p: [x, 底の y, z]、pid: この人だけに見せる
function mk(z, look, p, pid, sign) {
  if (room() <= 0) { FULL = true; return null; }
  var id = typeof look === "string" ? newMesh("BloxdBlock", {blockName: look, size: z}) : newMesh("Box", boxOpts(z, look));
  if (id == null) { FULL = true; return null; }
  COUNT++;
  MESHES[id] = TB.slice().sort((a, b) => Math.abs(a.cx - p[0]) + Math.abs(a.cz - p[2]) - Math.abs(b.cx - p[0]) - Math.abs(b.cz - p[2]))[0];
  if (pid) PRIV[id] = pid;
  if (sign) SIGN[id] = sign;
  mov(id, p, z[1]);
  setAll(id, "canAttack", false); setAll(id, "canSee", false);
  pids().forEach((q) => { if (sees(q, id)) setSee(q, id, true); });
  return id;
}
function mov(id, p, h) { if (id !== null) setPos(id, p[0], meshY(p[1], h), p[2]); }
function del(id) {
  if (id == null || !MESHES[id]) return;
  dropMesh(id);
  delete MESHES[id]; delete PRIV[id]; delete SIGN[id]; delete TAGKEY[id]; delete HIT[id];
  COUNT = Math.max(0, COUNT - 1);
}
function setHit(id, k) {
  if (id === null) return;
  var isNew = !HIT[id];
  HIT[id] = k;
  if (isNew) { setAll(id, "interactable", true); setAll(id, "interactionPrompt", "選ぶ"); }
}
// 1 行の名札。幅 w に収まるいちばん大きい文字にする
function tag(id, parts, bg, w, max) {
  if (id === null) return;
  var X = C.text, n = 0, o = null;
  if (parts) {
    parts.forEach((p) => { n += emLen(p.str); });
    var px = fitPx(X, Math.max(0.6, n), w, max);
    o = {content: parts.map((p) => ({str: p.str, style: {color: p.style.color, fontWeight: "700", fontSize: px + "px"}})), backgroundColor: bg, fit: [X, w, max]};
  }
  var k = JSON.stringify(o);
  if (TAGKEY[id] === k) return;
  TAGKEY[id] = k;
  setAll(id, "nameTagInfo", o);
}
// 見える人: その卓に座っている人だけ。どこにも座っていない人には、入口の案内（SIGN 1: みんなに / 2: 座っていない人にだけ）
function elsewhere(pid) { return seatedElse(pid, CATAN); } // ほかのゲームに座っている
function sees(pid, id) { var T = tableOf(pid); if (T || (showOthers() && !elsewhere(pid))) return SIGN[id] !== 2 && (!T || MESHES[id] === T) && (!PRIV[id] || PRIV[id] === pid); return !!SIGN[id] && !elsewhere(pid); }
function refreshVis() {
  pids().forEach((pid) => {
    var T = tableOf(pid), key = T ? "t" + T.i : elsewhere(pid) ? "0" : "s";
    if (VISKEY[pid] === key) return;
    VISKEY[pid] = key;
    for (var id in MESHES) setSee(pid, id, sees(pid, id));
  });
}
// 盤の上の位置（u: 右, v: 手前, h: 盤の面からの高さ）→ ワールド座標
function at(T, u, v, h) { return [T.cx + u, T.oy + 1 + (h || 0), T.cz - v]; }
// 名札はメッシュより少し上・奥に出るので、(u, v) に重なって見えるようにずらした位置
function lab(T, u, v, h) { var K = C.camera, k = C.text.lift / (K.height - 1); return at(T, u - u * k, v + (K.back - v) * k + C.text.back, h); }
function mkText(T, u, v, h, pid, sign) { return mk([0.04, 0.02, 0.04], pid ? B.mark2 : B.mark, lab(T, u, v, h), pid, sign); }

// ---- 9. 盤と駒を描く ----
var BC = {};
function setB(x, y, z, name) { putBlock(BC, x, y, z, name); }
// 盤のまわりのボタンを置く範囲（u, v の最小・最大）
var MAT = {u0: -15, u1: 12, v0: -8, v1: 11};
function onMat(T, x, z) { return x >= T.cx + MAT.u0 && x < T.cx + MAT.u1 && z >= T.cz - MAT.v1 && z < T.cz - MAT.v0; }
function seatAt(T, x, z) { for (var s = 0; s < T.seatPos.length; s++) if (Math.floor(T.seatPos[s][0]) === x && Math.floor(T.seatPos[s][2]) === z) return s; return -1; }
function initTables() {
  resolveBlocks();
  (CFG.catanTables || []).forEach((d, i) => {
    var b = d.base || (i ? null : (catanAnnex() || {}).base);
    if (!b) return;
    var T = {
      i: TB.length, name: d.name || C.title, bx: b[0], oy: b[1], bz: b[2], cx: b[0] + 6, cz: b[2] + 6, ready: false,
      seats: [null, null, null, null], host: null, phase: "idle", sub: "", rules: defRules(), players: [], q: [], log: [], V: {}, E: {}, tiles: [], ports: [],
      land: [], landKey: null, num: [], names: [], pm: {}, pub: {}, turn: 0, lod: 0, dirty: true,
    };
    // 座席: 奥に 2 つ、手前に 2 つ（ボタンに体が重ならないよう、少し離す）
    T.seatPos = (d.seats || [[-4, -9.5], [4, -9.5], [-4, 12.5], [4, 12.5]].map((s) => [T.cx + s[0] + 0.5, T.oy + 1, T.cz - s[1]])).slice(0, 4);
    TB.push(T);
  });
}
function buildTable(T) {
  try { if (api.getBlock(T.bx, T.oy, T.bz) === "Unloaded") return; } catch (e) { return; }
  for (var x = T.cx + MAT.u0; x < T.cx + MAT.u1; x++) for (var z = T.cz - MAT.v1; z < T.cz - MAT.v0; z++) {
    var dx = Math.max(T.bx - x, x - T.bx - 11), dz = Math.max(T.bz - z, z - T.bz - 11), d = Math.max(dx, dz);
    for (var y = T.oy + 1; y <= T.oy + 3; y++) setB(x, y, z, "Air");
    setB(x, T.oy, z, d <= 0 ? B.sea : d === 1 ? B.frame : B.mat);
  }
  T.seatPos.forEach((s, i) => setB(Math.floor(s[0]), Math.floor(s[1]) - 1, Math.floor(s[2]), B.p[i])); // 席の色 = プレイヤーの色
  T.ready = true;
}
// だれもいない間と、混んでいるときのタイルは、本物のブロックで描く（ふだんは海に戻す）
function island(T, on, live) {
  var look = "0213432104512340210";
  [3, 4, 5, 4, 3].forEach((n, r) => {
    for (var i = 0; i < n; i++) {
      var q0 = [0, 3, 7, 12, 16][r] + i, k = !live ? Number(look.charAt(q0)) : T.tiles[q0].r < 0 ? 5 : T.tiles[q0].r, x = T.cx - n + 2 * i, z = T.cz + 3 - 2 * r;
      for (var q = 0; q < 4; q++) setB(x + (q & 1), T.oy, z + (q >> 1), on ? B["isle" + k] : B.sea);
    }
  });
}
// 六角形 1 枚: 幅のちがう箱を重ねて、ななめの辺を段で表す（メッシュは回せないため）
var STEPS = [[[2.02, 1.22], [1.35, 1.88], [0.68, 2.25]], [[2.02, 1.27], [1.1, 2.06]], []];
function drawLand(T) {
  var key = T.phase === "idle" ? "" : T.boardNo + ":" + T.lod;
  if (T.landKey === key) return;
  T.landKey = key;
  T.land.concat(T.num, T.names).forEach(del);
  T.land = []; T.num = []; T.names = [];
  island(T, !key || T.lod > 1, !!key);
  if (!key) return;
  T.tiles.forEach((t, i) => {
    var G = GEO.tiles[i], col = t.r < 0 ? DESERT[2] : RES[t.r][2];
    STEPS[T.lod].forEach((s, k) => T.land.push(mk([s[0], 0.08 + 0.004 * k, s[1]], col, at(T, G.u, G.v))));
    T.num[i] = t.n || T.lod ? mkText(T, G.u, G.v + (T.lod ? 0 : 0.2), 0.1) : null;
    T.names[i] = T.lod ? null : mkText(T, G.u, G.v - (t.n ? 0.66 : 0.1), 0.1);
    // 資源の小さな飾り（木・れんが・羊・干し草・岩・サボテン）
    var D = t.r < 0 ? DESERT[5] : RES[t.r][5];
    if (!T.lod) T.land.push(mk(D.slice(1), pickBlock([D[0]]), at(T, G.u - 0.66, G.v + 0.34, 0.08)));
  });
  T.ports.forEach((p) => {
    var E = GEO.edges[p.e], G = GEO.tiles[E.ts[0]], nu = E.u - G.u, nv = E.v - G.v, two = p.r >= 0, u = E.u + nu * (Math.abs(nu) > 0.9 ? 0.72 : 0.75), v = E.v + nv * 0.95, R = two ? RES[p.r] : null, id;
    if (two && T.lod > 1) { id = mkText(T, u, v, 0.05); T.land.push(id); tag(id, [S(R[0] + " ", R[3]), S("2:1")], R[4], 2.1, 32); }
    else if (two) {
      id = mkText(T, u, v - 0.3, 0.05); T.land.push(id); tag(id, [S(R[0], R[3])], R[4], 1.4, 32);
      id = mkText(T, u, v + 0.3, 0.05); T.land.push(id); tag(id, [S("2:1")], R[4], 1.4, 34);
    } else { id = mkText(T, u, v, 0.05); T.land.push(id); tag(id, [S("3:1")], "#14324a", 1.4, 38); }
    // 港につながる 2 つの頂点へ桟橋を出す
    if (!T.lod) [p.a, p.b].forEach((a) => { var q = GEO.verts[a]; T.land.push(mk([0.22, 0.07, 0.22], B.pier, at(T, q.u + (u - q.u) * 0.26, q.v + (v - q.v) * 0.26))); });
  });
}
// 数字と資源の名前。6 と 8 は赤、出た目のタイルは光らせる
function drawNumbers(T) {
  if (T.phase === "idle") return;
  var fl = T.flash && T.flash.until > now() ? T.flash.n : 0;
  T.tiles.forEach((t, i) => {
    var rob = T.phase !== "lobby" && T.robber === i, R = t.r < 0 ? DESERT : RES[t.r], hot = pips(t.n) === 5, on = fl && t.n === fl && !rob, nm = rob ? S("盗賊", "#ff9d94") : S(R[0], R[3]);
    if (T.names[i]) tag(T.names[i], [nm], rob ? "#000000" : R[4], 1.32, 40);
    if (T.num[i]) tag(T.num[i], t.n ? (T.lod ? [nm, S(" ")] : []).concat([S(t.n, on ? "#ffff66" : hot ? "#ff6f61" : WHITE)]) : [nm], on ? "#8a4b00" : "#15191d", T.lod ? 1.9 : 1.3, T.lod ? 36 : hot ? 58 : 40 + 3 * pips(t.n));
  });
}
// 街道・開拓地・都市・盗賊。今あるべき物と比べて、違う所だけ作り直す
function drawPieces(T) {
  var want = {}, k;
  function piece(key, sig, parts) { want[key] = {sig, parts}; }
  if (T.phase === "play" || T.phase === "over") {
    for (k in T.E) roadParts(T, Number(k), piece);
    for (k in T.V) houseParts(T, Number(k), piece);
    var G = GEO.tiles[T.robber], c = B.robber, u = G.u + 0.62, v = G.v + 0.36;
    piece("rob", T.robber, T.lod ? [[[0.42, 0.7, 0.42], c, at(T, u, v)]] : [[[0.46, 0.14, 0.46], c, at(T, u, v)], [[0.26, 0.5, 0.26], c, at(T, u, v, 0.14)], [[0.34, 0.26, 0.34], c, at(T, u, v, 0.6)]]);
  }
  for (k in T.pm) if (!want[k] || want[k].sig !== T.pm[k].sig) { T.pm[k].ids.forEach(del); delete T.pm[k]; }
  for (k in want) if (!T.pm[k]) {
    var ids = want[k].parts.map((p) => mk(p[0], p[1], p[2]));
    if (ids.some((x) => x === null)) { ids.forEach(del); continue; } // 足りないときは次の描画でやり直す
    T.pm[k] = {sig: want[k].sig, ids};
  }
}
function roadParts(T, e, piece) {
  var E = GEO.edges[e], a = GEO.verts[E.a], b = GEO.verts[E.b], o = T.E[e].o, c = B.p[T.players[o].c], parts = [];
  if (Math.abs(a.u - b.u) < 0.1) parts.push([[0.2, 0.2, 0.84], c, at(T, E.u, E.v, 0.08)]);
  else (T.lod ? [[0.5, 0.62, 0.34]] : [[0.22, 0.32, 0.2], [0.5, 0.32, 0.2], [0.78, 0.32, 0.2]]).forEach((q) => parts.push([[q[1], 0.2, q[2]], c, at(T, a.u + (b.u - a.u) * q[0], a.v + (b.v - a.v) * q[0], 0.08)]));
  piece("e" + e, o + ":" + T.lod, parts);
}
function houseParts(T, v, piece) {
  var q = GEO.verts[v], o = T.V[v], c = B.p[T.players[o.o].c], P = (du, dv, h) => at(T, q.u + du, q.v + dv, 0.08 + h);
  var parts = o.city
    ? T.lod > 1 ? [[[0.6, 0.7, 0.44], c, P(0, 0, 0)]] : [[[0.66, 0.34, 0.44], c, P(0, 0, 0)], [[0.3, 0.62, 0.36], c, P(0.18, 0, 0.3)]].concat(T.lod ? [] : [[[0.18, 0.1, 0.24], B.robber, P(0.18, 0, 0.92)], [[0.2, 0.08, 0.3], B.robber, P(-0.17, 0, 0.34)]])
    : [[[0.42, 0.32, 0.42], c, P(0, 0, 0)]].concat(T.lod ? [] : [[[0.24, 0.2, 0.42], c, P(0, 0, 0.32)]]);
  piece("v" + v, o.o + (o.city ? "c" : "s") + T.lod, parts);
}

// 全員に見える文字: いちばん上の案内板とサイコロ
var ROLLV = {u: 8.15, v: 4.6};
function drawPublic(T) {
  var L = {}, t = now();
  function text(k, u, v, w, parts, bg, max, h, sign) { L[k] = {u, v, w, parts, bg, max, h: h || 0.1, sign}; }
  if (T.phase === "idle") {
    // 立っている人が横から読むので、縦に並べて浮かせる
    text("a", 0, 0, 9, [S(T.name, YEL)], "#14324a", 90, 2.4, 1);
    text("b", 0, 0, 12, [S("盤をクリックして座る", WHITE), S("（2〜4 人・1 人でも Bot と遊べる）", "#b9d6ea")], "#14324a", 50, 1.2, 1);
  } else {
    if (T.phase === "lobby" && !showOthers()) text("b", 0, 0, 12, humans(T) < 4 ? [S("盤をクリックして参加", WHITE), S(`（いま ${humans(T)} 人・もうすぐ始まります）`, "#b9d6ea")] : [S("満席です", "#ffb59b")], "#14324a", 50, 1.2, 2);
    text("a", 0, -6.5, 17, guide(T), "#10202c", 58);
    if (T.dice && T.phase !== "lobby") {
      var roll = T.rolling > t, d = roll ? [1 + rnd(6), 1 + rnd(6)] : T.dice;
      text("s", ROLLV.u, ROLLV.v - 2.15, 4, [S(roll ? "・・・" : d[0] + d[1], !roll && d[0] + d[1] === 7 ? PINK : "#ffe57a")], "#15191d", 190);
      text("d0", ROLLV.u - 0.85, ROLLV.v, 1.8, [S(d[0])], "#a11d26", 120);
      text("d1", ROLLV.u + 0.85, ROLLV.v, 1.8, [S(d[1])], "#a11d26", 120);
    }
  }
  var k, m;
  for (k in T.pub) if (!L[k]) { del(T.pub[k].id); (T.pub[k].box || []).forEach(del); delete T.pub[k]; }
  for (k in L) {
    m = T.pub[k];
    var at0 = [L[k].u, L[k].v, L[k].h, L[k].sign].join();
    if (!m || m.at !== at0) {
      if (m) del(m.id);
      m = T.pub[k] = {at: at0, id: mkText(T, L[k].u, L[k].v, L[k].h, null, L[k].sign)};
      if (m.id === null) { delete T.pub[k]; continue; }
    }
    tag(m.id, L[k].parts, L[k].bg, L[k].w, L[k].max);
  }
}
// 今することの短い説明
function guide(T) {
  if (T.phase === "lobby") return [S(T.name, YEL), S(`  参加 ${humans(T)} 人 + Bot ${botsOf(T)} 人  `), S("ホストが「ゲーム開始」を押すと始まります", MINT)];
  if (T.phase === "over") return [S("優勝  ", YEL), S(cname(T.players[T.winner]), ccol(T.players[T.winner])), S(`  ${points(T, T.winner)} 点`, YEL)];
  var P = cur(T), a = [S(cname(P), ccol(P)), S(" の番  ")];
  if (T.sub === "discard") return [S("7 が出た  ", PINK), S(Object.keys(T.disc).map((i) => T.players[i].name).join("・") + " が捨てるカードを選んでいます", WHITE), S("  残り " + secsLeft(T.discEnd), YEL)];
  a.push(S(T.offer ? "交換の返事を待っています" : {setS: "開拓地を置く", setR: "街道を置く", roll: "サイコロを振る", wait: "サイコロ", robber: "盗賊を動かす", steal: "うばう相手を選ぶ", main: "建設・交換", free: `無料の街道を置く（あと ${T.free} 本）`}[T.sub] || "", MINT));
  if (!P.bot) a.push(S("  残り " + secsLeft(T.offer ? Math.min(T.offer.until, T.deadline) : T.deadline), YEL));
  return a;
}
// 卓のメッシュを全部消す（だれもいなくなったとき）
function clearTable(T) {
  T.land.concat(T.num, T.names).forEach(del);
  T.land = []; T.num = []; T.names = []; T.landKey = null;
  for (var k in T.pm) T.pm[k].ids.forEach(del);
  for (k in T.pub) del(T.pub[k].id);
  T.pm = {}; T.pub = {}; T.lod = 0;
}
// 盤の細かさ。0: 全部 / 1: 飾りなし / 2: タイルは本物のブロック、ボタンは文字だけ。混んでいるほど簡単にする
function setLod(T, n) { if (T.phase !== "idle" && T.lod !== n) { T.lod = n; T.dirty = true; changed(); } }
function shrink() { FULL = false; TB.forEach((T) => setLod(T, Math.min(2, T.lod + 1))); }
function level() { var o = others(); return o > C.others[1] ? 2 : o > C.others[0] ? 1 : 0; }
// 0.5 秒ごと: 混み具合が続いたら細かさを変える（減らすのは早く、戻すのはゆっくり）
function crowd(T, ms) {
  var n = level();
  if (T.phase === "idle" || n === T.lod) { T.lodMs = 0; return; }
  T.lodMs = (T.lodMs || 0) + ms;
  if (T.lodMs < (n > T.lod ? 1000 : 12000)) return;
  T.lodMs = 0;
  setLod(T, n);
}

// ---- 10. 手元の操作 UI（本人にだけ見える 3D ボタン） ----
var UI = {}; // pid -> { items, zones, key, mode, page, sel, give, get, pick, dev }
var COL = {go: [46, 150, 74], act: [44, 96, 176], warn: [186, 58, 50], plain: [84, 96, 108], off: [58, 62, 68], panel: [22, 34, 46]};
var CHIP = {go: "#1d6b34", act: "#1f4f94", warn: "#8c2720", plain: "#3b4650", off: "#2a2f34", sel: "#c2410c", num: "#5b1a86"};
var PV = {u: -10.2, w: 6.8, v0: -6, d: 12}; // 左の表（場所・大きさ）
var ROW = {act: 6.95, hand: 8.45};              // 手前の段: 行動ボタン / 手札

function uiOf(pid) { return UI[pid] || (UI[pid] = {items: {}, zones: [], key: "", mode: ""}); }
function setMode(U, m) { U.mode = m; U.give = zero(); U.get = zero(); U.pick = zero(); }
// 今、盤の上の場所を選ぶ場面なら { kind, list }。list は選べる場所の番号
function choices(T, pid, U) {
  if (T.phase !== "play" || T.offer) return null;
  var pi = playerIn(T, pid), kind = null, list, G;
  if (pi !== T.turn || pi < 0) return null;
  if (T.sub === "setS") { kind = "settle"; list = spots(T, pi, "settle", true); }
  else if (T.sub === "setR") { kind = "road"; list = spots(T, pi, "road", T.setV); }
  else if (T.sub === "free") { kind = "road"; list = spots(T, pi, "road"); }
  else if (T.sub === "robber") { kind = "robber"; list = GEO.tiles.map((t, i) => i).filter((i) => i !== T.robber); }
  else if (T.sub === "main" && COST[U.mode] && U.mode !== "dev") { kind = U.mode; list = spots(T, pi, kind); }
  if (!kind) return null;
  G = kind === "robber" ? GEO.tiles : kind === "road" ? GEO.edges : GEO.verts;
  return {kind, list, G, forced: T.sub !== "main"};
}
// 光らせる形 { w, d: 枠の大きさ, parts: [[幅, 高さ, 奥行き, 右へ, 手前へ]], seg: クリックを受ける線, r: 線からの近さ }
function spotShape(T, kind, id, few) {
  var g, a, b, x, y;
  if (kind === "robber") { g = GEO.tiles[id]; return {w: 1.5, d: 1.7, parts: [[1.3, 0.03, 1.5, 0, 0]], seg: [g.u, g.v, g.u, g.v], r: 1.04}; }
  if (kind !== "road") { g = GEO.verts[id]; x = kind === "city" ? 0.84 : 0.46; return {w: x + 0.1, d: x + 0.1, parts: [[x, kind === "city" ? 0.08 : 0.16, x, 0, 0]], seg: [g.u, g.v, g.u, g.v], r: 0.6}; }
  g = GEO.edges[id]; a = GEO.verts[g.a]; b = GEO.verts[g.b]; x = b.u - a.u; y = b.v - a.v;
  var up = Math.abs(x) < 0.1;
  return {
    w: up ? 0.4 : 0.96, d: up ? 0.96 : 0.72, seg: [g.u - x * 0.28, g.v - y * 0.28, g.u + x * 0.28, g.v + y * 0.28], r: 0.36,
    parts: up ? [[0.26, 0.16, 0.84, 0, 0]] : few && T.lod < 1 ? [-0.27, 0, 0.27].map((q) => [0.32, 0.16, 0.26, x * q, y * q]) : [[0.56, 0.16, 0.4, 0, 0]],
  };
}
// クリックした点 (u, v) から、その場所までの距離。届かなければ null
function spotDist(q, u, v) {
  var s = q.seg, x = s[2] - s[0], y = s[3] - s[1], n = x * x + y * y, k = n ? Math.max(0, Math.min(1, ((u - s[0]) * x + (v - s[1]) * y) / n)) : 0, dx = u - s[0] - x * k, dy = v - s[1] - y * k, d = Math.sqrt(dx * dx + dy * dy);
  return d <= q.r ? d : null;
}
// 場所の名前（光を出せなかったときに、画面の右のボタンへ出す）: 「木6・羊9・麦4 の角」
function spotName(T, kind, id) {
  function tile(i) { var t = T.tiles[i]; return t.r < 0 ? "砂漠" : RES[t.r][0] + t.n; }
  return kind === "robber" ? tile(id) + " のタイル" : (kind === "road" ? GEO.edges : GEO.verts)[id].ts.map(tile).join("・") + (kind === "road" ? " のふち" : " の角");
}
// 押せない理由（建設ボタン用）
function buildBad(T, pi, kind) {
  var P = T.players[pi], miss = lack(P, COST[kind]);
  if (kind !== "dev" && countOf(T, pi, kind) >= LIMIT[kind]) return `${KIND_JA[kind]}はもう全部使いました（${LIMIT[kind]} 個まで）`;
  if (kind === "dev" && !T.deck.length) return "発展カードは売り切れです";
  if (sum(miss)) return "資源が足りません: " + resText(miss);
  if (kind !== "dev" && !spots(T, pi, kind).length) return kind === "city" ? "都市にできる開拓地がありません" : kind === "settle" ? "建てられる場所がありません（自分の街道の先で、ほかの開拓地から 2 辺以上はなれた所だけ）" : "街道をのばせる場所がありません";
  return null;
}
// その人に出す物の一覧。{ k, u, v, w, d, box, lines: [{ p: 文字, v: ずれ, max }], bg, hit, off }
function layout(T, pid, U) {
  var L = [], pi = playerIn(T, pid), P = pi >= 0 ? T.players[pi] : null, host = T.host === pid, i, r;
  function add(k, u, v, w, d, o) { o.k = k; o.u = u; o.v = v; o.w = w; o.d = d; L.push(o); return o; }
  // 箱つきの大きいボタン（1〜2 行）
  function big(k, u, v, w, d, c, a, b, off) {
    var tc = off ? "#aeb8c0" : WHITE, ln = [{p: [S(a, tc)], v: b ? -0.35 : 0, max: b ? 44 : 54}];
    if (b) ln.push({p: typeof b === "string" ? [S(b, off ? "#aeb8c0" : "#ffe57a")] : b, v: 0.36, max: 33});
    return add(k, u, v, w, d, {box: COL[off ? "off" : c], lines: ln, bg: off ? CHIP.off : CHIP[c], hit: k, off: off || ""});
  }
  // 文字だけの小さいボタン・説明
  function chip(k, u, v, w, d, c, text, max, off) { return add(k, u, v, w, d, {lines: [{p: [S(text, off ? "#aeb8c0" : WHITE)], v: 0, max: max || 44}], bg: CHIP[off ? "off" : c], hit: k, off: off || ""}); }
  function note(k, u, v, w, parts, max, bg) { return add("t:" + k, u, v, w, 1, {lines: [{p: typeof parts === "string" ? [S(parts)] : parts, v: 0, max: max || 40}], bg: bg || "#16222e"}); }
  function panel(title, col) { add("panel", PV.u, PV.v0 + PV.d / 2, PV.w, PV.d, {box: COL.panel, lines: [], low: true}); note("title", PV.u, PV.v0 + 0.62, PV.w - 0.2, [S(title, col || YEL)], 46); }
  // 資源ごとの行。cols: [{ key, a: 枚数の並び, max: 上限の並び }]（－ 枚数 ＋）
  function resRows(v0, cols, label) {
    for (var x = 0; x < 5; x++) {
      var v = v0 + x * 1.22, u0 = PV.u - PV.w / 2;
      note("r" + x, u0 + 0.92, v, 1.8, label(x), 38, RES[x][4]);
      cols.forEach((c, ci) => {
        var u = u0 + 1.88 + ci * 2.45 + (cols.length < 2 ? 1.1 : 0), n = c.a[x];
        chip(c.key + "-:" + x, u + 0.35, v, 0.8, 1.12, "plain", "－", 40, n ? "" : "0 枚です");
        note(c.key + x, u + 1.18, v, 0.9, [S(n, n ? "#ffe57a" : "#c3ccd3")], 50);
        chip(c.key + "+:" + x, u + 2.02, v, 0.8, 1.12, "act", "＋", 40, n < c.max[x] ? "" : "これ以上は増やせません");
      });
    }
  }
  // ---- 左下: 遊び方・席を立つ ----
  chip("help", -12.75, ROW.hand, 1.6, 1.1, "plain", "遊び方", 34);
  chip("leave", -11, ROW.hand, 1.85, 1.1, U.leaveAt > now() ? "warn" : "plain", U.leaveAt > now() ? "本当に？" : "席を立つ", 34);

  // ---- 開始前: ルール ----
  if (T.phase === "lobby") {
    var only = host ? "" : "ルールを変えられるのはホストだけです", h = humans(T), n = botsOf(T);
    panel("ルール設定");
    [["vp", "目標勝利点", C.vpOpts, "点", T.rules.vp], ["turn", "1 ターンの制限時間", C.turnOpts, "秒", T.rules.turn], ["bots", "Bot の人数", C.botOpts, "人", n]].forEach((o, k) => {
      note("o" + k, PV.u, -4.1 + k * 2.75, 6.5, o[1], 38);
      var w = 6.6 / o[2].length;
      o[2].forEach((x, j) => {
        var on = x === o[4], bad = o[0] === "bots" && (h + x < 2 || h + x > 4) ? "合計が 2〜4 人になるように選んでください" : only && !on ? only : "";
        chip(`o:${o[0]}:${x}`, PV.u + (j - (o[2].length - 1) / 2) * w, -2.85 + k * 2.75, w - 0.12, 1.15, on ? "sel" : "act", x + (o[2].length > 4 ? "" : o[3]), 44, on ? "" : bad);
      });
    });
    note("sum", PV.u, 4.15, 6.5, [S(`合計 ${h + n} 人`, WHITE), S("  参加費なし", MINT)], 38);
    note("win", PV.u, 5.15, 6.5, [S(`優勝すると ${reward()} コイン`, YEL)], 38);
    big("start", 0, ROW.act + 0.2, 7, 1.7, "go", "ゲーム開始", null, host ? "" : "ホストが押すと始まります");
    return L;
  }
  if (T.phase === "over") {
    panel("結果");
    T.rank.forEach((x, k) => note("k" + k, PV.u, -4 + k * 1.3, 6.5, [S(k + 1 + "位  ", YEL), S(T.players[x].name, ccol(T.players[x])), S(`  ${points(T, x)} 点`)], 42));
    note("next", PV.u, 3, 6.5, "このあと、もう一度遊べます", 34);
    return L;
  }
  if (!P) return L;

  // ---- 手札（資源 5 種類 + 持っている発展カード） ----
  var devs = [0, 2, 3, 4, 1].map((k) => [k, P.dev.filter((d) => d.k === k).length]).filter((d) => d[1]), mine = pi === T.turn && !T.offer, main = mine && T.sub === "main", u = -(5 * 1.86 + devs.length * 2.3) / 2;
  if (devs.length > 3) u = -9.95; // 左下のボタンに重ならないようにする
  for (r = 0; r < 5; r++, u += 1.86) add("card:" + r, u + 0.93, ROW.hand, 1.78, 1.2, {box: RES[r][2], lines: [{p: [S(RES[r][0] + " ", RES[r][3]), S(P.res[r], P.res[r] ? WHITE : "#b4bec5")], v: 0, max: 50}], bg: RES[r][4], hit: "card:" + r, off: main ? "" : "自分の番に押すと、交換の画面が開きます"});
  devs.forEach((d) => {
    var ok = !devBad(T, pi, d[0]);
    add("dev:" + d[0], u + 1.15, ROW.hand, 2.2, 1.2, {box: ok ? [150, 84, 190] : [92, 72, 110], lines: [{p: [S(DEV[d[0]][0], ok ? WHITE : "#d8cce6"), S(" " + d[1], "#ffe57a")], v: 0, max: 40}], bg: "#3d1d57", hit: "dev:" + d[0], off: ""});
    u += 2.3;
  });

  // ---- 交換の提案が来ている ----
  var o = T.offer;
  if (o && o.from !== pi && o.st[pi] !== "out") {
    var A = T.players[o.from], st = o.st[pi];
    panel("交換の提案", "#ffe57a");
    note("from", PV.u, -4.1, 6.5, [S(cname(A), ccol(A)), S(" から")], 42);
    note("g0", PV.u, -2.7, 6.5, [S("もらえる", MINT)], 38); note("g1", PV.u, -1.75, 6.5, resText(o.give), 48);
    note("w0", PV.u, -0.4, 6.5, [S("渡す", "#ffb59b")], 38); note("w1", PV.u, 0.55, 6.5, resText(o.get), 48);
    if (st === "wait") {
      note("sec", PV.u, 1.9, 6.5, [S(`残り ${secsLeft(o.until)} 秒`, YEL)], 36);
      big("yes", PV.u - 1.66, 3.9, 3.2, 1.6, "go", "ACCEPT", "承諾する", has(P, o.get) ? "" : "渡す資源が足りません");
      big("no", PV.u + 1.66, 3.9, 3.2, 1.6, "warn", "DECLINE", "断る");
      var mo = moreOf(o), mr = mo.give.map((n, x) => n > o.give[x] ? x : -1).filter((x) => x >= 0)[0];
      big("more", PV.u, 5.32, 6.5, 1, "act", RES[mr][0] + " もう 1 枚ほしい", null, has(P, o.get) ? "" : "渡す資源が足りません");
    } else note("sec", PV.u, 2.4, 6.5, st === "back" ? "条件を返しました" : "断りました", 40);
    return L;
  }
  if (o && o.from === pi) {
    panel(backs(T).length ? "条件を返されました" : "返事を待っています", "#ffe57a");
    note("g", PV.u, -4, 6.5, [S("渡す: ", "#ffb59b"), S(resText(o.give))], 40); note("w", PV.u, -2.9, 6.5, [S("欲しい: ", MINT), S(resText(o.get))], 40);
    i = 0;
    T.players.forEach((Q, qi) => {
      if (qi === pi) return;
      var v = -1.75 + i++ * 1.6, b = o.back[qi];
      if (o.st[qi] === "back") big("swap:" + qi, PV.u, v + 0.25, 6.5, 1.5, "go", "この条件で交換", [S(Q.name + ": ", "#ffe57a"), S(resText(b.give) + " → " + resText(b.get), WHITE)], has(P, b.give) ? "" : "渡す資源が足りません");
      else { note("q" + qi, PV.u, v, 6.5, [S(cname(Q), ccol(Q)), S(o.st[qi] === "no" ? "  断りました" : "  考えています")], 38); if (o.why[qi]) note("y" + qi, PV.u, v + 0.75, 6.5, [S(o.why[qi], "#cfd8e6")], 30); }
    });
    note("sec", PV.u, 3.25, 6.5, [S(`残り ${secsLeft(o.until)} 秒`, YEL)], 36);
    big("cancel", PV.u, 4.75, 4, 1.4, "plain", "取り消す");
    return L;
  }
  // ---- 7: 捨てるカードを選ぶ ----
  if (T.sub === "discard") {
    if (!T.disc[pi]) return L;
    var left = T.disc[pi] - sum(U.pick);
    panel(`カードを ${T.disc[pi]} 枚捨てる`, "#ff9d94");
    note("left", PV.u, -4.25, 6.5, [S(left ? `あと ${left} 枚えらぶ` : "「捨てる」を押してください", left ? WHITE : MINT), S("  残り " + secsLeft(T.discEnd), YEL)], 38);
    resRows(-2.95, [{key: "p", a: U.pick, max: P.res.map((x, k) => left ? x : U.pick[k])}], (x) => [S(RES[x][0] + " ", RES[x][3]), S(P.res[x] - U.pick[x])]);
    big("auto", PV.u - 1.66, 4.3, 3.2, 1.4, "plain", "おまかせ"); big("disc", PV.u + 1.66, 4.3, 3.2, 1.4, "warn", "捨てる", null, left ? `あと ${left} 枚えらんでください` : "");
    return L;
  }
  if (!mine) return L;
  if (T.sub === "roll" && U.mode !== "card") { big("roll", 0, ROW.act, 7, 1.5, "go", "サイコロを振る"); return L; }
  // ---- 盗賊: うばう相手 ----
  if (T.sub === "steal") {
    panel("だれから 1 枚うばう？", "#ff9d94");
    T.robTo.forEach((q, k) => { var Q = T.players[q]; big("steal:" + q, PV.u, -3.4 + k * 1.9, 6.6, 1.6, "act", cname(Q), `資源 ${sum(Q.res)} 枚 / ${points(T, q, true)} 点`); });
    return L;
  }
  // ---- 盤の上の、光っている場所をクリックして選ぶ ----
  var ch = choices(T, pid, U);
  if (ch) {
    panel({robber: "盗賊を動かすタイル", city: "都市にする開拓地", settle: "開拓地を建てる場所", road: T.sub === "free" ? "無料の街道の場所" : "街道を建てる場所"}[ch.kind], "#ffe57a");
    note("how1", PV.u, -4.2, 6.5, [S("盤の "), S("光っている" + (ch.kind === "robber" ? "タイル" : "場所"), "#ffff8a"), S(" を")], 42);
    note("how2", PV.u, -3.15, 6.5, "クリックすると" + (ch.kind === "robber" ? "動きます" : ch.kind === "city" ? "都市になります" : "建ちます"), 42);
    note("cnt", PV.u, -1.6, 6.5, [S("選べる場所  ", "#cfd8e6"), S(ch.list.length, "#ffe57a"), S(" か所", "#cfd8e6")], 40);
    ({robber: ["置いたタイルは資源が出ない", "となりの相手から 1 枚うばう"], city: ["もらえる資源が 2 枚になる", "勝利点は 1 点から 2 点へ"], settle: ["となりのタイルの資源がもらえる", "ほかの開拓地から 2 辺以上はなす"], road: ["自分の街道か開拓地につなげる", "街道 5 本から最長交易路"]})[ch.kind]
      .forEach((s, k) => note("tip" + k, PV.u, 0.2 + k * 1.05, 6.5, [S(s, "#b9d6ea")], 34));
    if (!ch.forced) big("back", PV.u, 4.6, 4, 1.5, "plain", "やめる");
    var few = ch.list.length * 3 <= C.spot.many[T.lod];
    ch.list.forEach((id) => {
      var g = ch.G[id], q = spotShape(T, ch.kind, id, few);
      add("s:" + id, g.u, g.v, q.w, q.d, {lines: [], glow: q.parts, block: ch.list.length * q.parts.length > C.spot.many[T.lod], spot: q, name: spotName(T, ch.kind, id), hit: "at:" + id, off: ""});
    });
    return L;
  }
  // ---- 発展カードの説明と「使う」 ----
  if (U.mode === "card") {
    var bad = devBad(T, pi, U.dev);
    panel("発展カード", "#d7b3ff");
    note("nm", PV.u, -3.9, 6.5, [S(DEV[U.dev][0], WHITE)], 58, "#3d1d57");
    DEV[U.dev][3].forEach((s, k) => note("d" + k, PV.u, -2.3 + k * 1, 6.5, s, 40));
    if (bad) note("bad", PV.u, 1.3, 6.5, [S(bad, "#ffb59b")], 34);
    big("back", PV.u - 1.66, 4.6, 3.2, 1.5, "plain", "戻る");
    big("use", PV.u + 1.66, 4.6, 3.2, 1.5, "go", U.dev === 3 || U.dev === 4 ? "資源を選ぶ" : "使う", null, bad || "");
    return L;
  }
  if (U.mode === "plenty") {
    var want = Math.min(2, sum(T.bank)), rest = want - sum(U.pick);
    panel(`発見: 資源を ${want} 枚もらう`, "#d7b3ff");
    note("left", PV.u, -4.25, 6.5, rest ? `あと ${rest} 枚えらぶ` : "「もらう」を押してください", 38);
    resRows(-2.95, [{key: "p", a: U.pick, max: T.bank.map((x, k) => rest ? x : U.pick[k])}], (x) => [S(RES[x][0], RES[x][3])]);
    big("back", PV.u - 1.66, 4.6, 3.2, 1.5, "plain", "戻る"); big("take", PV.u + 1.66, 4.6, 3.2, 1.5, "go", "もらう", null, rest ? `あと ${rest} 枚えらんでください` : "");
    return L;
  }
  if (U.mode === "mono") {
    panel("独占: 集める資源", "#d7b3ff");
    RES.forEach((R, x) => add("mono:" + x, PV.u, -3.9 + x * 1.5, 6.4, 1.35, {box: R[2], lines: [{p: [S(R[0], R[3]), S(" を全員から集める")], v: 0, max: 44}], bg: R[4], hit: "mono:" + x, off: ""}));
    big("back", PV.u, 4.6, 3.2, 1.5, "plain", "戻る");
    return L;
  }
  // ---- 交換 ----
  if (U.mode === "trade") {
    var u0 = PV.u - PV.w / 2, bb = bankBad(T, pi, U.give, U.get), pb = offerBad(T, pi, U.give, U.get), any = sum(U.give) + sum(U.get);
    panel("TRADE  トレード", "#ffe57a");
    note("hg", u0 + 3.05, -4.25, 2.4, [S("渡す", "#ffb59b")], 42); note("hw", u0 + 5.5, -4.25, 2.4, [S("欲しい", MINT)], 42);
    note("hr", u0 + 0.93, -4.25, 1.75, [S("銀行", "#cfd8e6")], 34);
    resRows(-3.1, [{key: "g", a: U.give, max: P.res.map((x, k) => U.get[k] ? 0 : x)}, {key: "w", a: U.get, max: [0, 1, 2, 3, 4].map((k) => U.give[k] ? 0 : BANK)}],
      (x) => [S(RES[x][0], RES[x][3]), S((x === 1 ? "" : " ") + rate(T, pi, x) + ":1")]);
    note("why", PV.u, 2.95, 6.6, any ? [S(bb ? bb : "銀行・港とすぐに交換できます", bb ? "#ffcf9e" : MINT)] : "＋ と － で枚数を決める", 32);
    big("bank", PV.u - 1.66, 4.05, 3.2, 1.25, "act", "銀行・港と交換", null, bb || ""); big("send", PV.u + 1.66, 4.05, 3.2, 1.25, "go", "全員に提案", null, pb || "");
    big("back", PV.u - 1.66, 5.4, 3.2, 1.05, "plain", "戻る"); big("clear", PV.u + 1.66, 5.4, 3.2, 1.05, "plain", "0 に戻す");
    return L;
  }
  // ---- 行動ボタン ----
  if (main) {
    var cost = (k) => COST[k].reduce((a, n, x) => { if (n) { if (a.length) a.push(S(" ")); a.push(S(RES[x][0] + (n > 1 ? n : ""), RES[x][3])); } return a; }, []);
    [["road", "街道"], ["settle", "開拓地"], ["city", "都市"], ["dev", "発展カード"]].forEach((b, k) => big("do:" + b[0], (k - 2.5) * 3.4, ROW.act, 3.28, 1.5, "act", b[1], cost(b[0]), buildBad(T, pi, b[0])));
    big("do:trade", 1.5 * 3.4, ROW.act, 3.28, 1.5, "go", "TRADE", "トレード", sum(P.res) ? "" : "資源を持っていません");
    big("do:end", 2.5 * 3.4, ROW.act, 3.28, 1.5, "warn", "ターン終了", "次の人へ");
  }
  return L;
}
// 混んでいるとき用: 箱をなくして文字だけにし、手札は 1 行にまとめる
function lighten(L, T, pid) {
  var pi = playerIn(T, pid), hand = [], mid = L.filter((x) => x.k === "card:2")[0];
  L = L.filter((x) => !/^card:/.test(x.k) && !(x.off && /^([pgw][-+]|o):/.test(x.k)));
  L.forEach((x) => { if (!x.box || x.k === "panel") return; x.box = null; x.lines = [{p: x.lines[0].p, v: 0, max: x.lines[0].max}]; });
  if (mid) { RES.forEach((R, r) => hand.push(S(R[0] + " ", R[3]), S(T.players[pi].res[r] + "  ", WHITE))); L.push({k: "t:hand", u: mid.u, v: ROW.hand, w: 9, d: 1.1, lines: [{p: hand, v: 0, max: 44}], bg: "#16222e"}); }
  return L;
}
// 今の場面に合う一覧を作り、押せる場所を更新する
function relay(T, pid, U) {
  // 手番や場面が変わったら、開いていた画面を閉じる
  var key = [T.phase, T.turnNo, T.turn, T.sub, T.free, T.step, !!T.offer].join("|");
  if (U.key !== key) { U.key = key; setMode(U, ""); }
  var L = layout(T, pid, U);
  if (T.lod > 1) L = lighten(L, T, pid);
  U.zones = L.filter((x) => x.hit);
  return L;
}
// 置ける場所の光の色。lit: 明るいとき
function spotLook(lit, block) { return block ? (lit ? B.spot1 : B.spot0) : (lit ? C.spot.on : C.spot.off).concat(1); }
// 光を明るい色と暗い色で交互に切り替える（点滅）
function pulse(U, lit) {
  if (U.lit === lit) return;
  U.lit = lit;
  for (var k in U.items) (U.items[k].glow || []).forEach((q) => {
    var look = spotLook(lit, q.block);
    if (q.id !== null) reshape(q.id, q.block ? "BloxdBlock" : "Box", q.block ? {blockName: look, size: q.z} : boxOpts(q.z, look));
  });
}
function drawUi(pid) {
  var T = tableOf(pid), U = uiOf(pid), L, want = {}, k, lots = false, t = now();
  if (!T) return dropUi(pid);
  L = relay(T, pid, U);
  L.forEach((x) => { want[x.k] = true; });
  U.miss = [];
  L.forEach((x) => { if (x.block || (x.spot && x.spot.r > 1)) lots = true; }); // 数が多いときと、タイルごと光らせるときはゆっくり
  pulse(U, Math.floor(t / (C.spot.ms * (lots ? 2 : 1))) % 2 === 0);
  for (k in U.items) if (!want[k]) { killItem(U.items[k]); delete U.items[k]; }
  L.forEach((x) => {
    var it = U.items[x.k], sig = JSON.stringify([x.u, x.v, x.w, x.d, x.box, x.lines, x.bg, x.glow, x.block]), geo = [x.u, x.v, x.w, x.d, !!x.box, x.lines.length, !!x.block, x.glow].join();
    if (it && it.sig === sig) return;
    if (it && it.geo !== geo) { killItem(it); it = null; }
    if (!it) it = U.items[x.k] = {geo, box: null, txt: [], col: ""};
    var y = x.low ? 0.02 : 0.05, bad = false;
    if (x.box) {
      if (it.box === null) { it.box = mk([x.w, 0.06, x.d], x.box, at(T, x.u, x.v, y), pid); it.col = x.box.join(); if (it.box === null) bad = true; else if (x.hit) setHit(it.box, x.hit); }
      else if (it.col !== x.box.join()) { it.col = x.box.join(); reshape(it.box, "Box", boxOpts([x.w, 0.06, x.d], x.box)); }
    }
    if (x.glow) {
      if (!it.glow) it.glow = [];
      x.glow.forEach((g, j) => {
        var z = g.slice(0, 3), q = it.glow[j];
        if (!q) q = it.glow[j] = {id: null, z, block: x.block};
        if (q.id === null) { q.id = mk(z, spotLook(U.lit, x.block), at(T, x.u + g[3], x.v + g[4], 0.1), pid); if (q.id === null) bad = true; else setHit(q.id, x.hit); }
      });
    }
    x.lines.forEach((l, j) => {
      if (it.txt[j] == null) { it.txt[j] = mkText(T, x.u, x.v + l.v, x.h || 0.12, pid); if (it.txt[j] === null) { bad = true; return; } if (x.hit) setHit(it.txt[j], x.hit); }
      tag(it.txt[j], l.p, x.bg, x.box ? x.w * 0.94 : x.w, l.max); // 文字は箱より手前に浮いて少し大きく見えるので、箱の中に収まるように
    });
    it.sig = bad ? "" : sig; // 作れなかった物は次の描画でやり直す
    if (bad && x.hit && !x.off) U.miss.push({id: x.hit, t: x.name || x.lines[0].p.map((q) => q.str).join("")});
  });
}
function killItem(it) { del(it.box); it.txt.forEach(del); (it.glow || []).forEach((q) => del(q.id)); }
function dropUi(pid) { var U = UI[pid]; if (!U) return; for (var k in U.items) killItem(U.items[k]); delete UI[pid]; }

// ボタンを押したときの処理
function press(pid, id) {
  var T = tableOf(pid), U = UI[pid];
  if (!T || !U) return;
  relay(T, pid, U); // 描き直す前に手番が変わっていても、古いボタンは効かない
  var z = U.zones.filter((x) => x.hit === id)[0], a = id.split(":"), n = Number(a[1]), pi = playerIn(T, pid), P = pi >= 0 ? T.players[pi] : null, ch;
  if (!z) return; // もう出ていないボタン
  if (z.off) return msg(pid, z.off, ORG);
  if (P) P.timeouts = 0;
  click(pid, 0.4, 1.2);
  function step(arr, d) { arr[n] = Math.max(0, arr[n] + d); }
  switch (a[0]) {
    case "help": HELP.forEach((h, i) => msg(pid, h, i ? SILV : YEL)); break;
    case "leave":
      if (T.phase !== "play" || U.leaveAt > now()) { stand(pid, "席を立つ"); after(); return; }
      U.leaveAt = now() + 5000; msg(pid, "5 秒以内にもう一度押すと席を立ちます（Bot が引き継ぎます）", ORG); break;
    case "o":
      if (T.host !== pid || T.rules[a[1]] === Number(a[2])) break;
      T.rules[a[1]] = Number(a[2]);
      say(T, "ルール変更: " + {vp: `目標勝利点 ${a[2]} 点`, turn: `制限時間 ${a[2]} 秒`, bots: `Bot ${a[2]} 人`}[a[1]], ASH); break;
    case "start": startGame(T, pid); break;
    case "roll": doRoll(T); break;
    case "do":
      if (a[1] === "end") endTurn(T); else if (a[1] === "dev") buyDev(T); else setMode(U, a[1]);
      break;
    case "back": setMode(U, U.mode === "plenty" || U.mode === "mono" ? "card" : ""); break;
    case "at": // 光っている場所をクリック: すぐに建てる（ダブルクリックで続けて置かないように間を空ける）
      ch = choices(T, pid, U);
      if (!ch || ch.list.indexOf(n) < 0 || now() - (U.putAt || 0) < 500) break;
      U.putAt = now();
      setMode(U, "");
      place(T, pid, ch.kind, n); break;
    case "steal": if (T.sub === "steal" && T.robTo.indexOf(n) >= 0) steal(T, n); break;
    case "card": setMode(U, "trade"); if (P.res[n]) U.give[n] = 1; break;
    case "dev": setMode(U, "card"); U.dev = n; break;
    case "use": if (U.dev === 3 || U.dev === 4) setMode(U, U.dev === 3 ? "plenty" : "mono"); else useDev(T, U.dev); break;
    case "take": if (useDev(T, 3, U.pick)) setMode(U, ""); break;
    case "mono": if (useDev(T, 4, null, n)) setMode(U, ""); break;
    case "p-": step(U.pick, -1); break;
    case "p+": step(U.pick, 1); break;
    case "g-": step(U.give, -1); break;
    case "g+": step(U.give, 1); break;
    case "w-": step(U.get, -1); break;
    case "w+": step(U.get, 1); break;
    case "auto": U.pick = autoDiscard(T, pi, T.disc[pi]); break;
    case "disc": discard(T, pi, U.pick); break;
    case "clear": setMode(U, "trade"); break;
    case "bank": if (doBank(T, pi, U.give, U.get)) { setMode(U, "trade"); sound(pid, "exp_collect", 0.5, 1); } break;
    case "send": propose(T, pi, U.give, U.get); break;
    case "cancel": endOffer(T, T.players[pi].name + " が提案を取り消しました"); break;
    case "yes": answer(T, pi, true); break;
    case "no": answer(T, pi, false); break;
    case "more": answer(T, pi, false, moreOf(T.offer)); break;
    case "swap": takeBack(T, n); break;
  }
  T.dirty = true;
  if (tableOf(pid)) drawUi(pid);
}
function zoneRect(T, z) { return [T.cx + z.u - z.w / 2, T.cx + z.u + z.w / 2, T.cz - z.v - z.d / 2, T.cz - z.v + z.d / 2]; }
// カーソルの下のボタン。盤の上の置ける場所は、いちばん近い所を選ぶ
function zoneAt(T, pid, b) {
  var U = UI[pid], P = AIM.point(pid, T.oy + 1.1, b), best = null, bd = 1e9;
  if (!U || !P) return null;
  U.zones.forEach((z) => {
    var d = z.spot ? spotDist(z.spot, P[0] - T.cx, T.cz - P[1]) : AIM.inside(P, zoneRect(T, z), 0.02) ? Math.abs(P[0] - T.cx - z.u) + Math.abs(P[1] - T.cz + z.v) : null;
    if (d !== null && d < bd) { bd = d; best = z; }
  });
  return best;
}
function hover(pid) { var T = tableOf(pid), z = T && zoneAt(T, pid); return z ? {r: zoneRect(T, z), y: T.oy + 1.13, w: 0.07} : null; }
var LASTHIT = {};
function interact(pid, x, y, z, eid) {
  var T = tableOf(pid), hasPos = x != null, mesh = eid != null && MESHES[eid], t = now(), last = LASTHIT[pid], Q = null;
  if (!T) {
    // 座っていない人が盤・席・案内板をクリックしたら座る
    TB.forEach((q) => { if (hasPos && y >= q.oy - 1 && y <= q.oy + 3 && ((x >= q.bx - 1 && x <= q.bx + 12 && z >= q.bz - 1 && z <= q.bz + 12) || seatAt(q, x, z) >= 0)) Q = q; });
    if (!Q && mesh) Q = nearTable(pid, 40);
    if (!Q) return false;
    LASTHIT[pid] = t;
    if (!last || t - last >= 220) sit(pid, Q, hasPos ? seatAt(Q, x, z) : -1);
    return true;
  }
  LASTHIT[pid] = t; // 押しっぱなしの連続や、左右両方のコールバックが来る場合をまとめる
  if (last && t - last < 220) return true;
  var hit = zoneAt(T, pid, hasPos ? [x, y, z] : null);
  if (hit) press(pid, hit.hit); else if (mesh && HIT[eid] && (!PRIV[eid] || PRIV[eid] === pid) && !AIM.point(pid, T.oy + 1.1, null)) press(pid, HIT[eid]); // カーソルの位置が取れない環境
  return true;
}

// ---- 11. 右の表示・カメラ・入口 ----
var HUDKEY = {}, CAMAT = {}, LEFT = [], acc = 0, drawAt = 0;
function hud(T, pid) {
  var out = [hudS(`${T.name}  目標 ${T.rules.vp} 点\n`, YEL, true, "18px")], add = (a, b, c, d) => out.push(hudS(a, b, c, d)), dim = "#c3ccd3", me = playerIn(T, pid);
  if (T.phase === "idle" || T.phase === "lobby") {
    add(T.phase === "idle" ? "参加者を募集中\n" : `参加 ${humans(T)} 人\n`, "#80e0d4", true, "16px");
    T.seats.forEach((s, i) => { if (s) out.push(hudS("■ ", C.colors[i][1], true, "16px"), hudS(s.name + (s.pid === T.host ? "（ホスト）" : "") + "\n", WHITE, true, "16px")); });
    add(`盤か席をクリックで参加\n優勝 ${reward()} コイン / 参加費なし`, dim, false, "15px");
    return out;
  }
  T.players.forEach((P, i) => {
    var on = T.phase === "play" && i === T.turn, vp = points(T, i, i !== me && T.phase === "play");
    out.push(hudS(on ? "＞ " : "■ ", ccol(P), true, "18px"), hudS(P.name, on ? "#ffe03a" : WHITE, true, "18px"), hudS(`  ${vp} 点`, YEL, true, "18px"), hudS((P.bot ? "  " + MIND[P.mind].name : "") + "\n", "#b9d6ea", false, "16px"));
    add(`資源 ${sum(P.res)}  発展 ${P.dev.length}  騎士 ${P.knights}  道 ${P.len}\n`, sum(P.res) > 7 ? "#ffb59b" : "#e3e8ec", false, "16px");
    if (T.lr === i || T.la === i) add((T.lr === i ? "最長交易路  " : "") + (T.la === i ? "最大騎士力" : "") + "\n", MINT, true, "15px");
  });
  var bank = T.bank.map((n, r) => RES[r][0] + n);
  out.push(hudS("銀行の残り\n", dim, true, "15px"), hudS(`${bank.slice(0, 3).join("  ")}\n${bank.slice(3).join("  ")}  発展${T.deck.length}\n`, dim, false, "15px"));
  if (T.lr < 0) add("最長交易路: 街道 5 本から\n", dim, false, "15px");
  if (T.la < 0) add("最大騎士力: 騎士 3 枚から\n", dim, false, "15px");
  return out;
}
function updateHud() { pids().forEach((pid) => { var T = tableOf(pid) || (nearGame(pid) === "catan" ? nearTable(pid, C.viewDist) : null); if (!hudBusy(pid)) pushHud(HUDKEY, pid, T && T.ready && hud(T, pid), hudFreed); }); }
function setCamera(T, pid) {
  var K = C.camera;
  if (!K.enabled) return;
  CAMAT[pid] = now();
  lockCamera(pid, K, [T.cx, T.oy + 1 + K.height, T.cz - K.back], [T.cx, T.oy + 1, T.cz - K.look], {maxYaw: 40, maxPitch: 35});
}
// 席を立った人のカメラと表示を元に戻す
function after() {
  while (LEFT.length) {
    var pid = LEFT.pop();
    if (tableOf(pid)) continue;
    delete CAMAT[pid];
    if (!elsewhere(pid)) freeCamera(pid, C.camera.blendMs);
    refreshVis();
  }
}
function checkAway(T, ms) {
  T.seats.forEach((s) => {
    if (!s) return;
    var p = ppos(s.pid);
    s.away = p && dist(T, p) > C.awayDist ? (s.away || 0) + ms : 0;
    if (s.away >= C.awayGraceMs) stand(s.pid, "卓から離れた");
  });
}
var STARTED = false;
function tick(ms) {
  var t = now();
  acc += ms;
  if (!STARTED) {
    if (acc < 500) return;
    acc = 0;
    if ((CFG.catanTables || []).some((d, i) => !d.base && !i) && !catanAnnex()) return; // ホールの場所が決まるまで待つ
    STARTED = true;
    initTables();
  }
  after();
  TB.forEach((T) => {
    if (!T.ready) { if (t - (T.tryAt || 0) >= 1000) { T.tryAt = t; buildTable(T); } return; }
    try { if (T.phase === "play") timers(T); else if (T.phase === "over" && t >= T.endAt) reset(T); } catch (e) {
      // 続けられないときは試合をリセットして、卓が止まったままにならないようにする
      apiLog("catan", e);
      if ((T.errs = (T.errs || 0) + 1) > 10) { T.errs = 0; say(T, "エラーが続いたため、ゲームをリセットしました", PINK); reset(T); }
    }
  });
  if (t - drawAt >= 150) {
    drawAt = t;
    if (FULL) shrink();
    TB.forEach((T) => {
      if (!T.ready) return;
      if (T.dirty) { T.dirty = false; drawLand(T); drawPieces(T); if (FULL) T.dirty = true; }
      drawNumbers(T);
      drawPublic(T);
      T.seats.forEach((s) => { if (s) drawUi(s.pid); });
    });
  }
  if (acc >= 500) {
    TB.forEach((T) => { if (T.ready) { checkAway(T, acc); crowd(T, acc); } });
    acc = 0;
    updateHud();
    refreshVis();
    for (var pid in CAMAT) if (t - CAMAT[pid] > 3000) { var T = tableOf(pid); if (T) setCamera(T, pid); }
  }
}
var HELP = [
  "--- カタンの遊び方 ---", "目標の点に先に届いた人の勝ち。開拓地 1 点 / 都市 2 点 / 最長交易路 2 点 / 最大騎士力 2 点 / 勝利点カード 1 点", "番になったらサイコロを振る。出た数字のタイルのまわりに開拓地（1 枚）・都市（2 枚）がある人が資源をもらえる",
  "7 が出たら、資源を 8 枚以上持つ人は半分捨て、番の人が盗賊を動かして 1 枚うばう。盗賊のいるタイルは資源が出ない", "建設: 下の「街道」「開拓地」「都市」を押す → 盤の上の建てられる場所が光る → 光っている場所をクリックすると、そこに建つ",
  "費用: 街道 = 木・レンガ / 開拓地 = 木・レンガ・羊・麦 / 都市 = 麦 2・鉄 3 / 発展カード = 羊・麦・鉄", "交換: 「TRADE」を押し、渡す資源と欲しい資源を ＋ − で決める。「銀行・港と交換」はその場で、「全員に提案」はだれかが ACCEPT を押すと成立",
  "コマンド: !catan（この説明） !ctsit !ctstand !ctstart !ctstats !ctreset",
];
function command(pid, text) {
  var c = words(text)[0].toLowerCase(), T = tableOf(pid) || nearTable(pid, 40);
  switch (c) {
    case "catan": HELP.forEach((h, i) => msg(pid, h, i ? SILV : YEL)); return true;
    case "ctsit": if (T) sit(pid, T, -1); else msg(pid, "カタン卓の近くで使ってください"); return true;
    case "ctstand": if (tableOf(pid)) { stand(pid, "退席コマンド"); after(); } else msg(pid, "参加していません"); return true;
    case "ctstart": if (tableOf(pid)) startGame(T, pid); else msg(pid, "先に席に座ってください"); return true;
    case "ctstats": msg(pid, `カタン 戦績: 優勝 ${dbGet(pid, "catan_win")} / 試合 ${dbGet(pid, "catan_play")}  コイン ${dbGet(pid, "coins")}`, YEL); return true;
    case "ctreset":
      if (!T) msg(pid, "カタン卓の近くで使ってください");
      else if (T.phase === "play" && seatIn(T, pid) < 0) msg(pid, "対局中は参加者しかリセットできません");
      else if (T.phase !== "idle") { say(T, pname(pid) + " がゲームをリセットしました"); reset(T); }
      return true;
  }
  return false;
}
function active() { return TB.some((T) => T.phase !== "idle"); }

return {
  tick(ms) { try { tick(ms); } catch (e) { apiLog("catan", e); } },
  interact,
  hover,
  command,
  buttons(pid) { return !tableOf(pid) && nearTable(pid, C.joinDist) ? [btn("ct_join", "user", "KeyZ", "カタンに参加する")] : []; },
  button(pid, id) { if (id === "ct_join") sit(pid, nearTable(pid, C.joinDist), -1); else if (id.indexOf("ct_") === 0) press(pid, id.slice(3)); },
  // 混んでいてメッシュを出せなかったボタンは、画面の右の普通のボタンで押せるようにする
  spare(pid) { return ((UI[pid] || {}).miss || []).slice(0, 8).map((q, i) => btn("ct_" + q.id, "hand", "Digit" + (i + 1), q.t)); },
  isSeated(pid) { return !!tableOf(pid); },
  near(pid) { return !!nearTable(pid, C.joinDist); },
  dist(pid) { var T = nearTable(pid, C.viewDist); return T ? dist(T, ppos(pid)) : 1e9; },
  ownsHud(pid) { return !!HUDKEY[pid]; },
  dirtyHud(pid) { if (HUDKEY[pid]) HUDKEY[pid] = "dirty"; },
  meshCount() { return COUNT; },
  // ほかのゲームに空けておいてもらう数（対局中は、これから増える分も含める）
  reserve() { 
    if (!active()) return COUNT;
    var n = 2;
    TB.forEach((T) => { if (T.phase !== "idle") n = Math.min(n, T.lod); });
    return Math.max(COUNT, C.reserve[n]);
  },
  active,
  shrink,
  standUp(pid, reason) { stand(pid, reason || "ほかの卓へ移動"); },
  leave(pid) { stand(pid, "ログアウト"); LEFT = LEFT.filter((q) => q !== pid); dropUi(pid); delete HUDKEY[pid]; delete VISKEY[pid]; delete CAMAT[pid]; delete LASTHIT[pid]; },
  protects(x, y, z) { return TB.some((T) => y >= T.oy - 1 && y <= T.oy + 3 && (onMat(T, x, z) || seatAt(T, x, z) >= 0)); },
  owns(id) { return !!MESHES[id]; },
  usesAnnex() { var d = (CFG.catanTables || [])[0]; return !!d && !d.base; },
  // 別館の中で、床を張らない場所（盤・ボタンの台・席）。base は盤面基準点
  covers(base, x, z) { var T = {cx: base[0] + 6, cz: base[2] + 6}; return onMat(T, x, z) || [-3.5, 4.5].some((u) => Math.floor(T.cx + u) === x && (Math.floor(T.cz + 9.5) === z || Math.floor(T.cz - 12.5) === z)); },
  rects() { return (CFG.catanTables || []).filter((d) => d.base).map((d) => ({x0: d.base[0] - 10, x1: d.base[0] + 20, z0: d.base[2] - 8, z1: d.base[2] + 17})); },
  cameraHeight() { return C.camera.enabled ? C.camera.height + 1 : 0; },
  close() { for (var id in MESHES) dropMesh(id); MESHES = {}; PRIV = {}; SIGN = {}; HIT = {}; TAGKEY = {}; COUNT = 0; },
  _test: {tables: TB, geo: GEO, ui: UI, spots, points, roadLen, rate, press, res: RES, cfg: C},
};
})();

/* ==== [10.8] LIFE  リアル人生ゲーム（1〜6人。足りない分は Bot）
 *   名前空間 LIFE に閉じ込めてあり、[11] CALLBACKS から LIFE.tick などを呼ぶ。
 *   卓の場所は [1] CONFIG の CFG.lifeTables、優勝のコインは CFG.lifeWinReward。お金はすべて「万円」の整数で持つ。
 *   盤は本物の人生ゲームのように、緑の土地（川・山・町）の上を、曲がりくねった 60 マスの道が通る。途中に大学・起業と投資・海外と芸能の道が付く。
 *   道と景色は本物のブロックで作り（メッシュは使わない）、名前・車・ルーレットなどをメッシュで重ねる。だれも座っていない間は案内の文字だけ。
 *   盤の上の位置は u（画面の右）と v（画面の手前）で表す。単位はブロック、(0, 0) が盤の中心、高さ 0 が道の面。 */
var LIFE = (() => {
// ---- 1. 設定 ----
var C = {
  title: "人生ゲーム",
  timeOpts: [15, 20, 0], turnOpts: [30, 45], botOpts: [0, 1, 2, 3, 4, 5],
  def: {time: 20, turn: 45, bots: 3}, // 最初の設定（bots は席の数に合わせて自動で減る）
  cash: 500, loan: 2000, interest: 0.2, kidBonus: 1000, goalBonus: [3000, 2000, 1000],
  dreamBonus: 2000, paceCost: 100, maxLoan: 4000, // 人生の目標のボーナス / 進み方を変える費用 / 自分から借りられる上限
  spinMs: 2600, spinBotMs: 1700, // ルーレットが止まるまで
  stepMs: 230,                   // 1 マス進むごとの間
  cardMs: 6000, cardBotMs: 2600, // できごとの札を出しておく時間（自分の番は「OK」ですぐ進める）
  askMs: 25000, doneMs: 20000,   // 選ぶ時間 / ルーレットのあとの操作の時間
  botDelayMs: 700, resultMs: 30000, maxTimeouts: 3,
  awayDist: 22, awayGraceMs: 15000, viewDist: 14, joinDist: 6, // 盤のふちからの距離（ブロック）: 離席とみなす / 様子が見える / 参加ボタンが出る
  maxMeshes: 370, lobbyCap: 396, minRoom: 110,
  reserve: [260, 240, 150], // 対局中、ほかの卓から空けておいてもらう数（細かさ 0 / 1 / 2 のとき）
  others: [70, 170],        // ほかの卓が使うメッシュがこれを超えたら、1 段・2 段と簡単にする
  // 真上寄りの固定カメラ。side: 左の表と盤がどちらも入るように、左へずらす量
  camera: {enabled: true, height: 30, back: 3.8, look: 2.3, side: -1.27, fov: 62, facing: "cursor", blendMs: 700},
  text: {unit: 0.0105, pad: 0.35, max: 82, min: 26, scale: 1.27, // scale: カメラが高い分、文字と左の表を大きくする割合
     lift: 0.82, back: 0.086}, // 名札の文字（実機の画面から測った値。モノポリーと同じ）
  glow: 0.35,
  // プレイヤーの色 [名前, 文字色, RGB, ブロック]
  colors: [
    ["赤", "#ff8a80", [214, 48, 44], ["Red Concrete", "Red Wool"]], ["青", "#8ab6ff", [44, 84, 214], ["Blue Concrete", "Blue Wool"]],
    ["黄", "#ffe066", [240, 200, 40], ["Yellow Concrete", "Yellow Wool"]], ["緑", "#8fe39a", [40, 160, 70], ["Green Concrete", "Green Wool"]],
    ["紫", "#d7b3ff", [140, 60, 200], ["Purple Concrete", "Purple Wool"]], ["白", "#ffffff", [240, 240, 240], ["White Concrete", "White Wool"]],
  ],
  blocks: {
    frame: ["Cedar Wood Planks", "Maple Wood Planks"], mat: ["Brown Concrete", "Brown Wool"],
    // マスの色。となりと見分けられるように、2 種類を交互に使う
    b0: ["Light Blue Concrete", "Light Blue Wool"], b1: ["Light Blue Wool", "Light Blue Concrete"], o0: ["Orange Concrete", "Orange Wool"], o1: ["Orange Wool", "Orange Concrete"],
    r0: ["Red Concrete", "Red Wool"], r1: ["Red Wool", "Red Concrete"], g0: ["Lime Concrete", "Lime Wool"], g1: ["Lime Wool", "Lime Concrete"],
    p0: ["Purple Concrete", "Purple Wool"], p1: ["Purple Wool", "Purple Concrete"],
    grass: ["Grass Block", "Green Concrete"], under: ["Stone Bricks", "Stone"], water: ["Water", "Blue Concrete"], deep: ["Light Blue Concrete", "Blue Concrete"], // 土地・道の下・川と海
    mark: ["Light Gray Concrete", "Light Gray Wool"], mark2: ["Black Concrete", "Black Wool"], // 文字を出すための小さいメッシュ（みんな用 / 自分だけ用）
    fence: ["White Concrete", "White Wool"], rim: ["White Wool", "White Concrete"], gold: ["Block of Gold", "Yellow Concrete"], tire: ["Black Wool", "Black Concrete"], glass: ["Light Blue Concrete", "Light Blue Wool"],
    pin0: ["White Wool", "White Concrete"], pin1: ["Pink Concrete", "Pink Wool"], pin2: ["Yellow Wool", "Yellow Concrete"], roof: ["Red Wool", "Red Concrete"],
    top0: ["Yellow Concrete", "Yellow Wool"], top1: ["Light Gray Wool", "Light Gray Concrete"], top2: ["Orange Wool", "Orange Concrete"], // 表彰台
  },
};
var KIND = {b: ["幸運", "#1f4f94"], o: ["出費・ハプニング", "#8a4600"], r: ["ストップ", "#a11d26"], g: ["給料日", "#17602c"], p: ["チャンス", "#5b1a86"]};
var GAME = ["クイズ", "かけっこ", "ものまね"]; // 勝負の種目（学力 / 体力 / 魅力）
var STAT = ["学力", "体力", "魅力"], STATC = ["#8ab6ff", "#8fe39a", "#ffb3d1"];
// 職業 [名前, 給料, 必要なステータス [学, 体, 魅], 基本の成功率 %, ひとこと（特技）, 特技の効果]
// v: 給料が変わる [下, 上, 効くステータス] / hit: [確率, 倍率] で大当たり / safe: リストラされない / ins: その保険と同じ効果 / up: 毎ターン伸びるステータス / cost: できごとの損の割合
// land: 不動産の値段 / bad: 不況のときの給料 / kid: 子ども 1 人ごとの給料 / tax: 給料日にほかの人から集める額 / find: 給料日にお宝が出る確率 / side: 副業の収入 / fast: 昇進の早さ / skill: 副業の成功率
var JOBS = [
  ["フリーター", 200, [0, 0, 0], 100, "副業の収入が 2 倍", {side: 2}], ["会社員", 400, [20, 0, 0], 85, "昇進が 2 倍早い", {fast: 2}], ["公務員", 450, [35, 0, 0], 75, "リストラされない", {safe: 1}],
  ["料理人", 450, [0, 20, 20], 75, "毎ターン 魅力 +2", {up: [0, 0, 2]}], ["警察官", 500, [20, 45, 0], 70, "交通事故・故障が 0円", {ins: 2}], ["エンジニア", 600, [50, 0, 0], 65, "副業の成功率 +20%", {skill: 0.2}],
  ["YouTuber", 750, [0, 0, 45], 60, "給料は 300〜1,200万円", {v: [300, 1200, 2]}], ["プロスポーツ選手", 800, [0, 70, 20], 50, "毎ターン 体力 +2", {up: [0, 2, 0]}], ["弁護士", 900, [70, 0, 30], 45, "できごとの損が半分", {cost: 0.5}],
  ["医者", 1100, [80, 30, 0], 40, "病気・入院が 0円", {ins: 0}], ["投資家", 700, [55, 0, 20], 55, "給料は株価につられて変わる", {}], ["会社社長", 1500, [60, 30, 60], 28, "起業。費用 1,000万円", {}],
  ["教師", 480, [40, 0, 20], 72, "子ども 1 人で給料 +60万円", {kid: 60, safe: 1}], ["政治家", 950, [50, 0, 70], 38, "給料日に全員から 30万円", {tax: 30}], ["科学者", 700, [72, 0, 0], 52, "15% で大発明（給料 3 倍）", {hit: [0.15, 3]}],
  ["看護師", 480, [30, 25, 0], 76, "入院が 0円・リストラなし", {ins: 0, safe: 1}], ["ゲーム開発者", 620, [50, 0, 20], 60, "20% で大ヒット（給料 2.5 倍）", {hit: [0.2, 2.5]}], ["俳優", 800, [0, 20, 60], 48, "給料は 300〜1,400万円", {v: [300, 1400, 2]}],
  ["歌手", 700, [0, 20, 55], 52, "15% でヒット曲（給料 3 倍）", {hit: [0.15, 3]}], ["漫画家", 550, [30, 0, 25], 62, "20% で大ヒット（給料 3 倍）", {hit: [0.2, 3]}], ["プロゲーマー", 650, [25, 35, 0], 60, "給料は 200〜1,100万円（体力）", {v: [200, 1100, 1]}],
  ["お笑い芸人", 600, [0, 15, 40], 64, "給料は 50〜1,300万円", {v: [50, 1300, 2]}], ["消防士", 500, [0, 50, 0], 70, "火事・台風・盗難が 0円", {ins: 1, safe: 1}], ["大工", 480, [0, 35, 0], 76, "不動産が 1 割引き", {land: 0.9}],
  ["漁師", 520, [0, 40, 0], 72, "給料は 100〜1,000万円（体力）", {v: [100, 1000, 1]}], ["パイロット", 1000, [60, 55, 0], 42, "毎ターン 魅力 +2", {up: [0, 0, 2]}], ["宇宙飛行士", 1300, [75, 75, 0], 32, "毎ターン 学力 +2", {up: [2, 0, 0]}],
  ["美容師", 430, [0, 0, 30], 78, "毎ターン 魅力 +3", {up: [0, 0, 3]}], ["農家", 430, [0, 25, 0], 82, "不況のとき給料 1.6 倍", {bad: 1.6}], ["探偵", 550, [40, 20, 0], 66, "給料日に 20% でお宝を発見", {find: 0.2}],
];
var JTAB = [["会社", [0, 1, 2, 12, 4, 13]], ["専門", [5, 14, 15, 9, 8, 16]], ["人気", [6, 17, 18, 19, 20, 21]], ["現場", [22, 23, 24, 7, 25, 26]], ["独立", [3, 27, 28, 29, 10, 11]]]; // 転職の画面の分け方
var PACE = [["ふつう", "1〜10"], ["ゆっくり", "1〜5"], ["急ぐ", "6〜10"]]; // 進み方（ふつう以外は 100万円）
var SHOP = [["屋台", 400, 20, 70], ["カフェ", 1200, 60, 160], ["IT企業", 3000, 0, 500]], SHOPLV = [0, 1, 1.7, 2.6]; // お店 [名前, 値段, 毎ターンの収入 下, 上]、Lv ごとの倍率
// 人生の目標 [名前, 条件, たっせいしたか]
var DREAM = [
  ["大家族", "子どもを 3 人以上育てる", (T, P) => P.kids > 2], ["大地主", "家を 4 軒以上持つ", (T, P) => landCount(P) > 3], ["物知り", "学力を 80 以上にする", (T, P) => P.st[0] > 79], ["鉄人", "体力を 80 以上にする", (T, P) => P.st[1] > 79],
  ["人気者", "魅力を 80 以上にする", (T, P) => P.st[2] > 79], ["高収入", "給料を 1,200万円以上にする", (T, P) => salary(T, P) >= 1200], ["お宝集め", "お宝を 3 枚以上集める", (T, P) => P.tr.length > 2], ["投資の達人", "株と通貨で 1,000万円もうける", (T, P) => P.gain >= 1000],
  ["店の主人", "お店を Lv3 に育てる", (T, P) => P.shopLv > 2],
];
var LVUP = [0, 3, 7], LVPAY = [1, 1.25, 1.5]; // 同じ仕事を続けたターン数 → Lv、Lv ごとの給料の倍率
var LAND = [["アパート", 1000, 45], ["マンション", 2500, 115], ["タワマン", 5000, 240], ["豪邸", 10000, 500]]; // [名前, 値段, 毎ターンの家賃]
var INS = [["生命保険", 200, "病気・入院が 0円"], ["火災保険", 150, "火事・台風・盗難が 0円"], ["自動車保険", 150, "事故・故障が 0円"]];
var SIDE = [["なし", 0, 0], ["ネット販売", 30, 100], ["ブログ運営", 70, 200], ["人気アプリ", 130, 400]]; // [名前, 毎ターンの収入, 始める費用]
var TREASURE = [["古い茶わん", 300], ["限定スニーカー", 400], ["サインボール", 500], ["初版マンガ", 600], ["高級腕時計", 800], ["名器のギター", 1000], ["有名な絵画", 1500], ["恐竜の化石", 2000], ["宝石のかんむり", 2500], ["伝説の刀", 3000]];
// Bot の性格。keep: 手元に残すお金 / insure: 保険に入る目安の所持金 / dare: 転職に挑む成功率の下限 / stock, coin: 株と仮想通貨に回す割合 / land: 家を買うときに残すお金 / train: 伸ばすステータス / r1, r2: 道の選び方の重み
var MIND = [
  {name: "堅実型", tip: "保険と貯金で手がたく進む", keep: 500, insure: 500, dare: 0.45, stock: 0.22, coin: 0, land: 600, max: 4, train: [0, 1, 0], r1: [5, 5], r2: [8, 1, 2]},
  {name: "ギャンブル型", tip: "一発逆転をねらう", keep: 100, insure: 5000, dare: 0.15, stock: 0.05, coin: 0.5, land: 3000, max: 1, train: [2, 2, 1], r1: [6, 4], r2: [1, 7, 4]},
  {name: "投資家型", tip: "株と不動産でふやす", keep: 300, insure: 900, dare: 0.35, stock: 0.45, coin: 0.1, land: 300, max: 5, train: [0, 0, 2], r1: [4, 6], r2: [4, 5, 2]},
];
// できごと [マスの名前, 起きること, 効果]。m: 万円 / st: [学, 体, 魅] / sal: 給料の何倍 / ins: 保険で 0円になる種類 / pct: 所持金の割合で払う / tr: お宝 / up: 昇進 / each: ほかの人からもらう
// stock, coin, land: 相場の倍率 / eco: 景気 / luck: [成功率 %, 効くステータス, 成功, 失敗, 成功の文, 失敗の文]
// pick: 自分で選ぶ [[名前, 説明, 効果, Bot の選びやすさ], …]（1 番目は時間切れのときに選ばれる）
var EV = {
  b: [
    ["SNSバズ", "投稿が大バズりした", {m: 300, st: [0, 0, 8]}], ["ボーナス", "会社の業績が好調", {sal: 0.6}], ["遺産相続", "親の遺産を相続した", {m: 1500}], ["懸賞当選", "懸賞で現金が当たった", {m: 200}],
    ["資格取得", "難しい資格に合格した", {m: 100, st: [12, 0, 0]}], ["マラソン", "フルマラソンを完走した", {m: 50, st: [0, 12, 0]}], ["握手会", "推しに会えて元気が出た", {st: [0, 4, 10]}], ["フリマ", "フリマアプリで完売した", {m: 250}],
    ["昇進", "働きぶりが認められた", {up: 1}], ["ポイ活", "ためたポイントを換金した", {m: 60}], ["恩返し", "昔助けた友人が恩返し", {m: 400}], ["株主優待", "配当と優待が届いた", {m: 100, div: 0.1}],
    ["本を出版", "書いた本がよく売れた", {m: 350, st: [4, 0, 4]}], ["市の表彰", "人助けで表彰された", {m: 150, st: [4, 4, 4]}], ["断捨離", "不用品がいい値で売れた", {m: 120}], ["健康診断", "結果はすべて最高評価", {st: [0, 12, 0]}],
    ["出会い", "運命の出会いがあった", {mate: 1, st: [0, 0, 8]}], ["旅行当選", "海外旅行が当たった", {m: 150, st: [0, 0, 8]}], ["AI活用", "AI で仕事が早く終わる", {m: 250, st: [8, 0, 0]}],
    ["特許", "発明を特許に出した", {luck: [45, 0, {m: 1500}, {m: 150}, "大企業が買い取った", "小さな利用料が入った"]}], ["TV出演", "番組に呼ばれた", {luck: [45, 2, {m: 900, st: [0, 0, 6]}, {m: 150}, "一躍人気者になった", "少しだけ映った"]}],
    ["市民大会", "スポーツ大会に出た", {luck: [45, 1, {m: 800, st: [0, 6, 0]}, {m: 80}, "優勝して賞金をもらった", "参加賞をもらった"]}], ["骨董市", "掘り出し物を見つけた", {tr: 1}], ["投資勉強", "投資の本を読みこんだ", {m: 100, st: [10, 0, 0]}],
    ["大型連休", "長い休みが取れた。何をする？", {pick: [["本を読む", "学力 +12", {st: [12, 0, 0]}, 2], ["体をきたえる", "体力 +12", {st: [0, 12, 0]}, 2], ["旅に出る", "-50万円・魅力 +16", {m: -50, st: [0, 0, 16]}, 2]]}],
    ["同窓会", "昔の友人に会った", {pick: [["楽しく話す", "魅力 +10", {st: [0, 0, 10]}, 3], ["仕事をもらう", "+250万円・体力 -4", {m: 250, st: [0, -4, 0]}, 3]]}], ["落とし物", "現金の入ったかばんを拾った", {pick: [["交番に届ける", "お礼 +100万円・魅力 +10", {m: 100, st: [0, 0, 10]}, 4], ["もらってしまう", "+400万円・魅力 -15", {m: 400, st: [0, 0, -15]}, 1]]}],
    ["親の援助", "親がお祝いをくれるという", {pick: [["現金をもらう", "+350万円", {m: 350}, 3], ["家宝をもらう", "お宝カード 1 枚", {tr: 1}, 3], ["会社の紹介", "昇進（できなければ +200万円）", {up: 1}, 2]]}],
  ],
  o: [
    ["スマホ紛失", "スマホをなくして買い直し", {m: -15}], ["推し活", "推し活でグッズを大人買い", {m: -120, st: [0, 0, 4]}], ["税務調査", "申告もれを指摘された", {pct: 0.12, min: 100}], ["交通事故", "車で事故を起こした", {m: -900, ins: 2}],
    ["火事", "家で火事が起きた", {m: -1500, ins: 1}], ["入院", "急な病気で入院した", {m: -700, ins: 0, st: [0, -5, 0]}], ["暴飲暴食", "飲み会が続いて太った", {m: -30, st: [0, -8, 0]}], ["投資詐欺", "あやしいもうけ話が来た", {luck: [35, 0, {st: [4, 0, 0]}, {m: -600}, "詐欺だと見ぬいた", "だまされて振りこんだ"]}],
    ["PC故障", "パソコンがこわれた", {m: -40}], ["リストラ", "会社が人を減らしている", {luck: [55, 0, {st: [2, 0, 0]}, {fire: 1, m: 200}, "なんとか残れた", "退職金をもらって退職"]}], ["台風", "台風で屋根がこわれた", {m: -500, ins: 1}], ["結婚式", "友人の結婚式が続いた", {m: -60, st: [0, 0, 4]}],
    ["引っ越し", "引っ越し代がかかった", {m: -80}], ["歯の治療", "虫歯をまとめて治した", {m: -60, ins: 0}], ["サブスク", "使わない契約がたまった", {m: -36}], ["衝動買い", "ネットで買いすぎた", {m: -180}],
    ["炎上", "投稿が炎上した", {m: -100, st: [0, 0, -12]}], ["愛犬入院", "ペットが手術を受けた", {m: -80, st: [0, 0, 3]}], ["車の故障", "車が動かなくなった", {m: -250, ins: 2}], ["学費", "子どもの学費を払った", {kid: -150, m: -50}],
    ["財布紛失", "財布が見当たらない", {luck: [40, 2, {st: [0, 0, 3]}, {m: -100}, "親切な人が届けてくれた", "見つからなかった"]}], ["物価高", "生活費が大きく上がった", {m: -150}], ["親の介護", "介護の費用がかかった", {m: -250}], ["空き巣", "留守中に空き巣に入られた", {m: -400, ins: 1}],
    ["寝不足", "夜ふかしで調子が悪い", {st: [-4, -6, -4]}],
    ["残業続き", "仕事が終わらない。どうする？", {pick: [["休む", "-80万円・体力 +5", {m: -80, st: [0, 5, 0]}, 3], ["無理をする", "+150万円・体力 -12", {m: 150, st: [0, -12, 0]}, 2]]}], ["貸し借り", "友人にお金を貸してと言われた", {pick: [["ことわる", "魅力 -5", {st: [0, 0, -5]}, 2], ["貸す", "300万円。40% で 2 倍になる", {luck: [40, 2, {m: 300}, {m: -300}, "倍にして返してくれた", "返ってこなかった"]}, 2]]}],
    ["近所もめ", "となりの家ともめた", {pick: [["あやまる", "-60万円・魅力 +4", {m: -60, st: [0, 0, 4]}, 3], ["話し合う", "学力が高いほど有利", {luck: [50, 0, {m: 100}, {m: -200}, "わかってもらえた", "もっともめた"]}, 2]]}],
  ],
  p: [
    ["宝くじ", "宝くじを 30万円分買った", {lot: 1}], ["AI起業", "AI の会社に 500万円投資", {luck: [35, 0, {m: 4000}, {m: -500}, "サービスが大ヒット", "うまくいかなかった"]}], ["株の急騰", "株価が急に上がった", {stock: 1.35}], ["通貨急騰", "仮想通貨が急に上がった", {coin: 1.7}],
    ["暴落", "世界的な不況になった", {eco: -1, stock: 0.72, coin: 0.6}], ["好景気", "景気がぐんと良くなった", {eco: 1, stock: 1.18}], ["起業", "会社を作るチャンス", {found: 1}], ["出資", "若い会社に出資した", {luck: [42, 2, {m: 2500}, {m: -600}, "会社が大きく育った", "会社がつぶれた"]}],
    ["上場株", "新しい株の抽選に当たった", {m: 600}], ["地価上昇", "土地の値段が上がった", {land: 1.25}], ["地価下落", "土地の値段が下がった", {land: 0.85}], ["絵の販売", "作った絵を売りに出した", {luck: [40, 2, {m: 1200}, {m: -100}, "世界中で話題になった", "手数料だけかかった"]}],
    ["競馬", "300万円を賭けた", {luck: [33, 1, {m: 1200}, {m: -300}, "万馬券が当たった", "はずれた"]}], ["補助金", "国の補助金が出た", {m: 400, st: [4, 0, 0]}],
    ["投資相談", "友人の会社に出資をたのまれた", {pick: [["ことわる", "何も起きない", {}, 1], ["少し出す", "50% で +500 / -300万円", {luck: [50, 0, {m: 500}, {m: -300}, "会社が育った", "会社がつぶれた"]}, 3], ["大きく出す", "38% で +4,000 / -1,500万円", {luck: [38, 0, {m: 4000}, {m: -1500}, "会社が大化けした", "会社がつぶれた"]}, 2]]}],
    ["引き抜き", "ほかの会社にさそわれた", {pick: [["今の会社に残る", "昇進（できなければ +200万円）", {up: 1}, 3], ["契約金をもらう", "+500万円・体力 -10", {m: 500, st: [0, -10, 0]}, 3]]}],
    ["競売", "なぞの箱が 200万円で出ている", {pick: [["見送る", "何も起きない", {}, 1], ["箱を買う", "-200万円・お宝カード 1 枚", {m: -200, tr: 1}, 4]]}],
  ],
  // 道ごとのできごと。大学 / 起業・投資 / 海外・芸能
  ub: [["論文入賞", "論文が賞を取った", {m: 80, st: [12, 0, 0]}], ["サークル", "仲間が一気に増えた", {st: [0, 4, 12]}], ["バイト", "深夜のバイトをがんばった", {m: 80, st: [0, 6, 0]}], ["留学", "短い留学に行った", {m: -60, st: [10, 0, 8]}]],
  uo: [["単位不足", "追試の勉強で徹夜した", {m: -20, st: [6, -6, 0]}], ["教科書代", "教科書がとても高い", {m: -30, st: [4, 0, 0]}]],
  xp: [
    ["海外展開", "店を海外に広げた", {luck: [48, 2, {m: 3500}, {m: -1200}, "世界で大人気になった", "赤字で引きあげた"]}], ["大型買収", "ライバル会社を買った", {luck: [42, 0, {m: 5000}, {m: -2000}, "業界の一位になった", "借金だけが残った"]}],
    ["株式上場", "会社の上場にいどんだ", {luck: [40, 0, {m: 6000}, {m: -1000}, "上場して大金持ちに", "審査に落ちた"]}], ["新商品", "新商品がよく売れた", {m: 2000}], ["特許収入", "技術の使用料が入った", {m: 1500}],
    ["信用取引", "借りた金で株を買った", {luck: [45, 0, {m: 3000}, {m: -1800}, "読みが当たった", "大きく損をした"]}], ["新規事業", "新しい事業を始めた", {luck: [50, 0, {m: 2800}, {m: -900}, "市場を取った", "撤退した"]}],
    ["経営判断", "会社の進む道を決める", {pick: [["堅実に進む", "+1,000万円", {m: 1000}, 2], ["攻める", "45% で +4,500 / -1,000万円", {luck: [45, 0, {m: 4500}, {m: -1000}, "大きく成長した", "赤字になった"]}, 3]]}],
  ],
  xo: [["倒産危機", "取引先がつぶれた", {m: -1500}], ["粉飾発覚", "社員の不正が見つかった", {m: -1000, st: [0, 0, -5]}], ["訴訟", "裁判を起こされた", {luck: [40, 0, {m: 300}, {m: -1200}, "裁判に勝った", "裁判に負けた"]}]],
  yb: [
    ["映画出演", "海外映画の審査を受けた", {luck: [45, 2, {m: 3500, st: [0, 0, 8]}, {m: 300}, "主役にえらばれた", "通行人の役だった"]}], ["海外公演", "公演が満員になった", {m: 1200, st: [0, 0, 8]}], ["CM契約", "大きな広告に出た", {m: 1500, st: [0, 0, 6]}],
    ["世界大会", "世界大会に出た", {luck: [42, 1, {m: 3500, st: [0, 8, 0]}, {m: 200}, "金メダルを取った", "予選で負けた"]}], ["番組司会", "人気番組の司会になった", {m: 900, st: [4, 0, 8]}], ["為替差益", "円安でもうけが出た", {m: 700}],
    ["海外移住", "海外の会社にさそわれた", {pick: [["契約金をもらう", "+900万円", {m: 900}, 3], ["修業する", "全ステータス +10", {st: [10, 10, 10]}, 2], ["舞台に立つ", "魅力が高いほど有利", {luck: [45, 2, {m: 2800}, {m: 100}, "大スターになった", "小さな役だった"]}, 3]]}],
  ],
  yp: [["名品発見", "海外の市で名品を買った", {tr: 1, m: -50}], ["カジノ", "カジノで 800万円の勝負", {luck: [44, 2, {m: 2400}, {m: -800}, "大勝ちした", "全部負けた"]}], ["世界配信", "配信が世界で見られた", {luck: [55, 2, {m: 2600, st: [0, 0, 8]}, {m: 200}, "登録者が百万人に", "少しだけ伸びた"]}]],
  yo: [["旅券紛失", "パスポートをなくした", {m: -120}], ["欠航", "飛行機が飛ばなくなった", {m: -80}], ["文化の差", "あいさつを間違えた", {m: -60, st: [4, 0, -4]}]],
};

// ---- 2. 盤の形（本線 60 マス + 大学 5 + 起業・投資 10 + 海外・芸能 8） ----
// 盤の中は 35 x 29 ブロック。1 マスは 3 x 2 ブロックで、左上の場所 (x, z) を 36 進数の 1 文字ずつで並べてある（z は画面の手前へ）
var ROAD = "2r0p0n0l0j0h2f2d1b09070513316090c1f2i2l1o0r0u1w3w5w7v9vbudwfwhwjwlwnvptrqrnrkrhrerbr9p9n8l9j8h8f7d6b696775a4d5g6j6m5p5r74p5n4l4j4hsfshsjslqnnokohnemckrcodnfmhljijfici";
// 色。b 青 / o 橙 / r 赤 / g 緑 / p 紫、大文字は特別なマス（B 子ども / T お宝）
var KINDS = "rbgobprbgopbogrBgBoBpgbrBogp" + "r" + "bgBbgogTbgBgobgp" + "BgopTrbgoBpogbr" + "bbobb" + "pgopgpoBpp" + "bpBgobpb";
var CELL = KINDS.split("").map((k, i) => {
  var x = parseInt(ROAD[i * 2], 36), z = parseInt(ROAD[i * 2 + 1], 36), s = k === "B" || k === "T";
  return {x, z, u: x - 16, v: z - 13.5, k: s ? "b" : k, sp: k === "B" ? "kid" : k === "T" ? "tr" : "", way: i < 60 ? "" : i < 65 ? "u" : i < 75 ? "x" : "y"};
});
var START = 0, WORK = 6, WED = 14, HOME = 23, FORK = 28, MERGE = 45, TURN = 50, GOAL = 59, UNI = 60, RISK = 65, ABROAD = 75;
var STOPS = {}; STOPS[START] = "スタート"; STOPS[WORK] = "就職"; STOPS[WED] = "結婚"; STOPS[HOME] = "マイホーム"; STOPS[FORK] = "分岐"; STOPS[TURN] = "転機"; STOPS[GOAL] = "ゴール";
// 道の白いふち: まっすぐ続くマスごとに 1 枚 [u, v, 幅, 奥行き]
var RIM = [];
CELL.forEach((q, i) => {
  var r = RIM[RIM.length - 1], o = CELL[i - 1], n = i === UNI || i === RISK || i === ABROAD || !i;
  if (!n && q.x === o.x && Math.abs(q.z - o.z) === 2 && r[2] < 4) { r[1] = (r[1] * r[3] + q.v * 2) / (r[3] + 2); r[3] += 2; }
  else if (!n && q.z === o.z && Math.abs(q.x - o.x) === 3 && r[3] < 3) { r[0] = (r[0] * r[2] + q.u * 3) / (r[2] + 3); r[2] += 3; }
  else RIM.push([q.u, q.v, 3, 2]);
});
// 景色の地図。# 道 / O ルーレットの台 / 下の SCENE の文字（下から積むブロック。1 段目は道と同じ高さ。@ で始まる物は地面そのもの）
var MAP = [
  "1343..######,t.~~~,p.cc.######,t.tp", "143############.~~...############pt", "31.###...kK.############..1111###.t",
  "p###.~~.kk.~~~~######~~.1233311.###", ".###~~~~~~###~~~~~~~~~~~.123332.###", "###.~~~#########~~.t..######2321###",
  "###.~~,###..,###############.121###", "###~~,###b.,.b..######.,gG.###.1###", "###~~.###.,...OOOOO...gGgg.###.b###",
  "###~..###,t..OOOOOOO.,hHh..,yy.###b", "###~~.###...OOOOOOOOO.HHH.t.yY.###.", ".###~~###.c.OOOOOOOOO.hHh,.....###p",
  ",###~~###...OOOOOOOOO...,.q###,###.", "..###~~###.,OOOOOOOOO..,#########.p", "p.###~~###,.OOOOOOOOO.t.###.,,###.t",
  "..###~~~###..OOOOOOO.,,###.,###.###", ".t###.~~###...OOOOO.,..###,b###.###", "###.###~###..,.....,..###sss###,###",
  "###b###~###.######,t..###s~~###.###", "###.###~~###############s~~~###b###", "###.###~~######.,s######~~~~###.###",
  "###b###~###.###ss~~~~~~~~~~s###.###", "###.###~###...###s~~~~~~~~ss###b###", "###..###~###.,######ss~~ss###..,###",
  "###b.###~###,....############.,.###", "###.###~~###rR..uU..######.yY,b###.", "###.###~~###rr..uu...b,...yy,..###,",
  "..###oo~~,.#####################.tp", "p.###oo~~.t#####################pt.",
];
var SCENE = {
  ".": [], ",": ["Daisy", "Poppy", "Pink Tulip"], "~": ["@Water"], s: ["@Sand"], b: ["Maple Leaves"], q: ["Cherry Leaves"], t: ["Maple Leaves", "Maple Leaves"], p: ["Pine Leaves", "Pine Leaves", "Pine Leaves"], c: ["Cherry Leaves", "Cherry Leaves"], a: ["Autumn Maple Leaves", "Autumn Maple Leaves"],
  1: ["Messy Stone"], 2: ["Stone", "Messy Stone"], 3: ["Stone", "Stone", "Snow"], 4: ["Stone", "Stone", "Stone", "Snow"], 5: ["Stone", "Snow"],
  r: ["White Concrete", "Red Ceramic"], R: ["White Concrete", "Red Ceramic", "Red Ceramic"], u: ["White Concrete", "Blue Ceramic"], U: ["White Concrete", "Blue Ceramic", "Blue Ceramic"], y: ["White Concrete", "Orange Ceramic"], Y: ["White Concrete", "Orange Ceramic", "Orange Ceramic"],
  k: ["Block of Quartz", "Block of Quartz"], K: ["Block of Quartz", "Block of Gold"], g: ["Light Blue Glass", "Smooth Stone"], G: ["Cyan Glass", "Cyan Glass", "Block of Quartz"],
  h: ["White Wool", "White Wool"], H: ["White Wool", "Red Concrete"], o: ["Bricks", "Dark Red Brick"], O: ["White Concrete"],
};

// ---- 3. 共通ユーティリティ ----
var TB = [], B = {}, ppos = posOf, pids = playerIds;
function S(str, color) { return {str: String(str), style: {color: color || WHITE}}; }
function resolveBlocks() {
  pickBlocks(B, C.blocks); B.p = C.colors.map((c) => pickBlock(c[3])); B.sc = {};
  for (var k in SCENE) {
    var L = SCENE[k], g = L.length && L[0].charAt(0) === "@" ? pickBlock([L[0].slice(1), "Blue Concrete"]) : null;
    B.sc[k] = {base: g, up: g ? [] : L.map((n) => pickBlock([n, "Lime Wool"])), one: k === ","};
  }
}
// 長い名前は、幅 w（全角 = 1）で切る
function cut(name, w) { var s = "", n = 0; for (var i = 0; i < name.length; i++) { n += emLen(name[i]); if (n > w) return s + "…"; s += name[i]; } return s; }
function cname(P) { return C.colors[P.c][0] + " " + P.name; }
function ccol(P) { return C.colors[P.c][1]; }
function comma(n) { var s = String(n), o = ""; while (s.length > 3) { o = "," + s.slice(-3) + o; s = s.slice(0, -3); } return s + o; }
// 12500 → 「1億2,500万円」
function yen(n) {
  var a = Math.abs(Math.round(n)), hi = Math.floor(a / 10000), lo = a % 10000;
  return (n < 0 && a ? "-" : "") + (hi ? comma(hi) + "億" : "") + (lo || !hi ? comma(lo) + "万" : "") + "円";
}
function plus(n) { return (n > 0 ? "+" : "") + yen(n); }
function hitBy(p) { return Math.random() < p; }
function pct(p) { return Math.round(p * 100) + "%"; }

// ---- 4. お金・仕事・相場 ----
function cur(T) { return T.players[T.turn]; }
function best(list, f) { var b = null, bs = -1e9; list.forEach((x) => { var s = f(x) + Math.random() * 0.02; if (s > bs) { bs = s; b = x; } }); return b; }
// 給料（roll: 変わる仕事は毎回変わる。投資家は株価、社長は景気につられる）
function salary(T, P, roll) {
  var pay = JOBS[P.job][1];
  var J = trait(P);
  if (J.v && roll) pay = J.v[0] + (J.v[1] - J.v[0]) * clamp(Math.random() * 0.75 + P.st[J.v[2]] / 400, 0, 1);
  if (J.bad && T.mk.eco < 0) pay *= J.bad;
  if (P.job === 10) pay = clamp(pay * T.mk.stock / 100, 250, 2500);
  if (P.job === 11) pay *= T.mk.eco > 0 ? 1.2 : T.mk.eco < 0 ? 0.75 : 1;
  return Math.round((pay * LVPAY[P.lv - 1] + (P.mate ? 100 : 0) + (J.kid || 0) * P.kids) / 10) * 10;
}
function trait(P) { return JOBS[P.job][5]; } // 今の仕事の特技
function safeFrom(P, k) { return P.ins[k] || trait(P).ins === k; } // 保険か仕事で、高い出費が 0円
function sideIncome(P) { return SIDE[P.side][1] * (trait(P).side || 1); }
function shopSell(P) { return Math.round(P.shopIn * 0.06) * 10; } // お店を売ったときの値段（かけたお金の 6 割）
function dreamOk(T, P) { return P.dream >= 0 && DREAM[P.dream][2](T, P); }
function priceOf(T, k) { return Math.max(1, Math.round(k ? T.mk.coin : T.mk.stock)); } // 1 口の値段。0: 株 / 1: 仮想通貨
function landPrice(T, k) { return Math.round(LAND[k][1] * T.mk.land / 1000) * 10; }
function landCount(P) { return P.land.reduce((a, n) => a + n, 0); }
function homeOf(P) { for (var k = 3; k >= 0; k--) if (P.land[k]) return k; return -1; } // 一番高い家に自分で住む
function rent(T, P) { var h = homeOf(P); return P.land.reduce((a, n, k) => a + (n - (k === h ? 1 : 0)) * LAND[k][2], 0); }
function landWorth(T, P) { return P.land.reduce((a, n, k) => a + n * landPrice(T, k), 0); }
function treasure(P) { return P.tr.reduce((a, k) => a + TREASURE[k][1], 0); }
function debtOf(P) { return Math.round(P.debt * (1 + C.interest)); }
// 今すぐ精算したときの総資産
function worth(T, P) { return P.cash + landWorth(T, P) + P.units[0] * priceOf(T, 0) + P.units[1] * priceOf(T, 1) + treasure(P) + P.kids * C.kidBonus + shopSell(P) + (dreamOk(T, P) ? C.dreamBonus : 0) - debtOf(P); }
function ranking(T) { return T.players.map((P, i) => i).sort((a, b) => worth(T, T.players[b]) - worth(T, T.players[a]) || (T.players[a].goal || 9) - (T.players[b].goal || 9)); }
// お金を動かす。足りなくなったら約束手形で自動的に借りる
function pay(T, P, n) {
  P.cash += Math.round(n);
  var k = 0;
  while (P.cash < 0) { P.cash += C.loan; P.debt += C.loan; k++; }
  if (k) say(T, `${cname(P)} は約束手形で ${yen(k * C.loan)}を借りました（借金 ${yen(P.debt)}）`, ORG);
  if (n && !P.bot) sound(P.pid, n > 0 ? "cashRegister" : "horrorAccent1", 0.4, n > 0 ? 1 : 1.4);
}
function stats(P, a) { a.forEach((n, i) => { P.st[i] = clamp(P.st[i] + n, 0, 100); }); }
function promote(T, P) { if (P.lv >= 3 || !P.job) return false; P.lv++; P.exp = Math.max(P.exp, LVUP[P.lv - 1]); say(T, `${cname(P)} が昇進: ${JOBS[P.job][0]} Lv${P.lv}（給料 ${yen(salary(T, P))}）`, MINT); return true; }
function setJob(T, P, j) { P.job = j; P.lv = 1; P.exp = 0; P.student = false; say(T, `${cname(P)} が${JOBS[j][0]}になりました（給料 ${yen(salary(T, P))}）`, ccol(P)); }
// その仕事に就ける見込み（0〜1）。bonus: 新卒などの上乗せ
function chance(P, j, bonus) { return j ? clamp((JOBS[j][3] + JOBS[j][2].reduce((a, n, i) => { var d = P.st[i] - n; return a + (n ? d * (d < 0 ? 1.2 : 0.4) : 0); }, 0)) / 100 + (bonus || 0), 0.03, 0.95) : 1; }
function luck(P, L) { return clamp((L[0] + (P.st[L[1]] - 20) * 0.45) / 100, 0.05, 0.95); } // できごとの大成功の見込み

// 相場を 1 つ進める（だれかの番になるたび）。1 周でどの人数でも同じくらい動くようにする
function market(T) {
  var m = T.mk, n = T.players.filter((P) => !P.goal).length || 1, k = Math.sqrt(n), g = () => Math.random() + Math.random() + Math.random() - 1.5;
  if (hitBy(0.22 / n)) setEco(T, m.eco ? 0 : hitBy(0.55) ? 1 : -1);
  m.old = [priceOf(T, 0), priceOf(T, 1)];
  m.stock = clamp(m.stock * (1 + (m.eco > 0 ? 0.05 : m.eco < 0 ? -0.045 : 0.015) / n + g() * 0.18 / k), 20, 600);
  m.coin = clamp(m.coin * (1 + (m.eco > 0 ? 0.06 : m.eco < 0 ? -0.05 : 0.02) / n + g() * 0.42 / k), 4, 3000);
  m.land = clamp(m.land * (1 + (m.eco > 0 ? 0.02 : m.eco < 0 ? -0.015 : 0.005) / n), 60, 200);
}
function setEco(T, e) { if (T.mk.eco === e) return; T.mk.eco = e; say(T, e > 0 ? "景気が良くなりました（好景気）。株や土地が上がりやすくなります" : e < 0 ? "景気が悪くなりました（不況）。株や土地が下がりやすくなります" : "景気が落ち着きました", e < 0 ? PINK : "#80e0d4"); }
function ecoName(T) { return T.mk.eco > 0 ? "好景気" : T.mk.eco < 0 ? "不況" : "ふつう"; }

// ---- 自分の番にできること。できないときは理由の文を返す ----
function canAct(T, pi) { return T.phase === "play" && T.turn === pi && (T.sub === "free" || T.sub === "done"); }
function buyBad(T, P, k, n) { return n < 1 || P.cash < priceOf(T, k) * n ? "所持金が足りません" : ""; }
function trade(T, P, k, n) { // n: 口数（マイナスは売る）
  var p = priceOf(T, k);
  if (n > 0 ? buyBad(T, P, k, n) : P.units[k] < -n || !n) return false;
  if (n > 0) P.paid[k] += n * p; else { var was = P.paid[k]; P.paid[k] = Math.round(was * (1 + n / P.units[k])); P.gain += -n * p - (was - P.paid[k]); }
  P.units[k] += n; pay(T, P, -n * p);
  jot(T, `${cname(P)} が${k ? "仮想通貨" : "株"}を ${Math.abs(n)} 口${n > 0 ? "買い" : "売り"}ました（${yen(Math.abs(n) * p)}）`, ASH);
  return true;
}
function priceFor(T, P, k) { return Math.round(landPrice(T, k) * (trait(P).land || 1) / 10) * 10; } // 大工は安く買える
function landBad(T, P, k) { return P.cash < priceFor(T, P, k) ? "所持金が足りません" : landCount(P) >= 6 ? "持てる家は 6 軒までです" : ""; }
function buyLand(T, P, k, price, loan) {
  if (landCount(P) >= 6 || (!loan && P.cash < price)) return false;
  P.land[k]++; pay(T, P, -price);
  say(T, `${cname(P)} が${LAND[k][0]}を買いました（${yen(price)}）`, YEL);
  return true;
}
function sellPrice(T, k) { return Math.round(landPrice(T, k) * 0.9 / 10) * 10; }
function sellLand(T, P, k) { if (!P.land[k]) return false; P.land[k]--; pay(T, P, sellPrice(T, k)); jot(T, `${cname(P)} が${LAND[k][0]}を売りました（${yen(sellPrice(T, k))}）`, ASH); return true; }
function insBad(P, k) { return P.ins[k] ? "加入ずみです" : P.cash < INS[k][1] ? "所持金が足りません" : ""; }
function insure(T, P, k) { if (insBad(P, k)) return false; P.ins[k] = true; pay(T, P, -INS[k][1]); jot(T, `${cname(P)} が${INS[k][0]}に入りました`, ASH); return true; }
function repay(T, P, n) { n = Math.min(n, P.debt, P.cash); if (n <= 0) return false; P.debt -= n; pay(T, P, -n); jot(T, `${cname(P)} が借金を ${yen(n)}返しました（残り ${yen(P.debt)}）`, ASH); return true; }
function loanBad(P) { return P.debt + C.loan > C.maxLoan ? `借金が ${yen(C.maxLoan)}をこえるので借りられません` : ""; }
function borrow(T, P) { if (loanBad(P)) return false; P.debt += C.loan; pay(T, P, C.loan); jot(T, `${cname(P)} が ${yen(C.loan)}借りました（借金 ${yen(P.debt)}）`, ORG); return true; }
// お店: 1 人 1 つ。毎ターン、景気と運で変わる収入が入る
function growCost(P) { return Math.round(SHOP[P.shop][1] * 0.07) * 10; }
function shopBad(P, k) { return P.shop >= 0 ? "お店は 1 つまでです" : P.cash < SHOP[k][1] ? "所持金が足りません" : ""; }
function growBad(P) { return P.shop < 0 ? "お店がありません" : P.shopLv > 2 ? "一番大きくなりました" : P.cash < growCost(P) ? "所持金が足りません" : ""; }
function openShop(T, P, k) { if (shopBad(P, k)) return false; P.shop = k; P.shopLv = 1; P.shopIn = SHOP[k][1]; pay(T, P, -SHOP[k][1]); say(T, `${cname(P)} が${SHOP[k][0]}を開きました`, YEL); return true; }
function growShop(T, P) { if (growBad(P)) return false; var n = growCost(P); P.shopLv++; P.shopIn += n; pay(T, P, -n); jot(T, `${cname(P)} の${SHOP[P.shop][0]}が Lv${P.shopLv} になりました`, MINT); return true; }
function closeShop(T, P) { if (P.shop < 0) return false; var n = shopSell(P); jot(T, `${cname(P)} が${SHOP[P.shop][0]}を売りました（${yen(n)}）`, ASH); P.shop = -1; P.shopLv = 0; P.shopIn = 0; pay(T, P, n); return true; }
function shopIncome(T, P) { if (P.shop < 0) return 0; var q = SHOP[P.shop]; return Math.round((q[2] + Math.random() * (q[3] - q[2])) * SHOPLV[P.shopLv] * (T.mk.eco > 0 ? 1.3 : T.mk.eco < 0 ? 0.7 : 1)); }
// 暮らし: 1 ターンに 1 つ。[ボタン, 費用, 説明, できない理由]
function lifeList(P) {
  var L = [
    P.mate ? ["家族旅行", 200, "全ステータス +5"] : ["婚活", 100, "成功率 " + pct(dateChance(P))], ["子育て", 900, P.mate ? "子ども +1 人" : "結婚すると選べる", !P.mate ? "結婚すると選べます" : P.kids > 3 ? "子どもは 4 人までです" : ""],
    ["ひとり旅", 150, "魅力 +8・体力 +4"], ["宝くじ", 100, "一等 5,000万円"], ["ペット", 150, P.pet ? "いっしょに暮らし中" : "毎ターン 魅力 +1", P.pet ? "もう飼っています" : ""], ["人助け", 0, "魅力 +4・体力 +2"],
  ];
  L.forEach((q) => { q[3] = q[3] || (P.did.life ? "暮らしの行動は 1 ターンに 1 回までです" : P.cash < q[1] ? "所持金が足りません" : ""); });
  return L;
}
function dateChance(P) { return clamp(0.2 + P.st[2] / 130, 0.1, 0.9); }
function live(T, P, k) {
  var q = lifeList(P)[k], r = Math.random(), n, t = "";
  if (!q || q[3]) return false;
  P.did.life = true; pay(T, P, -q[1]);
  if (!k) { if (P.mate) { stats(P, [5, 5, 5]); t = "全ステータス +5"; } else t = r < dateChance(P) ? "結婚しました  " + marry(T, P) : "いい出会いはありませんでした"; }
  else if (k === 1) { P.kids++; soundAll(T, "exp_levelup", 0.5, 1.3); t = `子どもが ${P.kids} 人になりました`; }
  else if (k === 3) { n = r < 0.01 ? 5000 : r < 0.05 ? 500 : r < 0.25 ? 100 : 0; if (n) pay(T, P, n); t = n ? `${yen(n)}当たりました` : "はずれ"; }
  else { if (k === 4) P.pet = 1; stats(P, k === 2 ? [0, 4, 8] : k === 4 ? [0, 0, 3] : [0, 2, 4]); t = k === 4 ? "家族がふえました" : `魅力 ${P.st[2]}`; }
  (k < 2 || n > 100 ? say : jot)(T, `${cname(P)}「${q[0]}」${t}`, k < 2 ? PINK : ASH);
  if (!P.bot) lowText(P.pid, t, 2000);
  return true;
}
// 勝負: 相手とステータスで競い、かけ金を取り合う。人には、本人が「受ける」にしているときだけいどめる
function duelChance(P, Q, k) { return clamp(0.5 + (P.st[k] - Q.st[k]) / 180, 0.15, 0.85); }
function duelBad(T, P, i, k, bet) {
  var Q = T.players[i];
  return !Q || Q === P ? "相手を選んでください" : P.did.duel ? "勝負は 1 ターンに 1 回までです" : Q.goal ? "ゴールした人とは勝負できません" : !Q.bot && !Q.open ? "相手は勝負を受けない設定です" : P.cash < bet ? "所持金が足りません" : Q.cash < bet ? "相手の所持金が足りません" :
    Q.hitNo && T.no - Q.hitNo < T.players.length ? "相手は勝負をしたばかりです" : Q.bot && k >= 0 && duelChance(P, Q, k) > 0.6 ? "相手は勝てそうにないので受けません" : "";
}
function duel(T, P, i, k, bet) {
  if (duelBad(T, P, i, k, bet)) return false;
  var Q = T.players[i], ok = hitBy(duelChance(P, Q, k));
  P.did.duel = true; Q.hitNo = T.no;
  pay(T, P, ok ? bet : -bet); pay(T, Q, ok ? -bet : bet);
  say(T, `${cname(P)} が ${cname(Q)} に${GAME[k]}をいどみ、${ok ? "勝ちました" : "負けました"}（${yen(bet)}）`, ok ? MINT : ORG);
  [[P, ok], [Q, !ok]].forEach((x) => { if (!x[0].bot) lowText(x[0].pid, `${GAME[k]}に${x[1] ? "勝った +" : "負けた -"}${yen(bet)}`, 2500); });
  return true;
}
// 昇進試験: 200万円。落ちてもお金は戻らない
function examChance(P) { return clamp(0.35 + (P.st[0] + P.st[1] + P.st[2] - 60) / 300 - (P.lv - 1) * 0.1, 0.1, 0.9); }
function examBad(P) { return !P.job ? "フリーターに昇進はありません" : P.lv > 2 ? "もう Lv3 です" : P.did.job ? "仕事の行動は 1 ターンに 1 回までです" : P.cash < 200 ? "200万円いります" : ""; }
function exam(T, P) {
  if (examBad(P)) return false;
  var ok = hitBy(examChance(P));
  P.did.job = true; pay(T, P, -200);
  if (ok) promote(T, P); else jot(T, `${cname(P)} は昇進試験に落ちました`, ORG);
  if (!P.bot) sound(P.pid, ok ? "levelup" : "horrorAccent1", 0.5, ok ? 1.1 : 1.3);
  return true;
}
function huntBad(P, j) { return P.job === j ? "今の仕事です" : P.did.job ? "転職活動は 1 ターンに 1 回までです" : j === 11 && P.cash < 1000 ? "起業には 1,000万円いります" : ""; }
// 転職活動 / 起業。成功したかを返す
function hunt(T, P, j, bonus) {
  var ok = hitBy(chance(P, j, bonus));
  P.did.job = true;
  if (j === 11) pay(T, P, ok ? -1000 : -500);
  if (ok) setJob(T, P, j); else { stats(P, [0, -3, 0]); say(T, `${cname(P)} の${j === 11 ? "起業は失敗しました（500万円の損）" : JOBS[j][0] + "への転職はうまくいきませんでした"}`, ORG); }
  if (!P.bot) sound(P.pid, ok ? "levelup" : "horrorAccent1", 0.5, ok ? 1.1 : 1.3);
  return ok;
}
function trainBad(P) { return P.did.self ? "自己投資は 1 ターンに 1 回までです" : P.cash < 100 ? "100万円いります" : ""; }
function train(T, P, k) { if (trainBad(P)) return false; P.did.self = true; var a = [0, 0, 0]; a[k] = 8; stats(P, a); pay(T, P, -100); jot(T, `${cname(P)} が${["勉強", "ジム通い", "人脈作り"][k]}（${STAT[k]} ${P.st[k]}）`, ASH); return true; }
function sideBad(P) { return P.side >= 3 ? "副業は一番上まで育ちました" : P.did.side ? "副業は 1 ターンに 1 回までです" : P.cash < SIDE[P.side + 1][2] ? "所持金が足りません" : ""; }
function sideChance(P) { return clamp((78 - P.side * 14 + (P.st[0] + P.st[2] - 40) * 0.3) / 100 + (trait(P).skill || 0), 0.1, 0.95); }
function sideJob(T, P) {
  if (sideBad(P)) return false;
  var ok = hitBy(sideChance(P)), k = P.side + 1;
  P.did.side = true; pay(T, P, -SIDE[k][2]);
  if (ok) P.side = k;
  jot(T, `${cname(P)} の副業「${SIDE[k][0]}」は${ok ? `成功（毎ターン +${yen(sideIncome(P))}）` : "うまくいきませんでした"}`, ok ? MINT : ASH);
  if (!P.bot) sound(P.pid, ok ? "levelup" : "horrorAccent1", 0.5, ok ? 1.2 : 1.3);
  return true;
}
function marry(T, P) {
  var each = 100 + Math.floor(P.st[2] / 25) * 25, sum = 0;
  P.mate = true;
  T.players.forEach((Q) => { if (Q !== P && !(Q.goal && Q.cash < each)) { pay(T, Q, -each); sum += each; } });
  var b = Math.round(P.st[2] / 2) * 10;
  pay(T, P, sum + b);
  soundAll(T, "crowdCheer", 0.5, 1);
  return `ご祝儀 ${yen(sum)}  お祝い金 ${yen(b)}`;
}
function addTreasure(P) { var k = Math.floor(Math.pow(Math.random(), 1.6) * TREASURE.length); P.tr.push(k); if (!P.bot) msg(P.pid, `お宝カード「${TREASURE[k][0]}」（ゴールで ${yen(TREASURE[k][1])}）`, YEL); return k; }

// できごとの効果。起きたことの短い説明を返す
function effect(T, P, e) {
  var out = [], m = 0, i;
  if (e.luck) { var L = e.luck, ok = hitBy(luck(P, L)); out.push((ok ? "成功  " : "") + L[ok ? 4 : 5], effect(T, P, L[ok ? 2 : 3])); if (ok && !P.bot) sound(P.pid, "exp_levelup", 0.5, 1); return out.filter((x) => x).join("  "); }
  if (e.ins != null && safeFrom(P, e.ins)) return (P.ins[e.ins] ? INS[e.ins][0] : JOBS[P.job][0] + "の特技") + "で 0円になった";
  if (e.lot) { i = Math.random(); m = -30; if (i < 0.02) m = 10000; else if (i < 0.1) m = 3000; else if (i < 0.35) m = 300; out.push(m === 10000 ? "一等が当たった" : m > 0 ? "当たった" : "はずれ"); }
  m += e.m || 0;
  if (e.sal) m += Math.round(salary(T, P) * e.sal / 10) * 10;
  if (e.pct) m -= Math.max(e.min, Math.round(P.cash * e.pct));
  if (e.div) m += Math.round(P.units[0] * priceOf(T, 0) * e.div);
  if (e.kid) m += P.kids * e.kid;
  if (e.mate && !P.mate) out.push("結婚した  " + marry(T, P));
  if (e.fire) { if (trait(P).safe || !P.job) out.push(P.job ? JOBS[P.job][0] + "なので残れた" : "もともと自由な身"); else { out.push(JOBS[P.job][0] + "を退職"); setJob(T, P, 0); } }
  if (e.up) out.push(promote(T, P) ? `Lv${P.lv} に昇進` : (m += 200, "特別手当"));
  if (e.tr) out.push(`お宝「${P.bot ? "？" : TREASURE[addTreasure(P)][0]}」`), P.bot && addTreasure(P);
  if (e.stock) T.mk.stock = clamp(T.mk.stock * e.stock, 20, 600), out.push(`株 ${priceOf(T, 0)}万円`);
  if (e.coin) T.mk.coin = clamp(T.mk.coin * e.coin, 4, 3000), out.push(`仮想通貨 ${priceOf(T, 1)}万円`);
  if (e.land) T.mk.land = clamp(T.mk.land * e.land, 60, 200), out.push(`土地の値段 ${pct(T.mk.land / 100)}`);
  if (e.eco) setEco(T, e.eco);
  if (m < 0 && trait(P).cost) m = Math.round(m * trait(P).cost);
  if (m) { pay(T, P, m); out.push(plus(m)); }
  if (e.st) { stats(P, e.st); e.st.forEach((n, k) => { if (n) out.push(STAT[k] + (n > 0 ? "+" : "") + n); }); }
  return out.join("  ");
}

// ---- 5. 座席・参加 ----
function tableOf(pid) { for (var q of TB) if (seatIn(q, pid) >= 0) return q; return null; }
function seatIn(T, pid) { for (var s = 0; s < 6; s++) if (T.seats[s] && T.seats[s].pid === pid) return s; return -1; }
function playerIn(T, pid) { for (var i = 0; i < T.players.length; i++) if (T.players[i].pid === pid && !T.players[i].bot) return i; return -1; }
function humans(T) { return T.seats.filter((s) => !!s).length; }
function dist(T, p) { var dx = Math.max(0, Math.abs(p[0] - T.cx) - EDGE.w / 2), dz = Math.max(0, Math.abs(p[2] - T.cz) - EDGE.d / 2); return Math.sqrt(dx * dx + dz * dz); } // 盤のふちまで（盤の上は 0）
function nearTable(pid, d) {
  var p = ppos(pid), best = null, bd = d;
  if (p) TB.forEach((T) => { var q = dist(T, p); if (q <= bd && Math.abs(p[1] - T.oy) < 12) { bd = q; best = T; } });
  return best;
}
function elsewhere(pid) { return seatedElse(pid, LIFE); } // ほかのゲームに座っている
function viewers(T) { return pids().filter((pid) => { var p = ppos(pid); return seatIn(T, pid) >= 0 || (p && dist(T, p) <= C.viewDist && !tableOf(pid) && !elsewhere(pid)); }); }
function jot(T, text, color) { T.log.push([text, color || ASH]); if (T.log.length > 9) T.log.shift(); T.dirty = true; } // 左の表の記録だけに書く（小さな知らせでチャットがいっぱいにならないように）
function say(T, text, color) { jot(T, text, color || SILV); viewers(T).forEach((pid) => msg(pid, `[${C.title}] ${text}`, color || SILV)); }
function soundAll(T, name, vol, r) { T.seats.forEach((s) => { if (s) sound(s.pid, name, vol, r); }); }
function botsOf(T) { var h = humans(T); return Math.max(Math.max(0, 2 - h), Math.min(6 - h, T.rules.bots)); } // 合計が 2〜6 人になる数
function newPlayer(pid, name, c, bot) { return {pid, name: cut(name, 7), c, bot, cash: C.cash, debt: 0, at: START, st: [0, 0, 0].map(() => 15 + rint(16)), job: 0, lv: 1, exp: 0, mate: false, kids: 0, side: 0, units: [0, 0], paid: [0, 0], land: [0, 0, 0, 0], ins: [false, false, false], tr: [], way: [0, 0], did: {}, goal: 0, turns: 0, shop: -1, shopLv: 0, shopIn: 0, gain: 0, pet: 0, pace: 0, dream: -1, open: bot, hitNo: 0, timeouts: 0, mind: 0}; }

function sit(pid, T, want) {
  if (!T || !T.ready) return tell(pid, "人生ゲーム卓の準備中です");
  if (tableOf(pid)) return tell(pid, "すでに参加しています");
  if (T.phase === "over") return tell(pid, "結果の表示中です。少し待ってください");
  var free = want >= 0 && !T.seats[want] ? want : findIdx(T.seats, (s) => !s), bi = -1;
  if (T.phase === "play") {
    // 対局中は、まだゴールしていない Bot の代わりに入れる
    bi = findIdx(T.players, (P) => P.bot && !P.goal && !T.seats[P.c]);
    if (bi < 0) return tell(pid, "対局中です。近くで観戦できます");
    free = T.players[bi].c; // 席と色は同じ番号
  }
  if (free < 0) return tell(pid, "満席です");
  leaveOthers(pid, LIFE, "人生ゲームへ移動");
  var name = pname(pid);
  T.seats[free] = {pid, name};
  if (!T.host) T.host = pid;
  if (bi >= 0) {
    var P = T.players[bi];
    P.bot = false; P.open = false; P.pid = pid; P.name = cut(name, 7); P.timeouts = 0;
    if (T.turn === bi) T.deadline = Math.max(T.deadline, now() + 30000);
    say(T, `${name} が Bot から ${C.colors[P.c][0]} を引き継ぎました`, "#80cbc4");
  } else {
    if (T.phase === "idle") { T.phase = "lobby"; deal(T); changed(); }
    say(T, `${name} が参加しました（${humans(T)} 人）`, "#80cbc4");
    tell(pid, T.host === pid ? "あなたがホストです。左の表でルールを決めて「ゲーム開始」を押してください" : "ホストがゲームを始めるのを待っています", "#ffee58");
  }
  var sp = T.seatPos[free];
  setPos(pid, sp[0], sp[1], sp[2]);
  click(pid, 0.5, 1);
  setCamera(T, pid);
  refreshVis();
  T.dirty = true;
}
function stand(pid, reason) {
  var T = tableOf(pid);
  if (!T) return;
  var s = seatIn(T, pid), name = T.seats[s].name, P = T.players[playerIn(T, pid)];
  T.seats[s] = null;
  dropUi(pid);
  LEFT.push(pid);
  if (P && T.phase === "play") {
    P.bot = true; P.open = true; P.pid = null; P.name = cut(name, 5) + "(Bot)";
    T.botAt = now() + C.botDelayMs;
    say(T, `${name} が席を立ちました（${reason}）。Bot が引き継ぎます（性格: ${MIND[P.mind].name}）`, ORG);
  } else say(T, `${name} が席を立ちました（${reason}）`);
  if (P && T.phase === "over") P.pid = null;
  if (!humans(T)) reset(T);
  fixHost(T);
  T.dirty = true;
}
function fixHost(T) {
  if (T.host && seatIn(T, T.host) >= 0) return;
  T.host = null;
  T.seats.forEach((s) => { if (s && !T.host) { T.host = s.pid; tell(s.pid, "あなたが新しいホストです", "#ffee58"); } });
}
function changed() { TABLES.forEach(markDirty); } // カードの卓は、残りのメッシュの数に合わせて描き直す

// ---- 6. 試合の進行 ----
// sub: free（ルーレットの前） spin（回っている） move（車が進む） card（できごとの札） ask（選ぶ） done（ルーレットのあと）
// マスのできごとを配る（毎回ちがう盤になる）
function deal(T) {
  var D = {};
  for (var k in EV) D[k] = shuffle(EV[k].slice());
  T.ev = CELL.map((q) => { var d = D[q.way + q.k]; return q.k === "r" || q.k === "g" || q.sp ? null : d.length > 1 ? d.pop() : d[0]; });
  T.boardNo = (T.boardNo || 0) + 1;
}
function cellName(T, i) { var q = CELL[i]; return STOPS[i] || (q.k === "g" ? "給料日" : q.sp === "kid" ? "子ども" : q.sp ? "お宝" : T.ev[i][0]); }
// マスの説明（盤の上をクリックしたとき）
function cellTip(T, i) {
  var q = CELL[i], e = T.ev[i];
  return q.k === "g" ? "通るたびに給料。ぴったり止まると 1.5 倍" : q.sp === "kid" ? "結婚していると子どもが増える（ゴールで +1,000万円）" : q.sp ? "お宝カードを 1 枚もらう（ゴールで売れる）" :
    q.k === "r" ? {0: "ビジネスか大学かを選ぶ", 6: "必ず止まる。仕事を決めなおす", 14: "必ず止まる。結婚するかを選ぶ", 23: "必ず止まる。家を 1 割引きで買える", 28: "必ず止まる。3 つの道から選ぶ", 50: "必ず止まる。人生の勝負どころ", 59: "先に着くほどボーナスが大きい"}[i] :
      e[1] + (e[2].pick ? "（どうするかを自分で選べる）" : e[2].luck ? `（成功すると ${plus(e[2].luck[2].m || 0)}。${STAT[e[2].luck[1]]}が高いほど有利）` : e[2].ins != null ? `（${INS[e[2].ins][0]}で 0円）` : "");
}
function startGame(T, pid) {
  if (T.phase !== "lobby") return tell(pid, "今は開始できません");
  if (pid !== T.host) return tell(pid, "開始できるのはホストだけです", ORG);
  if (C.lobbyCap - others() < C.minRoom) return say(T, "ほかの卓が混んでいて、盤を出す場所が足りません。ほかの試合が終わってから、もう一度開始してください", ORG);
  var list = [], n = botsOf(T), s;
  for (s = 0; s < 6; s++) if (T.seats[s]) list.push(newPlayer(T.seats[s].pid, T.seats[s].name, s, false)); else if (n > 0) { n--; list.push(newPlayer(null, "Bot" + (s + 1), s, true)); }
  T.players = shuffle(list);
  s = rint(3); // 性格は、まず Bot にちがう物を配る（人の分は、席を立ったあとの Bot が使う）
  T.players.filter((P) => P.bot).concat(T.players.filter((P) => !P.bot)).forEach((P) => { P.mind = s++ % 3; });
  deal(T);
  T.mk = {stock: 100, coin: 100, land: 100, eco: 0, old: [100, 100]};
  T.q = []; T.log = []; T.card = null; T.ask = null; T.aim = -1; T.goals = 0; T.no = 0; T.num = 0; T.fast = false; T.result = null;
  T.phase = "play"; T.startAt = now(); T.endAt = T.rules.time ? now() + T.rules.time * 60000 : 0;
  changed();
  say(T, "ゲーム開始  順番: " + T.players.map(cname).join(" → "), MINT);
  T.players.forEach((P) => { if (P.bot) say(T, `${cname(P)} の性格: ${MIND[P.mind].name}（${MIND[P.mind].tip}）`, ccol(P)); });
  say(T, `制限時間 ${T.rules.time ? T.rules.time + " 分" : "なし"} / 1 ターン ${T.rules.turn} 秒 / 優勝 ${reward()} コイン（参加費なし）`, ASH);
  T.turn = 0;
  beginTurn(T);
}
function reward() { var n = Number(CFG.lifeWinReward); return isFinite(n) && n > 0 ? Math.floor(n) : 0; }
function defRules() { return {time: C.def.time, turn: C.def.turn, bots: C.def.bots}; }
function setSub(T, sub) { T.sub = sub; T.botAt = now() + (T.fast ? 100 : C.botDelayMs); T.dirty = true; }
function later(T, ms, fn) { T.q.push({at: now() + (T.fast ? ms * 0.2 : ms), fn}); }
function timeUp(T) { return T.endAt && now() >= T.endAt; }
function beginTurn(T) {
  var P = cur(T), a = [], r = rent(T, P), s = sideIncome(P), h = shopIncome(T, P), up = trait(P).up;
  T.no++; P.turns++; P.did = {}; P.pace = 0; T.card = null; T.ask = null; T.num = 0;
  market(T);
  if (r) { pay(T, P, r); a.push("家賃 +" + yen(r)); }
  if (s) { pay(T, P, s); a.push("副業 +" + yen(s)); }
  if (h) { pay(T, P, h); a.push(SHOP[P.shop][0] + " +" + yen(h)); }
  if (up) stats(P, up);
  if (P.pet) stats(P, [0, 0, 1]);
  if (P.job && (P.exp += trait(P).fast || 1) >= (LVUP[P.lv] || 1e9)) promote(T, P);
  if (!P.bot) { bigText(P.pid, "あなたの番です", 1500); if (a.length) tell(P.pid, a.join("  "), MINT); sound(P.pid, "levelup", 0.4, 1.1); }
  if (P.at === START && !P.go1) return askWay(T);
  free(T);
}
function free(T) { T.deadline = now() + T.rules.turn * 1000; T.lastEnd = T.deadline + T.rules.turn * 1000; setSub(T, "free"); }
function toDone(T) { T.card = null; T.ask = null; if (T.phase !== "play") return; if (cur(T).goal) return nextTurn(T); T.deadline = now() + Math.min(T.rules.turn * 1000, C.doneMs); T.lastEnd = T.deadline + T.rules.turn * 1000; setSub(T, "done"); }
function nextTurn(T) {
  if (T.players.every((P) => P.goal) || timeUp(T)) return finish(T);
  do T.turn = (T.turn + 1) % T.players.length; while (cur(T).goal);
  T.fast = !T.players.some((P) => !P.bot && !P.goal); // 人が全員ゴールしたら、残りの Bot は早送り
  beginTurn(T);
}
function spin(T) {
  if (T.sub !== "free") return;
  var P = cur(T), pace = P.cash < C.paceCost ? 0 : P.pace;
  if (pace) { pay(T, P, -C.paceCost); jot(T, `${cname(P)} は「${PACE[pace][0]}」で進みます（${PACE[pace][1]}）`, ASH); }
  var n = pace ? (pace - 1) * 5 + 1 + rint(5) : 1 + rint(10), ms = T.fast ? 400 : cur(T).bot ? C.spinBotMs : C.spinMs, a0 = T.ang || 0, d = ((-(n - 1) * 36 - a0) % 360 + 360) % 360;
  T.wheel = {n, t0: now(), ms, a0, a1: a0 + 360 * (T.fast ? 0 : cur(T).bot ? 2 : 4) + d};
  T.num = 0;
  setSub(T, "spin");
  soundAll(T, "lowDrum1", 0.3, 1.7);
  T.q.push({at: now() + ms + 80, fn: () => {
    T.ang = T.wheel.a1 % 360; T.wheel = null; T.num = n; T.aim = goalOf(cur(T), n);
    soundAll(T, "successfulBowHit", 0.45, 1);
    jot(T, `${cname(cur(T))} のルーレット: ${n}`, ccol(cur(T)));
    setSub(T, "move");
    later(T, 450, () => { step(T, n); });
  }});
}
function nextCell(P) { var i = P.at; return i === START ? (P.way[0] ? UNI : 1) : i === FORK ? [FORK + 1, RISK, ABROAD][P.way[1]] : i === UNI + 4 ? WORK : i === ABROAD - 1 || i === CELL.length - 1 ? MERGE : i + 1; }
// n だけ進んだときに止まるマス（赤いマスより先へは行けない）
function goalOf(P, n) { var q = {at: P.at, way: P.way}; do q.at = nextCell(q); while (--n > 0 && CELL[q.at].k !== "r"); return q.at; }
function step(T, left) {
  var P = cur(T);
  T.run = {i: P.at, t: now()}; // 車は、前のマスからなめらかに動く
  P.at = nextCell(P); left--;
  soundAll(T, "uiClick", 0.25, 1.5);
  T.dirty = true;
  var q = CELL[P.at];
  if (q.k === "r") left = 0; // 赤いマスでは必ず止まる
  if (q.k === "g" && left) payday(T, P, 1);
  if (left > 0) later(T, C.stepMs, () => { step(T, left); }); else later(T, C.stepMs + 150, () => { land(T); });
}
function payday(T, P, k) {
  var J = trait(P), big = J.hit && hitBy(J.hit[0]), n = Math.round(salary(T, P, true) * k * (big ? J.hit[1] : 1) / 10) * 10;
  if (J.tax) T.players.forEach((Q) => { if (Q !== P && !Q.goal && Q.cash >= J.tax) { pay(T, Q, -J.tax); n += J.tax; } });
  pay(T, P, n);
  if (big) say(T, `${cname(P)} の仕事が大当たり（給料 ${J.hit[1]} 倍）`, YEL);
  if (J.find && hitBy(J.find)) { addTreasure(P); say(T, `${cname(P)} が仕事中にお宝を見つけました`, YEL); }
  if (k === 1) jot(T, `${cname(P)} の給料日 ${plus(n)}`, MINT); // 止まったときは、できごとの札が記録に残る
  if (!P.bot) lowText(P.pid, "給料 " + plus(n), 1500);
  return n;
}
// できごとの札を出す。then: 札を閉じたあとにすること（なければターンの終わりへ）
function card(T, title, text, eff, kind, then) {
  T.card = {title, text, eff, kind, then: then || toDone};
  T.cardEnd = now() + (T.fast ? 300 : cur(T).bot ? C.cardBotMs : C.cardMs);
  setSub(T, "card");
  say(T, `${cname(cur(T))}「${title}」${text}${eff ? "  " + eff : ""}`, {b: "#9cc4ff", o: ORG, r: PINK, g: MINT, p: "#d7b3ff"}[kind]);
  soundAll(T, kind === "o" ? "horrorAccent1" : kind === "g" ? "exp_collect" : "rpgBookFlip1", 0.4, 1.1);
}
function closeCard(T) { var c = T.card; if (!c) return; T.card = null; c.then(T); }
// 選んでもらう。opts: [{ t: 名前, d: 説明, off: 選べない理由, w: Bot の選びやすさ, fn }]
function ask(T, title, text, opts) { T.ask = {title, text, opts}; T.deadline = now() + C.askMs; T.card = null; setSub(T, "ask"); }
function choose(T, k) {
  var o = T.ask && T.ask.opts[k];
  if (T.sub !== "ask" || !o || o.off) return;
  T.ask = null;
  o.fn(cur(T));
}
function autoChoose(T) {
  var L = T.ask.opts.map((o, i) => i).filter((i) => !T.ask.opts[i].off && T.ask.opts[i].w > 0), n = Math.random() * L.reduce((a, i) => a + T.ask.opts[i].w, 0);
  for (var i of L) { n -= T.ask.opts[i].w; if (n <= 0) return choose(T, i); }
  choose(T, L.length ? L[L.length - 1] : findIdx(T.ask.opts, (o) => !o.off));
}
function wOf(P, k, i) { return P.bot ? MIND[P.mind][k][i] : i ? 0 : 1; } // 人の時間切れは 1 番目を選ぶ

function askWay(T) {
  var P = cur(T), go = (w) => { P.way[0] = w; P.go1 = true; };
  ask(T, "最初の道を選ぶ", "どちらでスタートする？", [
    {t: "ビジネスコース", d: "すぐに就職して、早くからかせぐ", w: wOf(P, "r1", 0), fn: () => {
      go(0);
      ask(T, "最初の仕事", "好きな仕事に就ける", shuffle([1, 2, 3, 4, 12, 15, 19, 22, 23, 24, 27, 28]).slice(0, 4).map((j) => ({t: JOBS[j][0], d: JOBS[j][4], w: JOBS[j][1], fn: () => { setJob(T, P, j); askDream(T, P); }})));
    }},
    {t: "大学コース", d: "奨学金 1,000万円の借金・学力 +30", w: wOf(P, "r1", 1), fn: () => { go(1); P.student = true; P.debt += 1000; stats(P, [30, 0, 0]); say(T, `${cname(P)} が大学に入りました（奨学金の借金 1,000万円・学力 ${P.st[0]}）`, ccol(P)); askDream(T, P); }},
  ]);
}
function askDream(T, P) {
  ask(T, "人生の目標", `かなえると、精算で +${yen(C.dreamBonus)}`, shuffle(DREAM.map((q, i) => i)).slice(0, 4).map((i) => ({t: DREAM[i][0], d: DREAM[i][1], w: 1, fn: () => { P.dream = i; jot(T, `${cname(P)} が人生の目標を決めました`, ccol(P)); free(T); }})));
}
// 見込みの給料が高い順に、n 個の仕事をえらぶ
function hopes(P, list, bonus, n) { return list.filter((j) => j !== P.job).sort((a, b) => chance(P, b, bonus) * JOBS[b][1] - chance(P, a, bonus) * JOBS[a][1]).slice(0, n); }
// 仕事にいどむ選択肢（失敗したら back の仕事になる）
function jobOpt(T, P, j, bonus, back, w) {
  return {t: JOBS[j][0], d: `給料 ${yen(JOBS[j][1])}  成功率 ${pct(chance(P, j, bonus))}`, w, fn: () => {
    var ok = hunt(T, P, j, bonus);
    P.did.job = false;
    if (!ok && back != null) setJob(T, P, back);
    card(T, ok ? "合格" : "不合格", ok ? `${JOBS[j][0]}になった` : back != null ? `${JOBS[back][0]}として働きはじめた` : "今の仕事を続ける", ok ? `給料 ${yen(salary(T, P))}` : "", ok ? "b" : "o");
  }};
}
function askWork(T, P) {
  if (P.student) return ask(T, "就職活動", "大学を卒業した。新卒は受かりやすい", hopes(P, shuffle([5, 8, 9, 13, 14, 16, 25, 10, 12]).slice(0, 6), 0.3, 3).concat(2).map((j) => jobOpt(T, P, j, 0.3, 1, chance(P, j, 0.3) * JOBS[j][1])));
  var L = hopes(P, shuffle(JOBS.map((x, k) => k).filter((k) => k && k !== 11)).slice(0, 10), 0.15, 3);
  ask(T, "仕事の転機", "これからの働き方を決める", [
    !P.job ? {t: "会社員になる", d: "給料 400万円・必ず受かる", w: 4, fn: () => { setJob(T, P, 1); card(T, "就職", "会社員として働きはじめた", `給料 ${yen(salary(T, P))}`, "b"); }} :
      P.lv > 2 ? {t: "今の仕事を続ける", d: "特別ボーナス +500万円", w: 4, fn: () => { pay(T, P, 500); card(T, "特別ボーナス", "長年の働きが認められた", "+500万円", "b"); }} :
        {t: "今の仕事で昇進", d: `${JOBS[P.job][0]} Lv${P.lv + 1} になる`, w: 4, fn: () => { promote(T, P); card(T, "昇進", "働きぶりが認められた", `給料 ${yen(salary(T, P))}`, "b"); }},
    jobOpt(T, P, L[0], 0.15, null, P.bot && !P.mind ? 1 : 3), jobOpt(T, P, L[1], 0.15, null, P.bot && !P.mind ? 1 : 2), jobOpt(T, P, L[2], 0.15, null, 1),
  ]);
}
function askWed(T, P) {
  if (P.mate) { pay(T, P, 300); return card(T, "結婚記念日", "ふたりで旅行に行った", "お祝い +300万円", "r"); }
  ask(T, "結婚", "大切な人と出会った。結婚する？", [
    {t: "結婚する", d: "全員からご祝儀。給料日に +100万円", w: 9, fn: () => { card(T, "結婚", "助手席にパートナーが乗った", marry(T, P), "r"); }},
    {t: "しない", d: "+200万円・ステータス全部 +6", w: P.bot ? 1 : 0, fn: () => { pay(T, P, 200); stats(P, [6, 6, 6]); card(T, "自分の道", "自由な時間を自分に使った", "+200万円  ステータス +6", "r"); }},
  ]);
}
function askHome(T, P) {
  var m = MIND[P.mind], opts = [0, 1, 2].map((k) => {
    var p = Math.round(landPrice(T, k) * 0.9 / 10) * 10, far = P.cash + C.loan * 2 < p;
    return {t: LAND[k][0], d: yen(p) + (P.cash < p ? "（足りない分は借金）" : ""), off: landCount(P) >= 6 ? "持てる家は 6 軒までです" : far ? "借りても足りません" : "", w: P.bot && P.cash - p > (P.mind === 2 ? -1500 : m.land * 0.5) ? k + 1 : 0,
      fn: () => { buyLand(T, P, k, p, true); card(T, "マイホーム", `${LAND[k][0]}を手に入れた`, "総資産 " + yen(worth(T, P)), "r"); }};
  });
  opts.push({t: "買わない", d: "引っ越しはまた今度", w: P.bot ? 0.5 : 1, fn: () => { card(T, "マイホーム", "今回は見送った", "", "r"); }});
  ask(T, "マイホーム", "今だけ 1 割引き。家を買う？", opts);
}
function askFork(T, P) {
  var go = (w, name) => ({w: wOf(P, "r2", w), fn: () => { P.way[1] = w; card(T, name, ["安定した道を進む", "大きな勝負の道を進む", "世界と舞台の道を進む"][w], "", "r"); }}), L = [["堅実ルート", "給料日が多くて安定（外側の道）"], ["起業・投資ルート", "数千万円の大勝ちか大損（真ん中）"], ["海外・芸能ルート", "魅力アップと大当たり（海ぞい）"]];
  ask(T, "人生の分岐", "進む道を選ぶ", L.map((x, w) => { var o = go(w, x[0]); o.t = x[0]; o.d = x[1]; return o; }));
}
function askTurn(T, P) {
  var bet = [45, 2, {m: 3500}, {m: -1000}, "", ""], p = luck(P, bet);
  ask(T, "人生の転機", "ここからどう生きる？", [
    {t: "こつこつ貯金", d: "+600万円", w: P.bot && P.mind === 1 ? 0.5 : 4, fn: () => { pay(T, P, 600); card(T, "貯金", "地道にお金をためた", "+600万円", "r"); }},
    {t: "大勝負に出る", d: `成功率 ${pct(p)}  +3,500万円 / -1,000万円`, w: P.bot ? [1, 8, 3][P.mind] : 0, fn: () => { var ok = hitBy(p); pay(T, P, ok ? 3500 : -1000); card(T, ok ? "大成功" : "失敗", ok ? "勝負に勝った" : "勝負に負けた", ok ? "+3,500万円" : "-1,000万円", ok ? "b" : "o"); }},
    {t: "学び直し", d: "ステータス全部 +10・昇進", w: P.bot ? 1.5 : 0, fn: () => { stats(P, [10, 10, 10]); promote(T, P); card(T, "学び直し", "新しいことを学んだ", "ステータス +10", "r"); }},
  ]);
}
function askFound(T, P) {
  var p = chance(P, 11, 0.2);
  ask(T, "起業のチャンス", "1,000万円で会社を作る？", [
    {t: "見送る", d: "今の仕事を続ける", w: P.bot ? [8, 1, 3][P.mind] : 1, fn: () => { card(T, "起業", "今回は見送った", "", "p"); }},
    {t: "会社を作る", d: `成功率 ${pct(p)}  成功で社長 / 失敗 -500万円`, off: P.job === 11 ? "もう社長です" : P.cash < 1000 ? "1,000万円いります" : "", w: P.bot ? 4 : 0, fn: () => { var ok = hunt(T, P, 11, 0.2); P.did.job = false; card(T, ok ? "起業成功" : "起業失敗", ok ? "会社社長になった" : "会社はうまくいかなかった", ok ? `給料 ${yen(salary(T, P))}` : "-500万円", ok ? "b" : "o"); }},
  ]);
}
// 止まったマスのできごと
function land(T) {
  T.aim = -1;
  var P = cur(T), i = P.at, q = CELL[i], e = T.ev[i], n;
  if (i === GOAL) {
    P.goal = ++T.goals;
    n = C.goalBonus[P.goal - 1] || 0;
    pay(T, P, n);
    soundAll(T, "crowdCheer", 0.6, 1);
    var d = debtOf(P); // 借金は、ここで利息つきで自動的に返す（足りない分は最終精算で引く）
    if (d && P.cash >= d) { P.debt = 0; pay(T, P, -d); say(T, `${cname(P)} が借金を利息つきで返しました（${yen(d)}）`, ASH); }
    return card(T, "ゴール", `${P.goal} 番目にゴールした`, (n ? "ボーナス +" + yen(n) : "") + (d ? `  借金の返済 -${yen(d)}` : ""), "r");
  }
  if (q.k === "r") return {6: askWork, 14: askWed, 23: askHome, 28: askFork, 50: askTurn}[i](T, P);
  if (q.k === "g") { n = payday(T, P, 1.5); return card(T, "給料日", "ぴったり止まって 1.5 倍", plus(n), "g"); }
  if (q.sp === "tr") { n = addTreasure(P); return card(T, "お宝", "お宝カードを手に入れた", P.bot ? "ゴールで売れる" : `「${TREASURE[n][0]}」 ${yen(TREASURE[n][1])}`, "b"); }
  if (q.sp === "kid") {
    if (!P.mate) { stats(P, [0, 0, 6]); return card(T, "おいっ子", "親せきの子と遊んだ", "魅力+6", "b"); }
    if (P.kids >= 4) { pay(T, P, 300); return card(T, "家族旅行", "にぎやかな旅になった", "お祝い +300万円", "b"); }
    n = P.kids < 3 && hitBy(0.15) ? 2 : 1;
    P.kids += n;
    soundAll(T, "exp_levelup", 0.5, 1.3);
    return card(T, n > 1 ? "ふたご誕生" : "子ども誕生", "後ろの席に子どもが乗った", `子ども ${P.kids} 人  ゴールで +${yen(P.kids * C.kidBonus)}`, "b");
  }
  if (e[2].found) return askFound(T, P);
  if (e[2].pick) return ask(T, e[0], e[1], e[2].pick.map((o, k) => ({t: o[0], d: o[1], w: P.bot ? o[3] : k ? 0 : 1, fn: () => { card(T, e[0], o[0], effect(T, P, o[2]) || "何も起きなかった", q.k); }})));
  card(T, e[0], e[1], effect(T, P, e[2]), q.k);
}
// 最終精算
function finish(T) {
  T.phase = "over"; T.sub = "over"; T.q = []; T.card = null; T.ask = null; T.wheel = null; T.aim = -1; T.overAt = now() + C.resultMs;
  T.result = T.players.map((P) => ({cash: P.cash, land: landWorth(T, P) + shopSell(P), dream: dreamOk(T, P) ? C.dreamBonus : 0, paper: P.units[0] * priceOf(T, 0) + P.units[1] * priceOf(T, 1), tr: treasure(P), kids: P.kids * C.kidBonus, debt: -debtOf(P), sum: worth(T, P)}));
  T.rank = ranking(T);
  var W = T.players[T.rank[0]];
  say(T, timeUp(T) && !T.players.every((P) => P.goal) ? "制限時間になりました。最終精算をします" : "全員がゴールしました。最終精算をします", YEL);
  say(T, `優勝: ${cname(W)}  総資産 ${yen(T.result[T.rank[0]].sum)}`, YEL);
  T.rank.forEach((i, k) => {
    var P = T.players[i];
    say(T, `${k + 1}位 ${cname(P)}  ${yen(T.result[i].sum)}`, ccol(P));
    if (P.bot || !P.pid) return;
    dbAdd(P.pid, "life_play", 1);
    var top = dbGet(P.pid, "life_best");
    if (T.result[i].sum > top) dbAdd(P.pid, "life_best", T.result[i].sum - top);
    if (!k) { dbAdd(P.pid, "life_win", 1); if (reward()) tell(P.pid, `優勝コイン +${reward()}（所持 ${dbAdd(P.pid, "coins", reward())}）`, YEL); }
    bigText(P.pid, k ? k + 1 + "位" : "優勝", 3000);
    sound(P.pid, k ? "exp_levelup" : "crowdCheer", 0.6, 1);
    rankAward(P.pid, "board", k, T.rank.length, null);
  });
  T.dirty = true;
}
function reset(T) {
  T.players = []; T.q = []; T.log = []; T.card = null; T.ask = null; T.wheel = null; T.aim = -1; T.result = null; T.num = 0;
  T.phase = humans(T) ? "lobby" : "idle"; T.sub = "";
  if (T.phase === "idle") { T.host = null; T.rules = defRules(); clearTable(T); } else deal(T);
  T.dirty = true;
  changed();
}

// ---- 7. Bot（時間切れの代打ちにも使う） ----
// 自分の番の Bot: 1 回呼ばれるごとに 1 つだけ行動する。することがなければ false
function botAct(T, P) {
  var m = MIND[P.mind], near = P.at >= MERGE && P.at < UNI, spare = P.cash - m.keep, k;
  if (P.debt && spare >= 500 && (P.mind !== 2 || near)) return repay(T, P, Math.floor(spare / 100) * 100);
  if (P.cash >= m.insure && !near) for (k of [0, 2, 1]) if (!insBad(P, k)) return insure(T, P, k);
  if (!P.did.job && !P.student) {
    var now0 = salary(T, P), j = best(shuffle(JOBS.map((x, i) => i)).slice(0, 12).filter((i) => i && i !== P.job && !huntBad(P, i)), (i) => (JOBS[i][1] - now0) * chance(P, i));
    if (j != null && JOBS[j][1] > now0 * 1.15 && chance(P, j) >= (j === 11 ? Math.max(0.35, m.dare) : m.dare)) { hunt(T, P, j); return true; }
  }
  if (!P.student && !examBad(P) && spare > 700 && hitBy(0.4)) return exam(T, P);
  if (!P.did.self && spare > 300) { k = P.dream > 1 && P.dream < 5 && P.st[P.dream - 2] < 80 ? P.dream - 2 : m.train[P.turns % 3]; if (P.st[k] < 95) return train(T, P, k); }
  if (!sideBad(P) && spare > SIDE[P.side + 1][2] + 200 && !near) return sideJob(T, P);
  // 暮らし・お店・勝負・進み方は、1 ターンに 1 回だけ考える
  if (!P.did.plan) {
    P.did.plan = true;
    k = !P.mate && P.at > WED && spare > 500 && hitBy(0.35) ? 0 : P.mate && P.kids < (P.dream ? 2 : 4) && spare > 1500 ? 1 : !P.pet && P.dream === 4 && spare > 400 ? 4 : P.mind === 1 && spare > 800 && hitBy(0.3) ? 3 : spare < 0 && hitBy(0.5) ? 5 : -1;
    if (k >= 0 && live(T, P, k)) return true;
    if (!near && P.shop < 0) { for (k = P.mind ? 2 : 1; k >= 0; k--) if (!shopBad(P, k) && spare > SHOP[k][1] + 300) return openShop(T, P, k); }
    else if (!near && !growBad(P) && spare > growCost(P) + 300) return growShop(T, P);
    if (P.mind === 1 && spare > 1000 && hitBy(0.4)) for (k = 0; k < 3; k++) { var i = findIdx(T.players, (Q, i) => !duelBad(T, P, i, k, 500) && duelChance(P, Q, k) > 0.52); if (i >= 0) return duel(T, P, i, k, 500); }
    if (spare > 500 && hitBy(P.mind === 1 ? 0.3 : 0.08)) P.pace = P.mind === 1 ? 2 : 1;
  }
  if (P.did.deal) return false;
  P.did.deal = true;
  if (!near && landCount(P) < (P.dream === 1 ? 5 : m.max)) for (k = 3; k >= 0; k--) if (!landBad(T, P, k) && P.cash - priceFor(T, P, k) >= m.land) return buyLand(T, P, k, priceFor(T, P, k));
  // 株と仮想通貨: 決めた割合に近づける。大きく上がったら売って利益を取る
  for (k = P.mind === 1 ? 1 : 0; k < 2; k++) {
    var p = priceOf(T, k), have = P.units[k], up = have ? have * p / Math.max(1, P.paid[k]) : 1, aim = Math.floor((P.cash + have * p) * m[k ? "coin" : "stock"] * (T.mk.eco < 0 && P.mind !== 1 ? 0.4 : 1) / p);
    if (have && up > (P.mind === 1 ? 2.2 : 1.6)) return trade(T, P, k, -Math.ceil(have * 0.6));
    if (aim > have * 1.15 + 1 && spare > p * 2) return trade(T, P, k, Math.min(aim - have, Math.floor(spare / p)));
    if (have && aim < have * 0.55 && T.mk.eco < 0) return trade(T, P, k, aim - have || -1);
  }
  return false;
}
function toBot(T, P) { say(T, P.name + " は時間切れが続いたので Bot に交代します", ORG); stand(P.pid, "時間切れ"); }
function timers(T) {
  var t = now(), P;
  while (T.q.length && T.q[0].at <= t && T.phase === "play") T.q.shift().fn();
  if (T.phase !== "play" || T.q.length) return;
  P = cur(T);
  if (timeUp(T) && (T.sub === "free" || T.sub === "done")) return finish(T);
  if (T.sub === "card") { if (t >= T.cardEnd) closeCard(T); return; }
  if (P.bot) {
    if (t < T.botAt) return;
    T.botAt = t + (T.fast ? 100 : C.botDelayMs); T.dirty = true;
    if (T.sub === "ask") return autoChoose(T);
    if (T.sub === "free") { if (!botAct(T, P)) spin(T); return; }
    return nextTurn(T);
  }
  if (t < T.deadline) return;
  if (T.sub === "done") return nextTurn(T);
  if (++P.timeouts >= C.maxTimeouts) return toBot(T, P);
  tell(P.pid, "時間切れのため、自動で進めます（続くと Bot に交代します）", ORG);
  if (T.sub === "ask") autoChoose(T); else spin(T);
}

// ---- 8. メッシュ（上限の管理・見える人の制御） ----
var COUNT = 0, MESHES = {}, PRIV = {}, SIGN = {}, TAGKEY = {}, HIT = {}, VISKEY = {}, FULL = false;
function others() { return MESH_COUNT + BG.meshCount() + MONO.meshCount() + CATAN.meshCount() + AIM.count(); }
function room() { return Math.min(C.maxMeshes, C.lobbyCap - others()) - COUNT; } // あと何体作れるか
function boxOpts(z, col) { return glowBox(z[0], z[1], z[2], col.slice(0, 3), col[3] || C.glow); }
// z: [幅, 高さ, 奥行き]、look: RGB か ブロック名、p: [x, 底の y, z]、pid: この人だけに見せる、sign: 立っている人にも見せる案内
function mk(z, look, p, pid, sign) {
  if (room() <= 0) { FULL = true; return null; }
  var id = typeof look === "string" ? newMesh("BloxdBlock", {blockName: look, size: z}) : newMesh("Box", boxOpts(z, look));
  if (id == null) { FULL = true; return null; }
  COUNT++;
  MESHES[id] = p.T;
  if (pid) PRIV[id] = pid;
  if (sign) SIGN[id] = sign;
  mov(id, p, z[1]);
  setAll(id, "canAttack", false); setAll(id, "canSee", false);
  pids().forEach((q) => { if (sees(q, id)) setSee(q, id, true); });
  return id;
}
function mov(id, p, h) { if (id != null) setPos(id, p[0], meshY(p[1], h), p[2]); }
function resize(id, z, look) { if (id != null) reshape(id, typeof look === "string" ? "BloxdBlock" : "Box", typeof look === "string" ? {blockName: look, size: z} : boxOpts(z, look)); }
function del(id) {
  if (id == null || !MESHES[id]) return;
  dropMesh(id);
  delete MESHES[id]; delete PRIV[id]; delete SIGN[id]; delete TAGKEY[id]; delete HIT[id];
  COUNT = Math.max(0, COUNT - 1);
}
function setHit(id, k) {
  if (id == null) return;
  var isNew = !HIT[id];
  HIT[id] = k;
  if (isNew) { setAll(id, "interactable", true); setAll(id, "interactionPrompt", "選ぶ"); }
}
// 1 行の名札。幅 w（ブロック）に収まるいちばん大きい文字にする。max: 文字の大きさの上限（カメラの高さ 23.5 のときの値）
function tag(id, parts, bg, w, max) {
  if (id == null) return;
  var n = 0, o = null;
  if (parts) {
    parts.forEach((p) => { n += emLen(p.str); });
    var px = fitPx(C.text, Math.max(0.6, n), w, (max || 60) * C.text.scale);
    o = {content: parts.map((p) => ({str: p.str, style: {color: p.style.color, fontWeight: "700", fontSize: px + "px"}})), backgroundColor: bg, fit: [C.text, w, (max || 60) * C.text.scale]};
  }
  var k = JSON.stringify(o);
  if (TAGKEY[id] === k) return;
  TAGKEY[id] = k;
  setAll(id, "nameTagInfo", o);
}
// 見える人: その卓に座っている人だけ。どこにも座っていない人には、入口の案内（SIGN 1: みんなに / 2: 座っていない人にだけ）
function sees(pid, id) { var T = tableOf(pid); if (T || (showOthers() && !elsewhere(pid))) return SIGN[id] !== 2 && (!T || MESHES[id] === T) && (!PRIV[id] || PRIV[id] === pid); return !!SIGN[id] && !elsewhere(pid); }
function refreshVis() {
  pids().forEach((pid) => {
    var T = tableOf(pid), key = T ? "t" + T.i : elsewhere(pid) ? "0" : "s";
    if (VISKEY[pid] === key) return;
    VISKEY[pid] = key;
    for (var id in MESHES) setSee(pid, id, sees(pid, id));
  });
}
// 盤の上の位置（u: 右, v: 手前, h: 盤の面からの高さ）→ ワールド座標
function at(T, u, v, h) { var p = [T.cx + u, T.oy + 1 + (h || 0), T.cz - v]; p.T = T; return p; } // p.T: どの卓の物か
// 名札はメッシュより少し上・奥に出るので、(u, v) に重なって見えるようにずらした位置
function lab(T, u, v, h) { var K = C.camera, k = C.text.lift / (K.height - 1); return at(T, u + (K.side - u) * k, v + (K.back - v) * k + C.text.back, h); }
// 同じ種類のブロックは近い 100 個までしか見えないので、マスの名前（name）とほかの文字でブロックを分ける
function mkText(T, u, v, h, pid, sign, name) { return mk([0.04, 0.02, 0.04], name ? B.mark : B.mark2, lab(T, u, v, h), pid, sign); }

// ---- 9. 盤・車・ルーレットを描く ----
var BC = {};
function setB(x, y, z, name) { putBlock(BC, x, y, z, name); }
var EDGE = {w: 37, d: 31, left: 14}; // 盤の大きさ（ふちを含む）と、左の表を置く幅
function onMat(b, x, z) { return x >= b[0] - EDGE.left && x < b[0] + EDGE.w && z >= b[2] && z < b[2] + EDGE.d; }
function seatAt(T, x, z) { return findIdx(T.seatPos, (s) => Math.floor(s[0]) === x && Math.floor(s[2]) === z); }
function centerOf(b) { return [b[0] + EDGE.w / 2, b[2] + EDGE.d / 2]; }
// 自動で決める 6 席: 奥に 3 つ、手前に 3 つ
function seatsFor(b) { var c = centerOf(b); return [[-9, 17], [0, 17], [9, 17], [-9, -17], [0, -17], [9, -17]].map((s) => [c[0] + s[0], b[1] + 1, c[1] + s[1]]); }
function initTables() {
  resolveBlocks();
  (CFG.lifeTables || []).forEach((d, i) => {
    var b = d.base || (i ? null : (lifeAnnex() || {}).base);
    if (!b) return;
    var c = centerOf(b);
    TB.push({
      i: TB.length, name: d.name || C.title, base: b, bx: b[0], oy: b[1], bz: b[2], cx: c[0], cz: c[1], ready: false, col: 0, seatPos: (d.seats || seatsFor(b)).slice(0, 6),
      seats: [null, null, null, null, null, null], host: null, phase: "idle", sub: "", rules: defRules(), players: [], q: [], log: [], ev: [], mk: null, names: [], land: [], landKey: null, cars: {}, pub: {}, wh: null, aim: -1, lod: 0, dirty: true,
    });
  });
}
var CMAP = {};
CELL.forEach((q, i) => { for (var k = 0; k < 6; k++) CMAP[(q.x + k % 3) + "," + (q.z + (k > 2 ? 1 : 0))] = i + 1; });
// その座標にあるマスの番号 + 1（なければ undefined）
function cellAt(T, x, z) { return CMAP[(Math.floor(x) - T.bx - 1) + "," + (T.bz + EDGE.d - 2 - Math.floor(z))]; }
// 盤を少しずつ作る（1 回に 4 列）。道は床と同じ高さ、土地はその 1 段下。川は道の下を通るので、道が橋になる
function buildTable(T) {
  for (var n = 0; n < 4 && !T.ready; n++) {
    var x = T.bx - EDGE.left + T.col, i = x - T.bx, top, base, y;
    try { if ([T.bz, T.bz + EDGE.d - 1].some((z) => api.getBlock(x, T.oy, z) === "Unloaded")) return false; } catch (e) { return false; }
    for (var j = 0; j < EDGE.d; j++) {
      var z = T.bz + j, c = CMAP[(i - 1) + "," + (EDGE.d - 2 - j)], sc = null;
      if (i < 0) top = B.mat; else if (!i || !j || i === EDGE.w - 1 || j === EDGE.d - 1) top = B.frame; else if (c) top = B[CELL[c - 1].k + c % 2]; else { top = "Air"; sc = B.sc[MAP[EDGE.d - 2 - j][i - 1]]; }
      if (sc) {
        // 草花は、場所ごとにちがう種類を 1 つだけ植える
        base = sc.base || B.grass;
        if (sc.base === B.water) setB(x, T.oy - 2, z, B.deep);
        setB(x, T.oy - 1, z, base);
        for (y = 0; y < 4; y++) setB(x, T.oy + y, z, sc.one ? y ? "Air" : sc.up[(x + z * 2) % sc.up.length] : sc.up[y] || "Air");
      } else {
        if (CMAP[(i - 1) + "," + (EDGE.d - 2 - j)]) setB(x, T.oy - 1, z, B.under);
        setB(x, T.oy, z, top);
        for (y = 1; y < 4; y++) setB(x, T.oy + y, z, "Air");
      }
    }
    if (++T.col >= EDGE.left + EDGE.w) {
      T.seatPos.forEach((s, k) => { setB(Math.floor(s[0]), Math.floor(s[1]) - 1, Math.floor(s[2]), B.p[k]); }); // 席の色 = プレイヤーの色
      T.ready = true;
    }
  }
  return true;
}
// 道の案内（分かれ道の行き先）: [文字, u, v, 幅, 高さ]
var GUIDE = [["仕事", -16.5, 13.4, 2.1, 0.1], ["大学", -11.5, 12.8, 2.4, 1.2], ["堅実", 16.5, -0.6, 2.2, 0.1], ["起業", 9.5, 1.4, 2.2, 0.1], ["海外", 11, -3.1, 2.6, 0.1]];
// 飾り [u, v, 高さ, 幅, 厚み, 奥行き, ブロック]: 橋の手すり・海の船
var DECO = [
  [-0.5, -12.5, 0, 6, 0.3, 0.14, "fence"], [-0.5, -10.4, 0, 3, 0.3, 0.14, "fence"], [-6, -10.55, 0, 3, 0.3, 0.14, "fence"], [-6, -8.45, 0, 3, 0.3, 0.14, "fence"],
  [5.4, 7.6, -0.9, 3, 0.5, 1, "fence"], [5.2, 7.6, -0.4, 1.7, 0.4, 0.7, "pin0"], [5, 7.6, 0, 0.4, 0.5, 0.4, "roof"], [8.9, 6.1, -0.9, 1.1, 0.35, 0.6, "p0"], [8.9, 6.1, -0.55, 0.12, 0.8, 0.5, "pin0"],
];
// マスの名前・案内・飾り。細かさが下がるほど少なくする（2: 赤いマスの名前だけ。マスの色は床のブロックで分かる）
function drawLand(T) {
  var key = T.phase === "idle" ? "" : T.boardNo + ":" + T.lod;
  if (T.landKey === key) return;
  T.landKey = key;
  T.names.concat(T.land).forEach(del);
  T.names = []; T.land = [];
  if (!key) return;
  CELL.forEach((q, i) => {
    if (T.lod > 1 && q.k !== "r") return;
    var id = mkText(T, q.u, q.v - 0.6, 0.04, null, 0, true);
    T.names[i] = id;
    tag(id, [S(cellName(T, i))], KIND[q.k][1], cellName(T, i).length > 4 ? 3.25 : 2.95, 64);
  });
  GUIDE.forEach((g) => { var id = mkText(T, g[1], g[2], g[4]); T.land.push(id); tag(id, [S(g[0], "#fff176")], "#22303c", g[3], 60); });
  if (!T.lod) RIM.forEach((r) => { T.land.push(mk([r[2] + 0.34, 0.14, r[3] + 0.34], B.rim, at(T, r[0], r[1], -0.18))); });
  if (!T.lod) DECO.forEach((d) => { T.land.push(mk([d[3], d[4], d[5]], B[d[6]], at(T, d[0], d[1], d[2]))); });
}
// 車の部品 [前へ, 高さ, 横へ, [長さ, 高さ, 幅], ブロック]。f: 向き（0 右 / 1 左 / 2 奥 / 3 手前）。家族のピン: 白 = 本人（前の席）、桃 = パートナー（助手席）、黄 = 子ども（後ろの席）
function carParts(T, P, s, f, lod) {
  var c = B.p[P.c], L = [[0, 0.1, 0, [1.5, 0.26, 0.8], c]], add = (x, h, v, z, b) => { L.push([x, h, v, z, b]); };
  if (lod < 2) {
    add(0.45, 0, 0, [0.3, 0.2, 0.94], B.tire); add(-0.45, 0, 0, [0.3, 0.2, 0.94], B.tire);
    if (!lod) { add(0.36, 0.36, 0, [0.1, 0.22, 0.7], B.glass); add(-0.69, 0.36, 0, [0.1, 0.18, 0.8], c); }
  }
  add(0.1, 0.36, -0.19, [0.22, 0.3, 0.22], B.pin0);
  if (P.mate) add(0.1, 0.36, 0.19, [0.22, 0.3, 0.22], B.pin1);
  for (var k = 0; k < P.kids; k++) add(k < 2 ? -0.21 : -0.48, 0.36, k % 2 ? 0.19 : -0.19, [0.18, 0.22, 0.18], B.pin2);
  s *= C.text.scale;
  return L.map((q) => {
    var x = q[0] * s * (f % 2 ? -1 : 1), v = q[2] * s, z = q[3].map((n) => Math.round(n * s * 100) / 100);
    return f > 1 ? [v, q[1] * s, f > 2 ? Math.abs(x) * (q[0] < 0 ? -1 : 1) : -Math.abs(x) * (q[0] < 0 ? -1 : 1), [z[2], z[1], z[0]], q[4]] : [x, q[1] * s, v, z, q[4]];
  });
}
// 同じマスに n 台いるときの、k 台目の位置と大きさ [右へ, 手前へ, 倍率]
function carSlot(n, k) { return n < 2 ? [0, 0.48, 1] : n < 3 ? [k ? 0.75 : -0.75, 0.48, 0.76] : n < 4 ? [(k - 1) * 0.98, 0.48, 0.5] : [(k % 3 - 1) * 0.98, k < 3 ? 0.2 : 0.74, 0.46]; }
function drawCar(T, key, u, v, h, L) {
  var K = T.cars[key], sig = L.map((q) => q[4]).join(), size = L.map((q) => q[3].join("x")).join(), pos = [u, v, h].map((x) => x.toFixed(2)).join() + L.map((q) => q[0].toFixed(2)).join();
  if (K && (K.sig !== sig || K.ids.some((x) => x === null))) { K.ids.forEach(del); K = null; }
  if (!K) { T.cars[key] = {sig, size, pos, ids: L.map((q) => mk(q[3], q[4] === "aim" ? [255, 208, 0, 0.7] : q[4], at(T, u + q[0], v + q[2], h + q[1])))}; return; }
  if (K.size !== size) { K.size = size; L.forEach((q, i) => resize(K.ids[i], q[3], q[4])); }
  if (K.pos !== pos) { K.pos = pos; L.forEach((q, i) => mov(K.ids[i], at(T, u + q[0], v + q[2], h + q[1]), q[3][1])); }
}
var PODIUM = [0, -3.8, 3.8];
// 進んでいる車: 前のマスから今のマスへ、進む向きに走らせる
function driveCar(T) {
  var P = cur(T), q = CELL[P.at], o = T.run ? CELL[T.run.i] : q, k = T.run ? clamp((now() - T.run.t) / (C.stepMs * (T.fast ? 0.2 : 0.85)), 0, 1) : 1, du = q.u - o.u, dv = q.v - o.v;
  drawCar(T, "c" + T.turn, o.u + du * k, o.v + dv * k + 0.2, 0.1 + 0.35 * Math.sin(Math.PI * k), carParts(T, P, 1, Math.abs(dv) > Math.abs(du) ? dv < 0 ? 2 : 3 : du < 0 ? 1 : 0, T.lod));
}
function drawCars(T) {
  var on = T.phase === "play" || T.phase === "over", want = {}, cell = {}, P = T.phase === "over" ? T.players[T.rank[0]] : cur(T);
  if (on) {
    T.players.forEach((Q, i) => { if (T.sub !== "move" || i !== T.turn) (cell[Q.at] = cell[Q.at] || []).push(i); });
    T.players.forEach((Q, i) => {
      want["c" + i] = true;
      if (T.sub === "move" && i === T.turn) return driveCar(T);
      var q = CELL[Q.at], list = cell[Q.at] || [], s = carSlot(list.length, list.indexOf(i)), w = CELL[Q.at === GOAL ? GOAL : nextCell(Q)];
      drawCar(T, "c" + i, q.u + s[0], q.v + s[1], 0.03, carParts(T, Q, s[2], w.u < q.u ? 1 : 0, T.lod));
    });
    // 中央の台: 番の人の車を大きく見せる（家族のピンがよく見える）
    if (!T.lod && !T.card && T.phase === "play") { want.big = true; drawCar(T, "big", WH.u - 3.9, STAGE.v, 0.12, carParts(T, P, 1.7, 0, 0)); }
    // 止まるマスの目印
    if (T.aim >= 0) { want.aim = true; drawCar(T, "aim", CELL[T.aim].u, CELL[T.aim].v, 0.01, [[0, 0, 0, [2.96, 0.02, 1.96], "aim"]]); }
    // 表彰台: 上位 3 人の車をのせる
    if (T.phase === "over" && T.lod < 2) T.rank.slice(0, 3).forEach((i, k) => {
      var h = [1.1, 0.7, 0.4][k];
      want["p" + k] = true;
      drawCar(T, "p" + k, WH.u + PODIUM[k], -3.4, 0.02, [[0, 0, 0, [3.4, h, 2.4], B["top" + k]]].concat(carParts(T, T.players[i], 1.6, 0, 1).map((q) => [q[0], q[1] + h, q[2], q[3], q[4]])));
    });
  }
  for (var k in T.cars) if (!want[k]) { T.cars[k].ids.forEach(del); delete T.cars[k]; }
}

// ---- ルーレット（1〜10）。台は本物のブロック。メッシュは回せないので、虹色の 10 枚の板を円の上で動かして回って見せる ----
var WH = {u: -1, v: -2, r: 3.15}, STAGE = {v: 2.72, w: 11.2, d: 1.6};
var WCOL = [[226, 44, 44], [240, 120, 24], [236, 184, 16], [150, 200, 40], [40, 160, 70], [20, 160, 160], [40, 130, 226], [60, 74, 200], [136, 60, 200], [220, 70, 150]];
function drawWheel(T) {
  var on = T.phase === "play" || T.phase === "lobby", W = T.wh, t = now(), a = T.ang || 0, w = T.wheel, i;
  if (W && (!on || W.lod !== T.lod)) { W.ids.concat(W.txt, W.box).forEach(del); W = T.wh = null; }
  if (!on) return;
  if (w) { var k = clamp((t - w.t0) / w.ms, 0, 1); a = w.a0 + (w.a1 - w.a0) * (1 - Math.pow(1 - k, 3)); }
  var spot = (i) => { var q = (a + i * 36) * Math.PI / 180, r = i > 9 ? 1.86 : WH.r; return [WH.u + Math.sin(q) * r, WH.v - Math.cos(q) * r]; }; // 10〜19 は内側の細い板
  if (!W) {
    W = T.wh = {lod: T.lod, ids: [], txt: [], box: [], key: "", top: -1};
    if (T.lod < 2) {
      W.ids.push(mk([2.2, 0.16, 1.9], [255, 255, 255, 0.8], at(T, WH.u, WH.v - WH.r)), mk([3.4, 0.34, 2.3], [250, 246, 236], at(T, WH.u, WH.v)), mk([2.3, 0.36, 3.4], [250, 246, 236], at(T, WH.u, WH.v))); // 当たりの枠 / 中央の丸いつまみ
      if (!T.lod) W.ids.push(mk([0.5, 0.5, 0.62], B.gold, at(T, WH.u, WH.v - WH.r - 1.12))); // 当たりをさす針
    }
    for (i = 0; i < 20; i++) {
      var p = spot(i);
      if (!T.lod) W.box[i] = mk(i > 9 ? [1.2, 0.12 + i % 2 * 0.03, 1.06] : [1.84, 0.2 + i % 2 * 0.03, 1.56], WCOL[i % 10], at(T, p[0], p[1], 0.04));
      if (i < 10) W.txt[i] = mkText(T, p[0], p[1], 0.3);
    }
  }
  var key = a + (T.card ? "c" : "");
  if (W.key === key) return;
  W.key = key;
  for (i = 0; i < 20; i++) {
    var s = spot(i);
    mov(W.box[i], at(T, s[0], s[1], 0.04), (i > 9 ? 0.12 : 0.2) + i % 2 * 0.03);
    if (i > 9) continue;
    mov(W.txt[i], lab(T, s[0], s[1], 0.3), 0.02);
    tag(W.txt[i], T.card && s[1] > -1.9 ? null : [S(i + 1)], dark(WCOL[i], 0.46), 1.9, i === 9 ? 78 : 90); // できごとの札の下になる数字は消しておく
  }
  var top = Math.round((360 - a % 360) / 36) % 10; // 枠の中に来ている数字
  if (top !== W.top) { W.top = top; if (w && t - (W.tick || 0) > 90) { W.tick = t; soundAll(T, "uiClick", 0.22, 1.9); } }
}
// 全員に見える文字: いちばん上の案内・ルーレットの数字・中央の台（番の人のようす / できごとの札）
function drawPublic(T) {
  var L = {}, box = null, area = [STAGE.w, 0.06, STAGE.d, STAGE.v, 0.05], c = T.card, P = T.phase === "play" ? cur(T) : T.phase === "over" ? T.players[T.rank[0]] : null;
  function text(k, u, v, w, parts, bg, max, h, sign) { L[k] = {u, v, w, parts, bg, max, h: h || 0.1, sign}; }
  if (T.phase === "idle") {
    // 立っている人が横から読むので、縦に並べて浮かせる
    text("a", 0, 0, 12, [S(T.name, YEL)], "#5a1238", 90, 3.2, 1);
    text("b", 0, 0, 15, [S("盤をクリックして座る", WHITE), S("（1〜6 人・1 人でも Bot と遊べる）", "#ffd6e6")], "#5a1238", 50, 1.6, 1);
  } else {
    if (T.phase === "lobby" && !showOthers()) text("b", 0, 0, 15, humans(T) < 6 ? [S("盤をクリックして参加", WHITE), S(`（いま ${humans(T)} 人・もうすぐ始まります）`, "#ffd6e6")] : [S("満席です", "#ffb59b")], "#5a1238", 50, 1.6, 2);
    text("a", 0, -15, 26, guide(T), "#10202c", 64);
    if (T.phase === "play") text("n", WH.u, WH.v, 2.9, [S(T.wheel ? "…" : T.num || "？", T.num ? "#fff176" : WHITE)], "#5c3f00", 130, 0.45);
    if (c) {
      // できごとの札: 見出し・説明・結果（長いときは 2 行）
      box = {b: [24, 52, 110], o: [120, 62, 8], r: [120, 22, 34], g: [18, 84, 42], p: [76, 26, 120]}[c.kind];
      var bg = dark(box, 0.8), rows = pack(c.eff, 14);
      area = [STAGE.w, 0.06, 4.6, 1.2, 0.6];
      text("s0", WH.u, -0.42, 10.9, [S(c.title, "#fff176")], bg, 80, 0.72); text("s1", WH.u, 0.76, 10.9, [S(c.text)], bg, 60, 0.72);
      rows.forEach((r, i) => text("s" + (2 + i), WH.u, 1.84 + i * 1.02, 10.9, [S(r, MINT)], bg, 60, 0.72));
    } else if (P) {
      box = T.phase === "over" ? [96, 72, 10] : [28, 40, 54];
      var full = T.lod || T.phase === "over", u = WH.u + (full ? 0 : 1.7), w = full ? 10.9 : 7.4, work = P.student ? "大学生" : `${JOBS[P.job][0]} Lv${P.lv}`;
      text("s0", u, STAGE.v - 0.42, w, [S(T.phase === "over" ? "優勝  " : "", YEL), S(cname(P), ccol(P)), S(emLen(cname(P) + work) < (full ? 17 : 12) ? "  " + work : "")], "#16222e", 60);
      text("s1", u, STAGE.v + 0.42, w, [S("総資産 ", "#c9d6e2"), S(yen(worth(T, P)), YEL)], "#16222e", 60);
      if (T.phase === "over") T.rank.slice(0, 3).forEach((i, k) => { text("p" + k, WH.u + PODIUM[k], -1.2, 3.7, [S(`${k + 1}位 `, YEL), S(emLen(T.players[i].name) > 3.6 ? C.colors[T.players[i].c][0] : T.players[i].name, ccol(T.players[i]))], "#16222e", 56); });
    } else {
      box = [96, 24, 60];
      text("s0", WH.u, STAGE.v - 0.42, 10.9, [S("リアル人生ゲーム", "#fff176")], "#5a1238", 66); text("s1", WH.u, STAGE.v + 0.46, 10.9, [S("全 60 マス + 3 つの分かれ道")], "#5a1238", 56);
    }
  }
  var k, m, sig = box ? box.concat(area).join() : "";
  if (T.stageKey !== sig || T.stage === null) { del(T.stage); T.stage = box ? mk(area.slice(0, 3), box, at(T, WH.u, area[3], area[4])) : undefined; T.stageKey = sig; }
  for (k in T.pub) if (!L[k]) { del(T.pub[k].id); delete T.pub[k]; }
  for (k in L) {
    m = T.pub[k];
    var at0 = [L[k].u, L[k].v, L[k].h, L[k].sign].join();
    if (!m || m.at !== at0) {
      if (m) del(m.id);
      m = T.pub[k] = {at: at0, id: mkText(T, L[k].u, L[k].v, L[k].h, null, L[k].sign)};
      if (m.id === null) { delete T.pub[k]; continue; }
    }
    tag(m.id, L[k].parts, L[k].bg, L[k].w, L[k].max);
  }
}
// 「  」で区切った文を、幅 w（全角 = 1）までの行にまとめる（多くても 2 行）
function pack(str, w) { var out = []; (str || "").split("  ").forEach((x) => { var k = out.length - 1; if (!x) return; if (k >= 0 && (k > 0 || emLen(out[k]) + emLen(x) + 0.6 <= w)) out[k] += "  " + x; else out.push(x); }); return out; }
// 今することの短い説明
function guide(T) {
  if (T.phase === "lobby") return [S(T.name, "#ffd6e6"), S(`  参加 ${humans(T)} 人 + Bot ${botsOf(T)} 人  `), S("ホストが「ゲーム開始」を押すと始まります", MINT)];
  if (T.phase === "over") { var W = T.players[T.rank[0]]; return [S("優勝  ", YEL), S(cname(W), ccol(W)), S(`  総資産 ${yen(T.result[T.rank[0]].sum)}`, YEL)]; }
  var P = cur(T), a = [S(cname(P), ccol(P)), S(" の番  ")];
  a.push(S({free: "ルーレットを回す・資産や仕事の操作", spin: "ルーレット", move: `${T.num} マス進む`, card: "できごと", ask: T.ask ? T.ask.title : "", done: "操作が終わったらターン終了"}[T.sub] || "", MINT));
  if (!P.bot && (T.sub === "free" || T.sub === "ask" || T.sub === "done")) a.push(S(`  残り ${secsLeft(T.deadline)} 秒`, YEL));
  return a;
}
// 卓のメッシュを全部消す（だれもいなくなったとき）
function clearTable(T) {
  T.names.concat(T.land).forEach(del);
  T.names = []; T.land = []; T.landKey = null;
  for (var k in T.cars) T.cars[k].ids.forEach(del);
  for (k in T.pub) del(T.pub[k].id);
  if (T.wh) T.wh.ids.concat(T.wh.txt, T.wh.box).forEach(del);
  del(T.stage);
  T.cars = {}; T.pub = {}; T.wh = null; T.stage = undefined; T.stageKey = ""; T.lod = 0;
}
// 盤の細かさ。0: 全部 / 1: 飾りとボタンの箱なし / 2: マスは床の色と赤いマスの名前だけ、車は簡単に。混んでいるほど簡単にする
function setLod(T, n) { if (T.phase !== "idle" && T.lod !== n) { T.lod = n; T.dirty = true; changed(); } }
function shrink() { FULL = false; TB.forEach((T) => setLod(T, Math.min(2, T.lod + 1))); }
function level() { var o = others(); return o > C.others[1] ? 2 : o > C.others[0] ? 1 : 0; }
function slim(T) { return T.lod > 1 || humans(T) > 3; } // 左の表の、ボタンの箱をなくして文字だけにする
// 0.5 秒ごと: 混み具合が続いたら細かさを変える（減らすのは早く、戻すのはゆっくり）
function crowd(T, ms) {
  var n = Math.max(level(), T.phase !== "idle" && humans(T) > 3 ? 1 : 0); // 4 人以上座ると、ひとりずつの表の分だけ増える
  if (T.phase === "idle" || n === T.lod) { T.lodMs = 0; return; }
  T.lodMs = (T.lodMs || 0) + ms;
  if (T.lodMs < (n > T.lod ? 1000 : 12000)) return;
  T.lodMs = 0;
  setLod(T, n);
}

// ---- 10. 手元の操作 UI（本人にだけ見える 3D ボタン） ----
var UI = {}; // pid -> { items, zones, key, mode, sel, info }
var BTN = {go: [[46, 150, 74], "#1d6b34"], act: [[44, 96, 176], "#1f4f94"], warn: [[186, 58, 50], "#8c2720"], plain: [[84, 96, 108], "#3b4650"], sel: [[214, 92, 30], "#a83a08"], gold: [[190, 136, 20], "#6b4a00"], off: [[58, 62, 68], "#2a2f34"]};
var PV = {u: -25.4, w: 10, d: 23.4}; // 左の表（真ん中の場所と、大きさ。中の場所と大きさは C.text.scale 倍して使う）
var DIM = "#aeb8c0", SUB = "#cfd8e6";
function uiOf(pid) { return UI[pid] || (UI[pid] = {items: {}, zones: [], key: "", mode: "", sel: -1, info: -1}); }
function setMode(U, m) { U.mode = m; U.sel = -1; U.tab = null; } // tab: 転職の画面は、今の仕事の組から開く
// 長い文を幅 w（全角 = 1）で折り返す
function fold(str, w) { var out = [], s = "", n = 0; for (var i = 0; i < str.length; i++) { var c = str[i], k = emLen(c); if (n + k > w && "、。」）".indexOf(c) < 0) { out.push(s); s = ""; n = 0; if (c === " ") continue; } s += c; n += k; } if (s.trim()) out.push(s); return out; }
function change(T, k) { var o = T.mk.old[k], p = priceOf(T, k), d = Math.round((p / o - 1) * 100); return d > 0 ? S(` ▲${d}%`, "#ff9d94") : d < 0 ? S(` ▼${-d}%`, "#8ab6ff") : S(" ±0%", SUB); }
// その人に出す物の一覧。{ k, u, v, w, d, box, lines: [{ p: 文字, v: ずれ, max }], bg, hit, off }
function layout(T, pid, U) {
  var L = [], pi = playerIn(T, pid), P = pi >= 0 ? T.players[pi] : null, host = T.host === pid, CU = PV.u;
  function add(k, u, v, w, d, o) { var q = C.text.scale; o.k = k; o.u = CU + u * q; o.v = v * q; o.w = w * q; o.d = d * q; o.lines.forEach((x) => { x.v *= q; }); L.push(o); return o; }
  // 箱つきの大きいボタン（1〜2 行）
  function big(k, u, v, w, d, c, a, b, off) {
    var tc = off ? DIM : WHITE, B2 = BTN[off ? "off" : c], ln = [{p: [S(a, tc)], v: b ? -d * 0.21 : 0, max: b ? 64 : d > 1.8 ? 90 : 70}];
    if (b) ln.push({p: [S(b, off ? DIM : "#ffe57a")], v: d * 0.24, max: 54});
    return add(k, u, v, w, d, {box: B2[0], lines: ln, bg: B2[1], hit: k, off: off || ""});
  }
  // 文字だけの小さいボタン・説明
  function chip(k, u, v, w, d, c, text, max, off) { return add(k, u, v, w, d, {lines: [{p: [S(text, off ? DIM : WHITE)], v: 0, max: max || 60}], bg: BTN[off ? "off" : c][1], hit: k, off: off || ""}); }
  function note(k, v, parts, max, bg, u, w) { return add("t:" + k, u || 0, v, w || 9.7, 1, {lines: [{p: typeof parts === "string" ? [S(parts)] : parts, v: 0, max: max || 58}], bg: bg || "#16222e"}); }
  function sideTabs() { [["side", "副業"], ["shop", "お店"]].forEach((q, i) => chip("m:" + q[0], i ? 2.48 : -2.48, -4.6, 4.8, 1.15, q[0] === U.mode ? "sel" : "act", q[1], 60)); }
  function back() { big("m:", 0, 8.9, 5, 1.5, "plain", "戻る"); }
  // 下の空いた所: 押したマスの説明と、できごとの記録
  function logs(v0, rows) {
    var out = [], q = U.info >= 0 ? CELL[U.info] : null, turn = isEn(pid) ? foldEn : fold;
    if (q) out = [[`${cellName(T, U.info)}（${KIND[q.k][0]}）`, "#fff176"]].concat(turn(cellTip(T, U.info), 16).map((x) => [x, WHITE]));
    var rest = [];
    for (var i = T.log.length - 1; i >= 0 && out.length + rest.length < rows; i--) { var f = turn(T.log[i][0], 16).map((x) => [x, T.log[i][1]]); if (out.length + rest.length + f.length > rows) break; rest = f.concat(rest); }
    out.concat(rest).forEach((x, i) => note("log" + i, v0 + i, [S(x[0], x[1])], 56, "#101a26"));
  }
  add("panel", 0, 0, PV.w, PV.d, {box: [22, 34, 46], lines: [], low: true});
  chip("help", -2.5, 10.75, 4.6, 1.1, "plain", "遊び方", 54);
  chip("leave", 2.5, 10.75, 4.6, 1.1, U.leaveAt > now() ? "warn" : "plain", U.leaveAt > now() ? "本当に？" : "席を立つ", 54);

  // ---- 開始前: ルール ----
  if (T.phase === "lobby") {
    var h = humans(T), n = botsOf(T);
    note("title", -10.7, [S("ルール設定", YEL)], 80);
    [["time", "制限時間", C.timeOpts, "分", T.rules.time], ["turn", "1 ターンの時間", C.turnOpts, "秒", T.rules.turn], ["bots", "Bot の人数", C.botOpts, "", n]].forEach((o, k) => {
      note("o" + k, -8.9 + k * 3.1, o[1], 60);
      var w = 9.8 / o[2].length;
      o[2].forEach((x, j) => {
        var on = x === o[4], bad = o[0] === "bots" && (h + x < 2 || h + x > 6) ? "合計が 2〜6 人になるように選んでください" : host || on ? "" : "ルールを変えられるのはホストだけです";
        chip(`o:${o[0]}:${x}`, (j - (o[2].length - 1) / 2) * w, -7.6 + k * 3.1, w - 0.16, 1.2, on ? "sel" : "act", o[0] === "time" && !x ? "なし" : x + o[3], 64, on ? "" : bad);
      });
    });
    note("sum", 0.5, [S(`合計 ${h + n} 人`, WHITE), S("  参加費なし", MINT)], 58);
    note("win", 1.6, [S(`優勝すると ${reward()} コイン`, YEL)], 58);
    big("start", 0, 3.9, 9.4, 2.2, "go", "ゲーム開始", null, host ? "" : "ホストが押すと始まります");
    ["ルーレットを回して 60 マス先へ", "資産や仕事はいつでも変えられる", "ゴールのあと、総資産が多い人の勝ち"].forEach((s, i) => note("tip" + i, 6.1 + i * 1.05, [S(s, SUB)], 54));
    return L;
  }
  // ---- 結果 ----
  if (T.phase === "over") {
    note("title", -10.7, [S("最終精算", YEL)], 80);
    var R = pi >= 0 ? T.result[pi] : null, v = -9.3;
    if (R) [["所持金", R.cash], ["不動産", R.land], ["株・仮想通貨", R.paper], ["お宝", R.tr], ["子どもの幸福", R.kids], ["人生の目標", R.dream], ["借金の返済", R.debt], ["総資産", R.sum]].forEach((q, i) => {
      note("ra" + i, v + i * 1.05, [S(q[0], i > 6 ? YEL : SUB)], 56, null, -2.6, 4.4); note("rb" + i, v + i * 1.05, [S(yen(q[1]), i > 6 ? YEL : q[1] < 0 ? "#ff9d94" : WHITE)], 58, null, 2.3, 5);
    });
    T.rank.forEach((i, k) => { note("k" + k, -0.6 + k * 1.15, [S(k + 1 + "位 ", YEL), S(T.players[i].name, ccol(T.players[i])), S("  " + yen(T.result[i].sum))], 58); });
    note("next", 6.6, "このあと、もう一度遊べます", 54);
    return L;
  }
  if (!P) return L;

  // ---- 自分のようす ----
  var mine = pi === T.turn, act = canAct(T, pi), inA = P.ins.map((x, k) => x ? INS[k][0].slice(0, -2) : "").filter((x) => x).join("・");
  note("me", -11, [S(cname(P) + "  ", ccol(P)), S(P.student ? "大学生" : `${JOBS[P.job][0]} Lv${P.lv}`)], 64);
  note("cash", -9.92, [S("所持金 ", SUB), S(yen(P.cash), "#fff176")], 78);
  note("sum", -8.85, [S("総資産 ", SUB), S(yen(worth(T, P)))], 62);
  note("st", -7.85, STAT.map((s, i) => S(`${s} ${P.st[i]}  `, STATC[i])), 58);
  note("fam", -6.85, [S(P.mate ? "結婚" : "独身", "#ffb3d1"), S(`  子ども ${P.kids}  お宝 ${P.tr.length}`), S(P.shop >= 0 ? `  ${SHOP[P.shop][0]} Lv${P.shopLv}` : P.side ? "  副業 +" + sideIncome(P) + "万" : "", MINT)], 58);
  note("ins", -5.85, [S("保険 " + (inA || "なし"), inA ? MINT : SUB), S(P.debt ? `  借金 ${yen(P.debt)}` : "", "#ff9d94")], 58);

  // ---- 選ぶ場面 ----
  if (mine && T.sub === "ask") {
    note("aq", -4.55, [S(T.ask.title, YEL)], 74); note("at", -3.5, T.ask.text, 58);
    T.ask.opts.forEach((o, i) => { big("a:" + i, 0, -1.7 + i * 2.35, 9.7, 2.15, i % 2 ? "act" : "go", o.t, o.d, o.off); });
    return L;
  }
  if (!act) {
    if (mine && T.sub === "card") big("ok", 0, -3.7, 9.7, 1.9, "go", "OK");
    else note("wait", -4.2, P.goal ? [S(`${P.goal} 番目にゴールしました`, YEL)] : mine ? [S(T.sub === "spin" ? "ルーレットが回っています" : "車が進んでいます", YEL)] : [S(cname(cur(T)), ccol(cur(T))), S(" の番です")], 64);
    logs(-2.1, 11);
    return L;
  }
  // ---- 資産メニュー ----
  var m = U.mode;
  if (/^(paper|land|ins|debt)$/.test(m)) {
    [["paper", "株・通貨"], ["land", "不動産"], ["ins", "保険"], ["debt", "借金"]].forEach((q, i) => chip("m:" + q[0], (i - 1.5) * 2.48, -4.6, 2.36, 1.15, q[0] === m ? "sel" : "act", q[1], 60));
    if (m === "paper") {
      [0, 1].forEach((k) => {
        var v0 = -3.25 + k * 4.75, p = priceOf(T, k), have = P.units[k], most = Math.floor(P.cash / p);
        note("p" + k, v0, [S(k ? "仮想通貨 " : "株 ", "#fff176"), S("1口 " + yen(p)), change(T, k)], 60);
        note("h" + k, v0 + 1.05, have ? [S(`${have}口 = ${yen(have * p)}`), S(`（${plus(have * p - P.paid[k])}）`, have * p >= P.paid[k] ? MINT : "#ff9d94")] : [S("持っていません", SUB)], 56);
        [1, 5, most].forEach((n, i) => chip(`buy:${k}:${i}`, -3.3 + i * 3.3, v0 + 2.2, 3.1, 1.05, "go", i > 1 ? `最大${most}口` : `${n}口 買う`, 56, buyBad(T, P, k, n)));
        [1, 5, have].forEach((n, i) => chip(`sell:${k}:${i}`, -3.3 + i * 3.3, v0 + 3.35, 3.1, 1.05, "warn", i > 1 ? "全部 売る" : `${n}口 売る`, 56, n < 1 || have < n ? "そんなに持っていません" : ""));
      });
      note("eco", 6.5, [S("景気: "), S(ecoName(T), T.mk.eco > 0 ? MINT : T.mk.eco < 0 ? "#ff9d94" : WHITE), S("  相場は毎ターン動く", SUB)], 54);
    } else if (m === "land") {
      LAND.forEach((q, k) => {
        var v1 = -3.1 + k * 2.35;
        note("l" + k, v1, [S(q[0] + " ", "#fff176"), S(yen(priceFor(T, P, k)))], 58, null, -1.9, 6);
        note("r" + k, v1 + 0.98, [S(`家賃 +${q[2]}万円  `, MINT), S(`${P.land[k]} 軒`, P.land[k] ? WHITE : SUB)], 54, null, -1.9, 6);
        chip("lb:" + k, 3.2, v1, 3.3, 0.95, "go", "買う", 60, landBad(T, P, k)); chip("ls:" + k, 3.2, v1 + 0.98, 3.3, 0.95, "warn", "売る", 60, P.land[k] ? "" : "持っていません");
      });
      note("home", 6.5, [S("一番高い家は自宅。2 軒目から家賃が入る", SUB)], 54);
    } else if (m === "ins") {
      INS.forEach((q, k) => { big("in:" + k, 0, -2.6 + k * 2.5, 9.7, 2.2, "act", q[0] + (P.ins[k] ? "（加入中）" : "  " + yen(q[1])), q[2], insBad(P, k)); });
      note("in", 5, [S("一度入ると、ゴールまで続く", SUB)], 54);
    } else {
      note("d0", -3, [S("借金 ", SUB), S(yen(P.debt), P.debt ? "#ff9d94" : WHITE)], 70); note("d1", -1.9, [S("ゴールで返す額 ", SUB), S(yen(debtOf(P)))], 60);
      note("d2", -0.8, [S("今返せば、利息 20% は付かない", MINT)], 54);
      big("rp:500", 0, 1.1, 9.7, 1.8, "act", "500万円 返す", null, !P.debt ? "借金はありません" : P.cash < Math.min(500, P.debt) ? "所持金が足りません" : "");
      big("rp:0", 0, 3.2, 9.7, 1.8, "go", `${yen(Math.min(P.debt, P.cash))} 返す`, null, !P.debt ? "借金はありません" : P.cash ? "" : "所持金がありません");
      big("br", 0, 5.2, 9.7, 1.8, "warn", "2,000万円 借りる", null, loanBad(P));
      note("d3", 6.8, [S("お金が足りないと自動で 2,000万円借りる", SUB)], 54);
    }
    back();
    return L;
  }
  // ---- 転職活動 ----
  if (m === "job") {
    note("jt", -4.7, [S("転職活動", YEL), S("  30 の仕事から選ぶ", SUB)], 62);
    var tb = U.tab == null ? findIdx(JTAB, (x) => x[1].indexOf(P.job) >= 0) : U.tab;
    JTAB.forEach((x, i) => chip("jt:" + i, (i - 2) * 1.98, -3.45, 1.88, 1.12, i === tb ? "sel" : "plain", x[0], 58));
    JTAB[tb][1].forEach((j, i) => { var q = JOBS[j]; chip("j:" + j, i % 2 ? 2.48 : -2.48, -2.05 + Math.floor(i / 2) * 1.25, 4.8, 1.08, U.sel === j ? "sel" : P.job === j ? "gold" : "act", q[0] + (P.job === j ? "" : " " + pct(chance(P, j))), 58, ""); });
    if (U.sel >= 0) {
      var q = JOBS[U.sel], need = q[2].map((n, i) => n ? S(`${STAT[i]}${n} `, P.st[i] >= n ? MINT : "#ff9d94") : null).filter((x) => x);
      note("j0", 2, [S(q[0] + " ", "#fff176"), S("給料 " + yen(q[1]))], 60); note("j1", 3.1, need.length ? [S("目安 ", SUB)].concat(need) : "だれでもなれる", 58); note("j2", 4.2, [S("特技 ", SUB), S(q[4], MINT)], 54);
      if (U.sel === P.job) big("exam", 0, 6.2, 9.7, 2.15, "go", `昇進試験を受ける（${pct(examChance(P))}）`, "200万円・受かると Lv が上がる", examBad(P));
      else big("hunt", 0, 6.2, 9.7, 1.7, "go", `応募する（成功率 ${pct(chance(P, U.sel))}）`, null, huntBad(P, U.sel));
    } else { note("j0", 2.4, [S("数字は成功率。ステータスが高いほど上がる", SUB)], 54); note("j1", 3.5, [S("転職すると Lv1 から。落ちると体力 -3", SUB)], 54); note("j2", 4.6, [S("今の仕事を押すと、昇進試験を受けられる", SUB)], 54); }
    back();
    return L;
  }
  if (m === "self") {
    note("jt", -4.7, [S("自己投資", YEL), S("  1 ターンに 1 回・100万円", SUB)], 58);
    [["勉強", "学力"], ["ジム", "体力"], ["人脈作り", "魅力"]].forEach((q, k) => big("tr:" + k, 0, -2.8 + k * 2.5, 9.7, 2.2, "act", q[0], `${q[1]} ${P.st[k]} → ${Math.min(100, P.st[k] + 8)}`, trainBad(P)));
    note("j1", 4.9, [S("転職・起業・できごとの成功率が上がる", SUB)], 54);
    back();
    return L;
  }
  if (m === "side") {
    var nx = SIDE[P.side + 1];
    sideTabs();
    note("s0", -3.4, [S("今 ", SUB), S(P.side ? `${SIDE[P.side][0]} +${sideIncome(P)}万円` : "していない")], 60);
    if (nx) { note("s1", -2.3, [S("次 ", SUB), S(`${nx[0]} +${nx[1]}万円`, MINT)], 60); note("s2", -1.2, `費用 ${yen(nx[2])}  成功率 ${pct(sideChance(P))}`, 58); }
    big("side", 0, 0.9, 9.7, 2, "go", P.side ? "副業を大きくする" : "副業を始める", null, sideBad(P));
    back();
    return L;
  }
  if (m === "shop") {
    sideTabs();
    if (P.shop < 0) SHOP.forEach((q, k) => big("so:" + k, 0, -2.2 + k * 2.5, 9.7, 2.2, "act", `${q[0]}  ${yen(q[1])}`, `毎ターン ${q[2]}〜${q[3]}万円`, shopBad(P, k)));
    else {
      var sh = SHOP[P.shop], mu = SHOPLV[P.shopLv];
      note("s0", -3.2, [S(`${sh[0]} Lv${P.shopLv}`, "#fff176")], 70); note("s1", -2.1, [S(`毎ターン ${Math.round(sh[2] * mu)}〜${Math.round(sh[3] * mu)}万円`, MINT)], 60);
      big("sg", 0, 0, 9.7, 2.2, "go", "お店を大きくする", P.shopLv < 3 ? `${yen(growCost(P))}で Lv${P.shopLv + 1}` : "一番大きくなりました", growBad(P)); big("sx", 0, 2.5, 9.7, 2.2, "warn", "お店を売る", `${yen(shopSell(P))}になる`, "");
    }
    note("j1", 5, [S("好景気で 1.3 倍、不況で 0.7 倍になる", SUB)], 54);
    back();
    return L;
  }
  if (m === "life") {
    note("jt", -4.7, [S("暮らし", YEL), S("  1 ターンに 1 つ", SUB)], 60);
    lifeList(P).forEach((q, k) => big("li:" + k, k % 2 ? 2.48 : -2.48, -2.8 + Math.floor(k / 2) * 2.4, 4.8, 2.2, "act", q[0] + (q[1] ? ` ${q[1]}万` : ""), q[2], q[3]));
    if (P.dream >= 0) { note("g0", 4.4, [S("人生の目標 ", SUB), S(DREAM[P.dream][0], "#fff176"), S(dreamOk(T, P) ? "  達成中" : "  まだ", dreamOk(T, P) ? MINT : "#ff9d94")], 60); note("g1", 5.4, DREAM[P.dream][1], 56); note("g2", 6.4, [S(`達成していると、精算で +${yen(C.dreamBonus)}`, SUB)], 54); }
    back();
    return L;
  }
  if (m === "meet") {
    var bet = U.bet || 500, foe = T.players[U.sel] && U.sel !== pi ? U.sel : -1;
    note("jt", -4.7, [S("勝負", YEL), S("  相手を選ぶ", SUB)], 60);
    T.players.map((Q, i) => i).filter((i) => i !== pi).forEach((i, k) => { var Q = T.players[i]; chip("vs:" + i, k % 2 ? 2.48 : -2.48, -3.5 + Math.floor(k / 2) * 1.2, 4.8, 1.08, i === foe ? "sel" : "act", cname(Q), 58, duelBad(T, P, i, -1, bet)); });
    GAME.forEach((g, k) => big("du:" + k, 0, 0.9 + k * 1.65, 9.7, 1.5, "go", `${g}（${STAT[k]}）${foe < 0 ? "" : " 勝率 " + pct(duelChance(P, T.players[foe], k))}`, null, duelBad(T, P, foe, k, bet)));
    [200, 500, 1000].forEach((n, k) => chip("bet:" + n, (k - 1) * 3.3, 5.85, 3.1, 1.08, n === bet ? "sel" : "plain", `${comma(n)}万円`, 58));
    chip("open", 0, 7.2, 9.7, 1.1, P.open ? "go" : "plain", P.open ? "ほかの人からの勝負: 受ける" : "ほかの人からの勝負: 受けない", 56);
    back();
    return L;
  }
  // ---- 行動ボタン ----
  if (T.sub === "free") { big("spin", 0, -3.95, 9.7, 2.2, "go", "ルーレットを回す"); L.push({k: "z:wheel", u: WH.u, v: WH.v, w: 8.2, d: 8.2, lines: [], hit: "spin", off: ""}); } else big("end", 0, -3.95, 9.7, 2.2, "warn", "ターン終了");
  if (T.sub === "free") PACE.forEach((q, k) => chip("pc:" + k, (k - 1) * 3.3, -2.15, 3.15, 1.08, P.pace === k ? "sel" : "plain", q[0] + " " + q[1].replace("〜", "-"), 52, k && P.cash < C.paceCost ? "進み方を変えるには 100万円いります" : ""));
  else note("pn", -2.15, [S("終わる前に、もう一度操作できます", SUB)], 54);
  [["paper", "資産メニュー", "gold"], ["job", "転職・昇進", "act"], ["side", "副業・お店", "act"], ["self", "自己投資", "act"], ["life", "暮らし・目標", "act"], ["meet", "勝負", "act"]].forEach((q, i) => big("m:" + q[0], i % 2 ? 2.48 : -2.48, -0.65 + Math.floor(i / 2) * 1.7, 4.8, 1.55, q[2], q[1]));
  logs(4.35, 6);
  return L;
}
// 混んでいるとき用: 箱をなくして文字だけにし、記録は短くする
function lighten(L, lod) {
  L = L.filter((x) => !/^t:(log[4-9]|log1.|tip|in$|home|eco|d3)/.test(x.k) && (x.k !== "panel" || lod < 2));
  L.forEach((x) => { if (x.box && x.k !== "panel") { x.box = null; x.lines = x.lines.slice(0, 1); x.lines[0].v = 0; } });
  return L;
}
// 今の場面に合う一覧を作り、押せる場所を更新する
function relay(T, pid, U) {
  var key = [T.phase, T.no, T.sub].join("|"); // 場面が変わったら、開いていた画面を閉じる
  if (U.key !== key) { U.key = key; setMode(U, ""); }
  var L = layout(T, pid, U);
  U.zones = L.filter((x) => x.hit);
  return slim(T) ? lighten(L, T.lod) : L;
}
function drawUi(pid) {
  var T = tableOf(pid), U = uiOf(pid), L, want = {}, k;
  if (!T) return dropUi(pid);
  L = relay(T, pid, U);
  L.forEach((x) => { want[x.k] = true; });
  U.miss = [];
  for (k in U.items) if (!want[k]) { killItem(U.items[k]); delete U.items[k]; }
  L.forEach((x) => {
    var it = U.items[x.k], sig = JSON.stringify([x.u, x.v, x.w, x.d, x.box, x.lines, x.bg]), geo = [x.u, x.v, x.w, x.d, !!x.box, x.lines.length].join();
    if (it && it.sig === sig) return;
    if (it && it.geo !== geo) { killItem(it); it = null; }
    if (!it) it = U.items[x.k] = {geo, box: null, txt: [], col: ""};
    var bad = false;
    if (x.box) {
      if (it.box === null) { it.box = mk([x.w, 0.06, x.d], x.box, at(T, x.u, x.v, x.low ? 0.02 : 0.08), pid); it.col = x.box.join(); if (it.box === null) bad = true; else if (x.hit) setHit(it.box, x.hit); }
      else if (it.col !== x.box.join()) { it.col = x.box.join(); resize(it.box, [x.w, 0.06, x.d], x.box); }
    }
    x.lines.forEach((l, j) => {
      if (it.txt[j] == null) { it.txt[j] = mkText(T, x.u, x.v + l.v, 0.16, pid); if (it.txt[j] === null) { bad = true; return; } if (x.hit) setHit(it.txt[j], x.hit); }
      tag(it.txt[j], l.p, x.bg, x.box ? x.w * 0.95 : x.w, l.max);
    });
    it.sig = bad ? "" : sig; // 作れなかった物は次の描画でやり直す
    if (bad && x.hit && !x.off) U.miss.push({id: x.hit, t: x.lines[0].p.map((q) => q.str).join("")});
  });
}
function killItem(it) { del(it.box); it.txt.forEach(del); }
function dropUi(pid) { var U = UI[pid]; if (!U) return; for (var k in U.items) killItem(U.items[k]); delete UI[pid]; }

// ボタンを押したときの処理
function press(pid, id) {
  var T = tableOf(pid), U = UI[pid];
  if (!T || !U) return;
  relay(T, pid, U); // 描き直す前に手番が変わっていても、古いボタンは効かない
  var z = U.zones.filter((x) => x.hit === id)[0], a = id.split(":"), n = Number(a[1]), P = T.players[playerIn(T, pid)], t = now();
  if (!z) return; // もう出ていないボタン
  if (z.off) return tell(pid, z.off, ORG);
  if (P) { P.timeouts = 0; if (P === cur(T) && (T.sub === "free" || T.sub === "done") && id !== "spin" && id !== "end") T.deadline = Math.min(T.lastEnd, Math.max(T.deadline, t + 12000)); } // 操作している間は少し延ばす（ターン制限の 2 倍まで）
  click(pid, 0.4, 1.2);
  switch (a[0]) {
    case "help": HELP.forEach((h, i) => tell(pid, h, i ? SILV : YEL)); break;
    case "leave":
      if (T.phase !== "play" || U.leaveAt > t) { stand(pid, "席を立つ"); after(); return; }
      U.leaveAt = t + 5000; tell(pid, "5 秒以内にもう一度押すと席を立ちます（Bot が引き継ぎます）", ORG); break;
    case "o":
      if (T.host !== pid || T.rules[a[1]] === Number(a[2])) break;
      T.rules[a[1]] = Number(a[2]);
      say(T, "ルール変更: " + {time: "制限時間 " + (n = Number(a[2]), n ? n + " 分" : "なし"), turn: `1 ターン ${a[2]} 秒`, bots: `Bot ${a[2]} 人`}[a[1]], ASH); break;
    case "start": startGame(T, pid); break;
    case "spin": spin(T); break;
    case "end": if (T.sub === "done") nextTurn(T); break;
    case "ok": if (T.card && t > T.cardEnd - C.cardMs + 500) closeCard(T); break; // 出てすぐのダブルクリックで閉じない
    case "a": if (t - (U.askAt || 0) > 400) { U.askAt = t; choose(T, n); } break;
    case "m": setMode(U, a[1]); break;
    case "buy": trade(T, P, n, [1, 5, Math.floor(P.cash / priceOf(T, n))][a[2]]); break;
    case "sell": trade(T, P, n, -[1, 5, P.units[n]][a[2]]); break;
    case "lb": buyLand(T, P, n, priceFor(T, P, n)); break;
    case "ls": sellLand(T, P, n); break;
    case "in": insure(T, P, n); break;
    case "rp": repay(T, P, n || P.debt); break;
    case "br": borrow(T, P); break;
    case "jt": U.tab = n; U.sel = -1; break;
    case "exam": exam(T, P); break;
    case "pc": P.pace = n; break;
    case "so": openShop(T, P, n); break;
    case "sg": growShop(T, P); break;
    case "sx": closeShop(T, P); break;
    case "li": live(T, P, n); break;
    case "bet": U.bet = n; break;
    case "du": duel(T, P, U.sel, n, U.bet || 500); break;
    case "open": P.open = !P.open; break;
    case "vs": case "j": U.sel = n; break;
    case "hunt": if (!huntBad(P, U.sel)) hunt(T, P, U.sel); break;
    case "tr": train(T, P, n); break;
    case "side": sideJob(T, P); break;
  }
  T.dirty = true;
  if (tableOf(pid)) drawUi(pid);
}
function zoneRect(T, z) { return [T.cx + z.u - z.w / 2, T.cx + z.u + z.w / 2, T.cz - z.v - z.d / 2, T.cz - z.v + z.d / 2]; }
// カーソルの下のボタンか、盤のマス { i }
function zoneAt(T, pid, b) {
  var U = UI[pid], P = AIM.point(pid, T.oy + 1.1, b), hit = null;
  if (!U || !P) return null;
  U.zones.forEach((z) => { if (!hit && AIM.inside(P, zoneRect(T, z), 0.02)) hit = z; });
  if (hit || T.phase === "lobby" && !T.ev.length) return hit;
  var i = cellAt(T, P[0], P[1]), q = i && CELL[i - 1];
  return q ? {cell: i - 1, u: q.u, v: q.v, w: 3, d: 2} : null;
}
function hover(pid) { var T = tableOf(pid), z = T && zoneAt(T, pid); return z ? {r: zoneRect(T, z), y: T.oy + 1.13, w: 0.09} : null; }
var LASTHIT = {};
function interact(pid, x, y, z, eid) {
  var T = tableOf(pid), hasPos = x != null, mesh = eid != null && MESHES[eid], t = now(), last = LASTHIT[pid], Q = null;
  if (!T) {
    // 座っていない人が盤・席・案内板をクリックしたら座る
    TB.forEach((q) => { if (hasPos && y >= q.oy - 1 && y <= q.oy + 3 && ((x >= q.bx && x < q.bx + EDGE.w && z >= q.bz && z < q.bz + EDGE.d) || seatAt(q, x, z) >= 0)) Q = q; });
    if (!Q && mesh) Q = nearTable(pid, 30);
    if (!Q) return false;
    LASTHIT[pid] = t;
    if (!last || t - last >= 220) sit(pid, Q, hasPos ? seatAt(Q, x, z) : -1);
    return true;
  }
  LASTHIT[pid] = t; // 押しっぱなしの連続や、左右両方のコールバックが来る場合をまとめる
  if (last && t - last < 220) return true;
  var hit = zoneAt(T, pid, hasPos ? [x, y, z] : null);
  if (hit && hit.hit) press(pid, hit.hit);
  else if (hit) { var U = uiOf(pid); U.info = U.info === hit.cell ? -1 : hit.cell; click(pid, 0.3, 1.5); if (T.phase === "lobby" || T.lod > 1) tell(pid, `${cellName(T, hit.cell)}: ${cellTip(T, hit.cell)}`, SILV); drawUi(pid); }
  else if (mesh && HIT[eid] && (!PRIV[eid] || PRIV[eid] === pid) && !AIM.point(pid, T.oy + 1.1, null)) press(pid, HIT[eid]); // カーソルの位置が取れない環境
  return true;
}

// ---- 11. 右の表示・カメラ・入口 ----
var HUDKEY = {}, CAMAT = {}, LEFT = [], acc = 0, drawAt = 0;
function hud(T, pid) {
  var out = [hudS(T.name + "\n", YEL, true, "18px")], add = (a, b, c, d) => out.push(hudS(a, b, c, d)), dim = "#c3ccd3";
  if (T.phase === "idle" || T.phase === "lobby") {
    add(T.phase === "idle" ? "参加者を募集中\n" : `参加 ${humans(T)} 人\n`, "#80e0d4", true, "16px");
    T.seats.forEach((s, i) => { if (s) out.push(hudS("■ ", C.colors[i][1], true, "16px"), hudS(s.name + (s.pid === T.host ? "（ホスト）" : "") + "\n", WHITE, true, "16px")); });
    add(`盤をクリックで参加\n優勝 ${reward()} コイン / 参加費なし`, dim, false, "15px");
    return out;
  }
  if (T.phase === "play") {
    if (T.endAt) { var s = secsLeft(T.endAt); add(`残り時間 ${Math.floor(s / 60)}:${("0" + s % 60).slice(-2)}\n`, s < 120 ? "#ff9d94" : dim, true, "16px"); }
    add("景気 " + ecoName(T) + "\n", T.mk.eco > 0 ? MINT : T.mk.eco < 0 ? "#ff9d94" : dim, true, "16px");
    [0, 1].forEach((k) => { var q = change(T, k); out.push(hudS((k ? "仮想通貨 " : "株 ") + yen(priceOf(T, k)), WHITE, true, "16px"), hudS(q.str + "\n", q.style.color, true, "16px")); });
  }
  ranking(T).forEach((i) => {
    var P = T.players[i], on = T.phase === "play" && i === T.turn;
    out.push(hudS(on ? "＞ " : "■ ", ccol(P), true, "17px"), hudS(P.name + " ", on ? "#ffe03a" : WHITE, true, "17px"), hudS(yen(worth(T, P)) + "\n", YEL, true, "17px"));
    add(`${P.goal ? `${P.goal}着ゴール` : P.student ? "大学生" : `${JOBS[P.job][0]} Lv${P.lv}`}${P.mate ? "  既婚" : ""}${P.kids ? "  子" + P.kids : ""}${P.bot ? "  " + MIND[P.mind].name : ""}\n`, "#e3e8ec", false, "15px");
  });
  return out;
}
function updateHud() { pids().forEach((pid) => { var T = tableOf(pid) || (nearGame(pid) === "life" ? nearTable(pid, C.viewDist) : null); if (!hudBusy(pid)) pushHud(HUDKEY, pid, T && T.ready && hud(T, pid), hudFreed); }); }
function setCamera(T, pid) {
  var K = C.camera, u = T.cx + K.side;
  if (!K.enabled) return;
  CAMAT[pid] = now();
  lockCamera(pid, K, [u, T.oy + 1 + K.height, T.cz - K.back], [u, T.oy + 1, T.cz - K.look], {maxYaw: 45, maxPitch: 35});
}
// 席を立った人のカメラと表示を元に戻す
function after() {
  while (LEFT.length) {
    var pid = LEFT.pop();
    if (tableOf(pid)) continue;
    delete CAMAT[pid];
    if (!elsewhere(pid)) freeCamera(pid, C.camera.blendMs);
    refreshVis();
  }
}
function checkAway(T, ms) {
  T.seats.forEach((s) => {
    if (!s) return;
    var p = ppos(s.pid);
    s.away = p && dist(T, p) > C.awayDist ? (s.away || 0) + ms : 0;
    if (s.away >= C.awayGraceMs) stand(s.pid, "卓から離れた");
  });
}
var STARTED = false;
function tick(ms) {
  var t = now();
  acc += ms;
  if (!STARTED) {
    if (acc < 500) return;
    acc = 0;
    if ((CFG.lifeTables || []).some((d, i) => !d.base && !i) && !lifeAnnex()) return; // ホールの場所が決まるまで待つ
    STARTED = true;
    initTables();
  }
  after();
  TB.forEach((T) => {
    if (!T.ready) { if (t >= (T.tryAt || 0) && !buildTable(T)) T.tryAt = t + 1000; return; }
    try { if (T.phase === "play") timers(T); else if (T.phase === "over" && t >= T.overAt) reset(T); } catch (e) {
      // 続けられないときは試合をリセットして、卓が止まったままにならないようにする
      apiLog("life", e);
      if ((T.errs = (T.errs || 0) + 1) > 10) { T.errs = 0; say(T, "エラーが続いたため、ゲームをリセットしました", PINK); reset(T); }
    }
    if (T.wheel) drawWheel(T);
    if (T.sub === "move" && T.phase === "play" && T.cars["c" + T.turn]) driveCar(T);
  });
  if (t - drawAt >= 150) {
    drawAt = t;
    if (FULL) shrink();
    TB.forEach((T) => {
      if (!T.ready) return;
      if (T.dirty) { T.dirty = false; drawLand(T); drawCars(T); drawWheel(T); if (FULL) T.dirty = true; }
      drawPublic(T);
      T.seats.forEach((s) => { if (s) drawUi(s.pid); });
    });
  }
  if (acc >= 500) {
    TB.forEach((T) => { if (T.ready) { checkAway(T, acc); crowd(T, acc); } });
    acc = 0;
    updateHud();
    refreshVis();
    for (var pid in CAMAT) if (t - CAMAT[pid] > 3000) { var T = tableOf(pid); if (T) setCamera(T, pid); }
  }
}
var HELP = [
  "--- 人生ゲームの遊び方 ---", "番になったら「ルーレットを回す」（中央のルーレットを押しても回る）。出た数だけ車が進み、止まったマスのできごとが起きる", "赤いマスでは必ず止まって、仕事・結婚・家・進む道などを自分で選ぶ。緑のマスは通るだけで給料がもらえる",
  "自分の番の間は、株と仮想通貨・不動産・保険・借金の返済・転職・昇進試験・副業・お店・自己投資・暮らし・勝負をいつでもできる。進み方（ゆっくり / 急ぐ）も選べる。学力・体力・魅力が高いほど成功しやすい", "お金が足りなくなると自動で 2,000万円ずつ借りる（ゴールで 20% の利息。先に返せば利息なし）",
  "最初に選ぶ「人生の目標」をかなえると、精算で +2,000万円。先着ボーナスは 1 着 3,000万円 / 2 着 2,000万円 / 3 着 1,000万円。全員がゴールするか時間が来たら、総資産が一番多い人の優勝", "マスをクリックすると説明が出ます", "コマンド: !life（この説明） !lfsit !lfstand !lfstart !lfstats !lfreset",
];
function command(pid, text) {
  var c = words(text)[0].toLowerCase(), T = tableOf(pid) || nearTable(pid, 30);
  switch (c) {
    case "life": HELP.forEach((h, i) => tell(pid, h, i ? SILV : YEL)); return true;
    case "lfsit": if (T) sit(pid, T, -1); else tell(pid, "人生ゲーム卓の近くで使ってください"); return true;
    case "lfstand": if (tableOf(pid)) { stand(pid, "退席コマンド"); after(); } else tell(pid, "参加していません"); return true;
    case "lfstart": if (tableOf(pid)) startGame(T, pid); else tell(pid, "先に席に座ってください"); return true;
    case "lfstats": tell(pid, `人生ゲーム 戦績: 優勝 ${dbGet(pid, "life_win")} / 試合 ${dbGet(pid, "life_play")}  最高総資産 ${yen(dbGet(pid, "life_best"))}  コイン ${dbGet(pid, "coins")}`, YEL); return true;
    case "lfreset":
      if (!T) tell(pid, "人生ゲーム卓の近くで使ってください");
      else if (T.phase === "play" && seatIn(T, pid) < 0) tell(pid, "対局中は参加者しかリセットできません");
      else if (T.phase !== "idle") { say(T, pname(pid) + " がゲームをリセットしました"); reset(T); }
      return true;
  }
  return false;
}
function active() { return TB.some((T) => T.phase !== "idle"); }

return {
  tick(ms) { try { tick(ms); } catch (e) { apiLog("life", e); } },
  interact,
  hover,
  command,
  buttons(pid) { return !tableOf(pid) && nearTable(pid, C.joinDist) ? [btn("lf_join", "user", "KeyZ", "人生ゲームに参加する")] : []; },
  button(pid, id) { if (id === "lf_join") sit(pid, nearTable(pid, C.joinDist), -1); else if (id.indexOf("lf_") === 0) press(pid, id.slice(3)); },
  // 混んでいてメッシュを出せなかったボタンは、画面の右の普通のボタンで押せるようにする
  spare(pid) { return ((UI[pid] || {}).miss || []).slice(0, 8).map((q, i) => btn("lf_" + q.id, "hand", "Digit" + (i + 1), q.t)); },
  isSeated(pid) { return !!tableOf(pid); },
  dist(pid) { var T = nearTable(pid, C.viewDist); return T ? dist(T, ppos(pid)) + 5 : 1e9; }, // ほかの卓は中心からの距離なので、少し足して比べる
  ownsHud(pid) { return !!HUDKEY[pid]; },
  dirtyHud(pid) { if (HUDKEY[pid]) HUDKEY[pid] = "dirty"; },
  meshCount() { return COUNT; },
  // ほかのゲームに空けておいてもらう数（対局中は、これから増える分も含める）
  reserve() {
    if (!active()) return COUNT;
    var n = 2;
    TB.forEach((T) => { if (T.phase !== "idle") n = Math.min(n, T.lod); });
    return Math.max(COUNT, C.reserve[n]);
  },
  active,
  shrink,
  standUp(pid, reason) { stand(pid, reason || "ほかの卓へ移動"); },
  leave(pid) { stand(pid, "ログアウト"); LEFT = LEFT.filter((q) => q !== pid); dropUi(pid); delete HUDKEY[pid]; delete VISKEY[pid]; delete CAMAT[pid]; delete LASTHIT[pid]; },
  protects(x, y, z) { return TB.some((T) => y >= T.oy - 2 && y <= T.oy + 3 && (onMat(T.base, x, z) || seatAt(T, x, z) >= 0)); },
  owns(id) { return !!MESHES[id]; },
  usesAnnex() { var d = (CFG.lifeTables || [])[0]; return !!d && !d.base; },
  // 別館の中で、床を張らない場所（盤・左の表・席）。base は盤面基準点
  covers(base, x, z) { return onMat(base, x, z) || seatsFor(base).some((s) => Math.floor(s[0]) === x && Math.floor(s[2]) === z); },
  rects() { return (CFG.lifeTables || []).filter((d) => d.base).map((d) => ({x0: d.base[0] - EDGE.left, x1: d.base[0] + EDGE.w, z0: d.base[2] - 3, z1: d.base[2] + EDGE.d + 3})); },
  cameraHeight() { return C.camera.enabled ? C.camera.height + 1 : 0; },
  close() { for (var id in MESHES) dropMesh(id); MESHES = {}; PRIV = {}; SIGN = {}; HIT = {}; TAGKEY = {}; COUNT = 0; },
  _test: {tables: TB, ui: UI, press, payday, cell: CELL, ev: EV, jobs: JOBS, cfg: C, worth, yen, spin, trade, chance, next: nextCell, dreamOk, duelChance, sideIncome, tabs: JTAB, dreams: DREAM},
};
})();

/* ==== [11] CALLBACKS */
function boot() { playerIds().forEach((pid) => prec(pid)); }

// World Code を保存し直したとき、前のコードのメッシュが残って二重に見えるのを防ぐ。
// ホールと別館の範囲にある、今のコードが作っていないメッシュを最初に 1 回だけ消す
var SWEPT = false;
function sweepOldMeshes() {
  for (var q of TABLES) if (!q.ready) return;
  SWEPT = true;
  if (typeof api.getEntitiesInRect !== "function") return;
  var h = hallBounds(), boxes = [h, BG.tableCount() ? annexLayout() : null, MONO.usesAnnex() ? monoAnnex() : null, CATAN.usesAnnex() ? catanAnnex() : null, LIFE.usesAnnex() ? lifeAnnex() : null].concat(CATAN.rects(), LIFE.rects()), own = MONO.boardRect();
  if (own) boxes.push(own);
  var players = {}, n = 0;
  playerIds().forEach((p) => { players[p] = true; });
  boxes.forEach((b) => {
    if (!b) return;
    var ids = api.getEntitiesInRect([b.x0, h.top - 4, b.z0], [b.x1 + 1, h.top + 12, b.z1 + 1]) || [];
    ids.forEach((id) => {
      if (players[id] || MESH[id] || BG.owns(id) || MONO.owns(id) || CATAN.owns(id) || LIFE.owns(id) || AIM.owns(id)) return;
      try { if (api.deleteMeshEntity(id)) n++; } catch (e) {} // メッシュ以外（動物など）は消えない
    });
  });
  return n;
}

tick = (ms) => {
  if (!SWEPT) safe("sweep", sweepOldMeshes);
  safe("lang", tickLang);
  safe("board", () => BG.tick(ms));
  safe("estate", () => MONO.tick(ms));
  safe("catan", () => CATAN.tick(ms));
  safe("life", () => LIFE.tick(ms));
  safe("press", PRESS.tick);
  safe("aim", AIM.tick);
  safe("hall", tickHall);
  var t = now();
  if (!BOOTED) { BOOTED = true; safe("boot", boot); }
  TICK_N++;
  for (var i = 0; i < TABLES.length; i++) {
    var T = TABLES[i];
    try { tickTable(T, t); animTable(T); } catch (e) {
      T.errs++;
      logErr("table" + i, e);
      if (T.errs > 20) { T.errs = 0; safe("abort" + i, () => abortMatch(T, "テーブルでエラーが発生したため試合をリセットしました。")); }
    }
    if (T.dirty && t - T.lastRender >= 120) { T.dirty = false; T.lastRender = t; safe("render" + i, () => renderTable(T)); }
  }
  if (TICK_N % 20 === 0) { safe("scan", scanPlayers); if (EVER_EN) safe("langs", countLang); }
  if (TICK_N % 5 === 0) { for (var pid in PL) ((p) => { safe("ui", () => updateUi(p)); })(PL[pid]); }
};

onPlayerJoin = (pid) => { safe("lang", () => loadLang(pid)); safe("join", () => { prec(pid); showRankTag(pid); msg(pid, "カードラウンジへようこそ！ テーブルの席の目印か卓をクリックで着席。G キーでランキング。コマンドは !help で確認できます。", COL.accent); if (!isEn(pid)) msg(pid, "English: type !en  (or press the globe button / open the menu)", COL.gold); }); };

onPlayerLeave = (pid) => {
  safe("aimLeave", () => { AIM.leave(pid); PRESS.leave(pid); });
  safe("leave", () => { leaveSeat(pid, true, false); delete PL[pid]; });
  safe("estateLeave", () => MONO.leave(pid));
  safe("catanLeave", () => CATAN.leave(pid));
  safe("lifeLeave", () => LIFE.leave(pid));
  safe("boardLeave", () => BG.leave(pid));
  safe("langLeave", () => { delete LANG[pid]; countLang(); });
};

onPlayerPressedButton = (pid, buttonId) => { safe("button", () => onButton(pid, buttonId)); };

// B キー（Bloxd 標準）でショップが開いたときも中身を最新にする
onPlayerToggledShopMenu = (pid, isOpen) => { if (isOpen) safe("shopOpen", () => refreshMenu(pid)); };

onPlayerBoughtShopItem = (pid, categoryKey, itemKey, item, userInput) => { safe("shop", () => onShopBuy(pid, categoryKey, itemKey, userInput)); };

onPlayerAltAction = (pid, x, y, z, block, targetEId) => {
  safe("alt", () => {
    PRESS.real(pid, "alt");
    if (MONO.isSeated(pid)) return MONO.interact(pid, x, y, z, targetEId);
    if (CATAN.isSeated(pid)) return CATAN.interact(pid, x, y, z, targetEId);
    if (LIFE.isSeated(pid)) return LIFE.interact(pid, x, y, z, targetEId);
    if (pressBoards(pid, x, y, z, targetEId)) return;
    if (cardSeated(pid)) return clickCard(pid, x, y, z, block, targetEId);
    onAlt(pid, x, y, z, block, targetEId);
  });
};

// 左クリック / タップ（右クリックは onPlayerAltAction）
onPlayerClick = (pid, wasAltClick, x, y, z, block, targetEId) => {
  safe("click", () => {
    PRESS.real(pid, "click");
    if (seatedElse(pid, null)) pressAt(pid, x, y, z, block, targetEId);
    else if (pressBoards(pid, x, y, z, targetEId)) return; // 立っている人: 盤をクリックして座る
    else if (meshUi() && (targetEId == null ? !wasAltClick : MESH[targetEId] && MESH[targetEId].type === "seat")) onAlt(pid, x, y, z, block, targetEId); // 席の目印か卓を左クリックで着席
  });
};

// ふつうのクリックが届かない世界のための、もう 1 つの受け口（PRESS を参照）
onPlayerClickUp = (pid, wasAltClick, x, y, z, block, targetEId) => { safe("clickUp", () => PRESS.maybe(pid, "up", x, y, z, block, targetEId)); };
onPlayerAttemptAltAction = (pid, x, y, z, block, targetEId) => { safe("tryAlt", () => PRESS.maybe(pid, "try", x, y, z, block, targetEId)); };

onPlayerChat = (pid, message) => {
  if (typeof message === "string" && message.charAt(0) === "!") {
    var handled = safe("chat", () => BG.command(pid, message) || MONO.command(pid, message) || CATAN.command(pid, message) || LIFE.command(pid, message) || handleCommand(pid, message));
    if (handled) return false;
  }
};

playerCommand = (pid, command) => { var handled = safe("cmd", () => BG.command(pid, command) || MONO.command(pid, command) || CATAN.command(pid, command) || LIFE.command(pid, command) || handleCommand(pid, command)); if (handled) return true; };

onPlayerAttemptChangeBlock = (pid, x, y, z) => {
  if (safe("boardProtect", () => {
    return AIM.seated(pid) || BG.protects(x, y, z) || MONO.protects(x, y, z) || CATAN.protects(x, y, z) || LIFE.protects(x, y, z); // 座っている間は、クリックでブロックを壊さない
  })) return "preventChange";
};

onUiRequestResponded = (pid, id, response) => { safe("boardUi", () => BG.uiResponded(pid, id, response)); };

onClose = () => {
  safe("aimClose", AIM.close);
  safe("boardClose", BG.close);
  safe("estateClose", MONO.close);
  safe("catanClose", CATAN.close);
  safe("lifeClose", LIFE.close);
  for (var key in MESH) dropMesh(MESH[key].id);
};
