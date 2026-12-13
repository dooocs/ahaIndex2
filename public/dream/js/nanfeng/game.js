import { drawScene, lefts } from './art.js';
import { signature, snapshot, rewindTo, careers, fundsAt29, canKeepBoth, remaining } from './model.js';

export function mountStory(container, album, { close, onChange, moveToNext }) {
  container.innerHTML = `<div id="nf-oneprint" lang="zh-CN">
 <section class="nf-shell" aria-label="多洗一张">
  <div class="nf-bar"><span class="nf-logo">多洗一张</span><span class="nf-place"></span><button class="nf-close" type="button" aria-label="退出故事，回到星球" title="回到星球（Esc）">×</button></div>
  <div class="nf-visual">
   <canvas class="nf-img" role="img" aria-label="南风巷"></canvas>
   <div class="nf-over"></div>
   <div class="nf-flare"></div>
  </div>
  <div class="nf-under">
   <div aria-live="polite" aria-atomic="true"><div class="nf-title"></div><div class="nf-text"></div></div>
   <div class="nf-choose"></div>
  </div>
  <div class="nf-album" hidden></div><div class="nf-strip"><span class="nf-note"></span><div class="nf-pips" aria-hidden="true"></div></div>
 </section>
</div>`;
  const host = container.querySelector('#nf-oneprint'),
    q = (s) => host.querySelector(s),
    cv = q('.nf-img'),
    zone = q('.nf-visual'),
    over = q('.nf-over'),
    title = q('.nf-title'),
    detail = q('.nf-text'),
    note = q('.nf-note'),
    acts = q('.nf-choose'),
    pips = q('.nf-pips'),
    place = q('.nf-place');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tags = [
    '18 岁 · 南风巷',
    '18 岁 · 杂货铺',
    '26 岁 · 发薪日',
    '26 岁 · 老板的钥匙',
    '29 岁 · 周五傍晚',
    '29 岁 · 老照相馆',
    '29 岁 · 签约日',
    '40 岁 · 今天你当家',
    '40 岁 · 又是毕业季',
    '南风巷 · 合照',
    '南风巷 · 相片背面',
    '南风巷 · 旧相册',
  ];

  let { phase, roll, plant, date, seen, route, fair } = album.current;
  let photos = album.photos,
    spot = -1,
    msg = '',
    aim = phase === 8 ? 0.632 : 0.335,
    drag = null;
  const state = () => ({ phase, roll, plant, date, seen, route, fair });
  const paint = () => drawScene(cv, state(), team, viewfinder, aim);
  q('.nf-close').addEventListener('click', close);
  function save() {
    const next = snapshot(state(), photos);
    photos = next.photos;
    onChange(next);
  }

  const newEl = (tag, cl, t) => {
    const e = document.createElement(tag);
    if (cl) e.className = cl;
    if (t !== undefined) e.textContent = t;
    return e;
  };
  const button = (t, fn, cl = '') => {
    const e = newEl('button', cl, t);
    e.type = 'button';
    e.addEventListener('click', fn);
    return e;
  };
  const pill = (t) => {
    const e = newEl('span', 'nf-chip', t);
    over.append(e);
    return e;
  };
  function say(t, d, n) {
    title.textContent = t;
    detail.textContent = d;
    note.textContent = n;
  }
  function menu(...choices) {
    acts.style.setProperty('--n', choices.length);
    if (choices.length === 3) acts.classList.add('nf-three');
    for (const [label, sub, fn, hot] of choices) {
      const b = button('', fn, (sub ? 'nf-dual ' : '') + (hot ? 'nf-cta' : ''));
      b.append(newEl('span', '', label));
      if (sub) b.append(newEl('small', '', sub));
      acts.append(b);
    }
  }
  const funds = () => fundsAt29(state());
  const possible = () => canKeepBoth(state());
  const balance = () => remaining(state());
  function go(next, flash = false) {
    const focused = host.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    const before = phase;
    phase = next;
    msg = '';
    drag = null;
    save();
    render();
    container.scrollTop = 0;
    if (before < 9 && next === before + 1 && moveToNext(state())) return;

    if (!reduced) {
      if (flash) q('.nf-flare').animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 400, easing: 'ease-out' });
      else if (phase !== 0)
        cv.animate([{ transform: 'scale(1.028)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    }
    if (focused) {
      const b = host.querySelector('.nf-over button:enabled,.nf-choose button:enabled');
      if (b) b.focus({ preventScroll: true });
    }
  }
  function restore(life) {
    ({ roll, plant, date, seen, route, fair } = life);
    aim = life.phase === 8 ? 0.632 : 0.335;
    spot = -1;
    go(life.phase);
  }
  function rewind(age) {
    restore(rewindTo(state(), age));
  }
  function showBill() {
    const slip = newEl('div', 'nf-receipt');
    over.append(slip);
    const h = newEl('div', 'nf-r-title', '冲印厂结算单');
    h.append(newEl('small', '', '第 026 号'));
    slip.append(h);
    const head = newEl('div', 'nf-r-head');
    for (const k of ['项目', '原约定', '实际结算']) head.append(newEl('span', '', k));
    slip.append(head);
    [
      ['尺寸', '6 寸', '6 寸'],
      ['每张', '2.00 元', '1.80 元'],
      ['数量', '1 万张', '1 万张'],
    ].forEach((row, k) => {
      const b = button(
        '',
        () => {
          if (k === 1) {
            go(3);
            return;
          }
          detail.textContent = k === 0 ? '尺寸对得上，再看看每一张给了多少钱。' : '张数没少。你们谈好每张给两块。';
          b.classList.add('nf-checked');
        },
        'nf-r-line'
      );
      for (const w of row) b.append(newEl('span', '', w));
      b.setAttribute('aria-label', row[0] + '，约定' + row[1] + '，结算' + row[2]);
      slip.append(b);
    });
  }
  function look(k) {
    const first = !(seen & (1 << k));
    seen |= 1 << k;
    spot = k;
    save();
    render();
    if (first && !reduced)
      cv.animate([{ transform: 'translateY(3px)' }, { transform: 'translateY(0)' }], { duration: 210 });
    const b = over.querySelectorAll('button')[k];
    if (b) b.focus({ preventScroll: true });
  }
  function branch(invest) {
    route = invest;
    go(7);
  }
  function result() {
    const main = {
      lab: '你接了整条街的冲印单。当年压价的老板，今天也来排队拿号。',
      studio: '第一次来拍婚纱照的那对夫妻，今天抱着孩子回来了。',
      duo: '楼上的快门刚响，楼下已经开始出片。阿岑把两把钥匙都给了你。',
    }[route];
    const social = date
      ? '林晚挽住你，跟当年那张合照一样。'
      : roll === 'lin'
        ? '林晚从外地寄回了你们的合影。'
        : '老同学又来加印，还带了一袋热栗子。';
    const trainee = fair ? '小许设好定时，跑进了镜头。' : '小许在对街开了自己的店。';
    return { main, social, trainee };
  }
  function takePhoto() {
    const state = viewfinder();
    if (state.n < state.num) {
      msg = state.needRight ? '右边还有人没拍全，再往右挪一点。' : '左边还有人没拍全，再往左挪一点。';
      aimInfo();
      if (!reduced)
        cv.animate(
          [{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }],
          { duration: 170 }
        );
      return;
    }
    go(phase === 0 ? 1 : 9, true);
  }
  function viewfinder() {
    const last = phase === 8,
      wide = cv.clientWidth > 500;
    const half = last ? (wide ? 0.337 : 0.368) : wide ? 0.304 : 0.333,
      people = last ? team().map((p) => p[0]) : [0.375, 0.56, 0.745];
    const rad = last ? (wide ? 0.049 : 0.066) : wide ? 0.061 : 0.08;
    const n = people.filter((x) => x - rad >= aim - half - 0.001 && x + rad <= aim + half + 0.001).length;
    return { half, n, num: people.length, needRight: people.at(-1) + rad > aim + half };
  }
  function team() {
    const list = ['cen', 'you'];
    if (date) list.push('lin');
    if (fair) list.push('xu');
    return list.map((who, i) => [0.47 + (i - (list.length - 1) / 2) * 0.155, who]);
  }
  function moveAim(x) {
    const h = viewfinder().half;
    aim = Math.max(h + 0.012, Math.min(1 - h - 0.012, x));
    msg = '';
    aimInfo();
    paint();
  }
  function aimInfo() {
    const { n, num, needRight } = viewfinder(),
      good = n === num,
      final = phase === 8;
    const tag = over.querySelector('.nf-chip');
    if (tag) tag.textContent = n + ' / ' + num + ' 人入镜';
    title.textContent = final
      ? good
        ? '“这回把你也拍进去。”'
        : '“这张，摄影师也得来！”'
      : good
        ? '“齐了！一、二、三……”'
        : needRight
          ? '“最右边那位也付钱了！”'
          : '“左边的我呢？”';
    detail.textContent =
      msg ||
      (good
        ? final
          ? '定时器已经亮了。按下快门，坐回他们中间。'
          : '三位毕业生都在框里。按下快门，收下第一单。'
        : final
          ? result().trainee + ' 挪动白框，把大家都拍全。'
          : '大一兼职。拖动白框或点左右键，拍全三位学长。');
    if (final && !good && needRight === false && !msg) detail.textContent = result().trainee + ' 把白框往左挪一点。';
    if (!final && !good && !msg && !needRight) detail.textContent = '镜头有点偏右了。把白框往左挪一点。';
    cv.setAttribute(
      'aria-label',
      (final ? '二十二年后校门前的合照。' : '校门口，三位毕业生等你拍照。') +
        n +
        '人入镜。' +
        (good ? '可以拍摄。' : needRight ? '向右移。' : '向左移。')
    );
  }
  function cameraControls() {
    pill('');
    acts.classList.add('nf-cam');
    acts.style.removeProperty('--n');
    const l = button('向左移', () => moveAim(aim - 0.095)),
      r = button('向右移', () => moveAim(aim + 0.095));
    const b = button(phase === 8 ? '定时拍照' : '按快门', takePhoto, 'nf-shoot');
    acts.append(l, b, r);
    note.textContent = phase === 8 ? '南风巷 · 第 22 个夏天' : '第一单 · 毕业照 60 元';
    aimInfo();
  }
  function render() {
    place.textContent = tags[phase];
    const shelf = q('.nf-album');
    shelf.hidden = true;
    shelf.replaceChildren();
    over.replaceChildren();
    acts.replaceChildren();
    pips.replaceChildren();
    zone.classList.toggle('nf-business', phase === 6 || phase === 7);
    acts.className = 'nf-choose';
    zone.classList.toggle('nf-back', phase === 10);
    cv.className = 'nf-img' + (phase === 0 || phase === 8 ? ' nf-frame' : phase === 10 ? ' nf-shadow' : '');
    const step = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9][phase];
    for (let k = 0; k < 10; k++) pips.append(newEl('i', k < step ? 'nf-done' : k === step ? 'nf-now' : ''));
    if (phase === 0 || phase === 8) cameraControls();
    if (phase === 1) {
      pill('第一单到账  ＋60 元');
      say(
        '还可以免费多洗一张。',
        '同学林晚把相机翻过来。“你给别人拍了一整天，自己一张都没有。”',
        '18 岁 · 最后一张相纸'
      );
      menu(
        [
          '再印一张毕业照',
          '给班长，约好再拍',
          () => {
            roll = 'class';
            go(2);
          },
        ],
        [
          '和林晚拍一张',
          '她往你这边挪了挪',
          () => {
            roll = 'lin';
            go(2);
          },
        ]
      );
    }
    if (phase === 2) {
      showBill();
      say(
        '老板说，钱一分都没少。',
        '毕业后在冲印厂干了四年。点一下单子上跟约定不同的那一行。',
        roll === 'lin' ? '钱包里 · 一张双人照' : '通讯录里 · 班长的电话'
      );
    }
    if (phase === 3) {
      pill('一万张，少付了 2,000 元');
      say(
        '“嫌我给得少？五万，这厂归你。”',
        '老板要退休。算上今天到手的 1.8 万，你一共攒了 8 万。钥匙就在桌上。',
        '26 岁 · 手头 8 万'
      );
      menu(
        [
          '拿下这家厂',
          '花 5 万，明天你当老板',
          () => {
            plant = true;
            go(4);
          },
        ],
        [
          '拿钱走人',
          '留下 8 万，自己跑订单',
          () => {
            plant = false;
            go(4);
          },
        ]
      );
    }
    if (phase === 4) {
      pill(plant ? '厂里三年攒下 4 万' : '独立接单三年攒下 2 万');
      const extra = roll === 'class';
      say(
        plant ? '老板椅没坐热，先修了三年机器。' : '你把跑客户的单车骑坏了两辆。',
        extra
          ? '班长翻出了那张加印的照片，请你做同学会纪念册。这单又净赚 2 万。'
          : '林晚发来那张合照。“今晚去老地方吧。说好了，是约会。”',
        '29 岁 · 手头 ' + funds() + ' 万'
      );
      if (extra) menu(['收工，去看转让的老照相馆', '', () => go(5), true]);
      else
        menu(
          [
            '好，今晚见',
            '先把约会写进日历',
            () => {
              date = true;
              go(5);
            },
          ],
          [
            '还是当老朋友',
            '寄给她一张新照片',
            () => {
              date = false;
              go(5);
            },
          ]
        );
    }
    if (phase === 5) {
      const count = [1, 2, 4].filter((f) => seen & f).length;
      const bits = [
        ['老相机估价，才一万。', '镜头有划痕。老板指了指墙，说十二万买的是这家店。'],
        ['“你也被这破抽屉夹过手？”', '你和看店的阿岑同时托住抽屉。两张旧工牌掉出来了，你俩竟先后在南风杂货铺打过工。'],
        ['同一张凳子，坐了十一年。', '婚纱照里的两个人，后来怀里多了个孩子。墙上夹着他们明年的预约单。'],
      ];
      const f =
        spot === -1
          ? ['这间老照相馆，开价十二万。', '另一个来看店的人叫阿岑。她朝你招手，“过来看看，钱都花在哪儿了？”']
          : bits[spot];
      say(f[0], f[1], '查看店里 · ' + count + ' / 3');
      ['旧相机', '卡住的抽屉', '合照墙'].forEach((t, k) => {
        const done = (seen & (1 << k)) !== 0;
        const b = button(t, () => look(k), 'nf-touch' + (done ? ' nf-found' : ''));
        b.style.left = lefts[k] * 100 + '%';
        b.setAttribute('aria-label', t + (done ? '，已看过' : ''));
        over.append(b);
      });
      if (count === 3) menu(['听听阿岑的条件', '', () => go(6), true]);
    }
    if (phase === 6) {
      const money = funds(),
        opts = [];
      pill('你有 ' + money + ' 万  ·  店价 12 万');
      say(
        '“我出三万，跟你一起干。”',
        plant
          ? possible()
            ? '老同学那笔订单，刚好让你够钱留住厂子。要是全投进去，手头就不剩钱了。'
            : '你还差 2 万。卖掉厂里的设备，正好凑够。也可以留下机器，只做冲印。'
          : '阿岑想留下那些每年都回来的老客人。你也能自己开冲印厂，给她的照相馆供货。',
        '29 岁 · 签约前'
      );
      if (possible()) opts.push(['照相馆和厂都留', '你出 9 万，余 0 万', () => branch('duo')]);
      opts.push(
        [
          plant ? '卖机器，合开店' : '和阿岑合开店',
          plant ? '收回 2 万，再出 9 万' : '你出 9 万，余 ' + (money - 9) + ' 万',
          () => branch('studio'),
        ],
        [
          plant ? '换机器，只做冲印' : '自己开冲印厂',
          plant ? '花 2 万，阿岑给你长单' : '花 5 万，接下她的订单',
          () => branch('lab'),
        ]
      );
      menu(...opts);
    }
    if (phase === 7) {
      pill(careers[route] + ' · 十一年后');
      say(
        '结算单又来了。这次你签字。',
        result().main + ' 徒弟小许接了笔一万张的订单。你答应给她每张两块，表上却写着一块八。',
        '29 岁签约后余 ' + balance() + ' 万'
      );
      menu(
        [
          '改回两块',
          '付给小许 20,000 元',
          () => {
            fair = true;
            aim = 0.632;
            go(8);
          },
        ],
        [
          '照旧表签字',
          '付给小许 18,000 元',
          () => {
            fair = false;
            aim = 0.632;
            go(8);
          },
        ]
      );
    }
    if (phase === 9) {
      const r = result();
      pill('南风巷 · 合影留念');
      say(
        careers[route] + '，今天提前打烊。',
        r.trainee + r.social,
        '40 岁 · ' + (fair ? '按约付了两万' : '这次少付了两千')
      );
      shelf.hidden = false;
      shelf.append(button('下载合照', downloadPhoto, 'nf-export'));
      menu(['相册与重选', '', () => go(11)], ['翻到照片背面', '', () => go(10), true]);
    }
    if (phase === 10) {
      say('相片背面', '南风巷、角色关系、对白和两次结算均为虚构。', '南风巷 · 幕后手记');
      menu(['翻回合照', '', () => go(9)], ['再走一条路', '', () => go(11), true]);
      const loading = pill('正在翻开相片…');
      import('./back.js')
        .then(({ reverse }) => {
          if (phase !== 10 || !loading.isConnected) return;
          over.replaceChildren(reverse(plant));
          title.textContent = '两个人的往事，藏在这条巷子里。';
        })
        .catch(() => {
          if (loading.isConnected) loading.textContent = '未能加载，请翻回合照后再试。';
        });
    }
    if (phase === 11) {
      say('最想重来的是哪一年？', '回到当时重新决定，拍过的合照会留在相册里。', '南风巷 · 人生相册');
      showPhotos(shelf);
      menu(
        ['18 岁 · 第一张相纸', roll === 'class' ? '那年留给了全班' : '那年和林晚合了影', () => rewind(18)],
        ['26 岁 · 接不接厂', plant ? '那天拿了钥匙' : '那天离开了厂', () => rewind(26)],
        ['29 岁 · 要不要合伙', careers[route], () => rewind(29)],
        ['40 岁 · 再签一次', fair ? '那次按两元付' : '那次按一块八付', () => rewind(40)]
      );
    }
    if (phase !== 0 && phase !== 8)
      cv.setAttribute('aria-label', tags[phase] + '。' + title.textContent + detail.textContent);
    paint();
  }

  function downloadPhoto() {
    const canvas = document.createElement('canvas');
    drawScene(canvas, state(), team, viewfinder, aim);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.download = '南风巷-' + careers[route] + '.png';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }
  function showPhotos(shelf) {
    shelf.hidden = false;
    shelf.append(newEl('b', '', '已收藏 ' + photos.length + ' 张合照'));
    const row = newEl('div', 'nf-thumbs');
    for (const [i, p] of [...photos].reverse().entries()) {
      const b = button('', () => restore(p), 'nf-print');
      const saved = signature(p) === signature(state());
      if (saved) b.setAttribute('aria-current', 'true');
      const other = p.date ? '和林晚' : p.roll === 'class' ? '老同学' : '老友来信';
      b.append(
        newEl('b', '', photos.length - i + ' · ' + careers[p.route]),
        newEl('small', '', (p.plant ? '接厂' : '离职') + ' · ' + other + ' · ' + (p.fair ? '2 元' : '1.8 元'))
      );
      row.append(b);
    }
    shelf.append(row);
  }
  cv.addEventListener('pointerdown', (e) => {
    if (phase !== 0 && phase !== 8) return;
    const r = cv.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width;
    drag = { id: e.pointerId, first: x, s: aim };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = (e.clientX - cv.getBoundingClientRect().left) / cv.clientWidth;
    moveAim(drag.s + x - drag.first);
  });
  cv.addEventListener('pointerup', (e) => {
    if (
      drag &&
      e.pointerId === drag.id &&
      Math.abs((e.clientX - cv.getBoundingClientRect().left) / cv.clientWidth - drag.first) < 0.012
    )
      moveAim(drag.first);
    drag = null;
  });
  cv.addEventListener('click', (e) => {
    if (phase === 5 && e.offsetY > cv.clientHeight * 0.14)
      look(Math.max(0, Math.min(2, Math.floor((e.offsetX / cv.clientWidth) * 3))));
  });
  cv.addEventListener('pointercancel', () => {
    drag = null;
  });
  host.addEventListener('keydown', (e) => {
    if ((phase === 0 || phase === 8) && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      moveAim(aim + (e.key === 'ArrowRight' ? 0.095 : -0.095));
    }
  });

  const observer = new ResizeObserver(() => {
    if (!cv.clientWidth) return;
    if (phase === 0 || phase === 8) moveAim(aim);
    else paint();
  });
  observer.observe(cv);
  render();
  return {
    resume() {
      if (phase >= 10) go(9);
      else paint();
    },
  };
}
