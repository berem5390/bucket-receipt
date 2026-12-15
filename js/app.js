// 버킷리스트 영수증: 화면에서 목록을 고치면 영수증이 바로 다시 찍혀요.
// 데이터는 이 브라우저의 localStorage 에 저장돼요. (사진은 따로 저장)
(() => {
  const $ = s => document.querySelector(s);
  const { esc, TEMPLATES, tint } = window.Receipts;
  const KEY = 'bucket-receipt:v2';
  const PHOTO_KEY = KEY + ':photo';
  const H2C = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  const MAX_FAVS = 12;
  const PRESETS = [
    ['#e8590c', '주황'], ['#e03157', '체리'], ['#2f5bea', '파랑'], ['#4cb4e7', '하늘'],
    ['#1f8a5b', '초록'], ['#63c74d', '연두'], ['#7048e8', '보라'], ['#1a1a1a', '검정'],
  ];
  const SAMPLE_CATS = ['여행', '배우기', '경험'];
  const SAMPLE = [ // [할 일, 시기, 이룸, 분류 번호]
    ['아이슬란드에서 오로라 보기', '2025.02', true, 0],
    ['제주 올레길 완주', '2024.10', true, 0],
    ['산티아고 순례길 걷기', '2027', false, 0],
    ['기차로 시베리아 횡단', '2029', false, 0],
    ['몽골 초원에서 별 보며 캠핑', '2028', false, 0],
    ['운전면허 따기', '2023.08', true, 1],
    ['스페인어로 30분 대화하기', '2027', false, 1],
    ['쇼팽 녹턴 한 곡 치기', '2028', false, 1],
    ['하프마라톤 완주', '2026.04', true, 2],
    ['직접 구운 빵으로 브런치 열기', '2027', false, 2],
    ['부모님과 단둘이 여행', '2025.05', true, 2],
    ['책 한 권 써서 내기', '2030', false, 2],
  ];
  const PHOTO_DEFAULT = { shape: 'rect', fx: 'dot', bright: 0, size: 'm', caption: '' };
  const PHOTO_OPTS = { shape: ['rect', 'round', 'circle', 'heart'], fx: ['original', 'gray', 'dot'], size: ['s', 'm', 'l'] };
  const SIZE = { s: 0.5, m: 0.72, l: 1 };
  const ICON_CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.4l2.5 2.5L9.8 3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const ICON_MORE = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3" cy="8" r="1.5" fill="currentColor"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="13" cy="8" r="1.5" fill="currentColor"/></svg>';
  const ICON_GRIP = '<svg viewBox="0 0 10 16" aria-hidden="true"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.4"/><circle cx="7.5" cy="3" r="1.4"/><circle cx="2.5" cy="8" r="1.4"/><circle cx="7.5" cy="8" r="1.4"/><circle cx="2.5" cy="13" r="1.4"/><circle cx="7.5" cy="13" r="1.4"/></g></svg>';
  const ICON_PLUS = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  // "#ABC", "abc123" 같은 입력을 "#aabbcc" 꼴로 맞춰요. 색이 아니면 null
  function toHex(v) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v ?? '').trim());
    if (!m) return null;
    const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
    return '#' + h.toLowerCase();
  }
  function sampleData() {
    const cats = SAMPLE_CATS.map(name => ({ id: uid(), name }));
    return { cats, items: SAMPLE.map(([text, when, done, c]) => ({ id: uid(), text, when, done, cat: cats[c].id })) };
  }
  function fresh() {
    const sd = sampleData();
    return {
      v: 2, updatedAt: 0, sample: true,
      template: 'color', accent: '#e8590c', sort: 'manual', favColors: [],
      title: 'MY BUCKET LIST', sub: 'est. 2024, seoul', name: '지민', msg: '언젠가는 말고, 올해 안에.',
      photo: { ...PHOTO_DEFAULT },
      cats: sd.cats, addCat: '',
      items: sd.items,
    };
  }

  // 저장된 값이 일부 빠져 있거나 이상해도 기본값으로 채워요
  function normalize(s) {
    const base = fresh();
    if (!s || typeof s !== 'object') return base;
    const out = { ...base, ...s };
    const hasItems = Array.isArray(s.items);
    const seen = new Set();
    out.cats = !hasItems ? base.cats : (Array.isArray(s.cats) ? s.cats : [])
      .filter(c => c && typeof c.name === 'string')
      .map(c => ({ id: String(c.id || uid()), name: c.name.slice(0, 20) }))
      .filter(c => !seen.has(c.id) && seen.add(c.id));
    out.items = hasItems
      ? s.items.filter(i => i && typeof i.text === 'string').map(i => ({ id: String(i.id || uid()), text: i.text, when: String(i.when || ''), done: !!i.done, cat: seen.has(String(i.cat ?? '')) ? String(i.cat) : '' }))
      : base.items;
    if (!hasItems) out.cats.forEach(c => seen.add(c.id));
    out.addCat = seen.has(out.addCat) ? out.addCat : '';
    if (!(out.template in TEMPLATES)) out.template = 'color';
    out.accent = toHex(out.accent) || '#e8590c';
    out.favColors = [...new Set((Array.isArray(s.favColors) ? s.favColors : []).map(toHex).filter(Boolean))].slice(0, MAX_FAVS);
    const ph = { ...PHOTO_DEFAULT, ...(s.photo && typeof s.photo === 'object' ? s.photo : {}) };
    for (const k in PHOTO_OPTS) if (!PHOTO_OPTS[k].includes(ph[k])) ph[k] = PHOTO_DEFAULT[k];
    ph.bright = clamp(Number(ph.bright) || 0, -50, 50);
    ph.caption = String(ph.caption || '').slice(0, 60);
    out.photo = ph;
    return out;
  }

  function load() {
    try { const raw = localStorage.getItem(KEY); return raw ? normalize(JSON.parse(raw)) : null; } catch { return null; }
  }
  let saveTimer = null;
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장 공간 없음 */ }
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
  }
  // 탭을 닫거나 다른 앱으로 넘어갈 때 기다리던 저장을 바로 끝내요
  addEventListener('pagehide', () => { if (saveTimer) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) flush(); });

  let state = load() || fresh();
  const listeners = new Set();
  let saver = defaultSaver;

  /* ---------- 사진 저장 ---------- */
  const okSrc = s => typeof s === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(s);
  function loadPhoto() {
    try {
      const p = JSON.parse(localStorage.getItem(PHOTO_KEY));
      return p ? { src: okSrc(p.src) ? p.src : '', updatedAt: Number(p.updatedAt) || 0 } : null;
    } catch { return null; }
  }
  let photo = loadPhoto() || { src: '', updatedAt: 0 };
  const photoListeners = new Set();
  let shown = { key: '', url: '' }; // 지금 영수증에 찍힌 사진 (blob: 주소)
  let job = 0;

  function savePhotoLocal() {
    try { localStorage.setItem(PHOTO_KEY, JSON.stringify(photo)); return true; } catch { return false; }
  }

  function setPhoto(src) {
    photo = { src, updatedAt: Date.now() };
    const ok = savePhotoLocal();
    photoListeners.forEach(fn => { try { fn(photo); } catch (e) { console.error(e); } });
    drawPhotoUI();
    refreshPhoto();
    return ok;
  }

  // 사진 모양·효과가 바뀌었을 때만 새로 그려요
  async function refreshPhoto() {
    const p = state.photo;
    if (!photo.src) {
      if (shown.url) {
        const old = shown.url;
        shown = { key: '', url: '' };
        drawReceipt();
        setTimeout(() => URL.revokeObjectURL(old), 1000);
      }
      return;
    }
    const key = [photo.updatedAt, photo.src.length, p.shape, p.fx, p.fx === 'original' ? 0 : p.bright, p.fx === 'dot' ? p.size : ''].join('|');
    if (key === shown.key) return;
    const mine = ++job;
    try {
      const url = await window.Photo.render(photo.src, { shape: p.shape, fx: p.fx, bright: p.bright, width: Math.round(292 * SIZE[p.size]) });
      if (mine !== job) { URL.revokeObjectURL(url); return; }
      const old = shown.url;
      shown = { key, url };
      $('#photo-thumb').src = url;
      drawReceipt();
      if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
    } catch (e) {
      console.error(e);
      if (mine === job) toast('사진을 그리지 못했어요. 다른 사진으로 해 보세요');
    }
  }

  async function usePhotoFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('사진 파일만 넣을 수 있어요'); return; }
    try {
      const src = await window.Photo.prepare(file);
      const had = !!photo.src;
      const ok = setPhoto(src);
      toast(ok ? (had ? '사진을 바꿨어요' : '사진을 넣었어요') : '사진이 커서 이 브라우저에는 저장하지 못했어요. 새로고침하면 사라져요');
    } catch (e) {
      console.error(e);
      toast(e.message === 'size' ? '사진이 너무 커요. 더 작은 사진으로 해 주세요' : '사진을 읽지 못했어요. JPG나 PNG 사진으로 해 보세요');
    }
  }

  /* ---------- 정렬 ---------- */
  const whenKey = w => window.When.sortKey(w);
  function sortItems(list) {
    const items = [...list];
    if (state.sort === 'done') items.sort((a, b) => b.done - a.done);
    if (state.sort === 'todo') items.sort((a, b) => a.done - b.done);
    if (state.sort === 'when') items.sort((a, b) => whenKey(a.when) - whenKey(b.when));
    return items;
  }
  // 분류별 묶음: 맨 앞은 분류 없는 항목, 그다음 분류 순서대로 (정렬은 묶음 안에서)
  function groups() {
    const by = new Map([['', []], ...state.cats.map(c => [c.id, []])]);
    for (const i of state.items) (by.get(i.cat) || by.get('')).push(i);
    return [{ id: '', name: '', items: sortItems(by.get('')) }, ...state.cats.map(c => ({ id: c.id, name: c.name, items: sortItems(by.get(c.id)) }))];
  }
  const catName = id => { const c = state.cats.find(x => x.id === id); return c ? (c.name.trim() || '이름 없는 분류') : '분류 없음'; };
  const itemSel = (id, sel = '.chk') => `#list .item[data-id="${CSS.escape(id)}"] ${sel}`;
  const catSel = (id, sel = '.gname') => `#list .grp[data-cat="${CSS.escape(id)}"] ${sel}`;

  /* ---------- 그리기 ---------- */
  const receipt = $('#receipt');
  function drawReceipt() {
    if (mode === 'diary' && window.Diary) { window.Diary.renderReceipt(receipt, state); return; }
    const gs = groups().filter(g => g.items.length).map(g => ({ name: g.id ? catName(g.id) : '', items: g.items }));
    window.Receipts.render(receipt, state, gs, photo.src ? shown.url : '');
  }

  function drawCount() {
    const total = state.items.length;
    const done = state.items.filter(i => i.done).length;
    $('#count').innerHTML = total ? `<b>${done}</b> / ${total} 이룸` : '';
    $('#prog').style.width = total ? `${(done / total) * 100}%` : '0';
    $('#sample-note').hidden = !state.sample || !total;
    $('#empty').hidden = total > 0;
  }

  const GRIP_TIP = '끌어서 옮기기. 위아래 화살표 키로도 옮겨요';
  const whenBtn = (v, cls = 'wh') => `<button type="button" class="${cls}${v ? '' : ' unset'}" aria-haspopup="dialog" aria-expanded="false" aria-label="언제: ${esc(v || '정하지 않음')}">${esc(v) || '언제'}</button>`;
  const itemRow = i => `
      <li class="item${i.done ? ' done' : ''}" data-id="${esc(i.id)}">
        <button type="button" class="grip" aria-label="${GRIP_TIP}" title="끌어서 옮기기">${ICON_GRIP}</button>
        <button type="button" class="chk" role="checkbox" aria-checked="${i.done}" aria-label="${i.done ? '이룬 것' : '남은 것'}: ${esc(i.text)}"><span>${ICON_CHECK}</span></button>
        <input class="txt" value="${esc(i.text)}" aria-label="할 일" maxlength="60">
        ${whenBtn(i.when)}
        <button type="button" class="more" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(i.text)}: 분류 옮기기, 지우기">${ICON_MORE}</button>
      </li>`;
  // 분류 안에서 바로 적는 줄 (＋를 누르면 열려요)
  let adder = null;       // 열려 있는 분류 id
  let adderWhen = '';
  const adderRow = (id, name) => `
      <li class="item adder" data-cat="${esc(id)}">
        <span class="grip-sp" aria-hidden="true"></span>
        <span class="chk-sp" aria-hidden="true"><span></span></span>
        <input class="atxt" placeholder="적고 Enter, 다 적었으면 Esc" aria-label="${name}에 넣을 항목" maxlength="60">
        ${whenBtn(adderWhen, 'wh awhen')}
        <button type="button" class="more aclose" aria-label="입력 닫기">${ICON_X}</button>
      </li>`;
  const tally = g => `${g.items.filter(i => i.done).length}/${g.items.length}`;

  function drawList(focusSel) {
    if (adder && !state.cats.some(c => c.id === adder)) adder = null;
    const hasCats = state.cats.length > 0;
    let html = '';
    for (const g of groups()) {
      if (!g.id) {
        if (hasCats && g.items.length) html += `<li class="grp none"><span class="glbl">분류 없음</span><span class="gcount">${tally(g)}</span></li>`;
      } else {
        const nm = esc(g.name.trim() || '이름 없는 분류');
        html += `
      <li class="grp" data-cat="${esc(g.id)}">
        <button type="button" class="grip" aria-label="${nm} 분류: ${GRIP_TIP}" title="끌어서 옮기기">${ICON_GRIP}</button>
        <input class="gname" value="${esc(g.name)}" placeholder="분류 이름" aria-label="분류 이름" maxlength="20">
        <span class="gcount">${tally(g)}</span>
        <button type="button" class="gadd" aria-label="${nm}에 항목 넣기">${ICON_PLUS}</button>
        <button type="button" class="more" aria-haspopup="menu" aria-expanded="false" aria-label="${nm} 분류: 순서 바꾸기, 지우기">${ICON_MORE}</button>
      </li>`;
        if (!g.items.length && adder !== g.id) html += `<li class="gempty"><button type="button" class="gempty-btn">비어 있어요. 눌러서 항목 넣기</button></li>`;
      }
      html += g.items.map(itemRow).join('');
      if (g.id && adder === g.id) html += adderRow(g.id, esc(g.name.trim() || '이름 없는 분류'));
    }
    $('#list').innerHTML = html;
    drawCount();
    drawAddTo();
    if (focusSel) $(focusSel)?.focus();
  }

  function drawAddTo() {
    $('#add-to').hidden = !state.cats.length;
    const sel = $('#add-cat');
    if (document.activeElement === sel) return;
    sel.innerHTML = '<option value="">분류 없음</option>' + state.cats.map(c => `<option value="${esc(c.id)}">${esc(c.name.trim() || '이름 없는 분류')}</option>`).join('');
    sel.value = state.cats.some(c => c.id === state.addCat) ? state.addCat : '';
  }

  function drawSwatches() {
    const box = $('#swatches');
    const hadFocus = box.contains(document.activeElement);
    const sw = (c, name) => `<button type="button" role="radio" data-c="${c}" aria-label="${esc(name)}" aria-checked="${c === state.accent}" style="--c:${c}"><span></span></button>`;
    box.innerHTML = PRESETS.map(([c, n]) => sw(c, n)).join('')
      + (state.favColors.length ? `<span class="sep" aria-hidden="true"></span>${state.favColors.map(c => sw(c, `내 색 ${c.toUpperCase()}`)).join('')}` : '');
    if (hadFocus) (box.querySelector('[aria-checked=true]') || box.querySelector('button'))?.focus();

    const pick = $('#acc-pick');
    if (pick.value !== state.accent) pick.value = state.accent;
    if (document.activeElement !== $('#acc-hex')) $('#acc-hex').value = state.accent.toUpperCase();
    const fav = $('#fav');
    const isFav = state.favColors.includes(state.accent);
    fav.hidden = PRESETS.some(([c]) => c === state.accent);
    fav.textContent = isFav ? '내 색에서 빼기' : '내 색에 저장';
  }

  function drawDesign() {
    for (const b of document.querySelectorAll('#tpls [data-t]')) b.setAttribute('aria-checked', b.dataset.t === state.template);
    const mono = !TEMPLATES[state.template].accent;
    $('#accents').hidden = mono;
    $('#mono-note').hidden = !mono;
    $('#tint-note').hidden = state.template !== 'photo';
    const root = document.documentElement.style;
    root.setProperty('--acc', state.accent);
    root.setProperty('--tint', tint(state.accent));
    root.setProperty('--thumb', state.template === 'photo' ? tint(state.accent) : '#fff');
    $('#sort').value = state.sort;
    drawSwatches();
  }

  const setSeg = (sel, v) => { for (const b of $(sel).querySelectorAll('[data-v]')) b.setAttribute('aria-checked', b.dataset.v === v); };
  function drawPhotoUI() {
    const has = !!photo.src;
    $('#drop').hidden = has;
    $('#photo-set').hidden = !has;
    const p = state.photo;
    setSeg('#ph-shape', p.shape);
    setSeg('#ph-fx', p.fx);
    setSeg('#ph-size', p.size);
    $('#bright-row').hidden = p.fx === 'original';
    if (document.activeElement !== $('#ph-bright')) $('#ph-bright').value = p.bright;
    if (document.activeElement !== $('#ph-cap')) $('#ph-cap').value = p.caption;
  }

  function drawInfo() {
    for (const f of document.querySelectorAll('.fields input')) if (document.activeElement !== f) f.value = state[f.dataset.k] || '';
  }

  function drawAll() { drawDesign(); drawInfo(); drawList(); drawPhotoUI(); drawReceipt(); refreshPhoto(); }

  // 상태가 바뀔 때마다: 저장 → 영수증 다시 찍기 → (필요하면) 목록 다시 그리기
  function commit({ list = false, focus = '' } = {}) {
    state.updatedAt = Date.now();
    persist();
    drawReceipt();
    if (list) drawList(focus); else drawCount();
    refreshPhoto();
    listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } });
  }

  /* ---------- 알림 ---------- */
  let toastTimer;
  function toast(text, action) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
    if (action) t.querySelector('button').onclick = () => { action.run(); t.classList.remove('show'); };
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6000 : 2600);
  }

  /* ---------- 목록 편집 ---------- */
  const find = el => {
    const li = el.closest('.item');
    return li && state.items.find(i => i.id === li.dataset.id);
  };

  let addWhen = '';
  function setAddWhen(v) {
    addWhen = v;
    const b = $('#add-when');
    b.textContent = v || '언제';
    b.classList.toggle('unset', !v);
    b.setAttribute('aria-label', `언제: ${v || '정하지 않음'}`);
  }
  $('#add-when').addEventListener('click', e => window.When.open(e.currentTarget, addWhen, setAddWhen));

  $('#add').addEventListener('submit', e => {
    e.preventDefault();
    const text = $('#add-text').value.trim();
    if (!text) { $('#add-text').focus(); return; }
    const cat = state.cats.some(c => c.id === state.addCat) ? state.addCat : '';
    state.items.push({ id: uid(), text, when: addWhen, done: false, cat });
    state.sample = false;
    $('#add-text').value = '';
    setAddWhen('');
    commit({ list: true });
    $('#add-text').focus();
  });

  const catOf = el => {
    const li = el.closest('.grp');
    return li && state.cats.find(c => c.id === li.dataset.cat);
  };

  $('#list').addEventListener('input', e => {
    if (e.target.classList.contains('gname')) {
      const c = catOf(e.target);
      if (c) { c.name = e.target.value; drawAddTo(); commit(); }
      return;
    }
    const item = find(e.target);
    if (!item) return;
    if (!e.target.classList.contains('txt')) return;
    item.text = e.target.value;
    state.sample = false;
    commit();
  });

  // 이름을 비워 둔 채 나가면 '새 분류'로
  $('#list').addEventListener('focusout', e => {
    const row = e.target.closest('.adder');
    if (row) {
      const to = e.relatedTarget;
      if (to && (row.contains(to) || to.closest?.('.cal'))) return;
      setTimeout(() => {
        const r = $('#list .adder');
        if (r && !r.contains(document.activeElement) && !window.When.isOpen() && !r.querySelector('.atxt').value.trim()) closeAdder(false);
      }, 0);
      return;
    }
    if (!e.target.classList.contains('gname')) return;
    const c = catOf(e.target);
    if (c && !c.name.trim()) { c.name = '새 분류'; e.target.value = c.name; drawAddTo(); commit(); }
  });

  $('#list').addEventListener('click', e => {
    const row = e.target.closest('.adder');
    if (row) {
      if (e.target.closest('.awhen')) window.When.open(e.target.closest('.awhen'), adderWhen, v => { adderWhen = v; drawList('#list .adder .atxt'); keepAdderText(row); });
      else if (e.target.closest('.aclose')) closeAdder(true);
      return;
    }
    const cat = catOf(e.target);
    if (cat) {
      if (e.target.closest('.gadd')) openAdder(cat.id);
      else if (e.target.closest('.more')) openCatMenu(e.target.closest('.more'), cat);
      return;
    }
    if (e.target.closest('.gempty-btn')) {
      const g = e.target.closest('li').previousElementSibling;
      if (g && g.dataset.cat) openAdder(g.dataset.cat);
      return;
    }
    const item = find(e.target);
    if (!item) return;
    if (e.target.closest('.wh')) {
      const b = e.target.closest('.wh');
      window.When.open(b, item.when, v => { item.when = v; state.sample = false; commit({ list: true, focus: itemSel(item.id, '.wh') }); });
    } else if (e.target.closest('.chk')) {
      item.done = !item.done;
      state.sample = false;
      commit({ list: true, focus: itemSel(item.id) });
    } else if (e.target.closest('.more')) {
      openItemMenu(e.target.closest('.more'), item);
    }
  });

  function openAdder(id) {
    if (adder !== id) { adder = id; adderWhen = ''; }
    drawList('#list .adder .atxt');
    $('#list .adder')?.scrollIntoView({ block: 'nearest' });
  }
  function closeAdder(focusPlus) {
    const id = adder;
    adder = null;
    adderWhen = '';
    drawList(focusPlus && id ? catSel(id, '.gadd') : '');
  }
  // 달력을 고르고 목록을 다시 그려도, 적던 글자는 그대로 둬요
  function keepAdderText(oldRow) {
    const v = oldRow.querySelector('.atxt').value;
    const input = $('#list .adder .atxt');
    if (input) { input.value = v; input.focus(); }
  }
  function addFromAdder(input) {
    const text = input.value.trim();
    if (!text) { closeAdder(true); return; }
    state.items.push({ id: uid(), text, when: adderWhen, done: false, cat: adder });
    state.sample = false;
    adderWhen = '';
    commit({ list: true, focus: '#list .adder .atxt' });
    $('#list .adder')?.scrollIntoView({ block: 'nearest' });
  }

  function removeItem(item) {
    const at = state.items.indexOf(item);
    if (at < 0) return;
    state.items.splice(at, 1);
    state.sample = false;
    commit({ list: true });
    toast(`‘${item.text}’ 항목을 지웠어요`, {
      label: '되돌리기',
      run: () => { state.items.splice(at, 0, item); commit({ list: true }); },
    });
  }

  /* ---------- 분류 ---------- */
  function newCat(name = '새 분류') {
    const c = { id: uid(), name };
    state.cats.push(c);
    state.addCat = c.id;
    return c;
  }
  function editCatName(id) {
    const input = $(catSel(id));
    if (input) { input.focus(); input.select(); }
  }
  function moveItem(item, catId) {
    if (item.cat === catId) return;
    item.cat = catId;
    state.sample = false;
    commit({ list: true, focus: itemSel(item.id, '.more') });
    toast(`${catName(catId)}${catId ? ' 분류' : ''}로 옮겼어요`);
  }
  function moveCat(cat, d) {
    const i = state.cats.indexOf(cat);
    const j = i + d;
    if (i < 0 || j < 0 || j >= state.cats.length) return;
    state.cats.splice(i, 1);
    state.cats.splice(j, 0, cat);
    commit({ list: true, focus: catSel(cat.id, '.grip') });
  }
  function removeCat(cat) {
    const before = { cats: [...state.cats], ids: state.items.filter(i => i.cat === cat.id).map(i => i.id), addCat: state.addCat };
    state.cats = state.cats.filter(c => c !== cat);
    for (const i of state.items) if (i.cat === cat.id) i.cat = '';
    if (state.addCat === cat.id) state.addCat = '';
    commit({ list: true });
    toast(`‘${cat.name.trim() || '이름 없는 분류'}’ 분류를 지웠어요. 항목은 남아 있어요`, {
      label: '되돌리기',
      run: () => {
        state.cats = before.cats;
        const ids = new Set(before.ids);
        for (const i of state.items) if (ids.has(i.id)) i.cat = cat.id;
        state.addCat = before.addCat;
        commit({ list: true });
      },
    });
  }
  function openItemMenu(btn, item) {
    openMenu(btn, [
      { head: '분류 옮기기' },
      { label: '분류 없음', checked: item.cat === '', run: () => moveItem(item, '') },
      ...state.cats.map(c => ({ label: c.name.trim() || '이름 없는 분류', checked: item.cat === c.id, run: () => moveItem(item, c.id) })),
      { label: '새 분류 만들어 옮기기', run: () => {
        const c = newCat();
        item.cat = c.id;
        state.sample = false;
        commit({ list: true });
        editCatName(c.id);
      } },
      { sep: true },
      { label: '이 버킷으로 일기 쓰기', run: () => { setMode('diary'); window.Diary?.create({ link: item.id }); } },
      { label: '이 항목 지우기', danger: true, run: () => removeItem(item) },
    ]);
  }
  function openCatMenu(btn, cat) {
    const i = state.cats.indexOf(cat);
    openMenu(btn, [
      { label: '위로 올리기', disabled: i === 0, run: () => moveCat(cat, -1) },
      { label: '아래로 내리기', disabled: i === state.cats.length - 1, run: () => moveCat(cat, 1) },
      { label: '이름 바꾸기', run: () => editCatName(cat.id) },
      { sep: true },
      { label: '분류 지우기 (항목은 남아요)', danger: true, run: () => removeCat(cat) },
    ]);
  }
  $('#add-group').addEventListener('click', () => {
    const c = newCat();
    commit({ list: true });
    editCatName(c.id);
  });
  $('#add-cat').addEventListener('change', e => { state.addCat = e.target.value; commit(); });

  /* ---------- 작은 메뉴 (⋯ 버튼) ---------- */
  const menu = $('#menu');
  let menuAnchor = null;
  function closeMenu(restore = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    const a = menuAnchor;
    menuAnchor = null;
    if (a) {
      a.setAttribute('aria-expanded', 'false');
      if (restore && a.isConnected) a.focus();
    }
  }
  function openMenu(anchor, entries) {
    if (menuAnchor === anchor) { closeMenu(); return; }
    closeMenu(false);
    menuAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    const acts = [];
    menu.innerHTML = entries.map(en => {
      if (en.sep) return '<hr>';
      if (en.head) return `<h3>${esc(en.head)}</h3>`;
      acts.push(en);
      const radio = en.checked !== undefined;
      return `<button type="button" role="${radio ? 'menuitemradio' : 'menuitem'}"${radio ? ` aria-checked="${en.checked}"` : ''} data-i="${acts.length - 1}"${en.danger ? ' class="danger"' : ''}${en.disabled ? ' disabled' : ''}>`
        + `${radio ? `<span class="tick">${en.checked ? ICON_CHECK : ''}</span>` : ''}<span>${esc(en.label)}</span></button>`;
    }).join('');
    menu.onclick = e => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      closeMenu(false);
      acts[Number(b.dataset.i)].run();
    };
    menu.hidden = false;
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    let top = r.bottom + 6;
    if (top + mh > innerHeight - 12) top = Math.max(12, r.top - mh - 6);
    menu.style.left = `${Math.max(12, Math.min(innerWidth - mw - 12, r.right - mw))}px`;
    menu.style.top = `${top}px`;
    (menu.querySelector('[aria-checked=true]') || menu.querySelector('button:not([disabled])'))?.focus({ preventScroll: true });
  }
  menu.addEventListener('keydown', e => {
    const btns = [...menu.querySelectorAll('button:not([disabled])')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  });
  document.addEventListener('pointerdown', e => {
    if (!menu.hidden && !menu.contains(e.target) && e.target.closest?.('.more') !== menuAnchor) closeMenu(false);
  });
  addEventListener('resize', () => closeMenu(false));
  $('.editor').addEventListener('scroll', () => closeMenu(false), { passive: true });
  addEventListener('scroll', () => closeMenu(false), { passive: true });

  // 항목 칸에서 Enter: 다음 줄로, 비어 있는 줄에서 Backspace: 그 줄 지우기
  const siblingItem = (li, dir) => {
    let n = li;
    do n = dir > 0 ? n.nextElementSibling : n.previousElementSibling; while (n && (!n.classList.contains('item') || n.classList.contains('adder')));
    return n;
  };
  $('#list').addEventListener('keydown', e => {
    const grip = e.target.closest('.grip');
    if (grip && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      nudge(grip.closest('li'), e.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    const input = e.target.closest('input');
    if (!input) return;
    if (input.classList.contains('atxt')) {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addFromAdder(input); }
      else if (e.key === 'Escape') { e.preventDefault(); closeAdder(true); }
      return;
    }
    if (input.classList.contains('gname')) {
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); input.blur(); }
      return;
    }
    const li = input.closest('.item');
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const next = siblingItem(li, 1)?.querySelector('.txt');
      (next || $('#add-text')).focus();
    } else if (e.key === 'Backspace' && input.classList.contains('txt') && input.value === '') {
      e.preventDefault();
      const prev = siblingItem(li, -1)?.dataset.id;
      state.items = state.items.filter(i => i.id !== li.dataset.id);
      state.sample = false;
      commit({ list: true, focus: prev ? itemSel(prev, '.txt') : null });
      if (!prev) $('#add-text').focus();
    } else if (e.key === 'Escape') {
      input.blur();
    }
  });

  function clearAll(label) {
    const before = state.items;
    if (!before.length) return;
    state.items = [];
    state.sample = false;
    commit({ list: true });
    toast(label, { label: '되돌리기', run: () => { state.items = before; commit({ list: true }); } });
    $('#add-text').focus();
  }
  $('#clear').addEventListener('click', () => clearAll(`${state.items.length}개 항목을 모두 지웠어요`));
  $('#clear-sample').addEventListener('click', () => {
    const before = { items: state.items, cats: state.cats, addCat: state.addCat };
    state.items = [];
    state.cats = [];
    state.addCat = '';
    state.sample = false;
    commit({ list: true });
    toast('예시를 지웠어요. 내 버킷리스트를 적어 보세요', { label: '되돌리기', run: () => { Object.assign(state, before, { sample: true }); commit({ list: true }); } });
    $('#add-text').focus();
  });
  $('#fill-sample').addEventListener('click', () => {
    const sd = sampleData();
    const byName = new Map(state.cats.map(c => [c.name, c.id]));
    const map = new Map();
    for (const c of sd.cats) {
      if (byName.has(c.name)) map.set(c.id, byName.get(c.name));
      else { state.cats.push(c); map.set(c.id, c.id); }
    }
    state.items = sd.items.map(i => ({ ...i, cat: map.get(i.cat) || '' }));
    state.sample = true;
    commit({ list: true });
  });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; commit({ list: true }); });

  /* ---------- 끌어서 순서 바꾸기 (마우스·터치) ---------- */
  const list = $('#list');
  let drag = null;

  // 화면에 보이는 순서대로 항목 순서와 분류를 다시 읽어요
  function applyDomOrder() {
    const byId = new Map(state.items.map(i => [i.id, i]));
    const order = [];
    let cat = '';
    for (const li of list.children) {
      if (li.classList.contains('grp')) cat = li.dataset.cat || '';
      else if (li.classList.contains('item') && !li.classList.contains('adder')) {
        const it = byId.get(li.dataset.id);
        if (it) { it.cat = cat; order.push(it); byId.delete(it.id); }
      }
    }
    state.items = order.concat([...byId.values()]);
    state.sample = false;
    if (state.sort !== 'manual') {
      state.sort = 'manual';
      toast('정렬을 ‘직접 정한 순서’로 바꿨어요');
    }
  }
  function applyCatOrder() {
    const byId = new Map(state.cats.map(c => [c.id, c]));
    const order = [...list.querySelectorAll('.grp[data-cat]')].map(li => byId.get(li.dataset.cat)).filter(Boolean);
    state.cats = order.concat(state.cats.filter(c => !order.includes(c)));
  }

  // 키보드: 손잡이에서 위아래 화살표
  function nudge(li, dir) {
    if (li.classList.contains('grp')) {
      const cat = state.cats.find(c => c.id === li.dataset.cat);
      if (cat) moveCat(cat, dir);
      return;
    }
    let sib = li;
    do sib = dir < 0 ? sib.previousElementSibling : sib.nextElementSibling; while (sib && sib.matches('.gempty, .adder'));
    if (!sib) return;
    list.insertBefore(li, dir < 0 ? sib : sib.nextElementSibling);
    applyDomOrder();
    commit({ list: true, focus: itemSel(li.dataset.id, '.grip') });
  }

  const scroller = () => {
    const ed = $('.editor');
    return ed.scrollHeight > ed.clientHeight + 1 && getComputedStyle(ed).overflowY !== 'visible' ? ed : window;
  };

  list.addEventListener('pointerdown', e => {
    const grip = e.target.closest('.grip');
    if (!grip || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    drag = { li: grip.closest('li'), grip, pid: e.pointerId, x0: e.clientX, y0: e.clientY, y: e.clientY, started: false };
    drag.kind = drag.li.classList.contains('grp') ? 'cat' : 'item';
    try { grip.setPointerCapture(e.pointerId); } catch {}
  });

  function startDrag() {
    drag.started = true;
    closeMenu(false);
    window.When.close(false);
    if (adder) { adder = null; adderWhen = ''; $('#list .adder')?.remove(); }
    if (drag.kind === 'cat') list.classList.add('collapsing');
    const r = drag.li.getBoundingClientRect();
    drag.dy = drag.y0 - r.top;
    const ghost = drag.li.cloneNode(true);
    ghost.querySelectorAll('input').forEach((g, i) => { g.value = drag.li.querySelectorAll('input')[i].value; });
    ghost.classList.add('drag-ghost');
    ghost.removeAttribute('data-id');
    ghost.removeAttribute('data-cat');
    Object.assign(ghost.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${drag.y - drag.dy}px` });
    document.body.append(ghost);
    drag.ghost = ghost;
    drag.li.classList.add('placeholder');
    document.body.classList.add('dragging');
    drag.sc = scroller();
    drag.raf = requestAnimationFrame(autoScroll);
    navigator.vibrate?.(8);
  }

  // 손가락/마우스 높이에 맞춰 자리를 옮겨요
  function reposition() {
    const y = drag.y;
    const cands = [...list.children].filter(el => el !== drag.li && (drag.kind === 'cat' ? el.matches('.grp[data-cat]') : !el.matches('.gempty')));
    let before = null;
    for (const el of cands) {
      const r = el.getBoundingClientRect();
      if (r.height && y < r.top + r.height / 2) { before = el; break; }
    }
    if (drag.kind === 'cat' && !before) before = null;
    if (before !== drag.li.nextElementSibling) list.insertBefore(drag.li, before);
  }

  function autoScroll() {
    if (!drag || !drag.started) return;
    const sc = drag.sc;
    const box = sc === window ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
    const edge = 72;
    const bottomEdge = box.bottom - (sc === window ? 96 : edge);
    let dy = 0;
    if (drag.y < box.top + edge) dy = -Math.ceil((box.top + edge - drag.y) / 5);
    else if (drag.y > bottomEdge) dy = Math.ceil((drag.y - bottomEdge) / 5);
    if (dy) {
      if (sc === window) scrollBy(0, dy); else sc.scrollTop += dy;
      reposition();
    }
    drag.raf = requestAnimationFrame(autoScroll);
  }

  // 손잡이 줄이 옮겨 다니는 동안에도 끊기지 않도록 문서 전체에서 받아요
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.y = e.clientY;
    if (!drag.started) {
      if (Math.abs(e.clientY - drag.y0) < 4 && Math.abs(e.clientX - drag.x0) < 4) return;
      startDrag();
    }
    drag.ghost.style.top = `${drag.y - drag.dy}px`;
    reposition();
  });

  function finishDrag(ok) {
    if (!drag) return;
    const d = drag;
    drag = null;
    try { d.grip.releasePointerCapture(d.pid); } catch {}
    if (!d.started) return;
    cancelAnimationFrame(d.raf);
    d.ghost.remove();
    d.li.classList.remove('placeholder');
    list.classList.remove('collapsing');
    document.body.classList.remove('dragging');
    if (!ok || !d.li.isConnected) { drawList(); return; }
    if (d.kind === 'cat') {
      applyCatOrder();
      commit({ list: true, focus: catSel(d.li.dataset.cat, '.grip') });
    } else {
      applyDomOrder();
      commit({ list: true, focus: itemSel(d.li.dataset.id, '.grip') });
    }
  }
  document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) finishDrag(true); });
  document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) finishDrag(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && drag?.started) finishDrag(false); });

  /* ---------- 디자인과 포인트 색 ---------- */
  $('#tpls').addEventListener('click', e => {
    const b = e.target.closest('[data-t]');
    if (!b || b.dataset.t === state.template) return;
    state.template = b.dataset.t;
    drawDesign();
    commit();
    const wrap = $('.paper-wrap');
    wrap.classList.remove('pop'); void wrap.offsetWidth; wrap.classList.add('pop');
  });

  function setAccent(c) {
    if (!c || c === state.accent) return;
    state.accent = c;
    drawDesign();
    commit();
  }
  $('#swatches').addEventListener('click', e => {
    const b = e.target.closest('[data-c]');
    if (b) setAccent(b.dataset.c);
  });
  $('#acc-pick').addEventListener('input', e => setAccent(toHex(e.target.value)));
  $('#acc-hex').addEventListener('input', e => setAccent(toHex(e.target.value)));
  $('#acc-hex').addEventListener('blur', e => { e.target.value = state.accent.toUpperCase(); });
  $('#acc-hex').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('#fav').addEventListener('click', () => {
    const c = state.accent;
    if (state.favColors.includes(c)) {
      state.favColors = state.favColors.filter(x => x !== c);
      toast('내 색에서 뺐어요', { label: '되돌리기', run: () => { if (!state.favColors.includes(c)) state.favColors.push(c); drawSwatches(); commit(); } });
    } else {
      if (state.favColors.length >= MAX_FAVS) { toast(`내 색은 ${MAX_FAVS}개까지 저장돼요. 안 쓰는 색을 먼저 빼 주세요`); return; }
      state.favColors.push(c);
      toast('내 색에 저장했어요');
    }
    drawSwatches();
    commit();
  });

  // 라디오 버튼 묶음은 화살표 키로 이동
  document.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const btn = e.target.closest?.('[role=radio]');
    const group = btn?.closest('[role=radiogroup]');
    if (!group) return;
    e.preventDefault();
    const btns = [...group.querySelectorAll('[role=radio]')];
    const next = btns[(btns.indexOf(btn) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + btns.length) % btns.length];
    next.focus();
    next.click();
  });

  /* ---------- 사진 ---------- */
  $('#photo-file').addEventListener('change', e => { usePhotoFile(e.target.files[0]); e.target.value = ''; });
  $('#drop').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#photo-file').click(); } });
  $('#photo-change').addEventListener('click', () => $('#photo-file').click());
  $('#photo-remove').addEventListener('click', () => {
    const before = photo.src;
    setPhoto('');
    toast('사진을 뺐어요', { label: '되돌리기', run: () => setPhoto(before) });
  });
  for (const [sel, k] of [['#ph-shape', 'shape'], ['#ph-fx', 'fx'], ['#ph-size', 'size']]) {
    $(sel).addEventListener('click', e => {
      const b = e.target.closest('[data-v]');
      if (!b || state.photo[k] === b.dataset.v) return;
      state.photo[k] = b.dataset.v;
      drawPhotoUI();
      commit();
    });
  }
  $('#ph-bright').addEventListener('input', e => { state.photo.bright = Number(e.target.value); commit(); });
  $('#ph-cap').addEventListener('input', e => { state.photo.caption = e.target.value; commit(); });

  // 끌어다 놓기: 사진 칸이나 영수증 위 어디든
  for (const zone of [$('#drop'), $('.stage')]) {
    zone.addEventListener('dragover', e => {
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
      e.preventDefault();
      zone.classList.add('over');
    });
    zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('over'); });
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('over');
      usePhotoFile([...(e.dataTransfer?.files || [])].find(f => f.type.startsWith('image/')));
    });
  }
  // 복사한 사진 붙여넣기
  document.addEventListener('paste', e => {
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); usePhotoFile(f); }
  });

  /* ---------- 영수증 정보 ---------- */
  for (const f of document.querySelectorAll('.fields input')) {
    f.addEventListener('input', () => { state[f.dataset.k] = f.value; commit(); });
  }

  /* ---------- 백업 파일 (다른 브라우저·기기로 옮길 때) ---------- */
  const today8 = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
  $('#export').addEventListener('click', async () => {
    flush();
    const data = { app: 'bucket-receipt', v: 2, exportedAt: new Date().toISOString(), state, photo, diary: window.Diary ? window.Diary.get() : undefined };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    try {
      await saver(blob, `버킷리스트-백업-${today8()}.json`);
      toast('백업 파일을 저장했어요');
    } catch (e) {
      toast(e && e.code === 'declined' ? '저장을 취소했어요' : '백업 파일을 저장하지 못했어요');
    }
  });
  $('#import-label').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#import-file').click(); } });
  $('#import-file').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch { data = null; }
    if (!data || data.app !== 'bucket-receipt' || !data.state) { toast('버킷리스트 영수증 백업 파일이 아니에요'); return; }
    const before = { state, photo, diary: window.Diary ? window.Diary.get() : null };
    const apply = (st, ph, di) => {
      if (window.Diary && di) window.Diary.replace(di, true);
      state = normalize(st);
      state.updatedAt = Date.now();
      photo = { src: okSrc(ph && ph.src) ? ph.src : '', updatedAt: Date.now() };
      flush();
      savePhotoLocal();
      adder = null;
      drawAll();
      listeners.forEach(fn => { try { fn(state); } catch {} });
      photoListeners.forEach(fn => { try { fn(photo); } catch {} });
    };
    apply(data.state, data.photo, data.diary);
    const n = data.diary && Array.isArray(data.diary.entries) ? data.diary.entries.filter(e => !e.deleted).length : 0;
    toast(`백업을 불러왔어요 (항목 ${state.items.length}개${n ? `, 일기 ${n}편` : ''})`, { label: '되돌리기', run: () => apply(before.state, before.photo, before.diary) });
  });

  /* ---------- 이미지 저장, 인쇄 ---------- */
  function loadScript(src) {
    return new Promise((ok, fail) => {
      if (window.html2canvas) return ok();
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => fail(new Error('script'));
      document.head.append(s);
    });
  }

  function defaultSaver(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  $('#save').addEventListener('click', async () => {
    const btn = $('#save');
    btn.disabled = true;
    btn.textContent = '만드는 중';
    try {
      await loadScript(H2C);
      await document.fonts.ready;
      drawReceipt();
      await Promise.all([...receipt.querySelectorAll('img')].map(im => (im.complete ? null : im.decode().catch(() => null))));
      const canvas = await window.html2canvas(receipt, {
        scale: 3, backgroundColor: null, logging: false,
        onclone: doc => (doc.fonts ? doc.fonts.ready : null),
      });
      const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
      const d = new Date();
      const name = `${mode === 'diary' ? '일기' : '버킷리스트'}-영수증-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.png`;
      await saver(blob, name);
      toast('이미지를 저장했어요');
    } catch (e) {
      console.error(e);
      if (e && e.code === 'declined') toast('저장을 취소했어요');
      else toast(e && e.message === 'script' ? '이미지 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요' : '이미지를 만들지 못했어요. 다시 눌러 주세요');
    } finally {
      btn.disabled = false;
      btn.textContent = '이미지 저장';
    }
  });

  $('#print').addEventListener('click', () => window.print());

  /* ---------- 휴대폰 화면 전환 ---------- */
  const app = $('#app');
  // 버킷리스트 / 일기 화면
  const MODE_KEY = KEY + ':mode';
  let mode = (() => { try { return localStorage.getItem(MODE_KEY) === 'diary' ? 'diary' : 'bucket'; } catch { return 'bucket'; } })();
  function setMode(m) {
    mode = m === 'diary' ? 'diary' : 'bucket';
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* 무시 */ }
    app.dataset.mode = mode;
    for (const b of document.querySelectorAll('.modes [data-mode]')) b.setAttribute('aria-selected', b.dataset.mode === mode);
    const editTab = document.querySelector('.mtabs [data-view=edit]');
    if (editTab) editTab.textContent = mode === 'diary' ? '일기 쓰기' : '목록 편집';
    closeMenu(false);
    window.When.close(false);
    if (mode === 'diary' && window.Diary) window.Diary.show(); else drawReceipt();
  }
  document.querySelector('.modes').addEventListener('click', e => {
    const b = e.target.closest('[data-mode]');
    if (b && b.dataset.mode !== mode) setMode(b.dataset.mode);
  });

  function setView(v) {
    app.dataset.view = v;
    for (const b of document.querySelectorAll('.mtabs button')) b.setAttribute('aria-pressed', b.dataset.view === v);
    window.scrollTo(0, 0);
  }
  document.querySelector('.mtabs').addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (b) setView(b.dataset.view);
  });
  setView('receipt');
  app.dataset.mode = mode;
  setMode(mode);

  // 1분마다 발행 시각을 새로 찍어요
  setInterval(drawReceipt, 60000);

  drawAll();
  document.fonts?.ready.then(drawReceipt);

  // 다른 스크립트(예: 클라우드 저장)가 쓸 수 있는 작은 연결 고리
  window.BucketApp = {
    get: () => JSON.parse(JSON.stringify(state)),
    replace(next) { state = normalize(next); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} drawAll(); },
    onChange(fn) { listeners.add(fn); },
    getPhoto: () => ({ ...photo }),
    replacePhoto(p) {
      photo = { src: okSrc(p && p.src) ? p.src : '', updatedAt: Number(p && p.updatedAt) || 0 };
      savePhotoLocal();
      drawPhotoUI();
      refreshPhoto();
    },
    onPhotoChange(fn) { photoListeners.add(fn); },
    useSaver(fn) { saver = fn; },
    saveFile: (blob, name) => saver(blob, name),
    drawReceipt: () => drawReceipt(),
    getMode: () => mode,
    setMode: m => setMode(m),
    setStatus(text) { $('#saved').textContent = text; },
    toast: (text, action) => toast(text, action),
    isEditing: () => !!document.activeElement?.closest('.editor input'),
  };
})();
