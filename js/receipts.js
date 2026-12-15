// 영수증 디자인 4종.
// 새 디자인을 만들려면 TEMPLATES 에 { label, accent, render(d) } 를 하나 더 추가하고
// css/receipts.css 에 .t-<이름> 스타일을 넣으면 돼요.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');

  const CHECK = '<svg class="ck" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.4l2.5 2.5L9.8 3.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const FLAG = '<svg class="badge" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M17 31V12.5M17 13.5h11.5l-3 4.2 3 4.2H17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // 종이 가장자리: 둥근 톱니(scallop) / 뾰족 톱니(zigzag)
  const EDGE = {
    scallopTop: 'M0 7V5a6 4 0 0 1 12 0v2z',
    scallopBot: 'M0 0v2a6 4 0 0 0 12 0V0z',
    zigTop: 'M0 7L6 0l6 7z',
    zigBot: 'M0 0l6 7 6-7z',
  };
  const edge = (kind, where) => {
    const id = `edge-${kind}-${where}`;
    const d = EDGE[kind + (where === 'top' ? 'Top' : 'Bot')];
    return `<svg class="edge" width="100%" height="7" aria-hidden="true"><defs><pattern id="${id}" width="12" height="7" patternUnits="userSpaceOnUse"><path d="${d}" fill="#fff"/></pattern></defs><rect width="100%" height="7" fill="url(#${id})"/></svg>`;
  };

  // 진짜로 찍히는 EAN-13 바코드 (880 = 한국 국가코드)
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const R = L.map(c => [...c].map(b => (b === '1' ? '0' : '1')).join(''));
  const G = R.map(c => [...c].reverse().join(''));
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  function barcode(h) {
    const d = ('880' + String(h % 1e9).padStart(9, '0')).split('').map(Number);
    d.push((10 - (d.reduce((s, n, i) => s + n * (i % 2 ? 3 : 1), 0) % 10)) % 10);
    let bits = '101';
    for (let i = 1; i <= 6; i++) bits += (PARITY[d[0]][i - 1] === 'L' ? L : G)[d[i]];
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += R[d[i]];
    bits += '101';
    const guard = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
    let rects = '';
    for (let x = 0; x < 95; x++) if (bits[x] === '1') rects += `<rect x="${x}" width="1" height="${guard.has(x) ? 50 : 45}"/>`;
    return {
      svg: `<svg class="code" viewBox="0 0 95 50" preserveAspectRatio="none" shape-rendering="crispEdges" fill="#1d1d1f" aria-hidden="true">${rects}</svg>`,
      text: `${d[0]} ${d.slice(1, 7).join('')} ${d.slice(7).join('')}`,
    };
  }

  function hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  // 화면에 찍을 값 정리 (모든 글자는 여기서 escape)
  // 포인트 색을 흰색과 섞은 옅은 색 (포토 디자인의 종이 색)
  function tint(hex, amt = 0.35) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0xe8590c;
    const mix = c => Math.round(c * amt + 255 * (1 - amt));
    return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
  }

  function photoBlock(state, url) {
    if (!url) return '';
    const p = state.photo || {};
    const cap = p.caption ? `<p class="cap">${esc(p.caption)}</p>` : '';
    return `<figure class="ph ph-${esc(p.shape || 'rect')} sz-${esc(p.size || 'm')}"><img src="${esc(url)}" alt=""></figure>${cap}`;
  }

  // groups = [{ name, items }]  (name 이 빈 묶음은 분류 없는 항목)
  function summarize(state, groups, photoUrl, now = new Date()) {
    const items = groups.flatMap(g => g.items);
    const total = items.length;
    const done = items.filter(i => i.done).length;
    const pctRaw = total ? Math.round((done / total) * 1000) / 10 : 0;
    const h = hash(JSON.stringify([state.title, items.map(i => i.text)]));
    const no = h.toString(16).toUpperCase().padStart(8, '0');
    const hr = now.getHours();
    return {
      title: esc(state.title || 'MY BUCKET LIST'),
      sub: esc(state.sub),
      name: esc(state.name),
      msg: esc(state.msg),
      items: items.map(i => ({ text: esc(i.text), when: esc(i.when), done: !!i.done })),
      groups: groups.map(g => ({ name: esc(g.name), items: g.items.map(i => ({ text: esc(i.text), when: esc(i.when), done: !!i.done })) })),
      total, done, left: total - done,
      pct: String(pctRaw),
      date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      dateDot: `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`,
      yymmdd: `${String(now.getFullYear()).slice(2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}`,
      time: `${pad(hr)}:${pad(now.getMinutes())}`,
      time12: `${pad(hr % 12 || 12)}:${pad(now.getMinutes())} ${hr < 12 ? 'AM' : 'PM'}`,
      no,
      bar: barcode(h),
      photo: photoBlock(state, photoUrl),
    };
  }

  const EMPTY = '<p class="none">아직 담은 게 없어요</p>';
  // 분류 구분선: 이름 + 선 (디자인마다 선 모양만 달라요)
  const catLine = name => `<div class="cat"><span>${name}</span><i></i></div>`;
  function list(d, item, cat = catLine) {
    if (!d.total) return EMPTY;
    return d.groups.map(g => (g.name ? cat(g.name) : '') + g.items.map(item).join('')).join('');
  }
  const row = (a, b, cls = '') => `<div class="row ${cls}"><span>${a}</span><span>${b}</span></div>`;

  const TEMPLATES = {
    // 감열지 느낌의 기본 영수증
    classic: {
      label: '클래식',
      accent: false,
      render: d => `
        ${edge('scallop', 'top')}
        <div class="sheet">
          <h2 class="ttl">${d.title}</h2>
          ${d.sub ? `<p class="c">${d.sub}</p>` : ''}
          ${d.name ? `<p class="c">Owner : ${d.name}</p>` : ''}
          ${d.photo}
          <p class="stars">${'<i>*</i>'.repeat(19)}</p>
          <p class="c head">BUCKET RECEIPT</p>
          <p class="stars">${'<i>*</i>'.repeat(19)}</p>
          ${row('Description', 'When', 'th')}
          ${list(d, i => row(`${i.done ? CHECK : '<i class="sp"></i>'}${i.text}`, i.when || '-', 'it'))}
          <p class="stars">${'<i>*</i>'.repeat(19)}</p>
          ${row('Total', `${d.done} / ${d.total}`, 'tot')}
          ${row('Achieved', `${d.pct}%`)}
          ${row('Remaining', d.left)}
          <p class="stars">${'<i>*</i>'.repeat(19)}</p>
          ${row('Date', `${d.date} ${d.time}`)}
          ${row('Receipt No.', `#${d.no}`)}
          <p class="stars">${'<i>*</i>'.repeat(19)}</p>
          ${d.msg ? `<p class="c msg">${d.msg}</p>` : ''}
          <p class="c thanks">THANK YOU!</p>
          ${d.bar.svg}
          <p class="c num">${d.bar.text}</p>
        </div>
        ${edge('scallop', 'bot')}`,
    },

    // 카페 영수증처럼 단정한 세리프 로고 + 작은 글씨
    cafe: {
      label: '카페',
      accent: true,
      render: d => `
        <div class="sheet">
          <h2 class="ttl">${d.title}</h2>
          ${d.sub ? `<p class="sub">${d.sub}</p>` : ''}
          ${d.msg ? `<p class="motto">${d.msg}</p>` : ''}
          ${d.photo}
          <div class="meta">
            ${d.name ? row('Owner', d.name) : ''}
            ${row('Issued', `${d.date} ${d.time}`)}
            ${row('Receipt No.', d.no)}
            ${row('Achieved', `${d.done} of ${d.total}`)}
            ${row('Remaining', d.left)}
          </div>
          <hr>
          ${list(d, i => `
            <div class="it">
              ${row(`<b>${i.text}</b>`, i.when)}
              <p class="st${i.done ? ' on' : ''}">${i.done ? `${CHECK}달성` : '도전 중'}</p>
            </div>`)}
          <hr>
          ${row('Total', `<b>${d.pct}%</b>`, 'tot')}
          <hr>
          <p class="c bye">Thank you</p>
          ${d.name ? `<p class="c sm">${d.name}'s bucket list</p>` : ''}
        </div>`,
    },

    // 포인트 색 + 모노 글꼴 + TOTAL 띠
    color: {
      label: '컬러',
      accent: true,
      render: d => `
        ${edge('zig', 'top')}
        <div class="sheet">
          <div class="hd">
            <div><h2 class="ttl">${d.title}</h2>${d.sub ? `<p class="sub">${d.sub}</p>` : ''}</div>
            ${FLAG}
          </div>
          ${d.photo}
          <hr>
          ${row('DATE', d.date)}
          ${row('TIME', d.time12)}
          ${row('RECEIPT ID', `BL${d.yymmdd}-${d.no.slice(0, 4)}`)}
          ${d.name ? row('OWNER', d.name) : ''}
          <hr>
          <div class="tbl">
            <div class="grid th"><span>ITEM</span><span>DONE</span><span>WHEN</span></div>
            ${list(d, i => `<div class="grid it"><span>${i.text}</span><span>${i.done ? CHECK : ''}</span><span>${i.when}</span></div>`)}
          </div>
          <hr>
          ${row('ITEMS', d.total)}
          ${row('DONE', d.done)}
          <div class="band"><span>TOTAL</span><span>${d.pct}%</span></div>
          ${d.msg ? `<p class="c msg">${d.msg}</p>` : ''}
          <p class="c thx">THANK YOU!</p>
        </div>
        ${edge('zig', 'bot')}`,
    },

    // 굵은 로고 + 표 + 옆 띠지
    table: {
      label: '테이블',
      accent: true,
      render: d => `
        <div class="sheet">
          <div class="strip" aria-hidden="true"><span>${`${d.title}&nbsp;&nbsp;&nbsp;&nbsp;`.repeat(12)}</span></div>
          <div class="body">
            <div class="logo"><h2 class="ttl">${d.title}</h2>${d.sub ? `<p>${d.sub}</p>` : ''}</div>
            ${d.photo}
            <p class="hello">No. ${d.no} &nbsp;/&nbsp; ${d.dateDot}</p>
            <div class="tb">
              ${list(d, i => `<div class="tr"><span>${i.text}</span><span><b class="pill${i.done ? ' on' : ''}">${i.done ? 'done' : 'todo'}</b></span><span>${i.when}</span></div>`, name => `<div class="tr cat"><span>${name}</span></div>`)}
              <div class="tr total"><span>TOTAL</span><span></span><span>${d.done}/${d.total}</span></div>
            </div>
            ${d.msg ? `<p class="foot">${d.msg}</p>` : ''}
            ${d.name ? `<p class="from">From. ${d.name}</p>` : ''}
          </div>
        </div>`,
    },

    // 색 종이 + 가운데 사진 + 점선 표 (사진 영수증)
    photo: {
      label: '포토',
      accent: true,
      render: d => `
        <div class="sheet">
          <div class="top">
            <p class="who"><span class="u">${d.title}</span>${d.name ? `<br><span class="u">${d.name}</span>님의 영수증` : '<br>영수증'}</p>
            <p class="dt">${d.dateDot}</p>
          </div>
          ${d.photo || (d.sub ? `<p class="lead">${d.sub}</p>` : '')}
          <div class="tbl">
            <div class="tr th"><span>BUCKET</span><span>DONE</span><span>WHEN</span></div>
            ${list(d, i => `<div class="tr"><span>${i.text}</span><span>${i.done ? CHECK : '-'}</span><span>${i.when || '-'}</span></div>`)}
          </div>
          <div class="sum">
            ${row('담은 것', d.total)}
            ${row('이룬 것', d.done)}
            ${row('달성률', `${d.pct}%`)}
          </div>
          ${d.msg ? `<p class="bye">${d.msg}</p>` : ''}
        </div>`,
    },
  };

  function render(el, state, groups, photoUrl) {
    const t = TEMPLATES[state.template] || TEMPLATES.color;
    el.className = `rcpt t-${state.template in TEMPLATES ? state.template : 'color'}`;
    el.style.setProperty('--acc', state.accent || '#e8590c');
    el.style.setProperty('--tint', tint(state.accent));
    el.innerHTML = t.render(summarize(state, groups, photoUrl));
  }

  /* ---------- 일기 영수증 ---------- */
  // entry = { date:'2026.12.15', title, body, weather }, link = 버킷 항목 또는 null, no = 몇 번째 일기
  const DOW = '일월화수목금토';
  function diaryData(state, e, link, no) {
    const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(e.date || '');
    const dt = m ? new Date(+m[1], m[2] - 1, +m[3]) : new Date();
    const dateDot = `${dt.getFullYear()}.${pad(dt.getMonth() + 1)}.${pad(dt.getDate())}`;
    return {
      title: esc(e.title) || `${dt.getMonth() + 1}월 ${dt.getDate()}일의 일기`,
      date: `${dateDot} (${DOW[dt.getDay()]})`,
      dateDot,
      weather: esc(e.weather),
      body: e.body && e.body.trim() ? esc(e.body.replace(/\s+$/, '')) : '<span class="dph">여기에 적은 글이 이 영수증에 그대로 찍혀요.</span>',
      name: esc(state.name),
      msg: esc(state.msg),
      no: String(no || 1).padStart(3, '0'),
      link: link ? { text: esc(link.text), when: esc(link.when), done: !!link.done } : null,
      bar: barcode(hash(String(e.id || '') + dateDot)),
    };
  }
  const linkMark = l => (l.done ? CHECK : '<i class="box"></i>');

  const DIARY = {
    classic: d => `
      ${edge('scallop', 'top')}
      <div class="sheet">
        <h2 class="ttl">${d.title}</h2>
        <p class="c">${d.date}</p>
        <p class="stars">${'<i>*</i>'.repeat(19)}</p>
        ${row('Diary No.', `#${d.no}`)}
        ${d.weather ? row('Weather', d.weather) : ''}
        ${d.name ? row('Writer', d.name) : ''}
        <p class="stars">${'<i>*</i>'.repeat(19)}</p>
        <div class="dbody">${d.body}</div>
        ${d.link ? `<p class="stars">${'<i>*</i>'.repeat(19)}</p><div class="dlink"><span class="dl-lbl">Bucket</span><span class="dl-it">${linkMark(d.link)}${d.link.text}</span>${d.link.when ? `<span class="dl-w">${d.link.when}</span>` : ''}</div>` : ''}
        <p class="stars">${'<i>*</i>'.repeat(19)}</p>
        ${d.msg ? `<p class="c msg">${d.msg}</p>` : ''}
        <p class="c thanks">SEE YOU TOMORROW</p>
        ${d.bar.svg}
      </div>
      ${edge('scallop', 'bot')}`,
    cafe: d => `
      <div class="sheet">
        <h2 class="ttl">${d.title}</h2>
        <p class="sub">${d.dateDot}</p>
        <div class="meta">
          ${row('Day', d.date)}
          ${d.weather ? row('Weather', d.weather) : ''}
          ${d.name ? row('Writer', d.name) : ''}
          ${row('Diary No.', d.no)}
        </div>
        <hr>
        <div class="dbody">${d.body}</div>
        ${d.link ? `<hr><div class="it">${row(`<b>${d.link.text}</b>`, d.link.when)}<p class="st${d.link.done ? ' on' : ''}">${d.link.done ? `${CHECK}달성` : '도전 중'} 버킷</p></div>` : ''}
        <hr>
        <p class="c bye">${d.msg || 'Thank you'}</p>
      </div>`,
    color: d => `
      ${edge('zig', 'top')}
      <div class="sheet">
        <div class="hd"><div><h2 class="ttl">${d.title}</h2><p class="sub">DIARY No.${d.no}</p></div>${FLAG}</div>
        <hr>
        ${row('DATE', d.date)}
        ${d.weather ? row('WEATHER', d.weather) : ''}
        ${d.name ? row('WRITER', d.name) : ''}
        <hr>
        <div class="dbody">${d.body}</div>
        ${d.link ? `<hr><div class="dlink"><span class="dl-lbl">BUCKET</span><span class="dl-it">${linkMark(d.link)}${d.link.text}</span>${d.link.when ? `<span class="dl-w">${d.link.when}</span>` : ''}</div>` : ''}
        <div class="band"><span>TODAY</span><span>${d.dateDot.slice(5)}</span></div>
        ${d.msg ? `<p class="c msg">${d.msg}</p>` : ''}
        <p class="c thx">SEE YOU TOMORROW!</p>
      </div>
      ${edge('zig', 'bot')}`,
    table: d => `
      <div class="sheet">
        <div class="strip" aria-hidden="true"><span>${'DIARY&nbsp;&nbsp;&nbsp;&nbsp;'.repeat(16)}</span></div>
        <div class="body">
          <div class="logo"><h2 class="ttl">${d.title}</h2><p>${d.date}</p></div>
          <p class="hello">Diary No. ${d.no}</p>
          <div class="tb kv">
            ${d.weather ? `<div class="tr"><span>날씨</span><span>${d.weather}</span></div>` : ''}
            ${d.link ? `<div class="tr"><span>버킷</span><span>${d.link.text}${d.link.done ? ' <b class="pill on">done</b>' : ' <b class="pill">todo</b>'}</span></div>` : ''}
            <div class="tr total"><span>TODAY</span><span>${d.dateDot}</span></div>
          </div>
          <div class="dbody">${d.body}</div>
          ${d.msg ? `<p class="foot">${d.msg}</p>` : ''}
          ${d.name ? `<p class="from">From. ${d.name}</p>` : ''}
        </div>
      </div>`,
    photo: d => `
      <div class="sheet">
        <div class="top">
          <p class="who"><span class="u">${d.title}</span>${d.name ? `<br><span class="u">${d.name}</span>님의 일기` : '<br>일기'}</p>
          <p class="dt">${d.dateDot}</p>
        </div>
        <div class="dbody">${d.body}</div>
        <div class="sum">
          ${row('요일', d.date.slice(-2, -1) + '요일')}
          ${d.weather ? row('날씨', d.weather) : ''}
          ${d.link ? row('버킷', `${d.link.done ? '이룸' : '도전 중'}`) : ''}
          ${row('일기', `No.${d.no}`)}
        </div>
        ${d.link ? `<p class="lead">${d.link.text}</p>` : ''}
        ${d.msg ? `<p class="bye">${d.msg}</p>` : ''}
      </div>`,
  };

  function renderDiary(el, state, entry, link, no) {
    const tpl = state.template in DIARY ? state.template : 'color';
    el.className = `rcpt t-${tpl} diary`;
    el.style.setProperty('--acc', state.accent || '#e8590c');
    el.style.setProperty('--tint', tint(state.accent));
    el.innerHTML = DIARY[tpl](diaryData(state, entry, link, no));
  }

  window.Receipts = { TEMPLATES, render, renderDiary, esc, tint };
})();
