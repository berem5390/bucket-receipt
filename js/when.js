// '언제' 고르는 달력: 하루 / 주간(월~일) / 월 / 연도, 직접 적기, 비우기
// 값은 영수증에 그대로 찍히는 글자로 저장해요.
//   하루 2027.03.14   주간 2027.03.08~14 (달이 바뀌면 ~04.04)   월 2027.03   연도 2027
(() => {
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const DOW = ['월', '화', '수', '목', '금', '토', '일'];
  const MODES = [['d', '하루'], ['w', '주간'], ['m', '월'], ['y', '연도']];

  function weekLabel(start) {
    const end = addDays(start, 6);
    if (end.getFullYear() !== start.getFullYear()) return `${ymd(start)}~${ymd(end)}`;
    if (end.getMonth() !== start.getMonth()) return `${ymd(start)}~${pad(end.getMonth() + 1)}.${pad(end.getDate())}`;
    return `${ymd(start)}~${pad(end.getDate())}`;
  }

  // 글자 → { t, date } (모르는 글자면 null)
  function parse(v) {
    const s = String(v || '').trim();
    let m;
    if ((m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})~/.exec(s))) return { t: 'w', date: new Date(+m[1], m[2] - 1, +m[3]) };
    if ((m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(s))) return { t: 'd', date: new Date(+m[1], m[2] - 1, +m[3]) };
    if ((m = /^(\d{4})\.(\d{1,2})$/.exec(s))) return { t: 'm', date: new Date(+m[1], m[2] - 1, 1) };
    if ((m = /^(\d{4})$/.exec(s))) return { t: 'y', date: new Date(+m[1], 0, 1) };
    return null;
  }

  // 정렬용 숫자: 2027.03.14 → 20270314, 2027 → 20270000, 모르면 끝으로
  function sortKey(v) {
    const p = parse(v);
    if (p) {
      const d = p.date;
      return d.getFullYear() * 10000 + (p.t === 'y' ? 0 : (d.getMonth() + 1) * 100) + (p.t === 'd' || p.t === 'w' ? d.getDate() : 0);
    }
    const m = String(v || '').match(/(\d{4})(?:\D+(\d{1,2}))?/);
    return m ? Number(m[1]) * 10000 + Number(m[2] || 0) * 100 : Infinity;
  }

  let el = null;
  let ctx = null; // { anchor, value, onPick, mode, view, sel }
  let lastMode = 'd';

  function ensure() {
    if (el) return el;
    el = document.createElement('div');
    el.className = 'cal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '언제 고르기');
    el.hidden = true;
    document.body.append(el);
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', e => {
      if (ctx && !el.contains(e.target) && !ctx.anchor.contains(e.target)) close(false);
    });
    addEventListener('resize', () => close(false));
    return el;
  }

  // opts.modes: 고를 수 있는 방식 (기본 전부), opts.free: 직접 적기·비우기 보이기 (기본 true)
  function open(anchor, value, onPick, opts = {}) {
    ensure();
    if (ctx && ctx.anchor === anchor) { close(); return; }
    close(false);
    const p = parse(value);
    const today = new Date();
    const modes = opts.modes || MODES.map(([k]) => k);
    const start = p && modes.includes(p.t) ? p.t : modes.includes(lastMode) ? lastMode : modes[0];
    ctx = { anchor, value: String(value || ''), onPick, mode: start, view: p ? p.date : today, sel: p, modes, free: opts.free !== false };
    anchor.setAttribute('aria-expanded', 'true');
    draw();
    el.hidden = false;
    place();
    (el.querySelector('.grid .on') || el.querySelector('.grid .today') || el.querySelector('.grid button'))?.focus({ preventScroll: true });
  }

  function close(restore = true) {
    if (!ctx) return;
    const a = ctx.anchor;
    ctx = null;
    el.hidden = true;
    a.setAttribute('aria-expanded', 'false');
    if (restore && a.isConnected) a.focus();
  }

  function place() {
    const r = ctx.anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let top = r.bottom + 6;
    if (top + h > innerHeight - 10) top = Math.max(10, r.top - h - 6);
    el.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, r.right - w))}px`;
    el.style.top = `${top}px`;
  }

  function pick(v) {
    const fn = ctx.onPick;
    if (ctx.modes.length > 1) lastMode = ctx.mode;
    close();
    fn(v);
  }

  function draw() {
    const { mode, view, sel } = ctx;
    const y = view.getFullYear();
    const mo = view.getMonth();
    const today = new Date();
    let title = '';
    let grid = '';
    let cls = '';
    if (mode === 'd' || mode === 'w') {
      title = `${y}년 ${mo + 1}월`;
      const first = monday(new Date(y, mo, 1));
      const rows = [];
      for (let r = 0; r < 6; r++) {
        const start = addDays(first, r * 7);
        if (r > 3 && start.getMonth() !== mo) break;
        rows.push(start);
      }
      const head = `<div class="dow">${DOW.map(d => `<span>${d}</span>`).join('')}</div>`;
      if (mode === 'd') {
        cls = 'days';
        grid = head + rows.map(s => [...Array(7)].map((_, i) => {
          const d = addDays(s, i);
          const c = [d.getMonth() !== mo ? 'out' : '', sameDay(d, today) ? 'today' : '', sel && sel.t === 'd' && sameDay(d, sel.date) ? 'on' : ''].join(' ').trim();
          return `<button type="button" data-v="${ymd(d)}" class="${c}" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일">${d.getDate()}</button>`;
        }).join('')).join('');
      } else {
        cls = 'weeks';
        grid = head + rows.map(s => {
          const on = sel && sel.t === 'w' && sameDay(monday(sel.date), s);
          const now = sameDay(monday(today), s);
          const days = [...Array(7)].map((_, i) => { const d = addDays(s, i); return `<span class="${d.getMonth() !== mo ? 'out' : ''}">${d.getDate()}</span>`; }).join('');
          return `<button type="button" data-v="${weekLabel(s)}" class="${on ? 'on' : ''}${now ? ' today' : ''}" aria-label="${weekLabel(s)} 주">${days}</button>`;
        }).join('');
      }
    } else if (mode === 'm') {
      title = `${y}년`;
      cls = 'months';
      grid = [...Array(12)].map((_, i) => {
        const v = `${y}.${pad(i + 1)}`;
        const c = [today.getFullYear() === y && today.getMonth() === i ? 'today' : '', sel && sel.t === 'm' && sel.date.getFullYear() === y && sel.date.getMonth() === i ? 'on' : ''].join(' ').trim();
        return `<button type="button" data-v="${v}" class="${c}">${i + 1}월</button>`;
      }).join('');
    } else {
      const s = Math.floor(y / 12) * 12;
      title = `${s}–${s + 11}`;
      cls = 'months';
      grid = [...Array(12)].map((_, i) => {
        const yy = s + i;
        const c = [today.getFullYear() === yy ? 'today' : '', sel && sel.t === 'y' && sel.date.getFullYear() === yy ? 'on' : ''].join(' ').trim();
        return `<button type="button" data-v="${yy}" class="${c}">${yy}</button>`;
      }).join('');
    }
    const free = ctx.value && !parse(ctx.value) ? ctx.value : '';
    el.innerHTML = `
      ${ctx.modes.length > 1 ? `<div class="tabs" role="tablist">${MODES.filter(([k]) => ctx.modes.includes(k)).map(([k, l]) => `<button type="button" role="tab" data-mode="${k}" aria-selected="${k === mode}">${l}</button>`).join('')}</div>` : ''}
      <div class="hd"><button type="button" class="nav" data-nav="-1" aria-label="이전">‹</button><b>${title}</b><button type="button" class="nav" data-nav="1" aria-label="다음">›</button></div>
      <div class="grid ${cls}">${grid}</div>
      <div class="ft"${ctx.free ? '' : ' hidden'}>
        <input class="free" value="${free.replace(/"/g, '&quot;').replace(/</g, '&lt;')}" placeholder="직접 적기 (예: 마흔 전에)" maxlength="16" aria-label="직접 적기">
        <button type="button" class="clear">비우기</button>
      </div>`;
  }

  function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !ctx) return;
    if (t.dataset.mode) { ctx.mode = t.dataset.mode; draw(); place(); el.querySelector(`[data-mode="${ctx.mode}"]`).focus(); return; }
    if (t.dataset.nav) {
      const n = Number(t.dataset.nav);
      const v = ctx.view;
      ctx.view = ctx.mode === 'm' ? new Date(v.getFullYear() + n, 0, 1) : ctx.mode === 'y' ? new Date(v.getFullYear() + n * 12, 0, 1) : new Date(v.getFullYear(), v.getMonth() + n, 1);
      draw(); place();
      el.querySelector(`[data-nav="${n}"]`).focus();
      return;
    }
    if (t.classList.contains('clear')) { pick(''); return; }
    if (t.dataset.v) pick(t.dataset.v);
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.target.classList.contains('free') && e.key === 'Enter') { e.preventDefault(); pick(e.target.value.trim()); return; }
    const btn = e.target.closest('.grid button');
    if (!btn || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const all = [...el.querySelectorAll('.grid button')];
    const cols = ctx.mode === 'd' ? 7 : ctx.mode === 'w' ? 1 : 4;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    all[Math.max(0, Math.min(all.length - 1, all.indexOf(btn) + step))].focus();
  }

  window.When = { open, close, parse, sortKey, isOpen: () => !!ctx };
})();
