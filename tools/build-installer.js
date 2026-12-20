// 配る用のインストールパッケージを作る: node tools/build-installer.js
//   dist/MyLauncher-<版>/        … 展開したもの
//   dist/MyLauncher-<版>.zip     … これを人に渡す
// 中身:
//   setup.bat / uninstall.bat    … ダブルクリックで動かす（中で setup/*.ps1 を呼ぶ）
//   설치 안내.html / インストール案内.html … 手順の案内（外から何も読み込まない）
//   setup/setup.ps1・remove.ps1  … installer/ のひな形に画面の文を文字コードで入れたもの（ASCII だけ）
//   app/                         … 拡張機能そのもの（git で管理しているファイルだけ。合言葉・個人データ・開発用は入れない）
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const VERSION = manifest.version;
const NAME = 'MyLauncher-' + VERSION;
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, NAME);
const ZIP = path.join(DIST, NAME + '.zip');

// タブのアイコン（icons/launcher.svg を data URL で入れる）
const FAVICON = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(ROOT, 'icons', 'launcher.svg')).toString('base64');

// ---- 1) 拡張機能のファイルを選ぶ ----
// 入れないもの: 開発用（tools・引き継ぎ・installer）、自分のデータ（*-import.json）、
// 補助スクリプトの合言葉と結果（git に入っていないが念のため）、説明書の元原稿（HTML に画像ごと入っている）
const SKIP_DIRS = ['tools/', '引き継ぎ/', 'installer/', 'dist/'];
const SKIP_FILES = new Set(['.gitignore', 'infinity-import.json', 'vscode-import.json', 'helper-token.js', 'helper-result.js']);
function wanted(f) {
  if (SKIP_DIRS.some(d => f.startsWith(d))) return false;
  if (SKIP_FILES.has(f)) return false;
  if (f.startsWith('사용설명서/')) return /\.html$/.test(f) || f === '사용설명서/manual.js';
  return true;
}
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
// git に入れていないが、この PC にあれば配る ZIP には入れるもの（取り出したアプリのロゴ）
const localOnly = ['app-icons-local.js'].concat(
  fs.readdirSync(path.join(ROOT, 'icons')).filter(n => /^app-[\w-]+\.png$/.test(n)).map(n => 'icons/' + n));
const files = tracked.concat(localOnly.filter(f => tracked.indexOf(f) < 0))
  .filter(wanted).filter(f => fs.existsSync(path.join(ROOT, f)));

// ---- 2) 作り直す ----
// fs.rmSync はこの PC の node 24 で落ちる（0xC0000409）ので自分で消す
function removeTree(p) {
  let st;
  try { st = fs.lstatSync(p); } catch (e) { return; }
  if (st.isDirectory()) {
    for (const name of fs.readdirSync(p)) removeTree(path.join(p, name));
    fs.rmdirSync(p);
  } else {
    fs.unlinkSync(p);
  }
}
removeTree(OUT);
removeTree(ZIP);
for (const f of files) {
  const to = path.join(OUT, 'app', f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
}

// ---- 3) ps1（画面の文は文字コードにして ASCII だけにする）----
const MSG = JSON.parse(fs.readFileSync(path.join(ROOT, 'installer', 'messages.json'), 'utf8'));
function jCall(text) {
  const codes = Array.from(text).map(ch => {
    const cp = ch.codePointAt(0);
    if (cp > 0xFFFF) throw new Error('BMP の外の文字は使えない: ' + ch);
    return '0x' + cp.toString(16).toUpperCase().padStart(4, '0');
  });
  return '(J ' + codes.join(',') + ')';
}
function messageBlock() {
  const lines = ['$MSG = @{'];
  for (const [k, v] of Object.entries(MSG)) {
    if (k.startsWith('_')) continue;
    lines.push(`    '${k}' = @{ 'ko' = ${jCall(v.ko)}; 'ja' = ${jCall(v.ja)} }`);
  }
  lines.push('}');
  return lines.join('\r\n');
}
const crlf = s => s.replace(/\r?\n/g, '\r\n');
function writeAscii(rel, text) {
  const bad = text.match(/[^\x00-\x7F]/);
  if (bad) throw new Error(rel + ' に ASCII 以外の文字: ' + bad[0]);
  const to = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, crlf(text));
}
for (const name of ['setup.ps1', 'remove.ps1']) {
  const tpl = fs.readFileSync(path.join(ROOT, 'installer', name), 'utf8').replace(/\r\n/g, '\n');
  if (!tpl.includes('#@MESSAGES@')) throw new Error(name + ' に #@MESSAGES@ がない');
  writeAscii('setup/' + name, tpl.replace('#@MESSAGES@', messageBlock()));
}
writeAscii('setup.bat', [
  '@echo off',
  'rem MyLauncher setup: copies the extension and registers the helper (no admin rights needed)',
  'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\\setup.ps1"',
  ''
].join('\n'));
writeAscii('uninstall.bat', [
  '@echo off',
  'rem MyLauncher uninstall: removes the installed folder and the helper',
  'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\\remove.ps1"',
  ''
].join('\n'));

// ---- 4) インストール案内（韓国語・日本語）----
const GUIDE = {
  ko: {
    file: MSG.guideFile.ko,
    title: '마이런처 설치 안내',
    lead: '마이런처는 크롬의 새 탭을 바로가기·할 일 화면으로 바꿔 주는 확장 프로그램입니다. 크롬 웹 스토어에 올리지 않은 프로그램이라, 아래처럼 한 번만 직접 불러오면 됩니다. 관리자 권한은 필요 없습니다.',
    sections: [
      ['설치하기', 'ol', [
        'ZIP 파일을 오른쪽 클릭 → <b>압축 풀기</b>(모두 압축 풀기)로 먼저 풉니다. ZIP을 연 채로 안에서 실행하면 동작하지 않습니다.',
        '압축을 푼 폴더의 <b>setup.bat</b>을 더블클릭합니다. “Windows의 PC 보호” 창이 나오면 <b>추가 정보</b> → <b>실행</b>을 누릅니다.<div class="note">setup.bat이 하는 일: <code>%LOCALAPPDATA%\\Programs\\MyLauncher</code>에 프로그램 복사 → 보조 스크립트(PC의 파일·폴더 열기) 등록 → 크롬 확장 프로그램 화면과 설치 폴더 열기 → 설치 폴더 경로를 클립보드에 복사</div>',
        '열린 크롬 화면(<code>chrome://extensions</code>)의 오른쪽 위에서 <b>개발자 모드</b>를 켭니다.',
        '<b>압축해제된 확장 프로그램을 로드</b>를 누릅니다. 폴더 선택 창의 주소란을 누르고 <kbd>Ctrl</kbd>+<kbd>V</kbd> → <kbd>Enter</kbd>로 설치 폴더로 이동한 뒤 <b>폴더 선택</b>을 누릅니다.',
        '새 탭(<kbd>Ctrl</kbd>+<kbd>T</kbd>)을 엽니다. “새 탭 페이지가 변경되었습니다” 같은 확인 창이 나오면 <b>변경사항 유지</b>를 누릅니다.'
      ], '이제 새 탭을 열 때마다 마이런처가 나옵니다. 사용법은 설정 화면 아래의 <b>설명서</b> 버튼으로 볼 수 있습니다.'],
      ['다른 폴더에서 이미 쓰고 있었다면', 'ol', [
        '크롬은 불러온 폴더마다 다른 확장 프로그램으로 보기 때문에, 새로 불러온 마이런처는 빈 상태로 시작합니다. 원래 쓰던 마이런처에서 <b>설정 → 백업 → 내보내기</b>로 파일을 저장합니다.',
        '새로 불러온 마이런처에서 <b>설정 → 백업 → 가져오기</b>로 그 파일을 읽어 들입니다.',
        '잘 옮겨진 것을 확인한 뒤 <code>chrome://extensions</code>에서 원래 마이런처를 <b>삭제</b>합니다. (새 탭은 하나만 쓸 수 있습니다)'
      ]],
      ['새 버전으로 바꾸기', 'ol', [
        '새 ZIP을 압축 풀고 <b>setup.bat</b>을 실행합니다.',
        '<code>chrome://extensions</code>에서 마이런처의 <b>↻(새로고침)</b>를 누릅니다. 바로가기·할 일 데이터는 그대로 남습니다.'
      ]],
      ['제거하기', 'ol', [
        '<code>chrome://extensions</code>에서 마이런처의 <b>삭제</b>를 누릅니다. 이때 바로가기·할 일 데이터도 지워지므로, 필요하면 먼저 <b>설정 → 백업 → 내보내기</b>를 해 두세요.',
        '압축을 푼 폴더의 <b>uninstall.bat</b>을 실행하고 <b>Y</b>를 입력합니다. 설치 폴더와 보조 스크립트가 지워집니다.'
      ]],
      ['자주 묻는 질문', 'qa', [
        ['크롬을 켤 때 “개발자 모드 확장 프로그램을 사용 중지하세요” 같은 알림이 나와요.', '<b>닫기(✕)</b>를 누르세요. <b>사용 중지</b>를 누르면 마이런처가 꺼집니다. 꺼졌다면 <code>chrome://extensions</code>에서 스위치를 다시 켜면 됩니다.'],
        ['<b>개발자 모드</b>가 회색이라 켜지지 않아요.', '회사 정책으로 막혀 있는 경우입니다. PC 관리 담당자에게 문의해 주세요.'],
        ['setup.bat을 실행하자마자 창이 닫혀요.', 'ZIP을 연 채로 실행했을 수 있습니다. 먼저 압축을 풀고 다시 실행하세요.'],
        ['엣지에서도 쓸 수 있나요?', '네. <code>edge://extensions</code>를 열고 <b>개발자 모드</b>를 켠 뒤, 압축 풀린 확장을 로드하는 버튼으로 같은 폴더를 고르면 됩니다.'],
        ['설치한 폴더를 지우거나 옮겨도 되나요?', '안 됩니다. 크롬은 그 폴더를 계속 읽습니다. 위치를 바꾸고 싶으면 “다른 폴더에서 이미 쓰고 있었다면”의 순서로 옮기세요.']
      ]]
    ],
    foot: '데이터(바로가기·할 일·설정)는 설치 폴더가 아니라 크롬 안에 저장됩니다.'
  },
  ja: {
    file: MSG.guideFile.ja,
    title: 'マイランチャー インストール案内',
    lead: 'マイランチャーは、Chrome の新しいタブをショートカットとタスクの画面に変える拡張機能です。Chrome ウェブストアには出していないので、次の手順で一度だけ自分で読み込みます。管理者の権限はいりません。',
    sections: [
      ['インストール', 'ol', [
        'ZIP ファイルを右クリック → <b>すべて展開</b> で先に展開します。ZIP を開いたまま中で実行すると動きません。',
        '展開したフォルダーの <b>setup.bat</b> をダブルクリックします。「Windows によって PC が保護されました」と出たら <b>詳細情報</b> → <b>実行</b> を押します。<div class="note">setup.bat がすること: <code>%LOCALAPPDATA%\\Programs\\MyLauncher</code> にプログラムをコピー → 補助スクリプト（PC のファイル・フォルダーを開く）を登録 → Chrome の拡張機能の画面とインストール先のフォルダーを開く → インストール先の場所をクリップボードにコピー</div>',
        '開いた Chrome の画面（<code>chrome://extensions</code>）の右上で <b>デベロッパー モード</b> をオンにします。',
        '<b>パッケージ化されていない拡張機能を読み込む</b> を押します。フォルダー選択の画面のアドレス欄を押して <kbd>Ctrl</kbd>+<kbd>V</kbd> → <kbd>Enter</kbd> でインストール先に移り、<b>フォルダーの選択</b> を押します。',
        '新しいタブ（<kbd>Ctrl</kbd>+<kbd>T</kbd>）を開きます。「新しいタブ ページが変更されました」のような確認が出たら <b>変更を保持</b> を押します。'
      ], 'これで新しいタブを開くたびにマイランチャーが出ます。使い方は設定画面の下の <b>説明書</b> ボタンから見られます。'],
      ['別のフォルダーからすでに使っていた場合', 'ol', [
        'Chrome は読み込んだフォルダーごとに別の拡張機能として扱うので、新しく読み込んだマイランチャーは空の状態で始まります。今まで使っていたマイランチャーで <b>設定 → バックアップ → エクスポート</b> をしてファイルを保存します。',
        '新しく読み込んだマイランチャーで <b>設定 → バックアップ → インポート</b> でそのファイルを読み込みます。',
        'きちんと移ったのを確かめてから、<code>chrome://extensions</code> で元のマイランチャーを <b>削除</b> します。（新しいタブは一つしか使えません）'
      ]],
      ['新しい版に入れ替える', 'ol', [
        '新しい ZIP を展開して <b>setup.bat</b> を実行します。',
        '<code>chrome://extensions</code> でマイランチャーの <b>↻（再読み込み）</b> を押します。ショートカットやタスクのデータはそのまま残ります。'
      ]],
      ['アンインストール', 'ol', [
        '<code>chrome://extensions</code> でマイランチャーの <b>削除</b> を押します。このときショートカットやタスクのデータも消えるので、必要なら先に <b>設定 → バックアップ → エクスポート</b> をしておいてください。',
        '展開したフォルダーの <b>uninstall.bat</b> を実行して <b>Y</b> を入力します。インストール先のフォルダーと補助スクリプトが消えます。'
      ]],
      ['よくある質問', 'qa', [
        ['Chrome を起動すると「デベロッパー モードの拡張機能を無効にする」のような通知が出ます。', '<b>閉じる（✕）</b> を押してください。<b>無効にする</b> を押すとマイランチャーが止まります。止まったときは <code>chrome://extensions</code> でスイッチをオンに戻します。'],
        ['<b>デベロッパー モード</b> が灰色でオンにできません。', '会社の設定で止められています。PC の管理担当の方に相談してください。'],
        ['setup.bat を実行するとすぐ画面が閉じます。', 'ZIP を開いたまま実行したのかもしれません。先に展開してからもう一度実行してください。'],
        ['Edge でも使えますか？', 'はい。<code>edge://extensions</code> を開いて <b>開発者モード</b> をオンにし、展開して読み込むボタンで同じフォルダーを選びます。'],
        ['インストール先のフォルダーを消したり動かしたりしてもいいですか？', 'いけません。Chrome はそのフォルダーを読み続けます。場所を変えたいときは「別のフォルダーからすでに使っていた場合」の手順で移してください。']
      ]]
    ],
    foot: 'データ（ショートカット・タスク・設定）はインストール先のフォルダーではなく Chrome の中に保存されます。'
  }
};
// 案内の文はここに書いたものだけ（利用者の文字は入らない）なので、そのまま HTML に入れる
function guideHtml(lang) {
  const g = GUIDE[lang];
  const other = lang === 'ko' ? GUIDE.ja : GUIDE.ko;
  const otherLabel = lang === 'ko' ? '日本語' : '한국어';
  const body = g.sections.map(([h, kind, items, after], i) => {
    let inner;
    if (kind === 'ol') inner = '<ol class="steps">' + items.map(t => '<li>' + t + '</li>').join('') + '</ol>';
    else inner = '<dl class="qa">' + items.map(([q, a]) => '<dt>' + q + '</dt><dd>' + a + '</dd>').join('') + '</dl>';
    return `<section><h2><span class="num">${i + 1}</span>${h}</h2>${inner}${after ? '<p class="done">' + after + '</p>' : ''}</section>`;
  }).join('\n');
  const font = lang === 'ja'
    ? '"Yu Gothic UI","Meiryo UI","Hiragino Sans",sans-serif'
    : '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${g.title}</title>
<link rel="icon" href="${FAVICON}">
<style>
:root{--bg:#f6f7fb;--card:#fff;--ink:#1d2433;--sub:#5b6475;--line:#e3e6ee;--accent:#4f6bed;--accent-soft:#eef1ff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.75 ${font};-webkit-font-smoothing:antialiased}
main{max-width:760px;margin:0 auto;padding:40px 20px 60px}
header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:8px}
h1{font-size:26px;margin:0;letter-spacing:-.01em}
.lang{font-size:13px;color:var(--accent);text-decoration:none;border:1px solid var(--line);background:var(--card);border-radius:999px;padding:4px 12px;white-space:nowrap}
.lang:hover{border-color:var(--accent)}
.lead{color:var(--sub);margin:0 0 24px}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 24px;margin:0 0 16px}
h2{font-size:18px;margin:0 0 12px;display:flex;align-items:center;gap:10px}
.num{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;font-size:13px;flex:none}
.steps{margin:0;padding-left:1.4em}
.steps li{margin:0 0 10px;padding-left:4px}
.steps li::marker{color:var(--accent);font-weight:700}
.note{margin-top:6px;font-size:13px;color:var(--sub);background:var(--accent-soft);border-radius:8px;padding:8px 12px}
.done{margin:12px 0 0;padding:10px 14px;border-left:3px solid #2fa36b;background:#eefaf3;border-radius:0 8px 8px 0}
code{font-family:Consolas,"Cascadia Mono",monospace;font-size:.9em;background:#f0f2f7;border:1px solid var(--line);border-radius:5px;padding:1px 5px;word-break:break-all}
kbd{font-family:Consolas,monospace;font-size:.85em;background:#fff;border:1px solid #c9cedb;border-bottom-width:2px;border-radius:5px;padding:0 6px}
.qa{margin:0}
.qa dt{font-weight:700;margin-top:12px}
.qa dt:first-child{margin-top:0}
.qa dt::before{content:"Q. ";color:var(--accent)}
.qa dd{margin:2px 0 0;color:var(--sub)}
footer{font-size:13px;color:var(--sub);text-align:center;margin-top:24px}
@media print{body{background:#fff}section{break-inside:avoid}.lang{display:none}}
</style>
</head>
<body>
<main>
<header><h1>${g.title}</h1><a class="lang" href="${encodeURI(other.file)}">${otherLabel}</a></header>
<p class="lead">${g.lead}</p>
${body}
<footer>${g.foot}<br>v${VERSION}</footer>
</main>
</body>
</html>
`;
}
for (const lang of ['ko', 'ja']) fs.writeFileSync(path.join(OUT, GUIDE[lang].file), guideHtml(lang));

// ---- 5) 個人の情報が入っていないか確かめる ----
const user = (process.env.USERNAME || '').toLowerCase();
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}
const all = walk(OUT);
if (user) {
  for (const f of all) {
    if (!/\.(js|json|html|css|ps1|bat|md|txt|svg)$/i.test(f)) continue;
    if (fs.readFileSync(f, 'utf8').toLowerCase().includes(user)) throw new Error('ユーザー名が入っている: ' + path.relative(OUT, f));
  }
}

// ---- 6) ZIP（日本語・韓国語のファイル名が化けないよう UTF-8 で）----
// CreateFromDirectory は区切りが \ になる（.NET Framework）ので、一つずつ / で入れる
const ps = [
  'Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem',
  '$base = Split-Path -Parent $env:ML_ZIP_SRC',
  '$fs = [IO.File]::Open($env:ML_ZIP_DST, [IO.FileMode]::CreateNew)',
  '$zip = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Create, $false, [Text.Encoding]::UTF8)',
  'try { Get-ChildItem -LiteralPath $env:ML_ZIP_SRC -Recurse -File | Sort-Object FullName | ForEach-Object {' +
    ' $name = $_.FullName.Substring($base.Length + 1).Replace([char]92, [char]47);' +
    ' [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $name, [IO.Compression.CompressionLevel]::Optimal) | Out-Null } }',
  'finally { $zip.Dispose(); $fs.Dispose() }'
].join('\n');
execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
  env: Object.assign({}, process.env, { ML_ZIP_SRC: OUT, ML_ZIP_DST: ZIP }),
  stdio: 'inherit'
});

const size = fs.statSync(ZIP).size;
console.log(`${files.length} files in app/, ${all.length} files in all`);
console.log(`${path.relative(ROOT, ZIP)} (${(size / 1024 / 1024).toFixed(1)} MB)`);
