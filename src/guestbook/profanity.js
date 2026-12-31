const CHINESE_TERMS = [
  '操你妈', '操你媽', '操你', '肏你', '我操', '卧槽', '臥槽', '草泥马', '草泥馬', '草你妈', '草你媽', '艹你',
  '傻逼', '傻屄', '沙比', '煞笔', '煞筆', '脑残', '腦殘', '智障', '白痴', '白癡', '废物', '廢物', '垃圾东西',
  '贱人', '賤人', '贱货', '賤貨', '骚货', '騷貨', '骚逼', '騷逼', '烂货', '爛貨', '烂人', '爛人', '人渣', '败类', '敗類', '婊子', '妓女', '嫖娼', '卖淫', '賣淫', '强奸', '強姦', '轮奸', '輪姦', '迷奸', '迷姦',
  '色情', '黄片', '黃片', '黄图', '黃圖', '裸聊', '裸照', '做爱', '做愛', '性交', '口交', '肛交', '鸡巴', '雞巴', '屌毛',
  '滚蛋', '滾蛋', '王八蛋', '混蛋', '杂种', '雜種', '狗东西', '狗東西', '狗儿子', '狗兒子', '狗崽子', '狗日的', '狗杂种', '狗雜種', '狗逼', '狗b', '狗娘养的', '狗娘養的', '猪狗不如', '豬狗不如', '畜生', '去死', '死全家', '全家死',
  '不得好死', '断子绝孙', '斷子絕孫', '他妈的', '他媽的', '你妈的', '你媽的', '妈的', '媽的', '妈逼', '媽逼', '你妈死了', '你媽死了',
];

const ENGLISH_TERMS = [
  'fuck', 'fucking', 'fucked', 'fucker', 'motherfucker', 'motherfucking', 'shit', 'shitty', 'bullshit',
  'bitch', 'bitches', 'bastard', 'asshole', 'dickhead', 'cunt', 'slut', 'whore', 'porn', 'porno',
  'pussy', 'dildo', 'nigger', 'nigga', 'faggot', 'retard', 'retarded', 'rapist', 'molest', 'pedophile',
  'blowjob', 'handjob', 'jizz', 'twat', 'wank', 'prick', 'ass', 'cock', 'dick', 'cum', 'rape',
];

const BOUNDARY_ONLY_ENGLISH = new Set(['ass', 'cock', 'dick', 'cum', 'rape', 'twat', 'wank', 'prick', 'hell', 'damn']);
const COMPACT_ENGLISH_CORE = ['fuck', 'shit', 'bitch', 'cunt', 'whore', 'asshole', 'bastard', 'motherfuck'];
const PINYIN_ABBREVIATIONS = ['cnm', 'nmsl', 'mlgb', 'wcnm', 'rnm', 'nmb', 'tmd', 'tnnd', 'sb', 'jb'];
const LEET_MAP = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i' };

export const PROFANITY_LISTS = Object.freeze({
  chinese: CHINESE_TERMS,
  english: [...ENGLISH_TERMS, 'hell', 'damn'],
  pinyin: PINYIN_ABBREVIATIONS,
});

function normalizeProfanityText(value) {
  return Array.from(String(value ?? '').normalize('NFKC').toLowerCase())
    .map((char) => LEET_MAP[char] ?? char)
    .join('')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const ENGLISH_BOUNDARY_PATTERN = new RegExp(
  `(?:^|[^a-z])(?:${ENGLISH_TERMS.concat(['hell', 'damn']).map(escapeRegExp).join('|')})(?:$|[^a-z])`,
  'i'
);
const PINYIN_BOUNDARY_PATTERN = new RegExp(
  `(?:^|[^a-z])(?:${PINYIN_ABBREVIATIONS.map(escapeRegExp).join('|')})(?:$|[^a-z])`,
  'i'
);

export function containsProfanity(value) {
  const normalized = normalizeProfanityText(value);
  const collapsed = normalized.replace(/([a-z])\1+/g, '$1');
  const latinSpaced = `${normalized} ${collapsed}`;

  if (ENGLISH_BOUNDARY_PATTERN.test(latinSpaced)) return true;
  if (PINYIN_BOUNDARY_PATTERN.test(latinSpaced)) return true;

  const compactAll = collapsed.replace(/[^a-z0-9\u3400-\u9fff]/g, '');
  const compactLatin = compactAll.replace(/[^a-z]/g, '');
  if (COMPACT_ENGLISH_CORE.some((term) => compactLatin.includes(term))) return true;

  const compactChinese = compactAll.replace(/[^a-z\u3400-\u9fff]/g, '');
  if (CHINESE_TERMS.some((term) => compactChinese.includes(term))) return true;

  return /傻[比b屄逼]|傻\s*[bB]/.test(compactAll);
}

