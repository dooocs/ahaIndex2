import type { FeedPost } from './feed.ts';

// Public feed policy. Each entry is a literal keyword or phrase.
const FEED_BLOCKLIST = {
  '涉毒及毒品比喻': [
    '毒品', '吸毒', '贩毒', '販毒', '冰毒', '海洛因', '可卡因', '摇头丸', '搖頭丸',
    'cocaine', 'heroin', 'methamphetamine', 'hard drugs', 'illegal drugs', 'drug trafficking',
    'best drug on earth', 'best drug in the world', 'one hell of a drug',
    '違法薬物', '覚醒剤', 'コカイン', 'ヘロイン', '마약', '필로폰', '코카인',
  ],
  '色情与性招揽': [
    '色情', '裸聊', '约炮', '約炮', '成人视频', '成人視頻', '付费裸照', '付費裸照',
    'porn', 'porno', 'pornography', 'pornographic', 'send nudes', 'sex cam',
    'アダルト動画', '성인 동영상',
  ],
  '赌博推广': [
    '网络赌场', '網絡賭場', '網路賭場', '线上赌场', '線上賭場', '博彩开户', '博彩開戶', '下注返利', '赌博网站', '賭博網站',
    'online casino', 'online casinos', 'casino bonus', 'sportsbook bonus', 'オンラインカジノ', '온라인 카지노',
  ],
  '人身威胁与辱骂': [
    '杀你全家', '殺你全家', '去死吧', '操你妈', '操你媽', '傻逼',
    'kill yourself', 'kill your family', 'fuck you', 'motherfucker',
  ],
  '诈骗引流': [
    '刷单返利', '刷單返利', '垫付返佣', '墊付返佣', '墊付返傭', '跑分洗钱', '跑分洗錢',
    'guaranteed daily returns',
  ],
};

const terms = Object.values(FEED_BLOCKLIST).flat();
const latin = /\p{Script=Latin}/u;
// Fold spacing, dashes and middle dots, while keeping sentence punctuation.
const fold = (text: string) => text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s\p{Pd}_·・]+/gu, ' ');
const compactTerms = terms.filter(term => !latin.test(term)).map(term => fold(term).replaceAll(' ', ''));
const escapePattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordTerms = terms.filter(term => latin.test(term)).map(term => escapePattern(fold(term)));
// “heroin” matches beside Chinese text, but not inside “heroine”.
const latinWord = '[\\p{Script=Latin}\\p{M}\\p{N}]';
const wordPattern = wordTerms.length
  ? new RegExp(`(?<!${latinWord})(?:${wordTerms.join('|')})(?!${latinWord})`, 'iu')
  : null;

export function containsBlockedFeedTerm(text?: string): boolean {
  if (!text) return false;
  const normalized = fold(text);
  const compactText = normalized.replaceAll(' ', '');
  return Boolean(wordPattern?.test(normalized)) || compactTerms.some(term => compactText.includes(term));
}

export function isBlockedFeedPost(post: FeedPost, profileTag?: string): boolean {
  // Retiring a subscription leaves its current and archived posts in the database.
  if (post.author.toLowerCase() === 'fitness-yuri-yasui') return true;
  return [post.text_original, post.text_zh, post.display_name, post.author, post.fitness?.tag ?? profileTag]
    .some(containsBlockedFeedTerm) || post.media.some(media => containsBlockedFeedTerm(media.alt));
}
