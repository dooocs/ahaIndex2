export interface WhiteNoiseTrackMeta {
  slug: string;
  title: string;
  author: string;
  source: string;
  src: string;
  duration: string;
  quality: string;
}

// Upload the MP4 to the website OSS bucket before adding its path here.
// Keep slugs lowercase kebab-case and stable: each track has a permalink at /white-noise/<slug>.
export const trackList = [
  {
    slug: 'kirin-camp-rain',
    title: '暴雨中使用三室充气帐篷露营',
    author: 'Kirin Camp',
    source: 'https://www.youtube.com/watch?v=S7QGFa7tchE',
    src: '/media/white-noise/kirin-camp-rain-1080p-3b0a67ca.mp4',
    duration: '34:10',
    quality: '1080p',
  },
  {
    slug: 'fireplace',
    title: '壁炉之夜，听柴火噼啪作响',
    author: 'Fireplace 4K',
    source: 'https://www.youtube.com/watch?v=mSX3OyW9Rao',
    src: '/media/white-noise/fireplace-30min-1080p60-483cb50e.mp4',
    duration: '30:00',
    quality: '1080p60',
  },
  {
    slug: 'go4x4-rain',
    title: '和两只狗在双层帐篷里听雨',
    author: 'Go4x4',
    source: 'https://www.youtube.com/watch?v=8-b_WRQo1TI',
    src: '/media/white-noise/go4x4-rain-1080p-2347c81b.mp4',
    duration: '31:14',
    quality: '1080p',
  },
] as const satisfies readonly WhiteNoiseTrackMeta[];

export type WhiteNoiseSlug = (typeof trackList)[number]['slug'];

export function whiteNoisePath(slug: string): string {
  return `/white-noise/${slug}`;
}

export const WHITE_NOISE_PATHS = trackList.map((track) => whiteNoisePath(track.slug)).sort();
