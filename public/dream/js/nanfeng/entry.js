// Mounted independently of WebGL: the camera also works on phones with 3D turned off.
import { locationOf, readAlbum, storageKey } from './model.js';

const launch = document.querySelector('#nf-launch');
const modal = document.querySelector('#nf-story');
const sub = launch.querySelector('small');
const query = new URLSearchParams(location.search);
let album,
  game,
  street,
  onFoot = false,
  pending = false,
  persistent = true;

try {
  album = readAlbum(localStorage.getItem(storageKey));
} catch {
  album = readAlbum(null);
  persistent = false;
}

const captions = [
  '拍毕业照',
  '最后的相纸',
  '核对账单',
  '拿不拿钥匙',
  '老朋友',
  '去看老店',
  '合伙开店',
  '老板签字',
  '定时合照',
  '人生相册',
];

function update() {
  sub.textContent = album.current.phase ? '继续 · ' + captions[album.current.phase] : '南风巷 · 开始故事';
  street?.update(locationOf(album.current), captions[album.current.phase], album.current);
}
function onChange(next) {
  album = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(album));
  } catch {
    persistent = false;
  }
  update();
  if (!persistent) modal.classList.add('nf-temporary');
}
function close() {
  onFoot = false;
  modal.close();
}
function moveToNext(current) {
  if (!onFoot || !street || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (!street.walk(locationOf(current))) return false;
  modal.close();
  return true;
}

export async function play(fromStreet = false) {
  if (pending || modal.open) return;
  pending = true;
  onFoot = fromStreet;
  street?.pause();
  modal.showModal();
  try {
    if (!game) {
      const { mountStory } = await import('./game.js');
      game = mountStory(modal, album, { close, onChange, moveToNext });
    } else game.resume();
    if (!persistent) modal.classList.add('nf-temporary');
    if (modal.open) modal.querySelector('.nf-close').focus({ preventScroll: true });
  } catch (error) {
    console.error('南风巷加载失败', error);
    modal.innerHTML =
      '<div class="nf-failed"><p>相册暂时没打开，进度还在。</p><button type="button">回到星球重试</button></div>';
    modal.querySelector('button').onclick = close;
  } finally {
    pending = false;
  }
}

export function connectStreet(api) {
  street = api;
  update();
}
export const inStory = () => modal.open;
export const readyForWorld = () =>
  !modal.open ? Promise.resolve() : new Promise((done) => modal.addEventListener('close', done, { once: true }));

launch.addEventListener('click', () => play());
modal.addEventListener('close', () => {
  if (!modal.open) document.activeElement?.blur();
});
modal.addEventListener('keydown', (e) => e.stopPropagation());
launch.hidden = query.get('planet') === 'ski';
update();
if (!launch.hidden && query.get('story') === 'nanfeng') play();
