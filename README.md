# マイランチャー / 마이런처

Chrome・Edge の新しいタブを、ショートカットとタスクの画面に変える拡張機能（Manifest V3）です。
크롬·엣지의 새 탭을 바로가기·할 일 화면으로 바꿔 주는 확장 프로그램입니다.

- ショートカット（URL・ファイル・フォルダー・アプリ・`chrome://` の画面）、ページ、フォルダー、よく使う順の列
- タスク（締切・重要度・繰り返し・メモ・通知）、D-day、Web 検索
- 画面は日本語・韓国語。外部のサーバーに何も送らない（サイトのアイコンの取得を除く）

## 使い方 / 사용법

1. このリポジトリを取得（Code → Download ZIP など）して展開します。
2. `chrome://extensions` → **デベロッパー モード** をオン → **パッケージ化されていない拡張機能を読み込む** → このフォルダーを選びます。
3. PC のファイル・フォルダー・.bat を開くには `helper/install.ps1` を右クリック → **PowerShell で実行**（管理者権限は不要）。

くわしくは [사용설명서/](사용설명서/) の説明書（日本語・韓国語）をご覧ください。

## 開発用 / 개발용

| コマンド | 内容 |
|---|---|
| `node tools/build-installer.js` | 配る用の `dist/MyLauncher-<版>.zip`（setup.bat 付き）を作る |
| `node tools/build-manual.js` | 説明書の Markdown から HTML を作る |
| `node tools/build-app-icons.js` | この PC のアプリのロゴを取り出す（`icons/app-*.png`・`app-icons-local.js`。商標なので git に入れない） |
| `powershell -File tools/build-favicon.ps1` | アイコンの PNG を作る |

ビルドの手順はなく、ファイルをそのまま読み込みます。仕様は [引き継ぎ/](引き継ぎ/) にあります。
