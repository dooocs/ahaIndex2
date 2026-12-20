import { LEI_JUN_PORTRAIT } from './people-portrait-credits.ts';

export interface ReasonSource {
  title: string;
  url: string;
}

interface DirectoryEditorial {
  reason: string;
  take?: string;
  reasonSource?: ReasonSource;
  usePortraitOnDetail?: boolean;
  portrait: typeof LEI_JUN_PORTRAIT;
}

/** 人生长卷（灯塔人物）在目录里的推荐顺序。 */
export const LIGHTHOUSE_ORDER: readonly string[] = [
  'lei-jun',
  'jensen-huang',
  'lisa-su',
  'elon-musk',
  'warren-buffett',
  'charlie-munger',
  'cristiano-ronaldo',
  'karl-bushby',
  'xu-xiake',
];

// 入选理由和目录用的授权肖像。站主上传的照片优先使用。
export const directoryEditorial: Readonly<Record<string, DirectoryEditorial | undefined>> = {
  'lei-jun': {
    reason: '优秀的企业赚取利润，伟大的企业赢得人心。',
    take: '从金山十六年到小米十六年，雷军的主线不是一夜成名，而是把一件事做够长。经历过盘古组件失败、卓越网出售与供应链低谷，他每次转弯都留在牌桌上，把长期兑现攒成了护城河。',
    portrait: LEI_JUN_PORTRAIT,
  },
  'elon-musk': {
    reason: '悲观没有意义。我宁愿乐观一点，哪怕最后看错，也不愿悲观地看对。',
    portrait: {
      src: '/people/portraits/elon-musk.jpg',
      credit: 'Duncan.Hull',
      source: 'https://commons.wikimedia.org/wiki/File:Elon_Musk_Royal_Society_(cropped).jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  'jensen-huang': {
    reason: '真正让人走远的，是在一次次挫折和痛苦中磨出来的韧性。',
    portrait: {
      src: '/people/portraits/jensen-huang.jpg',
      credit: 'Anders Eidesvik',
      source: 'https://commons.wikimedia.org/wiki/File:Jensen_huang_stanford_2026-04-30_010_(cropped).jpg',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
  },
  'lisa-su': {
    reason: 'AI 无法决定哪些问题值得解决。',
    reasonSource: {
      title: '苏姿丰的 MIT 毕业演讲（2026）',
      url: 'https://news.mit.edu/2026/commencement-address-lisa-su-0528',
    },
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
  'liu-zhenyun': {
    reason: '他写尽了人和人之间的家常话，也写出了遇到一个说得着的人有多难得。',
    portrait: {
      src: 'https://upload.wikimedia.org/wikipedia/commons/5/5d/%E5%88%98%E9%9C%87%E4%BA%91_20251005_153826.jpg',
      credit: 'Auongkinghe',
      source: 'https://commons.wikimedia.org/wiki/File:%E5%88%98%E9%9C%87%E4%BA%91_20251005_153826.jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
  'warren-buffett': {
    reason: '他把自己买错一家纺织厂的经过，写进了五十年后的股东信。',
    usePortraitOnDetail: true,
    portrait: {
      src: '/people/portraits/warren-buffett.jpg',
      credit: '美国白宫，Nagae Iku 裁切',
      source: 'https://commons.wikimedia.org/wiki/File:Warren_Buffett_in_2010_(cropped_2).jpg',
      license: '公有领域',
      licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    },
  },
  'charlie-munger': {
    reason: '一盒巧克力值多少钱？他让巴菲特看见了账本上没有的东西。',
    usePortraitOnDetail: true,
    portrait: {
      src: '/people/portraits/charlie-munger.jpg',
      credit: 'Nick',
      source: 'https://commons.wikimedia.org/wiki/File:Charlie_Munger_(cropped).jpg',
      license: 'CC BY 2.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    },
  },
};
