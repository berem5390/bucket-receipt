// GitHub 동기화: 목록을 내 GitHub 비공개 Gist 에 저장해서 컴퓨터·휴대폰이 같은 목록을 써요.
// - 열쇠(토큰)는 이 브라우저에만 저장돼요. Gist 권한만 있는 열쇠를 쓰세요.
// - 목록·사진·일기는 Gist 안의 파일 세 개로 따로 저장해요 (바뀐 것만 다시 올려요).
// - 일기는 한 편씩 합쳐서, 휴대폰과 컴퓨터에서 각각 쓴 일기가 모두 남아요.
// - 다른 기기에서 바꾼 내용은 이 창으로 돌아올 때와 1분마다 가져와요. 더 나중에 고친 쪽이 이겨요.
(() => {
  const app = window.BucketApp;
  if (!app || !document.getElementById('sync')) return;
  const $ = s => document.querySelector(s);
  const API = 'https://api.github.com';
  const TOKEN_KEY = 'bucket-receipt:gh-token';
  const GIST_KEY = 'bucket-receipt:gh-gist';
  const DESC = '버킷리스트 영수증 동기화 (bucket-receipt)';
  const F_STATE = 'bucket-receipt.json';
  const F_PHOTO = 'bucket-receipt-photo.json';
  const F_DIARY = 'bucket-receipt-diary.json';
  const D = () => window.Diary;
  const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  const POLL_MS = 60000;

  const store = {
    get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } },
    del: k => { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
  };

  let token = store.get(TOKEN_KEY);
  let gistId = store.get(GIST_KEY);
  let login = '';
  let etag = '';
  let ready = false;        // 처음 맞추기가 끝났는지
  let busy = false;         // 올리는 중
  let dirtyState = false;   // 올려야 할 목록 변경
  let dirtyPhoto = false;   // 올려야 할 사진 변경
  let dirtyDiary = false;   // 올려야 할 일기 변경
  let pending = null;       // 입력 중이라 미뤄 둔 다른 기기 변경
  let choice = null;        // 처음 연결 때 두 목록이 다르면 고르게
  let lastOk = 0;
  let error = '';
  let pushTimer = null;

  // 휴대폰 QR 로 열면 주소의 #sync=열쇠&g=gist 를 저장하고 주소에서 바로 지워요
  const m = /^#sync=([A-Za-z0-9_]+)(?:&g=([0-9a-f]+))?$/.exec(location.hash);
  if (m) {
    token = m[1];
    store.set(TOKEN_KEY, token);
    if (m[2]) { gistId = m[2]; store.set(GIST_KEY, gistId); }
    history.replaceState(null, '', location.pathname + location.search);
  }

  const fail = code => Object.assign(new Error(code), { code });
  async function gh(path, { method = 'GET', body, etagIn } = {}) {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(etagIn ? { 'If-None-Match': etagIn } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw fail('offline');
    }
    if (res.status === 304) return { status: 304 };
    if (res.status === 401) throw fail('auth');
    if (res.status === 403 || res.status === 404) throw fail(res.status === 404 ? 'notfound' : 'forbidden');
    if (!res.ok) throw fail('http');
    return { status: res.status, etag: res.headers.get('ETag') || '', data: await res.json() };
  }

  const fileText = async f => (!f ? null : f.truncated ? (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content);
  const safeParse = t => { try { return t ? JSON.parse(t) : null; } catch { return null; } };

  async function readGist(useEtag) {
    const r = await gh(`/gists/${gistId}`, { etagIn: useEtag ? etag : '' });
    if (r.status === 304) return { unchanged: true };
    etag = r.etag;
    const f = r.data.files || {};
    return { state: safeParse(await fileText(f[F_STATE])), photo: safeParse(await fileText(f[F_PHOTO])), diary: safeParse(await fileText(f[F_DIARY])) };
  }

  async function findGist() {
    if (gistId) {
      try { return await readGist(false); } catch (e) { if (e.code !== 'notfound') throw e; gistId = ''; store.del(GIST_KEY); }
    }
    for (let page = 1; page <= 5; page++) {
      const r = await gh(`/gists?per_page=100&page=${page}`);
      const g = r.data.find(x => x.files && x.files[F_STATE]);
      if (g) { gistId = g.id; store.set(GIST_KEY, gistId); return readGist(false); }
      if (r.data.length < 100) break;
    }
    return null;
  }

  const files = (s, p, d) => ({
    ...(s ? { [F_STATE]: { content: JSON.stringify(app.get()) } } : {}),
    ...(p ? { [F_PHOTO]: { content: JSON.stringify(app.getPhoto()) } } : {}),
    ...(d && D() ? { [F_DIARY]: { content: JSON.stringify(D().get()) } } : {}),
  });
  const anyDirty = () => dirtyState || dirtyPhoto || dirtyDiary;

  // 일기는 한 편씩 합쳐요: 양쪽에 다 있으면 더 나중에 고친 쪽, 한쪽에만 있으면 그대로 더하기
  function mergeDiary(remote) {
    if (!D()) return;
    const local = D().get();
    const rl = remote && Array.isArray(remote.entries) ? remote.entries : [];
    const map = new Map(local.entries.map(e => [e.id, e]));
    const editing = D().editingId();
    let took = false;
    for (const r of rl) {
      const l = map.get(r.id);
      if (!l) { map.set(r.id, r); took = true; }
      else if (t(r) > t(l)) { if (r.id === editing) dirtyDiary = true; else { map.set(r.id, r); took = true; } }
      else if (t(l) > t(r)) dirtyDiary = true;
    }
    const ids = new Set(rl.map(r => r.id));
    if (local.entries.some(l => !ids.has(l.id))) dirtyDiary = true;
    if (took) D().replace({ ...local, entries: [...map.values()] });
  }

  /* ---------- 맞추기 ---------- */
  const t = o => (o && Number(o.updatedAt)) || 0;

  function merge(remote) {
    if (!remote || remote.unchanged) return;
    if (remote.state) {
      if (t(remote.state) > t(app.get())) {
        if (app.isEditing()) pending = { state: remote.state };
        else app.replace(remote.state);
      } else if (t(app.get()) > t(remote.state)) dirtyState = true;
    } else dirtyState = true;
    if (remote.photo) {
      if (t(remote.photo) > t(app.getPhoto())) app.replacePhoto(remote.photo);
      else if (t(app.getPhoto()) > t(remote.photo)) dirtyPhoto = true;
    } else if (t(app.getPhoto()) > 0) dirtyPhoto = true;
    if ('diary' in remote) mergeDiary(remote.diary);
    if (anyDirty()) push(); else ok();
  }

  async function start() {
    if (!token) { render(); return; }
    error = '';
    ready = false;
    render('연결하는 중');
    try {
      const me = await gh('/user');
      login = me.data && me.data.login ? me.data.login : '';
      const remote = await findGist();
      if (!remote) {
        const r = await gh('/gists', { method: 'POST', body: { description: DESC, public: false, files: files(true, true, true) } });
        gistId = r.data.id;
        store.set(GIST_KEY, gistId);
        ready = true;
        ok();
        app.toast('GitHub에 연결했어요. 이제 바뀌는 대로 저장돼요');
        return;
      }
      const local = app.get();
      const differs = remote.state && local.updatedAt > 0 && !local.sample && local.items.length
        && JSON.stringify(remote.state.items) !== JSON.stringify(local.items);
      if (differs && t(remote.state) !== t(local)) {
        choice = remote;
        render();
        return;
      }
      ready = true;
      merge(remote);
      app.toast('GitHub에 연결했어요');
    } catch (e) {
      onError(e);
    }
  }

  function decide(useRemote) {
    const remote = choice;
    choice = null;
    ready = true;
    if (useRemote) {
      app.replace(remote.state);
      if (remote.photo) app.replacePhoto(remote.photo);
      mergeDiary(remote.diary);
      if (anyDirty()) push(); else ok();
      app.toast('GitHub에 있던 목록을 가져왔어요');
    } else {
      dirtyState = true;
      dirtyPhoto = true;
      mergeDiary(remote.diary);
      push();
      app.toast('이 기기 목록으로 GitHub를 덮어썼어요');
    }
  }

  async function push() {
    clearTimeout(pushTimer);
    if (!ready || !token || !gistId || busy || !anyDirty()) return;
    busy = true;
    const s = dirtyState;
    const p = dirtyPhoto;
    const d = dirtyDiary;
    dirtyState = dirtyPhoto = dirtyDiary = false;
    render('올리는 중');
    try {
      await gh(`/gists/${gistId}`, { method: 'PATCH', body: { files: files(s, p, d) } });
      etag = '';
      ok();
    } catch (e) {
      if (s) dirtyState = true;
      if (p) dirtyPhoto = true;
      if (d) dirtyDiary = true;
      onError(e);
    } finally {
      busy = false;
      if (anyDirty() && !error) pushTimer = setTimeout(push, 1500);
    }
  }

  async function pull() {
    if (!ready || !token || !gistId || busy || document.hidden) return;
    if (anyDirty()) { if (error === 'offline') { error = ''; push(); } return; }
    if (pending && !app.isEditing()) { app.replace(pending.state); pending = null; }
    try { merge(await readGist(true)); } catch (e) { onError(e); }
  }

  function ok() {
    error = '';
    lastOk = Date.now();
    render();
  }

  function onError(e) {
    error = e.code || 'http';
    if (error === 'auth') { ready = false; }
    render();
  }

  function later() {
    if (!token) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
    render(ready ? '저장 대기' : '');
  }
  app.onChange(() => { if (token) { dirtyState = true; later(); } });
  app.onPhotoChange(() => { if (token) { dirtyPhoto = true; later(); } });
  // 일기 스크립트는 이 파일보다 먼저 읽혀요
  if (D()) D().onChange(() => { if (token) { dirtyDiary = true; later(); } });

  setInterval(pull, POLL_MS);
  addEventListener('focus', pull);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  addEventListener('online', () => { if (error === 'offline') { error = ''; anyDirty() ? push() : pull(); } });

  /* ---------- 화면 ---------- */
  const ERR = {
    auth: '열쇠가 맞지 않거나 만료됐어요. 새 열쇠를 만들어 다시 연결해 주세요.',
    forbidden: '이 열쇠에는 Gist 권한이 없어요. 만들 때 gist 에 체크해 주세요.',
    notfound: '저장 공간(Gist)을 찾지 못했어요. 다시 연결해 주세요.',
    offline: '인터넷이 끊겨서 이 기기에만 저장했어요. 다시 연결되면 올라가요.',
    http: 'GitHub가 잠시 응답하지 않아요. 조금 뒤에 다시 시도할게요.',
  };
  const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  function render(working) {
    const on = !!token;
    $('#sync-off').hidden = on;
    $('#sync-on').hidden = !on || !!choice;
    $('#sync-choice').hidden = !choice;
    if (!on) { app.setStatus('이 브라우저에 자동 저장돼요'); $('#sync-dot').className = 'dot'; return; }
    if (choice) {
      const l = app.get();
      $('#sync-choice-remote').textContent = `GitHub 목록 쓰기 (항목 ${choice.state.items.length}개)`;
      $('#sync-choice-local').textContent = `이 기기 목록으로 덮어쓰기 (항목 ${l.items.length}개)`;
      return;
    }
    const who = login ? `@${login}` : 'GitHub';
    let text;
    let cls = 'dot on';
    if (error) { text = ERR[error] || ERR.http; cls = error === 'offline' || error === 'http' ? 'dot warn' : 'dot err'; }
    else if (working) text = working === '연결하는 중' ? `${who}에 연결하는 중` : `${who}에 ${working}`;
    else text = lastOk ? `${who}에 저장됨 · ${hhmm(lastOk)}` : `${who}에 연결됨`;
    $('#sync-state').textContent = text;
    $('#sync-dot').className = cls;
    $('#sync-reconnect').hidden = error !== 'auth' && error !== 'notfound';
    app.setStatus(error === 'auth' ? 'GitHub 연결을 확인해 주세요' : 'GitHub에 자동 저장돼요');
  }

  /* ---------- 연결 / 끊기 / 휴대폰 QR ---------- */
  $('#sync-connect').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#sync-token').value.trim();
    if (!/^(ghp_|github_pat_|gho_)[A-Za-z0-9_]+$/.test(v)) {
      $('#sync-msg').textContent = 'ghp_ 또는 github_pat_ 로 시작하는 열쇠를 붙여 넣어 주세요.';
      return;
    }
    $('#sync-msg').textContent = '';
    $('#sync-token').value = '';
    token = v;
    store.set(TOKEN_KEY, token);
    start();
  });

  $('#sync-off-btn').addEventListener('click', () => {
    token = ''; gistId = ''; login = ''; ready = false; error = ''; choice = null;
    store.del(TOKEN_KEY); store.del(GIST_KEY);
    $('#sync-qr').hidden = true;
    render();
    app.toast('이 기기에서 GitHub 연결을 끊었어요. 목록은 그대로 남아요');
  });
  $('#sync-reconnect').addEventListener('click', () => $('#sync-off-btn').click());
  $('#sync-now').addEventListener('click', () => { if (error === 'auth') return; error = ''; anyDirty() ? push() : pull(); });
  $('#sync-choice-remote').addEventListener('click', () => decide(true));
  $('#sync-choice-local').addEventListener('click', () => decide(false));

  const phoneLink = () => `${location.origin}${location.pathname}#sync=${token}${gistId ? `&g=${gistId}` : ''}`;
  function loadQR() {
    return new Promise((res, rej) => {
      if (window.qrcode) return res();
      const s = document.createElement('script');
      s.src = QR_LIB;
      s.onload = res;
      s.onerror = rej;
      document.head.append(s);
    });
  }
  $('#sync-phone').addEventListener('click', async () => {
    const box = $('#sync-qr');
    if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false;
    $('#sync-qr-img').innerHTML = '';
    try {
      await loadQR();
      const qr = window.qrcode(0, 'M');
      qr.addData(phoneLink());
      qr.make();
      $('#sync-qr-img').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch {
      $('#sync-qr-img').textContent = 'QR을 만들지 못했어요. 아래 링크 복사를 써 주세요.';
    }
    if (location.protocol === 'file:') $('#sync-qr-note').textContent = '지금은 파일로 열어서 휴대폰이 이 주소를 열 수 없어요. 사이트를 인터넷에 올린 뒤에 써 주세요.';
  });
  $('#sync-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(phoneLink()); app.toast('연결 링크를 복사했어요. 내 휴대폰에서만 열어 주세요'); }
    catch { app.toast('복사하지 못했어요. QR을 찍어 주세요'); }
  });

  render();
  start();
})();
