/* マイランチャー  background.js（拡張機能の裏で動く部分）
 * 締切が近いタスクを Windows の通知で知らせる。
 * タスクは画面（app.js）が保存のたびに chrome.storage.local の ml_tasks に写しておく（未完了で締切日のあるものだけ）。
 * 15 分ごとに確かめ、設定の時刻を過ぎたら 1 日 1 回だけ通知する。
 */
'use strict';

const ALARM = 'ml-check';

function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function daysUntil(due) {
  const a = new Date(due + 'T00:00:00');
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((a - t) / 86400000);
}

function setup() {
  chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: 15 });
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

chrome.alarms.onAlarm.addListener(function (a) {
  if (a.name === ALARM) check(false);
});

// 設定画面の「通知を試す」
chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
  if (msg && msg.type === 'ml-check') {
    check(true).then(function (n) { reply({ count: n }); });
    return true;
  }
  return false;
});

// 通知を押したら新しいタブ（＝マイランチャー）を開く
chrome.notifications.onClicked.addListener(function (id) {
  if (id.indexOf('ml-') === 0) {
    chrome.tabs.create({});
    chrome.notifications.clear(id);
  }
});

async function check(force) {
  const st = await chrome.storage.local.get(['ml_tasks', 'ml_notify', 'ml_last', 'ml_lang']);
  const ko = st.ml_lang === 'ko';
  const conf = st.ml_notify || { on: true, hour: 9 };
  const today = ymd(new Date());
  if (!force) {
    if (!conf.on) return 0;
    if (new Date().getHours() < conf.hour) return 0;
    if (st.ml_last === today) return 0;
    await chrome.storage.local.set({ ml_last: today });
  }
  const items = (Array.isArray(st.ml_tasks) ? st.ml_tasks : [])
    .filter(function (t) { return t && typeof t.text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.due); })
    .map(function (t) { return { text: t.text, n: daysUntil(t.due) }; })
    .filter(function (t) { return t.n <= 1; })
    .sort(function (a, b) { return a.n - b.n; });

  if (!items.length) {
    if (force) {
      notify('ml-test-' + Date.now(), 'icons/notify-2705.png', ko ? '마감 알림' : '締切のお知らせ',
        ko ? '오늘·내일이 마감인 할 일이나 마감이 지난 할 일이 없습니다.' : '今日・明日が締切のタスクや、締切を過ぎたタスクはありません。');
    }
    return 0;
  }
  const lines = items.slice(0, 6).map(function (t) {
    if (t.n < 0) return '👿 ' + (-t.n) + (ko ? '일 지남: ' : ' 日過ぎ: ') + t.text;
    if (t.n === 0) return (ko ? '😡 오늘: ' : '😡 今日: ') + t.text;
    return (ko ? '😠 내일: ' : '😠 明日: ') + t.text;
  });
  if (items.length > 6) lines.push(ko ? '그 외 ' + (items.length - 6) + '건' : 'ほか ' + (items.length - 6) + ' 件');
  const worst = items[0].n;
  const icon = worst < 0 ? 'icons/notify-1f47f.png' : worst === 0 ? 'icons/notify-1f621.png' : 'icons/notify-1f620.png';
  notify('ml-due-' + Date.now(), icon, (ko ? '마감 알림 (' + items.length + '건)' : '締切のお知らせ（' + items.length + ' 件）'), lines.join('\n'));
  return items.length;
}

function notify(id, icon, title, message) {
  chrome.notifications.create(id, {
    type: 'basic', iconUrl: icon, title: title, message: message, priority: 2
  });
}
