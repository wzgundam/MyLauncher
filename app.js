/* マイランチャー  app.js
 * 全体を 1 つの即時関数で囲む。$ は自前の querySelector、jQuery は window.jQuery で参照する。
 * 利用者が入力した文字は必ず textContent で表示し、innerHTML には入れない。
 */
(function () {
  'use strict';

  var jq = window.jQuery;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var KEY = 'myLauncher.v1';
  var BG_KEY = 'myLauncher.bgImage';
  var FAV_KEY = 'myLauncher.favCache';

  var TOKEN = (typeof window.LAUNCHER_HELPER_TOKEN === 'string' && /^[0-9a-f]{32}$/.test(window.LAUNCHER_HELPER_TOKEN))
    ? window.LAUNCHER_HELPER_TOKEN : '';
  var HAS_TABS_API = !!(window.chrome && chrome.tabs && chrome.tabs.create);

  /* ===================================================================
   * 画面の言語（日本語 / 한국어）
   * 画面の文字は日本語で書き、T() で i18n.js の訳に置き換える。訳がなければ日本語のまま。
   * 言語は localStorage の myLauncher.lang（なければブラウザーの言語）。切り替えたら読み直す。
   * =================================================================== */
  var LANG_KEY = 'myLauncher.lang';
  var LANG = (function () {
    try {
      var v = localStorage.getItem(LANG_KEY);
      if (v === 'ja' || v === 'ko') return v;
    } catch (e) { /* 読めなければ既定 */ }
    return /^ko\b/i.test(navigator.language || '') ? 'ko' : 'ja';
  })();
  var I18N = (window.MYLAUNCHER_I18N && window.MYLAUNCHER_I18N[LANG]) || null;
  function T(s) {
    return I18N && Object.prototype.hasOwnProperty.call(I18N, s) ? I18N[s] : s;
  }
  // index.html に書いてある文字（文字と placeholder / title / aria-label）を訳す
  function translatePage() {
    document.documentElement.lang = LANG;
    if (!I18N) return;
    document.title = T(document.title);
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      var raw = n.nodeValue, key = raw.trim();
      if (!key) return;
      var tr = T(key);
      if (tr !== key) n.nodeValue = raw.replace(key, tr);
    });
    ['placeholder', 'title', 'aria-label'].forEach(function (a) {
      $$('[' + a + ']').forEach(function (e) { e.setAttribute(a, T(e.getAttribute(a))); });
    });
  }
  // カレンダー（bootstrap-datepicker）の韓国語
  if (window.jQuery && jQuery.fn.datepicker && !jQuery.fn.datepicker.dates.ko) {
    jQuery.fn.datepicker.dates.ko = {
      days: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
      daysShort: ['일', '월', '화', '수', '목', '금', '토'],
      daysMin: ['일', '월', '화', '수', '목', '금', '토'],
      months: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
      monthsShort: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
      today: '오늘', clear: '지우기', weekStart: 0, format: 'yyyy-mm-dd', titleFormat: 'yyyy년 MM'
    };
  }

  /* ===================================================================
   * 小さな道具
   * =================================================================== */
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function okId(v) { return typeof v === 'string' && /^[\w-]{1,40}$/.test(v); }
  function str(v, max) {
    if (typeof v !== 'string') return '';
    v = v.trim();
    return v.length > max ? v.slice(0, max) : v;
  }
  function clampInt(v, min, max, def) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return def;
    return Math.min(max, Math.max(min, n));
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function todayYmd() { return ymd(new Date()); }
  function daysUntil(due) {
    var a = new Date(due + 'T00:00:00');
    var t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((a - t) / 86400000);
  }

  // DOM を組み立てる（文字は必ず textContent で入れる）
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'style') e.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { e.dataset[d] = v[d]; });
        else if (v === true) e.setAttribute(k, '');
        else e.setAttribute(k, v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  /* ===================================================================
   * SVG アイコン（Lucide と同じ 24px・線 2px の形）
   * =================================================================== */
  var ICONS = {
    settings: [['path', { d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
    'list-checks': [['path', { d: 'm3 17 2 2 4-4' }], ['path', { d: 'm3 7 2 2 4-4' }], ['path', { d: 'M13 6h8' }], ['path', { d: 'M13 12h8' }], ['path', { d: 'M13 18h8' }]],
    pencil: [['path', { d: 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z' }], ['path', { d: 'm15 5 4 4' }]],
    trash: [['path', { d: 'M3 6h18' }], ['path', { d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' }], ['path', { d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' }]],
    plus: [['path', { d: 'M5 12h14' }], ['path', { d: 'M12 5v14' }]],
    x: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
    search: [['circle', { cx: 11, cy: 11, r: 8 }], ['path', { d: 'm21 21-4.3-4.3' }]],
    folder: [['path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' }]],
    file: [['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }], ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }]],
    'file-text': [['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }], ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }], ['path', { d: 'M16 13H8' }], ['path', { d: 'M16 17H8' }], ['path', { d: 'M10 9H8' }]],
    calendar: [['rect', { x: 3, y: 4, width: 18, height: 18, rx: 2 }], ['path', { d: 'M16 2v4' }], ['path', { d: 'M8 2v4' }], ['path', { d: 'M3 10h18' }]],
    alarm: [['circle', { cx: 12, cy: 13, r: 8 }], ['path', { d: 'M12 9v4l2 2' }], ['path', { d: 'M5 3 2 6' }], ['path', { d: 'm22 6-3-3' }]],
    note: [['path', { d: 'M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z' }], ['path', { d: 'M15 3v6h6' }]],
    grip: [['circle', { cx: 9, cy: 5, r: 1 }], ['circle', { cx: 9, cy: 12, r: 1 }], ['circle', { cx: 9, cy: 19, r: 1 }], ['circle', { cx: 15, cy: 5, r: 1 }], ['circle', { cx: 15, cy: 12, r: 1 }], ['circle', { cx: 15, cy: 19, r: 1 }]],
    'chevron-up': [['path', { d: 'm18 15-6-6-6 6' }]],
    'chevron-left': [['path', { d: 'm15 18-6-6 6-6' }]],
    'chevron-right': [['path', { d: 'm9 18 6-6-6-6' }]],
    repeat: [['path', { d: 'm17 2 4 4-4 4' }], ['path', { d: 'M3 11v-1a4 4 0 0 1 4-4h14' }], ['path', { d: 'm7 22-4-4 4-4' }], ['path', { d: 'M21 13v1a4 4 0 0 1-4 4H3' }]],
    history: [['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }], ['path', { d: 'M3 3v5h5' }], ['path', { d: 'M12 7v5l4 2' }]],
    'folder-out': [['path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' }], ['path', { d: 'M12 10v6' }], ['path', { d: 'm9 13 3-3 3 3' }]],
    'folder-plus': [['path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' }], ['path', { d: 'M12 10v6' }], ['path', { d: 'M9 13h6' }]],
    image: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['circle', { cx: 9, cy: 9, r: 2 }], ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }]],
    download: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['path', { d: 'm7 10 5 5 5-5' }], ['path', { d: 'M12 15V3' }]],
    upload: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['path', { d: 'm17 8-5-5-5 5' }], ['path', { d: 'M12 3v12' }]],
    external: [['path', { d: 'M15 3h6v6' }], ['path', { d: 'M10 14 21 3' }], ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }]],
    copy: [['rect', { x: 8, y: 8, width: 14, height: 14, rx: 2 }], ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }]],
    'arrow-right': [['path', { d: 'M5 12h14' }], ['path', { d: 'm12 5 7 7-7 7' }]],
    app: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 3 }], ['path', { d: 'M3 8h18' }], ['path', { d: 'M7 5.5h.01' }], ['path', { d: 'M10 5.5h.01' }]],
    star: [['polygon', { points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2', fill: 'currentColor' }]],
    sidebar: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M9 3v18' }]],
    bookmark: [['path', { d: 'm19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z' }]],
    'link-off': [['path', { d: 'M9 17H7A5 5 0 0 1 7 7' }], ['path', { d: 'M15 7h2a5 5 0 0 1 4 8' }], ['path', { d: 'M8 12h4' }], ['path', { d: 'm2 2 20 20' }]],
    postpone: [['path', { d: 'M12 6v6l2 1' }], ['path', { d: 'M20.5 13A8.5 8.5 0 1 1 18 6.5' }], ['path', { d: 'M21 3v5h-5' }]]
  };
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svgIcon(name, cls) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'svgi' + (cls ? ' ' + cls : ''));
    (ICONS[name] || []).forEach(function (part) {
      var e = document.createElementNS(SVG_NS, part[0]);
      Object.keys(part[1]).forEach(function (k) { e.setAttribute(k, part[1][k]); });
      svg.appendChild(e);
    });
    return svg;
  }
  // アイコン付きのボタン・リンク
  function iconBtn(cls, icon, label, attrs) {
    var a = { type: 'button', class: cls };
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    return el('button', a, [svgIcon(icon), label ? el('span', { text: label }) : null]);
  }

  var toastTimer = null;
  // action: { label, fn } を渡すと、ボタン付きのお知らせになる
  function toast(msg, ms, action) {
    var t = $('#toast');
    t.textContent = '';
    t.appendChild(el('span', { text: msg }));
    if (action) {
      t.appendChild(el('button', {
        type: 'button', class: 'toast-act', text: action.label,
        onclick: function () { hideToast(); action.fn(); }
      }));
    }
    undoAction = null;   // 新しいお知らせを出したら、前の「元に戻す」は終わり
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms || 3500);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    $('#toast').classList.add('hidden');
    undoAction = null;
  }

  /* 削除の取り消し: 消す前の pages / shortcuts / tasks を覚えておき、10 秒のあいだ戻せる。
   * そのあいだにほかの変更をしたら、戻すとその変更が消えてしまうので取り消しはできなくする。 */
  var undoAction = null;
  var commitSeq = 0;
  function snapshot() {
    return JSON.stringify({ pages: data.pages, folders: data.folders, shortcuts: data.shortcuts, tasks: data.tasks, ddays: data.ddays });
  }
  function offerUndo(msg, snap) {
    var act = { snap: snap, seq: commitSeq };
    toast(msg, 10000, { label: T('元に戻す（Ctrl+Z）'), fn: function () { undoAction = act; runUndo(); } });
    undoAction = act;
  }
  function runUndo() {
    var a = undoAction;
    undoAction = null;
    if (!a || a.seq !== commitSeq) return;
    var o = JSON.parse(a.snap);
    data.pages = o.pages; data.folders = o.folders || []; data.shortcuts = o.shortcuts; data.tasks = o.tasks; data.ddays = o.ddays || [];
    commit();
    toast(T('元に戻しました。'));
  }

  function b64urlEncode(s) {
    var bytes = new TextEncoder().encode(s);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64Decode(s) {
    try {
      var bin = atob(s);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) { return ''; }
  }

  /* ===================================================================
   * URL・パスの扱い
   * =================================================================== */
  function isLocal(t) { return /^[a-zA-Z]:\\/.test(t) || /^\\\\[^\\]/.test(t); }
  // ブラウザーの中の画面（chrome://extensions など）
  function isBrowserPage(t) { return /^(chrome|edge|about):/i.test(t); }
  var IS_EDGE = /\bEdg\//.test(navigator.userAgent);

  // 入力を保存用の形に整える。使えない・危険な形式は null。
  function normalizeTarget(v) {
    if (typeof v !== 'string') return null;
    var s = v.trim().replace(/^"(.*)"$/, '$1').trim();
    if (!s || /[\u0000-\u001f]/.test(s)) return null;

    if (/^[a-zA-Z]:[\\/]?$/.test(s)) return s[0].toUpperCase() + ':\\';
    if (/^[a-zA-Z]:[\\/]/.test(s)) return s[0].toUpperCase() + s.slice(1).replace(/\//g, '\\');
    if (/^\\\\[^\\/]+[\\/][^\\/]/.test(s)) return s.replace(/\//g, '\\');

    if (/^file:/i.test(s)) {
      try {
        var u = new URL(s);
        var p = decodeURIComponent(u.pathname);
        if (u.host) return ('\\\\' + u.host + p).replace(/\//g, '\\');
        p = p.replace(/^\//, '');
        if (/^[a-zA-Z]:/.test(p)) return normalizeTarget(p);
      } catch (e) { /* 使えない */ }
      return null;
    }

    var m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);
    if (m && !/^[^:/]+:\d+(\/|$)/.test(s)) {
      var scheme = m[1].toLowerCase();
      if (scheme === 'http' || scheme === 'https' || scheme === 'ftp') {
        try { return new URL(s).href; } catch (e) { return null; }
      }
      if (scheme === 'mailto') return s;
      // ブラウザーの中の画面。chrome:// と edge:// は「名前:// 英数字」の形だけ、about: は about:blank などだけ
      if ((scheme === 'chrome' || scheme === 'edge') && /^[a-z]+:\/\/[a-z0-9-]+(\/[\w\-.\/?=&#%]*)?$/i.test(s)) return scheme + s.slice(scheme.length);
      if (scheme === 'about' && /^about:[a-z-]+$/i.test(s)) return s.toLowerCase();
      return null; // javascript: data: vbscript: などは登録させない
    }

    if (/\s/.test(s)) return null;
    if (/^(localhost|[\w-]+(\.[\w-]+)+|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#].*)?$/i.test(s)) {
      try { return new URL('https://' + s).href; } catch (e) { return null; }
    }
    return null;
  }

  function toFileUrl(p) {
    var segs;
    if (/^\\\\/.test(p)) {
      segs = p.slice(2).split('\\');
      return 'file://' + segs[0] + '/' + segs.slice(1).map(encodeURIComponent).join('/');
    }
    segs = p.split('\\');
    return 'file:///' + segs[0] + '/' + segs.slice(1).map(encodeURIComponent).join('/');
  }

  function leafName(p) {
    var parts = p.split('\\').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : p;
  }

  function fileKind(p) {
    if (/^[a-zA-Z]:\\?$/.test(p) || /\\$/.test(p)) return 'folder';
    if (/^\\\\[^\\]+\\[^\\]+\\?$/.test(p)) return 'folder';
    var m = /\.([A-Za-z0-9]{1,5})$/.exec(leafName(p));
    if (!m) return 'folder';
    var e = m[1].toLowerCase();
    if (['xls', 'xlsx', 'xlsm', 'xlsb', 'csv'].indexOf(e) >= 0) return 'excel';
    if (['doc', 'docx', 'docm', 'rtf'].indexOf(e) >= 0) return 'word';
    if (['ppt', 'pptx', 'pptm'].indexOf(e) >= 0) return 'ppt';
    if (e === 'pdf') return 'pdf';
    if (['exe', 'lnk', 'bat', 'cmd', 'msc'].indexOf(e) >= 0) return 'app';
    return 'file';
  }

  function defaultName(target) {
    if (isLocal(target)) {
      if (/^[a-zA-Z]:\\$/.test(target)) return target[0] + T(' ドライブ');
      var leaf = leafName(target);
      return fileKind(target) === 'folder' ? leaf : leaf.replace(/\.[A-Za-z0-9]{1,5}$/, '');
    }
    if (/^mailto:/i.test(target)) return target.slice(7);
    if (isBrowserPage(target)) {
      var bm = /^(chrome|edge):\/\/([a-z0-9-]+)/i.exec(target);
      if (!bm) return target;
      var label = { extensions: T('拡張機能'), settings: T('設定'), history: T('履歴'), downloads: T('ダウンロード'), bookmarks: T('ブックマーク'), flags: 'Flags', 'password-manager': T('パスワード') }[bm[2].toLowerCase()];
      return (bm[1].toLowerCase() === 'edge' ? 'Edge ' : 'Chrome ') + (label || bm[2]);
    }
    var g = googleProduct(target);
    if (g) return g;
    try { return new URL(target).hostname.replace(/^www\./, ''); } catch (e) { return target; }
  }

  /* ===================================================================
   * データ
   * =================================================================== */
  // Web 検索のエンジン（検索欄の先頭に「n 」のように頭文字と空白を付けると、そのエンジンで探す）
  var ENGINES = {
    google: { name: 'Google', key: 'g', url: 'https://www.google.com/search?q=' },
    naver: { name: 'NAVER', key: 'n', url: 'https://search.naver.com/search.naver?query=' },
    youtube: { name: 'YouTube', key: 'y', url: 'https://www.youtube.com/results?search_query=' },
    bing: { name: 'Bing', key: 'b', url: 'https://www.bing.com/search?q=' },
    duckduckgo: { name: 'DuckDuckGo', key: 'd', url: 'https://duckduckgo.com/?q=' }
  };

  function defaultSettings() {
    return {
      newTab: false, sameTab: true, showTasks: true, useHelper: true,   // アイコンは今の画面で開く（設定で新しいタブにできる）
      openV: 2,             // 開き方の初期値を「今の画面」に変えた版（これがない前のデータは今の画面に直す）
      quickMax: 10,         // 上の列に出す数（5 / 10 / 15 / 20）
      iconSize: 56, labelSize: 12, cols: 0, perPage: 0, gcal: true, bg: { type: 'none', id: '' },
      notify: true, notifyHour: 9,
      theme: 'auto',        // auto | light | dark
      quick: 'recent',      // 上の「最近使った」の列: off | recent | frequent
      pageMode: 'scroll',   // scroll（全ページを縦に並べる）| tabs（1 ページずつ）
      pagesNav: 'auto',     // 左のページ一覧: auto（ページが 2 つ以上のときだけ）| show | hide
      engine: 'google',     // Web 検索: google | naver | youtube | bing | duckduckgo
      autoBackup: 'off',    // 自動バックアップ: off | daily | weekly
      backupLast: 0,        // 最後に自動バックアップした時刻
      backupIds: []         // 自動バックアップのダウンロードの id（古いものから消す）
    };
  }

  function initialData() {
    var pid = uid();
    return normalize({
      pages: [{ id: pid, name: T('よく使う') }],
      shortcuts: [
        { name: 'Google', target: 'https://www.google.com/', page: pid },
        { name: 'YouTube', target: 'https://www.youtube.com/', page: pid },
        { name: T('C ドライブ'), target: 'C:\\', page: pid }
      ],
      tasks: [],
      settings: defaultSettings()
    });
  }

  function okIconImg(v) {
    if (typeof v !== 'string' || !v) return '';
    if (/^data:image\/(png|jpeg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 400000) return v;
    if (/^[\w\-./]+\.(png|jpe?g|gif|svg|ico|webp)$/i.test(v) && v.indexOf('..') < 0 && v[0] !== '/') return v;
    return '';
  }

  // Bootstrap Icons のアイコン { n: 名前, p: [path の d（evenodd は先頭に !）] }
  function okIconSvg(v) {
    if (!v || typeof v !== 'object' || typeof v.n !== 'string' || !/^[a-z0-9-]{1,60}$/.test(v.n)) return null;
    if (!Array.isArray(v.p) || !v.p.length || v.p.length > 16) return null;
    var total = 0;
    for (var i = 0; i < v.p.length; i++) {
      var d = v.p[i];
      if (typeof d !== 'string' || !/^!?[MmLlHhVvCcSsQqTtAaZz0-9.,\s+\-e]+$/.test(d)) return null;
      total += d.length;
    }
    return total > 20000 ? null : { n: v.n, p: v.p.slice() };
  }

  // 読み込むときは必ずここを通す。足りない項目は初期値で補う。
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') raw = {};
    var d = { pages: [], folders: [], shortcuts: [], tasks: [], ddays: [], appLogos: [], settings: {} };
    var used = {};

    // アイコンのフォルダー { id, name }。中身はショートカットの folder で決まる
    (Array.isArray(raw.folders) ? raw.folders : []).forEach(function (f) {
      if (!f || typeof f !== 'object' || !okId(f.id) || used[f.id]) return;
      used[f.id] = true;
      d.folders.push({ id: f.id, name: str(f.name, 60) || T('フォルダー') });
    });
    function folderExists(id) { return d.folders.some(function (f) { return f.id === id; }); }

    (Array.isArray(raw.pages) ? raw.pages : []).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      var id = okId(p.id) && !used[p.id] ? p.id : uid();
      used[id] = true;
      var pg = { id: id, name: str(p.name, 60) || T('ページ') };
      var pbg = okBg(p.bg);
      if (pbg) pg.bg = pbg;   // ないときは全体の背景を使う
      d.pages.push(pg);
    });
    function pageByName(name) {
      for (var i = 0; i < d.pages.length; i++) if (d.pages[i].name === name) return d.pages[i].id;
      var np = { id: uid(), name: name };
      d.pages.push(np);
      return np.id;
    }
    function pageExists(id) { return d.pages.some(function (p) { return p.id === id; }); }

    var hotkeys = {};
    (Array.isArray(raw.shortcuts) ? raw.shortcuts : []).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var target = normalizeTarget(typeof s.target === 'string' ? s.target.slice(0, 2000) : '');
      if (!target) return;
      var id = okId(s.id) && !used[s.id] ? s.id : uid();
      used[id] = true;
      var page = null;
      if (typeof s.page === 'string' && pageExists(s.page)) page = s.page;
      else if (typeof s.group === 'string' && s.group.trim()) page = pageByName(str(s.group, 60)); // 古い形式
      var hk = typeof s.hotkey === 'string' && /^((Ctrl|Alt|Shift)\+){0,3}[^+\s]{1,12}$/.test(s.hotkey) ? s.hotkey : '';
      if (hk && hotkeys[hk]) hk = '';
      if (hk) hotkeys[hk] = true;
      d.shortcuts.push({
        id: id,
        name: str(s.name, 100) || defaultName(target),
        target: target,
        page: page,
        iconText: str(s.iconText, 8),
        iconImg: okIconImg(s.iconImg),
        iconSvg: okIconSvg(s.iconSvg),
        color: typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color.toLowerCase() : '',
        hotkey: hk,
        folder: typeof s.folder === 'string' && folderExists(s.folder) ? s.folder : '',
        uses: clampInt(s.uses, 0, 1e9, 0),                                         // 開いた回数
        last: typeof s.last === 'number' && isFinite(s.last) && s.last > 0 ? s.last : 0  // 最後に開いた時刻
      });
    });

    if (!d.pages.length) d.pages.push({ id: uid(), name: T('ページ1') });
    d.shortcuts.forEach(function (s) { if (!s.page || !pageExists(s.page)) s.page = d.pages[0].id; });

    (Array.isArray(raw.tasks) ? raw.tasks : []).forEach(function (t) {
      if (!t || typeof t !== 'object') return;
      var text = str(t.text, 300);
      if (!text) return;
      var id = okId(t.id) && !used[t.id] ? t.id : uid();
      used[id] = true;
      d.tasks.push({
        id: id,
        text: text,
        done: t.done === true,
        due: typeof t.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : '',
        priority: clampInt(t.priority, 0, 2, 1),
        created: typeof t.created === 'number' && isFinite(t.created) ? t.created : Date.now(),
        memo: typeof t.memo === 'string' ? t.memo.slice(0, 5000) : '',
        repeat: REPEATS.indexOf(t.repeat) > 0 ? t.repeat : '',  // 繰り返し
        order: typeof t.order === 'number' && isFinite(t.order) ? t.order : null   // 締切日なしのタスクの並び順
      });
    });
    tidyFolders(d);
    // 並び順のないタスクには、今までの並び（重要度の高い順 → 古い順）で番号を付ける
    var maxOrder = d.tasks.reduce(function (m, t) { return t.order !== null && t.order > m ? t.order : m; }, -1);
    d.tasks.filter(function (t) { return t.order === null; })
      .sort(function (a, b) { return b.priority - a.priority || a.created - b.created; })
      .forEach(function (t) { t.order = ++maxOrder; });
    // この PC のアプリから取り出したロゴ { exe: ファイル名（小文字）, name, img }。「ブランド」に出し、同じアプリを登録したら自動で使う
    (Array.isArray(raw.appLogos) ? raw.appLogos : []).slice(0, 100).forEach(function (a) {
      if (!a || typeof a !== 'object' || typeof a.exe !== 'string') return;
      var exe = a.exe.toLowerCase().slice(0, 100);
      var img = okIconImg(a.img);
      if (!/^[^\\/:*?"<>|]+\.(exe|lnk)$/.test(exe) || !img || d.appLogos.some(function (x) { return x.exe === exe; })) return;
      d.appLogos.push({ exe: exe, name: str(a.name, 100) || exe.replace(/\.(exe|lnk)$/, ''), img: img });
    });
    // D-day（{ id, name, date }。上の時計の横に出す）
    (Array.isArray(raw.ddays) ? raw.ddays : []).slice(0, 20).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var name = str(x.name, 30);
      if (!name || typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return;
      var id = okId(x.id) && !used[x.id] ? x.id : uid();
      used[id] = true;
      d.ddays.push({ id: id, name: name, date: x.date });
    });

    var rs = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    var def = defaultSettings();
    var st = d.settings;
    st.newTab = typeof rs.newTab === 'boolean' ? rs.newTab : (typeof rs.sameTab === 'boolean' ? !rs.sameTab : def.newTab);
    // 前の版の初期値（新しいタブ）のままのデータは、新しい初期値（今の画面で開く）にそろえる
    if (rs.openV !== 2) st.newTab = false;
    st.openV = 2;
    st.sameTab = !st.newTab;
    st.quickMax = [5, 10, 15, 20].indexOf(rs.quickMax) >= 0 ? rs.quickMax : def.quickMax;
    st.showTasks = typeof rs.showTasks === 'boolean' ? rs.showTasks : def.showTasks;
    st.pagesNav = ['auto', 'show', 'hide'].indexOf(rs.pagesNav) >= 0 ? rs.pagesNav : def.pagesNav;
    st.useHelper = typeof rs.useHelper === 'boolean' ? rs.useHelper : def.useHelper;
    st.iconSize = clampInt(rs.iconSize, 36, 96, def.iconSize);
    st.labelSize = clampInt(rs.labelSize, 10, 20, def.labelSize);
    var cols = clampInt(rs.cols, 0, 12, 0);
    st.cols = cols === 0 || cols >= 4 ? cols : 4;
    st.perPage = clampInt(rs.perPage, 0, 200, 0);
    st.gcal = typeof rs.gcal === 'boolean' ? rs.gcal : def.gcal;
    st.notify = typeof rs.notify === 'boolean' ? rs.notify : def.notify;
    st.notifyHour = clampInt(rs.notifyHour, 0, 23, def.notifyHour);
    st.theme = ['auto', 'light', 'dark'].indexOf(rs.theme) >= 0 ? rs.theme : def.theme;
    st.quick = ['off', 'recent', 'frequent'].indexOf(rs.quick) >= 0 ? rs.quick : def.quick;
    st.pageMode = ['scroll', 'tabs'].indexOf(rs.pageMode) >= 0 ? rs.pageMode : def.pageMode;
    st.engine = Object.prototype.hasOwnProperty.call(ENGINES, rs.engine) ? rs.engine : def.engine;
    st.autoBackup = ['off', 'daily', 'weekly'].indexOf(rs.autoBackup) >= 0 ? rs.autoBackup : def.autoBackup;
    st.backupLast = typeof rs.backupLast === 'number' && isFinite(rs.backupLast) ? rs.backupLast : 0;
    st.backupIds = Array.isArray(rs.backupIds) ? rs.backupIds.filter(function (x) { return typeof x === 'number' && x > 0 && x % 1 === 0; }).slice(-20) : [];
    st.bg = okBg(rs.bg) || { type: 'none', id: '' };
    return d;
  }

  // 背景 { type: none | preset | image, id }。image の id は IndexedDB の鍵（'' は古い形式の localStorage の画像）
  function okBg(b) {
    if (!b || typeof b !== 'object') return null;
    if (b.type === 'none') return { type: 'none', id: '' };
    if (b.type === 'preset' && BG_PRESETS.some(function (p) { return p.id === b.id; })) return { type: 'preset', id: b.id };
    if (b.type === 'image' && (!b.id || okBgId(b.id))) return { type: 'image', id: b.id || '' };
    if (b.type === 'color' && typeof b.id === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.id)) return { type: 'color', id: b.id.toLowerCase() };
    return null;
  }
  // 明るい色なら true（文字を白にしない）
  function isLightColor(hex) {
    var n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62;
  }
  // 背景の色の見本（このほか「好きな色」で自由に選べる）
  var BG_COLORS = ['#fde2e4', '#fff1c1', '#d8f3dc', '#dbeafe', '#ede9fe', '#e2e8f0', '#0f766e', '#1e3a8a', '#7c2d12', '#334155'];
  function okBgId(v) { return typeof v === 'string' && /^bg-[A-Za-z0-9]{1,40}$/.test(v); }

  var BG_PRESETS = [
    { id: 'g1', css: 'linear-gradient(135deg,#667eea,#764ba2)' },
    { id: 'g2', css: 'linear-gradient(135deg,#2193b0,#6dd5ed)' },
    { id: 'g3', css: 'linear-gradient(135deg,#11998e,#38ef7d)' },
    { id: 'g4', css: 'linear-gradient(135deg,#f7971e,#ffd200)' },
    { id: 'g5', css: 'linear-gradient(135deg,#ff9a9e,#fecfef)' },
    { id: 'g6', css: 'linear-gradient(135deg,#0f2027,#2c5364)' },
    { id: 'g7', css: 'linear-gradient(135deg,#232526,#414345)' },
    { id: 's1', css: '#f5efe0' },
    { id: 's2', css: '#dfe7ef' },
    { id: 's3', css: '#1e2430' }
  ];

  /* 保存のしかた
   * ・ふだんのデータは localStorage（myLauncher.v1）に JSON で入れる。
   * ・アイコンの画像（data URL）は大きいので IndexedDB の icons に入れ、JSON には "idb:ic-xxxx" という鍵だけを書く。
   *   まだ IndexedDB に入っていない画像は、入るまでのあいだ JSON にそのまま書いておく（なくさないため）。
   * ・画面の中（data）では、アイコンの画像はいつも data URL のまま持つ。
   */
  var data;
  var iconKnown = {};    // IndexedDB に入っているアイコンの鍵
  var iconStoring = {};  // 書き込み中の鍵
  var iconMissing = {};  // 読めなかった画像（ショートカットの id -> "idb:鍵"）。保存のときに鍵を書き戻して、なくさない

  function iconKey(url) {
    var h = 0x811c9dc5;
    for (var i = 0; i < url.length; i++) { h ^= url.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'ic-' + h.toString(36) + '-' + url.length.toString(36);
  }

  function readRaw() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }

  // localStorage を読み、"idb:" の画像を IndexedDB から戻してから data を作る
  function load() {
    var raw = readRaw();
    var keys = [];
    if (raw && Array.isArray(raw.shortcuts)) {
      raw.shortcuts.forEach(function (s) {
        var m = s && typeof s.iconImg === 'string' && /^idb:(ic-[a-z0-9-]{1,40})$/.exec(s.iconImg);
        if (m && keys.indexOf(m[1]) < 0) keys.push(m[1]);
      });
    }
    if (raw && Array.isArray(raw.appLogos)) {
      raw.appLogos.forEach(function (a) {
        var m = a && typeof a.img === 'string' && /^idb:(ic-[a-z0-9-]{1,40})$/.exec(a.img);
        if (m && keys.indexOf(m[1]) < 0) keys.push(m[1]);
      });
    }
    var got = !keys.length ? Promise.resolve({}) : idbGetMany('icons', keys).catch(function () {
      return new Promise(function (r) { setTimeout(r, 400); }).then(function () { return idbGetMany('icons', keys); })
        .catch(function () { return {}; });
    });
    return got.then(function (map) {
      if (raw && Array.isArray(raw.shortcuts)) {
        raw.shortcuts.forEach(function (s) {
          var m = s && typeof s.iconImg === 'string' && /^idb:(ic-[a-z0-9-]{1,40})$/.exec(s.iconImg);
          if (!m) return;
          if (map[m[1]]) { s.iconImg = map[m[1]]; iconKnown[m[1]] = true; }
          else { if (typeof s.id === 'string') iconMissing[s.id] = s.iconImg; s.iconImg = ''; }   // 読めなければ自動のアイコンで表示
        });
      }
      if (raw && Array.isArray(raw.appLogos)) {
        raw.appLogos.forEach(function (a) {
          var m = a && typeof a.img === 'string' && /^idb:(ic-[a-z0-9-]{1,40})$/.exec(a.img);
          if (!m) return;
          if (map[m[1]]) { a.img = map[m[1]]; iconKnown[m[1]] = true; } else a.img = '';
        });
      }
      data = raw ? normalize(raw) : initialData();
    });
  }

  function save() {
    var pending = [];
    var out = {
      pages: data.pages, folders: data.folders, tasks: data.tasks, ddays: data.ddays, settings: data.settings,
      shortcuts: data.shortcuts.map(function (s) {
        if (!s.iconImg && !s.iconSvg && !s.iconText && iconMissing[s.id]) return Object.assign({}, s, { iconImg: iconMissing[s.id] });
        if (!/^data:/.test(s.iconImg || '')) return s;
        var k = iconKey(s.iconImg);
        if (iconKnown[k]) return Object.assign({}, s, { iconImg: 'idb:' + k });
        if (!iconStoring[k]) pending.push({ key: k, url: s.iconImg });
        return s;
      }),
      appLogos: data.appLogos.map(function (a) {
        if (!/^data:/.test(a.img)) return a;
        var k = iconKey(a.img);
        if (iconKnown[k]) return Object.assign({}, a, { img: 'idb:' + k });
        if (!iconStoring[k] && !pending.some(function (p) { return p.key === k; })) pending.push({ key: k, url: a.img });
        return a;
      })
    };
    var ok = true;
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch (e) { ok = false; }
    mirrorForBackground();
    if (pending.length) {
      pending.forEach(function (p) { iconStoring[p.key] = true; });
      idbTx('icons', 'readwrite', function (st) { pending.forEach(function (p) { st.put(p.url, p.key); }); })
        .then(function () {
          pending.forEach(function (p) { iconKnown[p.key] = true; delete iconStoring[p.key]; });
          save();   // 鍵だけの形で書き直す
        }, function () {
          pending.forEach(function (p) { delete iconStoring[p.key]; });
          if (!ok) toast(T('保存できませんでした（ブラウザの保存容量が足りません）。'));
        });
    } else if (!ok) {
      toast(T('保存できませんでした（ブラウザの保存容量が足りません）。'));
    }
    return ok;
  }

  // どのショートカットにも使われていないアイコン画像を IndexedDB から消す（起動のときだけ）
  function cleanupIcons() {
    var used = {};
    data.shortcuts.forEach(function (s) { if (/^data:/.test(s.iconImg || '')) used[iconKey(s.iconImg)] = true; });
    data.appLogos.forEach(function (a) { if (/^data:/.test(a.img)) used[iconKey(a.img)] = true; });
    var raw = readRaw();
    if (raw && Array.isArray(raw.shortcuts)) {
      raw.shortcuts.forEach(function (s) { var m = s && /^idb:(.+)$/.exec(s.iconImg || ''); if (m) used[m[1]] = true; });
    }
    if (raw && Array.isArray(raw.appLogos)) {
      raw.appLogos.forEach(function (a) { var m = a && /^idb:(.+)$/.exec(a.img || ''); if (m) used[m[1]] = true; });
    }
    idbTx('icons', 'readonly', function (st) { return st.getAllKeys(); }).then(function (keys) {
      var old = (keys || []).filter(function (k) { return !used[k] && !iconStoring[k]; });
      if (!old.length) return;
      return idbTx('icons', 'readwrite', function (st) { old.forEach(function (k) { st.delete(k); }); })
        .then(function () { old.forEach(function (k) { delete iconKnown[k]; }); });
    }).catch(function () { /* 消せなくても困らない */ });
  }

  // 裏で動く通知の部分（background.js）が読めるように、締切のあるタスクと通知の設定を写す
  var HAS_STORAGE_API = !!(window.chrome && chrome.storage && chrome.storage.local);
  function mirrorForBackground() {
    if (!HAS_STORAGE_API) return;
    try {
      chrome.storage.local.set({
        ml_tasks: data.tasks.filter(function (t) { return !t.done && t.due; })
          .map(function (t) { return { text: t.text, due: t.due }; }),
        ml_notify: { on: data.settings.notify, hour: data.settings.notifyHour },
        ml_lang: LANG
      });
    } catch (e) { /* 拡張機能でないときは何もしない */ }
  }

  /* フォルダー: data.folders = [{ id, name }]、中身はショートカットの folder に id を入れる。
   * ・中身は同じページにまとめて並べる（並び順は 1 つ目の中身の位置がフォルダーの位置）。
   * ・中身がなくなったフォルダーは消す。 */
  function tidyFolders(d) {
    var firstPage = {};
    d.shortcuts.forEach(function (s) {
      if (!s.folder) return;
      if (!d.folders.some(function (f) { return f.id === s.folder; })) { s.folder = ''; return; }
      if (!firstPage[s.folder]) firstPage[s.folder] = s.page;
      else s.page = firstPage[s.folder];
    });
    d.folders = d.folders.filter(function (f) { return !!firstPage[f.id]; });
  }
  function folderById(id) {
    for (var i = 0; i < data.folders.length; i++) if (data.folders[i].id === id) return data.folders[i];
    return null;
  }
  function folderItems(id) { return data.shortcuts.filter(function (s) { return s.folder === id; }); }

  // ページの中身を「1 つのショートカット」か「1 つのフォルダー（中身ごと）」のまとまりに分ける
  function pageUnits(list) {
    var units = [], seen = {};
    list.forEach(function (s) {
      if (!s.folder) { units.push([s]); return; }
      if (seen[s.folder]) return;
      seen[s.folder] = true;
      units.push(list.filter(function (x) { return x.folder === s.folder; }));
    });
    return units;
  }

  // ショートカットをページ順にまとめ、1 ページの上限を超えた分は次のページへ送る（フォルダーは 1 つと数える）
  function regroup() {
    tidyFolders(data);
    var lists = {};
    data.pages.forEach(function (p) { lists[p.id] = []; });
    data.shortcuts.forEach(function (s) {
      if (!lists[s.page]) s.page = data.pages[0].id;
      lists[s.page].push(s);
    });
    var max = data.settings.perPage;
    for (var i = 0; i < data.pages.length; i++) {
      var units = pageUnits(lists[data.pages[i].id]);
      if (max > 0 && units.length > max) {
        if (i === data.pages.length - 1) {
          var np = { id: uid(), name: newPageName() };
          data.pages.push(np);
          lists[np.id] = [];
        }
        var next = data.pages[i + 1];
        var over = [].concat.apply([], units.splice(max));
        over.forEach(function (s) { s.page = next.id; });
        lists[next.id] = over.concat(lists[next.id]);
      }
      lists[data.pages[i].id] = [].concat.apply([], units);
    }
    var all = [];
    data.pages.forEach(function (p) { all = all.concat(lists[p.id]); });
    data.shortcuts = all;
  }

  /* タスクの繰り返し */
  var REPEATS = ['', 'daily', 'weekdays', 'weekly', 'monthly'];
  var REPEAT_NAMES = { '': T('繰り返しなし'), daily: T('毎日'), weekdays: T('平日（月〜金）'), weekly: T('毎週'), monthly: T('毎月') };
  // 次の締切日: 少なくとも 1 回進め、まだ今日より前なら今日以降になるまで進める
  function nextDue(due, rep) {
    var d = new Date(due + 'T00:00:00');
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var day = d.getDate();
    var step = function () {
      if (rep === 'monthly') {
        var y = d.getFullYear(), m = d.getMonth() + 1;
        var last = new Date(y, m + 1, 0).getDate();
        d = new Date(y, m, Math.min(day, last));
      } else {
        d.setDate(d.getDate() + (rep === 'weekly' ? 7 : 1));
        if (rep === 'weekdays') while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
      }
    };
    step();
    var guard = 0;
    while (d < today && guard++ < 2000) step();
    return ymd(d);
  }

  function commit() {
    commitSeq++;
    if (undoAction && undoAction.seq !== commitSeq) undoAction = null;
    regroup();
    save();
    render();
    renderDdays(true);
    if (isOpen('#dlgSettings')) renderDdayList();
  }

  function newPageName() {
    var n = data.pages.length + 1;
    var names = data.pages.map(function (p) { return p.name; });
    while (names.indexOf(T('ページ') + n) >= 0) n++;
    return T('ページ') + n;
  }
  function pageById(id) {
    for (var i = 0; i < data.pages.length; i++) if (data.pages[i].id === id) return data.pages[i];
    return null;
  }
  function scById(id) {
    for (var i = 0; i < data.shortcuts.length; i++) if (data.shortcuts[i].id === id) return data.shortcuts[i];
    return null;
  }
  // 同じ宛先か（大文字小文字、http/https、www.、最後の / の違いは同じとみなす）
  function targetKey(t) {
    var s = t.toLowerCase();
    if (isLocal(t)) return s.replace(/\\+$/, '');
    return s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  }
  function sameTarget(a, b) { return targetKey(a) === targetKey(b); }
  function targetExists(t, exceptId) {
    return data.shortcuts.some(function (s) { return s.id !== exceptId && sameTarget(s.target, t); });
  }

  /* ===================================================================
   * ファビコン
   * =================================================================== */
  var favCache = {};
  try { favCache = JSON.parse(localStorage.getItem(FAV_KEY) || '{}') || {}; } catch (e) { favCache = {}; }
  var favTried = {};

  function originOf(url) {
    try { var u = new URL(url); return /^https?:$/.test(u.protocol) ? u.origin : ''; } catch (e) { return ''; }
  }
  // 同じ場所（docs.google.com など）でサービスが分かれているものは、URL のパスでアイコンを決める
  var KNOWN_ICONS = [
    [/^https:\/\/docs\.google\.com\/spreadsheets(\/|$)/i, 'sheets'],
    [/^https:\/\/sheets\.google\.com(\/|$)/i, 'sheets'],
    [/^https:\/\/docs\.google\.com\/document(\/|$)/i, 'docs'],
    [/^https:\/\/docs\.google\.com\/presentation(\/|$)/i, 'slides'],
    [/^https:\/\/docs\.google\.com\/forms(\/|$)/i, 'forms'],
    [/^https:\/\/forms\.gle(\/|$)/i, 'forms'],
    [/^https:\/\/drive\.google\.com(\/|$)/i, 'drive'],
    [/^https:\/\/mail\.google\.com(\/|$)/i, 'gmail'],
    [/^https:\/\/calendar\.google\.com(\/|$)/i, 'calendar'],
    [/^https:\/\/keep\.google\.com(\/|$)/i, 'keep'],
    [/^https:\/\/meet\.google\.com(\/|$)/i, 'meet']
  ];
  var GOOGLE_NAMES = { sheets: 'スプレッドシート', docs: 'ドキュメント', slides: 'スライド', forms: 'フォーム', drive: 'ドライブ', gmail: 'Gmail', calendar: 'カレンダー', keep: 'Keep', meet: 'Meet' };
  function googleProduct(url) {
    for (var i = 0; i < KNOWN_ICONS.length; i++) {
      if (KNOWN_ICONS[i][0].test(url)) return T(GOOGLE_NAMES[KNOWN_ICONS[i][1]]);
    }
    return '';
  }
  function knownIcon(url) {
    for (var i = 0; i < KNOWN_ICONS.length; i++) {
      if (KNOWN_ICONS[i][0].test(url)) return 'https://www.gstatic.com/images/branding/product/2x/' + KNOWN_ICONS[i][1] + '_2020q4_48dp.png';
    }
    return '';
  }

  function faviconSrc(url) {
    if (/^edge:/i.test(url)) return 'icons/app-edge.png';
    if (isBrowserPage(url)) return 'icons/app-chrome.png';
    var known = knownIcon(url);
    if (known) return known;
    var o = originOf(url);
    if (!o) return '';
    if (Object.prototype.hasOwnProperty.call(favCache, o)) return favCache[o];
    return o + '/favicon.ico';
  }

  function fetchWithTimeout(url, ms, withLogin) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, ms);
    return fetch(url, { signal: ctl.signal, credentials: withLogin ? 'include' : 'omit', redirect: 'follow' })
      .finally(function () { clearTimeout(timer); });
  }

  // Google のドライブ・ドキュメント類（自分のファイルは、ログインしていないと名前が分からない）
  function isGoogleFileUrl(url) { return /^https:\/\/(docs|drive)\.google\.com\//i.test(url); }
  // 「見積書 - Google スプレッドシート」→「見積書」（言語ごとの製品名の部分を取る）
  function trimGoogleTitle(title) {
    return title.replace(/\s+[-–]\s+Google\s+[^-–]+$/, '').replace(/\s+[-–]\s+(Google ドライブ|Google Drive|Google 드라이브)$/, '').trim();
  }

  // ページを取りに行き、タイトルとファビコンの場所を返す
  function fetchPageInfo(url) {
    // Google のファイルは、このブラウザーでのログインを使って名前を取る（ほかのサイトにはログイン情報を送らない）
    var google = isGoogleFileUrl(url);
    return fetchWithTimeout(url, google ? 12000 : 7000, google).then(function (res) {
      var ctype = res.headers.get('content-type') || '';
      if (ctype && !/html/i.test(ctype)) return { title: '', icon: '' };
      // 401 / 404 などのエラーのページの題名（「Error 401 (…)!!1」など）は名前に使わない
      var errorPage = !res.ok;
      var finalUrl = res.url || url;
      return res.arrayBuffer().then(function (buf) {
        var head = new TextDecoder('latin1').decode(new Uint8Array(buf.slice(0, 4096)));
        var cs = (/charset=["']?([\w-]+)/i.exec(ctype) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head) || [])[1] || 'utf-8';
        var text;
        try { text = new TextDecoder(cs.toLowerCase()).decode(buf); } catch (e) { text = new TextDecoder('utf-8').decode(buf); }
        var doc = new DOMParser().parseFromString(text, 'text/html');
        var title = (doc.querySelector('title') || {}).textContent || '';
        var icon = '';
        var best = -1;
        $$('link[rel]', doc).forEach(function (l) {
          var rel = (l.getAttribute('rel') || '').toLowerCase();
          if (rel.indexOf('icon') < 0) return;
          var href = l.getAttribute('href');
          if (!href) return;
          var size = parseInt((l.getAttribute('sizes') || '').split('x')[0], 10) || (rel.indexOf('apple') >= 0 ? 180 : 16);
          if (size > 256) size = 1;
          if (size > best) {
            try { icon = new URL(href, finalUrl).href; best = size; } catch (e) { /* 無視 */ }
          }
        });
        title = title.replace(/\s+/g, ' ').trim();
        if (errorPage || /^Error \d{3}\b/.test(title)) title = '';
        // ログイン画面に移されたとき（ログインしていない・権限がない）も名前に使わない
        if (google && /accounts\.google\.com/.test(res.url || '')) title = '';
        if (google) title = trimGoogleTitle(title);
        return { title: title, icon: /^https?:/.test(icon) ? icon : '' };
      });
    });
  }

  function rememberFavicon(url, icon) {
    var o = originOf(url);
    if (!o || knownIcon(url)) return;
    favCache[o] = icon || (o + '/favicon.ico');
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favCache)); } catch (e) { /* 無視 */ }
  }

  // 少しのあいだに何度呼ばれても、描き直しは 1 回だけにする
  var renderTimer = null;
  function renderPagesSoon() {
    if (renderTimer) return;
    renderTimer = setTimeout(function () { renderTimer = null; renderPages(); }, 60);
  }

  function isPrivateHost(h) {
    h = h.replace(/^\[|\]$/g, '').toLowerCase();
    return h === 'localhost' || !/\./.test(h) || /\.(local|lan|internal|home|corp)$/.test(h) ||
      /^(127|10)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^(::1|f[cd]|fe80)/.test(h);
  }

  function discoverFavicon(url) {
    var o = originOf(url);
    if (!o || knownIcon(url) || favTried[o] || Object.prototype.hasOwnProperty.call(favCache, o)) return;
    // 社内・家の中のアドレスには、画面を出しただけでは問い合わせない（登録のダイアログでは取りに行く）
    if (isPrivateHost(new URL(o).hostname)) return;
    favTried[o] = true;
    fetchPageInfo(url).then(function (info) {
      rememberFavicon(url, info.icon);
      if (info.icon) renderPagesSoon();
    }).catch(function () { /* 取得できなくても困らない */ });
  }

  /* ===================================================================
   * アイコン
   * =================================================================== */
  var AUTO_COLORS = ['#0F766E', '#0369A1', '#4338CA', '#7E22CE', '#BE185D', '#B45309', '#15803D', '#475569', '#C2410C', '#0E7490'];
  var SWATCHES = ['#0F766E', '#0369A1', '#4338CA', '#7E22CE', '#BE185D', '#C2410C', '#B45309', '#475569'];
  // Bootstrap Icons の形（viewBox 0 0 16 16、塗りつぶし）を SVG にする
  function biSvg(parts, cls) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'bi-svg' + (cls ? ' ' + cls : ''));
    (parts || []).forEach(function (d) {
      var path = document.createElementNS(SVG_NS, 'path');
      if (d.charAt(0) === '!') { d = d.slice(1); path.setAttribute('fill-rule', 'evenodd'); }
      path.setAttribute('d', d);
      svg.appendChild(path);
    });
    return svg;
  }
  var KIND_ICON = {
    excel: { text: 'X', color: '#1d6f42' },
    word: { text: 'W', color: '#2b579a' },
    ppt: { text: 'P', color: '#d24726' },
    pdf: { text: 'PDF', color: '#e5252a' },
    folder: { svg: 'folder', color: '#0F766E' },
    file: { svg: 'file', color: '#475569' },
    app: { svg: 'app', color: '#334155' }
  };

  function autoColor(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return AUTO_COLORS[h % AUTO_COLORS.length];
  }
  function firstChar(name) {
    var c = Array.from(name.trim())[0] || '?';
    return c.toUpperCase();
  }

  function setIconText(box, text, color) {
    box.textContent = text;
    box.style.background = color;
    if (Array.from(text).length > 2) box.style.fontSize = 'calc(var(--icon) * .28)';
  }

  // 登録したアプリ（Code.exe など）に合うロゴ（app-icons.js）
  // 用意してあるロゴ（app-icons.js）
  function builtInAppIcon(leaf) {
    var list = window.MYLAUNCHER_APP_ICONS || [];
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a && Array.isArray(a.exe) && okIconImg(a.file) &&
        a.exe.some(function (e) { return String(e).toLowerCase() === leaf; })) return a.file;
    }
    return '';
  }
  function appIconFor(target) {
    if (!target || !isLocal(target)) return '';
    var leaf = leafName(target).toLowerCase();
    var b = builtInAppIcon(leaf);
    if (b) return b;
    // この PC のアプリから取り出して覚えたロゴ
    for (var i = 0; i < data.appLogos.length; i++) if (data.appLogos[i].exe === leaf) return data.appLogos[i].img;
    return '';
  }
  // 取り出したアプリのアイコンを「ブランド」に覚える（用意してあるロゴがあるアプリは覚えない）
  function rememberAppLogo(target, name, url) {
    var exe = leafName(target).toLowerCase();
    if (!/\.(exe|lnk)$/.test(exe) || builtInAppIcon(exe) || !okIconImg(url)) return false;
    data.appLogos = data.appLogos.filter(function (a) { return a.exe !== exe; });
    data.appLogos.unshift({ exe: exe, name: (name || exe.replace(/\.(exe|lnk)$/, '')).slice(0, 100), img: url });
    if (data.appLogos.length > 100) data.appLogos.length = 100;
    return true;
  }
  // 前の版で取り出して、ショートカットにだけ付いているアプリのアイコンも覚える
  function collectAppLogos() {
    var added = false;
    data.shortcuts.forEach(function (s) {
      if (!isLocal(s.target) || !/\.(exe|lnk)$/i.test(s.target) || !/^data:image\/png;base64,/.test(s.iconImg || '')) return;
      var exe = leafName(s.target).toLowerCase();
      if (data.appLogos.some(function (a) { return a.exe === exe; })) return;
      if (rememberAppLogo(s.target, s.name, s.iconImg)) added = true;
    });
    if (added) save();
  }

  // 優先順: 画像 → 文字・絵文字 → 自動（アプリのロゴ、URL ならファビコン、ファイルは拡張子、なければ頭文字）
  function iconEl(sc) {
    var box = el('div', { class: 'icon' });
    var fallback = function () {
      box.className = 'icon';
      box.textContent = '';
      setIconText(box, firstChar(sc.name || '?'), sc.color || autoColor(sc.name || '?'));
    };
    if (sc.iconImg) {
      var img = el('img', { src: sc.iconImg, alt: '', draggable: 'false' });
      img.addEventListener('error', fallback);
      box.appendChild(img);
      return box;
    }
    if (sc.iconSvg && sc.iconSvg.p) {
      box.style.background = sc.color || autoColor(sc.name || '?');
      box.appendChild(biSvg(sc.iconSvg.p, 'bi'));
      return box;
    }
    if (sc.iconText) {
      setIconText(box, sc.iconText, sc.color || autoColor(sc.name || '?'));
      return box;
    }
    if (sc.target && isLocal(sc.target)) {
      var appImg = appIconFor(sc.target);
      if (appImg) {
        var ai = el('img', { src: appImg, alt: '', draggable: 'false' });
        ai.addEventListener('error', fallback);
        box.appendChild(ai);
        return box;
      }
      var k = KIND_ICON[fileKind(sc.target)];
      if (k.svg) {
        box.style.background = sc.color || k.color;
        box.appendChild(svgIcon(k.svg, 'kind'));
      } else setIconText(box, k.text, sc.color || k.color);
      return box;
    }
    var fav = sc.target ? faviconSrc(sc.target) : '';
    if (fav) {
      box.classList.add('fav');
      if (sc.color) box.style.background = sc.color;
      var fi = el('img', { class: 'favicon', src: fav, alt: '', draggable: 'false' });
      fi.addEventListener('error', fallback);
      box.appendChild(fi);
      if (sc.id) discoverFavicon(sc.target); // 登録済みのものだけ（ダイアログのプレビューでは取りに行かない）
      return box;
    }
    fallback();
    return box;
  }

  /* ===================================================================
   * 開く
   * =================================================================== */
  function openUrl(url, newTab) {
    if (/^mylauncher:/.test(url)) { launchProtocol(url); return; }
    if (isBrowserPage(url)) {
      // Chrome は edge:// を開けない（Edge は chrome:// も開ける）
      if (!IS_EDGE) url = url.replace(/^edge:/i, 'chrome:');
      // ページからは chrome:// へ移れないので、拡張機能のタブの API で開く
      if (!HAS_TABS_API) { toast(T('chrome:// の画面は、拡張機能として入れたときだけ開けます。')); return; }
      if (newTab) chrome.tabs.create({ url: url });
      else chrome.tabs.update({ url: url });
      return;
    }
    if (/^file:/.test(url) && HAS_TABS_API) {
      if (newTab) chrome.tabs.create({ url: url });
      else chrome.tabs.update({ url: url });
      return;
    }
    if (newTab) window.open(url, '_blank', 'noopener');
    else location.href = url;
  }

  function openTarget(target, forceNew) {
    var newTab = forceNew || data.settings.newTab;
    if (isLocal(target)) {
      if (TOKEN && data.settings.useHelper) {
        launchProtocol('mylauncher://open/' + TOKEN + '/' + b64urlEncode(target));
        return;
      }
      // ブラウザーはプログラム（.exe / .bat など）を動かせない（ダウンロードになるだけ）
      if (fileKind(target) === 'app') {
        toast(T('プログラム（.exe・.bat など）を動かすには補助スクリプトが要ります（設定 → 一般 → ローカルパス）。'), 6000);
        return;
      }
      openUrl(toFileUrl(target), newTab);
      return;
    }
    openUrl(target, newTab);
  }

  function launchProtocol(url) {
    // 呼び出し口はページを離れないので、そのまま location に入れる
    location.href = url;
  }

  /* ===================================================================
   * 補助スクリプトとのやりとり（pick / find）
   * =================================================================== */
  var helperBusy = false;

  function callHelper(action, payload, timeoutMs) {
    if (!TOKEN) return Promise.reject(new Error('nohelper'));
    if (helperBusy) return Promise.reject(new Error('busy'));
    helperBusy = true;
    var id = uid().replace(/[^A-Za-z0-9]/g, '');
    payload.id = id;
    window.LAUNCHER_HELPER_RESULT = null;
    launchProtocol('mylauncher://' + action + '/' + TOKEN + '/' + b64urlEncode(JSON.stringify(payload)));
    return new Promise(function (resolve, reject) {
      var start = Date.now();
      var tag = null;
      function next() {
        if (Date.now() - start > timeoutMs) {
          if (tag) tag.remove();
          reject(new Error('timeout'));
          return;
        }
        setTimeout(tick, 600);
      }
      function tick() {
        if (tag) tag.remove();
        window.LAUNCHER_HELPER_RESULT = null;
        tag = document.createElement('script');
        tag.src = 'helper-result.js?t=' + Date.now();
        tag.onload = function () {
          var r = window.LAUNCHER_HELPER_RESULT;
          if (r && r.id === id) {
            tag.remove();
            resolve({
              ok: r.ok === true,
              paths: (Array.isArray(r.paths) ? r.paths : []).map(function (p) { return typeof p === 'string' && p ? b64Decode(p) : ''; })
            });
          } else next();
        };
        tag.onerror = next;
        document.head.appendChild(tag);
      }
      setTimeout(tick, 800);
    }).finally(function () { helperBusy = false; });
  }

  // アプリ（.exe / .lnk）を登録したら、補助スクリプトでアプリの中のアイコンを取り出して使う
  var iconChain = Promise.resolve(false);
  function needsAppIcon(s) {
    return !!s && isLocal(s.target) && /\.(exe|lnk)$/i.test(s.target) &&
      !s.iconImg && !s.iconSvg && !s.iconText && !appIconFor(s.target);
  }
  function fetchAppIcon(id, force) {
    if (!TOKEN || !data.settings.useHelper) return Promise.resolve(false);
    iconChain = iconChain.then(function () {
      var s = scById(id);
      if (!s || (!force && !needsAppIcon(s))) return false;
      var target = s.target;
      return callHelper('icon', { path: target }, 15000).then(function (r) {
        var url = r.paths[0] || '';
        var s2 = scById(id);
        if (!s2 || s2.target !== target || !/^data:image\/png;base64,/.test(url) || !okIconImg(url)) return false;
        if (!force && !needsAppIcon(s2)) return false;
        s2.iconImg = url; s2.iconSvg = null; s2.iconText = '';
        rememberAppLogo(target, s2.name, url);
        save();
        renderPagesSoon();
        return true;
      }, function () { return false; });
    });
    return iconChain;
  }

  function helperErrorMessage(e) {
    if (e && e.message === 'busy') return T('補助スクリプトの処理中です。少し待ってからもう一度お試しください。');
    if (e && e.message === 'nohelper') return T('補助スクリプトが入っていません（helper/install.ps1 を実行してください）。');
    return T('補助スクリプトから返事がありませんでした。');
  }

  /* ===================================================================
   * 画面: 時計
   * =================================================================== */
  function tickClock() {
    var d = new Date();
    $('#clockTime').textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    $('#clockDate').textContent = d.getFullYear() + T('年') + (d.getMonth() + 1) + T('月') + d.getDate() + T('日(') + T('日月火水木金土')[d.getDay()] + ')';
    renderDdays(false);
  }

  /* D-day: 近いものから 3 つを時計の横に出す（日付が変わったときと、中身が変わったときだけ作り直す） */
  var ddayKey = '';
  function renderDdays(force) {
    var today = todayYmd();
    var key = today + JSON.stringify(data.ddays);
    if (!force && key === ddayKey) return;
    ddayKey = key;
    var box = $('#ddays');
    box.textContent = '';
    data.ddays.filter(function (x) { return x.date >= today; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; })
      .slice(0, 3)
      .forEach(function (x) {
        var n = daysUntil(x.date);
        box.appendChild(el('span', { class: 'dday' + (n === 0 ? ' today' : n <= 7 ? ' soon' : ''), title: x.name + ' ' + x.date }, [
          el('b', { text: n === 0 ? 'D-day' : 'D-' + n }),
          el('span', { text: x.name })
        ]));
      });
  }
  // 設定画面の D-day の一覧
  function renderDdayList() {
    var ul = $('#ddayList');
    ul.textContent = '';
    var today = todayYmd();
    data.ddays.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (x) {
      var n = daysUntil(x.date);
      ul.appendChild(el('li', { class: x.date < today ? 'past' : '' }, [
        el('span', { class: 'dday-n', text: n === 0 ? 'D-day' : n > 0 ? 'D-' + n : 'D+' + (-n) }),
        el('span', { class: 'dday-name', text: x.name }),
        el('span', { class: 'muted small', text: x.date }),
        el('button', { type: 'button', class: 'link small', title: T('削除'), 'aria-label': T('「') + x.name + T('」を削除'), onclick: function () {
          var snap = snapshot();
          data.ddays = data.ddays.filter(function (y) { return y.id !== x.id; });
          save();
          renderDdays(true);
          renderDdayList();
          offerUndo(T('D-day「') + x.name + T('」を削除しました。'), snap);
        } }, [svgIcon('x')])
      ]));
    });
    if (!data.ddays.length) ul.appendChild(el('li', { class: 'muted small', text: T('まだありません。') }));
  }

  /* ===================================================================
   * 画面: 全体
   * =================================================================== */
  // 左のページ一覧を出すか（自動: ページが 2 つ以上のときだけ）
  function pagesNavVisible() {
    var m = data.settings.pagesNav;
    return m === 'show' || (m === 'auto' && data.pages.length > 1);
  }

  function applyLook() {
    var st = data.settings;
    var root = document.documentElement.style;
    root.setProperty('--icon', st.iconSize + 'px');
    root.setProperty('--label', st.labelSize + 'px');
    root.setProperty('--cols', st.cols ? String(st.cols) : 'auto-fill');
    document.body.classList.toggle('no-tasks', !st.showTasks);
    $('#btnToggleTasks').setAttribute('aria-pressed', st.showTasks ? 'true' : 'false');
    var navOn = pagesNavVisible();
    document.body.classList.toggle('no-pages', !navOn);
    $('#btnTogglePages').setAttribute('aria-pressed', navOn ? 'true' : 'false');
    $('#btnTogglePages').title = navOn ? T('ページの一覧を隠す') : st.pagesNav === 'auto' ? T('ページの一覧を出す（ページが 1 つなので自動で隠しています）') : T('ページの一覧を出す');
    if (st.theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', st.theme);
    document.body.classList.toggle('mode-tabs', st.pageMode === 'tabs');

    applyBackground();
  }

  /* ===================================================================
   * 背景（全ページ共通・ページごと）
   * 画像は IndexedDB に入れる（localStorage は 5MB ほどしか入らないため）
   * =================================================================== */
  // IndexedDB（データベース myLauncher。ストア bg = 背景の画像、icons = アイコンの画像）
  var idbPromise = null;
  function idbOpen() {
    if (!idbPromise) {
      idbPromise = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error('noidb')); return; }
        var r = indexedDB.open('myLauncher', 2);
        r.onupgradeneeded = function () {
          ['bg', 'icons'].forEach(function (n) { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); });
        };
        r.onsuccess = function () {
          var db = r.result;
          db.onversionchange = function () { db.close(); idbPromise = null; };
          resolve(db);
        };
        r.onerror = function () { reject(r.error); };
        r.onblocked = function () { setTimeout(function () { reject(new Error('blocked')); }, 3000); };
      });
      idbPromise.catch(function () { idbPromise = null; });
    }
    return idbPromise;
  }
  function idbTx(store, mode, fn) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode);
        var q = fn(t.objectStore(store));
        t.oncomplete = function () { resolve(q ? q.result : undefined); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }
  function idbGetMany(store, keys) {
    return idbTx(store, 'readonly', function (st) {
      var out = {};
      keys.forEach(function (k) {
        var r = st.get(k);
        r.onsuccess = function () { if (typeof r.result === 'string') out[k] = r.result; };
      });
      return { result: out };
    });
  }
  function bgTx(mode, fn) { return idbTx('bg', mode, fn); }
  var bgCache = {};     // id -> data URL（読めなかったら ''）
  var bgLoading = {};
  var bgList = null;    // 保存してある画像の id

  function bgImageUrl(id) {
    if (!id) return localStorage.getItem(BG_KEY) || '';
    if (Object.prototype.hasOwnProperty.call(bgCache, id)) return bgCache[id];
    if (!bgLoading[id]) {
      bgLoading[id] = true;
      bgTx('readonly', function (st) { return st.get(id); })
        .then(function (v) { bgCache[id] = typeof v === 'string' && /^data:image\//.test(v) ? v : ''; },
          function () { bgCache[id] = ''; })
        .then(function () {
          delete bgLoading[id];
          applyBackground();
          if (!$('#dlgSettings').classList.contains('hidden')) renderBgPresets();
        });
    }
    return '';
  }

  function effectiveBg() {
    var p = pageById(currentPageId) || data.pages[0];
    return (p && p.bg) || data.settings.bg;
  }

  function applyBackground() {
    var bg = effectiveBg();
    var body = document.body.style;
    body.backgroundImage = '';
    body.backgroundColor = '';
    var hasBg = false, lightBg = false;
    if (bg.type === 'preset') {
      var p = BG_PRESETS.filter(function (x) { return x.id === bg.id; })[0];
      if (p) {
        if (p.css.indexOf('gradient') >= 0) body.backgroundImage = p.css;
        else { body.backgroundColor = p.css; lightBg = isLightColor(p.css); }
        hasBg = true;
      }
    } else if (bg.type === 'color') {
      body.backgroundColor = bg.id;
      lightBg = isLightColor(bg.id);
      hasBg = true;
    } else if (bg.type === 'image') {
      var img = bgImageUrl(bg.id);
      if (img && /^data:image\//.test(img)) {
        body.backgroundImage = 'url("' + img + '")';
        hasBg = true;
      }
    }
    document.body.classList.toggle('has-bg', hasBg);
    document.body.classList.toggle('bg-light', hasBg && lightBg);
  }

  function loadBgList() {
    return bgTx('readonly', function (st) { return st.getAllKeys(); })
      .then(function (keys) { bgList = (keys || []).filter(okBgId); }, function () { bgList = []; });
  }

  // 前の版の背景画像（localStorage）を IndexedDB へ移す
  function migrateLegacyBg() {
    var old = localStorage.getItem(BG_KEY);
    if (!old) return;
    var id = 'bg-' + uid().replace(/[^A-Za-z0-9]/g, '');
    bgTx('readwrite', function (st) { return st.put(old, id); }).then(function () {
      bgCache[id] = old;
      var fix = function (b) { if (b && b.type === 'image' && !b.id) b.id = id; };
      fix(data.settings.bg);
      data.pages.forEach(function (p) { fix(p.bg); });
      save();
      localStorage.removeItem(BG_KEY);
      bgList = null;
      applyBackground();
    }).catch(function () { /* 移せなければ localStorage のまま使う */ });
  }

  function render() {
    applyLook();
    renderNav();
    renderPages();
    renderFolder();
    renderTasks();
  }

  /* ===================================================================
   * 画面: 左のページ一覧
   * =================================================================== */
  var currentPageId = null;
  var dragKind = null; // 'sc' | 'page'
  var dragId = null;

  function clearDropMarks() {
    $$('.drop-before, .drop-after, .drop-into').forEach(function (e) { e.classList.remove('drop-before', 'drop-after', 'drop-into'); });
  }

  function renderNav() {
    var ul = $('#pageList');
    ul.textContent = '';
    data.pages.forEach(function (p) {
      var li = el('li', { draggable: 'true', dataset: { id: p.id }, title: T('クリックで移動 / ダブルクリックで名前を変更') }, [
        el('span', { class: 'grip', 'aria-hidden': 'true' }, [svgIcon('grip')]),
        el('span', { class: 'pname', text: p.name }),
        el('button', { type: 'button', class: 'pedit', title: T('名前を変更'), 'aria-label': T('「') + p.name + T('」の名前を変更') }, [svgIcon('pencil')])
      ]);
      if (p.id === currentPageId) li.classList.add('current');
      ul.appendChild(li);
    });
  }

  function startRename(container, nameEl, page) {
    var input = el('input', { type: 'text', maxlength: '60' });
    input.value = page.name;
    if (container.tagName === 'LI') container.draggable = false; // 文字を選ぶときにドラッグにならないように
    nameEl.replaceWith(input);
    input.focus();
    input.select();
    var done = false;
    function finish(ok) {
      if (done) return;
      done = true;
      var v = input.value.trim();
      if (ok && v && v !== page.name) {
        page.name = v.slice(0, 60);
        commit();
      } else render();
    }
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.isComposing) return;   // 変換中の Enter は変換の確定
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', function () { finish(true); });
    input.addEventListener('click', function (e) { e.stopPropagation(); });
    input.addEventListener('dblclick', function (e) { e.stopPropagation(); });
  }

  function setupNav() {
    var ul = $('#pageList');
    ul.addEventListener('click', function (e) {
      var li = e.target.closest('li');
      if (!li || e.target.tagName === 'INPUT') return;
      var page = pageById(li.dataset.id);
      if (!page) return;
      if (e.target.closest('.pedit')) {
        startRename(li, $('.pname', li), page);
        return;
      }
      goPage(page.id);
    });
    ul.addEventListener('dblclick', function (e) {
      var li = e.target.closest('li');
      if (!li || e.target.tagName === 'INPUT' || e.target.closest('.pedit')) return;
      var page = pageById(li.dataset.id);
      var nameEl = $('.pname', li);
      if (page && nameEl) startRename(li, nameEl, page);
    });

    ul.addEventListener('dragstart', function (e) {
      var li = e.target.closest('li');
      if (!li) return;
      dragKind = 'page';
      dragId = li.dataset.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'page');
    });
    ul.addEventListener('dragend', function () { dragKind = null; dragId = null; clearDropMarks(); });

    ul.addEventListener('dragover', function (e) {
      var li = e.target.closest('li');
      if (!li) return;
      if (dragKind === 'page' || dragKind === 'sc' || dragKind === 'folder') {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        clearDropMarks();
        if (dragKind === 'page') {
          var r = li.getBoundingClientRect();
          var after = e.clientY > r.top + r.height / 2;
          var target = after ? li.nextElementSibling : li;
          if (target) target.classList.add('drop-before');
          else li.classList.add('drop-after');
        } else {
          li.classList.add('drop-into');
        }
      }
    });
    ul.addEventListener('drop', function (e) {
      var li = e.target.closest('li');
      if (!li) return;
      e.preventDefault();
      clearDropMarks();
      if (dragKind === 'page' && dragId && dragId !== li.dataset.id) {
        var r = li.getBoundingClientRect();
        var after = e.clientY > r.top + r.height / 2;
        var from = data.pages.findIndex(function (p) { return p.id === dragId; });
        var moving = data.pages.splice(from, 1)[0];
        var to = data.pages.findIndex(function (p) { return p.id === li.dataset.id; });
        data.pages.splice(after ? to + 1 : to, 0, moving);
        commit();
      } else if (dragKind === 'sc' && dragId) {
        moveShortcut(dragId, li.dataset.id, null);
      } else if (dragKind === 'folder' && dragId) {
        moveFolder(dragId, li.dataset.id, null);
      }
      dragKind = null;
      dragId = null;
    });

    $('#btnAddPage').addEventListener('click', function () {
      var p = { id: uid(), name: newPageName() };
      data.pages.push(p);
      if (tabsMode()) selectedPageId = p.id;
      commit();
      goPage(p.id);
      var li = $('#pageList li[data-id="' + p.id + '"]');
      if (li) startRename(li, $('.pname', li), p);
    });
  }

  // ページ一覧で選んだページ（下のほうのページは上までスクロールしきれないため、選んだページを今のページにする）
  var pinnedPageId = null;
  function pinPage(id) { pinnedPageId = id; updateCurrentPage(); }
  function unpinPage() { if (pinnedPageId) { pinnedPageId = null; updateCurrentPage(); } }

  function updateCurrentPage() {
    var center = $('.center');
    var line = Math.max(center.getBoundingClientRect().top, 0) + 80;
    var cur = data.pages.length ? data.pages[0].id : null;
    if (tabsMode()) {
      pinnedPageId = null;
      setCurrentPage(activePageId());
      return;
    }
    var secs = $$('.page');
    secs.forEach(function (sec) {
      if (sec.getBoundingClientRect().top <= line) cur = sec.dataset.id;
    });
    // 一番下までスクロールしたら、見えている最後のページ
    var sc = center.scrollHeight > center.clientHeight + 2 ? center : document.scrollingElement;
    if (sc && sc.scrollHeight - sc.clientHeight > 40 && sc.scrollTop > 20 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) {
      var low = window.innerHeight * 0.75;
      secs.forEach(function (sec) { if (sec.getBoundingClientRect().top < low) cur = sec.dataset.id; });
    }
    if (pinnedPageId) {
      var ps = document.getElementById('page-' + pinnedPageId);
      var r = ps && ps.getBoundingClientRect();
      if (r && r.top < window.innerHeight && r.bottom > line) cur = pinnedPageId;
      else pinnedPageId = null;
    }
    setCurrentPage(cur);
  }
  function setCurrentPage(cur) {
    if (cur === currentPageId) return;
    currentPageId = cur;
    $$('#pageList li').forEach(function (li) { li.classList.toggle('current', li.dataset.id === cur); });
    applyBackground();
  }

  /* ===================================================================
   * 画面: 中央のアイコン一覧
   * =================================================================== */
  var brokenIds = {};   // 点検で開けなかったショートカット { id: 理由 }（保存はしない）
  function tileEl(s, opts) {
    opts = opts || {};
    var tip = s.name + '\n' + s.target + (s.uses ? '\n' + T('開いた回数: ') + s.uses : '') + (brokenIds[s.id] ? '\n⚠ ' + brokenIds[s.id] : '');
    return el('div', {
      class: 'tile' + (opts.cls ? ' ' + opts.cls : '') + (brokenIds[s.id] ? ' broken' : ''), draggable: opts.noDrag ? 'false' : 'true', dataset: { id: s.id },
      title: tip, tabindex: '0', role: 'link'
    }, [
      s.hotkey ? el('span', { class: 'hk', text: s.hotkey }) : null,
      iconEl(s),
      el('span', { class: 'label', text: s.name })
    ]);
  }

  function folderTileEl(f) {
    var items = folderItems(f.id);
    var mini = el('div', { class: 'icon folder-icon' }, items.slice(0, 4).map(function (s) { return iconEl(s); }));
    return el('div', {
      class: 'tile folder', draggable: 'true', dataset: { folder: f.id },
      title: f.name + T('（') + items.length + T(' 個）'), tabindex: '0', role: 'button', 'aria-haspopup': 'dialog'
    }, [mini, el('span', { class: 'label', text: f.name })]);
  }

  // よく使う / 最近使った（上の 1 列）
  function quickList() {
    var mode = data.settings.quick;
    if (mode === 'off') return [];
    var used = data.shortcuts.filter(function (s) { return s.uses > 0; });
    used.sort(mode === 'frequent'
      ? function (a, b) { return (b.uses - a.uses) || (b.last - a.last); }
      : function (a, b) { return b.last - a.last; });
    return used.slice(0, data.settings.quickMax);
  }
  function quickSection() {
    var list = quickList();
    if (!list.length) return null;
    var mode = data.settings.quick;
    var grid = el('div', { class: 'grid' });
    list.forEach(function (s) { grid.appendChild(tileEl(s, { noDrag: true })); });
    function chip(v, label) {
      return el('button', { type: 'button', class: 'chip' + (mode === v ? ' active' : ''), dataset: { quick: v }, 'aria-pressed': mode === v ? 'true' : 'false', text: label });
    }
    // 1 行の細いバー: [時計] [最近使った|よく使う] [小さなアイコン…] [×]（名前はマウスを乗せると出る）
    return el('section', { class: 'quick', id: 'quickRow' }, [
      el('div', { class: 'quick-head', role: 'group', 'aria-label': T('最近使った') }, [
        svgIcon('history', 'quick-i'),
        chip('recent', T('最近使った')),
        chip('frequent', T('よく使う'))
      ]),
      grid,
      iconBtn('btn ghost small quick-off', 'x', '', { title: T('この列を隠す（設定で戻せます）'), 'aria-label': T('この列を隠す') })
    ]);
  }
  function renderQuick() {
    var old = $('#quickRow');
    var sec = quickSection();
    if (old && sec) old.replaceWith(sec);
    else if (old) old.remove();
    else if (sec) $('#pages').insertBefore(sec, $('#pages').firstChild);
  }

  // ショートカットを開く（開いた回数と時刻を覚える）
  var quickDirty = false;
  function useShortcut(s, forceNew) {
    s.uses = Math.min((s.uses || 0) + 1, 1e9);
    s.last = Date.now();
    save();
    quickDirty = true;   // 押した直後に並びが動かないよう、上の列は次に画面へ戻ったときに更新する
    openTarget(s.target, forceNew);
  }

  // ページめくり（1 ページずつ表示）
  var selectedPageId = null;
  function tabsMode() { return data.settings.pageMode === 'tabs'; }
  function activePageId() {
    if (pageById(selectedPageId)) return selectedPageId;
    return data.pages.length ? data.pages[0].id : null;
  }
  function markActivePage() {
    var id = activePageId();
    $$('.page').forEach(function (sec) { sec.classList.toggle('active', sec.dataset.id === id); });
  }
  function goPage(id) {
    if (tabsMode()) {
      selectedPageId = id;
      markActivePage();
      $('.center').scrollTop = 0;
      updateCurrentPage();
      return;
    }
    var sec = document.getElementById('page-' + id);
    pinPage(id);
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function stepPage(d) {
    var i = data.pages.findIndex(function (p) { return p.id === activePageId(); });
    var j = Math.max(0, Math.min(data.pages.length - 1, i + d));
    if (j !== i) goPage(data.pages[j].id);
  }

  function renderPages() {
    var wrap = $('#pages');
    var keepScroll = $('.center').scrollTop;
    wrap.textContent = '';
    quickDirty = false;
    var q = quickSection();
    if (q) wrap.appendChild(q);
    var n = data.pages.length;
    data.pages.forEach(function (p, pi) {
      var items = data.shortcuts.filter(function (s) { return s.page === p.id; });
      var grid = el('div', { class: 'grid' });
      pageUnits(items).forEach(function (u) {
        var f = u[0].folder ? folderById(u[0].folder) : null;
        if (!f) { u.forEach(function (s) { grid.appendChild(tileEl(s)); }); return; }
        grid.appendChild(folderTileEl(f));
        // フォルダーの中身は、検索したときだけ見せる
        u.forEach(function (s) { grid.appendChild(tileEl(s, { cls: 'in-folder hidden', noDrag: true })); });
      });
      grid.appendChild(el('div', { class: 'tile add', dataset: { add: p.id }, title: T('このページにショートカットを追加'), tabindex: '0', role: 'button' }, [
        el('div', { class: 'icon' }, [svgIcon('plus')]),
        el('span', { class: 'label', text: T('追加') })
      ]));
      var sec = el('section', { class: 'page', id: 'page-' + p.id, dataset: { id: p.id } }, [
        el('div', { class: 'page-head' }, [
          el('h2', { text: p.name }),
          el('span', { class: 'count', text: items.length + T(' 件') }),
          iconBtn('btn ghost small rename', 'pencil', T('名前を変更')),
          el('span', { class: 'spacer' }),
          el('span', { class: 'pg-nav' }, [
            iconBtn('btn ghost small pg-prev', 'chevron-left', '', { title: T('前のページ（PageUp）'), 'aria-label': T('前のページ'), disabled: pi === 0 ? 'disabled' : null }),
            el('span', { class: 'small muted', text: (pi + 1) + ' / ' + n }),
            iconBtn('btn ghost small pg-next', 'chevron-right', '', { title: T('次のページ（PageDown）'), 'aria-label': T('次のページ'), disabled: pi === n - 1 ? 'disabled' : null })
          ]),
          iconBtn('link danger small delpage', 'trash', T('ページを削除'))
        ]),
        grid
      ]);
      wrap.appendChild(sec);
    });
    markActivePage();
    $('.center').scrollTop = keepScroll;
    applySearch();
    updateCurrentPage();
  }

  // pageId のページの beforeId の前（なければページの最後）の位置
  function insertIndex(pageId, beforeId) {
    var idx = -1;
    if (beforeId) idx = data.shortcuts.findIndex(function (x) { return x.id === beforeId; });
    if (idx < 0) {
      idx = data.shortcuts.length;
      for (var i = data.shortcuts.length - 1; i >= 0; i--) {
        if (data.shortcuts[i].page === pageId) { idx = i + 1; break; }
      }
    }
    return idx;
  }

  // ショートカットを移す（フォルダーからは出る）
  function moveShortcut(id, pageId, beforeId) {
    var s = scById(id);
    if (!s || !pageById(pageId)) return;
    data.shortcuts.splice(data.shortcuts.indexOf(s), 1);
    s.page = pageId;
    s.folder = '';
    data.shortcuts.splice(insertIndex(pageId, beforeId), 0, s);
    commit();
  }

  // フォルダーを中身ごと移す
  function moveFolder(fid, pageId, beforeId) {
    var kids = folderItems(fid);
    if (!kids.length || !pageById(pageId)) return;
    if (kids.some(function (k) { return k.id === beforeId; })) return;
    data.shortcuts = data.shortcuts.filter(function (s) { return s.folder !== fid; });
    kids.forEach(function (k) { k.page = pageId; });
    var args = [insertIndex(pageId, beforeId), 0].concat(kids);
    Array.prototype.splice.apply(data.shortcuts, args);
    commit();
  }

  // ショートカットをタイルに重ねたとき: フォルダーに入れる / 2 つで新しいフォルダーを作る
  function mergeInto(id, tile) {
    var s = scById(id);
    if (!s) return;
    var snap = snapshot();
    var f, msg;
    if (tile.dataset.folder) {
      f = folderById(tile.dataset.folder);
      var kids = f ? folderItems(f.id) : [];
      if (!kids.length) return;
      var last = kids[kids.length - 1];
      data.shortcuts.splice(data.shortcuts.indexOf(s), 1);
      s.folder = f.id;
      s.page = last.page;
      data.shortcuts.splice(data.shortcuts.indexOf(last) + 1, 0, s);
      msg = T('「') + s.name + T('」を「') + f.name + T('」に入れました。');
    } else {
      var t = scById(tile.dataset.id);
      if (!t || t === s) return;
      f = { id: uid(), name: T('フォルダー') };
      data.folders.push(f);
      data.shortcuts.splice(data.shortcuts.indexOf(s), 1);
      s.folder = t.folder = f.id;
      s.page = t.page;
      data.shortcuts.splice(data.shortcuts.indexOf(t) + 1, 0, s);
      msg = T('フォルダーを作りました（開いて名前を変えられます）。');
    }
    commit();
    offerUndo(msg, snap);
  }

  // 新しいフォルダーに入れる（1 つだけでも作れる）
  function newFolderWith(s) {
    var f = { id: uid(), name: T('フォルダー') };
    data.folders.push(f);
    s.folder = f.id;
    commit();
    openFolder(f.id, true);
  }

  // フォルダーから出す（フォルダーのすぐ後ろに置く）
  function takeOut(id) {
    var s = scById(id);
    if (!s || !s.folder) return;
    var kids = folderItems(s.folder);
    var last = kids[kids.length - 1];
    data.shortcuts.splice(data.shortcuts.indexOf(s), 1);
    if (last !== s) data.shortcuts.splice(data.shortcuts.indexOf(last) + 1, 0, s);
    else data.shortcuts.splice(insertIndex(s.page, null), 0, s);
    s.folder = '';
    commit();
  }

  function ungroupFolder(fid) {
    var f = folderById(fid);
    if (!f) return;
    var snap = snapshot();
    folderItems(fid).forEach(function (s) { s.folder = ''; });
    data.folders = data.folders.filter(function (x) { return x.id !== fid; });
    closeFolder();
    commit();
    offerUndo(T('フォルダー「') + f.name + T('」を解除しました。'), snap);
  }

  function deleteFolder(fid) {
    var f = folderById(fid);
    if (!f) return;
    var snap = snapshot();
    var n = folderItems(fid).length;
    data.shortcuts = data.shortcuts.filter(function (s) { return s.folder !== fid; });
    data.folders = data.folders.filter(function (x) { return x.id !== fid; });
    closeFolder();
    commit();
    offerUndo(T('フォルダー「') + f.name + T('」と中の ') + n + T(' 個を削除しました。'), snap);
  }

  function deletePage(page) {
    if (data.pages.length <= 1) {
      alert(T('最後の 1 ページは削除できません。'));
      return;
    }
    var n = data.shortcuts.filter(function (s) { return s.page === page.id; }).length;
    if (!confirm(T('ページ「') + page.name + T('」を削除しますか？\n中のアイコン ') + n + T(' 個も削除されます。\n（削除のあと 10 秒間は「元に戻す」で戻せます）'))) return;
    var snap = snapshot();
    var i = data.pages.indexOf(page);
    data.pages = data.pages.filter(function (p) { return p.id !== page.id; });
    data.shortcuts = data.shortcuts.filter(function (s) { return s.page !== page.id; });
    if (selectedPageId === page.id) selectedPageId = data.pages[Math.max(0, i - 1)].id;
    commit();
    offerUndo(T('ページ「') + page.name + T('」を削除しました。'), snap);
  }

  // タイルを押した・Enter を押したとき
  function activateTile(tile, forceNew) {
    if (tile.classList.contains('add')) { openShortcutDialog(null, tile.dataset.add); return; }
    if (tile.dataset.folder) { openFolder(tile.dataset.folder); return; }
    var s = scById(tile.dataset.id);
    if (s) useShortcut(s, forceNew);
  }
  function tileMenu(tile, x, y) {
    if (tile.dataset.folder) {
      var f = folderById(tile.dataset.folder);
      if (f) showFolderMenu(f, x, y);
      return;
    }
    var s = scById(tile.dataset.id);
    if (s) showContextMenu(s, x, y);
  }

  function setupPages() {
    var wrap = $('#pages');

    wrap.addEventListener('click', function (e) {
      var qb = e.target.closest('[data-quick]');
      if (qb) { data.settings.quick = qb.dataset.quick; commit(); return; }
      if (e.target.closest('.quick-off')) {
        data.settings.quick = 'off';
        commit();
        toast(T('「最近使った」の列を隠しました。設定の「表示」で戻せます。'), 5000);
        return;
      }
      var tile = e.target.closest('.tile');
      if (tile) { activateTile(tile, e.ctrlKey || e.metaKey); return; }
      var sec = e.target.closest('.page');
      if (!sec) return;
      var page = pageById(sec.dataset.id);
      if (e.target.closest('.rename')) { startRename(sec, $('h2', sec), page); return; }
      if (e.target.closest('.delpage')) { deletePage(page); return; }
      if (e.target.closest('.pg-prev')) { stepPage(-1); return; }
      if (e.target.closest('.pg-next')) { stepPage(1); return; }
    });
    // キーボードでも開ける（Enter / Space で開く、Shift+F10 か メニューキーで右クリックメニュー）
    wrap.addEventListener('keydown', function (e) {
      var tile = e.target.closest && e.target.closest('.tile');
      if (!tile || e.target !== tile) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activateTile(tile, e.ctrlKey || e.metaKey);
      } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
        if (tile.classList.contains('add')) return;
        e.preventDefault();
        var r = tile.getBoundingClientRect();
        tileMenu(tile, r.left + 10, r.bottom - 6);
      }
    });
    wrap.addEventListener('mousedown', function (e) {
      if (e.button === 1 && e.target.closest('.tile')) e.preventDefault(); // 自動スクロールを出さない
    });
    wrap.addEventListener('auxclick', function (e) {
      if (e.button !== 1) return;
      var tile = e.target.closest('.tile');
      if (!tile || tile.classList.contains('add') || tile.dataset.folder) return;
      var s = scById(tile.dataset.id);
      if (s) { e.preventDefault(); useShortcut(s, true); }
    });
    wrap.addEventListener('contextmenu', function (e) {
      var tile = e.target.closest('.tile');
      if (!tile || tile.classList.contains('add')) return;
      e.preventDefault();
      tileMenu(tile, e.clientX, e.clientY);
    });

    // 並べ替え・移動・フォルダーにまとめる
    wrap.addEventListener('dragstart', function (e) {
      var tile = e.target.closest('.tile');
      if (!tile || tile.classList.contains('add') || tile.getAttribute('draggable') !== 'true') { e.preventDefault(); return; }
      dragKind = tile.dataset.folder ? 'folder' : 'sc';
      dragId = tile.dataset.folder || tile.dataset.id;
      tile.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragKind);
    });
    wrap.addEventListener('dragend', function () {
      dragKind = null; dragId = null;
      $$('.tile.dragging').forEach(function (t) { t.classList.remove('dragging'); });
      clearDropMarks();
    });
    wrap.addEventListener('dragover', function (e) {
      var sec = e.target.closest('.page');
      if (!sec) return;
      if (dragKind === 'sc' || dragKind === 'folder') {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        clearDropMarks();
        var pos = dropPosition(e);
        if (pos.into) pos.into.classList.add('drop-into');
        else if (pos.before) pos.before.classList.add('drop-before');
        else sec.classList.add('drop-into');
      } else if (!dragKind && isFileDrag(e)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        clearDropMarks();
        sec.classList.add('drop-into');
      }
    });
    wrap.addEventListener('dragleave', function (e) {
      if (!e.relatedTarget || !wrap.contains(e.relatedTarget)) clearDropMarks();
    });
    wrap.addEventListener('drop', function (e) {
      var sec = e.target.closest('.page');
      clearDropMarks();
      if (!sec) return;
      e.preventDefault();
      if ((dragKind === 'sc' || dragKind === 'folder') && dragId) {
        var pos = dropPosition(e);
        var beforeId = anchorId(pos.before);
        if (pos.into) mergeInto(dragId, pos.into);
        else if (dragKind === 'folder') moveFolder(dragId, sec.dataset.id, beforeId);
        else if (beforeId !== dragId) moveShortcut(dragId, sec.dataset.id, beforeId);
      } else if (!dragKind && isFileDrag(e)) {
        dropFiles(e, sec.dataset.id);
      }
      dragKind = null; dragId = null;
    });
  }

  // マウスの位置から「どのタイルの前に入れるか」「どのタイルに重ねるか」を決める
  function dropPosition(e) {
    var tile = e.target.closest('.tile');
    if (!e.target.closest('.page') || !tile || tile.classList.contains('add') || tile.classList.contains('in-folder')) return { before: null };
    var r = tile.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width;
    var self = (dragKind === 'sc' && tile.dataset.id === dragId) || (dragKind === 'folder' && tile.dataset.folder === dragId);
    // ショートカットをタイルの真ん中に重ねたらフォルダーにまとめる
    if (dragKind === 'sc' && !self && x > 0.28 && x < 0.72) return { before: null, into: tile };
    if (x < 0.5) return { before: tile };
    var next = tile.nextElementSibling;
    while (next && next.classList.contains('in-folder')) next = next.nextElementSibling;
    return { before: next && !next.classList.contains('add') ? next : null };
  }
  // タイルの位置を表すショートカットの id（フォルダーなら最初の中身）
  function anchorId(tile) {
    if (!tile) return null;
    if (tile.dataset.folder) {
      var k = folderItems(tile.dataset.folder)[0];
      return k ? k.id : null;
    }
    return tile.dataset.id || null;
  }

  /* ===================================================================
   * フォルダーの中身（ポップアップ）
   * =================================================================== */
  var openFolderId = null;
  function openFolder(fid, focusName) {
    hideContextMenu();
    if (!folderById(fid)) return;
    openFolderId = fid;
    renderFolder();
    $('#dlgFolder').classList.remove('hidden');
    if (focusName) { $('#fdName').focus(); $('#fdName').select(); }
    else {
      var first = $('#fdGrid .tile');
      if (first) first.focus();
    }
  }
  function closeFolder() {
    openFolderId = null;
    $('#dlgFolder').classList.add('hidden');
  }
  function renderFolder() {
    if (!openFolderId) return;
    var f = folderById(openFolderId);
    if (!f) { closeFolder(); return; }
    var kids = folderItems(f.id);
    if (document.activeElement !== $('#fdName')) $('#fdName').value = f.name;
    $('#fdCount').textContent = kids.length + T(' 個');
    var grid = $('#fdGrid');
    grid.textContent = '';
    kids.forEach(function (s) { grid.appendChild(tileEl(s)); });
  }
  function setupFolder() {
    var ov = $('#dlgFolder');
    var grid = $('#fdGrid');
    var name = $('#fdName');
    function saveName() {
      var f = folderById(openFolderId);
      if (!f) return;
      var v = name.value.trim().slice(0, 60) || T('フォルダー');
      if (v !== f.name) { f.name = v; commit(); }
      name.value = v;
    }
    name.addEventListener('change', saveName);
    name.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveName(); name.blur(); }
    });
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) { saveName(); closeFolder(); } });
    $('#btnFdClose').addEventListener('click', function () { saveName(); closeFolder(); });
    $('#btnFdUngroup').addEventListener('click', function () { ungroupFolder(openFolderId); });

    grid.addEventListener('click', function (e) {
      var tile = e.target.closest('.tile');
      if (tile) activateTile(tile, e.ctrlKey || e.metaKey);
    });
    grid.addEventListener('keydown', function (e) {
      var tile = e.target.closest && e.target.closest('.tile');
      if (!tile || e.target !== tile) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateTile(tile, e.ctrlKey || e.metaKey); }
      else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
        e.preventDefault();
        var r = tile.getBoundingClientRect();
        tileMenu(tile, r.left + 10, r.bottom - 6);
      }
    });
    grid.addEventListener('mousedown', function (e) { if (e.button === 1 && e.target.closest('.tile')) e.preventDefault(); });
    grid.addEventListener('auxclick', function (e) {
      if (e.button !== 1) return;
      var tile = e.target.closest('.tile');
      var s = tile && scById(tile.dataset.id);
      if (s) { e.preventDefault(); useShortcut(s, true); }
    });
    grid.addEventListener('contextmenu', function (e) {
      var tile = e.target.closest('.tile');
      if (!tile) return;
      e.preventDefault();
      tileMenu(tile, e.clientX, e.clientY);
    });

    // 中で並べ替え・外へ出す
    grid.addEventListener('dragstart', function (e) {
      var tile = e.target.closest('.tile');
      if (!tile) { e.preventDefault(); return; }
      dragKind = 'fsc';
      dragId = tile.dataset.id;
      tile.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'shortcut');
      $('#fdOut').classList.add('show');
    });
    function endDrag() {
      dragKind = null; dragId = null;
      $$('#fdGrid .tile.dragging').forEach(function (t) { t.classList.remove('dragging'); });
      $('#fdOut').classList.remove('show', 'over');
      clearDropMarks();
    }
    grid.addEventListener('dragend', endDrag);
    grid.addEventListener('dragover', function (e) {
      if (dragKind !== 'fsc') return;
      e.preventDefault();
      clearDropMarks();
      var b = folderDropBefore(e);
      if (b) b.classList.add('drop-before');
    });
    grid.addEventListener('drop', function (e) {
      if (dragKind !== 'fsc') return;
      e.preventDefault();
      var b = folderDropBefore(e);
      var s = scById(dragId);
      var beforeId = b ? b.dataset.id : null;
      endDrag();
      if (!s || beforeId === s.id) return;
      var kids = folderItems(s.folder);
      data.shortcuts.splice(data.shortcuts.indexOf(s), 1);
      var at = beforeId ? data.shortcuts.findIndex(function (x) { return x.id === beforeId; }) : -1;
      if (at < 0) {
        var last = kids.filter(function (k) { return k !== s; }).pop();
        at = last ? data.shortcuts.indexOf(last) + 1 : data.shortcuts.length;
      }
      data.shortcuts.splice(at, 0, s);
      commit();
    });
    var out = $('#fdOut');
    out.addEventListener('dragover', function (e) {
      if (dragKind !== 'fsc') return;
      e.preventDefault();
      out.classList.add('over');
    });
    out.addEventListener('dragleave', function () { out.classList.remove('over'); });
    out.addEventListener('drop', function (e) {
      if (dragKind !== 'fsc') return;
      e.preventDefault();
      var id = dragId;
      endDrag();
      takeOut(id);
    });
  }
  function folderDropBefore(e) {
    var tile = e.target.closest('#fdGrid .tile');
    if (!tile) return null;
    var r = tile.getBoundingClientRect();
    if (e.clientX < r.left + r.width / 2) return tile;
    return tile.nextElementSibling;
  }

  function isFileDrag(e) {
    var types = e.dataTransfer && e.dataTransfer.types;
    return !!types && Array.prototype.indexOf.call(types, 'Files') >= 0;
  }

  // エクスプローラーから落とされたファイル・フォルダー
  function dropFiles(e, pageId) {
    var dt = e.dataTransfer;
    var names = [];
    var folders = {};
    if (dt.items && dt.items.length) {
      Array.prototype.forEach.call(dt.items, function (it) {
        if (it.kind !== 'file') return;
        var f = it.getAsFile();
        var entry = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
        if (f && f.name) {
          names.push(f.name);
          if (entry && entry.isDirectory) folders[f.name] = true;
        }
      });
    } else {
      Array.prototype.forEach.call(dt.files || [], function (f) { names.push(f.name); });
    }
    if (!names.length) return;
    if (!TOKEN) {
      toast(T('ファイルの場所を調べるには補助スクリプトが必要です（helper/install.ps1 を実行してください）。'), 6000);
      return;
    }
    toast(T('ファイルの場所を探しています…'), 20000);
    callHelper('find', { names: names }, 20000).then(function (r) {
      var added = 0, skipped = 0, missing = 0, newIds = [];
      names.forEach(function (n, i) {
        var p = normalizeTarget(r.paths[i] || '');
        if (!p) { missing++; return; }
        if (folders[n] && !/\\$/.test(p) && fileKind(p) !== 'folder') p += '\\';
        if (targetExists(p)) { skipped++; return; }
        var ns = newShortcut(p, pageId);
        data.shortcuts.push(ns);
        newIds.push(ns.id);
        added++;
      });
      if (added) commit();
      newIds.forEach(function (id) { fetchAppIcon(id); });
      var msg = added + T(' 件追加しました。');
      if (skipped) msg += T('登録済みの ') + skipped + T(' 件は飛ばしました。');
      if (missing) msg += missing + T(' 件は場所が見つかりませんでした。');
      toast(msg, 6000);
    }).catch(function (err) { toast(helperErrorMessage(err), 6000); });
  }

  function newShortcut(target, pageId) {
    var name = defaultName(target);
    if (fileKind(target) === 'folder' && /\\$/.test(target) && !/^[a-zA-Z]:\\$/.test(target)) name = leafName(target);
    return { id: uid(), name: name, target: target, page: pageId, iconText: '', iconImg: '', iconSvg: null, color: '', hotkey: '', folder: '', uses: 0, last: 0 };
  }

  /* ===================================================================
   * 右クリックメニュー
   * =================================================================== */
  function hideContextMenu() { $('#ctxMenu').classList.add('hidden'); }

  // メニューを作る: build(item, sep, list) の中で項目を足す
  function openMenu(x, y, build) {
    var m = $('#ctxMenu');
    m.textContent = '';
    function btn(icon, label, fn, cls) {
      return el('button', {
        type: 'button', class: cls || '', role: 'menuitem',
        onclick: function () { hideContextMenu(); fn(); }
      }, [svgIcon(icon), el('span', { text: label })]);
    }
    build({
      item: function (icon, label, fn, cls) { m.appendChild(btn(icon, label, fn, cls)); },
      sep: function () { m.appendChild(el('div', { class: 'sep' })); },
      list: function (entries) {   // entries: [[icon, label, fn], ...]（多いときはスクロール）
        if (!entries.length) return;
        var box = el('div', { class: 'movelist' });
        entries.forEach(function (en) { box.appendChild(btn(en[0], en[1], en[2])); });
        m.appendChild(box);
      }
    });
    m.classList.remove('hidden');
    var w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(4, Math.min(x, window.innerWidth - w - 6)) + 'px';
    m.style.top = Math.max(4, Math.min(y, window.innerHeight - h - 6)) + 'px';
    var first = m.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }

  function showContextMenu(s, x, y) {
    openMenu(x, y, function (mm) {
      mm.item('external', T('新しいタブで開く'), function () { useShortcut(s, true); });
      if (isLocal(s.target) && fileKind(s.target) !== 'folder' && TOKEN && data.settings.useHelper) {
        mm.item('image', T('アプリのアイコンを使う'), function () {
          toast(T('アイコンを取り出しています…'), 15000);
          fetchAppIcon(s.id, true).then(function (ok) { toast(ok ? T('アイコンを設定しました。') : T('アイコンを取り出せませんでした。')); });
        });
      }
      mm.item('copy', isLocal(s.target) ? T('パスをコピー') : T('URL をコピー'), function () {
        navigator.clipboard.writeText(s.target).then(function () { toast(T('コピーしました。')); }, function () { toast(T('コピーできませんでした。')); });
      });
      mm.item('pencil', T('編集'), function () { openShortcutDialog(s, s.page); });
      mm.sep();
      if (s.folder) {
        mm.item('folder-out', T('フォルダーから出す'), function () { takeOut(s.id); });
      } else {
        mm.item('folder-plus', T('新しいフォルダーに入れる'), function () { newFolderWith(s); });
        var here = data.folders.filter(function (f) {
          var k = folderItems(f.id)[0];
          return k && k.page === s.page;
        });
        mm.list(here.map(function (f) {
          return ['folder', T('「') + f.name + T('」に入れる'), function () {
            var t = $('.tile.folder[data-folder="' + f.id + '"]');
            if (t) mergeInto(s.id, t);
          }];
        }));
      }
      var others = data.pages.filter(function (p) { return p.id !== s.page; });
      if (others.length) {
        mm.sep();
        mm.list(others.map(function (p) {
          return ['arrow-right', T('「') + p.name + T('」へ移動'), function () { moveShortcut(s.id, p.id, null); }];
        }));
      }
      mm.sep();
      mm.item('trash', T('削除'), function () {
        var snap = snapshot();
        data.shortcuts = data.shortcuts.filter(function (x) { return x.id !== s.id; });
        commit();
        offerUndo(T('「') + s.name + T('」を削除しました。'), snap);
      }, 'danger');
    });
  }

  function showFolderMenu(f, x, y) {
    openMenu(x, y, function (mm) {
      mm.item('folder', T('開く'), function () { openFolder(f.id); });
      mm.item('pencil', T('名前を変更'), function () { openFolder(f.id, true); });
      mm.item('folder-out', T('フォルダーを解除（中身はページに戻す）'), function () { ungroupFolder(f.id); });
      var k = folderItems(f.id)[0];
      var others = data.pages.filter(function (p) { return !k || p.id !== k.page; });
      if (others.length) {
        mm.sep();
        mm.list(others.map(function (p) {
          return ['arrow-right', T('「') + p.name + T('」へ移動'), function () { moveFolder(f.id, p.id, null); }];
        }));
      }
      mm.sep();
      mm.item('trash', T('中身ごと削除'), function () { deleteFolder(f.id); }, 'danger');
    });
  }

  function setupContextMenu() {
    var m = $('#ctxMenu');
    document.addEventListener('mousedown', function (e) { if (!m.contains(e.target)) hideContextMenu(); });
    // メニュー内をホイールで動かしても閉じない
    document.addEventListener('wheel', function (e) { if (!m.contains(e.target)) hideContextMenu(); }, { passive: true });
    window.addEventListener('resize', hideContextMenu);
    window.addEventListener('blur', hideContextMenu);
  }

  /* ===================================================================
   * 検索とキー操作
   * =================================================================== */
  // 「n 검색어」のように頭文字＋空白で始まるときは、そのエンジンでの Web 検索（絞り込みはしない）
  function enginePrefix(v) {
    var m = /^([a-z])\s+(\S.*)$/i.exec(v);
    if (!m) return null;
    var k = m[1].toLowerCase();
    for (var id in ENGINES) if (ENGINES[id].key === k) return { engine: id, q: m[2] };
    return null;
  }
  // 検索欄の文字に合うショートカット
  function searchHits(q) {
    q = q.trim().toLowerCase();
    if (!q || enginePrefix(q)) return [];
    return data.shortcuts.filter(function (s) { return s.name.toLowerCase().indexOf(q) >= 0 || s.target.toLowerCase().indexOf(q) >= 0; });
  }
  function webSearch(engine, q) {
    var e = ENGINES[engine] || ENGINES.google;
    openUrl(e.url + encodeURIComponent(q), data.settings.newTab);
  }

  function applySearch() {
    var raw = $('#search').value.trim();
    var pre = enginePrefix(raw);
    var q = pre ? '' : raw.toLowerCase();
    document.body.classList.toggle('searching', !!q);
    var hits = searchHits(raw);
    var only = hits.length === 1 ? hits[0].id : '';
    $$('.tile.only-hit').forEach(function (t) { t.classList.remove('only-hit'); });
    if (only) $$('.tile[data-id="' + only + '"]').forEach(function (t) { t.classList.add('only-hit'); });
    var tag = $('#searchEngine');
    tag.textContent = pre ? ENGINES[pre.engine].name : only ? T('Enter で開く') : ENGINES[data.settings.engine].name;
    tag.classList.toggle('open-hit', !pre && !!only);
    var byId = {};
    data.shortcuts.forEach(function (s) { byId[s.id] = s; });
    function hit(s) { return s && (s.name.toLowerCase().indexOf(q) >= 0 || s.target.toLowerCase().indexOf(q) >= 0); }
    $$('.page').forEach(function (sec) {
      var shown = 0;
      $$('.tile', sec).forEach(function (t) {
        if (t.classList.contains('add') || t.classList.contains('folder')) { t.classList.toggle('hidden', !!q); return; }
        var h;
        if (t.classList.contains('in-folder')) h = !!q && hit(byId[t.dataset.id]);   // フォルダーの中身は検索のときだけ
        else h = !q || hit(byId[t.dataset.id]);
        t.classList.toggle('hidden', !h);
        if (h) shown++;
      });
      sec.classList.toggle('hidden', !!q && shown === 0);
    });
  }

  function setupSearch() {
    var input = $('#search');
    input.addEventListener('input', applySearch);
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        var q = input.value.trim();
        if (!q) return;
        e.preventDefault();
        var pre = enginePrefix(q);
        if (pre) { webSearch(pre.engine, pre.q); return; }
        // 合うショートカットが 1 つだけなら、それを開く（Shift+Enter なら Web 検索）
        var hits = searchHits(q);
        if (hits.length === 1 && !e.shiftKey) { useShortcut(hits[0], false); return; }
        var t = !e.shiftKey && normalizeTarget(q);
        if (t) openTarget(t, false);
        else webSearch(data.settings.engine, q);
      } else if (e.key === 'ArrowDown') {
        // 下矢印で、見えている最初のアイコンへ
        var first = $$('.tile:not(.hidden):not(.add)').filter(function (x) { return x.offsetParent; })[0];
        if (first) { e.preventDefault(); first.focus(); }
      } else if (e.key === 'Escape') {
        input.value = '';
        applySearch();
        input.blur();
      }
    });
  }

  // キーの組み合わせを「Ctrl+Alt+Shift+キー」の形の文字にする
  function comboFromEvent(e) {
    if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'Process', 'Dead', 'Unidentified'].indexOf(e.key) >= 0) return '';
    var key;
    var c = e.code || '';
    if (/^Key[A-Z]$/.test(c)) key = c.slice(3);
    else if (/^Digit\d$/.test(c)) key = c.slice(5);
    else if (/^Numpad\d$/.test(c)) key = c.slice(6);
    else if (/^F\d{1,2}$/.test(e.key)) key = e.key;
    else if (e.key && e.key.length === 1 && e.key !== ' ') key = e.key.toUpperCase();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Insert'].indexOf(e.key) >= 0) key = e.key;
    else return '';
    var parts = [];
    if (e.ctrlKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');
    parts.push(key);
    return parts.join('+');
  }

  // そのキーを使っているショートカット（exceptId は除く）
  function hotkeyOwner(combo, exceptId) {
    for (var i = 0; i < data.shortcuts.length; i++) {
      var x = data.shortcuts[i];
      if (x.hotkey === combo && x.id !== exceptId) return x;
    }
    return null;
  }

  function isOpen(sel) { return !$(sel).classList.contains('hidden'); }

  function anyDialogOpen() {
    return ['#dlgShortcut', '#dlgSettings', '#dlgFolder', '#dlgBookmarks', '#dlgCheck'].some(isOpen);
  }

  function isTyping(t) {
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  function setupKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.isComposing || e.repeat) return;
      if (e.key === 'Escape') {
        var menuOpen = isOpen('#ctxMenu');
        hideContextMenu();
        if (menuOpen) return;
        if (isOpen('#dlgBookmarks')) { $('#dlgBookmarks').classList.add('hidden'); return; }
        if (isOpen('#dlgCheck')) { $('#dlgCheck').classList.add('hidden'); return; }
        if (isOpen('#dlgShortcut')) { closeShortcutDialog(); return; }
        if (isOpen('#dlgSettings')) { closeSettings(); return; }
        if (isOpen('#dlgFolder')) { $('#fdName').blur(); closeFolder(); return; }
      }
      if (anyDialogOpen()) return; // ダイアログが開いている間は反応しない
      var typing = isTyping(e.target);
      if (e.key === '/' && !typing && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        $('#search').focus();
        return;
      }
      var combo = comboFromEvent(e);
      if (!combo) return;
      if (typing && !e.ctrlKey && !e.altKey) return; // 入力中は Ctrl / Alt 付きだけ
      var s = hotkeyOwner(combo, null);
      if (s) {
        e.preventDefault();
        useShortcut(s, false);
        return;
      }
      // ページめくりのときは PageUp / PageDown でページを切り替える
      if (tabsMode() && !typing && (combo === 'PageUp' || combo === 'PageDown')) {
        e.preventDefault();
        stepPage(combo === 'PageDown' ? 1 : -1);
      }
    });
  }

  /* ===================================================================
   * ショートカットの追加・編集ダイアログ
   * =================================================================== */
  var dlg = null; // { id, nameTouched, iconText, iconImg, color, fetchSeq }

  function openShortcutDialog(sc, pageId) {
    hideContextMenu();
    dlg = {
      id: sc ? sc.id : null,
      nameTouched: !!sc,
      iconText: sc ? sc.iconText : '',
      iconImg: sc ? sc.iconImg : '',
      iconSvg: sc ? sc.iconSvg : null,
      color: sc ? sc.color : '',
      previewTarget: sc ? sc.target : '',
      fetchSeq: 0
    };
    $('#scTitle').textContent = sc ? T('ショートカットを編集') : T('ショートカット追加');
    $('#scTarget').value = sc ? sc.target : '';
    $('#scName').value = sc ? sc.name : '';
    $('#scHotkey').value = sc ? sc.hotkey : '';
    $('#scIconText').value = dlg.iconText;
    $('#scIconSearch').value = '';
    $('#scErr').classList.add('hidden');
    $('#scHotkeyErr').classList.add('hidden');

    var sel = $('#scPage');
    sel.textContent = '';
    data.pages.forEach(function (p) {
      var o = el('option', { value: p.id, text: p.name });
      if (p.id === pageId) o.selected = true;
      sel.appendChild(o);
    });

    $('#btnPickFile').disabled = !TOKEN;
    $('#btnPickFolder').disabled = !TOKEN;
    $('#scPickNote').textContent = TOKEN
      ? T('Excel・Word などのファイルやフォルダは、エクスプローラーからページへドラッグ＆ドロップしても追加できます。')
      : T('「ファイルを選ぶ」「フォルダを選ぶ」とドラッグ＆ドロップでの追加には補助スクリプトが必要です（helper/install.ps1）。パスは手で入力しても登録できます。');

    $('#dlgShortcut').classList.remove('hidden');
    updateIconUI();
    renderPicker();
    $('#scTarget').focus();
  }

  function closeShortcutDialog() {
    $('#dlgShortcut').classList.add('hidden');
    dlg = null;
  }

  function dialogShortcut() {
    var t = dlg.previewTarget || '';
    var name = $('#scName').value.trim() || (t ? defaultName(t) : '?');
    return { name: name, target: t, iconText: dlg.iconText, iconImg: dlg.iconImg, iconSvg: dlg.iconSvg, color: dlg.color };
  }

  function updateIconUI() {
    if (!dlg) return;
    var prev = $('#scPreview');
    prev.textContent = '';
    var cur = dialogShortcut();
    var icon = iconEl(cur);
    if (!cur.target && !cur.iconText && !cur.iconImg && !cur.iconSvg) {
      icon.textContent = '?';
      icon.style.background = cur.color || '#94A3B8';
      icon.className = 'icon';
    }
    prev.appendChild(icon);

    markPickerSelection();

    var sw = $('#scSwatches');
    sw.textContent = '';
    sw.appendChild(el('span', { class: 'small muted', text: T('色') }));
    SWATCHES.forEach(function (c) {
      sw.appendChild(el('button', {
        type: 'button', class: 'sw' + (dlg.color === c ? ' sel' : ''), title: c,
        style: 'background:' + c,
        onclick: function () { dlg.color = c; updateIconUI(); }
      }));
    });
    var picker = el('input', { type: 'color', title: T('自由な色'), 'aria-label': T('自由な色') });
    picker.value = dlg.color || '#0d9488';
    picker.addEventListener('input', function () { dlg.color = picker.value.toLowerCase(); updateIconUI(); });
    sw.appendChild(picker);
    sw.appendChild(el('button', {
      type: 'button', class: 'link', text: T('自動'),
      title: T('アイコンを自動に戻す'),
      onclick: function () {
        dlg.color = ''; dlg.iconText = ''; dlg.iconImg = ''; dlg.iconSvg = null;
        $('#scIconText').value = '';
        updateIconUI();
      }
    }));
    $('#btnClearImage').classList.toggle('hidden', !dlg.iconImg);
  }

  /* ----- アイコンの選択（Bootstrap Icons と絵文字）。ダイアログを開いたときだけ読み込む ----- */
  var iconLib = null;
  var iconLibLoading = null;
  var pickerTab = 'pop';
  var PICKER_MAX = 180;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { s.remove(); reject(new Error(src)); };
      document.head.appendChild(s);
    });
  }

  function loadIconLib() {
    if (iconLib) return Promise.resolve(iconLib);
    if (!iconLibLoading) {
      iconLibLoading = loadScript('icon-sets.js')
        .then(function () { return loadScript('vendor/bootstrap-icons/bi-data.js'); })
        .then(function () { return loadScript('avatars/index.js').catch(function () { /* キャラクターがなくても動く */ }); })
        .then(function () { return loadScript('icon-ko.js').catch(function () { /* 韓国語の検索語がなくても動く */ }); })
        .then(function () {
          var bi = window.MYLAUNCHER_BI || {};
          var ja = {};
          var sets = (window.MYLAUNCHER_ICON_SETS || []).map(function (set) {
            var list = [];
            set.icons.split('|').forEach(function (item) {
              var i = item.indexOf(':');
              var n = i < 0 ? item : item.slice(0, i);
              if (!bi[n]) return;
              list.push(n);
              if (i >= 0) ja[n] = (ja[n] ? ja[n] + ' ' : '') + item.slice(i + 1);
            });
            return { id: set.id, name: set.name, list: list };
          });
          var avatars = (window.MYLAUNCHER_AVATARS || []).filter(function (a) { return a && okIconImg(a.file); });
          var apps = (window.MYLAUNCHER_APP_ICONS || []).filter(function (a) { return a && okIconImg(a.file); });
          // 検索語: 日本語 + 韓国語（icon-ko.js で日本語の言葉ごとに置き換えたもの）
          var KO = window.MYLAUNCHER_ICON_KO || {};
          var koOf = function (text) {
            return text.split(/[\s（）]+/).map(function (w) { return KO[w] || ''; }).filter(Boolean).join(' ');
          };
          var kw = {}, ko = {};
          Object.keys(ja).forEach(function (n) { ko[n] = koOf(ja[n]); kw[n] = (ja[n] + ' ' + ko[n]).toLowerCase(); });
          avatars.forEach(function (a) { a.ko = koOf(a.name + ' ' + (a.kw || '')); a.koName = koOf(a.name); });
          iconLib = { sets: sets, emoji: window.MYLAUNCHER_EMOJI || [], avatars: avatars, apps: apps, bi: bi, ja: ja, ko: ko, kw: kw, count: Object.keys(bi).length };
          return iconLib;
        });
      iconLibLoading.catch(function () { iconLibLoading = null; });
    }
    return iconLibLoading;
  }

  // 「ブランド」に出す、この PC のアプリから取り出したロゴ
  function myAppLogos() {
    return data.appLogos.map(function (a) { return { file: a.img, name: a.name, kw: a.exe + ' ' + T('この PC'), exe: a.exe, mine: true }; });
  }

  function renderPicker() {
    if (!dlg) return;
    var box = $('#scCands'), tabs = $('#scIconTabs'), note = $('#scIconNote');
    if (!iconLib) {
      box.textContent = '';
      note.textContent = T('アイコンを読み込んでいます…');
      loadIconLib().then(renderPicker, function () { note.textContent = T('アイコンを読み込めませんでした（vendor/bootstrap-icons/ を確認してください）。'); });
      return;
    }
    var q = $('#scIconSearch').value.trim().toLowerCase();

    tabs.textContent = '';
    var tabList = iconLib.sets.slice(0, 1).concat(iconLib.avatars.length ? [{ id: 'chara', name: T('キャラクター') }] : [], iconLib.sets.slice(1), [{ id: 'emoji', name: T('絵文字') }]);
    tabList.forEach(function (set) {
      var on = !q && pickerTab === set.id;
      tabs.appendChild(el('button', {
        type: 'button', role: 'tab', class: 'chip' + (on ? ' active' : ''), 'aria-selected': on ? 'true' : 'false', text: T(set.name),
        onclick: function () { pickerTab = set.id; $('#scIconSearch').value = ''; renderPicker(); }
      }));
    });

    var names = [], emoji = [], charas = [], apps = [];
    if (q) {
      var words = q.split(/\s+/);
      var hit = function (n) {
        var hay = n + ' ' + (iconLib.kw[n] || '');
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      };
      names = Object.keys(iconLib.ja).filter(hit)
        .concat(Object.keys(iconLib.bi).filter(function (n) { return !iconLib.ja[n] && hit(n); }));
      var imgHit = function (a) {
        var hay = (a.name + ' ' + a.kw + ' ' + (a.ko || '')).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      };
      charas = iconLib.avatars.filter(imgHit);
      apps = iconLib.apps.concat(myAppLogos()).filter(imgHit);
    } else if (pickerTab === 'chara') {
      charas = iconLib.avatars;
    } else if (pickerTab === 'emoji') {
      emoji = iconLib.emoji;
    } else {
      var set = iconLib.sets.filter(function (x) { return x.id === pickerTab; })[0] || iconLib.sets[0];
      names = set ? set.list : [];
      if (set && set.id === 'brand') apps = iconLib.apps.concat(myAppLogos());
    }

    box.textContent = '';
    box.classList.toggle('charas', !q && pickerTab === 'chara');
    var bg = dlg.color || '#0F766E';
    charas.forEach(function (a) {
      box.appendChild(el('button', {
        type: 'button', class: 'cand chara', role: 'option', dataset: { img: a.file },
        title: LANG === 'ko' && a.koName ? a.koName : a.name, 'aria-label': LANG === 'ko' && a.koName ? a.koName : a.name
      }, [el('img', { src: a.file, alt: '', draggable: 'false' })]));
    });
    apps.forEach(function (a) {
      var label = LANG === 'ko' && a.ko ? a.ko : a.name;
      box.appendChild(el('button', {
        type: 'button', class: 'cand app' + (a.mine ? ' mine' : ''), role: 'option',
        dataset: a.mine ? { img: a.file, exe: a.exe } : { img: a.file },
        title: a.mine ? label + T('（この PC から取り出したロゴ。右クリックで外せます）') : label, 'aria-label': label
      }, [el('img', { src: a.file, alt: '', draggable: 'false' })]));
    });
    names.slice(0, PICKER_MAX).forEach(function (n) {
      var label = LANG === 'ko' && iconLib.ko[n] ? iconLib.ko[n].split(' ')[0] : iconLib.ja[n] ? iconLib.ja[n].split(' ')[0] : n;
      box.appendChild(el('button', {
        type: 'button', class: 'cand', role: 'option', dataset: { bi: n },
        title: label + T('（') + n + T('）'), 'aria-label': label, style: 'background:' + bg
      }, [biSvg(iconLib.bi[n])]));
    });
    emoji.forEach(function (c) {
      box.appendChild(el('button', {
        type: 'button', class: 'cand emoji', role: 'option', dataset: { emoji: c }, text: c, 'aria-label': c, style: 'background:' + bg
      }));
    });

    if (q) {
      var hits = names.length + charas.length + apps.length;
      note.textContent = hits
        ? hits + T(' 件') + (names.length > PICKER_MAX ? T('（先頭の ') + PICKER_MAX + T(' 件を表示。言葉を足すと絞り込めます）') : '')
        : T('見つかりませんでした。英語の名前（例: house, mail, cart）でも探せます。');
    } else {
      note.textContent = pickerTab === 'emoji'
        ? T('絵文字は「文字・絵文字」のアイコンとして使います。')
        : pickerTab === 'chara'
          ? T('キャラクターは背景の色ごと表示されます（下の色は使いません）。')
          : T('Bootstrap Icons の全 ') + iconLib.count + T(' 種類から検索できます（日本語・韓国語・英語）。');
    }
    markPickerSelection();
  }

  // 選んでいるアイコンに印を付け、背景を今の色に合わせる
  function markPickerSelection() {
    if (!dlg) return;
    var bg = dlg.color || '#0F766E';
    $$('#scCands .cand').forEach(function (b) {
      var on = b.dataset.img ? dlg.iconImg === b.dataset.img : !dlg.iconImg && (
        (b.dataset.bi && dlg.iconSvg && dlg.iconSvg.n === b.dataset.bi) ||
        (b.dataset.emoji && !dlg.iconSvg && dlg.iconText === b.dataset.emoji));
      b.classList.toggle('sel', !!on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (!b.dataset.img) b.style.background = bg;
    });
  }

  function pickCandidate(b) {
    if (!dlg || !b) return;
    if (b.dataset.img) {
      dlg.iconImg = b.dataset.img; dlg.iconSvg = null; dlg.iconText = '';
      $('#scIconText').value = '';
    } else if (b.dataset.bi && iconLib && iconLib.bi[b.dataset.bi]) {
      dlg.iconSvg = { n: b.dataset.bi, p: iconLib.bi[b.dataset.bi].slice() };
      dlg.iconText = ''; dlg.iconImg = '';
      $('#scIconText').value = '';
    } else if (b.dataset.emoji) {
      dlg.iconText = b.dataset.emoji; dlg.iconSvg = null; dlg.iconImg = '';
      $('#scIconText').value = b.dataset.emoji;
    }
    updateIconUI();
  }

  var iconSearchTimer = null;
  function setupIconPicker() {
    $('#scCands').addEventListener('click', function (e) { pickCandidate(e.target.closest('.cand')); });
    // 取り出したロゴは右クリックで「ブランド」から外せる（使っているショートカットのアイコンはそのまま）
    $('#scCands').addEventListener('contextmenu', function (e) {
      var b = e.target.closest('.cand.mine');
      if (!b) return;
      e.preventDefault();
      var a = data.appLogos.filter(function (x) { return x.exe === b.dataset.exe; })[0];
      if (!a || !confirm(T('「') + a.name + T('」のロゴを「ブランド」から外しますか？（使っているショートカットのアイコンはそのままです）'))) return;
      data.appLogos = data.appLogos.filter(function (x) { return x !== a; });
      save();
      renderPicker();
    });
    var search = $('#scIconSearch');
    search.addEventListener('input', function () {
      clearTimeout(iconSearchTimer);
      iconSearchTimer = setTimeout(renderPicker, 150);
    });
    search.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        clearTimeout(iconSearchTimer);
        renderPicker();
        pickCandidate($('#scCands .cand')); // Enter で先頭のアイコンを選ぶ
      }
    });
  }

  var targetTimer = null;
  function onTargetInput() {
    clearTimeout(targetTimer);
    $('#scErr').classList.add('hidden');
    // 打ちかけの URL へファビコンを取りに行かないよう、入力が止まってから表示を更新する
    targetTimer = setTimeout(function () {
      if (!dlg) return;
      var t = normalizeTarget($('#scTarget').value);
      dlg.previewTarget = t || '';
      if (!t) { updateIconUI(); return; }
      if (!dlg.nameTouched) $('#scName').value = defaultName(t);
      if (!/^https?:/.test(t)) { updateIconUI(); return; }
      var seq = ++dlg.fetchSeq;
      fetchPageInfo(t).then(function (info) {
        if (!dlg || seq !== dlg.fetchSeq) return;
        rememberFavicon(t, info.icon);
        if (!dlg.nameTouched && info.title) $('#scName').value = info.title.slice(0, 100);
        updateIconUI();
      }).catch(function () { /* 取れなければドメイン名のまま */ });
    }, 600);
  }

  function cropToSquare(file, size) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(img.naturalWidth, img.naturalHeight);
        var c = document.createElement('canvas');
        c.width = size; c.height = size;
        c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }

  function pickByHelper(mode) {
    var btns = [$('#btnPickFile'), $('#btnPickFolder')];
    btns.forEach(function (b) { b.disabled = true; });
    toast(mode === 'file' ? T('ファイルを選ぶ画面を開いています…') : T('フォルダを選ぶ画面を開いています…'), 4000);
    callHelper('pick', { mode: mode }, 180000).then(function (r) {
      var paths = r.paths.map(normalizeTarget).filter(Boolean);
      if (!dlg || !paths.length) return;
      if (mode === 'folder') paths = paths.map(function (p) { return /\\$/.test(p) || fileKind(p) === 'folder' ? p : p + '\\'; });
      $('#scTarget').value = paths[0];
      dlg.previewTarget = paths[0];
      if (!dlg.nameTouched) $('#scName').value = newShortcut(paths[0], '').name;
      updateIconUI();
      if (paths.length > 1) {
        // 2 つ目以降は同じページへそのまま追加する
        var pageId = $('#scPage').value;
        var added = 0;
        paths.slice(1).forEach(function (p) {
          if (targetExists(p)) return;
          data.shortcuts.push(newShortcut(p, pageId));
          added++;
        });
        if (added) commit();
        toast(T('ほかの ') + added + T(' 件はページへ追加しました。1 件目はこの画面で保存してください。'), 6000);
      }
    }).catch(function (err) { toast(helperErrorMessage(err), 6000); })
      .finally(function () { btns.forEach(function (b) { b.disabled = !TOKEN; }); });
  }

  function saveShortcutDialog() {
    var err = $('#scErr');
    err.classList.add('hidden');
    var target = normalizeTarget($('#scTarget').value);
    if (!target) {
      err.textContent = $('#scTarget').value.trim()
        ? T('URL かファイル・フォルダのパスとして使えない形式です（javascript: などは登録できません）。')
        : T('URL またはパスを入力してください。');
      err.classList.remove('hidden');
      $('#scTarget').focus();
      return;
    }
    var hk = $('#scHotkey').value;
    if (hk) {
      var dup = hotkeyOwner(hk, dlg.id);
      if (dup) {
        err.textContent = T('ショートカットキー ') + hk + T(' は「') + dup.name + T('」で使われています。');
        err.classList.remove('hidden');
        return;
      }
    }
    var pageId = $('#scPage').value;
    var name = $('#scName').value.trim().slice(0, 100) || newShortcut(target, pageId).name;
    var iconText = $('#scIconText').value.trim().slice(0, 8);
    var savedId = null;
    if (dlg.id) {
      var s = scById(dlg.id);
      if (!s) { closeShortcutDialog(); return; }
      var pageChanged = s.page !== pageId;
      if (s.target !== target) delete brokenIds[s.id];
      s.name = name; s.target = target; s.hotkey = hk;
      s.iconText = iconText; s.iconImg = dlg.iconImg; s.iconSvg = dlg.iconSvg; s.color = dlg.color;
      savedId = s.id;
      if (pageChanged) {
        closeShortcutDialog();
        moveShortcut(s.id, pageId, null);
        fetchAppIcon(savedId);
        return;
      }
    } else {
      var ns = newShortcut(target, pageId);
      ns.name = name; ns.hotkey = hk;
      ns.iconText = iconText; ns.iconImg = dlg.iconImg; ns.iconSvg = dlg.iconSvg; ns.color = dlg.color;
      data.shortcuts.splice(insertIndex(pageId, null), 0, ns);   // ページの最後に入れる
      savedId = ns.id;
    }
    closeShortcutDialog();
    commit();
    fetchAppIcon(savedId);
  }

  function setupShortcutDialog() {
    setupIconPicker();
    $('#scTarget').addEventListener('input', onTargetInput);
    $('#scName').addEventListener('input', function () { if (dlg) { dlg.nameTouched = true; updateIconUI(); } });
    $('#scIconText').addEventListener('input', function () {
      if (!dlg) return;
      dlg.iconText = $('#scIconText').value.trim().slice(0, 8);
      if (dlg.iconText) { dlg.iconImg = ''; dlg.iconSvg = null; }
      updateIconUI();
    });

    var hkInput = $('#scHotkey');
    hkInput.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') return;
      if (e.key === 'Escape') return; // ダイアログを閉じる
      e.preventDefault();
      e.stopPropagation();
      var err = $('#scHotkeyErr');
      err.classList.add('hidden');
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        hkInput.value = '';
        return;
      }
      var combo = comboFromEvent(e);
      if (!combo) return;
      if (combo === '/') {
        err.textContent = T('「/」は検索欄への移動に使うため登録できません。');
        err.classList.remove('hidden');
        return;
      }
      var dup = hotkeyOwner(combo, dlg ? dlg.id : null);
      if (dup) {
        err.textContent = combo + T(' は「') + dup.name + T('」で使われています。このままでは保存できません。');
        err.classList.remove('hidden');
      }
      hkInput.value = combo;
    });

    $('#btnPickFile').addEventListener('click', function () { pickByHelper('file'); });
    $('#btnPickFolder').addEventListener('click', function () { pickByHelper('folder'); });

    $('#btnPickImage').addEventListener('click', function () { $('#scImageFile').click(); });
    $('#scImageFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f || !dlg) return;
      cropToSquare(f, 96).then(function (url) {
        if (!dlg) return;
        dlg.iconImg = url;
        dlg.iconSvg = null;
        updateIconUI();
      }).catch(function () { toast(T('画像を読み込めませんでした。')); });
    });
    $('#btnClearImage').addEventListener('click', function () { if (dlg) { dlg.iconImg = ''; updateIconUI(); } });

    $('#btnScCancel').addEventListener('click', closeShortcutDialog);
    $('#btnScSave').addEventListener('click', saveShortcutDialog);
    $('#dlgShortcut').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT' && e.target.id !== 'scHotkey' && e.target.id !== 'scIconSearch') {
        e.preventDefault();
        saveShortcutDialog();
      }
    });
  }

  /* ===================================================================
   * タスク
   * =================================================================== */
  var taskFilter = 'all';
  var openMemos = {};
  var dpOptions = {
    language: LANG, format: 'yyyy-mm-dd', todayHighlight: true, clearBtn: true,
    autoclose: true, orientation: 'bottom auto', weekStart: 0
  };

  function stars(p) {
    var label = [T('低'), T('中'), T('高')][p];
    var s = el('button', { type: 'button', class: 'stars', title: T('重要度: ') + label + T('（クリックで変更）'), 'aria-label': T('重要度: ') + label + T('。クリックで変更') });
    for (var i = 0; i < 3; i++) s.appendChild(svgIcon('star', i <= p ? '' : 'off'));
    return s;
  }

  // 締切が近づくほど怒っていく顔（Google の Noto Emoji。動く版は vendor/noto-emoji/*.webp、止まった版は *.svg）
  function dueInfo(t) {
    if (t.done) return { face: '2705', text: T('完了'), cls: '' };
    if (!t.due) return { face: '', text: '', cls: '' };
    var n = daysUntil(t.due);
    if (n >= 8) return { face: '1f60a', text: T('あと ') + n + T(' 日'), cls: '' };
    if (n >= 4) return { face: '1f642', text: T('あと ') + n + T(' 日'), cls: '' };
    if (n >= 2) return { face: '1f61f', text: T('あと ') + n + T(' 日'), cls: 'warn' };
    if (n === 1) return { face: '1f620', text: T('明日が締切'), cls: 'warn' };
    if (n === 0) return { face: '1f621', text: T('今日が締切'), cls: 'bad' };
    if (n >= -2) return { face: '1f92c', text: T('締切を ') + (-n) + T(' 日過ぎています'), cls: 'bad' };
    return { face: '1f47f', text: T('締切を ') + (-n) + T(' 日過ぎています'), cls: 'bad' };
  }

  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function faceEl(info) {
    var box = el('div', { class: 'face', title: info.text, 'aria-hidden': 'true' });
    if (!info.face) return box;
    var still = 'vendor/noto-emoji/' + info.face + '.svg';
    // 完了の印は動かさない。動きを減らす設定の PC でも止まった絵にする
    var anim = info.face !== '2705' && !(reduceMotion && reduceMotion.matches);
    var img = el('img', { src: anim ? 'vendor/noto-emoji/' + info.face + '.webp' : still, alt: '', draggable: 'false' });
    img.onerror = function () { if (img.getAttribute('src') !== still) img.src = still; };
    box.appendChild(img);
    return box;
  }

  function gcalUrl(t) {
    var start = t.due.replace(/-/g, '');
    var d = new Date(t.due + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    var end = ymd(d).replace(/-/g, '');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text=' + encodeURIComponent(t.text)
      + '&dates=' + start + '/' + end
      + (RRULES[t.repeat] ? '&recur=' + encodeURIComponent('RRULE:' + RRULES[t.repeat]) : '')
      + (t.memo ? '&details=' + encodeURIComponent(t.memo.slice(0, 1500)) : '');
  }
  var RRULES = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY' };
  function repeatOptions(sel, value) {
    sel.textContent = '';
    REPEATS.forEach(function (r) {
      var o = el('option', { value: r, text: REPEAT_NAMES[r] });
      if (r === value) o.selected = true;
      sel.appendChild(o);
    });
    return sel;
  }

  function sortWithDue(a, b) {
    if (a.due !== b.due) return a.due < b.due ? -1 : 1;
    if (a.done !== b.done) return a.done ? 1 : -1;
    return b.priority - a.priority || a.created - b.created;
  }
  // 締切日なしは、ドラッグで決めた順（order）
  function sortNoDue(a, b) {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return a.order - b.order || a.created - b.created;
  }
  function nextOrder(top) {
    var o = data.tasks.map(function (t) { return t.order; });
    return top ? Math.min.apply(null, o.concat([0])) - 1 : Math.max.apply(null, o.concat([-1])) + 1;
  }
  // 締切日なしのタスク id を、target の前（after なら後ろ）へ動かして番号を付け直す
  function moveTask(id, targetId, after) {
    var list = data.tasks.filter(function (t) { return !t.due; }).sort(sortNoDue);
    var moving = list.filter(function (t) { return t.id === id; })[0];
    if (!moving || id === targetId) return;
    list = list.filter(function (t) { return t.id !== id; });
    var i = list.findIndex(function (t) { return t.id === targetId; });
    if (i < 0) return;
    list.splice(after ? i + 1 : i, 0, moving);
    list.forEach(function (t, n) { t.order = n; });
    commit();
  }
  // 締切を先に延ばす: 今日 / 明日 / 来週の月曜 / 1 週間後（締切日から。過ぎていたら今日から）
  function postponeMenu(t, x, y) {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    function plus(base, n) { var d = new Date(base); d.setDate(d.getDate() + n); return ymd(d); }
    var base = t.due && t.due > todayYmd() ? new Date(t.due + 'T00:00:00') : today;
    var monday = plus(today, ((8 - today.getDay()) % 7) || 7);
    function set(v) {
      var snap = snapshot();
      t.due = v;
      commit();
      offerUndo(T('「') + t.text + T('」の締切を ') + v + T(' にしました。'), snap);
    }
    openMenu(x, y, function (mm) {
      if (t.due && t.due < todayYmd()) mm.item('calendar', T('今日'), function () { set(todayYmd()); });
      mm.item('calendar', T('明日'), function () { set(plus(today, 1)); });
      mm.item('calendar', T('来週の月曜'), function () { set(monday); });
      mm.item('calendar', T('1 週間後') + '（' + plus(base, 7) + '）', function () { set(plus(base, 7)); });
    });
  }

  function renderTasks() {
    var all = data.tasks;
    var open = all.filter(function (t) { return !t.done; }).length;
    $('#taskCount').textContent = T('残り ') + open + T(' 件 / 全 ') + all.length + T(' 件');
    $('#taskGcal').checked = data.settings.gcal;

    var q = $('#taskSearch').value.trim().toLowerCase();
    var list = all.filter(function (t) {
      if (taskFilter === 'open' && t.done) return false;
      if (taskFilter === 'done' && !t.done) return false;
      if (q && (t.text + '\n' + t.due + '\n' + t.memo).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var withDue = list.filter(function (t) { return t.due; }).sort(sortWithDue);
    var noDue = list.filter(function (t) { return !t.due; }).sort(sortNoDue);

    var box = $('#taskList');
    box.textContent = '';
    box.appendChild(el('div', { class: 'task-group-title' }, [svgIcon('alarm'), el('span', { text: T('締切日あり（') + withDue.length + T('）') })]));
    withDue.forEach(function (t) { box.appendChild(taskEl(t)); });
    box.appendChild(el('div', { class: 'task-group-title' }, [svgIcon('file-text'), el('span', { text: T('締切日なし（') + noDue.length + T('）') })]));
    noDue.forEach(function (t) { box.appendChild(taskEl(t)); });
    if (!list.length && (q || taskFilter !== 'all')) {
      box.appendChild(el('div', { class: 'empty-note', text: T('該当するタスクはありません。') }));
    }
  }

  function taskEl(t) {
    var info = dueInfo(t);
    var memoOpen = !!openMemos[t.id];
    // 操作のボタン（ふだんは隠し、行にマウスを乗せたとき・キーボードで入ったときに右上に出す）
    var movable = !t.due && !t.done;
    var acts = el('div', { class: 'acts' }, [
      movable ? taskActBtn('act-grip', 'grip', T('ドラッグで並べ替え（Alt+↑↓ でも動かせます）')) : null,
      taskActBtn('act-due', 'alarm', t.due ? T('締切日を変更') : T('締切日を設定')),
      t.done ? null : taskActBtn('act-later', 'postpone', T('締切を延ばす')),
      t.due ? taskActBtn('act-cal', 'calendar', T('カレンダー')) : null,
      taskActBtn('act-memo', 'note', t.memo ? T('メモあり') : T('メモ')),
      t.done ? null : el('label', { class: 'tact rep-btn', title: T('繰り返し') }, [
        svgIcon('repeat'),
        repeatOptions(el('select', { class: 'act-repeat', 'aria-label': T('「') + t.text + T('」の繰り返し') }), t.repeat)
      ])
    ]);
    var due = null;
    if (t.due) {
      due = el('div', { class: 'due ' + info.cls, text: T('締切 ') + t.due + (info.text ? T('（') + info.text + T('）') : '') });
      if (t.repeat) due.appendChild(el('span', { class: 'rep', title: T('完了にすると次の締切日に進みます') }, [svgIcon('repeat'), el('span', { text: REPEAT_NAMES[t.repeat] })]));
    }
    var body = el('div', { class: 'body' }, [
      el('div', { class: 'title' }, [stars(t.priority), el('span', { class: 'name', text: t.text, title: T('ダブルクリックで編集') }), memoMark(t)]),
      due,
      acts
    ]);
    if (memoOpen) {
      var ta = el('textarea', { class: 'memo', maxlength: '5000', placeholder: T('メモ（自動で保存されます）') });
      ta.value = t.memo;
      body.appendChild(ta);
      body.appendChild(iconBtn('link small act-memo-close', 'chevron-up', T('メモを閉じる')));
    }
    var cb = el('input', { type: 'checkbox', title: T('完了'), 'aria-label': T('「') + t.text + T('」を完了にする') });
    cb.checked = t.done;
    return el('div', { class: 'task' + (t.done ? ' done' : ''), dataset: { id: t.id } }, [
      cb,
      faceEl(info),
      body,
      el('button', { type: 'button', class: 'del', title: T('削除'), 'aria-label': T('「') + t.text + T('」を削除') }, [svgIcon('x')])
    ]);
  }

  function taskActBtn(cls, icon, label) {
    return el('button', { type: 'button', class: 'tact ' + cls, title: label, 'aria-label': label }, [svgIcon(icon)]);
  }
  // メモがあることは、名前の横の印でいつも見せる（押すとメモを開く）
  function memoMark(t) {
    return t.memo ? el('button', { type: 'button', class: 'memo-mark act-memo', title: T('メモあり'), 'aria-label': T('メモあり') }, [svgIcon('note')]) : null;
  }

  function taskById(id) {
    for (var i = 0; i < data.tasks.length; i++) if (data.tasks[i].id === id) return data.tasks[i];
    return null;
  }

  // 締切日をカレンダーで選ぶ（見えない入力欄を一時的に置いて使う）
  function pickDate(anchor, current, cb) {
    var r = anchor.getBoundingClientRect();
    var inp = el('input', {
      type: 'text',
      style: 'position:fixed;left:' + r.left + 'px;top:' + (r.bottom - 2) + 'px;width:1px;height:1px;opacity:0;border:0;padding:0'
    });
    inp.value = current || '';
    document.body.appendChild(inp);
    var $i = jq(inp);
    var picked = false;
    $i.datepicker(dpOptions)
      .on('changeDate', function (e) {
        if (picked) return;
        picked = true;
        cb(e.date ? ymd(e.date) : '');
      })
      .on('hide', function () {
        setTimeout(function () { $i.datepicker('destroy'); inp.remove(); }, 0);
      });
    if (current) $i.datepicker('update', current);
    $i.datepicker('show');
  }

  function setMemoBtn(open) {
    var b = $('#btnTaskMemo');
    b.textContent = '';
    b.appendChild(svgIcon(open ? 'chevron-up' : 'plus'));
    b.appendChild(el('span', { text: open ? T('メモを隠す') : T('メモを追加') }));
  }

  var memoTimer = null;
  function setupTasks() {
    var $due = jq('#taskDue');
    $due.datepicker(dpOptions);

    function addTask() {
      var text = $('#taskText').value.trim();
      if (!text) { $('#taskText').focus(); return; }
      var t = {
        id: uid(),
        text: text.slice(0, 300),
        done: false,
        due: /^\d{4}-\d{2}-\d{2}$/.test($('#taskDue').value) ? $('#taskDue').value : '',
        priority: clampInt($('#taskPriority').value, 0, 2, 1),
        created: Date.now(),
        memo: $('#taskMemo').value.slice(0, 5000),
        repeat: REPEATS.indexOf($('#taskRepeat').value) > 0 ? $('#taskRepeat').value : '',
        order: 0
      };
      t.order = nextOrder(t.priority === 2);
      if (t.repeat && !t.due) t.due = todayYmd();   // 繰り返しは締切日から数える
      data.tasks.push(t);
      if (t.due && data.settings.gcal) window.open(gcalUrl(t), '_blank', 'noopener');
      $('#taskText').value = '';
      $due.datepicker('clearDates');
      $('#taskDue').value = '';
      $('#taskPriority').value = '1';
      $('#taskRepeat').value = '';
      $('#taskMemo').value = '';
      $('#taskMemo').classList.add('hidden');
      setMemoBtn(false);
      commit();
      $('#taskText').focus();
    }

    $('#taskText').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addTask(); }
    });
    $('#btnAddTask').addEventListener('click', addTask);
    $('#btnTaskMemo').addEventListener('click', function () {
      var m = $('#taskMemo');
      var hide = !m.classList.contains('hidden');
      m.classList.toggle('hidden', hide);
      setMemoBtn(!hide);
      if (!hide) m.focus();
    });
    $('#taskGcal').addEventListener('change', function () {
      data.settings.gcal = this.checked;
      save();
    });
    $('#taskSearch').addEventListener('input', renderTasks);
    $$('.task-filter .chip').forEach(function (c) {
      c.addEventListener('click', function () {
        taskFilter = c.dataset.filter;
        $$('.task-filter .chip').forEach(function (x) { x.classList.toggle('active', x === c); });
        renderTasks();
      });
    });
    $('#btnClearDone').addEventListener('click', function () {
      var n = data.tasks.filter(function (t) { return t.done; }).length;
      if (!n) { toast(T('完了したタスクはありません。')); return; }
      var snap = snapshot();
      data.tasks = data.tasks.filter(function (t) { return !t.done; });
      commit();
      offerUndo(T('完了したタスク ') + n + T(' 件を削除しました。'), snap);
    });

    repeatOptions($('#taskRepeat'), '');

    var list = $('#taskList');
    list.addEventListener('change', function (e) {
      var row = e.target.closest('.task');
      var t = row && taskById(row.dataset.id);
      if (!t) return;
      if (e.target.classList.contains('act-repeat')) {
        t.repeat = REPEATS.indexOf(e.target.value) > 0 ? e.target.value : '';
        if (t.repeat && !t.due) t.due = todayYmd();
        commit();
        return;
      }
      if (e.target.type !== 'checkbox') return;
      // 繰り返しのタスクは、完了にすると次の締切日に進む（未完了のまま）
      if (e.target.checked && t.repeat && t.due) {
        var snap = snapshot();
        t.due = nextDue(t.due, t.repeat);
        commit();
        offerUndo(T('「') + t.text + T('」を完了しました。次の締切は ') + t.due + T(' です。'), snap);
        return;
      }
      t.done = e.target.checked;
      commit();
    });
    list.addEventListener('click', function (e) {
      var row = e.target.closest('.task');
      if (!row) return;
      var t = taskById(row.dataset.id);
      if (!t) return;
      if (e.target.closest('.del')) {
        var snap = snapshot();
        data.tasks = data.tasks.filter(function (x) { return x.id !== t.id; });
        delete openMemos[t.id];
        commit();
        offerUndo(T('タスク「') + t.text + T('」を削除しました。'), snap);
      } else if (e.target.closest('.stars')) {
        t.priority = (t.priority + 1) % 3;
        commit();
      } else if (e.target.closest('.act-due')) {
        pickDate(e.target, t.due, function (v) { t.due = v; commit(); });
      } else if (e.target.closest('.act-later')) {
        var r = e.target.closest('.act-later').getBoundingClientRect();
        postponeMenu(t, r.left, r.bottom + 4);
      } else if (e.target.closest('.act-cal')) {
        window.open(gcalUrl(t), '_blank', 'noopener');
      } else if (e.target.closest('.act-memo')) {
        openMemos[t.id] = !openMemos[t.id];
        renderTasks();
        if (openMemos[t.id]) {
          var ta = $('.task[data-id="' + t.id + '"] textarea');
          if (ta) ta.focus();
        }
      } else if (e.target.closest('.act-memo-close')) {
        delete openMemos[t.id];
        renderTasks();
      }
    });
    var dragTask = null;
    function clearDrop() { $$('.task.drop-before, .task.drop-after', list).forEach(function (r) { r.classList.remove('drop-before', 'drop-after'); }); }
    list.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('.act-grip');
      if (g) g.closest('.task').draggable = true;
    });
    list.addEventListener('dragstart', function (e) {
      var row = e.target.closest && e.target.closest('.task');
      if (!row || !row.draggable) return;
      dragTask = row.dataset.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'task');
      row.classList.add('dragging');
    });
    list.addEventListener('dragover', function (e) {
      if (!dragTask) return;
      var row = e.target.closest('.task');
      var t = row && taskById(row.dataset.id);
      if (!t || t.due || t.done || row.dataset.id === dragTask) return;
      e.preventDefault();
      var r = row.getBoundingClientRect();
      var after = e.clientY > r.top + r.height / 2;
      clearDrop();
      row.classList.add(after ? 'drop-after' : 'drop-before');
    });
    list.addEventListener('drop', function (e) {
      if (!dragTask) return;
      e.preventDefault();
      var row = $('.task.drop-before, .task.drop-after', list);
      var id = dragTask;
      dragTask = null;
      if (row) moveTask(id, row.dataset.id, row.classList.contains('drop-after'));
      clearDrop();
    });
    list.addEventListener('dragend', function () {
      dragTask = null;
      clearDrop();
      $$('.task[draggable]', list).forEach(function (r) { r.draggable = false; r.classList.remove('dragging'); });
    });
    // キーボードでも: つまみで Alt+↑↓
    list.addEventListener('keydown', function (e) {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !e.target.closest('.act-grip')) return;
      var row = e.target.closest('.task');
      var rows = $$('.task', list).filter(function (r) { var x = taskById(r.dataset.id); return x && !x.due && !x.done; });
      var i = rows.indexOf(row);
      var j = i + (e.key === 'ArrowUp' ? -1 : 1);
      e.preventDefault();
      if (i < 0 || j < 0 || j >= rows.length) return;
      var id = row.dataset.id;
      moveTask(id, rows[j].dataset.id, e.key === 'ArrowDown');
      var g = $('.task[data-id="' + id + '"] .act-grip');
      if (g) g.focus();
    });

    // メモはその場で自動保存（開いている状態は保存しない）
    list.addEventListener('input', function (e) {
      if (e.target.tagName !== 'TEXTAREA') return;
      var t = taskById(e.target.closest('.task').dataset.id);
      if (!t) return;
      t.memo = e.target.value.slice(0, 5000);
      clearTimeout(memoTimer);
      memoTimer = setTimeout(save, 400);
    });
    list.addEventListener('focusout', function (e) {
      if (e.target.tagName !== 'TEXTAREA') return;
      clearTimeout(memoTimer);
      save();
      // 「メモあり / ＋ メモ」の表示だけ合わせる
      var row = e.target.closest('.task');
      var t = row && taskById(row.dataset.id);
      if (!t) return;
      var old = $('.memo-mark', row);
      if (old) old.remove();
      var mark = memoMark(t);
      if (mark) $('.title', row).appendChild(mark);
      var btn = $('.acts .act-memo', row);
      if (btn) { btn.title = t.memo ? T('メモあり') : T('メモ'); btn.setAttribute('aria-label', btn.title); }
    });
    list.addEventListener('dblclick', function (e) {
      var name = e.target.closest('.name');
      if (!name) return;
      var t = taskById(name.closest('.task').dataset.id);
      if (!t) return;
      var input = el('input', { type: 'text', class: 'edit-name', maxlength: '300' });
      input.value = t.text;
      name.replaceWith(input);
      input.focus();
      input.select();
      var done = false;
      function finish(ok) {
        if (done) return;
        done = true;
        var v = input.value.trim();
        if (ok && v && v !== t.text) { t.text = v.slice(0, 300); commit(); }
        else renderTasks();
      }
      input.addEventListener('keydown', function (ev) {
        if (ev.isComposing) return;
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
      });
      input.addEventListener('blur', function () { finish(true); });
    });
  }

  /* ===================================================================
   * 設定
   * =================================================================== */
  function openSettings() {
    hideContextMenu();
    var st = data.settings;
    $('#setOpenIn').value = st.newTab ? 'new' : 'same';
    $('#setQuickMax').value = String(st.quickMax);
    $('#setIconSize').value = st.iconSize;
    $('#setIconSizeVal').textContent = st.iconSize + 'px';
    $('#setLabelSize').value = st.labelSize;
    $('#setLabelSizeVal').textContent = st.labelSize + 'px';
    $('#setCols').value = String(st.cols);
    $('#setTheme').value = st.theme;
    $('#setPageMode').value = st.pageMode;
    $('#setQuick').value = st.quick;
    $('#setPagesNav').value = st.pagesNav;
    $('#setPerPage').value = st.perPage;
    $('#setNotify').checked = st.notify;
    $('#setNotifyHour').value = String(st.notifyHour);
    $('#setNotifyHour').disabled = !st.notify;
    $('#setUseHelper').checked = st.useHelper && !!TOKEN;
    $('#setUseHelper').disabled = !TOKEN;
    $('#helperStatus').textContent = TOKEN
      ? T('補助スクリプト導入済み。オフにするとブラウザ内で開きます。')
      : T('補助スクリプト未導入。ローカルのファイルはブラウザ内で開きます（helper/install.ps1 を実行すると、エクスプローラーや既定のアプリで開けます）。');
    $('#setEngine').value = st.engine;
    $('#setAutoBackup').value = st.autoBackup;
    autoBackupStatus();
    renderDdayList();
    renderBgScope();
    renderBgPresets();
    $('#dlgSettings').classList.remove('hidden');
  }
  function closeSettings() { $('#dlgSettings').classList.add('hidden'); }

  // 背景を設定する場所: 'all'（全ページ共通）か ページの id
  var bgScope = 'all';
  function scopePage() { return bgScope === 'all' ? null : pageById(bgScope); }

  function renderBgScope() {
    var sel = $('#bgScope');
    if (bgScope !== 'all' && !pageById(bgScope)) bgScope = 'all';
    sel.textContent = '';
    sel.appendChild(el('option', { value: 'all', text: T('全ページ共通') }));
    data.pages.forEach(function (p) {
      sel.appendChild(el('option', { value: p.id, text: T('ページ「') + p.name + T('」') + (p.bg ? T('（個別の背景）') : '') }));
    });
    sel.value = bgScope;
  }

  function renderBgPresets() {
    var box = $('#bgPresets');
    box.textContent = '';
    var page = scopePage();
    var cur = page ? page.bg : data.settings.bg;   // ページで null は「全体と同じ」
    var isSel = function (type, id) { return !!cur && cur.type === type && (cur.id || '') === (id || ''); };
    if (page) {
      box.appendChild(el('button', {
        type: 'button', class: 'same' + (!cur ? ' sel' : ''), text: T('全体と同じ'), title: T('全ページ共通の背景を使う'),
        onclick: function () { setBg(null); }
      }));
    }
    box.appendChild(el('button', {
      type: 'button', class: isSel('none') ? 'sel' : '', text: T('なし'),
      onclick: function () { setBg({ type: 'none', id: '' }); }
    }));
    BG_PRESETS.forEach(function (p) {
      box.appendChild(el('button', {
        type: 'button', title: p.id, class: isSel('preset', p.id) ? 'sel' : '',
        style: 'background:' + p.css, 'aria-label': T('背景 ') + p.id,
        onclick: function () { setBg({ type: 'preset', id: p.id }); }
      }));
    });
    var ids = [];
    if (localStorage.getItem(BG_KEY)) ids.push('');
    if (bgList === null) loadBgList().then(function () { if (!$('#dlgSettings').classList.contains('hidden')) renderBgPresets(); });
    else ids = ids.concat(bgList);
    ids.forEach(function (id) {
      var url = bgImageUrl(id);
      var b = el('button', {
        type: 'button', class: 'img' + (isSel('image', id) ? ' sel' : ''), title: T('画像'), 'aria-label': T('画像の背景'),
        onclick: function () { setBg({ type: 'image', id: id }); }
      });
      if (url) b.style.backgroundImage = 'url("' + url + '")';
      var wrap = el('div', { class: 'bg-img' }, [b]);
      if (id) {
        wrap.appendChild(el('button', {
          type: 'button', class: 'bg-del', title: T('この画像を削除'), 'aria-label': T('この画像を削除'),
          onclick: function () { deleteBgImage(id); }
        }, [svgIcon('x')]));
      }
      box.appendChild(wrap);
    });

    // 色（見本＋好きな色）
    var colors = el('div', { class: 'bg-colors', role: 'group', 'aria-label': T('背景の色') }, [el('span', { class: 'small muted', text: T('色') })]);
    BG_COLORS.forEach(function (c) {
      colors.appendChild(el('button', {
        type: 'button', class: 'bg-color' + (isSel('color', c) ? ' sel' : ''), title: c, 'aria-label': T('色 ') + c,
        style: 'background:' + c, onclick: function () { setBg({ type: 'color', id: c }); }
      }));
    });
    var custom = !!cur && cur.type === 'color' && BG_COLORS.indexOf(cur.id) < 0;
    var pick = el('input', { type: 'color', value: cur && cur.type === 'color' ? cur.id : '#94a3b8', 'aria-label': T('好きな色を選ぶ') });
    pick.addEventListener('change', function () { setBg({ type: 'color', id: this.value.toLowerCase() }); });
    colors.appendChild(el('label', { class: 'bg-pick' + (custom ? ' sel' : ''), title: T('好きな色を選ぶ') }, [pick, el('span', { class: 'small', text: T('好きな色…') })]));
    box.appendChild(colors);
  }

  function setBg(bg) {
    var page = scopePage();
    if (page) {
      if (bg) page.bg = bg; else delete page.bg;
    } else data.settings.bg = bg || { type: 'none', id: '' };
    save();
    applyBackground();
    renderBgScope();
    renderBgPresets();
  }

  function deleteBgImage(id) {
    if (!confirm(T('この画像を削除しますか？使っている所は背景なしになります。'))) return;
    bgTx('readwrite', function (st) { return st.delete(id); }).then(function () {
      delete bgCache[id];
      if (bgList) bgList = bgList.filter(function (x) { return x !== id; });
      var off = function (b) { return b && b.type === 'image' && b.id === id; };
      if (off(data.settings.bg)) data.settings.bg = { type: 'none', id: '' };
      data.pages.forEach(function (p) { if (off(p.bg)) p.bg = { type: 'none', id: '' }; });
      save();
      applyBackground();
      renderBgScope();
      renderBgPresets();
    }).catch(function () { toast(T('削除できませんでした。')); });
  }

  function loadBgImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1920;
        var scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }

  // 保存してある背景の画像をすべて取り出す { 鍵: data URL }
  function bgGetAll() {
    return bgTx('readonly', function (st) {
      var out = {};
      var c = st.openCursor();
      c.onsuccess = function () {
        var cur = c.result;
        if (!cur) return;
        if (okBgId(cur.key) && typeof cur.value === 'string') out[cur.key] = cur.value;
        cur.continue();
      };
      return { result: out };
    });
  }

  // アイコンの画像はいつも中に入る。背景の画像は「背景の画像も含める」がオンのとき bgImages に入れる
  // バックアップの JSON を作る（{ blob, bgCount }）
  function buildBackup(withBg) {
    return (withBg ? bgGetAll().catch(function () { return {}; }) : Promise.resolve({})).then(function (imgs) {
      var obj = JSON.parse(JSON.stringify(data));
      var n = Object.keys(imgs).length;
      if (n) obj.bgImages = imgs;
      return { blob: new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), bgCount: n };
    });
  }
  function backupName() { return 'mylauncher-backup-' + todayYmd().replace(/-/g, '') + '.json'; }

  function exportData() {
    buildBackup($('#setExportBg').checked).then(function (b) {
      var a = el('a', { href: URL.createObjectURL(b.blob), download: backupName() });
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      if (b.bgCount) toast(T('背景の画像 ') + b.bgCount + T(' 枚も含めて保存しました。'));
    });
  }

  /* ===================================================================
   * 自動バックアップ（ダウンロード フォルダーの MyLauncher-backup に、新しい 5 個を残す）
   * =================================================================== */
  var BACKUP_KEEP = 5;
  function hasApi(name) { return !!(window.chrome && chrome.permissions && chrome[name] !== undefined); }
  // 追加の権限（downloads / bookmarks）。request はボタンを押したときなど、利用者の操作の中で呼ぶ
  function askPermission(perm) {
    if (!(window.chrome && chrome.permissions)) {
      // index.html をファイルとして直接開いているときは、ブラウザーの機能（許可・ブックマーク・ダウンロード）が使えない
      toast(T('この機能は、拡張機能として入れたときだけ使えます（index.html を直接開いているときは使えません）。'), 9000);
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      chrome.permissions.request({ permissions: [perm] }, function (ok) {
        var err = chrome.runtime.lastError;
        if (err) {
          // manifest.json の optional_permissions に無い（拡張機能を読み込み直していない）ときなど
          toast(T('許可を求められませんでした。拡張機能の画面（edge://extensions）で ↻ を押してから、もう一度お試しください。') + ' (' + (err.message || '') + ')', 9000);
          resolve(null);
          return;
        }
        resolve(!!ok);
      });
    });
  }
  function havePermission(perm) {
    if (!(window.chrome && chrome.permissions)) return Promise.resolve(false);
    return new Promise(function (resolve) {
      chrome.permissions.contains({ permissions: [perm] }, function (ok) { resolve(!chrome.runtime.lastError && !!ok); });
    });
  }
  function backupDue() {
    var st = data.settings;
    if (st.autoBackup === 'off') return false;
    if (!st.backupLast) return true;
    if (st.autoBackup === 'daily') return ymd(new Date(st.backupLast)) !== todayYmd();
    return Date.now() - st.backupLast >= 7 * 86400000 - 3600000;
  }
  function runAutoBackup() {
    if (!window.chrome || !chrome.downloads) return Promise.resolve(false);
    var st = data.settings;
    st.backupLast = Date.now();   // ほかのタブと二重に保存しないよう、先に印を付ける
    save();
    return buildBackup(false).then(function (b) {
      var url = URL.createObjectURL(b.blob);
      return new Promise(function (resolve) {
        chrome.downloads.download({ url: url, filename: 'MyLauncher-backup/' + backupName(), saveAs: false, conflictAction: 'overwrite' }, function (id) {
          setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
          if (chrome.runtime.lastError || !id) { resolve(false); return; }
          st.backupIds = st.backupIds.filter(function (x) { return x !== id; }).concat([id]);
          // 古いものを消す（ファイルとダウンロードの履歴）
          while (st.backupIds.length > BACKUP_KEEP) {
            var old = st.backupIds.shift();
            chrome.downloads.removeFile(old, function () { void chrome.runtime.lastError; });
            chrome.downloads.erase({ id: old }, function () { void chrome.runtime.lastError; });
          }
          save();
          resolve(true);
        });
      });
    }).catch(function () { return false; });
  }
  function maybeAutoBackup() {
    if (!backupDue()) return;
    havePermission('downloads').then(function (ok) { if (ok && backupDue()) runAutoBackup(); });
  }
  function autoBackupStatus() {
    var st = data.settings;
    var msg = T('ダウンロード フォルダーの「MyLauncher-backup」に、新しいものから 5 個を残します（背景の画像は含みません）。');
    if (st.backupLast) {
      var d = new Date(st.backupLast);
      msg += T('最後の保存: ') + ymd(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }
    $('#autoBackupStatus').textContent = msg;
  }

  /* ===================================================================
   * ブラウザのブックマークの取り込み
   * =================================================================== */
  var bmFolders = [];   // { node, depth, urls[] }
  function bookmarkUrl(u) {
    var t = /^(https?|file):/i.test(u || '') ? normalizeTarget(u) : null;
    return t && !/^mailto:/i.test(t) ? t : null;
  }
  function openBookmarks() {
    askPermission('bookmarks').then(function (ok) {
      if (ok === null) return;
      if (!ok || !chrome.bookmarks) { toast(T('ブックマークを読む許可がないため、取り込めません。許可を求める画面で「許可」を押してください。'), 7000); return; }
      chrome.bookmarks.getTree(function (tree) {
        bmFolders = [];
        (function walk(nodes, depth) {
          nodes.forEach(function (n) {
            if (n.url) return;
            var urls = (n.children || []).filter(function (c) { return c.url && bookmarkUrl(c.url); });
            if (depth >= 0) bmFolders.push({ node: n, depth: depth, urls: urls });
            walk(n.children || [], depth + 1);
          });
        })(tree, -1);
        renderBookmarkList();
        $('#dlgBookmarks').classList.remove('hidden');
        var first = $('#bmList input:not(:disabled)');
        if (first) first.focus();
      });
    });
  }
  function renderBookmarkList() {
    var ul = $('#bmList');
    ul.textContent = '';
    bmFolders.forEach(function (f, i) {
      var cb = el('input', { type: 'checkbox', dataset: { i: String(i) } });
      cb.disabled = !f.urls.length;
      ul.appendChild(el('li', { style: 'padding-left:' + (f.depth * 18) + 'px' }, [
        el('label', { class: 'check' + (f.urls.length ? '' : ' muted') }, [
          cb, svgIcon('folder'), el('span', { text: f.node.title || T('（名前なし）') }), el('span', { class: 'muted small', text: ' ' + f.urls.length })
        ])
      ]));
    });
    updateBookmarkCount();
  }
  function updateBookmarkCount() {
    var n = 0;
    $$('#bmList input:checked').forEach(function (cb) { n += bmFolders[+cb.dataset.i].urls.length; });
    $('#bmCount').textContent = n ? n + T(' 件を選択') : '';
    $('#btnBmImport').disabled = !n;
  }
  function importBookmarks() {
    var mode = $('#bmMode').value;
    var picked = $$('#bmList input:checked').map(function (cb) { return bmFolders[+cb.dataset.i]; });
    var added = 0, skipped = 0;
    var basePage = activePageId() || (data.pages[0] && data.pages[0].id);
    picked.forEach(function (f) {
      var name = (f.node.title || T('ブックマーク')).slice(0, 60);
      var pageId = basePage, folderId = '';
      var list = [];
      f.urls.forEach(function (c) {
        var t = bookmarkUrl(c.url);
        if (!t || targetExists(t) || list.some(function (x) { return sameTarget(x.target, t); })) { skipped++; return; }
        var sc = newShortcut(t, '');
        if (c.title) sc.name = c.title.slice(0, 100);
        list.push(sc);
      });
      if (!list.length) return;
      if (mode === 'page') {
        pageId = uid();
        data.pages.push({ id: pageId, name: name });
      } else if (list.length > 1) {
        folderId = uid();
        data.folders.push({ id: folderId, name: name });
      }
      list.forEach(function (sc) { sc.page = pageId; sc.folder = folderId; data.shortcuts.push(sc); added++; });
    });
    $('#dlgBookmarks').classList.add('hidden');
    if (added) commit();
    toast(T('ブックマーク ') + added + T(' 件を取り込みました。') + (skipped ? T('登録済みなどの ') + skipped + T(' 件は飛ばしました。') : ''), 6000);
  }

  /* ===================================================================
   * 開けないショートカットの点検
   * =================================================================== */
  var checking = false;
  // Web: 404 / 410 か、つながらないときだけ「開けない」とする（ログインが必要な 401 / 403 などは問題なしとみなす）
  function checkUrl(url) {
    return fetchWithTimeout(url, 10000, isGoogleFileUrl(url)).then(function (res) {
      try { if (res.body) res.body.cancel(); } catch (e) { /* 中身は要らない */ }
      if (res.status === 404 || res.status === 410) return { bad: true, why: T('ページがありません（') + res.status + T('）') };
      return { bad: false };
    }, function (err) {
      if (err && err.name === 'AbortError') return { bad: false, unknown: true };
      return { bad: true, why: T('つながりません（アドレスが無いか、サーバーが止まっています）') };
    });
  }
  function checkLocal(list) {
    // 補助スクリプトに 20 個ずつ確かめてもらう
    var out = {};
    var chunks = [];
    for (var i = 0; i < list.length; i += 20) chunks.push(list.slice(i, i + 20));
    return chunks.reduce(function (p, chunk) {
      return p.then(function () {
        return callHelper('exists', { paths: chunk.map(function (s) { return s.target; }) }, 60000).then(function (r) {
          chunk.forEach(function (s, k) { if (r.paths[k] === '0') out[s.id] = T('ファイル・フォルダーが見つかりません'); });
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }
  function checkLinks() {
    if (checking) return;
    checking = true;
    var btn = $('#btnCheckLinks');
    btn.disabled = true;
    var status = $('#checkStatus');
    var web = data.shortcuts.filter(function (s) { return /^https?:/i.test(s.target); });
    var local = data.shortcuts.filter(function (s) { return isLocal(s.target); });
    var broken = {};
    var done = 0, unknown = 0;
    function progress() { status.textContent = T('確認中… ') + done + ' / ' + web.length; }
    progress();
    var queue = web.slice();
    function worker() {
      var s = queue.shift();
      if (!s) return Promise.resolve();
      return checkUrl(s.target).then(function (r) {
        if (r.bad) broken[s.id] = r.why;
        if (r.unknown) unknown++;
        done++;
        progress();
        return worker();
      });
    }
    var workers = [];
    for (var w = 0; w < 6; w++) workers.push(worker());
    var localNote = '';
    Promise.all(workers).then(function () {
      if (!local.length) return;
      if (!TOKEN || !data.settings.useHelper) { localNote = T('ローカルのパスは、補助スクリプトがないため確かめていません。'); return; }
      status.textContent = T('ローカルのパスを確認中…');
      return checkLocal(local).then(function (out) { Object.assign(broken, out); }, function (err) { localNote = helperErrorMessage(err); });
    }).then(function () {
      brokenIds = broken;
      renderPages();
      var n = Object.keys(broken).length;
      status.textContent = (n ? T('開けないショートカットが ') + n + T(' 件あります。') : T('開けないショートカットはありませんでした。')) +
        (unknown ? T('（応答がなく確かめられなかったもの ') + unknown + T(' 件）') : '') + (localNote ? ' ' + localNote : '');
      if (n) showCheckResult();
    }).finally(function () { checking = false; btn.disabled = false; });
  }
  function showCheckResult() {
    var ul = $('#ckList');
    ul.textContent = '';
    var ids = Object.keys(brokenIds);
    ids.forEach(function (id) {
      var s = data.shortcuts.filter(function (x) { return x.id === id; })[0];
      if (!s) return;
      var li = el('li', {}, [
        el('div', { class: 'ck-main' }, [
          el('div', { class: 'ck-name', text: s.name }),
          el('div', { class: 'muted small ck-target', text: s.target }),
          el('div', { class: 'small ck-why', text: brokenIds[id] })
        ]),
        iconBtn('btn small', 'pencil', T('編集'), { onclick: function () {
          $('#dlgCheck').classList.add('hidden');
          closeSettings();
          openShortcutDialog(s, s.page);
        } }),
        iconBtn('btn small danger', 'trash', T('削除'), { onclick: function () {
          var snap = snapshot();
          data.shortcuts = data.shortcuts.filter(function (x) { return x.id !== s.id; });
          delete brokenIds[s.id];
          commit();
          li.remove();
          offerUndo(T('「') + s.name + T('」を削除しました。'), snap);
          if (!$('#ckList li')) $('#dlgCheck').classList.add('hidden');
        } })
      ]);
      ul.appendChild(li);
    });
    $('#ckNote').textContent = T('Web のページは、一時的に止まっているだけのこともあります。');
    $('#dlgCheck').classList.remove('hidden');
  }

  // バックアップの背景画像を IndexedDB に戻す
  function importBgImages(imgs) {
    if (!imgs || typeof imgs !== 'object') return Promise.resolve(0);
    var list = Object.keys(imgs).filter(function (k) {
      var v = imgs[k];
      return okBgId(k) && typeof v === 'string' && v.length < 12000000 &&
        /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v);
    });
    if (!list.length) return Promise.resolve(0);
    return bgTx('readwrite', function (st) { list.forEach(function (k) { st.put(imgs[k], k); }); }).then(function () {
      list.forEach(function (k) { bgCache[k] = imgs[k]; });
      bgList = null;
      return list.length;
    }, function () { return 0; });
  }

  function importData(obj) {
    if (!obj || typeof obj !== 'object') { toast(T('読み込めない形式のファイルです。')); return; }
    var incoming = normalize(obj);
    // ネットワークの場所（\\サーバー\…）を開くショートカットは、知らない人のファイルだと危ないので確かめる
    var unc = incoming.shortcuts.filter(function (s) { return /^\\\\/.test(s.target); }).map(function (s) { return s.target; });
    if (unc.length && !confirm(T('このファイルには、ネットワークの場所を開くショートカットが含まれています。自分で作ったファイルか、信頼できる人のファイルだけ読み込んでください。') + '\n\n' +
      unc.slice(0, 8).join('\n') + (unc.length > 8 ? '\n…' : '') + '\n\n' + T('このまま読み込みますか？'))) return;
    if (obj.mode === 'append') {
      var added = 0, skipped = 0;
      var nameOf = {};
      incoming.pages.forEach(function (p) { nameOf[p.id] = p.name; });
      incoming.shortcuts.forEach(function (s) {
        if (targetExists(s.target)) { skipped++; return; }
        var pageId;
        if (obj.toFirstPage === true) pageId = data.pages[0].id;
        else {
          var name = nameOf[s.page];
          var p = data.pages.filter(function (x) { return x.name === name; })[0];
          if (!p) { p = { id: uid(), name: name || newPageName() }; data.pages.push(p); }
          pageId = p.id;
        }
        if (s.hotkey && data.shortcuts.some(function (x) { return x.hotkey === s.hotkey; })) s.hotkey = '';
        s.id = uid();
        s.page = pageId;
        s.folder = '';   // 追加のときはフォルダーは持ってこない
        data.shortcuts.push(s);
        added++;
      });
      incoming.appLogos.forEach(function (a) {
        if (!data.appLogos.some(function (x) { return x.exe === a.exe; })) data.appLogos.push(a);
      });
      var tAdded = 0;
      incoming.tasks.forEach(function (t) {
        if (data.tasks.some(function (x) { return x.text === t.text && x.due === t.due; })) return;
        t.id = uid();
        t.order = nextOrder(false);
        data.tasks.push(t);
        tAdded++;
      });
      commit();
      toast(T('ショートカット ') + added + T(' 件、タスク ') + tAdded + T(' 件を追加しました。') + (skipped ? T('同じ宛先の ') + skipped + T(' 件は飛ばしました。') : ''), 6000);
      return;
    }
    if (!confirm(T('今のデータをすべて、このファイルの内容に置き換えます。よろしいですか？'))) return;
    data = incoming;
    commit();
    importBgImages(obj.bgImages).then(function (n) {
      applyBackground();
      openSettings();
      toast(T('インポートしました。') + (n ? T('背景の画像 ') + n + T(' 枚も戻しました。') : ''));
    });
  }

  // 設定のタブ（一般・背景・表示・通知・バックアップ）
  function showSettingsTab(name) {
    $$('.set-tab').forEach(function (b) {
      var on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    $$('.set-pane').forEach(function (p) { p.classList.toggle('hidden', p.dataset.pane !== name); });
  }

  function setupSettings() {
    $('#btnSettings').addEventListener('click', openSettings);
    $('#btnSettingsClose').addEventListener('click', closeSettings);
    // 説明書（画面の言語に合わせる。新しいタブで開く）
    $('#btnManual').addEventListener('click', function () {
      var file = LANG === 'ko' ? '마이런처 사용설명서.html' : 'マイランチャー取扱説明書.html';
      window.open(encodeURI('사용설명서/' + file), '_blank');
    });
    var tabBar = $('.set-tabs');
    tabBar.addEventListener('click', function (e) {
      var b = e.target.closest('.set-tab');
      if (b) showSettingsTab(b.dataset.tab);
    });
    // ← → でタブを移る
    tabBar.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var tabs = $$('.set-tab');
      var i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      showSettingsTab(next.dataset.tab);
      next.focus();
    });
    showSettingsTab('general');
    $('#btnTogglePages').addEventListener('click', function () {
      data.settings.pagesNav = pagesNavVisible() ? 'hide' : 'show';
      save();
      applyLook();
      if (isOpen('#dlgSettings')) $('#setPagesNav').value = data.settings.pagesNav;
    });
    $('#setPagesNav').addEventListener('change', function () {
      data.settings.pagesNav = this.value;
      save();
      applyLook();
    });
    $('#btnToggleTasks').addEventListener('click', function () {
      data.settings.showTasks = !data.settings.showTasks;
      save();
      applyLook();
    });

    var cols = $('#setCols');
    cols.appendChild(el('option', { value: '0', text: T('自動') }));
    for (var i = 4; i <= 12; i++) cols.appendChild(el('option', { value: String(i), text: String(i) }));

    $('#setQuickMax').addEventListener('change', function () {
      data.settings.quickMax = [5, 10, 15, 20].indexOf(+this.value) >= 0 ? +this.value : 10;
      save();
      renderQuick();
      applySearch();
    });
    $('#setOpenIn').addEventListener('change', function () {
      data.settings.newTab = this.value === 'new';
      data.settings.sameTab = !data.settings.newTab;
      save();
    });
    $('#setIconSize').addEventListener('input', function () {
      data.settings.iconSize = clampInt(this.value, 36, 96, 56);
      $('#setIconSizeVal').textContent = data.settings.iconSize + 'px';
      applyLook();
    });
    $('#setIconSize').addEventListener('change', save);
    $('#setLabelSize').addEventListener('input', function () {
      data.settings.labelSize = clampInt(this.value, 10, 20, 12);
      $('#setLabelSizeVal').textContent = data.settings.labelSize + 'px';
      applyLook();
    });
    $('#setLabelSize').addEventListener('change', save);
    $('#bgScope').addEventListener('change', function () {
      bgScope = this.value;
      renderBgPresets();
      // そのページを表示して、背景の変化が見えるようにする
      var sec = bgScope === 'all' ? null : document.getElementById('page-' + bgScope);
      if (sec && tabsMode()) goPage(bgScope);
      else if (sec) { pinPage(bgScope); sec.scrollIntoView({ block: 'start' }); }
      setTimeout(updateCurrentPage, 50);
    });
    $('#setLang').value = LANG;
    $('#setLang').addEventListener('change', function () {
      try { localStorage.setItem(LANG_KEY, this.value); } catch (e) { /* 保存できなくても続ける */ }
      LANG = this.value;
      mirrorForBackground();
      location.reload();
    });
    $('#setTheme').addEventListener('change', function () {
      data.settings.theme = this.value;
      save();
      applyLook();
    });
    $('#setPageMode').addEventListener('change', function () {
      data.settings.pageMode = this.value;
      selectedPageId = currentPageId;   // 今見ているページから始める
      save();
      applyLook();
      renderPages();
    });
    $('#setQuick').addEventListener('change', function () {
      data.settings.quick = this.value;
      save();
      renderQuick();
      applySearch();
    });
    cols.addEventListener('change', function () {
      data.settings.cols = clampInt(this.value, 0, 12, 0);
      save();
      applyLook();
    });
    $('#setPerPage').addEventListener('change', function () {
      data.settings.perPage = clampInt(this.value, 0, 200, 0);
      this.value = data.settings.perPage;
      commit();
    });
    $('#setUseHelper').addEventListener('change', function () {
      data.settings.useHelper = this.checked;
      save();
    });

    // Web 検索のエンジン
    var eng = $('#setEngine');
    Object.keys(ENGINES).forEach(function (k) { eng.appendChild(el('option', { value: k, text: ENGINES[k].name + ' (' + ENGINES[k].key + ')' })); });
    eng.addEventListener('change', function () {
      data.settings.engine = ENGINES[this.value] ? this.value : 'google';
      save();
      applySearch();
    });

    // D-day の追加
    jq('#ddayDate').datepicker(dpOptions);
    function addDday() {
      var name = $('#ddayName').value.trim().slice(0, 30);
      var date = $('#ddayDate').value;
      if (!name) { $('#ddayName').focus(); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { jq('#ddayDate').datepicker('show'); return; }
      if (data.ddays.length >= 20) { toast(T('D-day は 20 個までです。')); return; }
      data.ddays.push({ id: uid(), name: name, date: date });
      save();
      $('#ddayName').value = '';
      jq('#ddayDate').datepicker('clearDates');
      $('#ddayDate').value = '';
      renderDdays(true);
      renderDdayList();
    }
    $('#btnDdayAdd').addEventListener('click', addDday);
    $('#ddayName').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addDday(); }
    });

    // 締切の通知
    var hourSel = $('#setNotifyHour');
    for (var hr = 5; hr <= 22; hr++) hourSel.appendChild(el('option', { value: String(hr), text: hr + T(':00 ごろ') }));
    $('#setNotify').addEventListener('change', function () {
      data.settings.notify = this.checked;
      hourSel.disabled = !this.checked;
      save();
    });
    hourSel.addEventListener('change', function () {
      data.settings.notifyHour = clampInt(this.value, 0, 23, 9);
      save();
    });
    $('#btnNotifyTest').addEventListener('click', function () {
      if (!(window.chrome && chrome.runtime && chrome.runtime.sendMessage)) {
        toast(T('通知は拡張機能として入れたときだけ使えます。'));
        return;
      }
      save();
      chrome.runtime.sendMessage({ type: 'ml-check' }, function (r) {
        if (chrome.runtime.lastError || !r) { toast(T('通知を出せませんでした。拡張機能の画面で ↻ を押してからお試しください。')); return; }
        toast(r.count ? T('通知を出しました（') + r.count + T(' 件）。出ないときは Windows の通知の設定を確認してください。') : T('今日・明日が締切のタスクはありません（確認の通知を出しました）。'), 6000);
      });
    });

    $('#btnBgImage').addEventListener('click', function () { $('#bgImageFile').click(); });
    $('#bgImageFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f) return;
      loadBgImage(f).then(function (url) {
        var id = 'bg-' + uid().replace(/[^A-Za-z0-9]/g, '');
        return bgTx('readwrite', function (st) { return st.put(url, id); }).then(function () {
          bgCache[id] = url;
          if (bgList) bgList.push(id);
          setBg({ type: 'image', id: id });
        }, function () { toast(T('画像を保存できませんでした。')); });
      }).catch(function () { toast(T('画像を読み込めませんでした。')); });
    });

    $('#btnExport').addEventListener('click', exportData);
    $('#setAutoBackup').addEventListener('change', function () {
      var v = this.value;
      var sel = this;
      if (v === 'off') { data.settings.autoBackup = 'off'; save(); autoBackupStatus(); return; }
      askPermission('downloads').then(function (ok) {
        if (!ok) {
          sel.value = data.settings.autoBackup;
          if (ok === false) toast(T('ダウンロードの許可がないため、自動バックアップは使えません。'));
          return;
        }
        data.settings.autoBackup = v;
        save();
        // 初めてのときは、すぐに 1 回保存する
        if (backupDue()) runAutoBackup().then(function (done) { if (done) toast(T('バックアップを保存しました。')); autoBackupStatus(); });
        else autoBackupStatus();
      });
    });
    $('#btnBookmarks').addEventListener('click', openBookmarks);
    $('#bmList').addEventListener('change', updateBookmarkCount);
    $('#btnBmCancel').addEventListener('click', function () { $('#dlgBookmarks').classList.add('hidden'); });
    $('#btnBmImport').addEventListener('click', importBookmarks);
    $('#btnCheckLinks').addEventListener('click', checkLinks);
    $('#btnCkClose').addEventListener('click', function () { $('#dlgCheck').classList.add('hidden'); });
    $('#btnImport').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f) return;
      f.text().then(function (txt) {
        var obj;
        try { obj = JSON.parse(txt.replace(/^\uFEFF/, '')); } catch (e) { toast(T('JSON として読めませんでした。')); return; }
        importData(obj);
      });
    });
  }

  /* ===================================================================
   * 起動
   * =================================================================== */
  function init() {
    translatePage();
    $$('[data-icon]').forEach(function (e) { e.appendChild(svgIcon(e.dataset.icon)); });
    load().then(start);
  }

  // 前の版で、エラーのページの題名（「Error 401 (…)!!1」）が名前に入ってしまったものを直す
  function fixErrorNames() {
    var bad = data.shortcuts.filter(function (s) { return /^Error \d{3}\b.*!!1$/.test(s.name) && /^https?:/.test(s.target); });
    bad.forEach(function (s) {
      fetchPageInfo(s.target).catch(function () { return { title: '' }; }).then(function (info) {
        s.name = (info.title || defaultName(s.target)).slice(0, 100);
        save();
        renderPagesSoon();
      });
    });
  }

  function start() {
    regroup();
    migrateLegacyBg();
    // 前の版で localStorage に直接入っていたアイコン画像を IndexedDB へ移す
    if (data.shortcuts.some(function (x) { return /^data:/.test(x.iconImg || ''); })) save();
    else mirrorForBackground();
    setTimeout(cleanupIcons, 3000);
    setupNav();
    setupPages();
    setupContextMenu();
    setupSearch();
    setupKeys();
    setupShortcutDialog();
    setupFolder();
    setupTasks();
    setupSettings();
    render();
    // 開いた回数の並び（上の列）は、このタブに戻ってきたときに更新する
    function refreshQuick() {
      if (quickDirty && document.visibilityState === 'visible') { quickDirty = false; renderQuick(); applySearch(); }
    }
    document.addEventListener('visibilitychange', refreshQuick);
    window.addEventListener('focus', refreshQuick);
    tickClock();
    setInterval(tickClock, 1000);
    setTimeout(maybeAutoBackup, 4000);   // 自動バックアップ（間隔が来ていれば）
    setTimeout(fixErrorNames, 2500);
    collectAppLogos();

    // 日付が変わったら締切の表示を合わせる
    var lastDay = todayYmd();
    setInterval(function () {
      if (todayYmd() !== lastDay) { lastDay = todayYmd(); renderTasks(); }
    }, 60000);

    $('.center').addEventListener('scroll', updateCurrentPage, { passive: true });
    // 手でスクロールしたら、ページ一覧で選んだページの固定を外す
    ['wheel', 'touchmove'].forEach(function (ev) { window.addEventListener(ev, unpinPage, { passive: true }); });
    window.addEventListener('keydown', function (e) {
      var keys = ['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' '];
      if (keys.indexOf(e.key) >= 0 && !e.target.closest('input, textarea, select')) unpinPage();
    });
    window.addEventListener('scroll', updateCurrentPage, { passive: true });
    window.addEventListener('resize', updateCurrentPage);

    // ページ以外にファイルを落としてもブラウザーが開かないようにする
    document.addEventListener('dragover', function (e) { if (isFileDrag(e)) e.preventDefault(); });
    document.addEventListener('drop', function (e) { if (isFileDrag(e)) e.preventDefault(); });

    // ほかのタブで変更されたら読み直す
    window.addEventListener('storage', function (e) {
      if (e.key !== KEY && e.key !== BG_KEY) return;
      if (anyDialogOpen()) return;
      load().then(function () {
        regroup();
        render();
      });
    });

    // Ctrl+Z で直前の削除を元に戻す
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && undoAction &&
        !e.target.closest('input, textarea, select') && !anyDialogOpen()) {
        e.preventDefault();
        runUndo();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
