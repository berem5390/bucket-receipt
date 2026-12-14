// 사진 다루기: 올린 사진을 저장하기 좋은 크기로 줄이고,
// 영수증에 찍힐 모양(사각·둥근·원·하트)과 효과(원본·흑백·도트)를 입혀요.
(() => {
  const HEART = 'M50 92C22 72 3 54 3 32 3 16 15 6 29 6c10 0 17 5 21 13 4-8 11-13 21-13 14 0 26 10 26 26 0 22-19 40-47 60z';
  const INK = [27, 27, 29];

  const loadImage = src => new Promise((ok, fail) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => fail(new Error('image'));
    im.src = src;
  });
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const toBlobURL = c => new Promise((ok, fail) => c.toBlob(b => (b ? ok(URL.createObjectURL(b)) : fail(new Error('blob'))), 'image/png'));

  function scaled(im, max) {
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = canvas(Math.max(1, Math.round(im.naturalWidth * k)), Math.max(1, Math.round(im.naturalHeight * k)));
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, 0, 0, c.width, c.height);
    return c;
  }

  function hasAlpha(im) {
    const c = scaled(im, 64);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }

  // 저장용: 긴 변 720px 이하, 데이터 약 220KB 이하로 줄여요 (투명 배경은 유지)
  async function prepare(file) {
    if (!file || !/^image\//.test(file.type)) throw new Error('type');
    const url = URL.createObjectURL(file);
    try {
      const im = await loadImage(url);
      const alpha = hasAlpha(im);
      for (const max of [720, 600, 480, 360]) {
        const c = scaled(im, max);
        for (const q of [0.84, 0.7]) {
          let out = c.toDataURL(alpha ? 'image/webp' : 'image/jpeg', q);
          if (alpha && !out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
          if (out.length < 220000) return out;
        }
      }
      throw new Error('size');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // 흑백: 밝기와 대비만 조금
  function gray(x, w, h, bright) {
    const img = x.getImageData(0, 0, w, h);
    const d = img.data;
    for (let p = 0; p < d.length; p += 4) {
      const v = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2] - 128) * 1.08 + 128 + bright * 2.2;
      d[p] = d[p + 1] = d[p + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    x.putImageData(img, 0, 0);
  }

  // 도트: 감열 프린터처럼 점으로 찍어요 (Atkinson 디더링, 흰 곳은 투명 → 종이 색이 비쳐요)
  function dot(x, w, h, bright) {
    const img = x.getImageData(0, 0, w, h);
    const d = img.data;
    const g = new Float32Array(w * h);
    const on = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < g.length; i++, p += 4) {
      on[i] = d[p + 3] >= 128 ? 1 : 0;
      g[i] = on[i] ? (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2] - 128) * 1.15 + 128 + bright * 2.2 : 255;
    }
    const add = (xx, yy, e) => { if (xx >= 0 && xx < w && yy < h) g[yy * w + xx] += e; };
    for (let y = 0; y < h; y++) {
      for (let xx = 0; xx < w; xx++) {
        const i = y * w + xx;
        const old = g[i];
        const nv = old < 128 ? 0 : 255;
        const e = (old - nv) / 8;
        g[i] = nv;
        add(xx + 1, y, e); add(xx + 2, y, e);
        add(xx - 1, y + 1, e); add(xx, y + 1, e); add(xx + 1, y + 1, e);
        add(xx, y + 2, e);
      }
    }
    for (let i = 0, p = 0; i < g.length; i++, p += 4) {
      if (on[i] && g[i] === 0) { d[p] = INK[0]; d[p + 1] = INK[1]; d[p + 2] = INK[2]; d[p + 3] = 255; } else d[p + 3] = 0;
    }
    x.putImageData(img, 0, 0);
  }

  function mask(c, shape) {
    if (shape === 'rect') return;
    const x = c.getContext('2d');
    const w = c.width, h = c.height;
    x.save();
    x.globalCompositeOperation = 'destination-in';
    x.beginPath();
    if (shape === 'circle') {
      x.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
      x.fill();
    } else if (shape === 'heart') {
      x.scale(w / 100, h / 98);
      x.fill(new Path2D(HEART));
    } else {
      const r = Math.min(w, h) * 0.07;
      x.moveTo(r, 0);
      x.arcTo(w, 0, w, h, r); x.arcTo(w, h, 0, h, r);
      x.arcTo(0, h, 0, 0, r); x.arcTo(0, 0, w, 0, r);
      x.closePath();
      x.fill();
    }
    x.restore();
  }

  // 영수증에 넣을 그림 만들기 → blob: 주소 (다 쓰면 URL.revokeObjectURL)
  // o = { shape, fx, bright, width(화면에 보일 폭, px) }
  async function render(src, o) {
    const im = await loadImage(src);
    let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
    if (o.shape === 'circle' || o.shape === 'heart') {
      const s = Math.min(sw, sh);
      sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s;
    } else {
      const r = sh / sw;
      const rr = Math.min(1.35, Math.max(0.56, r));
      if (r > rr) { const nh = sw * rr; sy = (sh - nh) / 2; sh = nh; }
      if (r < rr) { const nw = sh / rr; sx = (sw - nw) / 2; sw = nw; }
    }
    const isDot = o.fx === 'dot';
    const w = isDot ? Math.max(60, Math.round(o.width)) : 760;
    const h = Math.round(w * (sh / sw));
    const c = canvas(w, h);
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
    if (o.fx === 'gray') gray(x, w, h, o.bright || 0);
    let out = c;
    if (isDot) {
      dot(x, w, h, o.bright || 0);
      out = canvas(w * 4, h * 4);
      const ox = out.getContext('2d');
      ox.imageSmoothingEnabled = false;
      ox.drawImage(c, 0, 0, out.width, out.height);
    }
    mask(out, o.shape);
    return toBlobURL(out);
  }

  window.Photo = { prepare, render, HEART };
})();
