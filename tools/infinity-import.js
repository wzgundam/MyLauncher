#!/usr/bin/env node
/* Infinity New Tab → マイランチャー 変換ツール
 *
 * 使い方（MyLauncher フォルダーで）:
 *   node tools/infinity-import.js
 *   node tools/infinity-import.js --profile "C:\Users\<名前>\AppData\Local\Google\Chrome\User Data\Default"
 *
 * していること:
 *   1. Chrome / Edge のプロファイルから Infinity New Tab のデータ（IndexedDB）を一時フォルダーへコピーして読む。
 *      ブラウザーが開いたままでも動く。元のデータは書き換えない。
 *   2. アイコンを マイランチャー の形に変換する。
 *      - infinity:// の機能アイコンは使えないので外す（Gmail だけ https://mail.google.com/ に変換）。
 *      - Infinity の宣伝用アイコンは、公式の URL に直すか外す。
 *      - フォルダーの中身は平らに並べる。
 *   3. アイコン画像を icons/ にダウンロードする。
 *   4. infinity-import.json を作る。画面の「⚙ 設定 → インポート…」で読み込むと、
 *      今のデータを残したまま、いちばん上のページに追加される（同じ宛先は飛ばす）。
 *
 * 外部のライブラリは使わない（Node.js 18 以上だけで動く）。
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const APP_DIR = path.resolve(__dirname, '..');
const ICON_DIR = path.join(APP_DIR, 'icons');
const OUT_FILE = path.join(APP_DIR, 'infinity-import.json');

// Infinity New Tab の拡張機能 ID（Chrome ウェブストア版）
const KNOWN_IDS = ['dbfmnekepjoapopniengjbcpnbljalfg'];

// Infinity の機能アイコンのうち、普通の URL に置き換えられるもの
const APP_TO_URL = {
  'infinity://gmail': 'https://mail.google.com/'
};
// Infinity の宣伝用アイコン: 公式 URL に直す（null は外す）
function fixPromo(item) {
  let host = '';
  try { host = new URL(item.target).hostname.toLowerCase(); } catch (e) { return item.target; }
  if (host === 'sovrn.co' || host.endsWith('.sovrn.co')) {
    const n = (item.name || '').toLowerCase();
    if (n.includes('microsoft')) return 'https://www.microsoft.com/';
    if (n.includes('samsung')) return 'https://www.samsung.com/';
    return null; // 行き先が分からない広告リンクは外す
  }
  if (/(^|\.)infinitytab\.com$|(^|\.)inftab\.com$|(^|\.)infinitynewtab\.com$/.test(host)) return null;
  return item.target;
}

/* ------------------------------------------------------------------ *
 * LevelDB を読む（.ldb テーブルと .log）
 * ------------------------------------------------------------------ */
function varint(buf, o) {
  let r = 0, s = 0, b;
  do { b = buf[o++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80);
  return [r, o];
}

// Snappy の展開
function unsnappy(src) {
  let [len, o] = varint(src, 0);
  const out = Buffer.alloc(len);
  let op = 0;
  while (o < src.length) {
    const tag = src[o++];
    const t = tag & 3;
    if (t === 0) {
      let l = tag >> 2;
      if (l >= 60) { const nb = l - 59; l = 0; for (let i = 0; i < nb; i++) l |= src[o++] << (8 * i); }
      l += 1;
      src.copy(out, op, o, o + l); o += l; op += l;
    } else {
      let l, off;
      if (t === 1) { l = ((tag >> 2) & 7) + 4; off = ((tag >> 5) << 8) | src[o++]; }
      else if (t === 2) { l = (tag >> 2) + 1; off = src[o] | (src[o + 1] << 8); o += 2; }
      else { l = (tag >> 2) + 1; off = src.readUInt32LE(o); o += 4; }
      for (let i = 0; i < l; i++) { out[op] = out[op - off]; op++; }
    }
  }
  return out;
}

function readDb(dir) {
  const out = new Map();
  const put = (k, v, seq) => {
    const h = k.toString('hex');
    const cur = out.get(h);
    if (!cur || cur.seq <= seq) out.set(h, { k, v, seq });
  };
  const block = (buf, off, size) => {
    const d = buf.slice(off, off + size);
    return buf[off + size] === 1 ? unsnappy(d) : d;
  };
  const entries = (d, cb) => {
    const nr = d.readUInt32LE(d.length - 4);
    const end = d.length - 4 - nr * 4;
    let o = 0, last = Buffer.alloc(0);
    while (o < end) {
      let sh, ns, vl;
      [sh, o] = varint(d, o); [ns, o] = varint(d, o); [vl, o] = varint(d, o);
      const key = Buffer.concat([last.slice(0, sh), d.slice(o, o + ns)]); o += ns;
      const val = d.slice(o, o + vl); o += vl;
      last = key;
      cb(key, val);
    }
  };
  const readTable = file => {
    const buf = fs.readFileSync(file);
    const f = buf.slice(buf.length - 48);
    let o = 0, a, io, is;
    [a, o] = varint(f, o); [a, o] = varint(f, o); [io, o] = varint(f, o); [is, o] = varint(f, o);
    entries(block(buf, io, is), (k, h) => {
      let p = 0, bo, bs;
      [bo, p] = varint(h, p); [bs, p] = varint(h, p);
      entries(block(buf, bo, bs), (ik, v) => {
        const tag = ik.readBigUInt64LE(ik.length - 8);
        put(ik.slice(0, ik.length - 8), Number(tag & 0xffn) === 1 ? v : null, Number(tag >> 8n));
      });
    });
  };
  const batch = (b) => {
    let seq = Number(b.readBigUInt64LE(0));
    const count = b.readUInt32LE(8);
    let o = 12;
    for (let i = 0; i < count; i++) {
      const t = b[o++];
      let kl, vl;
      [kl, o] = varint(b, o);
      const k = b.slice(o, o + kl); o += kl;
      let v = null;
      if (t === 1) { [vl, o] = varint(b, o); v = b.slice(o, o + vl); o += vl; }
      put(k, v, seq++);
    }
  };
  const readLog = file => {
    const buf = fs.readFileSync(file);
    let o = 0, frag = [];
    while (o + 7 <= buf.length) {
      const left = 32768 - (o % 32768);
      if (left < 7) { o += left; continue; }
      const len = buf.readUInt16LE(o + 4), type = buf[o + 6];
      if (len === 0 && type === 0) { o += left; continue; }
      const data = buf.slice(o + 7, o + 7 + len); o += 7 + len;
      if (type === 1) batch(data);
      else if (type === 2) frag = [data];
      else if (type === 3) frag.push(data);
      else if (type === 4) { frag.push(data); batch(Buffer.concat(frag)); frag = []; }
    }
  };
  const files = fs.readdirSync(dir).sort();
  files.filter(f => f.endsWith('.ldb')).forEach(f => readTable(path.join(dir, f)));
  files.filter(f => f.endsWith('.log')).forEach(f => readLog(path.join(dir, f)));
  return out;
}

/* ------------------------------------------------------------------ *
 * IndexedDB の値（Blink + V8 の直列化）を読む。普通のデータだけ対応。
 * ------------------------------------------------------------------ */
function decodeValue(buf) {
  let o = -1;
  for (let i = 2; i < 48 && i < buf.length - 1; i++) {
    if (buf[i] === 0xff && buf[i + 1] >= 0x0d && buf[i + 1] <= 0x16) o = i;
  }
  if (o < 0) throw new Error('header');
  o += 2;
  const refs = [];
  const vi = () => { let r = 0, s = 0, b; do { b = buf[o++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return r; };
  const val = () => {
    const t = String.fromCharCode(buf[o++]);
    switch (t) {
      case '\0': return val();
      case '_': case '-': return undefined;
      case '0': return null;
      case 'T': return true;
      case 'F': return false;
      case 'I': { const z = vi(); return (z % 2) ? -(z + 1) / 2 : z / 2; }
      case 'U': return vi();
      case 'N': { const d = buf.readDoubleLE(o); o += 8; return d; }
      case 'D': { const d = buf.readDoubleLE(o); o += 8; const r = new Date(d); refs.push(r); return r; }
      case '"': { const n = vi(); const s = buf.toString('latin1', o, o + n); o += n; return s; }
      case 'c': { const n = vi(); const s = buf.toString('utf16le', o, o + n); o += n; return s; }
      case 'S': { const n = vi(); const s = buf.toString('utf8', o, o + n); o += n; return s; }
      case '^': return refs[vi()];
      case 'o': {
        const obj = {}; refs.push(obj);
        for (;;) { if (buf[o] === 0x7b) { o++; vi(); return obj; } const k = val(); obj[k] = val(); }
      }
      case 'A': {
        const n = vi(); const arr = new Array(n); refs.push(arr);
        for (let i = 0; i < n; i++) arr[i] = val();
        for (;;) { if (buf[o] === 0x24) { o++; vi(); vi(); return arr; } const k = val(); arr[k] = val(); }
      }
      case 'a': {
        const n = vi(); const arr = new Array(n); refs.push(arr);
        for (;;) { if (buf[o] === 0x40) { o++; vi(); vi(); return arr; } const k = val(); arr[k] = val(); }
      }
      default: throw new Error('unsupported tag 0x' + buf[o - 1].toString(16));
    }
  };
  return val();
}

/* ------------------------------------------------------------------ *
 * Infinity のデータを探す
 * ------------------------------------------------------------------ */
function candidateProfiles() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const roots = [
    path.join(local, 'Google', 'Chrome', 'User Data'),
    path.join(local, 'Microsoft', 'Edge', 'User Data')
  ];
  const list = [];
  roots.forEach(r => {
    if (!fs.existsSync(r)) return;
    fs.readdirSync(r).forEach(n => {
      if (n === 'Default' || /^Profile \d+$/.test(n)) list.push(path.join(r, n));
    });
  });
  return list;
}

function findInfinityDbs(profile) {
  const idb = path.join(profile, 'IndexedDB');
  if (!fs.existsSync(idb)) return [];
  return fs.readdirSync(idb)
    .filter(n => /^chrome-extension_[a-p]{32}_0\.indexeddb\.leveldb$/.test(n))
    // 既知の ID を先に調べる（Edge 版など ID が違う場合もあるので、ほかも調べる）
    .sort((x, y) => KNOWN_IDS.some(id => y.includes(id)) - KNOWN_IDS.some(id => x.includes(id)))
    .map(n => path.join(idb, n));
}

function copyToTemp(dir) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mylauncher-inf-'));
  fs.readdirSync(dir).forEach(f => {
    if (f === 'LOCK') return;
    try { fs.copyFileSync(path.join(dir, f), path.join(tmp, f)); } catch (e) { /* 使用中のファイルは飛ばす */ }
  });
  return tmp;
}

function loadSites(dbDir) {
  const tmp = copyToTemp(dbDir);
  try {
    const db = readDb(tmp);
    let best = null;
    for (const { v } of db.values()) {
      if (!v || v.length < 200) continue;
      if (!v.includes(Buffer.from('store-site', 'latin1')) && !v.includes(Buffer.from('store-site', 'utf16le'))) continue;
      let obj;
      try { obj = decodeValue(v); } catch (e) { continue; }
      const top = obj && typeof obj === 'object' ? Object.values(obj).find(x => x && x.localData && x.localData['store-site']) : null;
      if (!top) continue;
      const site = JSON.parse(top.localData['store-site']);
      if (Array.isArray(site.sites) && (!best || (top.time || 0) > best.time)) best = { site, time: top.time || 0 };
    }
    return best ? best.site : null;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ *
 * 変換
 * ------------------------------------------------------------------ */
function cleanName(name, target) {
  let n = String(name || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim();
  // ページのタイトルのような長い名前は、区切りの前だけにする
  const parts = n.split(/\s+[|｜\-–—·:]\s+|\s+\(|（/);
  if (parts[0] && parts[0].trim().length >= 2) n = parts[0].trim();
  if (!n) { try { n = new URL(target).hostname.replace(/^www\./, ''); } catch (e) { n = '?'; } }
  return n.slice(0, 100);
}

function rgbaToHex(c) {
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(String(c || ''));
  if (m) return '#' + [m[1], m[2], m[3]].map(x => Math.min(255, +x).toString(16).padStart(2, '0')).join('');
  if (/^#[0-9a-f]{6}$/i.test(c || '')) return c.toLowerCase();
  return '';
}

async function downloadIcon(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const type = (res.headers.get('content-type') || '').toLowerCase();
  const buf = Buffer.from(await res.arrayBuffer());
  let ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico' }[type.split(';')[0]];
  if (!ext) {
    // 種類が書かれていないときは中身から判断する
    if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ext = 'png';
    else if (buf[0] === 0xff && buf[1] === 0xd8) ext = 'jpg';
    else if (buf.slice(8, 12).toString() === 'WEBP') ext = 'webp';
    else throw new Error('not an image (' + type + ')');
  }
  if (buf.length > 1024 * 1024) throw new Error('too large');
  const name = 'inf-' + crypto.createHash('sha1').update(url).digest('hex').slice(0, 12) + '.' + ext;
  fs.mkdirSync(ICON_DIR, { recursive: true });
  fs.writeFileSync(path.join(ICON_DIR, name), buf);
  return 'icons/' + name;
}

async function convert(site) {
  const flat = [];
  site.sites.forEach(page => (page || []).forEach(it => {
    if (it && Array.isArray(it.children)) it.children.forEach(c => flat.push(c));
    else if (it) flat.push(it);
  }));

  const shortcuts = [];
  const skipped = [];
  const seen = new Set();
  for (const it of flat) {
    let target = String(it.target || '');
    if (/^infinity:/i.test(target)) {
      if (!APP_TO_URL[target]) { skipped.push(`${it.name}（Infinity の機能: ${target}）`); continue; }
      target = APP_TO_URL[target];
    } else {
      const fixed = fixPromo({ name: it.name, target });
      if (fixed === null) { skipped.push(`${it.name}（Infinity の宣伝用リンク）`); continue; }
      target = fixed;
    }
    if (!/^https?:\/\//i.test(target)) { skipped.push(`${it.name}（使えない宛先: ${target}）`); continue; }
    const key = target.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    if (seen.has(key)) { skipped.push(`${it.name}（重複）`); continue; }
    seen.add(key);

    const sc = { name: cleanName(it.name, target), target, page: 'inf', iconText: '', iconImg: '', color: '', hotkey: '' };
    if (it.bgType === 'image' && /^https:\/\//.test(it.bgImage || '')) {
      try { sc.iconImg = await downloadIcon(it.bgImage); }
      catch (e) { console.warn(`  ! アイコン画像を取得できませんでした（${sc.name}）: ${e.message}。自動のアイコンになります。`); }
    } else if (it.bgType === 'color') {
      sc.iconText = String(it.bgText || '').trim().slice(0, 8);
      sc.color = rgbaToHex(it.bgColor);
    }
    shortcuts.push(sc);
  }
  return { shortcuts, skipped };
}

/* ------------------------------------------------------------------ */
async function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf('--profile');
  const profiles = pi >= 0 && args[pi + 1] ? [args[pi + 1]] : candidateProfiles();

  let site = null, from = '';
  for (const p of profiles) {
    for (const dbDir of findInfinityDbs(p)) {
      let s = null;
      try { s = loadSites(dbDir); } catch (e) { continue; }
      if (s) { site = s; from = dbDir; break; }
    }
    if (site) break;
  }
  if (!site) {
    console.error('Infinity New Tab のデータが見つかりませんでした。--profile でプロファイルのフォルダーを指定してください。');
    process.exit(1);
  }
  console.log('読み込み元: ' + from);

  const { shortcuts, skipped } = await convert(site);
  const out = {
    mode: 'append',
    toFirstPage: true,
    pages: [{ id: 'inf', name: 'Infinity' }],
    shortcuts,
    tasks: []
  };
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + '\n', 'utf8');

  console.log(`\n${shortcuts.length} 件を変換しました → ${path.relative(process.cwd(), OUT_FILE) || OUT_FILE}`);
  shortcuts.forEach(s => console.log(`  ・${s.name}  ${s.target}${s.iconImg ? '  [' + s.iconImg + ']' : s.iconText ? '  [文字 ' + s.iconText + ']' : ''}`));
  if (skipped.length) {
    console.log(`\n取り込まなかったもの ${skipped.length} 件:`);
    skipped.forEach(s => console.log('  ・' + s));
  }
  console.log('\n画面の「⚙ 設定 → インポート…」で infinity-import.json を選ぶと、いちばん上のページに追加されます。');
}

main().catch(e => { console.error(e); process.exit(1); });
