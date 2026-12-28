// お品書きと、お客さんの言葉。
export const PEOPLE = {
  master: '大将(あなた)',
  boss: '現場監督',
  writer: '食通の小説家',
  beast: '怪獣',
  architect: '一級建築士',
  termite: 'シロアリのご隠居',
  agent: '黒服の客',
};

// mm: 注文の厚さ / hard: 切るのに要る手間 / up: 顔を近づける高さ(m)
export const COURSE = [
  {
    id: 'yakko', part: '先付', name: '石こうボードの冷奴', matter: 'drywall', tint: [0.72, 0.69, 0.63], seed: 5,
    who: 'boss', n: 3, mm: 12.5, hard: 1, grit: 'chalk', up: 0.004, bite: 'サクッ', crunch: 'crisp',
    order: ['大将、いつもの冷奴。', '厚さは 12.5 ミリ。現場じゃ、それ以外は認めん。'],
    note: '12.5 ミリで三切れ',
    see: ['うむ。白い。', '紙の耳が、ちゃんと残ってる。わかってるねえ。', '……石こうの気泡。ここに、うまみがたまるんだ。'],
    good: '寸法どおり。このまま壁に貼れる。……貼らずに食うけどな。',
    ok: '味はいい。ただ、これだと継ぎ目に段差が出る。',
    bad: '大将。これは、パテで埋めるやつだ。',
  },
  {
    id: 'toro', part: 'お造り', name: '断熱材の大トロ 炙り', matter: 'batt', tint: [0.90, 0.26, 0.27], seed: 5,
    who: 'writer', n: 4, mm: 15, hard: 0.7, grit: 'fluff', up: 0.013, close: [0.17, 0.10, 0.060], bite: 'ふわっ', crunch: 'soft',
    order: ['今日の大トロは、どこの壁かね。', '皮目だけ、さっと炙ってくれたまえ。身は桃色のままで。'],
    note: '15 ミリで四切れ、皮目を炙り',
    finish: [{ tool: 'torch', lo: 0.10, hi: 0.27, name: '炙り', aim: '皮がきつね色になるまで' }],
    see: ['ほう……。この、桃色。', '脂が、いや、繊維が、きらきらと立っている。', '空気だ。わたしは今、空気の層を見ている。'],
    good: '口のなかが、あたたかい。断熱等級でいえば、7。',
    ok: '悪くない。だが、すきま風を感じる一皿だ。',
    bad: 'これは文学ではない。火災だ。',
  },
  {
    id: 'niji', part: '焼物', name: '鋼材の炙り 虹仕立て', matter: 'steel', tint: [1, 1, 1], seed: 12,
    who: 'beast', n: 3, mm: 20, hard: 3.0, grit: 'steel', up: 0.013, bite: 'ガキン', crunch: 'metal',
    order: ['ガオ。(厚切りで頼む)', 'ガオオ。(焼き色は、青くなるまで)'],
    note: '20 ミリで三切れ、青くなるまで炙り',
    finish: [{ tool: 'torch', lo: 0.23, hi: 0.40, name: '焼き色', aim: '金色を過ぎて、青くなるまで', slow: 0.8 }],
    see: ['ガ……。(この青……)', 'ガオ……。(さびの、いい香り……)', '…………。(思い出の橋の味がする)'],
    good: 'ガオーッ！(昔こわしたビルより、うまい！)',
    ok: 'ガオ。(うまいが、電波塔ほどではない)',
    bad: 'グルル……。(これは、ただの資材だ)',
    near: 'お客さん、近いです。あと、大きいです。',
  },
  {
    id: 'nikogori', part: '煮物', name: 'コンクリートの煮こごり', matter: 'concrete', tint: [1, 1, 1], seed: 8,
    who: 'architect', n: 4, mm: 9, hard: 2.2, grit: 'stone', up: 0.004, bite: 'ゴリッ', crunch: 'stone',
    order: ['打ちたてのコンクリートを、薄めに。', '水を、はけでひと塗り。塗り残しは、いやだな。'],
    note: '9 ミリで四切れ、水をひと塗り',
    finish: [{ tool: 'brush', name: 'つや', aim: 'まんべんなく、しっとりするまで' }],
    see: ['いいね。骨材の散り方に、意図がある。', '砂と、砂利と、セメント。これは……和え物だね。', 'この気泡。きみ、計画どおりかい？'],
    good: '引き算の味だ。構造計算が、いらない。',
    ok: 'おいしい。けど、少しだけ、かぶり厚が気になる。',
    bad: 'ここ、打ち直しで。',
  },
  {
    id: 'yuka', part: '進肴', name: '廊下の床板 三十年熟成', matter: 'floorboard', tint: [1.0, 0.92, 0.80], seed: 3,
    who: 'termite', n: 4, mm: 7, hard: 1.4, grit: 'wood', up: 0.004, bite: 'ポリポリ', crunch: 'wood',
    order: ['若い板は、歯に青くてのう。', '三十年ほど寝かせたのを、薄うく切ってくれんか。'],
    note: '三十年寝かせて、7 ミリで四切れ',
    before: { tool: 'age', years: 30, name: '熟成', aim: 'ボタンを押しているあいだ、年月が過ぎる' },
    see: ['ほっほ。年輪が、みっしりと。', 'この木はな、南向きの斜面で育っとる。', '……おや。ここに、じいさまの歯形が。'],
    good: 'うまい。柱まで、いただきたいのう。',
    ok: 'ふむ。もう少し、人に踏まれておると良いのう。',
    bad: 'これは……薬剤の味がするのう……。',
    after: '柱は、やめてください。',
  },
  {
    id: 'yokan', part: '甘味', name: 'れんがの羊羹', matter: 'brick', tint: [0.13, 0.035, 0.022], seed: 5,
    who: 'agent', n: 5, mm: 14, hard: 1.8, grit: 'stone', up: 0.004, bite: 'ザクッ', crunch: 'brick',
    order: ['……。', '……れんがの羊羹を。五切れ、寸分たがわず、同じ厚さで。', '軽く炙って、つやを出して。……ただの、客だ。'],
    note: '14 ミリで五切れ、軽く炙って、つやを出す',
    finish: [
      { tool: 'torch', lo: 0.07, hi: 0.24, name: '炙り', aim: '香りがたつくらい、軽く' },
      { tool: 'brush', name: 'つや', aim: 'まんべんなく、しっとりするまで' },
    ],
    see: ['……。', '…………。', '………………。(メモを取っている)'],
    good: '…………。(静かに、手帳を閉じた)',
    ok: '……。(手帳に、小さく丸をつけた)',
    bad: '……。(手帳の、あるページを破った)',
    near: 'お客さん、近いです。……近いです。',
  },
];

export const NEAR = 'お客さん、近いです。';

export const YEARS = [
  [0, '新品。木の香りがする'],
  [3, '引っ越しの荷物が、角にぶつかる'],
  [8, '子どもが、廊下を走りはじめる'],
  [14, '反抗期。足音が大きい'],
  [20, '子どもが、家を出る'],
  [27, 'ひとりで、ゆっくり歩く足音'],
  [30, '孫が、廊下を走りはじめる'],
  [36, '夜中に、床が鳴る'],
  [45, '古民家カフェの話が来る'],
  [60, '文化財の話が来る'],
  [80, 'もう、だいたい土'],
];

export const RANKS = [
  [24, '人間国宝(建造物の部)', '本物の板前。いつも、板の前にいる。'],
  [20, '一級 板前施工管理技士', '包丁の先に、図面が見えている。'],
  [15, '二級 板前', '切り口に、仕事がある。'],
  [9, '見習い大工', '筋はいい。のこぎりを渡されている。'],
  [0, '資材置き場', 'まずは、材料と仲よくなるところから。'],
];

export const AWARD = [
  '調査の結果、当店をここに認定する。',
  'なお、F☆☆☆☆ は「ホルムアルデヒドの発散が少ない建材」を示す等級であり、味とは、いっさい関係がない。',
];

// まかない: 好きな材料を、好きなように。
export const PANTRY = [
  ...COURSE.map(({ id, name, matter, tint, seed, hard, grit, bite, crunch }) => ({ id, name: name.replace(/ (炙り|虹仕立て|三十年熟成)$/, ''), matter, tint, seed, hard, grit, bite, crunch })),
  { id: 'kakiage', name: 'OSB のかき揚げ', matter: 'osb', tint: [1, 1, 1], seed: 4, hard: 1.3, grit: 'wood', bite: 'サクサク', crunch: 'crisp' },
  { id: 'baum', name: '松のバウムクーヘン', matter: 'pine', tint: [1, 1, 1], seed: 9, hard: 1.2, grit: 'wood', bite: 'もぐ', crunch: 'wood' },
  { id: 'musubi', name: '御影石の塩むすび', matter: 'granite', tint: [0.44, 0.31, 0.235], seed: 6, hard: 2.8, grit: 'stone', bite: 'ガリッ', crunch: 'stone' },
  { id: 'mille', name: '割り肌石のミルフィーユ', matter: 'stone', cut: 2, tint: [0.30, 0.255, 0.20], seed: 7, hard: 2.0, grit: 'stone', bite: 'ザクザク', crunch: 'brick' },
  { id: 'salmon', name: 'カーペットの鮭とば', matter: 'carpet', tint: [0.62, 0.20, 0.10], seed: 2, hard: 0.8, grit: 'fluff', bite: 'もさっ', crunch: 'soft' },
  { id: 'senbei', name: 'タイルの砂糖がけ', matter: 'tile', cut: 2, tint: [0.80, 0.80, 0.78], seed: 3, hard: 1.6, grit: 'chalk', bite: 'パリン', crunch: 'crisp' },
];
