import { LEI_JUN_PORTRAIT } from './people-portrait-credits.ts';

interface DirectoryEditorial {
  reason: string;
  portrait: typeof LEI_JUN_PORTRAIT;
}

// 入选理由和目录用的授权肖像。站主上传的照片优先使用。
export const directoryEditorial: Readonly<Record<string, DirectoryEditorial | undefined>> = {
  'lei-jun': {
    reason: '他把对产品的较真变成普通人买得起的好技术，让长期主义有了具体的样子。',
    portrait: LEI_JUN_PORTRAIT,
  },
  'elon-musk': {
    reason: '他把许多人觉得不可能的事做成了，也让人追问改变世界的野心会带来什么代价。',
    portrait: {
      src: '/people/portraits/elon-musk.jpg',
      credit: 'Duncan.Hull',
      source: 'https://commons.wikimedia.org/wiki/File:Elon_Musk_Royal_Society_(cropped).jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  'jensen-huang': {
    reason: '他在需求出现之前押注加速计算，把一个需要多年才兑现的判断做成了基础设施。',
    portrait: {
      src: '/people/portraits/jensen-huang.jpg',
      credit: 'Anders Eidesvik',
      source: 'https://commons.wikimedia.org/wiki/File:Jensen_huang_stanford_2026-04-30_010_(cropped).jpg',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
  },
  'lisa-su': {
    reason: '她把一家公司的翻盘，拆成了每一代芯片都要比上一代做得更好。',
    portrait: {
      src: '/people/portraits/lisa-su.jpg',
      credit: 'Andrew Lih (Fuzheado)',
      source: 'https://commons.wikimedia.org/wiki/File:SXSW-2024-alih-OB7A0861-Lisa_Su_(cropped).jpg',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
  },
  'cristiano-ronaldo': {
    reason: '他把巅峰拉得足够长，让人看清天赋之外，那些日复一日的训练有多重要。',
    portrait: {
      src: '/people/portraits/cristiano-ronaldo.jpg',
      credit: 'Анна Нэсси',
      source: 'https://commons.wikimedia.org/wiki/File:Cristiano_Ronaldo_2018_(4x5_cropped).jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  'karl-bushby': {
    reason: '他用 28 年走回了家，把一个大承诺拆成了每天脚下的一小段路。',
    portrait: {
      src: '/people/portraits/karl-bushby.jpg',
      credit: 'Hullian111',
      source: 'https://commons.wikimedia.org/wiki/File:Karl_Bushby,_Kingston_upon_Hull_Nov26_(cropped).jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
  'xu-xiake': {
    reason: '他把亲脚走过的山河写下来，让后人看见，许多问题要到现场才有答案。',
    portrait: {
      src: '/people/portraits/xu-xiake.png',
      credit: '庐山博物馆藏画像，Mountain 摄制',
      source: 'https://commons.wikimedia.org/wiki/File:Xu_Xiake.png',
      license: '公有领域',
      licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    },
  },
};
