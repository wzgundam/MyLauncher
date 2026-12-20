// この PC に入っているアプリのアイコンを取り出して icons/app-<id>.png にし、app-icons.js を作り直す。
// 使い方: node tools/build-app-icons.js
// 見つからないアプリは飛ばす（ほかの PC で実行すると、その PC にあるものだけが入る）。
// パスは %LOCALAPPDATA% などで書き、ユーザー名をファイルに残さない。
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PF = '%ProgramFiles%', PF86 = '%ProgramFiles(x86)%', LAD = '%LOCALAPPDATA%', WIN = '%SystemRoot%';

// id / name（ko は韓国語の画面での名前。ないときは name）/ kw（検索語: 英語・日本語・韓国語）/ exe（このファイル名のアプリを登録したら自動でこのロゴ）/ src（取り出し元。上から順に、あるものを使う）
const APPS = [
  // 仕事
  { id: 'excel', name: 'Excel', kw: 'excel microsoft office エクセル 表計算 엑셀 스프레드시트 표', exe: ['excel.exe'], src: [{ exe: PF + '\\Microsoft Office\\root\\Office16\\EXCEL.EXE' }, { exe: PF86 + '\\Microsoft Office\\root\\Office16\\EXCEL.EXE' }] },
  { id: 'word', name: 'Word', kw: 'word microsoft office ワード 文書 워드 문서', exe: ['winword.exe'], src: [{ exe: PF + '\\Microsoft Office\\root\\Office16\\WINWORD.EXE' }, { exe: PF86 + '\\Microsoft Office\\root\\Office16\\WINWORD.EXE' }] },
  { id: 'powerpoint', name: 'PowerPoint', kw: 'powerpoint microsoft office パワーポイント プレゼン 파워포인트 발표', exe: ['powerpnt.exe'], src: [{ exe: PF + '\\Microsoft Office\\root\\Office16\\POWERPNT.EXE' }, { exe: PF86 + '\\Microsoft Office\\root\\Office16\\POWERPNT.EXE' }] },
  { id: 'outlook', name: 'Outlook', kw: 'outlook microsoft mail アウトルック メール 아웃룩 메일', exe: ['outlook.exe', 'olk.exe'], src: [{ appx: 'Microsoft.OutlookForWindows' }, { exe: PF + '\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE' }] },
  { id: 'teams', name: 'Teams', kw: 'teams microsoft チームズ 会議 チャット 팀즈 회의 채팅', exe: ['ms-teams.exe', 'teams.exe'], src: [{ appx: 'MSTeams' }] },
  { id: 'acrobat', name: 'Adobe Acrobat', kw: 'adobe acrobat pdf アクロバット 아크로뱃 리더', exe: ['acrobat.exe', 'acrord32.exe'], src: [{ exe: PF + '\\Adobe\\Acrobat DC\\Acrobat\\Acrobat.exe' }] },
  { id: 'sakura', ko: '사쿠라 에디터', name: 'サクラエディタ', kw: 'sakura editor サクラエディタ テキスト エディター 사쿠라 에디터 텍스트', exe: ['sakura.exe'], src: [{ exe: PF86 + '\\sakura\\sakura.exe' }, { exe: PF + '\\sakura\\sakura.exe' }] },
  // ブラウザー
  { id: 'chrome', name: 'Google Chrome', kw: 'chrome google browser クローム ブラウザー 크롬 브라우저', exe: ['chrome.exe'], src: [{ exe: PF + '\\Google\\Chrome\\Application\\chrome.exe' }, { exe: PF86 + '\\Google\\Chrome\\Application\\chrome.exe' }] },
  { id: 'edge', name: 'Microsoft Edge', kw: 'edge microsoft browser エッジ ブラウザー 엣지 브라우저', exe: ['msedge.exe'], src: [{ exe: PF86 + '\\Microsoft\\Edge\\Application\\msedge.exe' }, { exe: PF + '\\Microsoft\\Edge\\Application\\msedge.exe' }] },
  // 開発
  { id: 'visualstudio', name: 'Visual Studio', kw: 'visual studio microsoft ide ビジュアルスタジオ 開発 비주얼 스튜디오 개발', exe: ['devenv.exe'], src: [{ exe: PF + '\\Microsoft Visual Studio\\2022\\Community\\Common7\\IDE\\devenv.exe' }, { exe: PF + '\\Microsoft Visual Studio\\2022\\Professional\\Common7\\IDE\\devenv.exe' }] },
  { id: 'azuredatastudio', name: 'Azure Data Studio', kw: 'azure data studio sql データベース 데이터베이스', exe: ['azuredatastudio.exe'], src: [{ exe: PF + '\\Azure Data Studio\\azuredatastudio.exe' }] },
  { id: 'ssms', name: 'SQL Server Management Studio', kw: 'ssms sql server management studio データベース 데이터베이스', exe: ['ssms.exe'], src: [{ exe: PF86 + '\\Microsoft SQL Server Management Studio 20\\Common7\\IDE\\Ssms.exe' }, { exe: PF86 + '\\Microsoft SQL Server Management Studio 19\\Common7\\IDE\\Ssms.exe' }] },
  { id: 'gitbash', name: 'Git Bash', kw: 'git bash ギット 깃 터미널', exe: ['git-bash.exe'], src: [{ exe: PF + '\\Git\\git-bash.exe' }] },
  { id: 'githubdesktop', name: 'GitHub Desktop', kw: 'github desktop git ギットハブ 깃허브', exe: ['githubdesktop.exe'], src: [{ exe: LAD + '\\GitHubDesktop\\GitHubDesktop.exe' }] },
  { id: 'sourcetree', name: 'Sourcetree', kw: 'sourcetree git ソースツリー 소스트리', exe: ['sourcetree.exe'], src: [{ exe: LAD + '\\SourceTree\\SourceTree.exe' }] },
  { id: 'python', name: 'Python', kw: 'python パイソン 파이썬 プログラム', exe: ['python.exe', 'pythonw.exe'], src: [{ exe: LAD + '\\Programs\\Python\\Python314\\python.exe' }, { exe: LAD + '\\Programs\\Python\\Python313\\python.exe' }, { exe: LAD + '\\Programs\\Python\\Python312\\python.exe' }] },
  { id: 'nodejs', name: 'Node.js', kw: 'node nodejs javascript ノード 노드', exe: ['node.exe'], src: [{ exe: PF + '\\nodejs\\node.exe' }] },
  { id: 'terminal', name: 'Windows Terminal', kw: 'windows terminal ターミナル 터미널 コマンド 명령', exe: ['wt.exe', 'windowsterminal.exe'], src: [{ appx: 'Microsoft.WindowsTerminal' }] },
  { id: 'powershell', name: 'PowerShell', kw: 'powershell パワーシェル 파워셸 コマンド 명령', exe: ['powershell.exe', 'pwsh.exe'], src: [{ exe: WIN + '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe' }] },
  { id: 'cmd', ko: '명령 프롬프트', name: 'コマンド プロンプト', kw: 'cmd command prompt コマンドプロンプト 명령 프롬프트', exe: ['cmd.exe'], src: [{ exe: WIN + '\\System32\\cmd.exe' }] },
  // Windows
  { id: 'explorer', ko: '파일 탐색기', name: 'エクスプローラー', kw: 'explorer file エクスプローラー フォルダー 탐색기 폴더 파일', exe: ['explorer.exe'], src: [{ exe: WIN + '\\explorer.exe' }] },
  { id: 'notepad', ko: '메모장', name: 'メモ帳', kw: 'notepad memo メモ帳 テキスト 메모장 텍스트', exe: ['notepad.exe'], src: [{ appx: 'Microsoft.WindowsNotepad' }, { exe: WIN + '\\System32\\notepad.exe' }] },
  { id: 'calculator', ko: '계산기', name: '電卓', kw: 'calculator calc 電卓 計算 계산기', exe: ['calc.exe', 'calculatorapp.exe'], src: [{ appx: 'Microsoft.WindowsCalculator' }, { exe: WIN + '\\System32\\calc.exe' }] },
  { id: 'paint', ko: '그림판', name: 'ペイント', kw: 'paint mspaint ペイント 絵 그림판 페인트', exe: ['mspaint.exe'], src: [{ appx: 'Microsoft.Paint' }] },
  { id: 'photos', ko: '사진', name: 'フォト', kw: 'photos 写真 フォト 사진', exe: ['photos.exe'], src: [{ appx: 'Microsoft.Windows.Photos' }] },
  { id: 'snipping', ko: '캡처 도구', name: 'Snipping Tool', kw: 'snipping tool screenshot スクリーンショット 切り取り 캡처 스크린샷', exe: ['snippingtool.exe'], src: [{ appx: 'Microsoft.ScreenSketch' }] },
  { id: 'taskmgr', ko: '작업 관리자', name: 'タスク マネージャー', kw: 'task manager タスクマネージャー 작업 관리자', exe: ['taskmgr.exe'], src: [{ exe: WIN + '\\System32\\Taskmgr.exe' }] },
  { id: 'mstsc', ko: '원격 데스크톱 연결', name: 'リモート デスクトップ', kw: 'remote desktop mstsc リモートデスクトップ 원격 데스크톱', exe: ['mstsc.exe'], src: [{ exe: WIN + '\\System32\\mstsc.exe' }] },
  { id: 'regedit', ko: '레지스트리 편집기', name: 'レジストリ エディター', kw: 'regedit registry レジストリ 레지스트리', exe: ['regedit.exe'], src: [{ exe: WIN + '\\regedit.exe' }] },
  // 連絡・メディア・その他
  { id: 'line', name: 'LINE', kw: 'line ライン 라인 チャット 채팅 メッセージ', exe: ['line.exe', 'linelauncher.exe'], src: [{ exe: LAD + '\\LINE\\bin\\LineLauncher.exe' }] },
  { id: 'kindle', name: 'Kindle', kw: 'kindle amazon キンドル 電子書籍 킨들 전자책', exe: ['kindle.exe'], src: [{ exe: LAD + '\\Amazon\\Kindle\\application\\Kindle.exe' }] },
  { id: 'calibre', name: 'calibre', kw: 'calibre ebook キャリバー 電子書籍 캘리버 전자책', exe: ['calibre.exe'], src: [{ exe: PF + '\\Calibre2\\calibre.exe' }] },
  { id: 'bandiview', name: 'BandiView', kw: 'bandiview image viewer 画像 ビューアー 반디뷰 이미지 뷰어', exe: ['bandiview.exe'], src: [{ exe: PF + '\\BandiView\\BandiView.exe' }] },
  { id: 'alzip', name: 'ALZip', kw: 'alzip zip 圧縮 알집 압축', exe: ['alzip.exe'], src: [{ exe: PF86 + '\\ESTsoft\\AlZip\\ALZip.exe' }, { exe: PF + '\\ESTsoft\\AlZip\\ALZip.exe' }] },
  { id: 'photoshopexpress', name: 'Photoshop Express', kw: 'photoshop express adobe フォトショップ 포토샵 写真 사진', exe: [], src: [{ appx: 'AdobeSystemsIncorporated.AdobePhotoshopExpress' }] },
  { id: 'steam', name: 'Steam', kw: 'steam game スチーム ゲーム 스팀 게임', exe: ['steam.exe'], src: [{ exe: PF86 + '\\Steam\\Steam.exe' }] },
  { id: 'battlenet', name: 'Battle.net', kw: 'battle.net blizzard バトルネット ゲーム 배틀넷 게임', exe: ['battle.net launcher.exe', 'battle.net.exe'], src: [{ exe: PF86 + '\\Battle.net\\Battle.net Launcher.exe' }] },
  { id: 'ubisoft', name: 'Ubisoft Connect', kw: 'ubisoft connect ユービーアイソフト ゲーム 유비소프트 게임', exe: ['ubisoftconnect.exe'], src: [{ exe: PF86 + '\\Ubisoft\\Ubisoft Game Launcher\\UbisoftConnect.exe' }] },
  { id: 'rockstar', name: 'Rockstar Games Launcher', kw: 'rockstar games launcher ロックスター ゲーム 락스타 게임', exe: ['launcherpatcher.exe', 'launcher.exe'], src: [{ exe: PF + '\\Rockstar Games\\Launcher\\LauncherPatcher.exe' }] }
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mlicons-'));
const list = APPS.map(a => ({ id: a.id, src: a.src }));
// 取り出し元の候補を 1 つずつ試す（あるものが見つかるまで）
const done = {};
for (let round = 0; round < 4; round++) {
  const batch = list.filter(x => !done[x.id] && x.src[round]).map(x => Object.assign({ id: x.id }, x.src[round]));
  if (!batch.length) continue;
  const lf = path.join(tmp, 'list.json');
  fs.writeFileSync(lf, JSON.stringify(batch));
  const out = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'extract-app-icons.ps1'), '-List', lf, '-OutDir', path.join(ROOT, 'icons')], { encoding: 'utf8' });
  out.split(/\r?\n/).forEach(l => { const [id, st] = l.split('\t'); if (st === 'ok') done[id] = true; });
}
fs.rmSync(tmp, { recursive: true, force: true });

const entries = [{ file: 'icons/vscode.png', name: 'VS Code', kw: 'vscode visual studio code ブイエスコード エディター 開発 プログラム 비주얼 스튜디오 코드 에디터 개발', exe: ['code.exe'] }]
  .concat(APPS.filter(a => done[a.id]).map(a => Object.assign({ file: 'icons/app-' + a.id + '.png', name: a.name }, a.ko ? { ko: a.ko } : {}, { kw: a.kw + (a.ko ? ' ' + a.ko : ''), exe: a.exe })));
const js = '/* マイランチャー  アプリのロゴ画像（tools/build-app-icons.js が作る。手で直したら、そちらの一覧も直す）\n' +
  ' * file: icons/ に置いた画像 / name: 名前（ko: 韓国語の画面での名前）/ kw: 検索語 / exe: このファイル名のアプリを登録したら自動でこのロゴを使う\n' +
  ' * 「ブランド」タブの先頭と、アイコンの検索に出ます。\n' +
  ' * ここにないアプリ（.exe / .lnk）は、補助スクリプトがアプリの中のアイコンを取り出して使います。\n' +
  ' */\nwindow.MYLAUNCHER_APP_ICONS = [\n' + entries.map(e => '  ' + JSON.stringify(e)).join(',\n') + '\n];\n';
fs.writeFileSync(path.join(ROOT, 'app-icons.js'), js);
console.log('added:', APPS.filter(a => done[a.id]).map(a => a.id).join(', '));
console.log('not found:', APPS.filter(a => !done[a.id]).map(a => a.id).join(', ') || '-');
