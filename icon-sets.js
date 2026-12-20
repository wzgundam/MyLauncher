/* マイランチャー  アイコンの分類（ショートカットの追加・編集ダイアログで使う）
 * 形式: "Bootstrap Icons の名前:日本語の検索語（空白区切り）" を | でつなぐ。
 * アイコンの形は vendor/bootstrap-icons/bi-data.js にある（Bootstrap Icons, MIT License）。
 * このファイルとアイコンの形は、ダイアログを開いたときだけ読み込む。
 */
window.MYLAUNCHER_ICON_SETS = [
  {
    id: 'pop', name: 'おすすめ', icons:
      'house-door:家 ホーム|star-fill:星 お気に入り|heart-fill:ハート 好き|bookmark-fill:ブックマーク しおり|globe2:地球 ウェブ ネット|search:検索 虫眼鏡|' +
      'gear-fill:設定 歯車|lightning-charge-fill:雷 稲妻 速い|fire:火 炎 人気|rocket-takeoff:ロケット 起動|trophy-fill:トロフィー 優勝|flag-fill:旗 フラグ|' +
      'pin-angle-fill:ピン 固定|link-45deg:リンク|grid-3x3-gap-fill:グリッド アプリ|compass:コンパス 方位|lightbulb-fill:電球 アイデア|bell-fill:ベル 通知|' +
      'clock-fill:時計 時間|calendar3:カレンダー 予定|envelope-fill:メール 封筒|chat-dots-fill:チャット 会話|folder-fill:フォルダー|file-earmark-text-fill:ファイル 文書|' +
      'cloud-fill:クラウド 雲|camera-fill:カメラ 写真|music-note-beamed:音楽 音符|play-circle-fill:再生 動画|cart-fill:カート 買い物|briefcase-fill:かばん 仕事|' +
      'tools:工具 道具 ツール|journal-bookmark-fill:ノート 手帳|person-circle:人 アカウント|shield-fill-check:盾 セキュリティ 安全|emoji-smile-fill:笑顔 顔|gem:宝石 ダイヤ'
  },
  {
    id: 'work', name: '仕事', icons:
      'briefcase:かばん 仕事 ビジネス|building:ビル 会社 オフィス|buildings:ビル 会社|calendar-week:カレンダー 週|calendar-check:カレンダー 予定 確認|calendar2-event:カレンダー 行事|' +
      'clipboard-check:クリップボード チェック 確認|clipboard-data:クリップボード データ 報告|list-task:リスト タスク 一覧|list-check:チェックリスト|check2-square:チェック 完了|kanban:かんばん 進捗|' +
      'journal-text:手帳 日誌 議事録|pencil-square:編集 書く 鉛筆|printer:プリンター 印刷|calculator:電卓 計算|graph-up-arrow:グラフ 上昇 売上|bar-chart-line:棒グラフ 集計|' +
      'pie-chart-fill:円グラフ 割合|person-badge:名札 社員証|people-fill:人々 チーム メンバー|person-workspace:作業 在宅 デスク|diagram-3:組織図 図|easel:ホワイトボード 発表|' +
      'megaphone:メガホン お知らせ 告知|award:賞 表彰|alarm:目覚まし アラーム|stopwatch:ストップウォッチ 時間|hourglass-split:砂時計 待ち|inbox:受信箱 インボックス|' +
      'archive:アーカイブ 保管|paperclip:クリップ 添付|patch-check:はんこ 印鑑 承認|vector-pen:署名 サイン ペン|clipboard2-pulse:状況 監視|bullseye:目標 的'
  },
  {
    id: 'file', name: 'ファイル', icons:
      'folder:フォルダー|folder2-open:フォルダー 開く|folder-fill:フォルダー|folder-symlink:フォルダー 共有 ショートカット|folder-check:フォルダー 確認|file-earmark:ファイル|' +
      'file-earmark-text:ファイル テキスト 文書|file-earmark-excel:エクセル 表計算|file-earmark-word:ワード 文書|file-earmark-ppt:パワーポイント 資料 スライド|file-earmark-pdf:PDF|file-earmark-image:画像ファイル|' +
      'file-earmark-zip:ZIP 圧縮|file-earmark-code:コード ファイル|file-earmark-spreadsheet:表 スプレッドシート|file-earmark-music:音楽ファイル|file-earmark-play:動画ファイル|file-earmark-lock:鍵 ファイル 秘密|' +
      'filetype-csv:CSV|filetype-xlsx:エクセル XLSX|filetype-docx:ワード DOCX|filetype-pptx:パワーポイント PPTX|filetype-pdf:PDF|filetype-txt:テキスト TXT|' +
      'hdd:ハードディスク ドライブ|hdd-network:ネットワークドライブ 共有|device-hdd:ディスク|usb-drive:USB メモリ|sd-card:SDカード|cloud-arrow-up:アップロード クラウド|' +
      'cloud-arrow-down:ダウンロード クラウド|download:ダウンロード|upload:アップロード|box-seam:箱 荷物|trash3:ゴミ箱 削除|files:ファイル 複数 コピー'
  },
  {
    id: 'talk', name: '連絡', icons:
      'envelope:メール 封筒|envelope-paper:メール 手紙|envelope-at:メール アドレス|inbox-fill:受信箱|send:送信 送る|send-fill:送信|' +
      'chat:チャット|chat-dots:チャット 会話|chat-left-text:メッセージ|chat-square-quote:引用 コメント|telephone:電話|telephone-fill:電話|' +
      'phone:スマホ 携帯|headset:ヘッドセット サポート|person-lines-fill:連絡先 名簿|people:人々 グループ|at:アット メール|reply:返信|' +
      'broadcast:配信 放送|rss:RSS フィード|bell:ベル 通知|mailbox:郵便受け ポスト|translate:翻訳 言語|voicemail:留守電 ボイスメール|' +
      'camera-video:ビデオ会議 カメラ|person-video3:オンライン会議|calendar-event:予定 イベント|share:共有 シェア|question-circle:質問 ヘルプ|info-circle:情報 案内'
  },
  {
    id: 'net', name: 'ネット・道具', icons:
      'globe:地球 ウェブ|globe2:地球 ネット|globe-asia-australia:アジア 世界|browser-chrome:クローム ブラウザー|browser-edge:エッジ ブラウザー|browser-firefox:ファイアフォックス|' +
      'browser-safari:サファリ|wifi:Wi-Fi 無線|router:ルーター|cloud:クラウド|link:リンク|qr-code:QRコード|' +
      'search:検索|shield-lock:盾 鍵 セキュリティ|lock:鍵 ロック|key:鍵 キー パスワード|fingerprint:指紋 認証|gear-wide-connected:設定 歯車|' +
      'sliders:調整 スライダー|tools:工具 ツール|wrench-adjustable:レンチ 修理|hammer:ハンマー 工具|magic:魔法 自動|robot:ロボット AI|' +
      'cpu:CPU チップ|display:モニター 画面|laptop:ノートパソコン PC|pc-display:パソコン PC|tablet:タブレット|keyboard:キーボード|' +
      'mouse:マウス|printer-fill:プリンター|speedometer2:速度 計測|activity:アクティビティ 監視|signpost-split:道しるべ 案内|map:地図'
  },
  {
    id: 'media', name: 'メディア', icons:
      'play-btn-fill:再生 動画|play-circle:再生|youtube:YouTube ユーチューブ 動画|film:映画 フィルム|camera-reels:映像 撮影|camera-video-fill:ビデオ カメラ|' +
      'camera:カメラ 写真|image:画像 写真|images:画像 アルバム|music-note-beamed:音楽 音符|music-player:音楽プレーヤー|headphones:ヘッドホン 音楽|' +
      'mic-fill:マイク 録音|vinyl-fill:レコード 音楽|spotify:Spotify スポティファイ 音楽|twitch:Twitch 配信|tv:テレビ|controller:ゲーム コントローラー|' +
      'joystick:ゲーム ジョイスティック|newspaper:新聞 ニュース|book:本 読書|book-half:本 読書|journal-richtext:雑誌 記事|palette:パレット 絵 デザイン|' +
      'brush:筆 ブラシ 絵|easel2:イーゼル 美術|broadcast-pin:配信 ポッドキャスト|disc:ディスク CD|cassette:カセット|boombox:ラジカセ 音楽|' +
      'collection-play:プレイリスト 動画|badge-4k:4K 高画質|soundwave:音 波形|projector:プロジェクター'
  },
  {
    id: 'shop', name: '買い物・お金', icons:
      'cart3:カート 買い物 通販|bag:袋 買い物|bag-heart:袋 お気に入り|basket:かご 買い物|shop:店 ショップ|shop-window:店 ショーウィンドウ|' +
      'gift:プレゼント ギフト|tag:タグ 値札|tags:タグ セール|receipt:レシート 領収書|credit-card:クレジットカード 支払い|wallet2:財布|' +
      'cash-coin:お金 硬貨|cash-stack:お金 札束|coin:コイン 硬貨|piggy-bank:貯金箱 貯金|bank:銀行|currency-yen:円 お金|' +
      'currency-dollar:ドル お金|currency-exchange:両替 為替|graph-up:グラフ 株価 投資|truck:トラック 配送 配達|box2:箱 荷物 宅配|ticket-perforated:チケット 券|' +
      'percent:パーセント 割引|amazon:Amazon アマゾン|paypal:PayPal ペイパル|upc-scan:バーコード|calculator-fill:電卓 家計|safe:金庫'
  },
  {
    id: 'life', name: '生活・趣味', icons:
      'house:家 ホーム|house-heart:家 家族|cup-hot:コーヒー カフェ 飲み物|egg-fried:料理 食事 レシピ|basket2:かご 食料品|heart-pulse:健康 心拍|' +
      'hospital:病院|capsule:薬 カプセル|bicycle:自転車|car-front:車 ドライブ|bus-front:バス|train-front:電車 鉄道 乗換|' +
      'airplane:飛行機 旅行|geo-alt:場所 地点 地図|map:地図|signpost:標識 道|sun:太陽 晴れ 天気|cloud-sun:天気 くもり|' +
      'umbrella:傘 雨|snow:雪|moon-stars:月 夜|tree:木 自然|flower1:花|bug:虫|' +
      'balloon:風船 お祝い|cake2:ケーキ 誕生日|trophy:トロフィー スポーツ|dribbble:ボール スポーツ|emoji-smile:笑顔|backpack:リュック 旅行|' +
      'luggage:スーツケース 旅行|scissors:はさみ|thermometer-half:温度 体温|droplet:水 しずく|tree-fill:公園 森|globe-americas:世界 旅行'
  },
  {
    id: 'dev', name: '開発', icons:
      'code-slash:コード プログラム|terminal:ターミナル コマンド|braces:波かっこ コード|bug-fill:バグ 不具合|git:Git ギット|github:GitHub ギットハブ|' +
      'gitlab:GitLab|database:データベース DB|server:サーバー|hdd-stack:サーバー ストレージ|cpu-fill:CPU|diagram-2:図 構成|' +
      'filetype-js:JavaScript JS|filetype-py:Python パイソン|filetype-html:HTML|filetype-json:JSON|filetype-sql:SQL|filetype-css:CSS|' +
      'boxes:箱 パッケージ|box:箱 パッケージ|stack:スタック 重なり|layers:レイヤー|cloud-check:クラウド 確認|window-stack:ウィンドウ|' +
      'bootstrap:Bootstrap ブートストラップ|markdown:Markdown マークダウン|regex:正規表現|command:コマンド|plug:プラグイン 接続|puzzle:パズル 拡張'
  },
  {
    id: 'brand', name: 'ブランド', icons:
      'google:Google グーグル|microsoft:Microsoft マイクロソフト|windows:Windows ウィンドウズ|apple:Apple アップル|android2:Android アンドロイド|amazon:Amazon アマゾン|' +
      'facebook:Facebook フェイスブック|instagram:Instagram インスタグラム|twitter-x:X Twitter ツイッター|threads:Threads スレッズ|linkedin:LinkedIn リンクトイン|youtube:YouTube ユーチューブ|' +
      'twitch:Twitch|tiktok:TikTok ティックトック|reddit:Reddit|pinterest:Pinterest|spotify:Spotify|github:GitHub|' +
      'slack:Slack スラック|discord:Discord ディスコード|line:LINE ライン|wechat:WeChat|whatsapp:WhatsApp|telegram:Telegram テレグラム|' +
      'dropbox:Dropbox|paypal:PayPal|wordpress:WordPress|medium:Medium|steam:Steam スチーム|playstation:PlayStation プレステ|' +
      'xbox:Xbox|nintendo-switch:Nintendo Switch 任天堂|mastodon:Mastodon|behance:Behance|openai:OpenAI ChatGPT|claude:Claude クロード|' +
      'stars:Gemini ジェミニ AI きらきら|perplexity:Perplexity|bing:Bing|skype:Skype スカイプ|microsoft-teams:Teams チームズ|messenger:Messenger'
  }
];

// 絵文字（文字のアイコンとして使う）
window.MYLAUNCHER_EMOJI = [
  '🌐', '⭐', '📁', '📄', '📊', '📝', '📺', '📅', '💬', '🎫', '🔧', '🏠',
  '📧', '📞', '💼', '🏢', '📈', '🧾', '💰', '🛒', '🎁', '🎵', '🎬', '📷',
  '🎮', '📚', '📰', '✈️', '🚃', '🍔', '☕', '🏥', '💡', '🔒', '🔑', '⚙️',
  '🤖', '💻', '🖨️', '🗂️', '📌', '❤️', '🔥', '✅', '⚠️', '🌸', '🐱', '🍀'
];

