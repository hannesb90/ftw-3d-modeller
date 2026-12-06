// Stilvariant "ren modell": kvällsljus som huvudversionen, vita väggar, mörka detaljer, huset på en ljus betongplatta.
// Bygger på hus3d.js; skillnaderna är ljus, material och marken.
// Husbyggaren i riktig 3D (three.js): huset, rummen och tomten byggs av delar och
// ljussätts med skuggor. Mått i meter. x längs huset, y mot framsidan (+) och
// baksidan (-), z uppåt. I scenen blir det (x, z, y).
(() => {
  const TYPES = {
    vardagsrum: { name: 'Vardagsrum', area: 28, floor: '#a77c52', temp: 21.1, set: 21.5 },
    kok:        { name: 'Kök', area: 18, floor: '#b9b4aa', temp: 21.0, set: 21 },
    sovrum:     { name: 'Sovrum', area: 14, floor: '#8d7aa8', temp: 19.6, set: 19.5 },
    kontor:     { name: 'Kontor', area: 10, floor: '#5f8f7e', temp: 20.4, set: 21 },
    badrum:     { name: 'Badrum', area: 8, floor: '#6fa8c0', temp: 22.8, set: 23 },
    tvattstuga: { name: 'Tvättstuga', area: 8, floor: '#8c99a8', temp: 19.0, set: 18 }
  };
  const WALLS = { falurod: ['Faluröd', '#b35a4d'], vit: ['Vit', '#e6e3dc'], gra: ['Grå', '#939ca6'], gul: ['Ockra', '#d6b273'], bla: ['Blå', '#6e8ea8'], svart: ['Svart', '#4a505a'], tegel: ['Rött tegel', '#a9553a'], gultegel: ['Gult tegel', '#c8a36a'] };
  const ROOFS = { svart: ['Svart tegel', '#4a505c'], rod: ['Rött tegel', '#ac6a58'], gra: ['Grå plåt', '#87919d'], gron: ['Grön plåt', '#5d7d70'] };
  const SHAPES = { sadel: 'Sadeltak', valm: 'Valmat', brutet: 'Brutet', pulpet: 'Pulpet', platt: 'Platt' };
  const ERAS = {
    e30: { name: '30-tal', wall: 'gul', roof: 'rod', shape: 'brutet' },
    e50: { name: '50-tal', wall: 'tegel', roof: 'rod', shape: 'sadel' },
    e90: { name: '90-tal', wall: 'falurod', roof: 'svart', shape: 'sadel' },
    mod: { name: 'Modernt', wall: 'svart', roof: 'svart', shape: 'pulpet' }
  };
  const W = 393, H = 328, RATIO = W / H;

  const CORRIDOR = 1.15, HALL = 1.7;
  // fördelar våningens rum på raden bak och raden fram
  function rows(rooms, deep) {
    const back = [], front = [];
    let b = 0, f = HALL;
    rooms.slice().sort((a, c) => TYPES[c.type].area - TYPES[a.type].area).forEach((r) => {
      const item = { id: r.id, type: r.type, w: Math.max(2.3, TYPES[r.type].area / deep) };
      if (b <= f) { back.push(item); b += item.w; } else { front.push(item); f += item.w; }
    });
    return { back, front, need: Math.max(b, f) };
  }
  // husets mått efter den våning som har mest rum
  function size(rooms, floors) {
    const per = floors.map((f) => rooms.filter((r) => r.floor === f));
    const most = Math.max(30, ...per.map((list) => list.reduce((a, r) => a + TYPES[r.type].area, 0)));
    // ett avlångt villahus: bredden följer ytan, rumsdjupet hålls litet
    const long = most / Math.max(5, Math.min(10, Math.sqrt(most / 1.75)));
    let deep = Math.max(3.3, Math.min(4, most / long / 2));
    const wide = (k) => Math.max(7.5, long * 3.65 / (k + 0.3), ...per.map((list) => rows(list, k).need));
    // villans proportioner: djupare rum hellre än ett utdraget hus, grundare när huset är litet
    while (wide(deep) / (deep * 2 + CORRIDOR) > 1.5 && deep < 6) deep += 0.1;
    while (wide(deep) / (deep * 2 + CORRIDOR) < 1.15 && deep > 2.9) deep -= 0.1;
    const w = wide(deep);
    const d = deep * 2 + CORRIDOR;
    return { area: w * d, w, d, deep };
  }
  // en våning: varje rum får plats i sin rad, överbliven yta blir ett öppet utrymme
  function layout(rooms, s) {
    const r = rows(rooms, s.deep);
    const stretch = (list, avail) => {
      const sum = list.reduce((a, q) => a + q.w, 0), spare = avail - sum;
      if (!list.length) return avail > 0.01 ? [{ id: null, type: null, w: avail }] : [];
      if (spare >= 2.2) return list.concat([{ id: null, type: null, w: spare }]);
      return list.map((q) => Object.assign({}, q, { w: q.w * avail / sum }));
    };
    const place = (list, x, y) => list.map((q) => { const out = Object.assign({}, q, { x, y, d: s.deep }); x += q.w; return out; });
    const front = stretch(r.front, s.w - HALL), left = [];
    let used = 0;
    while (front.length && (!left.length || used + front[0].w <= (s.w - HALL) * 0.64)) { used += front[0].w; left.push(front.shift()); }
    const y = s.deep + CORRIDOR;
    return {
      back: place(stretch(r.back, s.w), 0, 0),
      front: place(left, 0, y).concat(place(front, used + HALL, y)),
      hall: { x: used, y, w: HALL, d: s.deep }
    };
  }

  const T = window.THREE;
  // samma slump varje gång, så att tomten inte ändras mellan byggena
  const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // ---- ytor ----
  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const shade = (c, f) => '#' + [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).map((v) => Math.round(Math.max(0, Math.min(255, f < 0 ? v * (1 + f) : v + (255 - v) * f))).toString(16).padStart(2, '0')).join('');
  let COOL = false;
  // varma toner (gult och orange) görs blå: för varianten med gul mark
  const coolCol = (c) => { const q = {}; c.getHSL(q); if (q.s > 0.4 && q.h > 0.04 && q.h < 0.18) c.setHSL(0.6 + (q.h - 0.04) * 0.35, q.s, q.l); };
  function cool(root) {
    const done = new Map();
    root.traverse((o) => {
      const m = o.material; if (!m || Array.isArray(m) || m.userData.noCool) return;
      if (!done.has(m)) {
        const ud = m.userData; m.userData = {}; const n = m.clone(); m.userData = ud; n.userData = { own: true };
        if (n.color) coolCol(n.color); if (n.emissive) coolCol(n.emissive);
        done.set(m, n);
      }
      o.material = done.get(m);
    });
  }
  // spegling: en nedvänd, genomskinlig kopia under marken som tonar ut på djupet
  function mirror(root) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), flip = new T.Matrix4().makeScale(1, -1, 1), g = new T.Group(), mm = new Map();
    root.traverse((o) => {
      if (!o.isMesh || o.userData.noMirror || !o.visible) return;
      const src = o.material; if (!src || Array.isArray(src) || src.blending === T.AdditiveBlending || src.userData.noCool || (src.transparent && src.opacity < 0.9)) return;
      if (!mm.has(src)) {
        const n = new T.MeshBasicMaterial({ map: src.map || null, color: src.color ? src.color.clone() : 0xffffff, transparent: true, opacity: 0.07, depthWrite: false });
        n.color.multiplyScalar(0.8);
        n.onBeforeCompile = (sh) => {
          sh.vertexShader = 'varying float vMy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMy = (modelMatrix * vec4(transformed, 1.0)).y;');
          sh.fragmentShader = 'varying float vMy;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a *= smoothstep(-2.8, -0.05, vMy);');
        };
        n.userData.own = true; mm.set(src, n);
      }
      const c = new T.Mesh(o.geometry, mm.get(src)); c.matrixAutoUpdate = false;
      c.matrix.copy(flip).multiply(inv).multiply(o.matrixWorld); c.renderOrder = -2; c.userData.noMirror = true; g.add(c);
    });
    root.add(g);
  }
  function canvasTex(key, px, py, draw, meters, color = true) {
    return memo('t:' + key, () => {
      const c = document.createElement('canvas'); c.width = px; c.height = py;
      draw(c.getContext('2d'), px, py, random(11 + key.length));
      const t = new T.CanvasTexture(c);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      if (meters) t.repeat.set(1 / meters[0], 1 / meters[1]);
      if (color) t.encoding = T.sRGBEncoding;
      t.anisotropy = 4;
      return t;
    });
  }
  // tecknad stil: inget brus eller korn i ytorna
  const speckle = () => {};
  const TEX = {
    boards: (col, wide) => canvasTex('boards' + col + wide, 256, 256, (g, w, h, rnd) => {
      const n = wide ? 8 : 5;
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) { g.fillStyle = shade(col, -0.22); g.fillRect(i * w / n, 0, 4, h); }
    }, [wide ? 1.6 : 1.0, 1.6]),
    brick: (col) => canvasTex('brick' + col, 256, 256, (g, w, h, rnd) => {
      g.fillStyle = shade(col, 0.3); g.fillRect(0, 0, w, h);
      for (let r = 0; r < 12; r++) for (let i = -1; i < 4; i++) {
        const x = i * w / 4 + (r % 2) * w / 8, y = r * h / 12;
        g.fillStyle = shade(col, (rnd() - 0.5) * 0.07); g.fillRect(x + 2, y + 2, w / 4 - 4, h / 12 - 4);
      }
      speckle(g, w, h, rnd, 1400, 0.1);
    }, [1.1, 1.1]),
    plaster: (col) => canvasTex('plaster' + col, 128, 128, (g, w, h, rnd) => { g.fillStyle = col; g.fillRect(0, 0, w, h); speckle(g, w, h, rnd, 900, 0.05); }, [1.2, 1.2]),
    tiles: (col) => canvasTex('tiles' + col, 64, 256, (g, w, h) => {
      for (let r = 0; r < 6; r++) {
        const y = r * h / 6;
        g.fillStyle = col; g.fillRect(0, y, w, h / 6 + 1);
        g.fillStyle = shade(col, -0.45); g.fillRect(0, y, w, 8);
        g.fillStyle = shade(col, 0.2); g.fillRect(0, y + h / 6 - 7, w, 7);
      }
    }, [1.7, 1.9]),
    seam: (col) => canvasTex('seam' + col, 256, 64, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) { g.fillStyle = shade(col, 0.28); g.fillRect(i * w / 4, 0, 5, h); g.fillStyle = shade(col, -0.35); g.fillRect(i * w / 4 + 5, 0, 5, h); }
    }, [2.0, 1.0]),
    planks: (col) => canvasTex('planks' + col, 256, 256, (g, w, h, rnd) => {
      for (let r = 0; r < 8; r++) {
        let x = -rnd() * w;
        while (x < w) {
          const len = w * (0.5 + rnd() * 0.5);
          g.fillStyle = shade(col, (rnd() - 0.5) * 0.07); g.fillRect(x, r * h / 8, len, h / 8);
          g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x, r * h / 8, 2, h / 8);
          x += len;
        }
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, r * h / 8, w, 2);
      }
    }, [1.6, 1.4]),
    squares: (col, m) => canvasTex('squares' + col + m, 256, 256, (g, w, h, rnd) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = shade(col, (rnd() - 0.5) * 0.05); g.fillRect(i * 64, j * 64, 64, 64); }
      g.strokeStyle = col === '#555a63' ? 'rgba(20,22,28,0.55)' : 'rgba(255,255,255,0.45)'; g.lineWidth = 3;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
      speckle(g, w, h, rnd, 600, 0.06);
    }, [m, m]),
    // nyklippt och slät: bara två gröna toner i raka band
    grass: () => canvasTex('mown', 512, 512, (g, w, h) => {
      for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#2d6784' : '#2a6280'; g.fillRect(i * w / 6, 0, w / 6 + 1, h); }
    }, [7, 7]),
    // lugn yta: jämn mörkblå ton och svaga cellinjer, inget som flimrar när panelen är liten
    solar: () => canvasTex('solar4', 128, 192, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16181d'); gr.addColorStop(1, '#0e1014');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(150,160,175,0.14)'; g.lineWidth = 1.5;
      for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(i * w / 3, 0); g.lineTo(i * w / 3, h); g.stroke(); }
      for (let j = 1; j < 5; j++) { g.beginPath(); g.moveTo(0, j * h / 5); g.lineTo(w, j * h / 5); g.stroke(); }
    }),
    window: (warm) => canvasTex('window' + warm + COOL, 64, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      if (warm) { gr.addColorStop(0, '#9fdcea'); gr.addColorStop(0.28, COOL ? '#bcd6ff' : '#ffe7a8'); gr.addColorStop(1, COOL ? '#4f7fe0' : '#e8a93a'); } else { gr.addColorStop(0, '#8fb2d4'); gr.addColorStop(1, '#2c425e'); }
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(w * 0.35, 0); g.lineTo(w * 0.55, 0); g.lineTo(w * 0.2, h); g.lineTo(0, h); g.fill();
    }),
    water: () => canvasTex('water', 256, 256, (g, w, h, rnd) => {
      g.fillStyle = '#22a9cf'; g.fillRect(0, 0, w, h);
      g.lineWidth = 2.5;
      for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 22; g.strokeStyle = `rgba(190,248,255,${0.12 + rnd() * 0.25})`; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.55, rnd(), 0, Math.PI * 1.3); g.stroke(); } }
    }, [2.4, 2.4]),
    radial: () => canvasTex('radial', 128, 128, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#666'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, null, false),
    // gräsmattan för en tomt på gw × gd meter, med mjuk kant som tonar bort mot bakgrunden
    lawn: (gw, gd) => canvasTex('lawn2' + gw + 'x' + gd, 1024, 1024, (g, w, h) => {
      const tile = TEX.grass().image, tw = w * 7 / gw, th = h * 7 / gd;
      for (let x = 0; x < w; x += tw) for (let y = 0; y < h; y += th) g.drawImage(tile, x, y, tw + 1, th + 1);
      const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
      const m = mask.getContext('2d'), ix = w * 2.4 / gw, iy = h * 2.4 / gd, r = 290;
      // formen ritas utanför bilden, bara dess suddiga skugga hamnar innanför
      m.shadowColor = '#000'; m.shadowBlur = Math.min(ix, iy) * 1.2; m.shadowOffsetX = 3000; m.fillStyle = '#000';
      m.beginPath(); m.moveTo(ix + r - 3000, iy); m.arcTo(w - ix - 3000, iy, w - ix - 3000, h - iy, r); m.arcTo(w - ix - 3000, h - iy, ix - 3000, h - iy, r); m.arcTo(ix - 3000, h - iy, ix - 3000, iy, r); m.arcTo(ix - 3000, iy, w - ix - 3000, iy, r); m.fill();
      g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0);
    })
  };

  // mjuka mörka toningar där ytor möts: vid husgrunden och under takfoten
  const fadeTex = (up) => memo('fade' + up, () => {
    const t = canvasTex('fade' + up, 4, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, up ? h : 0, 0, up ? 0 : h);
      [[0, 1], [0.18, 0.62], [0.45, 0.24], [0.75, 0.06], [1, 0]].forEach(([k, a]) => gr.addColorStop(k, 'rgba(255,255,255,' + a + ')'));
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, null, false);
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    return t;
  });
  const shadeMat = (up, a) => memo('shade' + up + a, () => new T.MeshBasicMaterial({ color: 0x0b1222, alphaMap: fadeTex(up), transparent: true, opacity: a, depthWrite: false }));
  const mat = (col, rough = 0.82, metal = 0, extra) => memo('m:' + col + rough + metal + (extra ? JSON.stringify(extra) : ''), () => new T.MeshStandardMaterial(Object.assign({ color: new T.Color(col).convertSRGBToLinear(), roughness: Math.max(rough, metal > 0.5 ? 0.3 : 0.6), metalness: metal * 0.6, envMapIntensity: 0.12 }, extra)));
  const texMat = (key, tex, rough = 0.85, extra) => memo('tm:' + key, () => new T.MeshStandardMaterial(Object.assign({ map: tex, roughness: Math.max(rough, 0.6), metalness: 0, envMapIntensity: 0.12 }, extra)));
  const glow = (col, power = 1) => memo('g:' + col + power, () => new T.MeshStandardMaterial({ color: new T.Color(col).convertSRGBToLinear(), emissive: new T.Color(col).convertSRGBToLinear(), emissiveIntensity: power, roughness: 0.5 }));

  // ---- former ----
  // låda med texturkoordinater i meter
  function boxGeo(w, h, d) {
    return memo(`b:${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`, () => {
      const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let i = 0; i < uv.count; i++) { const [a, b] = dims[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); }
      return g;
    });
  }
  // låda med rundade kanter
  function roundGeo(w, h, d, r) {
    r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    return memo(`r:${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`, () => {
      const g = new T.BoxGeometry(1, 1, 1, 5, 5, 5), p = g.attributes.position, n = g.attributes.normal, half = [w / 2, h / 2, d / 2];
      const v = new T.Vector3(), inner = new T.Vector3(), off = new T.Vector3();
      for (let i = 0; i < p.count; i++) {
        const c = [p.getX(i), p.getY(i), p.getZ(i)].map((u, a) => {
          const k = Math.round((u + 0.5) * 5), s = half[a];
          return [-s, -s + r * 0.3, -s + r, s - r, s - r * 0.3, s][k];
        });
        v.fromArray(c);
        inner.set(...c.map((u, a) => Math.max(-(half[a] - r), Math.min(half[a] - r, u))));
        off.subVectors(v, inner);
        if (off.lengthSq() > 1e-9) { off.normalize(); v.copy(inner).addScaledVector(off, r); n.setXYZ(i, off.x, off.y, off.z); }
        p.setXYZ(i, v.x, v.y, v.z);
      }
      const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], per = uv.count / 6;
      for (let i = 0; i < uv.count; i++) { const [a, b] = dims[Math.floor(i / per)]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); }
      return g;
    });
  }
  function mesh(parent, geo, material, x, y, z, opt = {}) {
    const m = new T.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = opt.cast !== false; m.receiveShadow = opt.receive !== false;
    if (opt.ry) m.rotation.y = opt.ry;
    if (opt.rx) m.rotation.x = opt.rx;
    if (opt.rz) m.rotation.z = opt.rz;
    parent.add(m);
    return m;
  }
  // mitt i x och djup, y är undersidan
  const box = (p, w, h, d, material, x, y, z, opt) => mesh(p, boxGeo(w, h, d), material, x, y + h / 2, z, opt);
  const soft = (p, w, h, d, r, material, x, y, z, opt) => mesh(p, roundGeo(w, h, d, r), material, x, y + h / 2, z, opt);
  const cyl = (p, rt, rb, h, material, x, y, z, opt, seg = 18) => mesh(p, memo(`c:${rt.toFixed(3)},${rb.toFixed(3)},${h.toFixed(3)},${seg}`, () => new T.CylinderGeometry(rt, rb, h, seg)), material, x, y + h / 2, z, opt);
  const ball = (p, r, material, x, y, z, opt) => mesh(p, memo('s:' + r.toFixed(3), () => new T.IcosahedronGeometry(r, 2)), material, x, y, z, opt);
  // platt yta liggande på marken eller golvet
  function sheet(p, w, d, material, x, y, z, opt = {}) {
    const g = memo(`p:${w.toFixed(3)},${d.toFixed(3)}`, () => { const q = new T.PlaneGeometry(w, d), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d); q.rotateX(-Math.PI / 2); return q; });
    return mesh(p, g, material, x, y, z, Object.assign({ cast: false }, opt));
  }
  // mjuk skugga eller ljuspöl på en yta
  function spot(p, w, d, color, opacity, x, y, z, add) {
    const m = memo(`sp:${color}${opacity}${add}`, () => new T.MeshBasicMaterial({ color: new T.Color(color), alphaMap: TEX.radial(), transparent: true, opacity, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
    const o = mesh(p, memo(`pl:${w.toFixed(2)},${d.toFixed(2)}`, () => { const q = new T.PlaneGeometry(w, d); q.rotateX(-Math.PI / 2); return q; }), m, x, y, z, { cast: false, receive: false });
    o.renderOrder = 2;
    return o;
  }
  const contact = (p, w, d, x, y, z, a = 0.42) => spot(p, w, d, '#000000', a, x, y + 0.012, z, false);
  const halo = (p, r, color, x, y, z, opacity = 0.8) => {
    opacity *= 0.6; // svagare sken, så att bilden inte får ett ljust dis
    const m = memo(`h:${color}${opacity}`, () => new T.SpriteMaterial({ map: canvasTex('halo', 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }), color: new T.Color(color), transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending }));
    const s = new T.Sprite(m); s.scale.set(r, r, 1); s.position.set(x, y, z); p.add(s);
    return s;
  };
  // stående yta med godtycklig kontur, i planet x = konstant (gavlar)
  function gable(p, pts, thick, material, x) {
    const sh = new T.Shape(pts.map(([z, y]) => new T.Vector2(z, y)));
    const g = new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    g.userData.own = true;
    g.rotateY(-Math.PI / 2);
    return mesh(p, g, material, x + thick / 2, 0, 0);
  }

  // ---- växter och utemiljö ----
  const foliage = () => mat('#6f9465', 0.5);
  // formklippta buskar: kula, kon, kula på stam och häck
  function topiary(p, x, z, k, form, y = 0) {
    if (form === 'kon') {
      mesh(p, memo('kon' + k, () => new T.ConeGeometry(0.42 * k, 1.5 * k, 24)), foliage(), x, y + 0.86 * k, z);
      soft(p, 0.5 * k, 0.16, 0.5 * k, 0.04, mat('#8d8f94', 0.7), x, y, z);
    } else if (form === 'stam') {
      cyl(p, 0.04 * k, 0.05 * k, 0.75 * k, mat('#6b4b34'), x, y, z);
      ball(p, 0.34 * k, foliage(), x, y + 1.05 * k, z);
      cyl(p, 0.24 * k, 0.18 * k, 0.28 * k, mat('#cfc8bb', 0.6), x, y, z);
    } else ball(p, 0.36 * k, foliage(), x, y + 0.3 * k, z);
    contact(p, 1.2 * k, 1.2 * k, x, y, z, 0.45);
  }
  function spikes(p, x, z, k) {
    const leaf = mat('#5b8557', 0.6), geo = memo('blad', () => { const g = new T.ConeGeometry(0.06, 0.55, 6); g.translate(0, 0.275, 0); return g; });
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, lean = i ? 0.25 + (i % 3) * 0.2 : 0, size = k * (i % 2 ? 0.8 : 1);
      const m = mesh(p, geo, leaf, x, 0, z, { ry: a });
      m.rotation.set(lean, a, 0, 'YXZ'); m.scale.set(size, size, size * 0.6);
    }
    contact(p, 0.6 * k, 0.6 * k, x, 0, z, 0.35);
  }
  // klotträd som i referensen: ljus, böjd stam som delar sig, runda kronor
  // en solpanel: aluminiumram med djup, glänsande glas och en skuggspringa mot taket
  const solarGlass = () => memo('solarglass', () => new T.MeshStandardMaterial({ map: TEX.solar(), roughness: 0.32, metalness: 0.2, envMapIntensity: 0.9, emissive: new T.Color('#000000'), emissiveIntensity: 0 }));
  const solarFrame = () => memo('solarframe', () => new T.MeshStandardMaterial({ color: new T.Color('#2a2d33').convertSRGBToLinear(), roughness: 0.4, metalness: 0.6, envMapIntensity: 1 }));
  function panel(p, x, y, z, pw, ph, tilt) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.x = tilt; p.add(g);
    soft(g, pw, 0.05, ph, 0.015, solarFrame(), 0, -0.025, 0);
    mesh(g, memo(`sg:${pw},${ph.toFixed(2)}`, () => { const q = new T.PlaneGeometry(pw - 0.06, ph - 0.06); q.rotateX(-Math.PI / 2); return q; }), solarGlass(), 0, 0.027, 0, { cast: false });
    if (tilt) { [-1, 1].forEach((k) => box(g, 0.04, 0.3, 0.04, solarFrame(), k * (pw / 2 - 0.05), -0.32, -ph / 2 + 0.1)); }
  }
  function tree(p, x, z, k = 1) {
    if (OWN.trad) { const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); p.add(g); model(g, x > 0 ? 'trad' : 'trad2', 0, 0, 0, x * 1.7); contact(p, 2.6 * k, 2.6 * k, x, 0, z, 0.4); return; }
    const g = new T.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); p.add(g);
    const bark = mat('#aab3c0', 0.75), crown = mat('#6f9465', 0.5);
    const limb = (x0, y0, z0, x1, y1, z1, r0, r1) => {
      const a = new T.Vector3(x0, y0, z0), b = new T.Vector3(x1, y1, z1), len = a.distanceTo(b);
      const m = mesh(g, memo(`limb:${r0},${r1},${len.toFixed(2)}`, () => { const c = new T.CylinderGeometry(r1, r0, len, 10); c.translate(0, len / 2, 0); return c; }), bark, x0, y0, z0);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    };
    limb(0, 0, 0, 0.12, 1.5, 0, 0.11, 0.08);
    limb(0.12, 1.5, 0, -0.4, 2.55, 0.1, 0.08, 0.05);
    limb(0.12, 1.5, 0, 0.62, 2.2, -0.08, 0.07, 0.045);
    limb(0.3, 1.75, 0, 0.5, 2.95, 0.05, 0.05, 0.035);
    [[-0.42, 2.75, 0.1, 0.55], [0.68, 2.35, -0.08, 0.42], [0.5, 3.15, 0.05, 0.4]].forEach(([cx, cy, cz, r]) => ball(g, r, crown, cx, cy, cz));
    contact(p, 2.2 * k, 2.2 * k, x + 0.2 * k, 0, z, 0.4);
  }
  // upphöjd plantering med kantsten, bladtuvor och små runda buskar
  function bed(p, x, z, bw, bd) {
    const edge = mat('#8e97a6', 0.8);
    [[bw, 0.14, x, z - bd / 2 + 0.07], [bw, 0.14, x, z + bd / 2 - 0.07]].forEach(([ww, dd, cx, cz]) => soft(p, ww, 0.2, dd, 0.05, edge, cx, 0, cz));
    [-1, 1].forEach((k) => soft(p, 0.14, 0.2, bd - 0.28, 0.05, edge, x + k * (bw / 2 - 0.07), 0, z));
    box(p, bw - 0.24, 0.16, bd - 0.24, mat('#4a3f37', 0.95), x, 0, z, { cast: false });
    spikes(p, x - bw * 0.28, z, 0.95); spikes(p, x + bw * 0.05, z - bd * 0.15, 0.75); spikes(p, x + bw * 0.3, z + bd * 0.1, 0.85);
    if (OWN.buske2) {
      [[-0.05, 0.22, 1], [0.16, -0.2, 0.8], [-0.33, -0.22, 0.7]].forEach(([u, v, k]) => model(p, 'buske2', x + u * bw, 0.16, z + v * bd, u * 9).scale.setScalar(k));
      [[0.38, -0.25, 'blomma'], [-0.4, 0.28, 'blomma2'], [0.1, 0.3, 'blomma'], [0.3, 0.05, 'blomma2']].forEach(([u, v, n]) => model(p, n, x + u * bw, 0.16, z + v * bd, v * 7));
    } else {
    [[-0.05, 0.22, 0.2, '#5a8273'], [0.16, -0.2, 0.16, '#628a79'], [-0.33, -0.22, 0.14, '#6f927c']].forEach(([u, v, r, c]) => ball(p, r, mat(c, 0.5), x + u * bw, 0.16 + r * 0.7, z + v * bd));
    [[0.38, -0.25], [-0.4, 0.28], [0.1, 0.3]].forEach(([u, v]) => ball(p, 0.055, mat('#e7d3c4', 0.5), x + u * bw, 0.3, z + v * bd));
    }
  }
  // vitt spjälstaket mellan två punkter: stolpar, två reglar och tätt satta spjälor
  function fence(p, x0, z0, x1, z1) {
    const white = mat('#e6e6e3', 0.7), along = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = Math.hypot(x1 - x0, z1 - z0);
    const at = (k) => [x0 + (x1 - x0) * k, z0 + (z1 - z0) * k];
    const posts = Math.max(1, Math.round(len / 1.8));
    for (let i = 0; i <= posts; i++) { const [x, z] = at(i / posts); soft(p, 0.11, 1.05, 0.11, 0.03, white, x, 0, z); }
    [0.25, 0.78].forEach((y) => box(p, along ? len : 0.05, 0.07, along ? 0.05 : len, white, (x0 + x1) / 2, y, (z0 + z1) / 2));
    const n = Math.round(len / 0.16);
    for (let i = 1; i < n; i++) { const [x, z] = at(i / n); soft(p, 0.07, 0.9, 0.035, 0.015, white, x, 0.04, z); }
    contact(p, along ? len + 0.4 : 0.8, along ? 0.8 : len + 0.4, (x0 + x1) / 2, 0, (z0 + z1) / 2, 0.25);
  }
  function hedge(p, x0, z0, x1, z1, h, thick) {
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = along ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    soft(p, along ? len : thick, h, along ? thick : len, Math.min(0.2, thick / 2.5), mat('#5f8558', 0.6), (x0 + x1) / 2, 0, (z0 + z1) / 2);
    contact(p, along ? len + 0.6 : thick * 3, along ? thick * 3 : len + 0.6, (x0 + x1) / 2, 0, (z0 + z1) / 2, 0.35);
  }
  function bollard(p, x, z) {
    cyl(p, 0.05, 0.06, 0.55, mat('#2a2f38', 0.5, 0.6), x, 0, z);
    cyl(p, 0.07, 0.07, 0.1, glow('#ffd596', 1.2), x, 0.55, z, { cast: false });
    cyl(p, 0.1, 0.1, 0.03, mat('#2a2f38', 0.5, 0.6), x, 0.65, z);
    halo(p, 0.8, '#ffc477', x, 0.6, z, 0.55);
    spot(p, 2.2, 2.2, '#ffa63c', 0.3, x, 0.025, z, true);
  }
  function lounger(p, x, z, ry, y = 0) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
    if (model(g, 'solstol', 0, 0, 0)) { contact(p, 1.2, 2.2, x, y, z, 0.35); return; }
    const wood = mat('#b98c5f', 0.7), cloth = mat('#eef0ea', 0.9);
    [-0.27, 0.27].forEach((a) => [-0.65, 0.65].forEach((b) => box(g, 0.06, 0.22, 0.06, wood, a, 0, b)));
    soft(g, 0.66, 0.07, 1.55, 0.03, wood, 0, 0.2, 0);
    soft(g, 0.58, 0.1, 1.05, 0.05, cloth, 0, 0.27, 0.22);
    soft(g, 0.58, 0.1, 0.6, 0.05, cloth, 0, 0.42, -0.5, { rx: 0.65 });
    contact(p, 1.2, 2.0, x, y, z, 0.35);
  }

  function car(p, x, z, anim) {
    const g = new T.Group(); g.position.set(x, 0, z); p.add(g);
    const paint = memo('carpaint', () => new T.MeshStandardMaterial({ color: new T.Color('#c9d3df').convertSRGBToLinear(), roughness: 0.22, metalness: 0.55 }));
    const glass = mat('#33506b', 0.05, 0.85), dark = mat('#15181d', 0.7);
    const own = model(g, 'bil', 0, 0, 0);
    if (!own) {
    soft(g, 1.86, 0.55, 4.3, 0.26, paint, 0, 0.3, 0);
    soft(g, 1.9, 0.2, 4.1, 0.09, dark, 0, 0.27, 0);
    const cab = new T.BoxGeometry(1.7, 0.56, 2.3, 1, 1, 1), pos = cab.attributes.position;
    cab.userData.own = true;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { pos.setX(i, pos.getX(i) * 0.8); pos.setZ(i, pos.getZ(i) * 0.58 - 0.12); }
    cab.computeVertexNormals();
    mesh(g, cab, glass, 0, 1.1, -0.15);
    soft(g, 1.36, 0.09, 1.34, 0.045, paint, 0, 1.34, -0.27);
    }
    [-1, 1].forEach((s) => {
      if (!own) [-1.42, 1.38].forEach((w) => {
        cyl(g, 0.34, 0.34, 0.26, mat('#101216', 0.9), s * 0.83, 0.34 - 0.13, w, { rz: Math.PI / 2 });
        cyl(g, 0.2, 0.2, 0.28, mat('#b9c0c9', 0.3, 0.8), s * 0.84, 0.34 - 0.14, w, { rz: Math.PI / 2 }, 10);
      });
      if (!own) soft(g, 0.22, 0.12, 0.14, 0.05, paint, s * 0.98, 0.92, 0.72);
      if (!own) box(g, 0.42, 0.09, 0.04, glow('#fff4d8', 0.9), s * 0.58, 0.62, 2.15, { cast: false });
      if (!own) box(g, 0.45, 0.08, 0.04, glow('#ff3b30', 0.8), s * 0.58, 0.66, -2.15, { cast: false });
    });
    const LP = own && OWN.bil && OWN.bil.pts;
    if (LP) {
      (LP.fram || []).forEach(([lx, ly, lz]) => { ball(g, 0.05, glow('#fff4d8', 0.9), lx, ly, lz + 0.03, { cast: false }).scale.set(3, 0.6, 0.6); halo(g, 0.8, '#fff1cc', lx, ly, lz + 0.12, 0.35); });
      (LP.bak || []).forEach(([lx, ly, lz]) => { ball(g, 0.05, glow('#ff3b30', 0.8), lx, ly, lz - 0.03, { cast: false }).scale.set(3.4, 0.6, 0.6); halo(g, 0.7, '#ff4a3a', lx, ly, lz - 0.12, 0.3); });
    }
    contact(p, 3.0, 5.4, x, 0, z, 0.55);
    // laddstolpen och sladden till bilen
    const px = x + 1.55, pz = z - 1.2;
    const box3 = model(p, 'laddbox', px, 0, pz, -Math.PI / 2);
    if (!box3) {
    soft(p, 0.16, 1.25, 0.12, 0.04, mat('#2b313c', 0.4, 0.5), px, 0, pz);
    soft(p, 0.26, 0.42, 0.18, 0.07, mat('#e8ecf1', 0.35, 0.2), px, 0.86, pz);
    }
    const led = new T.MeshStandardMaterial({ color: 0x1a3a10, emissive: new T.Color('#83f52c').convertSRGBToLinear(), emissiveIntensity: 1.4 });
    if (box3) mesh(p, memo('ladring', () => new T.TorusGeometry(0.055, 0.012, 8, 32)), led, px - 0.142, 1.13, pz, { ry: Math.PI / 2, cast: false });
    else box(p, 0.02, 0.2, 0.1, led, px - 0.14, 0.98, pz, { cast: false });
    const h = halo(p, 0.9, '#7dff3a', px - 0.18, box3 ? 1.13 : 1.06, pz, 0.55);
    const curve = new T.CatmullRomCurve3([box3 ? [px - 0.02, 0.92, pz + 0.17] : [px - 0.1, 0.9, pz], [px - 0.3, 0.2, pz + 0.1], [px - 0.4, 0.06, pz - 0.4], [x + 1.02, 0.35, z - 1.75], [x + 0.93, 0.72, z - 1.75]].map((v) => new T.Vector3(...v)));
    const tube = new T.TubeGeometry(curve, 40, 0.028, 8, false); tube.userData.own = true;
    mesh(p, tube, mat('#12151a', 0.6), 0, 0, 0);
    const bead = halo(p, 0.3, '#9dff5c', px, 0.9, pz, 0.9);
    spot(p, 1.6, 1.6, '#6dff30', 0.22, px, 0.03, pz, true);
    anim.push((s) => { const k = 0.5 + 0.5 * Math.sin(s * 3); led.emissiveIntensity = 0.8 + k; h.scale.setScalar(0.6 + 0.4 * k); bead.position.copy(curve.getPoint((s * 0.45) % 1)); });
  }

  // utedelen till värmepumpen, med snurrande fläkt
  // ---- egna modeller från Blender (app/modeller.js), med inbakad skuggning ----
  const OWN = window.FTW3D || {};
  const ownBytes = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  function model(p, n, x, y, z, ry = 0, tint = null) {
    const d = OWN[n]; if (!d) return null;
    const material = memo('own:' + n + (tint || ''), () => {
      const img = new Image(), t = new T.Texture(img);
      t.encoding = T.sRGBEncoding; t.flipY = false; t.anisotropy = 4;
      img.onload = () => { t.needsUpdate = true; dirty = true; };
      img.src = d.tex;
      return new T.MeshStandardMaterial({ map: t, color: tint ? new T.Color(tint).convertSRGBToLinear() : 0xffffff, roughness: d.rough ?? 0.55, metalness: d.metal ?? 0 });
    });
    const geo = memo('owng:' + n, () => {
      const [pp, nn, uv, ix] = d.g, bx = d.box, g = new T.BufferGeometry();
      const qp = new Uint16Array(ownBytes(pp)), P = new Float32Array(qp.length);
      for (let i = 0; i < qp.length; i++) { const k = i % 3; P[i] = bx[k] + qp[i] / 65535 * (bx[k + 3] - bx[k]); }
      const qn = new Int8Array(ownBytes(nn)), Nn = Float32Array.from(qn, (v) => v / 127);
      const qu = new Uint16Array(ownBytes(uv)), U = Float32Array.from(qu, (v) => v / 65535);
      g.setAttribute('position', new T.BufferAttribute(P, 3));
      g.setAttribute('normal', new T.BufferAttribute(Nn, 3));
      g.setAttribute('uv', new T.BufferAttribute(U, 2));
      g.setIndex(new T.BufferAttribute(new Uint16Array(ownBytes(ix)), 1));
      return g;
    });
    const u = new T.Group(); u.position.set(x, y, z); u.rotation.y = ry; p.add(u);
    mesh(u, geo, material, 0, 0, 0);
    return u;
  }
  function pump(p, x, z, anim) {
    const own = model(p, 'varmepump', x, 0, z, Math.PI / 2);
    if (!own) soft(p, 0.34, 0.66, 0.92, 0.06, mat('#c6ccd5', 0.4, 0.2), x, 0.12, z);
    spot(p, 1.6, 2.0, '#4aa5c2', 0.18, x + 0.3, 0.03, z, true);
    if (!own) [-0.34, 0.34].forEach((o) => box(p, 0.3, 0.12, 0.08, mat('#333a44'), x, 0, z + o));
    if (!own) cyl(p, 0.26, 0.26, 0.02, mat('#222831', 0.6), x + 0.17, 0.45 - 0.01, z - 0.08, { rz: Math.PI / 2 });
    const fan = new T.Group(); fan.position.set(x + (own ? 0.205 : 0.19), 0.45, z - 0.08); fan.userData.live = true; p.add(fan);
    [0, 1, 2].forEach((i) => { const b = new T.Group(); b.rotation.x = i * 2.1; fan.add(b); box(b, 0.015, 0.2, 0.09, mat('#8b95a3', 0.4, 0.4), 0, 0.02, 0); });
    contact(p, 0.9, 1.4, x, 0, z, 0.45);
    anim.push((s) => { fan.rotation.x = s * 5; });
  }

  // ---- möbler ----
  // Varje rum möbleras i sina egna mått: z = -D/2 är ytterväggen med fönster,
  // z = D/2 väggen med dörren i mitten. s anger den sidovägg som saknar fönster,
  // dit de höga möblerna ställs. Allt står mot en vägg.
  const WOOD = () => mat('#6e4f3a', 0.6), WHITE = () => mat('#f1efe9', 0.55), DARK = () => mat('#2a2f38', 0.5, 0.3), CLOTH = (c) => mat(c, 0.97), CHROME = () => mat('#cfd6de', 0.15, 0.9);
  function plant(g, x, z, k = 1) {
    cyl(g, 0.13 * k, 0.09 * k, 0.24 * k, mat('#d9d2c5', 0.6), x, 0, z);
    ball(g, 0.17 * k, foliage(), x, 0.37 * k, z);
    contact(g, 0.5 * k, 0.5 * k, x, 0, z, 0.35);
  }
  function lamp(g, x, y, z, k = 1) {
    cyl(g, 0.07 * k, 0.09 * k, 0.03, DARK(), x, y, z);
    cyl(g, 0.012, 0.012, 0.28 * k, DARK(), x, y, z);
    cyl(g, 0.08 * k, 0.15 * k, 0.17 * k, glow('#ffd9a0', 0.85), x, y + 0.24 * k, z, { cast: false });
    halo(g, 0.7 * k, '#ffbc6a', x, y + 0.32 * k, z, 0.4);
  }
  function chair(g, x, z, ry, col) {
    const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c);
    [-0.17, 0.17].forEach((a) => [-0.17, 0.17].forEach((b) => cyl(c, 0.022, 0.016, 0.44, WOOD(), a, 0, b)));
    soft(c, 0.44, 0.07, 0.44, 0.03, CLOTH(col), 0, 0.43, 0);
    soft(c, 0.44, 0.42, 0.06, 0.03, CLOTH(col), 0, 0.55, 0.2);
  }
  // en egen koordinat för en möbel: ryggen vid z = 0 mot väggen, framsidan mot +z
  function against(g, room, wall, along = 0) {
    const u = new T.Group();
    if (wall === 'window') { u.position.set(along, 0, -room.D / 2 + room.mB); }
    else if (wall === 'door') { u.position.set(along, 0, room.D / 2 - room.mF); u.rotation.y = Math.PI; }
    else { u.position.set(wall * (room.W / 2 - (wall < 0 ? room.mL : room.mR)), 0, along); u.rotation.y = -wall * Math.PI / 2; }
    g.add(u);
    return u;
  }
  function floorLamp(g, x, z) {
    cyl(g, 0.15, 0.17, 0.03, DARK(), x, 0, z); cyl(g, 0.016, 0.016, 1.3, DARK(), x, 0, z);
    cyl(g, 0.13, 0.21, 0.26, glow('#ffdcaa', 0.8), x, 1.22, z, { cast: false });
    halo(g, 1.1, '#ffbd6c', x, 1.35, z, 0.35); spot(g, 1.6, 1.6, '#ffb255', 0.3, x, 0.025, z, true);
  }
  // Alla rum möbleras i husets egna riktningar: allt står längs vänstra väggen
  // (och vid behov den bakre), som är de bortre väggarna i grundläget. Golvet
  // framme till höger lämnas fritt för temperaturen.
  // room: W, D, mL, mB, mF (marginaler till väggarna), door = dörr i bakre väggen
  const span = (room) => ({ len: room.D - room.mB - room.mF - 0.04, mid: (room.mB - room.mF) / 2 });
  const leftWall = (g, room) => against(g, room, -1, span(room).mid); // egen +x pekar bakåt
  const FURNITURE = {
    vardagsrum(g, room) {
      const { W, D, mL, mB } = room, L = span(room).len;
      const sofa = leftWall(g, room), len = Math.min(2.1, L - 0.7), col = '#41536e';
      sheet(sofa, len + 0.3, Math.min(1.5, W - 1.0), mat('#d8cdbd', 1), 0, 0.012, 0.95);
      soft(sofa, len, 0.28, 0.82, 0.1, CLOTH(col), 0, 0.1, 0.42);
      soft(sofa, len, 0.5, 0.22, 0.1, CLOTH(col), 0, 0.28, 0.12);
      [-1, 1].forEach((k) => soft(sofa, 0.22, 0.42, 0.82, 0.1, CLOTH(col), k * (len / 2), 0.14, 0.42));
      [-1, 1].forEach((k) => soft(sofa, len / 2 - 0.14, 0.17, 0.6, 0.08, CLOTH('#4e627f'), k * (len / 4 - 0.01), 0.34, 0.5));
      contact(sofa, len + 0.7, 1.3, 0, 0, 0.45, 0.45);
      if (W > 2.8) { soft(sofa, 0.9, 0.05, 0.45, 0.025, WOOD(), 0, 0.34, 1.25); [-0.37, 0.37].forEach((x) => [-0.16, 0.16].forEach((z) => cyl(sofa, 0.022, 0.022, 0.34, DARK(), x, 0, 1.25 + z))); }
      floorLamp(g, -W / 2 + mL + 0.2, -D / 2 + mB + 0.2);
      // tv-bänken bara mot en bakre vägg utan dörr
      if (!room.door && W > 3.6) {
        const tv = against(g, room, 'window', -W / 2 + mL + 2.15);
        soft(tv, 1.6, 0.38, 0.4, 0.03, WOOD(), 0, 0.04, 0.2);
        box(tv, 1.25, 0.7, 0.05, DARK(), 0, 0.5, 0.1);
        const screen = new T.MeshStandardMaterial({ color: 0x0a1020, emissive: new T.Color('#4a7fc9').convertSRGBToLinear(), emissiveIntensity: 0.8, roughness: 0.2 });
        screen.userData.own = true;
        box(tv, 1.17, 0.62, 0.015, screen, 0, 0.54, 0.135, { cast: false });
        this.anim.push((t) => { screen.emissiveIntensity = 0.65 + 0.2 * Math.sin(t * 1.7) + 0.1 * Math.sin(t * 5.3); });
        contact(tv, 2.0, 0.9, 0, 0, 0.25, 0.35);
      }
    },
    kok(g, room) {
      const { W, D, mL, mB } = room, L = span(room).len, front = mat('#33505a', 0.5), top = mat('#d9c9ae', 0.35);
      const k = leftWall(g, room), run = L - 0.7, cx = -0.35;
      box(k, run, 0.84, 0.6, front, cx, 0, 0.3); box(k, run, 0.05, 0.64, top, cx, 0.84, 0.32);
      for (let x = -run / 2 + 0.3; x < run / 2 - 0.1; x += 0.55) box(k, 0.2, 0.025, 0.02, CHROME(), cx + x, 0.66, 0.61, { cast: false });
      box(k, 0.5, 0.02, 0.38, mat('#aeb7c2', 0.2, 0.85), cx + run / 4, 0.885, 0.32);
      cyl(k, 0.018, 0.018, 0.2, CHROME(), cx + run / 4, 0.89, 0.1); box(k, 0.03, 0.03, 0.18, CHROME(), cx + run / 4, 1.07, 0.18);
      box(k, 0.55, 0.015, 0.42, mat('#101216', 0.12, 0.5), cx - run / 4, 0.89, 0.32);
      [-0.13, 0.13].forEach((x) => cyl(k, 0.085, 0.085, 0.006, glow('#ff7a3a', 0.35), cx - run / 4 + x, 0.905, 0.34, { cast: false }));
      soft(k, 0.66, 1.55, 0.64, 0.05, mat('#c3cad3', 0.25, 0.7), L / 2 - 0.33, 0, 0.32); box(k, 0.025, 0.55, 0.03, DARK(), L / 2 - 0.55, 0.75, 0.66);
      contact(k, L + 0.4, 1.2, 0, 0, 0.35, 0.4);
      // matbordet: mot bakre väggen, eller mitt i rummet när dörren sitter där
      const x = room.door ? 0.15 : -W / 2 + mL + 1.65, z = room.door ? -0.25 : -D / 2 + mB + 0.38, long = Math.min(1.2, W - 1.3);
      soft(g, long, 0.05, 0.7, 0.025, WOOD(), x, 0.72, z);
      [-1, 1].forEach((a) => [-0.28, 0.28].forEach((b) => cyl(g, 0.032, 0.026, 0.72, WOOD(), x + a * (long / 2 - 0.08), 0, z + b)));
      [-0.28, 0.28].forEach((a) => chair(g, x + a, z + 0.55, 0, '#d7d2c8'));
      spot(g, 1.6, 1.3, '#ffbb66', 0.2, x, 0.8, z, true);
      contact(g, long + 0.4, 1.1, x, 0, z + 0.1, 0.35);
    },
    sovrum(g, room) {
      const { W } = room, L = span(room).len, lang = Math.min(2.0, W - 0.6), bred = Math.min(1.4, L - 1.4);
      const u = leftWall(g, room), bx = L / 2 - 0.46 - bred / 2; // nattduksbordet närmast bakre väggen
      sheet(u, bred + 0.5, lang * 0.7, mat('#cfc4d8', 1), bx, 0.012, lang * 0.75);
      soft(u, bred + 0.1, 0.28, lang, 0.05, WOOD(), bx, 0.05, lang / 2 + 0.04);
      soft(u, bred, 0.2, lang - 0.1, 0.09, WHITE(), bx, 0.3, lang / 2 + 0.04);
      soft(u, bred + 0.07, 0.15, lang * 0.62, 0.07, CLOTH('#6d7fb0'), bx, 0.43, lang * 0.69);
      [-1, 1].forEach((k) => soft(u, bred / 2 - 0.12, 0.15, 0.34, 0.07, CLOTH('#fbfaf6'), bx + k * bred / 4, 0.49, 0.3, { rx: 0.18 }));
      soft(u, bred + 0.16, 0.8, 0.09, 0.04, CLOTH('#4a4358'), bx, 0.08, 0.05);
      contact(u, bred + 0.6, lang + 0.5, bx, 0, lang / 2, 0.45);
      soft(u, 0.4, 0.42, 0.38, 0.03, WOOD(), L / 2 - 0.22, 0, 0.21); lamp(u, L / 2 - 0.22, 0.42, 0.21, 0.8);
      const dx = bx - bred / 2 - 0.52;
      soft(u, 0.8, 0.7, 0.46, 0.025, WHITE(), dx, 0.02, 0.23);
      [0.2, 0.46].forEach((y) => box(u, 0.28, 0.025, 0.025, DARK(), dx, y, 0.47, { cast: false }));
      contact(u, 1.2, 0.9, dx, 0, 0.25, 0.35);
    },
    badrum(g, room) {
      const L = span(room).len, u = leftWall(g, room), tub = Math.min(1.55, L - 1.4);
      const bx = L / 2 - tub / 2;
      soft(u, tub, 0.55, 0.74, 0.2, WHITE(), bx, 0.02, 0.38);
      soft(u, tub - 0.2, 0.02, 0.54, 0.008, mat('#9cc9d4', 0.08, 0.1), bx, 0.575, 0.38, { cast: false });
      cyl(u, 0.02, 0.02, 0.2, CHROME(), bx + tub / 2 - 0.12, 0.54, 0.1);
      contact(u, tub + 0.4, 1.1, bx, 0, 0.4, 0.4);
      // duschhandtag och glasvägg vid badkaret
      cyl(u, 0.015, 0.015, 1.1, CHROME(), bx - tub / 2 + 0.2, 0.6, 0.05); cyl(u, 0.07, 0.07, 0.025, CHROME(), bx - tub / 2 + 0.2, 1.72, 0.12);
      box(u, tub - 0.5, 1.35, 0.015, mat('#bcd8ea', 0.05, 0.2, { transparent: true, opacity: 0.22 }), bx + 0.15, 0.55, 0.76, { cast: false });
      const wx = bx - tub / 2 - 0.32;
      soft(u, 0.44, 0.45, 0.18, 0.05, WHITE(), wx, 0.34, 0.1);
      soft(u, 0.38, 0.4, 0.5, 0.14, WHITE(), wx, 0, 0.42); cyl(u, 0.19, 0.19, 0.035, mat('#e4e7ea', 0.3), wx, 0.4, 0.45);
      const vx = -L / 2 + 0.42;
      soft(u, 0.8, 0.4, 0.46, 0.03, WOOD(), vx, 0.4, 0.23); soft(u, 0.84, 0.06, 0.5, 0.025, WHITE(), vx, 0.8, 0.25);
      cyl(u, 0.17, 0.12, 0.09, WHITE(), vx, 0.86, 0.25); cyl(u, 0.014, 0.014, 0.18, CHROME(), vx, 0.86, 0.05);
      box(u, 0.66, 0.55, 0.025, mat('#bcd8ea', 0.05, 0.9), vx, 1.05, 0.02);
      sheet(u, 0.8, 0.5, mat('#d6d0c6', 1), bx, 0.015, 1.05);
    },
    tvattstuga(g, room) {
      const L = span(room).len, u = leftWall(g, room), mx = L / 2 - 0.75;
      [-0.36, 0.36].forEach((x, i) => {
        soft(u, 0.66, 0.84, 0.6, 0.05, mat(i ? '#d6dce3' : '#f4f6f8', 0.35, 0.2), mx + x, 0, 0.3);
        mesh(u, memo('torus', () => new T.TorusGeometry(0.2, 0.035, 10, 24)), mat('#8f9aa8', 0.2, 0.9), mx + x, 0.41, 0.61);
        mesh(u, memo('drum', () => new T.CircleGeometry(0.18, 24)), mat('#33506b', 0.08, 0.7), mx + x, 0.41, 0.615, { cast: false });
        box(u, 0.3, 0.06, 0.015, glow(i ? '#ffb04a' : '#6fe0ff', 0.7), mx + x + 0.08, 0.7, 0.605, { cast: false });
      });
      box(u, 1.5, 0.05, 0.65, WOOD(), mx, 0.86, 0.32);
      contact(u, 1.9, 1.1, mx, 0, 0.35, 0.4);
      const sx = -L / 2 + 0.55;
      soft(u, 1.05, 0.82, 0.52, 0.03, WHITE(), sx, 0, 0.26); box(u, 1.09, 0.045, 0.56, mat('#d9c9ae', 0.35), sx, 0.82, 0.28);
      box(u, 0.45, 0.02, 0.34, mat('#aeb7c2', 0.2, 0.85), sx, 0.86, 0.28); cyl(u, 0.015, 0.015, 0.2, CHROME(), sx, 0.86, 0.07);
      contact(u, 1.4, 0.9, sx, 0, 0.3, 0.35);
    },
    kontor(g, room) {
      const L = span(room).len, u = leftWall(g, room), wide = Math.min(1.5, L - 1.4), dx = L / 2 - wide / 2;
      soft(u, wide, 0.05, 0.68, 0.022, WOOD(), dx, 0.72, 0.34);
      [-1, 1].forEach((k) => box(u, 0.05, 0.72, 0.6, DARK(), dx + k * (wide / 2 - 0.06), 0, 0.34));
      box(u, 0.2, 0.025, 0.14, DARK(), dx, 0.77, 0.14); box(u, 0.035, 0.18, 0.03, DARK(), dx, 0.78, 0.12); box(u, 0.74, 0.42, 0.035, DARK(), dx, 0.92, 0.12);
      box(u, 0.68, 0.36, 0.012, glow('#6fb7ff', 0.85), dx, 0.95, 0.143, { cast: false });
      box(u, 0.42, 0.02, 0.15, mat('#d8dde4', 0.4, 0.4), dx, 0.77, 0.45);
      cyl(u, 0.24, 0.26, 0.035, DARK(), dx, 0.04, 0.95); cyl(u, 0.032, 0.032, 0.38, DARK(), dx, 0.06, 0.95);
      soft(u, 0.48, 0.09, 0.46, 0.045, CLOTH('#2f3a4a'), dx, 0.44, 0.95); soft(u, 0.46, 0.48, 0.08, 0.04, CLOTH('#2f3a4a'), dx, 0.6, 1.18, { rx: 0.12 });
      contact(u, wide + 0.4, 1.6, dx, 0, 0.55, 0.35);
      const sx = -L / 2 + 0.6;
      soft(u, 1.1, 0.6, 0.42, 0.025, WHITE(), sx, 0.02, 0.21);
      lamp(u, sx, 0.62, 0.21, 0.8);
      contact(u, 1.4, 0.8, sx, 0, 0.25, 0.35);
    }
  };

  // ---- KayKit-möbler (KayKit : Furniture Bits av Kay Lousberg, CC0) ----
  // Modellerna ligger i app/kaykit.js och delar en enda textur. Saknas filen
  // används de egna möblerna ovan.
  const KK = window.KAYKIT;
  if (KK) {
    const tex = (() => {
      const img = new Image(), t = new T.Texture(img);
      t.encoding = T.sRGBEncoding; t.flipY = false; t.generateMipmaps = false; t.minFilter = T.LinearFilter;
      img.onload = () => { t.needsUpdate = true; dirty = true; };
      img.src = KK.tex;
      return t;
    })();
    const kkMat = () => memo('kk:mat', () => { const m = new T.MeshStandardMaterial({ map: tex, color: new T.Color('#e4dccd'), roughness: 0.85 }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 0.1) * vec3(0.93, 0.92, 0.9);'); }; return m; });
    const bytes = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
    const kkGeo = (n) => memo('kk:' + n, () => {
      const [p, nn, uv, ix] = KK.m[n], g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(bytes(p)), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array(bytes(nn)), 3));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(bytes(uv)), 2));
      g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(ix)), 1));
      g.computeBoundingBox();
      return g;
    });
    // size: bredd (lika skala åt alla håll) eller [bredd, höjd, djup] i meter.
    // Ryggen hamnar vid z = 0 och framsidan mot +z; center: true ställer mitten i (x, z).
    const kk = (p, n, size, x, y, z, opt = {}) => {
      const geo = kkGeo(n), b = geo.boundingBox, sx0 = b.max.x - b.min.x, sy0 = b.max.y - b.min.y, sz0 = b.max.z - b.min.z;
      const s = Array.isArray(size) ? [size[0] / sx0, size[1] / sy0, size[2] / sz0] : [size / sx0, size / sx0, size / sx0];
      const u = new T.Group(); u.position.set(x, y, z); if (opt.ry) u.rotation.y = opt.ry; p.add(u);
      const m = mesh(u, geo, kkMat(), -(b.min.x + b.max.x) / 2 * s[0], -b.min.y * s[1], opt.center ? -(b.min.z + b.max.z) / 2 * s[2] : -b.min.z * s[2], { cast: opt.cast });
      m.scale.set(s[0], s[1], s[2]);
      return u;
    };
    const tableLight = (p, x, y, z) => halo(p, 0.6, '#ffbc6a', x, y, z, 0.4);
    // varmbonad nordisk möblering efter referensen: mörk valnöt, ljus sten, grå textil, växter och lampor
    const WAL = () => mat('#5a4030', 0.55), STONE = () => mat('#d9d4ca', 0.35), WOOL = (c) => mat(c, 1);
    const lampPool = (p, x, y, z, k = 1) => { halo(p, 0.9 * k, '#ffbd6c', x, y, z, 0.32); spot(p, 1.4 * k, 1.4 * k, '#ffb255', 0.18, x, 0.025, z, true); };
    const pendant = (p, x, y, z) => { cyl(p, 0.004, 0.004, 0.32, DARK(), x, y, z); cyl(p, 0.07, 0.045, 0.08, DARK(), x, y - 0.06, z); ball(p, 0.03, glow('#ffd59a', 1.6), x, y - 0.06, z, { cast: false }); halo(p, 0.55, '#ffcf8a', x, y - 0.1, z, 0.35); };
    // rummets egna mått: ytterväggen (med fönstret mitt på) och dörrväggen (dörren mitt på), z' räknas inåt från ytterväggen
    const frame = (room) => { const ext = room.door ? 1 : -1, mE = room.door ? room.mF : room.mB, mD = room.door ? room.mB : room.mF;
      return { ext, z: (q) => ext * (room.D / 2 - mE - q), depth: room.D - mE - mD, xl: -room.W / 2 + room.mL, xr: room.W / 2 - room.mR, inward: room.door ? Math.PI : 0 }; };
    // en grupp mot en vägg: egen x längs väggen, egen +z ut i rummet
    const at = (p, x, z, ry) => { const u = new T.Group(); u.position.set(x, 0, z); u.rotation.y = ry; p.add(u); return u; };
    FURNITURE.vardagsrum = function (g, room) {
      const f = frame(room), zc = f.z(f.depth / 2), sofaL = Math.min(2.3, f.depth - 0.9);
      // TV:n mot den kortvägg som är innervägg (gavelväggen har fönster); d = riktningen in i rummet från TV-väggen
      const tvLeft = !(room.mL > 0.1 && room.mR < 0.1), d = tvLeft ? 1 : -1, A = tvLeft ? f.xl : f.xr, B = tvLeft ? f.xr : f.xl, X = (o) => A + d * o, len = Math.abs(B - A);
      const tv = at(g, A, zc, d * Math.PI / 2);
      kk(tv, 'cabinet_medium', [1.7, 0.45, 0.42], 0, 0, 0);
      box(tv, 1.3, 0.72, 0.05, DARK(), 0, 0.5, 0.06);
      const screen = new T.MeshStandardMaterial({ color: 0x0a1020, emissive: new T.Color('#4a7fc9').convertSRGBToLinear(), emissiveIntensity: 0.8, roughness: 0.2 });
      screen.userData.own = true;
      box(tv, 1.22, 0.64, 0.015, screen, 0, 0.54, 0.09, { cast: false });
      this.anim.push((t) => { screen.emissiveIntensity = 0.65 + 0.2 * Math.sin(t * 1.7) + 0.1 * Math.sin(t * 5.3); });
      kk(tv, 'cactus_medium_A', 0.3, 0.7, 0.45, 0.2, { center: true });
      contact(tv, 2.0, 0.9, 0, 0, 0.25, 0.35);
      // soffan mittemot, matta och soffbord emellan
      const so = Math.min(3.3, len - 1.0), sofa = at(g, X(so), zc, -d * Math.PI / 2);
      kk(sofa, 'couch_pillows', [sofaL, 0.82, 0.9], 0, 0, 0);
      kk(sofa, 'pillow_A', 0.34, -sofaL / 2 + 0.35, 0.42, 0.32, { center: true, ry: 0.3 });
      contact(sofa, sofaL + 0.6, 1.3, 0, 0, 0.45, 0.45);
      const to = (0.45 + so - 0.9) / 2;
      sheet(g, so - 0.7, Math.min(2.6, f.depth - 0.6), WOOL('#837a70'), X(to + 0.2), 0.006, zc);
      kk(g, 'table_low', [0.6, 0.38, 1.0], X(to + 0.15), 0, zc, { center: true }); kk(g, 'book_set', 0.22, X(to + 0.15), 0.38, zc + 0.2, { center: true });
      const ez = zc - f.ext * (sofaL / 2 + 0.3);
      kk(g, 'table_small', [0.42, 0.5, 0.42], X(so - 0.45), 0, ez, { center: true });
      kk(g, 'lamp_table', [0.24, 0.32, 0.24], X(so - 0.45), 0.5, ez, { center: true }); lampPool(g, X(so - 0.45), 0.75, ez, 0.8);
      const lz = f.z(0.3);
      kk(g, 'lamp_standing', [0.42, 1.45, 0.42], X(so + 0.3), 0, lz, { center: true });
      halo(g, 1.1, '#ffbd6c', X(so + 0.3), 1.3, lz, 0.35); spot(g, 1.6, 1.6, '#ffb255', 0.26, X(so + 0.3), 0.025, lz, true);
      plant(g, X(0.35), f.z(0.35), 1.3);
      // bortom soffan: bokhylla mot väggen, läshörna och låg bänk under fönstret
      if (len - so > 1.6) {
        const sh = at(g, B, zc, -d * Math.PI / 2);
        kk(sh, 'shelf_B_large_decorated', [1.2, 1.0, 0.36], 0, 0, 0);
        kk(sh, 'pictureframe_large_A', [0.8, 0.45, 0.04], 0, 0.98, 0.0);
        // två fåtöljer med ett bord emellan, vända mot TV:n och lite vinklade inåt
        const rx = B - d * 0.95;
        sheet(g, 1.5, 2.3, WOOL('#6f675e'), rx, 0.006, zc);
        [-1, 1].forEach((k) => { const cz = zc + k * 0.62; kk(g, 'armchair_pillows', [0.76, 0.85, 0.76], rx, 0, cz, { center: true, ry: -d * Math.PI / 2 - k * d * 0.3 }); contact(g, 1, 1, rx, 0, cz, 0.35); });
        kk(g, 'table_small', [0.42, 0.48, 0.42], rx + d * 0.05, 0, zc, { center: true }); kk(g, 'book_set', 0.2, rx + d * 0.05, 0.48, zc, { center: true });
        if (len - 1.6 - (so + 0.5) > 1.2) { const sb = at(g, X((so + 0.5 + len - 1.6) / 2), f.z(0), f.inward); kk(sb, 'cabinet_medium', [1.4, 0.5, 0.42], 0, 0, 0); kk(sb, 'cactus_small_A', 0.2, 0.45, 0.5, 0.2, { center: true }); kk(sb, 'pictureframe_standing_A', 0.18, -0.35, 0.5, 0.15, { center: true }); contact(sb, 1.7, 0.8, 0, 0, 0.25, 0.35); }
        plant(g, B - d * 0.35, f.z(0.35), 1.2);
      } else plant(g, B - d * 0.35, f.z(f.depth - 0.35), 1.2);
    };
    FURNITURE.kok = function (g, room) {
      const { W, D, mL, mR, mB, mF } = room, L = span(room).len, front = WAL(), top = STONE();
      // köksbänken längs väggen: valnötsluckor och ljus stenskiva
      const k = leftWall(g, room), run = L - 0.7, cx = -0.35;
      box(k, run, 0.84, 0.6, front, cx, 0, 0.3); box(k, run, 0.05, 0.64, top, cx, 0.84, 0.32);
      for (let x = -run / 2 + 0.3; x < run / 2 - 0.1; x += 0.55) box(k, 0.2, 0.02, 0.02, DARK(), cx + x, 0.7, 0.61, { cast: false });
      box(k, 0.5, 0.02, 0.38, mat('#aeb7c2', 0.2, 0.85), cx + run / 4, 0.885, 0.32);
      cyl(k, 0.018, 0.018, 0.2, DARK(), cx + run / 4, 0.89, 0.1); box(k, 0.03, 0.03, 0.18, DARK(), cx + run / 4, 1.07, 0.18);
      box(k, 0.55, 0.015, 0.42, mat('#101216', 0.12, 0.5), cx - run / 4, 0.89, 0.32);
      [-0.13, 0.13].forEach((x) => cyl(k, 0.085, 0.085, 0.006, glow('#ff7a3a', 0.35), cx - run / 4 + x, 0.905, 0.34, { cast: false }));
      soft(k, 0.66, 1.55, 0.64, 0.05, WAL(), L / 2 - 0.33, 0, 0.32); box(k, 0.02, 0.5, 0.02, DARK(), L / 2 - 0.55, 0.75, 0.66);
      kk(k, 'cactus_small_A', 0.16, cx - run / 2 + 0.25, 0.89, 0.25, { center: true });
      contact(k, L + 0.4, 1.2, 0, 0, 0.35, 0.4);
      // köksön mitt i rummet, parallell med bänken, med barstolar och pendellampor
      const bankX = -W / 2 + mL + 0.66, il = Math.max(1.2, Math.min(2.3, D - mB - mF - 2.45)), ix = bankX + 1.0 + 0.58, iz = -D / 2 + mB + 0.5 + il / 2;
      box(g, 1.15, 0.86, il, front, ix, 0, iz); box(g, 1.25, 0.05, il + 0.1, top, ix, 0.86, iz);
      contact(g, 1.7, il + 0.5, ix, 0, iz, 0.4);
      for (let q = 0; q < 3; q++) { const zz = iz - il / 2 + il * (q + 0.5) / 3; kk(g, 'chair_stool_wood', [0.34, 0.66, 0.34], ix + 0.82, 0, zz, { center: true, ry: -Math.PI / 2 }); pendant(g, ix, 1.32, zz); }
      spot(g, 1.4, il + 0.6, '#ffc27a', 0.16, ix, 0.9, iz, true);
      // matbordet i den andra halvan, med stolar på båda sidor
      const tl = Math.min(1.4, W - 1.6), tx = W / 2 - mR - tl / 2 - 0.3, tz = Math.min(D / 2 - mF - 0.85, iz + il / 2 + 1.2);
      sheet(g, tl + 0.9, 1.6, WOOL('#7a7268'), tx, 0.006, tz);
      kk(g, 'table_medium_long', [tl, 0.74, 0.78], tx, 0, tz, { center: true });
      [-1, 1].forEach((sd) => [-0.32, 0.32].forEach((a) => kk(g, 'chair_B_wood', [0.42, 0.86, 0.44], tx + a * tl / 0.9 * 0.6, 0, tz + sd * 0.6, { center: true, ry: sd > 0 ? Math.PI : 0 })));
      kk(g, 'cactus_small_A', 0.18, tx, 0.74, tz, { center: true });
      pendant(g, tx, 1.32, tz);
      contact(g, tl + 0.5, 1.4, tx, 0, tz, 0.35);
    };
    FURNITURE.sovrum = function (g, room) {
      const f = frame(room), zc = f.z(f.depth / 2), bred = Math.min(1.6, f.depth - 1.5), lang = Math.min(2.0, f.xr - f.xl - 1.0);
      // sängen med gaveln mot vänstra väggen, mitt i rummet, med sängbord och lampa på båda sidor
      const bed = at(g, f.xl, zc, Math.PI / 2);
      sheet(bed, bred + 1.0, lang * 0.7, WOOL('#8b8278'), 0, 0.012, lang * 0.62);
      kk(bed, bred > 1.1 ? 'bed_double_A' : 'bed_single_A', [bred + 0.1, 0.85, lang], 0, 0, 0.02);
      kk(bed, 'pillow_B', 0.36, -bred / 4, 0.5, 0.32, { center: true });
      kk(bed, 'pictureframe_medium', [0.8, 0.45, 0.04], 0, 0.84, 0.0);
      contact(bed, bred + 0.6, lang + 0.5, 0, 0, lang / 2, 0.45);
      [-1, 1].forEach((k) => { const nx = k * (bred / 2 + 0.3); kk(bed, 'cabinet_small_decorated', [0.4, 0.45, 0.38], nx, 0, 0.02); kk(bed, 'lamp_table', [0.24, 0.3, 0.24], nx, 0.45, 0.21, { center: true }); tableLight(bed, nx, 0.7, 0.21); });
      // byrå under fönstret, garderob mot högra väggen, fåtölj och växt i hörnen
      const dr = at(g, f.xl + lang + 0.2 > 0.5 ? Math.min(f.xr - 0.6, f.xl + lang + 0.7) : 0.5, f.z(0), f.inward);
      kk(dr, 'cabinet_medium', [0.9, 0.62, 0.44], 0, 0, 0); kk(dr, 'pictureframe_standing_A', 0.18, 0.2, 0.62, 0.12, { center: true });
      contact(dr, 1.2, 0.9, 0, 0, 0.25, 0.35);
      if (f.xr - (f.xl + lang) > 1.0) { const wr = at(g, f.xr, f.z(f.depth - 0.75), -Math.PI / 2); kk(wr, 'cabinet_medium_decorated', [1.0, 0.98, 0.5], 0, 0, 0); contact(wr, 1.2, 0.8, 0, 0, 0.25, 0.35); }
      kk(g, 'armchair_pillows', [0.72, 0.8, 0.72], f.xr - 0.5, 0, f.z(0.75), { center: true, ry: f.inward + Math.PI / 4 * f.ext });
      plant(g, f.xl + 0.3, f.z(f.depth - 0.3), 1.2);
    };
    FURNITURE.kontor = function (g, room) {
      const f = frame(room), zc = f.z(f.depth / 2), wide = Math.min(1.5, f.xr - f.xl - 1.6);
      // skrivbordet under fönstret, stol framför, bokhylla mot väggen och läsfåtölj i hörnet
      const d = at(g, 0, f.z(0), f.inward);
      sheet(d, wide + 0.6, 1.5, WOOL('#7a7268'), 0, 0.006, 0.8);
      kk(d, 'table_medium', [wide, 0.74, 0.68], 0, 0, 0.02);
      box(d, 0.2, 0.025, 0.14, DARK(), 0, 0.76, 0.14); box(d, 0.035, 0.18, 0.03, DARK(), 0, 0.77, 0.12); box(d, 0.74, 0.42, 0.035, DARK(), 0, 0.91, 0.12);
      box(d, 0.68, 0.36, 0.012, glow('#6fb7ff', 0.85), 0, 0.94, 0.143, { cast: false });
      box(d, 0.42, 0.02, 0.15, mat('#d8dde4', 0.4, 0.4), 0, 0.76, 0.45);
      kk(d, 'lamp_table', [0.22, 0.3, 0.22], wide / 2 - 0.18, 0.74, 0.2, { center: true }); tableLight(d, wide / 2 - 0.18, 0.98, 0.2);
      kk(d, 'chair_C', [0.5, 0.95, 0.52], 0, 0, 0.95, { center: true, ry: Math.PI });
      contact(d, wide + 0.4, 1.6, 0, 0, 0.55, 0.35);
      const sh = at(g, f.xl, zc, Math.PI / 2);
      kk(sh, 'shelf_B_large_decorated', [1.2, 1.0, 0.36], 0, 0, 0); contact(sh, 1.4, 0.8, 0, 0, 0.25, 0.35);
      const ax = f.xr - 0.5, az = f.z(f.depth - 0.6);
      kk(g, 'armchair_pillows', [0.72, 0.8, 0.72], ax, 0, az, { center: true, ry: f.inward + Math.PI + Math.PI / 4 * f.ext });
      kk(g, 'lamp_standing', [0.36, 1.35, 0.36], ax + 0.15, 0, f.z(f.depth - 0.15) , { center: true }); halo(g, 0.9, '#ffbd6c', ax + 0.15, 1.2, f.z(f.depth - 0.15), 0.3);
      plant(g, f.xr - 0.3, f.z(0.3), 1.2);
    };
    // badrum och tvättstuga: en växt och en matta gör dem mindre kala
    const bad0 = FURNITURE.badrum, tvatt0 = FURNITURE.tvattstuga;
    FURNITURE.badrum = function (g, room) {
      bad0.call(this, g, room);
      const f = frame(room), glass = mat('#bcd8ea', 0.05, 0.2, { transparent: true, opacity: 0.22 });
      // duschhörna med glasväggar i hörnet mot dörrväggen
      const sx = f.xr - 0.5, sz = f.z(f.depth - 0.5);
      box(g, 0.95, 0.04, 0.95, mat('#d8d3ca', 0.3), sx, 0, sz);
      box(g, 0.95, 1.35, 0.015, glass, sx, 0.04, sz + f.ext * 0.47, { cast: false });
      box(g, 0.015, 1.35, 0.95, glass, sx - 0.47, 0.04, sz, { cast: false });
      cyl(g, 0.014, 0.014, 1.2, CHROME(), f.xr - 0.06, 0.4, sz); cyl(g, 0.08, 0.08, 0.02, CHROME(), f.xr - 0.15, 1.6, sz);
      // högt skåp och tvättkorg mot högra väggen, växt och badrumsmatta
      const sk = at(g, f.xr, f.z(0.55), -Math.PI / 2);
      kk(sk, 'cabinet_medium', [0.6, 0.95, 0.38], 0, 0, 0); contact(sk, 0.8, 0.6, 0, 0, 0.2, 0.35);
      cyl(g, 0.16, 0.14, 0.42, mat('#8a7a66', 0.9), f.xr - 0.3, 0, f.z(1.15));
      sheet(g, 0.9, 0.6, WOOL('#cfc8bc'), (f.xl + f.xr) / 2 + 0.15, 0.008, f.z(f.depth / 2));
      plant(g, f.xr - 0.28, f.z(0.25), 0.9);
    };
    FURNITURE.tvattstuga = function (g, room) { tvatt0.call(this, g, room); plant(g, room.W / 2 - (room.mR || 0.1) - 0.25, room.D / 2 - room.mF - 0.25, 0.9); };
  }

  // ---- fönster och dörrar ----
  // g är en väggs egna koordinater: x längs väggen, y uppåt, z ut ur väggen
  // skuggan som en djup nisch kastar: remsor längs överkanten och ena sidan
  const nicheShade = () => memo('niche', () => new T.MeshBasicMaterial({ color: 0x0a0f1c, transparent: true, opacity: 0.38, depthWrite: false }));
  const strip = (g, w, h, x, y, z) => mesh(g, memo(`ns:${w.toFixed(2)},${h.toFixed(2)}`, () => new T.PlaneGeometry(w, h)), nicheShade(), x, y, z, { cast: false, receive: false });
  // På en vägg som samlar hål (g.userData.holes) sitter fönstret insjunket i väggen,
  // annars (takkupor, gavlar, grunden) ligger det utanpå med smal omfattning.
  const REVEAL = 0.15;
  function windowAt(g, u, y, w, h, style, cols, rows) {
    const holes = g.userData.holes, frame = mat(style.trim, 0.55), t = style.slim ? 0.05 : 0.08;
    const z = holes ? -REVEAL : 0; // glasets plan
    if (holes) holes.push([u, y, w, h]);
    const pane = memo('pane' + style.warm + COOL, () => { const m = new T.MeshStandardMaterial({ map: TEX.window(style.warm), emissiveMap: TEX.window(style.warm), emissive: 0xffffff, emissiveIntensity: style.warm ? 1.15 : 0.18, roughness: 0.12, metalness: 0.3 }); return m; });
    mesh(g, memo(`wp:${w.toFixed(2)},${h.toFixed(2)}`, () => new T.PlaneGeometry(w, h)), pane, u, y + h / 2, z + 0.012, { cast: false });
    // bågen runt glaset; i en nisch ligger den innanför hålet
    const inset = holes ? -t / 2 : t / 2, depth = holes ? 0.04 : 0.07;
    [y - (holes ? 0 : t), y + h - (holes ? t : 0)].forEach((yy) => box(g, w + (holes ? 0 : t * 2), t, depth, frame, u, yy, z + depth / 2));
    [-1, 1].forEach((s) => box(g, t, h, depth, frame, u + s * (w / 2 + inset), y, z + depth / 2));
    for (let i = 1; i < cols; i++) box(g, 0.045, h, 0.025, frame, u - w / 2 + w * i / cols, y, z + 0.025, { cast: false });
    for (let i = 1; i < rows; i++) box(g, w, 0.035, 0.023, frame, u, y + h * i / rows - 0.017, z + 0.024, { cast: false });
    if (holes) {
      strip(g, w, 0.13, u, y + h - 0.065, z + 0.056); strip(g, 0.09, h - 0.13, u - w / 2 + 0.045, y + (h - 0.13) / 2, z + 0.056);
      box(g, w + 0.08, 0.05, REVEAL + 0.045, frame, u, y - 0.04, (0.045 - REVEAL) / 2); // fönsterbleck
    } else box(g, w + t * 2 + 0.1, 0.05, 0.15, frame, u, y - t - 0.05, 0.075);
  }
  // en vägg (framsidan i z = 0, 18 cm tjock) med riktiga hål för fönster och dörr
  function holedWall(g, len, y0, y1, material) {
    const rect = (path, ax, ay, bx, by) => { path.moveTo(ax, ay); path.lineTo(bx, ay); path.lineTo(bx, by); path.lineTo(ax, by); path.lineTo(ax, ay); return path; };
    const shape = rect(new T.Shape(), -len / 2, y0, len / 2, y1);
    g.userData.holes.forEach(([u, y, w, h]) => shape.holes.push(rect(new T.Path(), Math.max(-len / 2 + 0.01, u - w / 2), Math.max(y0 + 0.01, y), Math.min(len / 2 - 0.01, u + w / 2), Math.min(y1 - 0.01, y + h))));
    // avfasade kanter fångar ljuset, som på en modell
    const geo = new T.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.022, bevelSegments: 3, curveSegments: 4 });
    geo.translate(0, 0, -0.16);
    geo.userData.own = true;
    mesh(g, geo, material, 0, 0, 0);
    // mörkare nedtill mot marken och upptill under takfoten
    const band = (hh, y, up, a) => mesh(g, memo(`band:${len.toFixed(2)},${hh}`, () => new T.PlaneGeometry(len + 0.04, hh)), shadeMat(up, a), 0, y + hh / 2, 0.026, { cast: false, receive: false });
    band(0.7, y0, true, 0.22);
    if (g.userData.eave) band(1.1, y1 - 1.1, false, 0.3);
  }

  // ---- sammanslagning ----
  // allt som står stilla slås ihop per material; delar märkta live rör sig och lämnas
  function merge(group) {
    group.updateMatrixWorld(true);
    const back = new T.Matrix4().copy(group.matrixWorld).invert(), bins = new Map(), gone = [];
    const walk = (o) => {
      if (o !== group && o.userData.live) return;
      if (o.isMesh && !o.isInstancedMesh && o.visible) {
        const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join();
        if (!bins.has(k)) bins.set(k, { from: o, parts: [] });
        bins.get(k).parts.push([o.geometry, new T.Matrix4().multiplyMatrices(back, o.matrixWorld)]);
        gone.push(o);
      }
      o.children.slice().forEach(walk);
    };
    walk(group);
    bins.forEach(({ from, parts }) => {
      const flat = parts.map(([g, m]) => { const c = g.index ? g.toNonIndexed() : g.clone(); c.applyMatrix4(m); return c; });
      const total = flat.reduce((a, g) => a + g.attributes.position.count, 0);
      const out = new T.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const data = new Float32Array(total * size);
        let at = 0;
        flat.forEach((g) => { if (g.attributes[name]) data.set(g.attributes[name].array, at); at += g.attributes.position.count * size; });
        out.setAttribute(name, new T.BufferAttribute(data, size));
      }
      flat.forEach((g) => g.dispose());
      out.userData.own = true;
      const m = new T.Mesh(out, from.material);
      m.castShadow = from.castShadow; m.receiveShadow = from.receiveShadow; m.renderOrder = from.renderOrder;
      group.add(m);
    });
    gone.forEach((o) => { if (o.geometry.userData.own) o.geometry.dispose(); o.parent.remove(o); });
  }

  // ---- huset ----
  function build(o) {
    COOL = o.ground === 'gul';
    const root = new T.Group(), anim = [], cuts = [];
    FURNITURE.anim = anim;
    const rnd = random(7);
    const floors = ['k', 'e', 'o'].filter((f) => f === 'e' || (f === 'k' ? o.kallare : o.over));
    const view = o.view !== 'ute' && floors.includes(o.view) ? o.view : 'ute';
    const era = ERAS[o.era] ? o.era : 'e90';
    const s = size(o.rooms, floors), w = s.w, d = s.d;
    const base = o.kallare ? 1.1 : 0.3, storey = 2.7, levels = o.over ? 2 : 1;
    const shape = SHAPES[o.shape] ? o.shape : ERAS[era].shape;
    // det brutna taket rymmer övervåningen, de andra får en hel våning till
    const walls = shape === 'brutet' ? 1 : levels;
    const h = base + storey * walls + (walls === 2 ? 0 : shape === 'brutet' && o.over ? 0.35 : 0.2);
    const pitch = era === 'e50' ? 0.52 : 0.66;
    const cut = view === 'ute' ? h : { k: 0.02, e: base, o: base + storey }[view];

    // en färg är antingen ett förval (nyckel) eller en egen hex-kod
    const pick = (set, v, fb) => typeof v === 'string' && v[0] === '#' ? v : (set[v] || set[fb])[1];
    const wallCol = pick(WALLS, o.wall, 'vit'), roofCol = pick(ROOFS, o.roof, 'svart');
    const brick = o.wall === 'tegel' || o.wall === 'gultegel';
    const wallMat = view !== 'ute' && view !== 'o' ? mat('#2f2d2b', 0.85) : brick ? texMat('brick' + wallCol, TEX.brick(wallCol), 0.92) : era === 'mod' ? texMat('modwall' + wallCol, TEX.boards(wallCol, true), 0.8) : texMat('wall' + wallCol, TEX.boards(wallCol, false), 0.82);
    const metalRoof = era === 'mod' || o.roof === 'gra' || o.roof === 'gron';
    const roofMat = metalRoof ? texMat('seam' + roofCol, TEX.seam(roofCol), 0.45, { metalness: 0.35 }) : texMat('tiles' + roofCol, TEX.tiles(roofCol), 0.72);
    const trimCol = o.trim || (era === 'mod' && o.wall === 'vit' ? '#353a42' : '#eceae4'), trim = mat(trimCol, 0.55);
    const style = { trim: trimCol, slim: era === 'mod', warm: true };

    // ---- tomten ----
    // garaget står en bit ifrån huset; uppfarten och bilen följer med
    const DX = o.garage ? -1.2 : 0;
    const garage = o.garage ? { x: -5.4 + DX, y: d - 5.2, w: 4.6, d: 6.0 } : null;
    const drive = garage || o.ev;
    const back = o.pool || o.spa ? 8.4 : o.deck ? 5.4 : 3.2;
    const poolX = Math.max(-1.6, w - 8.4), spaX = o.pool ? poolX + 8.0 : w - 1.8;
    const gx0 = drive ? -7 + DX : -3.4, gx1 = Math.max(w + 3.4, o.spa ? spaX + 2.4 : 0), gy0 = -back, gy1 = d + (drive ? 5.6 : 4.4);
    const X = (x) => x - w / 2, Z = (y) => y - d / 2;
    const yard = new T.Group(); yard.position.set(-w / 2, 0, -d / 2); root.add(yard);
    // från och med här: x längs huset och z = y mot framsidan
    const gw = (gx1 - gx0) + 5.2, gd = (gy1 - gy0) + 5.2;
    const gwr = Math.round(gw), gdr = Math.round(gd);
    const turf = TEX.lawn(gwr, gdr); turf.wrapS = turf.wrapT = T.ClampToEdgeWrapping;
    const lawn = memo('lawnmat' + gwr + 'x' + gdr, () => new T.MeshStandardMaterial({ map: turf, transparent: true, roughness: 1, depthWrite: false }));
    const lg = new T.PlaneGeometry(gw, gd); lg.userData.own = true;
    lg.rotateX(-Math.PI / 2);
    // en ö: rundad gräsyta som är helt ogenomskinlig i mitten och tonar ut mot kanten
    const blobTex = canvasTex('blob', 128, 128, (g, w, h) => {
      const im = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h * 2 - 1;
        const d = Math.pow(Math.pow(Math.abs(u), 3) + Math.pow(Math.abs(v), 3), 1 / 3);
        const t = Math.min(1, Math.max(0, (d - 0.3) / 0.7)), a = 1 - t * t * (3 - 2 * t);
        const k = 0.97 + 0.03 * Math.sin(x / w * 18.85), q = (y * w + x) * 4;
        im.data[q] = 255 * k; im.data[q + 1] = 255 * k; im.data[q + 2] = 255 * k; im.data[q + 3] = 255 * a * a;
      }
      g.putImageData(im, 0, 0);
    });
    const gul = o.ground === 'gul';
    const blobMat = memo('blobmat' + gul, () => { const m = new T.MeshStandardMaterial({ map: blobTex, color: gul ? new T.Color(0.78, 0.6, 0.2) : new T.Color(0.176, 0.404, 0.518), transparent: true, depthWrite: false, roughness: 0.95, metalness: 0 }); m.userData.own = true; m.userData.noCool = true; return m; });
    const blob = (cx, cz, rx, rz) => {
      const geo = new T.PlaneGeometry(rx * 2, rz * 2); geo.rotateX(-Math.PI / 2); geo.userData.own = true;
      mesh(yard, geo, blobMat, cx, 0.004, cz, { cast: false }).renderOrder = -1;
    };
    blob(w / 2, d / 2, w / 2 + 2.0, d / 2 + 2.0);
    spot(yard, w + 5, d + 5, '#000000', 0.5, w / 2, 0.008, d / 2, false);

    // ytterdörren mynnar i bottenvåningens hall
    const hallX = layout(o.rooms.filter((r) => r.floor === 'e'), s).hall.x;
    const doorMid = hallX + HALL / 2, doorX = doorMid - 0.5;
    // stenplattor fram till dörren
    const stone = texMat('paving', TEX.squares('#c9c9c6', 1.2), 0.9);
    blob(doorMid, (d + gy1) / 2 + 0.2, 1.7, (gy1 - d) / 2 + 0.7);
    soft(yard, 1.3, 0.05, gy1 - 0.3 - (d + 0.7), 0.03, mat('#b4b9c1', 0.85), doorMid, 0, (d + 0.7 + gy1 - 0.3) / 2, { cast: false });
    bollard(yard, doorMid - 0.85, d + 1.7); bollard(yard, doorMid + 0.85, gy1 - 1.0);
    // bladtuvor längs husgrunden, i små grupper
    for (let x = 0.5; x < w - 0.3; x += 1.5) {
      if (Math.abs(x - doorMid) < 1.3) continue;
      spikes(yard, x, d + 0.45, 1); spikes(yard, x + 0.38, d + 0.55, 0.7);
    }
    // markspotar längs fasaden: små varma ljuskäglor uppåt
    const uplight = (x, z, nx, nz) => {
      cyl(yard, 0.05, 0.06, 0.08, mat('#2a2f38', 0.5), x, 0, z);
      ball(yard, 0.035, glow('#ffd27a', 1.4), x, 0.09, z, { cast: false });
      spot(yard, 0.9, 0.9, '#ffc24a', 0.42, x - nx * 0.2, 0.04, z - nz * 0.2, true);
      halo(yard, 0.8, '#ffc24a', x - nx * 0.12, 0.55, z - nz * 0.12, 0.12);
    };
    for (let x = 0.7; x < w - 0.4; x += 2.4) if (Math.abs(x - doorMid) > 1.1) uplight(x, d + 0.28, 0, 1);
    [0.8, d - 0.8].forEach((z) => uplight(w + 0.28, z, 1, 0));
    // brevlåda
    if (!model(yard, 'brevlada', doorMid + 1.5, 0, gy1 - 0.5)) {
    cyl(yard, 0.035, 0.035, 0.95, mat('#2a2f38', 0.5, 0.6), doorMid + 1.5, 0, gy1 - 0.5);
    soft(yard, 0.42, 0.3, 0.26, 0.09, mat('#3a6b8f', 0.4, 0.3), doorMid + 1.5, 0.9, gy1 - 0.5);
    }
    contact(yard, 0.6, 0.6, doorMid + 1.5, 0, gy1 - 0.5, 0.3);

    if (drive) {
      { const a0 = garage ? garage.y : d - 4.6; blob(DX - 3.1, (a0 + gy1) / 2, 3.3, (gy1 - a0) / 2 + 1.0); }
      // samma rundade stenplattor som gången till entrén, lagda i förband
      const y0 = garage ? garage.y + garage.d : d - 4.6, W2 = 3.6, gap = 0.07, slab = (W2 - gap * 2) / 3;
      soft(yard, W2, 0.05, gy1 - 0.3 - y0, 0.03, mat('#b4b9c1', 0.85), DX - 3.1, 0, (y0 + gy1 - 0.3) / 2, { cast: false });
      contact(yard, W2 + 0.8, gy1 - y0 + 0.4, DX - 3.1, 0, (y0 + gy1) / 2, 0.25);
    }
    if (o.ev) car(yard, DX - 3.4, garage ? garage.y + garage.d + 2.45 : d + 0.4, anim);
    if (garage) {
      const gm = new T.Group(); yard.add(gm);
      const cx = garage.x + garage.w / 2, cy = garage.y + garage.d / 2;
      soft(gm, garage.w, 2.4, garage.d, 0.06, wallMat, cx, 0, cy);
      if (!model(gm, 'garageport', cx, 0, garage.y + garage.d + 0.03, 0, era === 'mod' ? '#a8784c' : '#e9e6df')) {
      box(gm, 3.5, 2.05, 0.06, mat(era === 'mod' ? '#a8784c' : '#e9e6df', 0.6), cx, 0, garage.y + garage.d + 0.03);
      for (let i = 1; i < 5; i++) box(gm, 3.5, 0.03, 0.02, mat('#6c6f76', 0.6), cx, i * 0.41, garage.y + garage.d + 0.07, { cast: false });
      box(gm, 0.5, 0.05, 0.04, DARK(), cx, 0.25, garage.y + garage.d + 0.09);
      }
      // garagets tak har samma form och material som husets, med nocken åt samma håll
      {
        const H = 2.4, x0 = garage.x, x1 = garage.x + garage.w, z0 = garage.y, z1 = garage.y + garage.d, zm = (z0 + z1) / 2, gd = garage.d;
        const slab = (A, B, xa, xb, thick, m, p = gm) => { const [za, ya] = A, [zb, yb] = B, len = Math.hypot(zb - za, yb - ya); const g = new T.Group(); g.position.set((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2); g.rotation.x = Math.atan2(-(yb - ya), zb - za); p.add(g); mesh(g, boxGeo(xb - xa, thick, len), m, 0, 0, 0); };
        const edge = (A, B, x, p = gm) => { const [za, ya] = A, [zb, yb] = B, len = Math.hypot(zb - za, yb - ya); mesh(p, boxGeo(0.14, 0.2, len), trim, x, (ya + yb) / 2, (za + zb) / 2, { rx: Math.atan2(-(yb - ya), zb - za) }); };
        const gends = (pts, xs = [x0 + 0.09, x1 - 0.09], p = gm) => xs.forEach((x) => gable(p, pts, 0.18, wallMat, x));
        // sadeltak och brutet tak: nocken går från porten och bakåt, så att gaveln står över porten.
        // byggs i en vriden grupp där x är garagets djup och z dess bredd
        const turned = () => { const g = new T.Group(); g.position.set(cx, 0, cy); g.rotation.y = Math.PI / 2; gm.add(g); return g; };
        const L0 = -garage.d / 2, L1 = garage.d / 2, S0 = -garage.w / 2, S1 = garage.w / 2, sw = garage.w;
        if (shape === 'platt') {
          soft(gm, garage.w + 0.4, 0.26, garage.d + 0.4, 0.05, mat('#2a2e36', 0.6), cx, H, cy);
          box(gm, garage.w + 0.1, 0.02, garage.d + 0.1, mat(roofCol, 0.9), cx, H + 0.26, cy, { cast: false });
        } else if (shape === 'pulpet') {
          const rise = gd * 0.2, e = 0.14;
          gends([[z0, H], [z1, H], [z0, H + rise]]);
          box(gm, garage.w - 0.36, rise, 0.18, wallMat, cx, H, z0 + 0.09);
          slab([z0 - e, H + rise + 0.12], [z1 + e, H + 0.07], x0 - e, x1 + e, 0.12, roofMat);
          box(gm, garage.w + 2 * e + 0.1, 0.16, 0.1, mat('#15181d', 0.4, 0.5), cx, H, z1 + e);
        } else if (shape === 'brutet') {
          const g = turned(), e = 0.3, low = H - 0.14, run = sw * 0.17, bz = H + sw * 0.3, rz = H + sw * 0.44;
          gends([[S0, H], [S1, H], [S1 - run, bz], [0, rz], [S0 + run, bz]], [L0 + 0.09, L1 - 0.09], g);
          const segs = [[[S0 - e, low], [S0 + run, bz]], [[S0 + run, bz], [0, rz]], [[0, rz], [S1 - run, bz]], [[S1 - run, bz], [S1 + e, low]]];
          segs.forEach(([A, B]) => slab(A, B, L0 - 0.25, L1 + 0.25, 0.11, roofMat, g));
          [L0 - 0.27, L1 + 0.27].forEach((x) => segs.forEach(([A, B]) => edge(A, B, x, g)));
        } else if (shape === 'valm') {
          const e = 0.4, low = H - e * pitch + 0.06, w2 = garage.w / 2, top = low + (Math.min(w2, gd / 2) + e) * pitch;
          const r0 = x0 + Math.min(w2, gd / 2), r1 = x1 - Math.min(w2, gd / 2);
          const A = [x0 - e, low, z0 - e], B = [x1 + e, low, z0 - e], C = [x1 + e, low, z1 + e], D = [x0 - e, low, z1 + e], R0 = [r0, top, zm], R1 = [r1, top, zm];
          const pos = [], uvs = [];
          [[A, B, R1, R0], [C, D, R0, R1], [D, A, R0], [B, C, R1]].forEach((f) => {
            const a = new T.Vector3(...f[0]), dir = new T.Vector3(...f[1]).sub(a).normalize();
            (f.length === 4 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : f).forEach((pt) => { const v = new T.Vector3(...pt).sub(a), u = v.dot(dir); pos.push(...pt); uvs.push(u, v.sub(dir.clone().multiplyScalar(u)).length()); });
          });
          const geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); geo.computeVertexNormals();
          geo.userData.own = true;
          const side = roofMat.clone(); side.side = T.DoubleSide; side.userData.own = true;
          mesh(gm, geo, side, 0, 0, 0);
          [z0 - e, z1 + e].forEach((z) => box(gm, garage.w + 2 * e + 0.1, 0.18, 0.1, trim, cx, low - 0.15, z));
          [x0 - e, x1 + e].forEach((x) => box(gm, 0.1, 0.18, gd + 2 * e, trim, x, low - 0.15, zm));
        } else {
          const g = turned(), e = era === 'e50' ? 0.3 : 0.45, over = 0.3, rz = H + (sw / 2) * pitch, low = H - e * pitch;
          gends([[S0, H], [S1, H], [0, rz]], [L0 + 0.09, L1 - 0.09], g);
          slab([S0 - e, low + 0.06], [0, rz + 0.06], L0 - over, L1 + over, 0.14, roofMat, g);
          slab([0, rz + 0.06], [S1 + e, low + 0.06], L0 - over, L1 + over, 0.14, roofMat, g);
          [L0 - over - 0.02, L1 + over + 0.02].forEach((x) => { edge([S0 - e, low + 0.05], [0, rz + 0.05], x, g); edge([0, rz + 0.05], [S1 + e, low + 0.05], x, g); });
          cyl(g, 0.08, 0.08, garage.d + 2 * over, mat(shade(roofCol, -0.2), 0.6, 0.2), 0, rz + 0.1 - (garage.d + 2 * over) / 2, 0, { rz: Math.PI / 2 }, 10);
        }
      }
      if (model(gm, 'vagglampa', garage.x + garage.w - 0.3, 1.9, garage.y + garage.d + 0.005)) [0.16, -0.16].forEach((dy) => halo(gm, 0.6, '#ffbc6a', garage.x + garage.w - 0.3, 1.9 + dy, garage.y + garage.d + 0.1, 0.5));
      else lamp(gm, garage.x + garage.w - 0.3, 1.9, garage.y + garage.d + 0.14, 0.6);
      spot(gm, 3.2, 2.0, '#ffb760', 0.35, cx, 0.07, garage.y + garage.d + 0.9, true);
      contact(yard, garage.w + 2, garage.d + 2, cx, 0, cy, 0.5);
    }

    // altanen med möbler på baksidan
    if (o.deck) {
      const dw = Math.min(w - 0.6, 6.6), dx = 0.3 + dw / 2;
      blob(dx, -1.9, dw / 2 + 1.3, 2.8);
      soft(yard, dw, 0.2, 2.9, 0.05, texMat('deck', TEX.planks('#a9794e'), 0.75), dx, 0, -1.46);
      soft(yard, dw, 0.08, 0.9, 0.035, texMat('deck2', TEX.planks('#9a6d45'), 0.75), dx, 0, -3.3);
      const g = new T.Group(); g.position.set(Math.min(dx, 2.0), 0.2, -1.5); yard.add(g);
      if (model(g, 'lounge', 0, 0, -0.05)) {
        contact(g, 2.9, 2.3, 0, 0, -0.05, 0.4);
        halo(g, 0.7, '#ffcf8a', 0.05, 0.56, 0.2, 0.5);
      } else {
      cyl(g, 0.45, 0.45, 0.04, WHITE(), 0, 0.68, 0); cyl(g, 0.04, 0.05, 0.68, DARK(), 0, 0, 0);
      chair(g, -0.72, 0, -Math.PI / 2, '#d9e1e8'); chair(g, 0.72, 0, Math.PI / 2, '#d9e1e8'); chair(g, 0, -0.72, Math.PI, '#d9e1e8');
      cyl(g, 0.06, 0.045, 0.1, mat('#e8636b', 0.4), 0.14, 0.72, 0.05);
      contact(g, 2.2, 2.2, 0, 0, 0, 0.35);
      }
      if (dw > 4) { topiary(g, dw - Math.min(dx, 2.0) - 0.4, -1.05, 0.65, 'stam'); topiary(g, dw - Math.min(dx, 2.0) - 0.4, 0.85, 0.65, 'stam'); }
      for (let u = 0.5; u < dw; u += 0.55) { ball(yard, 0.03, glow('#ffdca0', 1.6), u, 0.24, -2.86, { cast: false }); }
      spot(yard, dw + 1, 1.2, '#ff9c3c', 0.14, dx, 0.215, -2.6, true);
    }

    let poolPin = null, spaPin = null;
    const py = -back + 0.9;
    if (o.pool) {
      const cx = poolX + 2.5, cy = py + 1.5, coping = texMat('coping', TEX.squares('#d7d6d2', 0.9), 0.7);
      const ownPool = model(yard, 'pool', cx, 0, cy);
      blob(cx, cy, 4.7, 3.5);
      if (!ownPool) soft(yard, 6.4, 0.07, 4.3, 0.03, coping, cx, 0, cy);
      if (!ownPool) [[5.3, 0.22, 0.22, 0, -1.5], [5.3, 0.22, 0.22, 0, 1.5], [0.22, 0.22, 2.8, -2.54, 0], [0.22, 0.22, 2.8, 2.54, 0]].forEach(([bw, bh, bd, ox, oy]) => soft(yard, bw, bh, bd, 0.07, mat('#eceae4', 0.45), cx + ox, 0.05, cy + oy));
      const wt = TEX.water().clone(); wt.needsUpdate = true;
      const water = new T.MeshStandardMaterial({ map: wt, emissiveMap: wt, color: new T.Color('#5a8a9c'), emissive: new T.Color('#1f7f9c'), emissiveIntensity: 0.42, roughness: 0.05, metalness: 0.3 });
      sheet(yard, 4.9, 2.8, water, cx, 0.17, cy);
      water.userData = { own: true, tex: wt };
      anim.push((t) => { wt.offset.set(Math.sin(t * 0.22) * 0.18 + t * 0.016, Math.cos(t * 0.3) * 0.12); water.emissiveIntensity = 0.4 + 0.07 * Math.sin(t * 1.4); });
      spot(yard, 8, 6, '#2fd0f0', 0.28, cx, 0.09, cy, true);
      if (!ownPool) [-2.2, -1.95].forEach((ox) => cyl(yard, 0.022, 0.022, 0.55, mat('#d7dee6', 0.15, 0.9), cx + ox, 0.2, cy + 1.38));
      const patio = texMat('patio', TEX.squares('#cfcecb', 0.75), 0.85);
      soft(yard, 2.05, 0.07, 4.3, 0.03, patio, cx - 4.2, 0, cy);
      contact(yard, 2.6, 4.9, cx - 4.2, 0, cy, 0.3);
      plant(yard, cx - 4.85, cy - 1.75, 1.2);
      // sida vid sida, parallellt med poolens kortsida
      lounger(yard, cx - 4.6, cy + 0.25, 0, 0.07); lounger(yard, cx - 3.75, cy + 0.25, 0, 0.07);
      // badankan som seglar runt i poolen
      const duck = new T.Group(); duck.userData.live = true; yard.add(duck);
      const yellow = mat('#ffd21f', 0.4), orange = mat('#ff8a1f', 0.45), black = mat('#15181d', 0.3);
      const body = ball(duck, 0.26, yellow, 0, 0.12, 0, { cast: false }); body.scale.set(1.25, 0.8, 0.95);
      const tail = ball(duck, 0.1, yellow, -0.31, 0.2, 0, { cast: false }); tail.scale.set(1.2, 0.8, 0.8);
      ball(duck, 0.16, yellow, 0.2, 0.38, 0, { cast: false });
      const beak = ball(duck, 0.07, orange, 0.36, 0.36, 0, { cast: false }); beak.scale.set(1.2, 0.5, 1);
      [-0.08, 0.08].forEach((z) => ball(duck, 0.025, black, 0.31, 0.43, z, { cast: false }));
      const swim = (t) => {
        const a = t * 0.28;
        duck.position.set(cx + Math.cos(a) * 1.7, 0.16 + Math.sin(t * 2.2) * 0.02, cy + Math.sin(a) * 0.75);
        duck.rotation.set(Math.sin(t * 1.7) * 0.05, Math.atan2(-Math.cos(a) * 0.75, -Math.sin(a) * 1.7), 0);
      };
      swim(0); anim.push(swim);
      poolPin = [X(cx), 0.4, Z(cy)];
    }
    if (o.spa) {
      const sx = spaX, sy = py + 1.4;
      blob(sx, sy, 3.1, 3.1);
      // spabadet står på samma stenläggning som uteplatsen
      const ownSpa = model(yard, 'spa', sx, 0, sy), wz = ownSpa ? sy - 0.3 : sy;
      if (!ownSpa) {
      soft(yard, 3.1, 0.07, 3.1, 0.03, texMat('patio', TEX.squares('#cfcecb', 0.75), 0.85), sx, 0, sy);
      contact(yard, 3.7, 3.7, sx, 0, sy, 0.3);
      cyl(yard, 1.12, 1.12, 0.62, texMat('spawood', TEX.boards('#8a5c3c', false), 0.75), sx, 0, sy, {}, 28);
      const rim = mesh(yard, memo('rim', () => new T.TorusGeometry(1.0, 0.13, 12, 36)), mat('#e9e5dd', 0.4), sx, 0.63, sy, { rx: Math.PI / 2 });
      rim.scale.z = 0.7;
      } else {
        contact(yard, 4.0, 4.4, sx, 0, sy + 0.2, 0.35);
        [[-1.45, 1.45, 0.37], [1.45, 1.45, 0.37], [-1.45, -1.45, 0.37], [1.45, -1.45, 0.37], [-0.55, 1.95, 0.19], [0.55, 1.95, 0.19]].forEach(([lx, lz, ly]) => {
          ball(yard, 0.03, glow('#ffe1a0', 1.3), sx + lx, ly + 0.005, sy + lz, { cast: false });
          halo(yard, 0.55, '#ffd27a', sx + lx, ly + 0.06, sy + lz, 0.55);
          spot(yard, 0.9, 0.9, '#ffc24a', 0.32, sx + lx, ly + 0.012, sy + lz, true);
        });
      }
      const water = new T.MeshStandardMaterial({ color: new T.Color('#2f8ea6').convertSRGBToLinear(), emissive: new T.Color('#1a7f9a').convertSRGBToLinear(), emissiveIntensity: 0.38, roughness: 0.04, metalness: 0.2 });
      if (ownSpa) sheet(yard, 1.78, 1.78, water, sx, 0.64, wz); else cyl(yard, 0.92, 0.92, 0.02, water, sx, 0.625, sy, { cast: false }, 28);
      const bubbles = [];
      for (let i = 0; i < 16; i++) bubbles.push([ball(yard, 0.045, mat('#e8fbff', 0.2, 0, { transparent: true, opacity: 0.85 }), sx, 0.63, sy, { cast: false }), rnd() * 6.28, rnd() * 0.75, rnd()]);
      bubbles.forEach(([b]) => { b.userData.live = true; });
      anim.push((t) => bubbles.forEach(([b, a, r, p]) => { const k = (t * 0.9 + p) % 1; b.position.set(sx + Math.cos(a + Math.floor(t * 0.9 + p)) * r, 0.645 + k * 0.05, wz + Math.sin(a * 1.7 + Math.floor(t * 0.9 + p)) * r); b.scale.setScalar(Math.sin(k * Math.PI)); }));
      halo(yard, 2.6, '#35c8e8', sx, 0.75, wz, 0.3); spot(yard, 4, 4, '#2fd0f0', 0.22, sx, 0.03, sy, true);
      contact(yard, 3.2, 3.2, sx, 0, sy, 0.45);
      spaPin = [X(sx), 0.9, Z(sy)];
    }
    if (o.trees) {
      // häck längs baksidan och formklippta buskar i par
      // staketet på vänstra sidan, den som saknar häck; går fritt från uteplatsen
      const fx = Math.min(gx0 - 0.1, o.pool ? poolX + 2.5 - 5.3 - 0.4 : gx0);
      if (false) fence(yard, fx, gy0 - 0.2, fx, gy1 - 0.6);
      if (false) hedge(yard, gx0 + 0.6, gy0 - 0.2, gx1 + 0.07, gy0 - 0.2, 0.85, 0.55);
      if (false) hedge(yard, gx1 - 0.2, gy0 - 0.475, gx1 - 0.2, d * 0.6, 0.85, 0.55);
      [-1.35, 1.35].forEach((k) => { if (OWN.kruka) { model(yard, 'kruka', doorMid + k, 0, d + 1.35).scale.setScalar(0.85); contact(yard, 0.9, 0.9, doorMid + k, 0, d + 1.35, 0.4); } else topiary(yard, doorMid + k, d + 1.35, 0.8, 'kon'); });
      if (false) [0, 1, 2].forEach((i) => { const z = d + 1.0 + i * 1.5; if (z < gy1 - 0.4) topiary(yard, gx1 - 0.7, z, 0.95, 'kula'); });
      const cx0 = drive ? gx0 + 1.1 : -1.6;
      blob(cx0 + 0.05, gy0 + 2.4, 2.9, 3.1);
      tree(yard, cx0, gy0 + 1.3, 1.05);
      bed(yard, cx0 + 0.1, gy0 + 3.4, 1.9, 1.2);
      if (false) topiary(yard, gx1 - 0.9, d * 0.6 + 0.9, 1.15, 'kon');
    }
    pump(yard, w + 0.34, d * 0.2, anim);
    const tz = d * 0.2 + 1.45;
    if (tz + 0.8 < d - 0.15 && model(yard, 'teknik', w + 0.005, 0, tz, Math.PI / 2)) {
      const bl = new T.MeshStandardMaterial({ color: 0x08261c, emissive: new T.Color('#3cf0a0').convertSRGBToLinear(), emissiveIntensity: 1.2 });
      bl.userData.own = true;
      box(yard, 0.012, 0.4, 0.026, bl, w + 0.17, 0.55, tz + 0.13, { cast: false });
      const bh = halo(yard, 0.5, '#5dffb0', w + 0.2, 0.75, tz + 0.13, 0.35);
      box(yard, 0.01, 0.05, 0.12, glow('#7fd6ff', 0.9), w + 0.178, 1.225, tz - 0.45, { cast: false });
      anim.push((t) => { const k = 0.5 + 0.5 * Math.sin(t * 1.6); bl.emissiveIntensity = 0.6 + 0.8 * k; bh.scale.setScalar(0.4 + 0.15 * k); });
    }

    // ---- huset ----
    // huset slås ihop för sig, så att väggar och tak kan röras när det byggs upp
    const house = new T.Group(); house.userData.live = true; yard.add(house);
    let roofG = null;
    const sides = [
      { n: [0, 1], x: w / 2, y: d, len: w, ry: 0 },
      { n: [1, 0], x: w, y: d / 2, len: d, ry: Math.PI / 2 },
      { n: [0, -1], x: w / 2, y: 0, len: w, ry: Math.PI },
      { n: [-1, 0], x: 0, y: d / 2, len: d, ry: -Math.PI / 2 }
    ];
    const local = (parent, sd) => { const g = new T.Group(); g.position.set(sd.x, 0, sd.y); g.rotation.y = sd.ry; parent.add(g); return g; };
    const front = sides[0];
    // dörrens läge längs framsidans egna x
    const doorU = doorMid - w / 2;
    contact(house, w + 1.6, d + 1.6, w / 2, 0, d / 2, 0.55);
    soft(house, w + 0.16, Math.min(base, cut + 0.02), d + 0.16, 0.04, mat('#8d9099', 0.9), w / 2, 0, d / 2);
    contact(house, w + 0.7, d + 0.7, w / 2, 0.012, d / 2, 0.5);

    // fönstren på en vägg och en våning; z är golvets höjd
    const openings = (g, sd, z, fl) => {
      const L = sd.len, isFront = sd === front, isRear = sd.n[1] === -1;
      const put = (u, y, ww, hh, c, r) => {
        const x = u - L / 2;
        if (x - ww / 2 < -L / 2 + 0.2 || x + ww / 2 > L / 2 - 0.2) return;
        if (fl === 0 && isFront && x + ww / 2 > doorU - 0.85 && x - ww / 2 < doorU + 0.85) return;
        windowAt(g, x, z + y, ww, hh, style, c, r);
        if (fl === 0 && view === 'ute') spot(g, ww + 0.9, 1.7, '#ff9a38', 0.3, x, 0.035, 0.85, true);
      };
      if (era === 'e30') { const n = Math.max(1, Math.floor((L - 0.6) / 2.6)); for (let i = 0; i < n; i++) put((i + 0.5) * L / n, 0.8, 0.95, 1.4, 2, 3); }
      else if (era === 'e50') { const n = Math.max(1, Math.floor((L - 0.6) / 3.0)); for (let i = 0; i < n; i++) { if (isFront && fl === 0 && i === 0) put((i + 0.5) * L / n, 0.72, 2.2, 1.4, 3, 1); else put((i + 0.5) * L / n, 0.92, 1.25, 1.15, 2, 1); } }
      else if (era === 'e90') { const n = Math.max(1, Math.floor((L - 0.6) / 2.6)); for (let i = 0; i < n; i++) put((i + 0.5) * L / n, 0.85, 1.15, 1.3, 2, 3); }
      else { const n = Math.max(1, Math.floor((L - 0.6) / 3.3)); for (let i = 0; i < n; i++) { if (fl === 0 && (isRear || i % 2 === 0)) put((i + 0.5) * L / n, 0.1, 2.4, 2.3, 3, 1); else put((i + 0.5) * L / n, 0.55, 1.05, 1.75, 1, 1); } }
    };
    const doorway = (g, y) => {
      const leaf = mat({ e30: '#41604c', e50: '#8a5a34', e90: '#ece9e1', mod: '#c0905e' }[era], 0.5);
      if (g.userData.holes) g.userData.holes.push([doorU, y, 1.0, 2.1]);
      [-1, 1].forEach((k) => box(g, 0.08, 2.1, 0.025, trim, doorU + k * 0.54, y, 0.012));
      box(g, 1.16, 0.08, 0.025, trim, doorU, y + 2.1, 0.012);
      if (!model(g, era === 'mod' ? 'dorr_mod' : 'dorr', doorU, y, -0.13, 0, { e30: '#41604c', e50: '#8a5a34', e90: '#ece9e1', mod: '#c0905e' }[era])) {
      box(g, 1.0, 2.1, 0.04, leaf, doorU, y, -0.13);
      [0.25, 1.0].forEach((yy) => box(g, 0.66, 0.55, 0.02, leaf, doorU, y + yy, -0.1));
      }
      strip(g, 1.0, 0.18, doorU, y + 2.0, -0.085); strip(g, 0.11, 1.92, doorU - 0.445, y + 0.96, -0.085);
      box(g, era === 'mod' ? 0.12 : 0.42, era === 'mod' ? 1.5 : 0.34, 0.02, glow('#ffd28a', 0.85), doorU + (era === 'mod' ? 0.3 : 0), y + (era === 'mod' ? 0.35 : 1.62), -0.085, { cast: false });
      ball(g, 0.045, mat('#e0c070', 0.2, 0.9), doorU + 0.36, y + 1.02, -0.07);
      if (model(g, 'vagglampa', doorU - 0.82, y + 1.6, 0)) { [0.16, -0.16].forEach((dy) => halo(g, 0.55, '#ffbc6a', doorU - 0.82, y + 1.6 + dy, 0.1, 0.5)); spot(g, 0.5, 0.9, '#ffb255', 0.25, doorU - 0.82, y + 1.6, 0.005, true).rotation.x = 0; }
      else lamp(g, doorU - 0.82, y + 1.55, 0.12, 0.55);
    };

    const shellTop = view === 'ute' ? h : cut;
    if (shellTop > base + 0.05) {
      // ytterväggarna upp till snittet
      sides.forEach((sd) => {
        const g = local(house, sd), len = sd.len + (Math.abs(sd.n[1]) ? 0 : -0.36);
        g.userData.holes = []; g.userData.eave = view === 'ute';
        for (let fl = 0; fl < walls; fl++) { const z = base + fl * storey; if (z + 2.4 <= shellTop + 0.01) openings(g, sd, z, fl); }
        if (era === 'e90' || era === 'e30') [-1, 1].forEach((k) => box(g, 0.14, shellTop - base, 0.07, trim, k * (sd.len / 2 - 0.06), base, 0.035));
        if (sd === front && shellTop >= base + 2.4) doorway(g, base);
        holedWall(g, len, base, shellTop, wallMat);
        if (era === 'mod' && sd === front && shellTop >= base + 2.4) {
          const wood = texMat('modwood', TEX.boards('#b4825a', false), 0.7);
          [-0.92, 0.92].forEach((o2) => box(g, 0.55, shellTop - base, 0.06, wood, doorU + o2, base, 0.03));
          box(g, 1.3, shellTop - base - 2.25, 0.06, wood, doorU, base + 2.25, 0.03);
        }
      });
    }
    if (o.kallare && cut >= base - 0.01) sides.forEach((sd) => { const g = local(house, sd), n = Math.max(1, Math.floor((sd.len - 0.6) / 2.8)); for (let i = 0; i < n; i++) windowAt(g, (i + 0.5) * sd.len / n - sd.len / 2, 0.38, 0.8, 0.42, style, 2, 1); });

    // trappan
    const steps = Math.max(1, Math.round(base / 0.18));
    for (let i = 0; i < steps; i++) soft(house, 1.5, base * (steps - i) / steps, 0.34, 0.025, stone, doorMid, 0, d + 0.17 + i * 0.32);

    // rummen syns när taket är av
    const pins = {};
    if (view !== 'ute') {
      const z0 = cut;
      const plan = layout(o.rooms.filter((r) => r.floor === view), s);
      const floorMat = {
        vardagsrum: mat('#8f8982', 0.55), kok: mat('#8f8982', 0.55),
        sovrum: mat('#7d6a5b', 0.6), kontor: mat('#7d6a5b', 0.6),
        badrum: mat('#77726c', 0.5), tvattstuga: mat('#77726c', 0.5),
        hall: mat('#8f8982', 0.55)
      };
      box(house, w - 0.02, 0.05, d - 0.02, mat('#2a2927', 0.9), w / 2, z0 - 0.05, d / 2, { cast: false });
      const inner = mat('#857d74', 0.9), cap = mat('#262524', 0.6), jamb = mat('#d9d3c8', 0.6);
      const IH = 1.0, TH = 0.1, DOOR = 0.95;
      const wallPiece = (parent, x0, y0, x1, y1, hh, thick) => {
        const along = Math.abs(x1 - x0) > Math.abs(y1 - y0), len = along ? Math.abs(x1 - x0) : Math.abs(y1 - y0);
        if (len < 0.02) return;
        box(parent, along ? len : thick, hh, along ? thick : len, inner, (x0 + x1) / 2, z0, (y0 + y1) / 2);
        box(parent, along ? len : thick, 0.035, along ? thick : len, cap, (x0 + x1) / 2, z0 + hh, (y0 + y1) / 2);
        box(parent, along ? len : thick * 0.35, 0.012, along ? thick * 0.35 : len, glow('#ffc98a', 0.8), (x0 + x1) / 2, z0 + hh + 0.035, (y0 + y1) / 2, { cast: false });
      };
      // en vägg längs korridoren med en dörröppning: karm på båda sidor och dörren uppställd
      const doorWall = (x0, x1, y, into) => {
        const mid = (x0 + x1) / 2, a = mid - DOOR / 2, b2 = mid + DOOR / 2;
        wallPiece(house, x0, y, a, y, IH, TH);
        wallPiece(house, b2, y, x1, y, IH, TH);
        [a, b2].forEach((x) => box(house, 0.06, IH + 0.05, TH + 0.05, jamb, x, z0, y));
        box(house, DOOR, 0.015, TH + 0.04, jamb, mid, z0 + 0.01, y);
        box(house, 0.045, IH - 0.03, DOOR - 0.08, jamb, a + 0.04, z0 + 0.01, y + into * (DOOR / 2));
        ball(house, 0.03, CHROME(), a + 0.09, z0 + 0.62, y + into * (DOOR - 0.16));
      };
      const deep = s.deep, far = deep + CORRIDOR, hall = plan.hall;
      // installationer: golvvärmeslingor, handdukstork, varmvattenberedare och rumsgivare
      const installations = (g, room, type, q) => {
        const on = !!(q && (q.heat || q.set > q.temp + 0.2));
        const glow = (col) => memo('hl:' + col, () => new T.MeshBasicMaterial({ color: new T.Color(col) }));
        const W = room.W, D = room.D;
        if (type === 'tvattstuga') {
          // varmvattenberedare med liten display
          const bx = W / 2 - 0.4, bz = -D / 2 + 0.4;
          box(g, 0.5, 1.15, 0.5, mat('#e9edf1', 0.5), bx, 0, bz);
          box(g, 0.52, 0.06, 0.52, mat('#5b8fb5', 0.6), bx, 0.9, bz);
          box(g, 0.14, 0.07, 0.01, glow(on ? '#F0C43A' : '#4aa5c2'), bx, 0.62, bz + 0.256);
        }
        if (type === 'kok' || type === 'vardagsrum' || type === 'sovrum') {
          const wal = mat('#5a4030', 0.6), n = Math.max(4, Math.floor((D - 0.7) / 0.13));
          for (let k = 0; k < n; k++) box(g, 0.035, type === 'sovrum' ? 0.75 : 0.98, 0.075, wal, -W / 2 + 0.105, 0, -D / 2 + 0.35 + k * ((D - 0.7) / Math.max(1, n - 1)));
        }
        spot(g, W * 0.9, D * 0.9, '#ffc58a', 0.06, 0, 0.012, 0, true);
        [-0.3, 0, 0.3].forEach((q) => { halo(g, 0.8, '#ffcf96', q * W, 0.82, -D / 2 + 0.18, 0.22); spot(g, 0.6, 0.6, '#ffcf96', 0.14, q * W, 0.014, -D / 2 + 0.55, true); });
        // rumsgivare på väggen, lysdioden visar läget
        const sx = -W / 2 + 0.1;
        box(g, 0.025, 0.09, 0.09, mat('#f1f2f4', 0.5), sx, 1.3, 0.35);
        ball(g, 0.014, glow(on ? '#F0C43A' : '#4ad07a'), sx + 0.02, 1.35, 0.35);
      };
      const furnish = (r, i, isBack) => {
        const type = r.type || 'hall';
        sheet(house, r.w - 0.02, r.d - 0.02, floorMat[type], r.x + r.w / 2, z0 + 0.008 + i * 0.0002, r.y + r.d / 2);
        const g = new T.Group(); g.position.set(r.x + r.w / 2, z0 + 0.014, r.y + r.d / 2); house.add(g);
        const room = { W: r.w, D: r.d, mL: r.x < 0.05 ? 0.2 : 0.07, mR: r.x + r.w > w - 0.05 ? 0.2 : 0.07, mB: isBack ? 0.2 : 0.07, mF: isBack ? 0.07 : 0.2, door: !isBack };
        if (r.type) {
          const heat = (o.rooms.find((q) => q.id === r.id) || {}).heat;
          
          installations(g, room, r.type, o.rooms.find((q) => q.id === r.id));
          FURNITURE[r.type](g, room); // mitt på det golv som möblerna lämnar fritt, väl inne från väggarna
          const used = { vardagsrum: 1.5, sovrum: 2.1, kontor: 1.3 }[r.type] || 0.8;
          const px = Math.max(r.w * 0.5, Math.min(r.w - 0.6, (used + r.w) / 2)), py = r.d * (r.type === 'sovrum' && r.w - used < 1.2 ? 0.68 : 0.52);
          pins[r.id] = [X(r.x + px), z0 + 0.05, Z(r.y + py)]; return; }
        const u = leftWall(g, room);
        soft(u, 1.3, 0.38, 0.42, 0.06, WOOD(), 0, 0, 0.22); soft(u, 1.2, 0.09, 0.38, 0.045, CLOTH('#e9e4da'), 0, 0.38, 0.22);
        plant(g, -r.w / 2 + room.mL + 0.25, -r.d / 2 + room.mB + 0.25, 1.1);
      };
      plan.back.forEach((r, i) => { furnish(r, i, true); if (r.type) doorWall(r.x, r.x + r.w, deep, 1); });
      plan.front.forEach((r, i) => { furnish(r, i + 8, false); if (r.type) doorWall(r.x, r.x + r.w, far, -1); });
      // väggarna mellan rummen, och mot hallen
      plan.back.slice(1).forEach((r) => wallPiece(house, r.x, 0.17, r.x, deep + TH / 2, IH, TH));
      const edges = new Set();
      plan.front.forEach((r) => { [r.x, r.x + r.w].forEach((x) => { if (x > 0.05 && x < w - 0.05) edges.add(x.toFixed(3)); }); });
      edges.forEach((x) => wallPiece(house, +x, far - TH / 2, +x, d - 0.17, IH, TH));
      // korridoren och hallen innanför ytterdörren
      sheet(house, w - 0.02, CORRIDOR, floorMat.hall, w / 2, z0 + 0.011, deep + CORRIDOR / 2);
      sheet(house, hall.w - 0.02, hall.d, floorMat.hall, hall.x + hall.w / 2, z0 + 0.0125, hall.y + hall.d / 2);
      if (view === 'e') {
        sheet(house, 1.0, 0.65, mat('#4a4f58', 1), hall.x + hall.w / 2, z0 + 0.018, d - 0.55);
        const rack = new T.Group(); rack.position.set(hall.x + 0.12, z0, hall.y + hall.d / 2); rack.rotation.y = Math.PI / 2; house.add(rack);
        soft(rack, 1.0, 0.4, 0.36, 0.05, WOOD(), 0, 0, 0.19);
        [-0.28, 0.05, 0.3].forEach((x, i) => soft(rack, 0.24, 0.13, 0.12, 0.05, CLOTH(['#41536e', '#7a5a4a', '#2a2f38'][i]), x, 0.4, 0.2));
      } else plant(house, hall.x + 0.3, d - 0.45, 1.2);
      // ytterväggarna: höga längst bort, nedskurna mot betraktaren
      sides.forEach((sd) => {
        const along = !!sd.n[1];
        const ends = along ? [[0, sd.y - sd.n[1] * 0.09], [w, sd.y - sd.n[1] * 0.09]] : [[sd.x - sd.n[0] * 0.09, 0.18], [sd.x - sd.n[0] * 0.09, d - 0.18]];
        const make = (hh, windows) => {
          const g = new T.Group(); house.add(g);
          wallPiece(g, ends[0][0] + (along ? 0.09 : 0), ends[0][1], ends[1][0] - (along ? 0.09 : 0), ends[1][1], hh, 0.16);
          const out = local(g, sd);
          box(out, sd.len + (along ? 0 : -0.36), hh, 0.03, wallMat, 0, z0, 0.0);
          if (windows) {
            // ett fönster mitt för varje rum, så att möblerna kan ställas fria
            const spots = sd.n[1] === -1 ? plan.back.map((r) => [r.x + r.w / 2 - w / 2, r.w])
              : sd.n[1] === 1 ? plan.front.map((r) => [r.x + r.w / 2 - w / 2, r.w])
              : [[deep / 2 - d / 2, deep], [d / 2 - deep / 2, deep]].map(([c, width]) => [-sd.n[0] * c, width]);
            const turned = sd.n[1] === -1 ? -1 : 1; // baksidans egna x går åt andra hållet
            spots.forEach(([c, width]) => {
              const u = c * turned, ww = Math.min(1.1, width - 1.3);
              if (ww < 0.5) return;
              windowAt(out, u, z0 + 0.98, ww, 0.5, style, 2, 1);
              const inside = local(g, sd); inside.position.set(sd.x - sd.n[0] * 0.17, 0, sd.y - sd.n[1] * 0.17); inside.rotation.y += Math.PI;
              windowAt(inside, -u, z0 + 0.98, ww, 0.5, { trim: trimCol, slim: true, warm: false }, 2, 1);
            });
          }
          return g;
        };
        const cutWall = { n: sd.n, z0, high: make(1.6, true), low: make(0.22, false) };
        cutWall.high.userData.live = cutWall.low.userData.live = true;
        cuts.push(cutWall);
      });
    } else {
      // ---- taket ----
      const mark = house.children.length;
      const rows = (parent, A, B, x0, x1, thick, material, panels) => {
        const [za, ya] = A, [zb, yb] = B, len = Math.hypot(zb - za, yb - ya);
        const g = new T.Group(); g.position.set((x0 + x1) / 2, (ya + yb) / 2, (za + zb) / 2); g.rotation.x = Math.atan2(-(yb - ya), zb - za); parent.add(g);
        if (material) mesh(g, boxGeo(x1 - x0, thick, len), material, 0, 0, 0);
        if (panels && o.solar) {
          const pw = 1.0, pl = 1.55, usable = x1 - x0 - 0.9;
          const cols = Math.max(1, Math.floor(usable / (pw + 0.05))), n = Math.max(1, Math.floor((len - 0.3) / (pl + 0.05)));
          const ph = Math.min(pl, len - 0.25);
          for (let i = 0; i < cols; i++) for (let j = 0; j < n; j++) panel(g, (i - (cols - 1) / 2) * (pw + 0.05), thick / 2 + 0.06, (j - (n - 1) / 2) * (ph + 0.05), pw, ph, 0);
        }
        return g;
      };
      const gutter = (y, z) => { cyl(house, 0.11, 0.11, w + 0.9, mat(trimCol, 0.5, 0.2), w / 2, y - (w + 0.9) / 2, z, { rz: Math.PI / 2 }, 10); };
      const pipe = (x, z, top) => cyl(house, 0.075, 0.075, top - 0.15, mat(trimCol, 0.5, 0.2), x, 0.15, z, {}, 10);
      const barge = (A, B, x) => { const [za, ya] = A, [zb, yb] = B, len = Math.hypot(zb - za, yb - ya); mesh(house, boxGeo(0.2, 0.26, len), trim, x, (ya + yb) / 2, (za + zb) / 2, { rx: Math.atan2(-(yb - ya), zb - za) }); };
      const chimney = (x, y, z, col) => {
        soft(house, 0.62, 1.25, 0.62, 0.05, texMat('chimney' + col, TEX.brick(col), 0.95), x, y, z);
        soft(house, 0.8, 0.12, 0.8, 0.03, mat('#2c3036', 0.7), x, y + 1.25, z);
        cyl(house, 0.11, 0.13, 0.22, mat('#7a4638', 0.8), x, y + 1.37, z);
        // röken
        const puffs = [0, 1, 2, 3, 4].map((i) => { const m = new T.SpriteMaterial({ map: canvasTex('puff', 64, 64, (g2) => { const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); }), color: 0xaebbd0, transparent: true, depthWrite: false }); m.userData.own = true; const sp = new T.Sprite(m); house.add(sp); return [sp, i / 5]; });
        anim.push((t) => puffs.forEach(([sp, p]) => { const k = (t * 0.16 + p) % 1; sp.position.set(x + k * k * 1.1, y + 1.65 + k * 1.8, z - k * 0.35); sp.scale.setScalar(0.3 + k * 0.95); sp.material.opacity = 0.3 * Math.sin(k * Math.PI); }));
      };

      if (shape === 'brutet') {
        const e = 0.35, low = h - 0.16, run = d * 0.17, bz = h + d * 0.34, rz = h + d * 0.5;
        [0.09, w - 0.09].forEach((x) => gable(house, [[0, h], [d, h], [d - run, bz], [d / 2, rz], [run, bz]], 0.18, wallMat, x));
        rows(house, [-e, low], [run, bz], -0.3, w + 0.3, 0.12, roofMat, false);
        rows(house, [d - run, bz], [d + e, low], -0.3, w + 0.3, 0.12, roofMat, false);
        rows(house, [run, bz], [d / 2, rz], -0.3, w + 0.3, 0.12, roofMat, true);
        rows(house, [d / 2, rz], [d - run, bz], -0.3, w + 0.3, 0.12, roofMat, false);
        [-0.32, w + 0.32].forEach((x) => { barge([-e, low], [run, bz], x); barge([run, bz], [d / 2, rz], x); barge([d / 2, rz], [d - run, bz], x); barge([d - run, bz], [d + e, low], x); });
        // brytlinjen i takets egen färg, så att taket är tak över hela ytan
        [run, d - run].forEach((z) => box(house, w + 0.66, 0.1, 0.12, mat(shade(roofCol, -0.15), 0.6), w / 2, bz, z));
        gutter(low, -e); gutter(low, d + e);
        [[sides[1], w], [sides[3], 0]].forEach(([sd]) => { const g = local(house, sd); [-0.72, 0.72].forEach((u) => windowAt(g, u, h + 0.35, 0.8, 1.1, style, 2, 3)); windowAt(g, 0, bz + 0.1, 0.5, 0.42, style, 2, 1); });
        if (o.over) [front, sides[2]].forEach((sd) => {
          const out = sd.n[1];
          (w > 8 ? [0.24, 0.76] : [0.5]).forEach((k) => {
            // framsidans takkupa får inte krocka med balkongdörren
            if (out > 0 && Math.abs(w * k - doorMid) < 1.5) return;
            const x = w * k, zf = out > 0 ? d + e - 0.22 : -e + 0.22, zb = out > 0 ? d - run - 0.15 : run + 0.15;
            box(house, 1.3, 1.2, Math.abs(zf - zb), wallMat, x, h + 0.3, (zf + zb) / 2);
            box(house, 1.6, 0.1, Math.abs(zf - zb) + 0.3, roofMat, x, h + 1.5, (zf + zb) / 2 + out * 0.05, { rx: out * 0.12 });
            const g = new T.Group(); g.position.set(x, 0, zf); g.rotation.y = out > 0 ? 0 : Math.PI; house.add(g);
            windowAt(g, 0, h + 0.5, 0.86, 0.8, style, 2, 2);
          });
        });
        chimney(w * 0.46, rz - 0.45, d / 2, '#a04c36');
      } else if (shape === 'pulpet') {
        const rise = d * 0.2, e = 0.14;
        [0.09, w - 0.09].forEach((x) => gable(house, [[0, h], [d, h], [0, h + rise]], 0.18, wallMat, x));
        box(house, w - 0.36, rise, 0.18, wallMat, w / 2, h, 0.09);
        rows(house, [-e, h + rise + 0.13], [d + e, h + 0.08], -e, w + e, 0.13, roofMat, true);
        const fascia = mat('#15181d', 0.4, 0.5);
        [-e - 0.03, w + e + 0.03].forEach((x) => mesh(house, boxGeo(0.08, 0.2, Math.hypot(d + 2 * e, rise + 0.05)), fascia, x, h + rise / 2 + 0.1, d / 2, { rx: Math.atan2(rise + 0.05, d + 2 * e) }));
        box(house, w + 2 * e + 0.1, 0.16, 0.1, fascia, w / 2, h, d + e);
        cyl(house, 0.11, 0.11, 0.9, mat('#9aa2ad', 0.3, 0.9), w * 0.25, h + rise * 0.6, d * 0.35);
        pipe(w - 0.12, d + 0.12, h);
      } else if (shape === 'platt') {
        // platt tak med tunn takkant, papp och en liten uppstickande kant
        const fascia = mat('#2a2e36', 0.6), top = h + 0.3;
        soft(house, w + 0.5, 0.3, d + 0.5, 0.05, fascia, w / 2, h, d / 2);
        box(house, w + 0.2, 0.02, d + 0.2, mat(roofCol, 0.9), w / 2, top, d / 2, { cast: false });
        if (o.solar) {
          const n = Math.max(1, Math.floor((w - 1.2) / 1.1)), m = Math.max(1, Math.floor((d - 1.2) / 1.5));
          for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) panel(house, 0.6 + (i + 0.5) * (w - 1.2) / n, top + 0.12, 0.6 + (j + 0.5) * (d - 1.2) / m, 1.0, 1.25, -0.35);
        }
        cyl(house, 0.11, 0.11, 0.6, mat('#9aa2ad', 0.3, 0.9), w * 0.8, top, d * 0.3);
        pipe(w - 0.12, d + 0.12, h);
      } else if (shape === 'valm') {
        const e = era === 'e50' ? 0.32 : 0.5, low = h - e * pitch + 0.06, top = low + (d / 2 + e) * pitch;
        const r0 = Math.min(w / 2, d / 2), r1 = Math.max(w / 2, w - d / 2);
        const A = [-e, low, -e], B = [w + e, low, -e], C = [w + e, low, d + e], D = [-e, low, d + e], R0 = [r0, top, d / 2], R1 = [r1, top, d / 2];
        const faces = [[A, B, R1, R0], [C, D, R0, R1], [D, A, R0], [B, C, R1]];
        const pos = [], uvs = [], tri = (f) => { const out = f.length === 4 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : f; return out; };
        faces.forEach((f) => {
          const a = new T.Vector3(...f[0]), dir = new T.Vector3(...f[1]).sub(a).normalize();
          tri(f).forEach((p) => { const v = new T.Vector3(...p).sub(a), u = v.dot(dir); pos.push(...p); uvs.push(u, v.sub(dir.clone().multiplyScalar(u)).length()); });
        });
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); geo.computeVertexNormals();
        geo.userData.own = true;
        const roofSide = roofMat.clone(); roofSide.side = T.DoubleSide; roofSide.userData.own = true;
        mesh(house, geo, roofSide, 0, 0, 0);
        // takfotsbräda runt om och nockplåt
        [[w + 2 * e + 0.1, 0.2, 0.1, w / 2, -e], [w + 2 * e + 0.1, 0.2, 0.1, w / 2, d + e]].forEach(([bw, bh, bd, x, z]) => box(house, bw, bh, bd, trim, x, low - 0.16, z));
        [-e, w + e].forEach((x) => box(house, 0.1, 0.2, d + 2 * e, trim, x, low - 0.16, d / 2));
        if (r1 - r0 > 0.05) cyl(house, 0.08, 0.08, r1 - r0, mat(shade(roofCol, -0.2), 0.6, 0.2), (r0 + r1) / 2, top + 0.04 - (r1 - r0) / 2, d / 2, { rz: Math.PI / 2 }, 10);
        gutter(low - 0.06, d + e + 0.03); gutter(low - 0.06, -e - 0.03);
        pipe(0.12, d + 0.12, low); pipe(w - 0.12, -0.12, low);
        if (o.solar && r1 - r0 > 1.4) rows(house, [-e, low + 0.01], [d / 2, top + 0.01], r0 + 0.5, r1 - 0.5, 0.02, null, true);
        chimney(Math.max(r0 + 0.3, Math.min(r1 - 0.3, w * 0.32)), top - 0.6, d / 2 - 0.5, era === 'e50' ? '#a65038' : '#6e7078');
      } else {
        const e = era === 'e50' ? 0.32 : 0.52, over = era === 'e50' ? 0.25 : 0.4;
        const rz = h + (d / 2) * pitch, low = h - e * pitch;
        [0.09, w - 0.09].forEach((x) => gable(house, [[0, h], [d, h], [d / 2, rz]], 0.18, wallMat, x));
        rows(house, [-e, low + 0.06], [d / 2, rz + 0.06], -over, w + over, 0.16, roofMat, true);
        rows(house, [d / 2, rz + 0.06], [d + e, low + 0.06], -over, w + over, 0.16, roofMat, false);
        const edge = era === 'e50' ? mat('#d9d4ca', 0.6) : trim;
        [-over - 0.02, w + over + 0.02].forEach((x) => { barge([-e, low + 0.05], [d / 2, rz + 0.05], x); barge([d / 2, rz + 0.05], [d + e, low + 0.05], x); });
        cyl(house, 0.09, 0.09, w + 2 * over, mat(shade(roofCol, -0.2), 0.6, 0.2), w / 2, rz + 0.12 - (w + 2 * over) / 2, d / 2, { rz: Math.PI / 2 }, 10);
        [d + e, -e].forEach((z) => box(house, w + 2 * over, 0.18, 0.08, edge, w / 2, low - 0.12, z));
        gutter(low, d + e + 0.03); gutter(low, -e - 0.03);
        pipe(0.12, d + 0.12, low); pipe(w - 0.12, -0.12, low);
        [sides[1], sides[3]].forEach((sd) => { const g = local(house, sd); windowAt(g, 0, h + 0.28, 0.9, 0.8, style, 2, 2); });
        chimney(w * 0.28, rz - 0.55, d / 2, era === 'e50' ? '#a65038' : '#6e7078');
      }

      roofG = new T.Group(); roofG.userData.live = true;
      house.children.slice(mark).forEach((c) => roofG.add(c));
      house.add(roofG);
      // entrén: tak över dörren efter epok
      const top = base + 2.36, dz = d;
      if (era === 'e30') {
        [-0.85, 0.85].forEach((u) => { box(house, 0.13, top - base, 0.13, trim, doorMid + u, base, dz + 1.05); box(house, 0.06, 0.06, 1.05, trim, doorMid + u, base + 0.9, dz + 0.52); });
        box(house, 2.15, 0.14, 1.35, trim, doorMid, top, dz + 0.65); soft(house, 2.0, 0.14, 1.25, 0.05, mat(roofCol, 0.6), doorMid, top + 0.14, dz + 0.62);
        if (o.over && shape === 'brutet') {
          const floor = top + 0.28;
          box(house, 2.05, 0.04, 1.28, texMat('balkong', TEX.planks('#a97b50'), 0.7), doorMid, floor, dz + 0.64);
          // räcke runt tre sidor: stolpar med knopp, täta spjälor, handledare och underliggare
          const post = (x, z) => { box(house, 0.1, 0.98, 0.1, trim, x, floor, z); ball(house, 0.065, trim, x, floor + 1.03, z); };
          [-0.98, 0.98].forEach((u) => { post(doorMid + u, dz + 1.22); post(doorMid + u, dz + 0.1); });
          [0.12, 0.86].forEach((y) => {
            const t = y > 0.5 ? 0.07 : 0.045;
            box(house, 1.96, t, t + 0.02, trim, doorMid, floor + y, dz + 1.22);
            [-0.98, 0.98].forEach((u) => box(house, t + 0.02, t, 1.12, trim, doorMid + u, floor + y, dz + 0.66));
          });
          for (let i = 1; i < 12; i++) box(house, 0.045, 0.72, 0.045, trim, doorMid - 0.98 + i * 1.96 / 12, floor + 0.15, dz + 1.22);
          for (let i = 1; i < 7; i++) [-0.98, 0.98].forEach((u) => box(house, 0.045, 0.72, 0.045, trim, doorMid + u, floor + 0.15, dz + 0.1 + i * 1.12 / 7));
          // frontespisen med den glasade pardörren ut till balkongen
          const back = d - d * 0.17 - 0.15, low = h - 0.3, high = floor + 2.18;
          box(house, 1.7, high - low, d + 0.02 - back, wallMat, doorMid, low, (d + 0.02 + back) / 2);
          const g = new T.Group(); g.position.set(doorMid, 0, d + 0.025); house.add(g);
          windowAt(g, 0, floor + 0.08, 1.1, 1.9, style, 2, 3);
          [-0.06, 0.06].forEach((x) => ball(g, 0.035, mat('#e0c070', 0.2, 0.9), x, floor + 0.98, 0.1));
          const tri = new T.ShapeGeometry(new T.Shape([new T.Vector2(-0.85, 0), new T.Vector2(0.85, 0), new T.Vector2(0, 0.58)])); tri.userData.own = true;
          mesh(house, tri, wallMat, doorMid, high, d + 0.02);
          const len = d + 0.2 - back;
          [-1, 1].forEach((k) => mesh(house, boxGeo(1.08, 0.09, len), roofMat, doorMid + k * 0.45, high + 0.32, back + len / 2, { rz: -k * 0.6 }));
          [-1, 1].forEach((k) => mesh(house, boxGeo(1.08, 0.12, 0.09), trim, doorMid + k * 0.45, high + 0.31, d + 0.24, { rz: -k * 0.6 }));
        }
      } else if (era === 'e50') {
        cyl(house, 0.045, 0.045, top - base, mat('#d9d4ca', 0.4, 0.5), doorMid + 0.85, base, dz + 0.85);
        box(house, 2.0, 0.1, 1.1, mat('#dcd7cc', 0.6), doorMid, top, dz + 0.55);
      } else if (era === 'e90') {
        [-0.85, 0.85].forEach((u) => box(house, 0.12, top - base, 0.12, trim, doorMid + u, base, dz + 1.15));
        box(house, 2.0, 0.12, 1.35, trim, doorMid, top - 0.06, dz + 0.67);
        [-1, 1].forEach((k) => mesh(house, boxGeo(1.24, 0.09, 1.5), roofMat, doorMid + k * 0.52, top + 0.43, dz + 0.72, { rz: -k * 0.62 }));
        const tri = new T.ShapeGeometry(new T.Shape([new T.Vector2(-0.98, 0), new T.Vector2(0.98, 0), new T.Vector2(0, 0.7)])); tri.userData.own = true;
        mesh(house, tri, wallMat, doorMid, top + 0.05, dz + 1.33);
        [-1, 1].forEach((k) => mesh(house, boxGeo(1.3, 0.12, 0.08), trim, doorMid + k * 0.5, top + 0.43, dz + 1.44, { rz: -k * 0.62 }));
      } else {
        soft(house, 2.4, 0.12, 1.2, 0.02, mat('#15181d', 0.4, 0.5), doorMid, top + 0.02, dz + 0.6);
        box(house, 1.9, 0.02, 0.06, glow('#ffd9a2', 1.2), doorMid, top, dz + 1.1, { cast: false });
      }
      spot(house, 2.4, 2.0, '#ffc24a', 0.38, doorMid, base + 0.02, d + 0.65, true);
      halo(house, 1.3, '#4aa5c2', doorMid, base + 1.1, d + 0.25, 0.09);
      spot(yard, 1.8, 2.6, '#4aa5c2', 0.1, doorMid, 0.075, d + 1.9, true);
    }

    // i våningsvyn visas bara huset: allt utanför tas bort
    if (view !== 'ute') yard.children.slice().forEach((c) => { if (c !== house) yard.remove(c); });
    // träden gungar, så varje träd slås ihop för sig
    const swaying = [];
    root.traverse((x) => { if (x.userData.live && x.isGroup) swaying.push(x); });
    swaying.forEach(merge);
    merge(root);
    if (o.ground === 'gul') cool(root);
    if (view === 'ute') mirror(root);

    // ringen ligger kring svängpunkten, som flyttas bakåt så att huset hamnar längre fram
    const rcx = (gx0 + gx1) / 2, rcz = (gy0 + gy1) / 2 - 0.10 * (gy1 - gy0);
    const ringR = Math.max(...[[gx0, gy0], [gx1, gy0], [gx0, gy1], [gx1, gy1]].map(([x, y]) => Math.hypot(x - rcx, y - rcz))) + 1.0;
    // mått för kameran
    const peak = h + ({ brutet: d * 0.5, pulpet: d * 0.2, platt: 0.3 }[shape] !== undefined ? { brutet: d * 0.5, pulpet: d * 0.2, platt: 0.3 }[shape] : (d / 2) * pitch) + 1.2;
    return {
      root, house, roofG, anim, cuts, pins, view, floors, area: s.area, foot: [[X(0), Z(0)], [X(w), Z(0)], [X(w), Z(d)], [X(0), Z(d)]],
      home: view === 'ute' ? [0, h + 0.7, 0] : null, pool: poolPin, spa: spaPin,
      center: [X(rcx), Z(rcz)], ringR, diag: Math.hypot(gx1 - gx0 + 3.4, gy1 - gy0 + 3.4), peak, h
    };
  }

  // ---- ljus, kamera och ritning ----
  let renderer = null, scene, camera, sun, fill, scn = null, key = '', dirty = true, shown = null, loop = null, last = 0;
  function setup() {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * 1.15);
    renderer.setSize(W, H, false);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping; // mjuk övergång i högdagrarna, som en renderad modell
    renderer.toneMappingExposure = 0.8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap; // tar hänsyn till radius, så kanterna kan suddas
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;filter:contrast(1.08)';
    scene = new T.Scene();
    camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
    const sky = new T.Scene();
    const dome = new T.SphereGeometry(20, 24, 16), colors = [], c = new T.Color();
    for (let i = 0; i < dome.attributes.position.count; i++) {
      const k = dome.attributes.position.getY(i) / 20;
      c.set('#1a2030');
      if (k > 0) c.lerp(new T.Color('#5b76b8'), Math.min(1, k * 1.6)); else c.lerp(new T.Color('#2b2a22'), Math.min(1, -k * 2));
      if (Math.abs(k - 0.08) < 0.14) c.lerp(new T.Color('#d59a72'), 0.55 * (1 - Math.abs(k - 0.08) / 0.14));
      colors.push(c.r, c.g, c.b);
    }
    dome.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    sky.add(new T.Mesh(dome, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    [[-9, 8, 6, 5, '#fff0d8'], [10, 5, -4, 3, '#a9c4ff']].forEach(([x, y, z, r, col]) => { const m = new T.Mesh(new T.PlaneGeometry(r, r), new T.MeshBasicMaterial({ color: col })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sky.add(m); });
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(sky, 0.03).texture;
    pmrem.dispose();
    scene.userData.matte = true;
    scene.userData.hemi = new T.HemisphereLight(0xa8bde8, 0x0a0e18, 0.5); scene.add(scene.userData.hemi);
    sun = new T.DirectionalLight(0xdbe5ff, 0.48);
    sun.position.set(-17, 11, 7); // lägre sol ger längre skuggor
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); // grövre karta ger mjukare skuggkanter
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 2, far: 60 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3.5;
    scene.add(sun);
    // mjukt blått motljus som följer med när man snurrar
    fill = new T.DirectionalLight(0x5f93d6, 0.28);
    scene.add(fill);
  }
  function drop(group) {
    scene.remove(group);
    group.traverse((o) => {
      if (o.geometry && o.geometry.userData.own) o.geometry.dispose();
      if (o.material && o.material.userData.own) { if (o.material.userData.tex) o.material.userData.tex.dispose(); o.material.dispose(); }
      if (o.isInstancedMesh) o.dispose();
    });
  }
  let cam = { angle: 28, t: 0, zoom: 1, ox: 0, oy: 0 };
  function aim() {
    const el = (30 + 38 * cam.t) * Math.PI / 180, th = cam.angle * Math.PI / 180;
    const [cx, cz] = scn.center, mid = scn.peak * (0.45 - 0.25 * cam.t);
    const dist = 60;
    camera.position.set(cx + Math.sin(th) * Math.cos(el) * dist, mid + Math.sin(el) * dist, cz + Math.cos(th) * Math.cos(el) * dist);
    camera.lookAt(cx, mid, cz);
    const fw = Math.max(18, scn.diag * 1.04, (scn.diag * 0.56 + scn.peak * 0.8 + 1.2) * RATIO, (scn.ringR || 0) * 2.13 * (1 - cam.t)), half = fw / 2 / (cam.zoom * (1 + 0.6 * cam.t));
    const mx = cam.ox * fw, my = -cam.oy * fw / RATIO - cam.t * 0.2 * (2 * half / RATIO); // planen lyfts i bild
    camera.left = mx - half; camera.right = mx + half; camera.top = my + half / RATIO; camera.bottom = my - half / RATIO;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    fill.position.set(cx + Math.sin(th + 1.4) * 10, 6, cz + Math.cos(th + 1.4) * 10);
    // väggarna mot betraktaren skärs ner
    // väggarna mot betraktaren skärs ner; själva rörelsen sker mjukt i draw()
    scn.cuts.forEach((c) => { c.target = c.n[0] * Math.sin(th) + c.n[1] * Math.cos(th) > 0.02 ? 0 : 1; if (c.k === undefined) { c.k = c.target; shapeCut(c); } });
  }
  // k = 1 hel vägg, 0 nedskuren; väggen krymper mot golvet utan att flytta foten
  const LOW = 0.22 / 1.6;
  function shapeCut(c) {
    const s = LOW + (1 - LOW) * c.k;
    c.high.scale.y = s; c.high.position.y = c.z0 * (1 - s);
    c.high.visible = c.k > 0.001; c.low.visible = !c.high.visible;
  }
  let lastDraw = 0;
  function project(p) {
    if (!p) return null;
    const v = new T.Vector3(...p).project(camera);
    return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H];
  }
  // ringen på marken kring svängpunkten, i skärmens pixlar: en cirkel på marken blir en ellips vars höjd följer kamerans lutning
  function fxFrame() {
    if (!scn.ringR) return null;
    const c = project([scn.center[0], 0, scn.center[1]]), k = W / (camera.right - camera.left), el = (30 + 38 * cam.t) * Math.PI / 180;
    // ljuset (sol, strålar, gnistor) utgår från huset, som ligger framför svängpunkten; avståndet räknas vid grundvinkeln så att det inte hoppar vid rotation
    const th = 28 * Math.PI / 180, depth = (0 - scn.center[0]) * Math.sin(th) + (0 - scn.center[1]) * Math.cos(th);
    return { c, h: [c[0], c[1] + depth * k * Math.sin(el)], rx: scn.ringR * k, ry: scn.ringR * k * Math.sin(el) };
  }
  function draw(time) {
    const host = document.querySelector('[data-hus]');
    if (!host || !scn) return false;
    if (renderer.domElement.parentNode !== host) { host.appendChild(renderer.domElement); dirty = true; }
    scn.anim.forEach((f) => f(time / 1000));
    const dt = Math.min(0.1, Math.max(0, (time - lastDraw) / 1000)); lastDraw = time;
    let moving = false;
    // uppbyggnad: väggarna vandrar upp, sedan sänks taket ner på plats
    if (scn.grow !== undefined && scn.grow < 1) {
      scn.grow = Math.min(1, scn.grow + dt / 3.2);
      const smooth = (k) => k * k * k * (k * (k * 6 - 15) + 10);
      const a = smooth(Math.min(1, scn.grow / 0.55)), b = smooth(Math.max(0, (scn.grow - 0.5) / 0.5));
      scn.house.scale.y = 0.3 + 0.7 * a;
      if (scn.roofG) { scn.roofG.visible = scn.grow > 0.5; scn.roofG.position.y = 3.2 * (1 - b) / scn.house.scale.y; }
      renderer.shadowMap.needsUpdate = true;
      if (scn.grow < 1) moving = true;
    }
    scn.cuts.forEach((c) => {
      if (Math.abs(c.k - c.target) < 0.002) { if (c.k !== c.target) { c.k = c.target; shapeCut(c); renderer.shadowMap.needsUpdate = true; } return; }
      const step = dt / 0.45, ease = c.k + Math.sign(c.target - c.k) * Math.min(Math.abs(c.target - c.k), step);
      c.k = ease; shapeCut(c); moving = true;
    });
    if (shown !== scn.root) { renderer.shadowMap.needsUpdate = true; shown = scn.root; }
    renderer.render(scene, camera);
    dirty = moving;
    return true;
  }
  // ritar om: direkt vid ändringar, annars lugnt för vatten, rök och annat som rör sig
  function run() {
    if (loop) return;
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let misses = 0;
    const tick = (now) => {
      loop = requestAnimationFrame(tick);
      if (!dirty && (still || now - last < 45)) return;
      last = now;
      if (!draw(now)) { if (++misses > 20) { cancelAnimationFrame(loop); loop = null; } } else misses = 0;
    };
    loop = requestAnimationFrame(tick);
  }
  // bygger om vid behov, ställer kameran och talar om var brickorna ska sitta
  function update(spec) {
    if (!renderer) setup();
    const parts = Object.assign({}, spec); delete parts.angle; delete parts.t; delete parts.zoom; delete parts.ox; delete parts.oy;
    const next = JSON.stringify(parts);
    if (next !== key) {
      key = next;
      const was = scn && scn.view;
      if (scn) drop(scn.root);
      scn = build(spec);
      // från en våning till utsidan: väggar och tak växer upp i stället för att dyka upp
      if (was && was !== 'ute' && scn.view === 'ute') { scn.grow = 0; scn.house.scale.y = 0.3; if (scn.roofG) scn.roofG.visible = false; }
      scene.add(scn.root);
    }
    cam = { angle: spec.angle, t: spec.t, zoom: spec.zoom || 1, ox: spec.ox || 0, oy: spec.oy || 0 };
    { const inside = scn.view !== 'ute', hm = scene.userData.hemi;
      hm.color.set(inside ? 0xf6e8d8 : 0xa8bde8); hm.groundColor.set(inside ? 0x2a2018 : 0x0a0e18); hm.intensity = inside ? 0.7 : 0.5;
      sun.color.set(inside ? 0xfbeedf : 0xdbe5ff); sun.intensity = inside ? 0.62 : 0.48;
      fill.color.set(inside ? 0xe9c49a : 0x5f93d6); fill.intensity = inside ? 0.2 : 0.28; }
    aim();
    dirty = true;
    run();
    const pins = {};
    for (const [id, p] of Object.entries(scn.pins)) pins[id] = project(p);
    return { view: scn.view, floors: scn.floors, area: scn.area, pins, home: project(scn.home), pool: project(scn.pool), spa: project(scn.spa), fx: fxFrame(), foot: scn.foot ? scn.foot.map((q) => project([q[0], 0, q[1]])) : null };
  }

  window.HUS = { update, stats: () => renderer && renderer.info.render, size, TYPES, WALLS, ROOFS, ERAS, SHAPES };
})();
