export const lefts = [0.175, 0.5, 0.825];
// Original scene art. Geometry is sized at the actual viewport, also used for the keepsake export.
export function drawScene(cv, { phase, plant, seen, route, fair }, team, viewfinder, aim) {
  const W = cv.clientWidth || 960,
    H = cv.clientHeight || 480;
  if (!W || !H) return;
  const ratio = Math.min(2.5, Math.max(1, devicePixelRatio || 1));
  cv.width = Math.round(W * ratio);
  cv.height = Math.round(H * ratio);
  const c = cv.getContext('2d');
  c.scale(ratio, ratio);
  c.lineJoin = c.lineCap = 'round';
  const S = Math.min(W / 636, H / 316),
    K = H / 316,
    U = Math.min(1, W / 465),
    pi = Math.PI,
    T = 2 * pi;
  const ink = '#203c3d',
    pine = '#17534d',
    amber = '#ffcb67',
    sand = '#f9e5b9',
    umber = '#704433',
    red = '#d35831';
  let seed = 269;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function group(x, y, s, fn, r = 0, a = 1) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, s);
    c.globalAlpha *= a;
    fn();
    c.restore();
  }
  function rect(x, y, w, h, f, r = 0) {
    c.fillStyle = f;
    c.beginPath();
    if (r) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    c.fill();
  }
  function oval(x, y, w, h, f, r = 0) {
    c.fillStyle = f;
    c.beginPath();
    c.ellipse(x, y, w, h, r, 0, T);
    c.fill();
  }
  function path(f, d) {
    c.fillStyle = f;
    c.beginPath();
    c.moveTo(d[0], d[1]);
    for (let i = 2; i < d.length; i += 2) c.lineTo(d[i], d[i + 1]);
    c.closePath();
    c.fill();
  }
  function pen(x, y, X, Y, f, l = 1) {
    c.lineWidth = l;
    c.strokeStyle = f;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();
  }
  function arc(x, y, r, a, b, f, l = 1) {
    c.beginPath();
    c.arc(x, y, r, a, b);
    c.lineWidth = l;
    c.strokeStyle = f;
    c.stroke();
  }
  function label(t, x, y, h, f, w = 600, align = 'center') {
    c.font = w + ' ' + h + 'px "PingFang SC","Noto Sans CJK SC",sans-serif';
    c.fillStyle = f;
    c.textBaseline = 'middle';
    c.textAlign = align;
    c.fillText(t, x, y);
  }
  function grad(y, Y, a, b, d) {
    const g = c.createLinearGradient(0, y, 0, Y);
    g.addColorStop(0, a);
    if (d) g.addColorStop(0.59, d);
    g.addColorStop(1, b);
    return g;
  }
  function glow(x, y, r, v) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, v);
    g.addColorStop(1, '#ffd89600');
    rect(x - r, y - r, 2 * r, 2 * r, g);
  }
  function timber(yy, h, brown = '#ac6041') {
    rect(0, yy, W, h, grad(yy, yy + h, brown, '#9d4d35'));
    for (let i = 0; i < 130; i++) {
      const x = rnd() * W,
        y = yy + rnd() * h;
      pen(x, y, x + 4 + rnd() * W * 0.2, y, i % 3 ? '#6223151a' : '#ffda9b2b', 1 + rnd() * 2);
    }
    for (let i = yy + 49; i < yy + h; i += 53) {
      pen(0, i, W, i, '#672b2380', 2);
      pen(0, i + 2, W, i + 2, '#f6b57177', 1);
    }
  }
  function leafmass(x, y, r, a, b) {
    oval(x, y, r * 0.93, r * 0.64, a);
    for (let k = 0; k < 22; k++) {
      const u = rnd() * T,
        v = rnd() * 0.66 + 0.25;
      oval(
        x + Math.cos(u) * r * v,
        y + Math.sin(u) * r * 0.65 * v,
        r * (0.16 + rnd() * 0.19),
        r * 0.215,
        k % 4 === 0 ? b : a
      );
    }
    for (let j = 0; j < 29; j++)
      oval(
        x + (rnd() - 0.5) * r * 1.65,
        y + (rnd() - 0.5) * r * 1.2,
        r * (0.018 + rnd() * 0.062),
        r * 0.029,
        j % 2 ? b : '#e4cc7280',
        rnd() * T
      );
  }
  function pot(x, y, k) {
    group(x, y, k, () => {
      oval(0, 0, 35, 6, '#5028214b');
      rect(-16, -27, 32, 27, '#ae442d', 5);
      rect(-12, -22, 17, 21, '#e17546', 4);
      rect(-21, -32, 42, 9, '#ed9261', 2);
      for (let j = 0; j < 10; j++) {
        let ax = (rnd() - 0.5) * 58,
          ay = -38 - rnd() * 40;
        pen(0, -33, ax, ay, '#295542', 2);
        oval(ax, ay, 8, 17, ['#487754', '#194f47', '#8ba455'][j % 3], ax / 23);
      }
    });
  }
  function camera(x, y, k, r = 0) {
    group(
      x,
      y,
      k,
      () => {
        oval(1, 29, 66, 8, '#39302350');
        rect(-43, -34, 17, 7, '#21302f', 2);
        path('#32403c', [-10, -26, -3, -40, 23, -40, 30, -25]);
        rect(-53, -29, 107, 62, '#242d2e', 8);
        rect(-53, -27, 107, 14, '#a7aea0', 4);
        rect(-51, 24, 103, 7, '#9ea796', 3);
        rect(-47, -21, 19, 4, '#f0e6c7', 1);
        rect(-52, -12, 22, 36, '#394843', 4);
        for (let j = 0; j < 4; j++) pen(-48, -7 + j * 7, -35, -7 + j * 7, '#222d28');
        oval(10, 0, 31, 31, '#172527');
        oval(10, 0, 28, 28, '#e4d9b8');
        oval(10, 0, 24, 24, '#293b3e');
        oval(10, 0, 18, 18, '#111f2d');
        oval(10, 0, 13, 13, '#275860');
        oval(7, -4, 7, 6, '#51908e');
        oval(3, -8, 4, 4, '#becaa9');
        oval(16, 7, 3, 3, '#78b4af');
        oval(43, -20, 3, 3, '#c73d22');
      },
      r
    );
  }
  function person(x, y, k, type, opts = {}) {
    const gradKid = typeof type === 'number',
      idx = gradKid ? type : 0,
      lin = type === 'lin',
      cen = type === 'cen',
      you = type === 'you',
      xu = type === 'xu',
      female = lin || cen || xu,
      adult = !gradKid;
    const skin = idx === 1 ? '#e5a16c' : cen ? '#edac7f' : '#f7c18d',
      shade = '#c37e5e',
      hair = idx === 2 ? '#713f2d' : cen ? '#443336' : lin ? '#5e3024' : xu ? '#392b32' : '#252f32';
    const jacket = gradKid
      ? ['#233f4a', '#23333e', '#29454c'][idx]
      : cen
        ? '#b94f32'
        : lin
          ? '#b94432'
          : you
            ? '#175a60'
            : '#db902e';
    group(
      x,
      y,
      k,
      () => {
        if (!opts.crop) oval(0, 0, 49, 8, '#453a3345');
        rect(-25, -44, 18, 39, '#244048', 3);
        rect(7, -44, 18, 39, '#26363c', 3);
        rect(-28, -9, 23, 10, '#1d3032', 4);
        rect(6, -9, 24, 10, '#1b2c30', 4);
        if (female) {
          oval(0, -113, 37, 37, hair);
          if (lin || xu) {
            rect(-34, -123, 68, 69, hair, 20);
            oval(27, -90, 12, 31, hair, -0.35);
          }
        }
        rect(-11, -106, 22, 26, skin, 8);
        path(
          jacket,
          [-11, -96, -29, -89, -37, -73, -31, -56, -34, -28, 34, -28, 30, -56, 37, -73, 29, -89, 11, -96, 0, -84]
        );
        path('#131b282b', [-31, -79, -16, -64, -13, -35, 22, -29, -34, -28]);
        path('#fff4d7', [-15, -96, 0, -89, 15, -96, 9, -76, 0, -64, -10, -76]);
        if (gradKid) {
          path(['#b35038', '#ce9943', '#297d71'][idx], [-27, -89, -11, -96, 0, -74, 12, -96, 27, -89, 0, -54]);
          pen(-27, -89, 0, -54, '#ffce6f', 2);
          pen(0, -54, 27, -89, '#ffce6f', 2);
          pen(0, -51, 0, -30, '#ffffff40', 1.4);
          pen(-32, -31, 32, -31, '#182d34', 2);
        } else {
          path('#ffffff30', [-23, -91, -14, -94, 0, -64, -3, -43, -20, -74, -14, -75]);
          path('#ffffff29', [24, -90, 14, -94, 0, -64, -1, -43, 20, -74, 14, -75]);
          rect(9, -58, 15, 10, '#ffffff22', 2);
          oval(0, -39, 2, 2, amber);
          if (you) {
            path('#e1ab57', [-17, -93, 0, -87, 15, -94, 17, -84, 1, -77, -17, -84]);
            path('#e1ab57', [5, -83, 20, -62, 10, -62, 0, -78]);
          }
        }
        const hand = (side, wave) => {
          const sx = side * 28,
            ex = side * (wave ? 48 : 32),
            ey = wave ? -70 : -50,
            hx = side * (wave ? 55 : 20),
            hy = wave ? -98 : -49;
          pen(sx, -80, ex, ey, jacket, 16);
          pen(ex, ey, hx, hy, jacket, 15);
          if (wave) {
            pen(hx - 1, hy, hx + 4, hy - 11, skin, 5);
            pen(hx - 3, hy - 1, hx - 6, hy - 12, skin, 5);
          }
          oval(hx, hy, 7, 7, skin);
        };
        hand(-1, (gradKid && idx === 0) || xu);
        hand(1, (gradKid && idx === 2) || lin);
        if (gradKid)
          group(
            idx === 0 ? 17 : -12,
            -56,
            0.93,
            () => {
              rect(-7, -24, 14, 45, '#fff2c9', 4);
              oval(0, -23, 7, 3, '#d4c3a1');
              rect(-7, -4, 14, 8, red);
              path('#bf3027', [0, -1, 13, 7, 11, -7]);
            },
            idx === 0 ? 0.5 : -0.63
          );
        if (you) {
          pen(-18, -89, -16, -60, '#48362c', 2);
          pen(18, -89, 16, -60, '#48362c', 2);
          camera(0, -57, 0.36);
        }
        group(
          0,
          -123,
          1,
          () => {
            if (cen) {
              oval(13, -31, 19, 15, hair);
              pen(1, -28, 24, -19, '#ffd78c', 3);
            }
            oval(-31, 2, 6, 8, skin);
            oval(31, 2, 6, 8, skin);
            oval(0, -4, 34, 33, hair);
            oval(0, 1, 31, 30, skin);
            oval(0, 10, 29, 19, skin);
            if (idx === 1 || lin) {
              oval(-10, -23, 29, 14, hair, -0.3);
              oval(22, -17, 15, 9, hair, 0.92);
              oval(-23, -24, 12, 11, hair);
            } else if (idx === 2 || xu) {
              for (let l = 0; l < 5; l++) oval(-25 + l * 12, -19 - Math.sin(l * 0.87) * 6, 10, 12, hair, l * 0.8);
            } else {
              oval(-8, -21, 28, 11, hair, -0.36);
              oval(20, -15, 17, 9, hair, 0.82);
              oval(5, -30, 22, 8, hair, 0.18);
            }
            if (adult && !xu && !lin) {
              pen(-29, -10, -27, -3, '#c7aa8c', 2);
              pen(29, -9, 27, -2, '#c7aa8c', 2);
            }
            oval(-19, 10, 6, 3.5, '#e87a6266');
            oval(19, 10, 6, 3.5, '#e87a6266');
            for (const a of [-1, 1]) {
              if ((idx === 2 || lin || xu) && !opts.open) arc(12 * a, 5, 4, pi * 1.12, pi * 1.89, hair, 2.3);
              else {
                oval(12 * a, 3, 2.5, 3.4, hair);
                oval(12 * a - 0.7, 1.8, 0.8, 0.9, '#fff7d1');
              }
              if (idx === 1 || cen) {
                arc(13 * a, 4, 10.4, 0, 2 * pi, '#463b36', 1.7);
                pen(a * 23, 2, a * 31, 0, '#463b36', 1.5);
              }
            }
            if (idx === 1 || cen) pen(-3, 3, 3, 3, '#463b36', 1.5);
            pen(-1, 8, 1, 8, shade, 1.4);
            arc(0, 11, 7, 0.17 * pi, 0.83 * pi, '#863d2e', 2);
            if (gradKid) {
              rect(-32, -39, 64, 15, '#213441', 4);
              path('#132933', [-47, -42, 0, -58, 48, -42, 0, -24]);
              path('#354c50', [-46, -44, 0, -60, 47, -44, 0, -28]);
              pen(0, -43, 34, -40, '#f4bd4d', 2);
              pen(34, -40, 36, -16, amber, 2);
              oval(36, -13, 2.5, 6, amber);
              oval(1, -43, 4, 2, amber);
            }
          },
          gradKid ? [0.1, -0.08, 0.12][idx] : lin ? -0.13 : cen ? 0.09 : -0.03
        );
      },
      opts.r || 0
    );
  }
  function cycle(x, y, k) {
    group(x, y, k, () => {
      oval(1, 1, 62, 5, '#27373633');
      for (let a of [-36, 36]) {
        arc(a, -19, 19, 0, T, ink, 3);
        arc(a, -19, 16, 0, T, sand, 1.5);
        for (let j = 0; j < 8; j++)
          pen(a, -19, a + Math.cos((j * pi) / 4) * 17, -19 + Math.sin((j * pi) / 4) * 17, '#e7e5bf', 0.9);
      }
      const d = '#b03e26';
      pen(-36, -19, 0, -19, d, 3);
      pen(-36, -19, -14, -44, d, 3);
      pen(-14, -44, 0, -19, d, 3);
      pen(0, -19, 27, -44, d, 3);
      pen(-14, -44, 27, -44, d, 3);
      pen(36, -19, 21, -60, d, 3);
      pen(21, -60, 12, -60, ink, 3);
      pen(-23, -48, -11, -48, ink, 5);
      rect(27, -59, 25, 16, '#906247', 4);
      pen(27, -54, 51, -54, sand, 2);
    });
  }
  function campus(warm) {
    const z = Math.min(H / 295, W / 485),
      h = H * 0.64;
    rect(0, 0, W, H, grad(0, h, warm ? '#f7a56b' : '#75bfc3', '#ffde95', warm ? '#ffce85' : '#ffedbb'));
    const sx = W * 0.763,
      sy = H * 0.232;
    glow(sx, sy, H * 0.43, '#fff19df0');
    oval(sx, sy, H * 0.103, H * 0.103, '#fff3bd');
    for (let j = 0; j < 27; j++) {
      const x = rnd() * W,
        y = H * (0.08 + 0.34 * rnd());
      oval(x, y, 10 + rnd() * 66, 1 + rnd() * 3, '#fffeeb75');
    }
    for (let i = 0; i < 3; i++) {
      let p = [-5, h];
      for (let a = -4; a <= W + 8; a += 5)
        p.push(
          a,
          H * (0.417 + i * 0.057 + Math.sin((a / W) * 11 + 2 * i) * 0.054 + Math.cos((a / W) * 23 + i * 2) * 0.021) +
            rnd() * 2
        );
      p.push(W + 8, h);
      path((warm ? ['#cf9070', '#ac7a58', '#795f4c'] : ['#97b398', '#749d88', '#4d8b80'])[i], p);
    }
    rect(0, h - 14, W, H * 0.2, warm ? '#b88058' : '#8dbeb1');
    for (let i = 0; i < 47; i++) {
      const x = rnd() * W,
        y = h - 13 + rnd() * 25;
      pen(x, y, x + 3 + rnd() * W * 0.06, y, '#ffefb195', 1.4);
    }
    group(W * 0.24, H * 0.47, z * 0.83, () => {
      rect(-9, -48, 18, 60, '#835236');
      for (let j = 0; j < 5; j++) {
        let a = 10 + j * 2.9,
          b = -50 + j * 11;
        path('#495d49', [-a - 4, b, -a / 2, b - 4, a / 2, b - 4, a + 4, b, a, b + 3, -a, b + 3]);
        rect(-a * 0.55, b + 3, a * 1.1, 8, '#9b6442');
      }
      pen(0, -53, 0, -66, '#604730', 2);
    });
    for (let j = 0; j < 10; j++) {
      let x = rnd() * W,
        y = h - 5 - rnd() * H * 0.12;
      rect(x, y, 24 * z, h - y, '#ffdd99');
      rect(x + 3, y + 2, 7 * z, h - y - 3, '#a96143');
      pen(x - 2, y, x + 26 * z, y, ink, 3);
    }
    rect(0, H * 0.706, W, H * 0.294, grad(H * 0.706, H, '#efd093', '#e1a35e'));
    for (let j = 0; j < 5; j++) pen(0, H * (0.739 + j * 0.061), W, H * (0.739 + j * 0.061), '#b4795045', 1.3);
    for (let j = -7; j < 8; j++) pen(W * 0.5 + j * W * 0.085, H * 0.706, W * 0.5 + j * W * 0.15, H, '#b4795042', 1);
    for (const side of [0, 1]) {
      const w = W * (side ? 0.23 : 0.28),
        x = side ? W - w : 0;
      rect(x, h - 19, w, H * 0.083 + 19, '#f4cb8d');
      rect(x, h - 20, w, 6, '#844431');
      rect(x, h - 25, w, 6, ink);
      for (let j = 8; j < w; j += 25) rect(x + j, h - 10, 13, 24, '#bd6840');
    }
    group(W * (warm ? 0.48 : 0.55), H * 0.709, z, () => {
      for (let a of [-1, 1]) {
        const x = 127 * a;
        rect(x - 12, -139, 24, 139, '#822f29');
        rect(x - 10, -137, 15, 135, '#c75632');
        rect(x - 16, -12, 32, 16, '#81634c', 2);
        rect(x - 16, -103, 32, 6, '#7d3324');
      }
      rect(-147, -128, 295, 23, '#a5432c');
      rect(-142, -114, 285, 4, '#f0a34c');
      path('#203e3d', [-175, -143, -142, -141, -103, -157, 106, -157, 143, -141, 176, -143, 151, -126, -151, -126]);
      path('#335352', [-163, -143, -136, -143, -103, -154, 103, -154, 134, -143, 162, -143, 136, -136, -135, -136]);
      for (let j = -116; j <= 116; j += 10) pen(j, -150, j * 1.13, -137, '#5d7864', 1.7);
      rect(-45, -134, 90, 30, '#edb85c', 2);
      rect(-42, -132, 84, 26, '#244d43', 1);
      label('南  风  学  院', 0, -120, 13, '#ffe3a0');
      for (let a of [-1, 1]) {
        pen(100 * a, -108, 100 * a, -90, umber, 2);
        oval(100 * a, -79, 11, 14, '#ec7034');
        rect(100 * a - 4, -93, 8, 4, '#ffd064');
        pen(100 * a, -66, 100 * a, -57, red, 2);
      }
    });
    for (let side of [0, 1]) {
      let x = side ? W * 0.964 : W * 0.084,
        b = H * 0.757,
        j = side ? -1 : 1;
      pen(x, b, x + j * 6, H * 0.19, '#60412d', 17 * z);
      pen(x, b, x + j * 40 * z, H * 0.26, '#744934', 8 * z);
      let cl = warm ? '#b84e2a' : '#20594f',
        lt = warm ? '#e88636' : '#548449';
      leafmass(x, H * 0.2, 96 * z, cl, lt);
      leafmass(x + j * 59 * z, -4, 95 * z, cl, lt);
      leafmass(x - j * 8, H * 0.38, 46 * z, lt, warm ? '#ecaa43' : '#81a552');
      leafmass(x, H * 0.71, 54 * z, cl, lt);
      for (let f = 0; f < 22; f++) {
        const fx = x + (rnd() - 0.5) * 85 * z,
          fy = H * 0.71 + (rnd() - 0.5) * 39 * z;
        oval(fx, fy, 2.3, 2.3, f % 2 ? '#ffd95f' : '#ffded1');
      }
    }
    if (W > 420) cycle(W * 0.19, H * 0.82, 0.86 * z);
    for (let j = 0; j < 25; j++) {
      let x = rnd() * W,
        y = rnd() * H;
      oval(x, y, 3.1, 1.5, j % 3 ? '#fff0b1bb' : '#de9329a6', rnd() * pi);
    }
    if (warm && !fair) {
      rect(W * 0.77, H * 0.447, W * 0.195, 35, '#ba5037', 2);
      label('开 业', W * 0.865, H * 0.447 + 16, 13, '#fff5ba');
    }
  }
  function classPic(last) {
    campus(last);
    if (last) {
      const z = Math.min(W / 559, H / 273);
      const members = team();
      if (members.length < 4)
        group(W * 0.813, H * 0.89, z * 0.85, () => {
          rect(-26, -95, 52, 18, '#995333', 3);
          pen(-21, -88, -21, 0, umber, 5);
          pen(21, -88, 21, 0, umber, 5);
          rect(-31, -48, 62, 9, '#bc6935', 3);
          if (!fair) {
            rect(-15, -67, 30, 20, sand, 1);
            rect(-12, -64, 24, 13, pine);
          }
        });
      members.forEach(([xx, t], i) => person(W * xx, H * 0.9 + (i % 2) * 3, z * (t === 'xu' ? 0.95 : 1), t));
    } else {
      const z = Math.min(W / 472, H / 262);
      [0.375, 0.56, 0.745].forEach((x, k) => person(W * x, H * 0.897 - (k % 2) * 7, z * (k === 1 ? 1.02 : 0.95), k));
    }
  }
  function frame() {
    const { half, n, num } = viewfinder(),
      x1 = W * (aim - half),
      x2 = W * (aim + half),
      y1 = H * 0.116,
      y2 = H * 0.953;
    const veil = '#092b32a1';
    rect(0, 0, x1, H, veil);
    rect(x2, 0, W - x2, H, veil);
    rect(x1, 0, x2 - x1, y1, veil);
    rect(x1, y2, x2 - x1, H - y2, veil);
    for (let l = 1; l <= 2; l++) {
      pen(x1 + ((x2 - x1) * l) / 3, y1, x1 + ((x2 - x1) * l) / 3, y2, '#ffffdc54');
      pen(x1, y1 + ((y2 - y1) * l) / 3, x2, y1 + ((y2 - y1) * l) / 3, '#ffffdc54');
    }
    const color = n === num ? '#99ffb1' : '#fffbea';
    for (const x of [x1, x2]) {
      pen(x, y1, x, y2, '#fffee455', 1);
      for (let y of [y1, y2]) {
        pen(x, y, x + (x === x1 ? 1 : -1) * 21, y, color, 3.6);
        pen(x, y, x, y + (y === y1 ? 1 : -1) * 19, color, 3.6);
      }
    }
    for (const y of [y1, y2]) pen(x1, y, x2, y, '#fffdd66b', 1);
    if (phase === 0 && n < num) {
      const x = x1 + (x2 - x1) * 0.5;
      rect(x - 21, y2 - 30, 42, 22, '#1633319c', 9);
      for (let j = -1; j < 2; j++) pen(x + 6 * j, y2 - 23, x + 6 * j, y2 - 15, '#fff6d8', 2);
    }
  }
  function polaroid(last) {
    timber(0, H, '#a15637');
    const w = Math.min(W * 0.74, H * 1.32),
      h = H * 0.84;
    group(
      W * 0.5,
      H * 0.505,
      1,
      () => {
        rect(-w / 2 + 5, -h / 2 + 7, w, h, '#33241980', 3);
        rect(-w / 2, -h / 2, w, h, '#fff5d9', 2);
        c.save();
        const ww = w - 20,
          hh = h - 47;
        c.beginPath();
        c.rect(-ww / 2, -h / 2 + 10, ww, hh);
        c.clip();
        const k = Math.max(ww / W, hh / H);
        c.translate(-W * k * 0.5, -h / 2 + 10 + hh * 0.5 - H * k * 0.52);
        c.scale(k, k);
        classPic(last);
        c.restore();
        label(last ? '南风巷    ·    多洗一张' : '南风学院    ·    毕业留念', 0, h / 2 - 19, 14, '#575543');
        rect(-35, -h / 2 - 10, 70, 20, '#f2d58bc7');
      },
      last ? 0.038 : -0.053
    );
    if (!last) {
      camera(W * 0.118, H * 0.71, Math.min(0.94, W / 570), -0.25);
      group(
        W * 0.88,
        H * 0.38,
        Math.min(0.95, W / 585),
        () => {
          rect(-23, -42, 46, 86, '#2f3930', 6);
          rect(-23, -34, 46, 65, '#efa438');
          rect(-23, -18, 46, 23, '#963624');
          label('36', 0, -6, 14, sand);
        },
        0.24
      );
    } else {
      pot(W * 0.061, H * 0.42, 0.8 * U);
      if (W > 400) camera(W * 0.905, H * 0.76, 0.92 * S, 0.17);
    }
  }
  function light(x, y, s) {
    group(x, y, s, () => {
      pen(0, -100, 0, 0, '#3a261f', 3);
      glow(0, 17, 74, '#ffe4a080');
      oval(0, 17, 9, 12, '#ffecac');
      path('#1c4d42', [-30, 16, -6, -4, 7, -4, 30, 16]);
      pen(-30, 17, 30, 17, '#f4cd7b', 3);
    });
  }
  function wallPhoto(x, y, s, who = 0, r = 0) {
    group(
      x,
      y,
      s,
      () => {
        rect(-49, -33, 104, 78, '#4f211f4a', 2);
        rect(-52, -36, 104, 78, '#633b2c', 3);
        rect(-48, -32, 96, 70, '#ffdda0', 1);
        rect(-43, -27, 86, 59, who === 0 ? '#70b3a4' : who === 1 ? '#e19b61' : '#719395');
        path('#6a7e48', [-43, 22, -29, -8, -8, 6, 8, -3, 29, 6, 43, -5, 43, 32, -43, 32]);
        oval(27, -17, 7, 7, '#ffebb0');
        for (let a of [-1, 1]) {
          const h = a === -1 ? 0 : 4;
          oval(a * 16, h, 12, 12, ink);
          rect(a * 16 - 11, h + 8, 22, 23 - h, a === 1 ? '#bb4b2d' : '#18454b', 9);
          oval(a * 16, h + 3, 10, 9, '#ffbd86');
          oval(a * 16, h - 5, 10, 4, ink, 0.21);
        }
        if (who) {
          rect(-7, 22, 14, 10, '#f2c04d');
          oval(0, 14, 9, 9, '#452c2d');
          oval(0, 17, 8, 7, '#ffbd86');
        }
      },
      r
    );
  }
  function bench() {
    const y = H * 0.7;
    rect(0, 0, W, H, grad(0, y, '#542d2c', '#c37f49'));
    for (let j = 0; j < W; j += 47) {
      rect(j, 0, 3, y, '#51292944');
      rect(j + 3, 0, 1, y, '#efb46c50');
    }
    for (let i = 0; i < 3; i++) {
      const x = W * lefts[i];
      if (i === 2) {
        wallPhoto(x - 24 * S, H * 0.244, 0.7 * U, 0, -0.11);
        wallPhoto(x + 22 * S, H * 0.45, 0.72 * U, 1, 0.06);
        wallPhoto(x - 22 * S, H * 0.624, 0.68 * U, 2, -0.05);
        continue;
      }
      if (i === 0) {
        rect(x - 79 * S, H * 0.31, 158 * S, 9, '#633b27', 1);
        for (let a = 0; a < 5; a++) {
          let hh = (25 + 14 * rnd()) * U;
          rect(x - 56 * S + 20 * S * a, H * 0.31 - hh, 15 * S, hh, [ink, '#c78e4b', '#c6693f', '#c19d65', pine][a], 1);
          pen(x - 53 * S + 20 * S * a, H * 0.31 - 9, x - 45 * S + 20 * S * a, H * 0.31 - 9, sand, 1);
        }
        rect(x - 79 * S, H * 0.67, 158 * S, 10, '#663224', 1);
        camera(x, H * 0.67 - 31 * U, 1.02 * U);
      } else {
        const w = Math.min(W * 0.305, H * 0.68),
          b = H * 0.7;
        rect(x - w / 2 - 3, b - H * 0.429, w + 6, H * 0.44, '#52271e', 4);
        for (let j = 0; j < 3; j++) {
          const t = b - H * 0.409 + j * H * 0.135;
          rect(x - w / 2 + 3, t, w - 6, H * 0.123, '#aa6138', 2);
          rect(x - w / 2 + 7, t + 3, w - 14, H * 0.09, '#cd8153', 2);
          rect(x - 11, t + H * 0.046, 22, 7, '#624328', 3);
          pen(x - 8, t + H * 0.046, x + 8, t + H * 0.046, '#ffcc71', 2);
        }
        if (seen & 2) {
          rect(x - w / 2 + 3, b - H * 0.27, w - 6, H * 0.179, '#40241b', 2);
          for (let j = -1; j <= 1; j += 2)
            group(
              x + j * w * 0.166,
              b - H * 0.224,
              Math.min(1, w / 175),
              () => {
                rect(-25, -22, 50, 62, '#fff2c4', 3);
                rect(-25, -22, 50, 11, j < 0 ? pine : red, 1);
                oval(0, 1, 7, 7, ink);
                rect(-11, 7, 22, 11, ink, 4);
              },
              j * 0.12
            );
          rect(x - w * 0.55, b - H * 0.15, w * 1.1, H * 0.122, '#aa5936', 3);
          rect(x - 12, b - H * 0.106, 24, 6, amber, 3);
        }
        pot(x + 15 * U, b - H * 0.434, 0.72 * U);
      }
    }
    timber(y, H - y, '#de9054');
    light(W * 0.309, H * 0.105, U * 0.84);
    light(W * 0.716, H * 0.105, U * 0.84);
    lefts.forEach((x, j) => {
      if (!(seen & (1 << j))) {
        const yy = H * [0.54, 0.48, 0.36][j];
        glow(x * W, yy, 54, '#ffeb9b65');
        oval(x * W + 29 * U, yy - 15, 7, 7, '#ffebaf');
        oval(x * W + 29 * U, yy - 15, 4.5, 4.5, '#eb642e');
      }
    });
  }
  function printer(x, y, k) {
    group(x, y, k, () => {
      rect(-48, -104, 96, 78, '#463b36', 4);
      rect(-37, -119, 74, 74, '#f1e3be', 1);
      rect(-77, -80, 154, 80, '#283632', 7);
      rect(-75, -78, 149, 38, '#a1a290', 6);
      rect(-40, -75, 80, 8, '#234044', 2);
      rect(46, -67, 18, 15, '#28463c', 4);
      oval(55, -59, 3, 3, '#b5e182');
      rect(-57, -36, 114, 23, '#142621', 3);
      path('#ffebc0', [-44, -24, 44, -24, 52, 10, -52, 10]);
      path('#488778', [-38, -21, 38, -21, 45, 6, -45, 6]);
      oval(7, -12, 8, 6, '#ffd567');
      path('#265a50', [-45, 6, -20, -10, 5, 0, 19, -5, 45, 6]);
    });
  }
  function keys(x, y, k, r) {
    group(
      x,
      y,
      k,
      () => {
        arc(0, -25, 18, 0, T, '#593622', 8);
        arc(0, -25, 18, 0, T, '#e7aa58', 5);
        group(
          -6,
          -12,
          1,
          () => {
            rect(-6, 8, 12, 61, '#f7c063');
            rect(-6, 51, 22, 7, '#ffd575');
            rect(-6, 65, 18, 8, '#e9b960');
            arc(0, 7, 15, 0, T, '#ffd274', 8);
          },
          0.53
        );
        rect(12, -13, 61, 79, '#304c42', 7);
        rect(15, -13, 54, 75, '#28675b', 7);
        oval(25, -5, 3, 3, '#ebba62');
        label('厂长', 42, 27, 17, '#ffe6a7');
      },
      r
    );
  }
  function shop() {
    const y = H * 0.74,
      s = Math.min(W / 468, H / 303);
    rect(0, 0, W, H, grad(0, H, '#72a99f', '#f0b578'));
    rect(0, H * 0.17, W, H * 0.67, '#c88243');
    rect(W * 0.052, H * 0.19, W * 0.896, H * 0.55, '#184040', 5);
    rect(W * 0.078, H * 0.23, W * 0.844, H * 0.48, '#9c663f');
    rect(W * 0.095, H * 0.229, W * 0.81, H * 0.47, '#59382b');
    for (let j = 0; j < 4; j++) {
      const x = W * (0.12 + j * 0.192);
      rect(x, H * 0.261, W * 0.166, H * 0.435, '#815546', 2);
      rect(x + 4, H * 0.28, W * 0.166 - 8, H * 0.4, '#d69352', 3);
      rect(x + 4, H * 0.613, W * 0.166 - 8, H * 0.055, '#97512d');
    }
    rect(0, 0, W, H * 0.205, '#174340');
    rect(0, H * 0.196, W, 7, '#8a552f');
    for (let i = 0; i < 20; i++) {
      const u = W / 20;
      rect(u * i, H * 0.21 - 3, u + 0.4, H * 0.109, i % 2 ? '#d05b36' : '#ffdda2', 5);
    }
    const name =
      phase === 7
        ? route === 'duo'
          ? '南风照相 · 冲印'
          : route === 'lab'
            ? '街坊冲印社'
            : '南风照相馆'
        : '老街照相馆';
    label(name, W * 0.5, H * 0.108, Math.min(24, W / 18), '#ffe7b2', 750);
    for (let a of [0.203, 0.795]) light(W * a, H * 0.33, s * 0.75);
    wallPhoto(W * 0.194, H * 0.505, 0.89 * s, 1, 0.05);
    wallPhoto(W * 0.79, H * 0.528, 0.82 * s, 2, -0.065);
    person(W * 0.412, H * 0.85, s * 0.9, 'you');
    person(W * 0.586, H * 0.85, s * 0.9, phase === 7 && route === 'lab' ? 'xu' : 'cen');
    timber(y, H - y, '#cf8750');
    pot(W * 0.085, H * 0.8, 0.95 * s);
    if (phase === 7 && route !== 'studio') printer(W * 0.826, H * 0.812, 0.91 * s);
    else camera(W * 0.8, H * 0.823, 0.85 * s);
    group(
      W * 0.46,
      H * 0.85,
      0.85 * s,
      () => {
        rect(-80, -28, 160, 62, '#fff0ce', 3);
        for (let a = 0; a < 4; a++) rect(-70, -19 + a * 12, a === 3 ? 80 : 130, 3, '#beaa7a', 1);
        arc(51, 10, 15, 0, T, '#c7472f', 2);
        label('印', 51, 10, 14, '#c7472f');
      },
      -0.12
    );
  }
  function premises() {
    const y = H * 0.676,
      s = Math.min(H / 310, W / 520);
    rect(0, 0, W, H, grad(0, y, '#203e42', '#b7824d'));
    const win = W * 0.49;
    rect(W * 0.361, H * 0.123, win, H * 0.53, '#492f27', 3);
    rect(
      W * 0.361 + 5,
      H * 0.123 + 6,
      win - 10,
      H * 0.53 - 12,
      grad(H * 0.12, y, phase === 4 ? '#2e5164' : '#dd8b52', phase === 4 ? '#946457' : '#ffca74')
    );
    oval(W * 0.68, H * 0.288, 18 * K, 18 * K, '#ffe7a0');
    for (let j = 0; j < 15; j++) {
      const x = W * 0.38 + j * W * 0.03,
        t = H * (0.4 + rnd() * 0.16);
      rect(x, t, W * 0.034, y - t - 9, '#2d4b48');
      for (let a = 0; a < 3; a++) if (rnd() < 0.74) rect(x + 2, t + 5 + a * 8, W * 0.014, 3, '#f6b960');
    }
    rect(W * 0.52, H * 0.124, 6, H * 0.535, '#483830');
    rect(W * 0.685, H * 0.124, 6, H * 0.535, '#483830');
    rect(W * 0.361, H * 0.361, win, 5, '#483830');
    light(W * 0.24, H * 0.151, 0.94 * s);
    light(W * 0.904, H * 0.155, 0.94 * s);
    timber(y, H - y, '#ce7c43');
    if (phase === 3) {
      printer(W * 0.22, y, 0.95 * s);
      pot(W * 0.91, y, 0.89 * s);
      group(
        W * 0.56,
        H * 0.718,
        Math.min(1.28, W / 410),
        () => {
          rect(-101, -45, 194, 107, '#6f3327', 2);
          rect(-101, -50, 194, 105, '#ffedc7', 2);
          for (let i = 0; i < 6; i++) rect(-87, -35 + i * 12, 121, 2, '#b49c72');
          keys(-4, -21, 1, 0.13);
        },
        -0.085
      );
    } else if (plant) {
      printer(W * 0.24, y, 1.17 * s);
      person(W * 0.491, H * 0.885, s, 'you');
      printer(W * 0.746, y, 0.94 * s);
      timber(H * 0.772, H * 0.23, '#bb7042');
      keys(W * 0.36, H * 0.841, 0.54 * s, 1.04);
      camera(W * 0.659, H * 0.844, 0.81 * s, -0.15);
    } else {
      person(W * 0.5, H * 0.865, s, 'you');
      cycle(W * 0.228, H * 0.71, 1.25 * s);
      pot(W * 0.883, H * 0.67, s);
      timber(H * 0.772, H * 0.23, '#bb7042');
      camera(W * 0.65, H * 0.836, 0.87 * s, 0.04);
    }
  }
  if (phase === 0 || phase === 8) {
    classPic(phase === 8);
    frame();
  } else if (phase === 1 || phase === 9 || phase === 11) polaroid(phase !== 1);
  else if (phase === 2 || phase === 10) {
    timber(0, H, '#925231');
    camera(W * 0.1, H * 0.57, S * 1.2, -0.25);
    pot(W * 0.937, H * 0.49, S * 1.4);
    if (phase === 10) rect(0, 0, W, H, '#49281c68');
  } else if (phase === 3 || phase === 4) premises();
  else if (phase === 5) bench();
  else shop();
}
