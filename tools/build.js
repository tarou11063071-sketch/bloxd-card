// world_code.js から、ゲームに貼り付ける world_code.min.js を作る。
//   準備: npm install --no-save terser
//   実行: node tools/build.js [入力] [出力]
const fs = require("fs"), path = require("path"), { minify } = require("terser");
const root = path.join(__dirname, ".."), src = process.argv[2] || path.join(root, "world_code.js"), out = process.argv[3] || path.join(root, "world_code.min.js");
const LIMIT = 512000;
// 名前を変えない物: 設定（CFG）と、tools/sim_test.js が中をのぞくための名前
const KEEP = ("CFG MESH TABLES PL CATAN LIFE MONO BG AIM PRESS RULE_OPTS GAME_HANDLERS sit onButton startMatch renderTable markDirty optGet omTarget hallBounds " +
  "tr foldEn trAll trFor tagView tidyInfo TAGS LANG SYNC setLang snapDir setPhase nextActive leaveSeat isJoker endMatch doAction activeCount").split(" ");
// いちばん外側の名前は $ から始める（Bloxd や、ほかのコードの短い名前とぶつからないように）
const AZ = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const dollar = { get(n) { let s = ""; do { s = AZ[n % 52] + s; n = Math.floor(n / 52) - 1; } while (n >= 0); return "$" + s; } };

(async () => {
  const code = fs.readFileSync(src, "utf8");
  const a = await minify(code, {
    ecma: 2015,
    compress: { ecma: 2015, passes: 3, unsafe_arrows: true, toplevel: true, top_retain: KEEP },
    mangle: { toplevel: true, reserved: KEEP, nth_identifier: dollar },
  });
  const b = await minify(a.code, { ecma: 2015, compress: false, mangle: true }); // 関数の中の名前
  fs.writeFileSync(out, b.code);
  for (const [f, s] of [[src, code], [out, b.code]]) console.log(path.basename(f), s.length, "文字", s.length > LIMIT ? "（上限 512,000 文字を超えています）" : "");
})().catch((e) => { console.error(e); process.exit(1); });
