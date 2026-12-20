// 説明書（Markdown）を、画像を中に埋め込んだ 1 つの HTML ファイルにする。
// 使い方: node tools/build-manual.js
// 入力: 사용설명서/*.md  出力: 사용설명서/*.html（同じ名前）
// 外部のライブラリは使わない（説明書で使っている Markdown の書き方だけに対応）。
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '사용설명서');
// タブのアイコン（icons/launcher.svg を data URL で入れる）
const FAVICON = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(__dirname, '..', 'icons', 'launcher.svg')).toString('base64');
const BOOKS = [
  { md: '마이런처 사용설명서.md', lang: 'ko', toc: '목차', tocLabel: '목차', top: '맨 위로' },
  { md: 'マイランチャー取扱説明書.md', lang: 'ja', toc: '目次', tocLabel: '目次', top: 'ページの先頭へ' }
];

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// GitHub と同じ形の見出しの id（記号を消し、空白を - にする）
function slug(text) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replace(/ /g, '-');
}
function imageData(src) {
  const file = path.join(DIR, src);
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === 'jpg' ? 'jpeg' : ext;
  return 'data:image/' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
}

function inline(s) {
  // コードを先に取り出して、中の記号を変換しないようにする
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push('<code>' + esc(c) + '</code>'); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) =>
    '<figure><img src="' + imageData(src.replace(/&amp;/g, '&')) + '" alt="' + alt + '" loading="lazy"><figcaption>' + alt + '</figcaption></figure>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => '<a href="' + href + '">' + t + '</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[+i]);
  return s;
}

function convert(md, book) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const toc = [];
  let title = '';
  let i = 0;
  let skipToc = false;
  let para = [];
  const flushPara = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };

  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (skipToc) {   // Markdown の目次は横のメニューに置き換えるので出さない
      if (/^## /.test(line)) skipToc = false; else { i++; continue; }
    }
    if (!line.trim()) { flushPara(); i++; continue; }
    if ((m = /^(#{1,4}) (.*)$/.exec(line))) {
      flushPara();
      const level = m[1].length, text = m[2];
      if (level === 1) { title = text; out.push('<h1>' + inline(text) + '</h1>'); i++; continue; }
      if (level === 2 && text.trim() === book.toc) { skipToc = true; i++; continue; }
      const id = slug(text);
      if (level === 2) toc.push({ id, text });
      out.push('<h' + level + ' id="' + esc(id) + '">' + inline(text) + '</h' + level + '>');
      i++; continue;
    }
    if (/^---+$/.test(line.trim())) { flushPara(); i++; continue; }   // 区切り線は章の区切りの見た目で代用する
    if (/^> /.test(line)) {
      flushPara();
      const buf = [];
      while (i < lines.length && /^> ?/.test(lines[i])) { buf.push(lines[i].replace(/^> ?/, '')); i++; }
      out.push('<div class="note">' + inline(buf.join(' ')) + '</div>');
      continue;
    }
    if (/^\|/.test(line)) {
      flushPara();
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      let html = '<div class="table"><table><thead><tr>' + cells(rows[0]).map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>';
      rows.slice(2).forEach(r => { html += '<tr>' + cells(r).map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>'; });
      out.push(html + '</tbody></table></div>');
      continue;
    }
    if (/^```/.test(line)) {
      flushPara();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>');
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(line)) {
      flushPara();
      // 字下げの深さで入れ子にする
      const items = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.) /.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const l = lines[i];
        const mm = /^(\s*)([-*]|\d+\.) (.*)$/.exec(l);
        if (mm) items.push({ depth: Math.floor(mm[1].length / 2), ordered: /\d/.test(mm[2]), text: mm[3] });
        else items[items.length - 1].text += ' ' + l.trim();
        i++;
      }
      // 字下げは 2 か 3 文字なので、出てきた深さを順番に 0,1,2 に詰める
      const depths = [...new Set(items.map(x => x.depth))].sort((a, b) => a - b);
      items.forEach(x => { x.depth = depths.indexOf(x.depth); });
      let html = '';
      const stack = [];
      items.forEach(it => {
        while (stack.length > it.depth + 1) html += '</li></' + stack.pop() + '>';
        if (stack.length === it.depth + 1) html += '</li>';
        while (stack.length < it.depth + 1) { const tag = it.ordered ? 'ol' : 'ul'; html += '<' + tag + '>'; stack.push(tag); }
        html += '<li>' + inline(it.text);
      });
      while (stack.length) html += '</li></' + stack.pop() + '>';
      out.push(html);
      continue;
    }
    para.push(line.trim());
    i++;
  }
  flushPara();
  return { title, body: out.join('\n'), toc };
}

const CSS = `
:root{--bg:#F0FDFA;--card:#fff;--muted:#E8F1F4;--line:#CDEFEA;--fg:#134E4A;--soft:#475569;--primary:#0F766E;--primary-soft:#CCFBF1;--accent:#C2410C;
--font:"Segoe UI","Malgun Gothic","Yu Gothic UI","Meiryo",system-ui,sans-serif}
html[lang=ja]{--font:"Segoe UI","Yu Gothic UI","Yu Gothic","Meiryo",system-ui,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#0F172A;--card:#111827;--muted:#1E293B;--line:#263244;--fg:#F8FAFC;--soft:#CBD5E1;--primary:#2DD4BF;--primary-soft:#134E4A;--accent:#FB923C}}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--font);font-size:15.5px;line-height:1.75}
.wrap{display:grid;grid-template-columns:250px minmax(0,1fr);gap:28px;max-width:1180px;margin:0 auto;padding:28px 24px 80px}
nav{position:sticky;top:20px;align-self:start;max-height:calc(100vh - 40px);overflow-y:auto;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 12px}
nav .nav-title{font-size:12px;font-weight:700;letter-spacing:.5px;color:var(--soft);margin:0 8px 8px}
nav a{display:block;padding:6px 10px;border-radius:8px;color:var(--fg);text-decoration:none;font-size:14px;line-height:1.45}
nav a:hover{background:var(--muted)}
nav a.active{background:var(--primary-soft);font-weight:600}
main{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:36px 44px}
h1{font-size:30px;margin:0 0 12px;color:var(--primary)}
h2{font-size:22px;margin:48px 0 14px;padding-top:18px;border-top:2px solid var(--line)}
h3{font-size:17.5px;margin:30px 0 8px}
h4{font-size:15.5px;margin:22px 0 6px}
p{margin:10px 0}
a{color:var(--primary)}
code{font-family:Consolas,"Cascadia Mono",monospace;font-size:.88em;background:var(--muted);padding:1px 6px;border-radius:5px}
pre{background:var(--muted);padding:14px 16px;border-radius:10px;overflow-x:auto}
pre code{background:none;padding:0}
ul,ol{padding-left:24px;margin:8px 0}
li{margin:3px 0}
strong{font-weight:700}
.note{margin:14px 0;padding:12px 16px;border-left:4px solid var(--accent);background:color-mix(in srgb,var(--accent) 9%,var(--card));border-radius:0 10px 10px 0}
.table{overflow-x:auto;margin:12px 0}
table{border-collapse:collapse;width:100%;font-size:14.5px}
th,td{border:1px solid var(--line);padding:8px 12px;text-align:left;vertical-align:top}
th{background:var(--muted);font-weight:700}
figure{margin:16px 0 20px}
figure img{max-width:100%;height:auto;border:1px solid var(--line);border-radius:12px;box-shadow:0 4px 18px rgba(15,118,110,.10);cursor:zoom-in;display:block}
figcaption{font-size:13px;color:var(--soft);margin-top:6px}
.top{position:fixed;right:22px;bottom:22px;background:var(--primary);color:#fff;border-radius:999px;padding:8px 14px;font-size:13px;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.15)}
@media (prefers-color-scheme:dark){.top{color:#042F2E}}
.zoom{position:fixed;inset:0;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out;z-index:10}
.zoom img{max-width:100%;max-height:100%;border-radius:10px;background:#fff}
@media (max-width:900px){.wrap{grid-template-columns:1fr;padding:12px}nav{position:static;max-height:none}main{padding:22px 18px}}
@media print{nav,.top{display:none}.wrap{display:block;padding:0}main{border:0;padding:0}h2{break-before:page}figure img{box-shadow:none}}
`;

// 拡張機能の中で開くと、ページの中に書いたスクリプトは CSP で止められるので、manual.js も別に書き出して読み込む。
// ファイル 1 つだけで配ったときは、中に書いたほうが動く（二重に動かないよう印を付ける）。
const SCRIPT = `
(function(){
  if (window.__manualReady) return;
  window.__manualReady = true;
  var links=[].slice.call(document.querySelectorAll('nav a'));
  var heads=links.map(function(a){return document.getElementById(decodeURIComponent(a.hash.slice(1)));});
  function mark(){var y=window.scrollY+80,cur=0;heads.forEach(function(h,i){if(h&&h.offsetTop<=y)cur=i;});links.forEach(function(a,i){a.classList.toggle('active',i===cur);});}
  window.addEventListener('scroll',mark,{passive:true});mark();
  document.addEventListener('click',function(e){
    var img=e.target.closest('figure img');
    if(img){var z=document.createElement('div');z.className='zoom';var c=img.cloneNode();z.appendChild(c);z.onclick=function(){z.remove();};document.body.appendChild(z);return;}
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){var z=document.querySelector('.zoom');if(z)z.remove();}});
})();
`;

fs.writeFileSync(path.join(DIR, 'manual.js'), '/* tools/build-manual.js が作る（説明書の目次の強調と、画像の拡大） */' + SCRIPT);

BOOKS.forEach(book => {
  const md = fs.readFileSync(path.join(DIR, book.md), 'utf8');
  const r = convert(md, book);
  const nav = r.toc.map(t => '<a href="#' + esc(t.id) + '">' + inline(t.text) + '</a>').join('\n');
  const html = '<!DOCTYPE html>\n<html lang="' + book.lang + '">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(r.title) + '</title>\n<link rel="icon" href="' + FAVICON + '">\n<style>' + CSS + '</style>\n</head>\n<body id="top">\n<div class="wrap">\n<nav aria-label="' + book.tocLabel + '"><div class="nav-title">' + book.tocLabel + '</div>\n' + nav + '\n</nav>\n<main>\n' + r.body + '\n</main>\n</div>\n<a class="top" href="#top">↑ ' + book.top + '</a>\n<script>' + SCRIPT + '</script>\n<script src="manual.js"></script>\n</body>\n</html>\n';
  const out = path.join(DIR, book.md.replace(/\.md$/, '.html'));
  fs.writeFileSync(out, html);
  // 本文のリンク先の見出しがあるか確かめる
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  const broken = [...html.matchAll(/href="#([^"]+)"/g)].map(m => m[1]).filter(h => h !== 'top' && !ids.has(h));
  console.log(path.basename(out), Math.round(html.length / 1024) + ' KB', 'sections:', r.toc.length, broken.length ? 'BROKEN LINKS: ' + broken.join(', ') : 'links OK');
});
