'use strict';

/* ====== データ ====== */
const STORE_KEY = 'sukimono.v1';

const CATEGORIES = [
  ['食べ物', '🍙'], ['飲み物', '☕'], ['趣味', '🎨'], ['スポーツ', '⚽'],
  ['音楽', '🎵'], ['映画・ドラマ', '🎬'], ['本・マンガ', '📚'], ['ゲーム', '🎮'],
  ['旅行・場所', '✈️'], ['動物', '🐾'], ['ファッション', '👕'], ['推し・人物', '⭐'],
  ['仕事・勉強', '💼'], ['家族・近況', '🏠'], ['苦手なもの', '🙅'], ['その他', '💬'],
];
const CAT_ICON = Object.fromEntries(CATEGORIES);

let db = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY));
    if (d && Array.isArray(d.people) && Array.isArray(d.items)) return d;
  } catch (e) { /* 壊れていたら空から */ }
  return { people: [], items: [] };
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(db));
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function fmtDate(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  const now = new Date();
  return (y === now.getFullYear() ? '' : `${y}/`) + `${m}/${d}`;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const person = id => db.people.find(p => p.id === id);
const itemsOf = id => db.items.filter(i => i.personId === id);

function touch(p) { p.updatedAt = Date.now(); }

/* ====== 画面の部品 ====== */
const $ = s => document.querySelector(s);
const view = $('#view');

function avatar(p, big) {
  const name = p.name || '?';
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)) % 360;
  return `<div class="avatar${big ? ' big' : ''}" style="background:hsl(${h} 55% 60%)">${esc([...name][0])}</div>`;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 1800);
}

/* ====== 画面切り替え ====== */
let state = { q: '', group: '' };

function route() {
  const h = location.hash.slice(1) || '/';
  const [, page, id] = h.split('/');
  closeSheet();
  if (page === 'p' && person(id)) return renderPerson(id);
  if (page === 'settings') return renderSettings();
  renderHome();
}
window.addEventListener('hashchange', route);

function setTop(title, back, fab) {
  $('#title').textContent = title;
  $('#backBtn').hidden = !back;
  $('#menuBtn').hidden = !!back;
  $('#fab').hidden = !fab;
  $('#fab').onclick = fab || null;
}
$('#backBtn').onclick = () => {
  if (history.length > 1) history.back(); else location.hash = '#/';
};
$('#menuBtn').onclick = () => { location.hash = '#/settings'; };

/* ====== ホーム（人物一覧） ====== */
function renderHome() {
  setTop('好きなもの帳', false, () => personSheet());
  const groups = [...new Set(db.people.map(p => p.group).filter(Boolean))].sort();
  if (state.group && !groups.includes(state.group)) state.group = '';

  view.innerHTML = `
    <input id="q" class="search" type="search" placeholder="名前・好きなもので検索" value="${esc(state.q)}">
    ${groups.length ? `<div class="chips">
      <button class="chip ${state.group ? '' : 'on'}" data-g="">すべて</button>
      ${groups.map(g => `<button class="chip ${state.group === g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}
    </div>` : ''}
    <div id="list"></div>`;

  const q = $('#q');
  q.oninput = () => { state.q = q.value; renderList(); };
  view.querySelectorAll('.chip').forEach(b => b.onclick = () => { state.group = b.dataset.g; renderHome(); });
  renderList();
}

function renderList() {
  const list = $('#list');
  if (!db.people.length) {
    list.innerHTML = `<div class="empty"><div class="big">🗒️</div>
      <p>まだ誰も登録されていません。<br>右下の「＋」から人を追加しましょう。</p></div>`;
    return;
  }
  const q = state.q.trim().toLowerCase();
  const has = s => (s || '').toLowerCase().includes(q);

  const rows = db.people
    .filter(p => !state.group || p.group === state.group)
    .map(p => {
      const items = itemsOf(p.id);
      const hits = q ? items.filter(i => has(i.text) || has(i.note) || has(i.category)) : [];
      const selfHit = q ? (has(p.name) || has(p.kana) || has(p.group) || has(p.memo)) : true;
      return { p, items, hits, show: selfHit || hits.length };
    })
    .filter(r => r.show)
    .sort((a, b) => (b.p.updatedAt || 0) - (a.p.updatedAt || 0));

  if (!rows.length) {
    list.innerHTML = `<div class="empty"><p>「${esc(state.q)}」に当てはまる人はいません。</p></div>`;
    return;
  }

  list.innerHTML = rows.map(({ p, items, hits }) => {
    const shown = hits.length ? hits : [...items].sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0)).slice(0, 4);
    const meta = [p.group, `${items.length}件`, p.lastMet ? `最後に話した日 ${fmtDate(p.lastMet)}` : ''].filter(Boolean).join(' ・ ');
    return `<div class="card" data-id="${p.id}">
      <div class="person-row">${avatar(p)}
        <div class="person-main">
          <div class="person-name">${esc(p.name)}</div>
          <div class="person-meta">${esc(meta)}</div>
        </div>
      </div>
      ${shown.length ? `<div class="tags">${shown.map(i =>
        `<span class="tag ${hits.length ? 'hit' : ''}">${CAT_ICON[i.category] || '💬'} ${esc(i.text)}</span>`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  list.querySelectorAll('.card').forEach(c => c.onclick = () => { location.hash = `#/p/${c.dataset.id}`; });
}

/* ====== 人物ページ ====== */
function renderPerson(id) {
  const p = person(id);
  setTop(p.name, true, () => itemSheet(id));
  const items = itemsOf(id);

  // カテゴリの並び順どおりにまとめる
  const order = CATEGORIES.map(c => c[0]);
  const byCat = {};
  for (const i of items) (byCat[i.category] ||= []).push(i);
  const cats = Object.keys(byCat).sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  const meta = [p.kana, p.group].filter(Boolean).join(' ・ ');
  view.innerHTML = `
    <div class="profile">${avatar(p, true)}
      <div><h2>${esc(p.name)}</h2>
        <div class="person-meta">${esc(meta)}</div>
        <div class="person-meta">${p.lastMet ? `最後に話した日：${esc(fmtDate(p.lastMet))}` : ''}</div>
      </div>
    </div>
    ${p.memo ? `<div class="memo-box">${esc(p.memo)}</div>` : ''}
    <div class="btn-row">
      <button class="btn primary" id="addItem">＋ 好きなものを追加</button>
    </div>
    <div class="btn-row">
      <button class="btn" id="met">今日話した</button>
      <button class="btn" id="editP">プロフィール編集</button>
    </div>
    ${items.length ? cats.map(cat => `
      <div class="section-title">${CAT_ICON[cat] || '💬'} ${esc(cat)}</div>
      ${byCat[cat].sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0)).map(i => `
        <div class="card item ${i.talked ? 'talked' : ''}" data-id="${i.id}">
          <div class="item-body">
            <div class="item-text">${i.star ? '<span class="star">★</span> ' : ''}${esc(i.text)}${i.talked ? '<span class="badge">話題にした</span>' : ''}</div>
            ${i.note ? `<div class="item-note">${esc(i.note)}</div>` : ''}
            ${i.date ? `<div class="item-date">${esc(fmtDate(i.date))} に聞いた</div>` : ''}
          </div>
        </div>`).join('')}
    `).join('') : `<div class="empty"><div class="big">💡</div><p>会話で聞いた好きなものや趣味を<br>メモしておきましょう。</p></div>`}`;

  $('#addItem').onclick = () => itemSheet(id);
  $('#editP').onclick = () => personSheet(id);
  $('#met').onclick = () => { p.lastMet = today(); touch(p); save(); renderPerson(id); toast('今日話したことを記録しました'); };
  view.querySelectorAll('.item').forEach(c => c.onclick = () => itemSheet(id, c.dataset.id));
}

/* ====== 入力シート ====== */
function openSheet(html) {
  const s = $('#sheet');
  s.innerHTML = html;
  s.hidden = false;
  $('#sheetBackdrop').hidden = false;
  s.scrollTop = 0;
  return s;
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheetBackdrop').hidden = true;
}
$('#sheetBackdrop').onclick = closeSheet;

function personSheet(id) {
  const p = id ? person(id) : {};
  const groups = [...new Set(db.people.map(x => x.group).filter(Boolean))];
  const s = openSheet(`
    <h3>${id ? 'プロフィール編集' : '人を追加'}</h3>
    <div class="field"><label>名前</label><input id="f-name" value="${esc(p.name)}" placeholder="例：山田さん" autocomplete="off"></div>
    <div class="field"><label>よみがな（検索用・任意）</label><input id="f-kana" value="${esc(p.kana)}" autocomplete="off"></div>
    <div class="field"><label>グループ（任意）</label><input id="f-group" list="groups" value="${esc(p.group)}" placeholder="例：職場、友だち、取引先" autocomplete="off">
      <datalist id="groups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
    <div class="field"><label>メモ（どんな人か、出会ったきっかけなど）</label><textarea id="f-memo">${esc(p.memo)}</textarea></div>
    <div class="btn-row"><button class="btn" id="cancel">やめる</button><button class="btn primary" id="ok">保存</button></div>
    ${id ? '<div class="btn-row"><button class="btn danger" id="del">この人を削除</button></div>' : ''}`);

  s.querySelector('#cancel').onclick = closeSheet;
  s.querySelector('#ok').onclick = () => {
    const name = s.querySelector('#f-name').value.trim();
    if (!name) { toast('名前を入れてください'); return; }
    const target = id ? p : { id: uid(), createdAt: Date.now() };
    Object.assign(target, {
      name,
      kana: s.querySelector('#f-kana').value.trim(),
      group: s.querySelector('#f-group').value.trim(),
      memo: s.querySelector('#f-memo').value.trim(),
    });
    touch(target);
    if (!id) db.people.push(target);
    save();
    closeSheet();
    if (id) renderPerson(id); else location.hash = `#/p/${target.id}`;
  };
  const del = s.querySelector('#del');
  if (del) del.onclick = () => {
    if (!confirm(`${p.name} さんと、登録した好きなもの ${itemsOf(id).length} 件を削除しますか？`)) return;
    db.people = db.people.filter(x => x.id !== id);
    db.items = db.items.filter(i => i.personId !== id);
    save();
    location.hash = '#/';
    toast('削除しました');
  };
  if (!id) setTimeout(() => s.querySelector('#f-name').focus(), 50);
}

function itemSheet(personId, itemId) {
  const i = itemId ? db.items.find(x => x.id === itemId) : { category: itemSheet.lastCat || '趣味', date: today() };
  const s = openSheet(`
    <h3>${itemId ? '好きなものを編集' : `${esc(person(personId).name)} さんの好きなもの`}</h3>
    <div class="field"><label>種類</label>
      <select id="f-cat">${CATEGORIES.map(([c, ic]) => `<option value="${esc(c)}" ${c === i.category ? 'selected' : ''}>${ic} ${esc(c)}</option>`).join('')}</select></div>
    <div class="field"><label>内容</label><input id="f-text" value="${esc(i.text)}" placeholder="例：キャンプ、辛いラーメン、阪神タイガース" autocomplete="off"></div>
    <div class="field"><label>詳しく（会話の内容、次に聞きたいことなど）</label><textarea id="f-note" placeholder="例：毎年夏に家族で行く。おすすめのキャンプ場を聞いてみる">${esc(i.note)}</textarea></div>
    <div class="field"><label>聞いた日</label><input id="f-date" type="date" value="${esc(i.date)}"></div>
    <label class="check"><input type="checkbox" id="f-star" ${i.star ? 'checked' : ''}> ★ 特に好きなもの</label>
    <label class="check"><input type="checkbox" id="f-talked" ${i.talked ? 'checked' : ''}> この話題はもう話した</label>
    <div class="btn-row"><button class="btn" id="cancel">やめる</button><button class="btn primary" id="ok">保存</button></div>
    ${itemId ? '' : '<div class="btn-row"><button class="btn" id="okNext">保存して続けて追加</button></div>'}
    ${itemId ? '<div class="btn-row"><button class="btn danger" id="del">削除</button></div>' : ''}`);

  const commit = () => {
    const text = s.querySelector('#f-text').value.trim();
    if (!text) { toast('内容を入れてください'); return false; }
    const target = itemId ? i : { id: uid(), personId, createdAt: Date.now() };
    Object.assign(target, {
      category: s.querySelector('#f-cat').value,
      text,
      note: s.querySelector('#f-note').value.trim(),
      date: s.querySelector('#f-date').value,
      star: s.querySelector('#f-star').checked,
      talked: s.querySelector('#f-talked').checked,
    });
    itemSheet.lastCat = target.category;
    if (!itemId) db.items.push(target);
    touch(person(personId));
    save();
    return true;
  };
  s.querySelector('#cancel').onclick = closeSheet;
  s.querySelector('#ok').onclick = () => { if (commit()) { closeSheet(); renderPerson(personId); } };
  const next = s.querySelector('#okNext');
  if (next) next.onclick = () => { if (commit()) { renderPerson(personId); itemSheet(personId); toast('保存しました'); } };
  const del = s.querySelector('#del');
  if (del) del.onclick = () => {
    if (!confirm(`「${i.text}」を削除しますか？`)) return;
    db.items = db.items.filter(x => x.id !== itemId);
    save(); closeSheet(); renderPerson(personId);
  };
  if (!itemId) setTimeout(() => s.querySelector('#f-text').focus(), 50);
}

/* ====== 設定（バックアップ） ====== */
function renderSettings() {
  setTop('設定・バックアップ', true, null);
  view.innerHTML = `
    <div class="menu-list">
      <div class="card" id="export"><span>📤 バックアップを書き出す</span><span>›</span></div>
      <div class="card" id="import"><span>📥 バックアップから読み込む</span><span>›</span></div>
    </div>
    <input type="file" id="file" accept="application/json,.json" hidden>
    <p class="note">登録数：${db.people.length}人・好きなもの ${db.items.length}件</p>
    <p class="note">データはこのiPhoneの中だけに保存されます。機種変更やSafariのデータ削除に備えて、ときどきバックアップを書き出して「ファイル」アプリやiCloud Driveに保存してください。</p>
    <p class="note">読み込みは今のデータに追加（同じものは上書き）する形なので、今のデータは消えません。</p>`;

  $('#export').onclick = async () => {
    const json = JSON.stringify({ app: 'sukimono', version: 1, exportedAt: new Date().toISOString(), ...db }, null, 2);
    const name = `好きなもの帳_${today()}.json`;
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('#import').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.people) || !Array.isArray(d.items)) throw new Error('形式が違います');
      const merge = (cur, add) => {
        const m = new Map(cur.map(x => [x.id, x]));
        for (const x of add) if (x && x.id) m.set(x.id, x);
        return [...m.values()];
      };
      db.people = merge(db.people, d.people);
      db.items = merge(db.items, d.items);
      save();
      toast(`読み込みました（${d.people.length}人・${d.items.length}件）`);
      renderSettings();
    } catch (err) {
      toast('読み込めませんでした：' + err.message);
    }
  };
}

/* ====== 起動 ====== */
route();

// iOSでデータが消されにくくする
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
}
