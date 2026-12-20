#!/usr/bin/env node
/* マイランチャー  画像（PNG）のキャラクターをアイコンに取り込む
 *
 * 使い方:  node tools/import-avatar-images.js <PNG のあるフォルダー>
 * 出力:    avatars/img-xxxxxxxx.png（192px・角丸の外は透明）と avatars/images.json
 *          そのあと tools/build-avatars.js が avatars/index.js に一覧を書き出す（自動で実行する）。
 *
 * ・角丸の四角のアイコン画像（外側に背景がある物も可）を想定。四角の範囲を自動で見つけて切り抜く。
 * ・同じ画像（ほぼ同じ物も含む）は 1 つにまとめる。
 * ・名前と検索語は avatars/images.json を直接書き換える。もう一度実行しても書き換えた名前は残る。
 * ・外部のパッケージは使わない（PNG の読み書きは Node の zlib だけで行う）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const OUT = path.resolve(__dirname, '..', 'avatars');
const LIST = path.join(OUT, 'images.json');
const SIZE = 192;

/* ---------- PNG を読む（8bit・RGB / RGBA・インターレースなし） ---------- */
function readPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG ではありません');
  let p = 8, w, h, depth, type, inter;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('ascii', p + 4, p + 8), d = buf.slice(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12]; }
    else if (kind === 'IDAT') idat.push(d);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || (type !== 6 && type !== 2) || inter) throw new Error('対応していない PNG です（8bit の RGB / RGBA のみ）');
  const ch = type === 6 ? 4 : 3, stride = w * ch;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride), cur = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.slice(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      px[o] = cur[x * ch]; px[o + 1] = cur[x * ch + 1]; px[o + 2] = cur[x * ch + 2]; px[o + 3] = ch === 4 ? cur[x * ch + 3] : 255;
    }
    [prev, cur] = [cur, prev];
  }
  return { w, h, px };
}

/* ---------- PNG を書く（RGBA） ---------- */
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(b) { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(kind, data) {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(kind, 4, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.slice(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
function writePng(w, h, px) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- 角丸の四角を見つける ---------- */
function findCard(img) {
  const { w, h, px } = img;
  const at = (x, y) => { const o = (y * w + x) * 4; return [px[o], px[o + 1], px[o + 2]]; };
  const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 30;
  const bg = at(w >> 1, Math.round(h * 0.13));                       // 四角の上のほうの地の色
  const run = (fx, n) => { for (let i = 0; i < n; i++) { let ok = true; for (let k = 0; k < 6; k++) if (!near(fx(i + k), bg)) { ok = false; break; } if (ok) return i; } return -1; };
  const top = run(i => at(w >> 1, i), h >> 1);
  const ry = Math.round(h * 0.3);
  const left = run(i => at(i, ry), w >> 1);
  const right = w - 1 - run(i => at(w - 1 - i, ry), w >> 1);
  if (top < 0 || left < 0 || right <= left) return null;
  const size = right - left + 1;
  if (size < w * 0.4 || top + size > h) return null;
  return { x: left, y: top, size };
}

/* ---------- 切り抜いて縮める（面積平均）・角丸の外を透明に ---------- */
function makeIcon(img, card) {
  const inset = Math.round(card.size * 0.006);                       // ふちのにじみを落とす
  const sx = card.x + inset, sy = card.y + inset, ss = card.size - inset * 2;
  const out = Buffer.alloc(SIZE * SIZE * 4), k = ss / SIZE, r = SIZE * 0.2;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const x0 = sx + x * k, y0 = sy + y * k;
    let R = 0, G = 0, B = 0, n = 0;
    for (let yy = Math.floor(y0); yy < Math.ceil(y0 + k); yy++) for (let xx = Math.floor(x0); xx < Math.ceil(x0 + k); xx++) {
      const o = (yy * img.w + xx) * 4; R += img.px[o]; G += img.px[o + 1]; B += img.px[o + 2]; n++;
    }
    // 角丸（1px ぶんなめらかに）
    const cx = Math.min(Math.max(x + .5, r), SIZE - r), cy = Math.min(Math.max(y + .5, r), SIZE - r);
    const dist = Math.hypot(x + .5 - cx, y + .5 - cy);
    const a = Math.max(0, Math.min(1, r - dist + .5));
    const o = (y * SIZE + x) * 4;
    out[o] = R / n; out[o + 1] = G / n; out[o + 2] = B / n; out[o + 3] = Math.round(a * 255);
  }
  return out;
}

function similar(a, b) {                                                // 平均の差がごく小さければ同じ画像
  let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return d / (a.length / 4) / 3 < 4;
}

/* ---------- 実行 ---------- */
const src = process.argv[2];
if (!src) { console.error('使い方: node tools/import-avatar-images.js <PNG のあるフォルダー>'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
let list = [];
try { list = JSON.parse(fs.readFileSync(LIST, 'utf8')); } catch (e) { /* はじめて */ }
const known = list.map(it => { try { return readPng(fs.readFileSync(path.join(OUT, path.basename(it.file)))).px; } catch (e) { return null; } });

let added = 0, dup = 0, bad = 0;
fs.readdirSync(src).filter(f => /\.png$/i.test(f)).sort().forEach(f => {
  let img;
  try { img = readPng(fs.readFileSync(path.join(src, f))); } catch (e) { console.log('×', f, e.message); bad++; return; }
  const card = findCard(img) || { x: 0, y: 0, size: Math.min(img.w, img.h) };
  const icon = makeIcon(img, card);
  if (known.some(k => k && similar(k, icon))) { console.log('=', f, '（同じ画像があるので飛ばしました）'); dup++; return; }
  const id = 'img-' + crypto.createHash('sha1').update(icon).digest('hex').slice(0, 8);
  fs.writeFileSync(path.join(OUT, id + '.png'), writePng(SIZE, SIZE, icon));
  list.push({ file: 'avatars/' + id + '.png', name: path.basename(f, path.extname(f)).slice(0, 30), kw: '画像 キャラクター' });
  known.push(icon);
  console.log('+', f, '->', id + '.png', card.size + 'px の四角を切り抜き');
  added++;
});
fs.writeFileSync(LIST, JSON.stringify(list, null, 1) + '\n');
console.log(added + ' 件追加 / 同じ画像 ' + dup + ' 件 / 読めない ' + bad + ' 件');
require('./build-avatars.js');
