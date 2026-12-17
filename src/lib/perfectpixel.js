export const labels = ['下', '右下', '右', '右上', '上', '左上', '左', '左下'];
export const arrows = ['↓', '↘', '→', '↗', '↑', '↖', '←', '↙'];
// PerfectPixel direction order, on the atlas from south through east.
export const directions = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
const suffixes = [...directions].sort((a, b) => b.length - a.length);

function validRect(r, width, height) {
  return r && [r.x, r.y, r.w, r.h].every(Number.isSafeInteger)
    && r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0
    && r.x + r.w <= width && r.y + r.h <= height;
}

// Inspect an untrusted local manifest. Never resolve URLs or read files named by it.
export function checkSheet(data, width, height, name) {
  if (!data?.sheet || !data.animations || typeof data.animations !== 'object' || Array.isArray(data.animations)) {
    throw Error('请选择 manifest 清单。精灵图同名的 Aseprite JSON 不含 animations 字段。');
  }
  const counts = new Map();
  let best;
  for (const key of Object.keys(data.animations)) {
    // Check longer suffixes first so walk-north-east is not classified as walk-north + east.
    const tail = suffixes.find(tag => key.endsWith('-' + tag));
    if (!tail) continue;
    const stem = key.slice(0, -tail.length - 1);
    if (!stem) continue;
    counts.set(stem, (counts.get(stem) || 0) + 1);
    if (!best || counts.get(stem) > counts.get(best)) best = stem;
  }
  if (!best) throw Error('没有找到带方向后缀的动作，例如 walk-south。请先导出一组八向动作。');
  const stem = counts.has('walk') ? 'walk' : best;
  const notes = new Set();
  const clips = [];
  const assigned = new Map();
  const missing = [];
  const invalid = [];
  if (data.sheet.width !== width || data.sheet.height !== height) {
    notes.add('图片实际为 ' + width + ' × ' + height + '，与清单声明的尺寸不同，请确认两份文件来自同次导出。');
  }
  if (data.sheet.image && data.sheet.image !== name) {
    notes.add('清单中的图片名与所选文件不同。使用自动导入器前，请将 sheet.image 改成实际 PNG 文件名。');
  }
  directions.forEach((dir, i) => {
    const clip = data.animations[stem + '-' + dir];
    const label = labels[i];
    if (!clip) return missing.push(label);
    const rects = clip.rects;
    if (!Array.isArray(rects) || !rects.length || rects.length > 100 || !rects.every(r => validRect(r, width, height))) {
      return invalid.push(label);
    }
    if (clip.frames !== rects.length) notes.add(label + '向声明帧数与切片数不同。');
    const validFps = Number.isFinite(clip.fps) && clip.fps > 0 && clip.fps <= 60;
    if (!validFps) notes.add(label + '向帧率异常，预览暂用 10 FPS。');
    if (stem === 'walk' && !clip.loop) notes.add(label + '向未开启循环，请核对。');
    for (const cell of rects) {
      const key = [cell.x, cell.y, cell.w, cell.h].join(',');
      if (assigned.has(key)) notes.add(label + '向与' + assigned.get(key) + '向使用了同一格，请核对。');
      assigned.set(key, label);
    }
    clips.push({ label, rects, fps: validFps ? clip.fps : 10 });
  });
  if (missing.length) notes.add('缺少方向　' + missing.join('、') + '。');
  if (invalid.length) notes.add('切片坐标不完整、数量异常或超出图集　' + invalid.join('、') + '。');
  if (new Set(clips.map(c => c.rects.length)).size > 1) {
    notes.add('不同方向的帧数不一致，检查是否漏选帧。');
  } else if (stem === 'walk' && clips.length && clips[0].rects.length !== 6) {
    notes.add('每个方向有 ' + clips[0].rects.length + ' 帧，和本文的 6 帧示例不同。如果自行改过设置可忽略。');
  }
  if (new Set(clips.map(c => c.fps)).size > 1) notes.add('各方向播放速度不同，请核对 FPS。');
  const total = clips.reduce((sum, clip) => sum + clip.rects.length, 0);
  return { stem: stem.slice(0, 64), clips, notes: [...notes], total };
}
