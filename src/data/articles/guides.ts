import { appleGiftCard } from './apple-gift-card.ts';

export const perfectPixel = {
  id: 'acd2e7ac80169f421de021c5eb09d7cb',
  updated: '2026-12-17',
  title: 'AI 一键生成游戏角色 8 向动画',
  summary: '逐帧看 PerfectPixel 的走路样片，切换八个方向检查镜像，学会配置生图服务、导出精灵图和导入 Godot。附可下载的 48 帧原创样例。',
  tags: ['PerfectPixel', '游戏开发', 'Godot'],
};

const guides = [
  { ...appleGiftCard, tags: ['美区苹果礼品卡', '闲鱼', 'ChatGPT'] },
  perfectPixel,
];

// Enrich published rows only. This lookup does not create a new route.
export function guideForArticle(id: string) {
  return guides.find(guide => guide.id === id);
}
