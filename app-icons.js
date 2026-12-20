/* マイランチャー  アプリのロゴ画像（手で書く。git に入る）
 * file: icons/ に置いた画像 / name: 名前（ko: 韓国語の画面での名前）/ kw: 検索語 / exe: このファイル名のアプリを登録したら自動でこのロゴを使う
 * 「ブランド」タブの先頭と、アイコンの検索に出ます。
 * この PC のアプリから取り出したロゴ（Excel・Chrome など）は app-icons-local.js に入る（tools/build-app-icons.js が作る。
 * 各社の商標なので git には入れない）。ここにないアプリ（.exe / .lnk）は、補助スクリプトがアプリの中のアイコンを取り出して使います。
 */
window.MYLAUNCHER_APP_ICONS = [
  {"file":"icons/vscode.png","name":"VS Code","kw":"vscode visual studio code ブイエスコード エディター 開発 プログラム 비주얼 스튜디오 코드 에디터 개발","exe":["code.exe"]}
];
