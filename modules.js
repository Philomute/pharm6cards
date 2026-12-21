/* 药理学六格卡 -- 模块清单（19个模块；星级由数据或本表补充） */
(function (root) {
  'use strict';

  const starMap = {
    '01': {
      'pilocarpine': 2, 'neostigmine': 3, 'atropine': 3, 'norepinephrine': 3, 'epinephrine': 3, 'propranolol': 3,
      'compare-catecholamines': 3, 'compare-antimuscarinics': 3, 'compare-atropine-dose': 3,
      'concept-dose-response': 3, 'concept-receptor': 3, 'concept-adme': 2, 'concept-safety': 2
    },
    '02': {
      'm02-suxamethonium': 3, 'm02-tubocurarine': 2, 'm02-phentolamine': 3, 'm02-phenoxybenzamine': 2,
      'm02-compare-nmj': 3, 'm02-compare-alpha': 2, 'm02-concept-nmj': 2, 'm02-concept-beta-blockers': 3
    },
    '03': {
      'm03-diazepam': 3, 'm03-phenobarbital': 2, 'm03-phenytoin': 3, 'm03-carbamazepine': 3,
      'm03-ethosuximide': 3, 'm03-valproate': 3, 'm03-magnesium': 2,
      'm03-compare-bz-barb': 2, 'm03-compare-epilepsy': 3,
      'm03-concept-gaba': 2, 'm03-concept-epilepsy-principles': 3
    },
    '04': {
      'm04-levodopa': 3, 'm04-carbidopa': 3, 'm04-bromocriptine': 2, 'm04-comt': 2,
      'm04-amantadine': 2, 'm04-trihexyphenidyl': 2, 'm04-donepezil': 3, 'm04-memantine': 3,
      'm04-chlorpromazine': 3, 'm04-clozapine': 3, 'm04-lithium': 3, 'm04-imipramine': 3, 'm04-fluoxetine': 3,
      'm04-compare-pd': 3, 'm04-compare-ad': 2, 'm04-compare-antipsychotics': 3, 'm04-compare-antidepressants': 2
    },
    '05': {
      'm05-morphine': 3, 'm05-pethidine': 3, 'm05-naloxone': 3, 'm05-aspirin': 3,
      'm05-paracetamol': 2, 'm05-ibuprofen': 2, 'm05-celecoxib': 2, 'm05-colchicine': 2,
      'm05-allopurinol': 3, 'm05-benzbromarone': 2,
      'm05-compare-morphine-pethidine': 3, 'm05-compare-opioid-nsaid': 3, 'm05-compare-gout': 3
    }
  };

  const defs = [
    { id: '01', name: '总论与外周神经系统', chapters: '第2–3、5–12章' },
    { id: '02', name: 'N胆碱受体阻断药与肾上腺素受体阻断药', chapters: '第9、11章' },
    { id: '03', name: '中枢神经系统（一）：镇静催眠与抗癫痫', chapters: '第12、15、16章' },
    { id: '04', name: '中枢神经系统（二）：退行性疾病与抗精神失常药', chapters: '第17、18章' },
    { id: '05', name: '镇痛药与解热镇痛抗炎药', chapters: '第19、20章' },
    { id: '06', name: '钙通道阻滞药与抗心律失常药', chapters: '第21、22章' },
    { id: '07', name: 'RAS药物、利尿药与抗高血压药', chapters: '第23–25章' },
    { id: '08', name: '治疗心力衰竭与抗心绞痛药', chapters: '第26、27章' },
    { id: '09', name: '抗动脉粥样硬化药（调血脂药）', chapters: '第28章' },
    { id: '10', name: '作用于血液及造血系统的药物', chapters: '第29章' },
    { id: '11', name: '影响自体活性物质的药物与呼吸系统药物', chapters: '第30、31章' },
    { id: '12', name: '作用于消化系统的药物与子宫平滑肌药', chapters: '第32、33章' },
    { id: '13', name: '性激素类药及避孕药与肾上腺皮质激素', chapters: '第34、35章' },
    { id: '14', name: '甲状腺激素及抗甲状腺药与降血糖药', chapters: '第36、37章' },
    { id: '15', name: '抗菌药物概论与β-内酰胺类抗生素', chapters: '第39、40章' },
    { id: '16', name: '大环内酯类、林可霉素类、多肽类与氨基糖苷类', chapters: '第41、42章' },
    { id: '17', name: '四环素类、氯霉素类与人工合成抗菌药', chapters: '第43、44章' },
    { id: '18', name: '抗病毒药、抗真菌药、抗结核药及抗麻风病药', chapters: '第45、46章' },
    { id: '19', name: '抗寄生虫药、抗恶性肿瘤药与免疫调节药', chapters: '第47–49章' }
  ];

  const modules = defs.map(function (def) {
    const data = root['PHARM_MODULE_' + def.id] || (def.id === '01' ? root.PHARM_DATA : {}) || {};
    const raw = Array.isArray(data.cards) ? data.cards : [];
    const map = starMap[def.id] || {};
    const cards = raw.map(function (card) {
      const fallback = card.type === 'comparison' || card.type === 'concept' ? 3 : 2;
      return Object.assign({}, card, { stars: card.stars || map[card.id] || fallback });
    });
    return {
      id: def.id,
      name: def.name,
      chapters: def.chapters,
      ready: cards.length > 0,
      cards: cards
    };
  });

  if (typeof module === 'object' && module.exports) module.exports = { modules };
  else root.PHARM_MODULES = modules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
