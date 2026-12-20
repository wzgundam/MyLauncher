#!/usr/bin/env node
/* マイランチャー  キャラクターアイコン（オリジナルの漫画風の顔）を作る
 *
 * 使い方:  node tools/build-avatars.js
 * 出力:    avatars/*.svg と avatars/index.js（一覧と検索語）
 *
 * 髪型・表情・肌の色・服・小物を組み合わせて描く。既存の作品のキャラクターは使わない。
 * キャラクターを増やすときは、下の CHARACTERS に 1 行足して実行し直す。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '..', 'avatars');

/* ---------- 色 ---------- */
const SKIN = { light: '#FFE3CF', fair: '#F8CFAE', tan: '#E2A77E', brown: '#B57A55', dark: '#7B4B2F' };
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(c * (1 - k))));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(c => c.toString(16).padStart(2, '0')).join('');
}
function light(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.round(c + (255 - c) * k);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(c => c.toString(16).padStart(2, '0')).join('');
}

/* ---------- 部品 ---------- */
const HAIR_BACK = {
  none: () => '',
  long: c => `<path d="M28 56C24 26 44 12 64 12s40 14 36 44l4 50c-8 4-16 2-20-4V76H44v26c-4 6-14 8-20 4z" fill="${c}"/>`,
  bob: c => `<path d="M28 58C24 28 44 12 64 12s40 16 36 46l2 28c-6 6-16 6-20 0V70H46v16c-4 6-14 6-20 0z" fill="${c}"/>`,
  twintail: c => `<path d="M28 58C24 28 44 12 64 12s40 16 36 46l2 22c-6 6-14 6-18 0V70H44v10c-4 6-12 6-18 0z" fill="${c}"/>` +
    `<path d="M28 48C10 54 6 84 14 108c6-12 14-26 18-44z" fill="${c}"/><path d="M100 48c18 6 22 36 14 60-6-12-14-26-18-44z" fill="${c}"/>` +
    `<circle cx="29" cy="50" r="4.5" fill="#F43F5E"/><circle cx="99" cy="50" r="4.5" fill="#F43F5E"/>`,
  ponytail: c => `<path d="M30 58C26 28 44 12 64 12s40 16 36 46z" fill="${c}"/><path d="M90 30c22 2 28 30 18 60-4-14-10-26-18-34z" fill="${c}"/>` +
    `<circle cx="92" cy="32" r="4" fill="#0EA5E9"/>`,
  wavy: c => `<path d="M28 56C24 26 44 12 64 12s40 14 36 44c2 14 10 20 6 32 6 8 2 18-6 22-4 4-12 4-16-2V76H44v34c-4 6-12 6-16 2-8-4-12-14-6-22-4-12 4-18 6-34z" fill="${c}"/>` +
    `<path d="M26 84q-4 8 2 14M102 84q4 8-2 14" fill="none" stroke="${light(c, .22)}" stroke-width="2" stroke-linecap="round"/>`,
  bun: c => `<circle cx="64" cy="14" r="13" fill="${c}"/><path d="M30 58C26 30 44 18 64 18s38 12 34 40z" fill="${c}"/>`
};
const HAIR_FRONT = {
  none: () => '',
  short: c => `<path d="M30 60C26 32 44 16 64 16s38 16 34 44c-2-10-6-16-12-20-2 6-8 8-14 6-2 4-10 6-18 2-4 4-12 4-16 0-4 4-6 8-8 12z" fill="${c}"/>`,
  spiky: c => `<path d="M28 60C24 30 44 12 66 14c22 0 38 16 34 46l-6-14-4 8-6-12-6 10-6-12-6 12-6-12-6 12-6-10-6 12-4-8-4 12z" fill="${c}"/>`,
  bangs: c => `<path d="M30 62C26 30 44 14 64 14s38 16 34 48h-4c0-10-2-16-4-18-6 6-14 8-20 6l-2-6c-6 6-16 8-24 6-4 4-8 8-10 12z" fill="${c}"/>`,
  side: c => `<path d="M30 64C26 30 46 14 66 14s36 16 32 48c-6-16-18-24-34-22-10 2-20 6-24 12-4 4-8 8-10 12z" fill="${c}"/>`,
  sweep: c => `<path d="M30 66C26 30 46 14 66 14s36 16 32 50c-4-14-10-22-20-26-8 10-22 16-38 18-4 4-8 6-10 10z" fill="${c}"/>`,
  slick: c => `<path d="M32 56C28 28 44 16 64 16s36 12 32 40c-2-8-4-14-8-18-6-4-16-6-24-6s-18 2-24 6c-4 4-6 10-8 18z" fill="${c}"/>` +
    `<path d="M46 25q18-6 36 2M40 31q24-7 48 2" fill="none" stroke="${light(c, .25)}" stroke-width="1.6" stroke-linecap="round"/>`,
  punch: c => {
    let s = `<path d="M32 56C28 26 46 12 64 12s36 14 32 44c-4-10-8-16-14-18H46c-6 2-10 8-14 18z" fill="${c}"/>`;
    [[32, 190, 350, 12], [22, 212, 328, 6]].forEach(([R, a0, a1, n]) => {
      for (let i = 0; i <= n; i++) {
        const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
        s += `<circle cx="${(64 + R * Math.cos(a)).toFixed(1)}" cy="${(48 + R * Math.sin(a)).toFixed(1)}" r="5.6" fill="${c}" stroke="${light(c, .18)}" stroke-width="1.2"/>`;
      }
    });
    return s;
  },
  bald: c => `<path d="M33 62c-4-10-2-20 3-24 2 8 3 16 2 24z" fill="${c}"/><path d="M95 62c4-10 2-20-3-24-2 8-3 16-2 24z" fill="${c}"/>`
};
// 服（体の上に描く）
const CLOTHES = {
  suit: (c, o) => body(c) + `<path d="M54 96l10 18 10-18z" fill="#fff"/><path d="M62 99h4l2 13-4 5-4-5z" fill="${o.tie || '#DC2626'}"/>` +
    `<path d="M54 96l-6 8 10 4zM74 96l6 8-10 4z" fill="${shade(c, .25)}"/>`,
  hoodie: c => body(c) + `<path d="M40 101c6-10 42-10 48 0-10-5-38-5-48 0z" fill="${shade(c, .2)}"/><path d="M58 102v12M70 102v12" stroke="${light(c, .6)}" stroke-width="2" stroke-linecap="round"/>`,
  tshirt: c => body(c) + `<path d="M52 96c4 7 20 7 24 0" fill="none" stroke="${shade(c, .25)}" stroke-width="3"/>`,
  cardigan: c => body(c) + `<path d="M56 96l8 16 8-16z" fill="#F1F5F9"/><path d="M64 112v16" stroke="${shade(c, .3)}" stroke-width="2"/>` +
    `<circle cx="64" cy="118" r="1.6" fill="#fff"/><circle cx="64" cy="124" r="1.6" fill="#fff"/>`,
  sailor: () => body('#FFFFFF') + `<path d="M30 106l24-10 10 16 10-16 24 10-6 14H36z" fill="#1E3A8A"/><path d="M36 114h56" stroke="#fff" stroke-width="2"/>` +
    `<path d="M64 110l-9 6 9 3 9-3z" fill="#E11D48"/><path d="M64 118l-5 10M64 118l5 10" stroke="#E11D48" stroke-width="3"/>`,
  gakuran: () => body('#1F2937') + `<path d="M54 95h20v6H54z" fill="#111827"/><circle cx="64" cy="110" r="2" fill="#FBBF24"/><circle cx="64" cy="120" r="2" fill="#FBBF24"/>`,
  labcoat: (c) => body('#FFFFFF') + `<path d="M55 96l9 16 9-16z" fill="${c}"/><path d="M55 96l-7 10 10 6zM73 96l7 10-10 6z" fill="#E2E8F0"/>`,
  chef: () => body('#FFFFFF') + `<path d="M50 98l14 14 14-14" fill="none" stroke="#CBD5E1" stroke-width="2.5"/>` +
    `<circle cx="58" cy="116" r="2" fill="#94A3B8"/><circle cx="70" cy="116" r="2" fill="#94A3B8"/><circle cx="58" cy="124" r="2" fill="#94A3B8"/><circle cx="70" cy="124" r="2" fill="#94A3B8"/>` +
    `<path d="M54 97c4 4 16 4 20 0" fill="#EF4444"/>`,
  dress: (c, o) => body(shade(o._skin, .08)) +
    `<path d="M48 103q8 3 12 2M80 103q-8 3-12 2" fill="none" stroke="${shade(o._skin, .22)}" stroke-width="1.4" stroke-linecap="round"/>` +
    `<path d="M14 128c1-9 6-16 14-20 12 4 24 0 36 6 12-6 24-2 36-6 8 4 13 11 14 20z" fill="${c}"/>` +
    (o.necklace ? `<path d="M55 96q9 11 18 0" fill="none" stroke="#F59E0B" stroke-width="1.6"/><circle cx="64" cy="103" r="2.6" fill="#F59E0B"/>` : ''),
  blazer: (c, o) => body(c) + `<path d="M53 95l11 22 11-22z" fill="${shade(o._skin, .1)}"/>` +
    `<path d="M53 95l-6 10 11 8zM75 95l6 10-11 8z" fill="${shade(c, .3)}"/>`,
  yakuza: (c, o) => { const sh = o.shirt || '#DC2626'; return body(c) +
    `<path d="M51 95l13 24 13-24z" fill="${sh}"/><circle cx="58" cy="108" r="1.6" fill="#fff" opacity=".8"/><circle cx="69" cy="112" r="1.6" fill="#fff" opacity=".8"/><circle cx="66" cy="104" r="1.2" fill="#FDE047"/>` +
    `<path d="M57 95l7 11 7-11z" fill="${shade(o._skin, .12)}"/>` +
    (o.chain ? `<path d="M56 96q8 13 16 0" fill="none" stroke="#FBBF24" stroke-width="2.4" stroke-dasharray="2.4 1.4"/>` : '') +
    `<path d="M51 95l-6 4 8 8zM77 95l6 4-8 8z" fill="${light(sh, .25)}"/>` +
    `<path d="M48 97l-5 12 14 12-6-24zM80 97l5 12-14 12 6-24z" fill="${shade(c, .18)}"/>`; },
  kimono: (c, o) => body(c) + `<path d="M52 95l12 20 12-20z" fill="${shade(o._skin, .1)}"/>` +
    `<path d="M50 94l18 30M78 94l-15 23" fill="none" stroke="#F8FAFC" stroke-width="5"/>` +
    `<circle cx="30" cy="114" r="4.5" fill="none" stroke="#F8FAFC" stroke-width="2"/><circle cx="98" cy="114" r="4.5" fill="none" stroke="#F8FAFC" stroke-width="2"/>`,
  ninja: () => body('#1F2937') + `<path d="M50 96l14 12 14-12" fill="none" stroke="#111827" stroke-width="3"/>`
};
function body(c) {
  return `<path d="M12 128c2-20 22-31 44-33h16c22 2 42 13 44 33z" fill="${c}"/>`;
}

const EYES = {
  normal: (iris) => eye(51, iris) + eye(77, iris),
  happy: () => `<path d="M44 67q7-8 14 0M70 67q7-8 14 0" fill="none" stroke="#3B2418" stroke-width="3" stroke-linecap="round"/>`,
  wink: (iris) => eye(51, iris) + `<path d="M70 66q7-6 14 0" fill="none" stroke="#3B2418" stroke-width="3" stroke-linecap="round"/>`,
  lash: (iris) => lashEye(51, iris, -1) + lashEye(77, iris, 1),
  lashwink: (iris) => lashEye(51, iris, -1) + `<path d="M70 66q7-6 14 0" fill="none" stroke="#1A0F0A" stroke-width="3.2" stroke-linecap="round"/><path d="M84 66l4-2.6M83.4 68.4l4.2 .2" stroke="#1A0F0A" stroke-width="1.8" stroke-linecap="round"/>`,
  sharp: (iris) => [51, 77].map(x => `<ellipse cx="${x}" cy="67" rx="5" ry="4.6" fill="${iris}"/><circle cx="${x - 1.6}" cy="65.6" r="1.4" fill="#fff"/>`).join('') +
    `<path d="M43 63l15 2.5M85 63l-15 2.5" stroke="#2A1A12" stroke-width="3" stroke-linecap="round"/>`,
  calm: (iris) => `<ellipse cx="51" cy="66" rx="5" ry="5.6" fill="${iris}"/><ellipse cx="77" cy="66" rx="5" ry="5.6" fill="${iris}"/>` +
    `<circle cx="49.4" cy="64.4" r="1.7" fill="#fff"/><circle cx="75.4" cy="64.4" r="1.7" fill="#fff"/>` +
    `<path d="M44.5 61.5q6.5-4 13 0M70.5 61.5q6.5-4 13 0" fill="none" stroke="#3B2418" stroke-width="2.4" stroke-linecap="round"/>`
};
function eye(x, iris) {
  return `<ellipse cx="${x}" cy="66" rx="6.2" ry="8" fill="${iris}"/><ellipse cx="${x}" cy="68" rx="3.4" ry="4.6" fill="${shade(iris, .45)}"/>` +
    `<circle cx="${x - 2}" cy="63" r="2.5" fill="#fff"/><circle cx="${x + 2.4}" cy="70" r="1.1" fill="#fff" opacity=".85"/>` +
    `<path d="M${x - 7.5} 60.5q7.5-6.5 15 0" fill="none" stroke="#2A1A12" stroke-width="2.8" stroke-linecap="round"/>`;
}
function lashEye(x, iris, dir) {
  return eye(x, iris) + `<path d="M${x - 8} 61q8-7.5 16 0" fill="none" stroke="#1A0F0A" stroke-width="3.6" stroke-linecap="round"/>` +
    `<path d="M${x + dir * 7.6} 60.6l${dir * 4} -3.6M${x + dir * 8} 63l${dir * 4.4} -1.4" stroke="#1A0F0A" stroke-width="2" stroke-linecap="round"/>`;
}
const BROW = {
  normal: c => `<path d="M44 53q6-3 12-1M72 52q6-2 12 1" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,
  thin: c => `<path d="M43 54q7-6 14-2M71 52q7-4 14 2" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`,
  angry: c => `<path d="M42 54l15 5M86 54l-15 5" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>`
};
const MOUTH = {
  smile: () => `<path d="M58 81q6 5 12 0" fill="none" stroke="#9A3B2E" stroke-width="2.4" stroke-linecap="round"/>`,
  open: () => `<path d="M57 80h14q-1 9-7 9t-7-9z" fill="#9A3B2E"/><path d="M60 86q4-3 8 0-1 3-4 3t-4-3z" fill="#F0787C"/>`,
  cat: () => `<path d="M58 80q3 3 6 0 3 3 6 0" fill="none" stroke="#9A3B2E" stroke-width="2.2" stroke-linecap="round"/>`,
  lips: (o) => `<path d="M57 81q3.5-3 7-1.4 3.5-1.6 7 1.4-3.5 5-7 5t-7-5z" fill="${o.lip || '#DC2626'}"/><path d="M57.5 81.2q6.5 1.6 13 0" fill="none" stroke="${shade(o.lip || '#DC2626', .35)}" stroke-width="1"/><ellipse cx="66" cy="83.6" rx="1.8" ry=".8" fill="#fff" opacity=".55"/>`,
  smirk: () => `<path d="M58 82q6 2 12-3" fill="none" stroke="#9A3B2E" stroke-width="2.4" stroke-linecap="round"/>`,
  grim: () => `<path d="M58 84q6-4 12 0" fill="none" stroke="#9A3B2E" stroke-width="2.4" stroke-linecap="round"/>`,
  small: () => `<path d="M61 82h6" stroke="#9A3B2E" stroke-width="2.4" stroke-linecap="round"/>`
};
const ACC = {
  glasses: () => `<g fill="#fff" fill-opacity=".18" stroke="#334155" stroke-width="2.2"><rect x="41" y="57" width="20" height="16" rx="6"/><rect x="67" y="57" width="20" height="16" rx="6"/></g><path d="M61 64h6" stroke="#334155" stroke-width="2.2"/>`,
  headset: () => `<path d="M30 62C30 26 98 26 98 62" fill="none" stroke="#334155" stroke-width="5"/><rect x="25" y="55" width="10" height="17" rx="4" fill="#334155"/><rect x="93" y="55" width="10" height="17" rx="4" fill="#334155"/>` +
    `<path d="M32 70c2 12 12 17 22 15" fill="none" stroke="#334155" stroke-width="3" stroke-linecap="round"/><circle cx="56" cy="85" r="3.2" fill="#334155"/>`,
  chefhat: () => `<path d="M40 32c-9 0-11-14-1-17 2-10 18-12 25-4 7-8 23-6 25 4 10 3 8 17-1 17z" fill="#fff" stroke="#E2E8F0" stroke-width="1.5"/><rect x="40" y="27" width="48" height="11" rx="3" fill="#fff" stroke="#E2E8F0" stroke-width="1.5"/>`,
  cap: (o) => `<path d="M32 44c0-26 64-26 64 0z" fill="${o.capColor || '#F59E0B'}"/><path d="M60 40c16-4 36-2 50 6-10 4-34 4-50 0z" fill="${shade(o.capColor || '#F59E0B', .2)}"/><circle cx="64" cy="20" r="3" fill="${shade(o.capColor || '#F59E0B', .2)}"/>`,
  ribbon: () => `<path d="M86 22l-12-8v16zM86 22l12-8v16z" fill="#EF4444"/><circle cx="86" cy="22" r="4" fill="#B91C1C"/>`,
  catears: (o) => `<path d="M36 34l-4-26 22 14z" fill="${o.hair}"/><path d="M92 34l4-26-22 14z" fill="${o.hair}"/><path d="M38 28l-2-13 10 7zM90 28l2-13-10 7z" fill="#FBCFE8"/>`,
  beret: (o) => `<ellipse cx="60" cy="22" rx="31" ry="10" fill="${o.beret || '#DC2626'}"/><circle cx="60" cy="12" r="3" fill="${o.beret || '#DC2626'}"/>`,
  ninja: () => `<path d="M33 68h62c0 14-12 26-31 26S33 82 33 68z" fill="#1F2937"/><path d="M30 46h68v9H30z" fill="#1F2937"/><path d="M96 48l14-6-4 10z" fill="#1F2937"/><rect x="58" y="47" width="12" height="7" rx="1.5" fill="#94A3B8"/>`,
  mustache: (o) => `<path d="M53 78c4-5 9-3 11 0 2-3 7-5 11 0-4 4-8 3-11 1-3 2-7 3-11-1z" fill="${o.hair}"/>`,
  stethoscope: () => `<path d="M50 97c-2 14 6 20 14 16M78 97c2 10-2 16-8 18" fill="none" stroke="#475569" stroke-width="2.5" stroke-linecap="round"/><circle cx="66" cy="114" r="4" fill="#94A3B8" stroke="#475569" stroke-width="2"/>`,
  earrings: () => `<circle cx="33" cy="76" r="4" fill="none" stroke="#F59E0B" stroke-width="2"/><circle cx="95" cy="76" r="4" fill="none" stroke="#F59E0B" stroke-width="2"/>`,
  pearls: () => `<circle cx="34" cy="74" r="3.2" fill="#F8FAFC" stroke="#CBD5E1"/><circle cx="94" cy="74" r="3.2" fill="#F8FAFC" stroke="#CBD5E1"/>`,
  mole: () => `<circle cx="75" cy="85" r="1.3" fill="#5B3A29"/>`,
  sunglasses: () => `<g fill="#111827"><path d="M40 60h22v6c0 6-4 9-10 9h-2c-6 0-10-3-10-9z"/><path d="M66 60h22v6c0 6-4 9-10 9h-2c-6 0-10-3-10-9z"/></g>` +
    `<path d="M62 62h4M40 61l-6-2M88 61l6-2" stroke="#111827" stroke-width="2.4"/><path d="M45 64l4-2M71 64l4-2" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`,
  shadesup: () => `<g fill="#111827"><rect x="40" y="27" width="20" height="9" rx="4"/><rect x="68" y="27" width="20" height="9" rx="4"/></g><path d="M60 31h8M40 30l-6 4M88 30l6 4" stroke="#111827" stroke-width="2.2"/>`,
  scar: () => `<path d="M38 70l12 12" stroke="#B4533F" stroke-width="2.2" stroke-linecap="round"/><path d="M40 77l4-4M44 81l4-4" stroke="#B4533F" stroke-width="1.6" stroke-linecap="round"/>`,
  rose: () => `<path d="M30 44l-7 7 5 1z" fill="#16A34A"/><circle cx="36" cy="38" r="8" fill="#DC2626"/><path d="M31 38q5-7 10 0-5 5-10 0z" fill="#991B1B"/><path d="M34 35q2-2 4 0" fill="none" stroke="#FCA5A5" stroke-width="1.2"/>`,
  kanzashi: () => `<path d="M74 12l26 9" stroke="#B45309" stroke-width="2.4" stroke-linecap="round"/><circle cx="100" cy="21" r="3.6" fill="#DC2626"/><path d="M100 24v8M97 24l-2 7M103 24l2 7" stroke="#FBBF24" stroke-width="1.2"/>`,
  blushstrong: () => `<ellipse cx="42" cy="77" rx="6" ry="3" fill="#FB7185" opacity=".55"/><ellipse cx="86" cy="77" rx="6" ry="3" fill="#FB7185" opacity=".55"/>`
};

/* ---------- 顔をつくる ---------- */
function avatar(o) {
  const skin = SKIN[o.skin] || o.skin;
  const hair = o.hair;
  const acc = o.acc || [];
  const has = a => acc.includes(a);
  o._skin = skin;
  const p = [];
  p.push(`<rect width="128" height="128" fill="${o.bg}"/>`);
  p.push(HAIR_BACK[o.back || 'none'](hair));
  p.push(`<path d="M55 82h18v14c-4 4-14 4-18 0z" fill="${shade(skin, .12)}"/>`);              // 首
  p.push(CLOTHES[o.clothes](o.clothColor || '#64748B', o));
  if (has('stethoscope')) p.push(ACC.stethoscope());
  p.push(`<ellipse cx="34" cy="64" rx="5" ry="7" fill="${shade(skin, .06)}"/><ellipse cx="94" cy="64" rx="5" ry="7" fill="${shade(skin, .06)}"/>`); // 耳
  p.push(`<path d="M34 58c0-22 13-32 30-32s30 10 30 32c0 20-13 34-30 36-17-2-30-16-30-36z" fill="${skin}"/>`); // 頭
  p.push(`<ellipse cx="43" cy="77" rx="5" ry="2.6" fill="#FF8FA3" opacity=".4"/><ellipse cx="85" cy="77" rx="5" ry="2.6" fill="#FF8FA3" opacity=".4"/>`);
  if (has('blushstrong')) p.push(ACC.blushstrong());
  if (!has('ninja')) {
    p.push(BROW[o.brow || 'normal'](shade(hair, .25)));  // まゆ
    p.push(`<path d="M64 73l-1.6 3.4h2.4" fill="none" stroke="${shade(skin, .3)}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`); // 鼻
    p.push(MOUTH[o.mouth || 'smile'](o));
  }
  p.push(EYES[o.eyes || 'normal'](o.iris || '#5B3A29'));
  ['mole', 'scar'].forEach(a => { if (has(a)) p.push(ACC[a](o)); });
  if (has('mustache')) p.push(ACC.mustache(o));
  if (has('ninja')) p.push(ACC.ninja());
  p.push(HAIR_FRONT[o.front || 'short'](hair));
  ['glasses', 'sunglasses', 'headset', 'chefhat', 'cap', 'ribbon', 'catears', 'beret', 'shadesup', 'earrings', 'pearls', 'rose', 'kanzashi'].forEach(a => { if (has(a)) p.push(ACC[a](o)); });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${p.join('')}</svg>\n`;
}

/* ---------- キャラクター一覧 ---------- */
const CHARACTERS = [
  { id: 'office-man', name: '会社員', kw: '会社員 サラリーマン ビジネス 男性 スーツ 仕事', skin: 'fair', hair: '#2B2B2B', front: 'side', clothes: 'suit', clothColor: '#1E3A8A', tie: '#DC2626', bg: '#DBEAFE' },
  { id: 'office-woman', name: '会社員（女性）', kw: '会社員 OL ビジネス 女性 スーツ 仕事', skin: 'light', hair: '#6B3F24', back: 'bob', front: 'bangs', clothes: 'suit', clothColor: '#475569', tie: '#0EA5E9', bg: '#FCE7F3' },
  { id: 'leader', name: 'リーダー', kw: 'リーダー 上司 女性 部長 スーツ', skin: 'dark', hair: '#1C1917', back: 'long', front: 'side', clothes: 'suit', clothColor: '#0F766E', tie: '#FBBF24', bg: '#CCFBF1', eyes: 'calm' },
  { id: 'engineer', name: 'エンジニア', kw: 'エンジニア 開発 プログラマー パソコン メガネ', skin: 'tan', hair: '#1E3A5F', front: 'spiky', clothes: 'hoodie', clothColor: '#64748B', acc: ['glasses'], bg: '#E0F2FE' },
  { id: 'designer', name: 'デザイナー', kw: 'デザイナー アート 絵 クリエイター', skin: 'fair', hair: '#7C3AED', back: 'long', front: 'bangs', clothes: 'tshirt', clothColor: '#1F2937', acc: ['beret'], beret: '#DC2626', bg: '#F3E8FF', eyes: 'wink' },
  { id: 'teacher', name: '先生', kw: '先生 教師 学校 メガネ 講師', skin: 'fair', hair: '#4A2C1D', back: 'long', front: 'side', clothes: 'cardigan', clothColor: '#15803D', acc: ['glasses'], bg: '#DCFCE7' },
  { id: 'student-boy', name: '学生（男子）', kw: '学生 男子 生徒 学校 学ラン', skin: 'light', hair: '#1F1F1F', front: 'short', clothes: 'gakuran', mouth: 'open', bg: '#FEF3C7' },
  { id: 'student-girl', name: '学生（女子）', kw: '学生 女子 生徒 学校 セーラー服 ツインテール', skin: 'light', hair: '#8B5A3C', back: 'twintail', front: 'bangs', clothes: 'sailor', acc: ['blushstrong'], bg: '#FFE4E6' },
  { id: 'chef', name: '料理人', kw: '料理人 シェフ 料理 レシピ コック', skin: 'tan', hair: '#5B3A29', front: 'short', clothes: 'chef', acc: ['chefhat'], eyes: 'happy', mouth: 'open', bg: '#FFEDD5' },
  { id: 'doctor', name: '医者', kw: '医者 ドクター 病院 白衣 健康', skin: 'brown', hair: '#111827', front: 'side', clothes: 'labcoat', clothColor: '#14B8A6', acc: ['stethoscope'], bg: '#CCFBF1', eyes: 'calm' },
  { id: 'support', name: 'サポート', kw: 'サポート オペレーター 受付 問い合わせ ヘッドセット', skin: 'fair', hair: '#B45309', back: 'ponytail', front: 'bangs', clothes: 'tshirt', clothColor: '#0D9488', acc: ['headset'], eyes: 'wink', bg: '#ECFEFF' },
  { id: 'gamer', name: 'ゲーマー', kw: 'ゲーマー ゲーム 配信 ヘッドセット', skin: 'light', hair: '#2563EB', front: 'spiky', clothes: 'hoodie', clothColor: '#7C3AED', acc: ['headset'], eyes: 'happy', mouth: 'open', bg: '#EDE9FE' },
  { id: 'kid', name: '子ども', kw: '子ども キッズ 男の子 帽子 元気', skin: 'light', hair: '#7C4A2D', front: 'short', clothes: 'tshirt', clothColor: '#F97316', acc: ['cap'], capColor: '#FACC15', eyes: 'happy', mouth: 'open', bg: '#FEF9C3' },
  { id: 'grandpa', name: 'おじいさん', kw: 'おじいさん 祖父 高齢 メガネ ひげ', skin: 'fair', hair: '#CBD5E1', front: 'bald', clothes: 'cardigan', clothColor: '#92400E', acc: ['glasses', 'mustache'], eyes: 'calm', bg: '#F5F5F4' },
  { id: 'grandma', name: 'おばあさん', kw: 'おばあさん 祖母 高齢 メガネ', skin: 'light', hair: '#D4D4D8', back: 'bun', front: 'side', clothes: 'cardigan', clothColor: '#9333EA', acc: ['glasses'], eyes: 'happy', bg: '#FAE8FF' },
  { id: 'blonde-girl', name: '女の子', kw: '女の子 金髪 リボン かわいい', skin: 'light', hair: '#F2C14E', back: 'long', front: 'bangs', clothes: 'tshirt', clothColor: '#EC4899', acc: ['ribbon'], iris: '#2563EB', bg: '#FEF3C7' },
  { id: 'red-boy', name: '男の子', kw: '男の子 赤毛 元気 パーカー', skin: 'fair', hair: '#C2410C', front: 'spiky', clothes: 'hoodie', clothColor: '#16A34A', mouth: 'open', iris: '#166534', bg: '#DCFCE7' },
  { id: 'cat-girl', name: '猫耳', kw: '猫耳 ネコ 猫 かわいい 動物', skin: 'light', hair: '#F472B6', back: 'bob', front: 'bangs', clothes: 'tshirt', clothColor: '#A855F7', acc: ['catears', 'blushstrong'], mouth: 'cat', iris: '#9333EA', bg: '#FCE7F3' },
  { id: 'ninja', name: '忍者', kw: '忍者 ニンジャ 和風 黒', skin: 'fair', hair: '#1F2937', front: 'bangs', clothes: 'ninja', acc: ['ninja'], eyes: 'calm', bg: '#E2E8F0' },
  { id: 'friend', name: '友だち', kw: '友だち 男性 カジュアル 仲間', skin: 'brown', hair: '#1C1917', front: 'short', clothes: 'tshirt', clothColor: '#1E40AF', bg: '#E0E7FF' },
  { id: 'smile-woman', name: '笑顔', kw: '笑顔 女性 ショート 明るい', skin: 'tan', hair: '#3F2A1E', back: 'bob', front: 'side', clothes: 'cardigan', clothColor: '#F59E0B', eyes: 'happy', mouth: 'open', bg: '#FFEDD5' },
  { id: 'quiet', name: 'クール', kw: 'クール 男性 落ち着き 長髪', skin: 'light', hair: '#334155', back: 'bob', front: 'side', clothes: 'hoodie', clothColor: '#0F172A', eyes: 'calm', mouth: 'small', iris: '#0E7490', bg: '#E2E8F0' },
  // 大人っぽい女性
  { id: 'glam-red', name: 'セクシー（赤ドレス）', kw: 'セクシー 大人 女性 美女 ドレス 赤 ほくろ', skin: 'fair', hair: '#2A1B14', back: 'wavy', front: 'sweep', clothes: 'dress', clothColor: '#DC2626', necklace: true, eyes: 'lash', brow: 'thin', mouth: 'lips', lip: '#DC2626', acc: ['mole', 'earrings'], iris: '#7C2D12', bg: '#FFE4E6' },
  { id: 'glam-blonde', name: 'セクシー（金髪）', kw: 'セクシー 大人 女性 美女 金髪 ドレス ウインク', skin: 'light', hair: '#F2C14E', back: 'wavy', front: 'side', clothes: 'dress', clothColor: '#111827', necklace: true, eyes: 'lashwink', brow: 'thin', mouth: 'lips', lip: '#E11D48', acc: ['pearls'], iris: '#2563EB', bg: '#FEF9C3' },
  { id: 'glam-bob', name: 'お姉さん', kw: 'セクシー お姉さん 大人 女性 美女 サングラス ボブ', skin: 'light', hair: '#111827', back: 'bob', front: 'bangs', clothes: 'dress', clothColor: '#7C3AED', eyes: 'lash', brow: 'thin', mouth: 'lips', lip: '#BE185D', acc: ['shadesup', 'earrings'], iris: '#4C1D95', bg: '#EDE9FE' },
  { id: 'glam-silver', name: '大人の女性', kw: 'セクシー 大人 女性 美女 銀髪 ドレス', skin: 'light', hair: '#D8DEE9', back: 'wavy', front: 'sweep', clothes: 'dress', clothColor: '#0F766E', necklace: true, eyes: 'lash', brow: 'thin', mouth: 'lips', lip: '#9F1239', acc: ['earrings'], iris: '#0E7490', bg: '#CCFBF1' },
  { id: 'glam-rose', name: 'バラの美女', kw: 'セクシー 大人 女性 美女 バラ 花 情熱 ウインク', skin: 'tan', hair: '#4A1D0F', back: 'wavy', front: 'side', clothes: 'dress', clothColor: '#B91C1C', eyes: 'lashwink', brow: 'thin', mouth: 'lips', lip: '#DC2626', acc: ['rose', 'earrings', 'mole'], iris: '#78350F', bg: '#FFEDD5' },
  { id: 'glam-secretary', name: '秘書', kw: 'セクシー 秘書 大人 女性 美女 メガネ スーツ 仕事', skin: 'light', hair: '#6B3F24', back: 'wavy', front: 'sweep', clothes: 'blazer', clothColor: '#1F2937', eyes: 'lash', brow: 'thin', mouth: 'lips', lip: '#E11D48', acc: ['glasses', 'pearls'], iris: '#5B3A29', bg: '#FCE7F3' },
  // 極道
  { id: 'yakuza-punch', name: 'ヤクザ（パンチ）', kw: 'ヤクザ 極道 任侠 強面 パンチパーマ サングラス 金のネックレス', skin: 'tan', hair: '#1C1917', front: 'punch', clothes: 'yakuza', clothColor: '#F1F5F9', shirt: '#7C3AED', chain: true, brow: 'angry', eyes: 'sharp', mouth: 'smirk', acc: ['sunglasses'], bg: '#E2E8F0' },
  { id: 'yakuza-slick', name: 'ヤクザ（オールバック）', kw: 'ヤクザ 極道 任侠 強面 オールバック 傷 黒スーツ', skin: 'fair', hair: '#111827', front: 'slick', clothes: 'yakuza', clothColor: '#111827', shirt: '#DC2626', brow: 'angry', eyes: 'sharp', mouth: 'grim', acc: ['scar'], iris: '#1F2937', bg: '#FEE2E2' },
  { id: 'yakuza-boss', name: '組長', kw: 'ヤクザ 極道 任侠 組長 親分 ボス 着物 ひげ 傷', skin: 'fair', hair: '#9CA3AF', front: 'slick', clothes: 'kimono', clothColor: '#1F2937', brow: 'angry', eyes: 'sharp', mouth: 'grim', acc: ['mustache', 'scar'], iris: '#1F2937', bg: '#F5F5F4' },
  { id: 'yakuza-young', name: '舎弟', kw: 'ヤクザ 極道 チンピラ 舎弟 若い 金髪', skin: 'light', hair: '#FACC15', front: 'spiky', clothes: 'yakuza', clothColor: '#4C1D95', shirt: '#F59E0B', chain: true, brow: 'angry', eyes: 'sharp', mouth: 'open', iris: '#44403C', bg: '#FEF3C7' },
  { id: 'yakuza-anesan', name: '姐さん', kw: 'ヤクザ 極道 任侠 姐さん 着物 和風 セクシー 大人 女性', skin: 'light', hair: '#111827', back: 'bun', front: 'side', clothes: 'kimono', clothColor: '#7F1D1D', eyes: 'lash', brow: 'thin', mouth: 'lips', lip: '#B91C1C', acc: ['kanzashi', 'mole'], iris: '#1F2937', bg: '#FFE4E6' }
];

fs.mkdirSync(OUT, { recursive: true });
CHARACTERS.forEach(c => fs.writeFileSync(path.join(OUT, c.id + '.svg'), avatar(c)));
const list = CHARACTERS.map(c => ({ file: 'avatars/' + c.id + '.svg', name: c.name, kw: c.kw }));
// tools/import-avatar-images.js で取り込んだ画像のキャラクター（先頭に並べる）
let images = [];
try { images = JSON.parse(fs.readFileSync(path.join(OUT, 'images.json'), 'utf8')); } catch (e) { /* なければ無し */ }
images.filter(it => it && /^avatars\/[\w-]+\.png$/.test(it.file) && fs.existsSync(path.join(OUT, path.basename(it.file))))
  .reverse().forEach(it => list.unshift({ file: it.file, name: String(it.name || ''), kw: String(it.kw || '') }));
fs.writeFileSync(path.join(OUT, 'index.js'),
  '/* キャラクターアイコンの一覧（tools/build-avatars.js で作る） */\nwindow.MYLAUNCHER_AVATARS = ' + JSON.stringify(list, null, 1) + ';\n');
console.log(CHARACTERS.length + ' avatars + ' + (list.length - CHARACTERS.length) + ' images -> avatars/index.js');
