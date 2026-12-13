// A strip parallel to the home fence. Stay on the pavement north of the 1314 bus lane.
export const streetLots = [
  { id: 'school', x: -5.25, width: 3.45, name: '南风学院', color: 0xad4831, fascia: '#1f514b' },
  { id: 'store', x: -9.35, width: 3.7, name: '南风杂货', color: 0xe9ba7f, fascia: '#ae4a31' },
  { id: 'factory', x: -13.85, width: 4.4, name: '南风冲印厂', color: 0x8fadb2, fascia: '#355465' },
  { id: 'studio', x: -18.3, width: 3.8, name: '老街照相馆', color: 0xf0cb93, fascia: '#18564e' },
];

export function buildStreet({ at, sign, avatar, pose }) {
  const cream = 0xffe2a0,
    teal = 0x23484a;
  const people = [];
  const signs = {};
  for (const lot of streetLots) {
    const { id, x, width: w, color, name, fascia } = lot;
    const k = at(x, 2.49);
    k.box(w + 0.16, 0.12, 1.92, 0xc6aa89, 0, 0.02, 0.11);
    if (id === 'school') {
      k.box(w - 0.2, 1.65, 0.2, 0xf6d49a, 0, 0.82, -0.58);
      for (const d of [-1, 1]) {
        k.box(0.28, 2.29, 0.43, color, d * 1.25, 1.13, 0);
        k.box(0.41, 0.23, 0.56, 0x896759, d * 1.25, 0.12, 0);
        k.cyl(0.15, 0.15, 0.29, 0xe76632, d * 0.96, 1.68, 0.15, 8);
        k.cyl(0.06, 0.06, 0.17, cream, d * 0.96, 1.86, 0.15, 6);
      }
      k.box(w - 0.2, 0.3, 0.55, color, 0, 2.09, 0);
      k.box(w, 0.14, 0.85, teal, 0, 2.31, 0);
      k.box(w - 0.49, 0.13, 0.56, 0x3e6060, 0, 2.435, 0);
      for (let j = -4; j <= 4; j++) k.box(0.09, 1.44, 0.09, teal, j * 0.25, 0.76, -0.44);
      k.place(sign(name, 1.94, 0.43, fascia, '#ffe69a'), 0, 2.07, 0.29);
    } else {
      const industrial = id === 'factory';
      k.box(w, 2.34, 1.48, color, 0, 1.13, 0);
      k.box(w + 0.16, 0.13, 1.63, teal, 0, 2.36, 0);
      k.box(w - 0.22, 1.46, 0.07, teal, 0, 0.82, 0.77);
      for (let j = -2; j <= 2; j++) {
        k.box(w * 0.17, 1.14, 0.065, j === 0 ? 0x3c5d55 : 0x98bab4, j * w * 0.18, 0.88, 0.82);
        if (j && !industrial) {
          k.box(0.43, 0.49, 0.04, cream, j * w * 0.18, 0.92, 0.87, {}, 0.04 * j);
          k.box(0.34, 0.32, 0.04, j % 2 ? 0xc86b4b : 0x366560, j * w * 0.18, 0.96, 0.9);
          k.ball(0.067, 0xffcf80, j * w * 0.18 + 0.045, 1.016, 0.922);
        }
      }
      k.box(0.04, 0.33, 0.065, cream, 0.17, 0.76, 0.91);
      if (industrial) {
        k.box(1.15, 0.46, 0.73, 0xcddad2, -0.91, 2.62, 0);
        for (let j = 0; j < 5; j++) k.box(0.04, 0.26, 0.04, teal, -1.22 + 0.16 * j, 2.62, 0.38);
      } else {
        for (let j = 0; j < 13; j++) {
          const fabric = j % 2 ? cream : id === 'store' ? 0xcb583e : 0x207267;
          k.box(w / 13, 0.09, 0.48, fabric, ((j - 6) * w) / 13, 1.69, 0.96);
          k.box(w / 13, 0.165, 0.08, fabric, ((j - 6) * w) / 13, 1.59, 1.18);
        }
      }
      k.place(sign(name, w * 0.76, 0.48, fascia, '#fff1c9'), 0, 2.02, 0.76);
      if (id === 'studio') {
        for (const [code, caption] of [
          ['studio', '南风照相馆'],
          ['duo', '南风照相 · 冲印'],
        ]) {
          const replacement = sign(caption, w * 0.76, 0.48, fascia, '#fff1c9');
          k.place(replacement, 0, 2.02, 0.777);
          replacement.visible = false;
          signs[code] = replacement;
        }
      }
    }
    // A different resident at each door. Use the same local avatar rig as other visitors.
    const actor = avatar(id);
    actor.root.rotation.y = 0.52;
    at(x - 0.77, 3.73).place(actor.root);
    people.push(actor);
  }
  return {
    update(life) {
      for (const [code, mesh] of Object.entries(signs)) mesh.visible = life.route === code;
    },
    tick(t, near) {
      for (let j = 0; j < people.length; j++) {
        const actor = people[j];
        actor.root.visible = near;
        if (!near) continue;
        pose(actor, 0, 0, t + j, false);
        actor.armR.rotation.z = -0.45 - 0.22 * Math.cos(2 * t + j);
      }
    },
  };
}
