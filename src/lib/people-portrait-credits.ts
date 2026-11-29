import { CONSOLIDATED_ORIGIN } from './consolidated-supabase.ts';

export interface PortraitCredit {
  src: string;
  credit: string;
  source: string;
  license?: string;
  licenseUrl?: string;
}

export const LEI_JUN_PORTRAIT = {
  src: CONSOLIDATED_ORIGIN + '/storage/v1/object/public/people-portraits/lei-jun/a7ddee9d-507f-49c2-8a92-c973e0d3426f.jpg',
  credit: '摄影 Samar Shamoon，© WIPO',
  source: 'https://www.flickr.com/photos/wipo/53990684257/',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
} satisfies PortraitCredit;

export const leiJunPortraits: PortraitCredit[] = [
  LEI_JUN_PORTRAIT,
  {
    src: CONSOLIDATED_ORIGIN + '/storage/v1/object/public/people-portraits/lei-jun/db5f0937-0f44-4723-a412-d1de2483f082.jpg',
    credit: '雷军微博头像（2026 年 9 月）',
    source: 'https://www.sina.cn/news/detail/5340498098390184.html',
  },
];

export function leiJunPortraitCredit(src: string | null): PortraitCredit | null {
  return leiJunPortraits.find((portrait) => portrait.src === src) ?? null;
}
