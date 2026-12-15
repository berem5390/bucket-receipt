// 일기: 날짜별로 글을 적고, 쓰는 대로 이 브라우저에 저장해요. (GitHub에 연결돼 있으면 같이 올라가요)
// 일기 하나 = { id, date:'2026.12.15', title, body, weather, link(버킷 항목 id), createdAt, updatedAt, deleted? }
// 지운 일기는 다른 기기에도 지워졌다고 알리려고 잠시 'deleted' 표시로 남겨 둬요 (180일 뒤 정리).
(() => {
  const app = window.BucketApp;
  const R = window.Receipts;
  if (!app || !R || !document.getElementById('diary')) return;
  const $ = s => document.querySelector(s);
  const esc = R.esc;
  const KEY = 'bucket-receipt:v2:diary';
  const CUR_KEY = KEY + ':cur';
  const WEATHER = ['맑음', '구름 조금', '흐림', '비', '눈', '바람'];
  const DOW = '일월화수목금토';
  const KEEP_DELETED = 180 * 864e5;

  const pad = n => String(n).padStart(2, '0');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const dot = d => `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const parseDot = s => { const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : new Date(); };
  const hhmm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const isBlank = e => !e.title.trim() && !e.body.trim();

  function normalize(d) {
    const now = Date.now();
    const list = d && Array.isArray(d.entries) ? d.entries : [];
    const seen = new Set();
    const entries = list
      .filter(e => e && typeof e.id === 'string' && !seen.has(e.id) && seen.add(e.id))
      .map(e => e.deleted
        ? { id: e.id, deleted: true, updatedAt: Number(e.updatedAt) || 0 }
        : {
          id: e.id,
          date: /^\d{4}\.\d{2}\.\d{2}$/.test(e.date) ? e.date : dot(new Date()),
          title: String(e.title || '').slice(0, 80),
          body: String(e.body || ''),
          weather: String(e.weather || '').slice(0, 12),
          link: String(e.link || ''),
          createdAt: Number(e.createdAt) || Number(e.updatedAt) || now,
          updatedAt: Number(e.updatedAt) || 0,
        })
      .filter(e => !e.deleted || now - e.updatedAt < KEEP_DELETED);
    return { v: 1, entries };
  }

  function load() {
    try { return normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return normalize(null); }
  }
  let diary = load();
  let cur = (() => { try { return localStorage.getItem(CUR_KEY) || ''; } catch { return ''; } })();
  const listeners = new Set();
  let saveTimer = null;
  let savedAt = 0;
  let saveFailed = false;

  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try { localStorage.setItem(KEY, JSON.stringify(diary)); saveFailed = false; savedAt = Date.now(); }
    catch { saveFailed = true; }
    drawSaved();
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
    drawSaved(true);
  }
  addEventListener('pagehide', () => { if (saveTimer) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) flush(); });
  const setCur = id => { cur = id; try { localStorage.setItem(CUR_KEY, id); } catch { /* 무시 */ } };

  const live = () => diary.entries.filter(e => !e.deleted);
  const newestFirst = () => live().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const numberOf = e => live().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt).indexOf(e) + 1;
  const current = () => live().find(e => e.id === cur) || null;

  function changed(e) {
    if (e) e.updatedAt = Date.now();
    persist();
    listeners.forEach(fn => { try { fn(); } catch (err) { console.error(err); } });
  }

  // 아무것도 안 적은 일기는 다른 일기로 넘어갈 때 정리해요
  function dropIfBlank(e) {
    if (!e || e.deleted || !isBlank(e)) return;
    Object.assign(e, { deleted: true, updatedAt: Date.now() });
    for (const k of ['date', 'title', 'body', 'weather', 'link', 'createdAt']) delete e[k];
    changed(null);
  }

  function create({ link = '', date = '' } = {}) {
    const before = current();
    if (before && isBlank(before) && !link) { $('#d-title').focus(); return; }
    dropIfBlank(before);
    const e = { id: uid(), date: date || dot(new Date()), title: '', body: '', weather: '', link, createdAt: Date.now(), updatedAt: Date.now() };
    diary.entries.push(e);
    setCur(e.id);
    changed(null);
    drawAll();
    $('#d-title').focus();
  }

  function select(id) {
    if (id === cur) return;
    dropIfBlank(current());
    setCur(id);
    drawAll();
    $('#diary').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /* ---------- 그리기 ---------- */
  function linkOptions(sel) {
    const s = app.get();
    const cats = new Map(s.cats.map(c => [c.id, c.name.trim() || '이름 없는 분류']));
    const groups = new Map([['', []]]);
    for (const i of s.items) {
      const k = cats.has(i.cat) ? i.cat : '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(i);
    }
    const opt = i => `<option value="${esc(i.id)}"${i.id === sel ? ' selected' : ''}>${i.done ? '✓ ' : ''}${esc(i.text)}</option>`;
    let html = `<option value="">관련 버킷 없음</option>`;
    for (const [k, items] of groups) {
      if (!items.length) continue;
      html += k ? `<optgroup label="${esc(cats.get(k))}">${items.map(opt).join('')}</optgroup>` : items.map(opt).join('');
    }
    if (sel && !s.items.some(i => i.id === sel)) html += `<option value="${esc(sel)}" selected>(지운 버킷)</option>`;
    return html;
  }

  function autosize(t) {
    t.style.height = 'auto';
    t.style.height = `${Math.max(220, t.scrollHeight + 2)}px`;
  }

  function drawSaved(saving) {
    const el = $('#d-saved');
    if (!el) return;
    if (saveFailed) el.textContent = '저장 공간이 가득 차서 저장하지 못했어요. 백업 파일로 저장해 두세요';
    else if (saving) el.textContent = '저장하는 중';
    else el.textContent = savedAt ? `저장됨 · ${hhmm(savedAt)}` : '쓰는 대로 자동 저장돼요';
  }

  function drawEditor() {
    const e = current();
    $('#d-editor').hidden = !e;
    $('#d-empty').hidden = !!e || live().length > 0;
    if (!e) return;
    const d = parseDot(e.date);
    const btn = $('#d-date');
    btn.textContent = `${e.date} (${DOW[d.getDay()]})`;
    btn.setAttribute('aria-label', `날짜: ${e.date}`);
    const w = $('#d-weather');
    w.innerHTML = `<option value="">날씨</option>${WEATHER.map(x => `<option${x === e.weather ? ' selected' : ''}>${x}</option>`).join('')}`;
    if (document.activeElement !== $('#d-link')) $('#d-link').innerHTML = linkOptions(e.link);
    if (document.activeElement !== $('#d-title')) $('#d-title').value = e.title;
    const body = $('#d-body');
    if (document.activeElement !== body) body.value = e.body;
    autosize(body);
    drawSaved(!!saveTimer);
  }

  function drawList() {
    const q = $('#d-search').value.trim().toLowerCase();
    const all = newestFirst().filter(e => !isBlank(e) || e.id === cur);
    const items = q ? all.filter(e => `${e.title}\n${e.body}\n${e.date}`.toLowerCase().includes(q)) : all;
    $('#d-count').textContent = all.length ? `${all.length}편` : '';
    $('#d-list-wrap').hidden = !all.length;
    const bucket = new Map(app.get().items.map(i => [i.id, i.text]));
    let month = '';
    let html = '';
    for (const e of items) {
      const d = parseDot(e.date);
      const mk = `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
      if (mk !== month) { month = mk; html += `<li class="d-month">${mk}</li>`; }
      const first = e.body.trim().split('\n')[0] || '';
      const extra = e.link && bucket.has(e.link) ? `↳ ${bucket.get(e.link)}` : first;
      html += `<li><button type="button" data-id="${esc(e.id)}"${e.id === cur ? ' aria-current="true"' : ''}>
        <span class="dd">${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${DOW[d.getDay()]}</span>
        <span class="dt">${esc(e.title.trim() || `${d.getMonth() + 1}월 ${d.getDate()}일의 일기`)}</span>
        <span class="dx">${esc(extra) || '&nbsp;'}</span>
      </button></li>`;
    }
    if (q && !items.length) html = `<li class="d-none">‘${esc(q)}’가 들어간 일기가 없어요</li>`;
    $('#d-list').innerHTML = html;
  }

  function drawAll() { drawEditor(); drawList(); app.drawReceipt(); }

  let listTimer = null;
  const soon = () => { clearTimeout(listTimer); listTimer = setTimeout(drawList, 250); };

  /* ---------- 입력 ---------- */
  $('#d-new').addEventListener('click', () => create());
  $('#d-empty-new').addEventListener('click', () => create());
  $('#d-title').addEventListener('input', e => { const d = current(); if (!d) return; d.title = e.target.value; changed(d); app.drawReceipt(); soon(); });
  $('#d-body').addEventListener('input', e => { const d = current(); if (!d) return; d.body = e.target.value; autosize(e.target); changed(d); app.drawReceipt(); soon(); });
  $('#d-weather').addEventListener('change', e => { const d = current(); if (!d) return; d.weather = e.target.value; changed(d); app.drawReceipt(); });
  $('#d-link').addEventListener('change', e => { const d = current(); if (!d) return; d.link = e.target.value; changed(d); app.drawReceipt(); soon(); });
  $('#d-date').addEventListener('click', e => {
    const d = current();
    if (!d) return;
    window.When.open(e.currentTarget, d.date, v => { if (v) { d.date = v; changed(d); drawAll(); } }, { modes: ['d'], free: false });
  });
  $('#d-save').addEventListener('click', () => { flush(); app.toast(saveFailed ? '저장하지 못했어요. 백업 파일로 저장해 두세요' : '일기를 저장했어요'); });
  $('#d-del').addEventListener('click', () => {
    const d = current();
    if (!d) return;
    const copy = { ...d };
    Object.assign(d, { deleted: true, updatedAt: Date.now() });
    for (const k of ['date', 'title', 'body', 'weather', 'link', 'createdAt']) delete d[k];
    setCur(newestFirst()[0]?.id || '');
    changed(null);
    drawAll();
    app.toast('일기를 지웠어요', {
      label: '되돌리기',
      run: () => {
        const i = diary.entries.findIndex(x => x.id === copy.id);
        const back = { ...copy, updatedAt: Date.now() };
        if (i >= 0) diary.entries[i] = back; else diary.entries.push(back);
        setCur(back.id);
        changed(null);
        drawAll();
      },
    });
  });
  $('#d-list').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) select(b.dataset.id); });
  $('#d-search').addEventListener('input', drawList);

  // 일기 전체를 글 파일(.md)로
  $('#d-export').addEventListener('click', async () => {
    flush();
    const bucket = new Map(app.get().items.map(i => [i.id, i]));
    const list = live().sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt).filter(e => !isBlank(e));
    if (!list.length) { app.toast('아직 저장할 일기가 없어요'); return; }
    const md = `# ${app.get().name ? `${app.get().name}의 ` : ''}일기\n\n` + list.map(e => {
      const d = parseDot(e.date);
      const meta = [e.weather && `날씨: ${e.weather}`, e.link && bucket.has(e.link) && `관련 버킷: ${bucket.get(e.link).text}${bucket.get(e.link).done ? ' (이룸)' : ''}`].filter(Boolean).join(' / ');
      return `## ${e.date} (${DOW[d.getDay()]}) ${e.title.trim()}\n${meta ? `\n${meta}\n` : ''}\n${e.body.trim()}\n`;
    }).join('\n');
    const now = new Date();
    try {
      await app.saveFile(new Blob([md], { type: 'text/markdown' }), `일기-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.md`);
      app.toast('일기를 글 파일로 저장했어요');
    } catch (err) {
      app.toast(err && err.code === 'declined' ? '저장을 취소했어요' : '파일을 저장하지 못했어요');
    }
  });

  /* ---------- 영수증, 다른 스크립트와 연결 ---------- */
  function renderReceipt(el, state) {
    const e = current() || { id: 'preview', date: dot(new Date()), title: '', body: '', weather: '', link: '' };
    const link = e.link ? state.items.find(i => i.id === e.link) || null : null;
    R.renderDiary(el, state, e, link, current() ? numberOf(e) : live().length + 1);
  }

  window.Diary = {
    renderReceipt,
    create,
    show() { if (!current() && live().length) setCur(newestFirst()[0].id); drawAll(); },
    refresh: drawAll,
    get: () => JSON.parse(JSON.stringify(diary)),
    // 바깥(동기화·백업)에서 받은 일기로 바꿔요. onChange 는 부르지 않아요.
    replace(d, notify = false) {
      diary = normalize(d);
      try { localStorage.setItem(KEY, JSON.stringify(diary)); } catch { /* 무시 */ }
      if (!current() && live().length) setCur(newestFirst()[0].id);
      drawEditor(); drawList();
      if (app.getMode() === 'diary') app.drawReceipt();
      if (notify) listeners.forEach(fn => { try { fn(); } catch (err) { console.error(err); } });
    },
    onChange(fn) { listeners.add(fn); },
    editingId: () => (document.activeElement && document.activeElement.closest('#d-editor') ? cur : ''),
    title: () => { const e = current(); return e ? e.date.replace(/\./g, '') : ''; },
  };

  if (!current() && live().length) setCur(newestFirst()[0].id);
  drawEditor();
  drawList();
  if (app.getMode() === 'diary') app.drawReceipt();
})();
