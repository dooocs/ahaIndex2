// Every sum below is in fictional ten-thousands, at the time the lease is signed.
// Recalculate it from decisions. Opening a photo, retrying or resuming never credits an order twice.
export const careers = { duo: '前店后厂', studio: '南风照相馆', lab: '街坊冲印社' };
export const fundsAt29 = ({ plant, roll }) => (plant ? 8 - 5 + 4 : 8 + 2) + (roll === 'class' ? 2 : 0);
export const canKeepBoth = (life) => life.plant && fundsAt29(life) >= 12 - 3;
export function remaining(life) {
  const { route, plant } = life;
  if (!Object.hasOwn(careers, route) || (route === 'duo' && !canKeepBoth(life))) throw new Error('Unavailable route');
  const sale = route === 'studio' && plant ? 2 : 0;
  return fundsAt29(life) + sale - (route === 'lab' ? (plant ? 2 : 5) : 12 - 3);
}

export const blank = () => ({ phase: 0, roll: null, plant: false, date: false, seen: 0, route: '', fair: true });
export const storageKey = 'dream:nanfeng:v1';
export function locationOf({ phase, route }) {
  if (phase === 1 || phase === 4) return 'store';
  if (phase === 2 || phase === 3 || (phase === 7 && route === 'lab')) return 'factory';
  if (phase >= 5 && phase <= 7) return 'studio';
  return 'school';
}

// Replay the checkpoint *before* the next decision. Preserve previous relationships only
// if they already existed at that age. The photo's reverse is deliberately ephemeral.
export function rewindTo(life, age) {
  const { roll, plant, date, route } = life;
  if (age === 18) return blank();
  if (age === 26) return { ...blank(), phase: 3, roll };
  if (age === 29) return { ...blank(), phase: 4, roll, plant };
  if (age === 40) return { ...blank(), phase: 7, roll, plant, date, seen: 7, route };
  throw new Error('Unknown checkpoint');
}

function validated(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { phase, roll, plant, date, seen, route, fair } = raw;
  if (
    !Number.isInteger(phase) ||
    phase < 0 ||
    phase > 9 ||
    !Number.isInteger(seen) ||
    seen < 0 ||
    seen > 7 ||
    [plant, date, fair].some((value) => typeof value !== 'boolean')
  )
    return null;
  if (phase < 2 ? roll !== null : !['class', 'lin'].includes(roll)) return null;
  if ((plant && phase < 4) || (date && (phase < 5 || roll !== 'lin')) || (!fair && phase < 8)) return null;
  if ((phase < 5 && seen !== 0) || (phase > 5 && seen !== 7)) return null;
  if (phase < 7 ? route !== '' : typeof route !== 'string' || !Object.hasOwn(careers, route)) return null;
  if (route === 'duo' && !canKeepBoth(raw)) return null;
  return { phase, roll, plant, date, seen, route, fair };
}

export function signature({ roll, plant, date, route, fair }) {
  return [roll, +plant, +date, route, +fair].join('/');
}

export function snapshot(life, photos) {
  const current = validated({ ...life, phase: Math.min(9, life.phase) });
  if (!current) throw new Error('Invalid story state');
  if (current.phase === 9 && !photos.some((photo) => signature(photo) === signature(current))) {
    photos = [...photos, current];
  }
  return { current, photos };
}

export function readAlbum(serialized) {
  let data;
  try {
    data = JSON.parse(serialized);
  } catch {
    /* invalid or pre-release save */
  }
  const unique = new Map();
  if (Array.isArray(data?.photos))
    for (const raw of data.photos.slice(-26)) {
      const photo = validated(raw);
      if (photo?.phase === 9) unique.set(signature(photo), photo);
    }
  return snapshot(validated(data?.current) || blank(), [...unique.values()]);
}
