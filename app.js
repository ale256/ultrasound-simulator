/* ============================================================
   Multi-organ Ultrasound Simulator — game logic + visualization
   Organs: thyroid · breast · liver. Each case carries `organ` + `set`,
   and the whole simulator (regions, parser, scoring, B-mode view)
   re-configures itself to the current case's organ.
   ============================================================ */
const t = (...a) => window.I18N.t(...a);
const tr = (s) => window.I18N.translate(s);   // translate ground-truth zh -> current lang

/* ============================================================
   SHARED PARSE HELPERS
   ============================================================ */
function splitSentences(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .split(/[。\n；;]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}
function splitClauses(sentence) {
  return String(sentence).split(/[，,；;、]/).map((s) => s.trim()).filter((s) => s.length > 1);
}
function appearanceOf(frags) {
  const t0 = (frags || []).join(' ');
  const hasNodule = /结节|团块|占位|低回声区|无回声区|肿物|囊肿/.test(t0);
  let echo = 'none';
  if (/无回声/.test(t0)) echo = 'an';
  else if (/混合回声|囊实性/.test(t0)) echo = 'mixed';
  else if (/低回声/.test(t0)) echo = 'hypo';
  else if (/等回声/.test(t0)) echo = 'iso';
  else if (/高回声|强回声结节/.test(t0)) echo = 'hyper';
  const tc = t0.replace(/未见[^，。]*?(强回声灶?|钙化|回声灶)/g, '');
  const calc = /点状强回声|微钙化|钙化|强回声灶/.test(tc);
  const cystic = /囊性|囊实性|无回声|囊肿/.test(t0);
  const multiple = /多个|数个|多发/.test(t0);
  return { hasNodule, echo, calc, cystic, multiple };
}

// Thyroid keeps its bespoke parser (whole-sentence lobe ownership + diffuse
// clause routing + cross-cutting Doppler lenses). Breast/liver use the generic
// "sticky owner" router below.
function thyroidSentenceOwner(s) {
  if (/淋巴结|颈部/.test(s)) return 'lymph';
  if (/^峡部|峡部(厚度|增厚)/.test(s)) return 'isthmus';
  if (/^甲状腺?(左侧叶|左叶)|(左侧叶|左叶)(可见|探及|内见|左右径|前后径)/.test(s)) return 'left';
  if (/^甲状腺?(右侧叶|右叶)|(右侧叶|右叶)(可见|探及|内见|左右径|前后径)/.test(s)) return 'right';
  return 'diffuse';
}
function thyroidClauseAspect(cl) {
  if (/压痛|触痛|挤压|按压/.test(cl)) return 'palpation';
  if (/动脉|PSV|RI|频谱|cm\/s/i.test(cl)) return 'spectral';
  if (/CDFI|彩色多普勒|多普勒|血流|火海|血供/.test(cl)) return 'flow';
  if (/包膜|表面|轮廓/.test(cl)) return 'capsule';
  if (/大小|体积|形态|肿大|对称|增大|缩小|偏小|偏大|弥漫/.test(cl)) return 'size';
  return 'echo';
}
function parseThyroid(c) {
  const keys = ['left', 'right', 'isthmus', 'size', 'echo', 'capsule', 'flow', 'spectral', 'palpation', 'lymph'];
  const frags = {}; keys.forEach((k) => (frags[k] = []));
  const sentences = splitSentences(c.description);
  for (const s of sentences) {
    const owner = thyroidSentenceOwner(s);
    if (owner !== 'diffuse') {
      frags[owner].push(s);
    } else {
      // whole-gland sentence: route clauses by aspect, but keep sticky lobe
      // ownership so the newer "双叶可见…结节，左叶大者位于上极…" phrasing still
      // populates the left/right lobes (and their nodule appearance).
      let lobe = null;
      for (const cl of splitClauses(s)) {
        if (/左叶|左侧叶/.test(cl)) lobe = 'left';
        else if (/右叶|右侧叶/.test(cl)) lobe = 'right';
        else if (/双叶|两叶|双侧叶|双侧甲状腺/.test(cl)) lobe = 'both';
        const a = thyroidClauseAspect(cl);
        if (a === 'flow' || a === 'spectral') continue;   // handled by the lenses below
        const txt = cl.endsWith('。') ? cl : cl + '。';
        const noduleClause = /结节|团块|占位|大者|大小约|边界|形态规整|形态不规则|上极|下极|中部|钙化|纵横比/.test(cl);
        if (lobe === 'both' && /结节|团块|占位/.test(cl)) { frags.left.push(txt); frags.right.push(txt); }
        else if (lobe === 'left' && noduleClause) frags.left.push(txt);
        else if (lobe === 'right' && noduleClause) frags.right.push(txt);
        else frags[a].push(txt);
      }
    }
  }
  const seenFlow = new Set(), seenSpec = new Set();
  for (const s of sentences) {
    for (const cl of splitClauses(s)) {
      const a = thyroidClauseAspect(cl);
      const txt = cl.endsWith('。') ? cl : cl + '。';
      if (a === 'flow' && !seenFlow.has(txt)) { seenFlow.add(txt); frags.flow.push(txt); }
      if (a === 'spectral' && !seenSpec.has(txt)) { seenSpec.add(txt); frags.spectral.push(txt); }
    }
  }
  return { fragments: frags, appearance: { left: appearanceOf(frags.left), right: appearanceOf(frags.right) } };
}

// Generic "sticky owner" parser for breast / liver. Within a sentence, a clause
// that names a structure (a side, a duct, an organ) becomes the current owner;
// following descriptive clauses (size/margin/shape …) stick to it until the next
// owner appears. Flow clauses are pulled into a cross-cutting `flow` lens.
function isFlowClause(cl) { return /CDFI|彩色多普勒|多普勒|血流|血供/.test(cl); }
function stickyParse(c, profile) {
  const frags = {}; profile.regions.forEach((r) => (frags[r.key] = []));
  const sentences = splitSentences(c.description);
  for (const s of sentences) {
    let cur = profile.defaultKey;
    for (const cl of splitClauses(s)) {
      if (isFlowClause(cl)) continue;                 // handled by the flow lens below
      const o = profile.ownerOf(cl);
      if (o && frags[o]) cur = o;
      frags[cur].push(cl.endsWith('。') ? cl : cl + '。');
    }
  }
  if (frags.flow) {
    const seen = new Set();
    for (const s of sentences) for (const cl of splitClauses(s)) {
      if (!isFlowClause(cl)) continue;
      const txt = cl.endsWith('。') ? cl : cl + '。';
      if (!seen.has(txt)) { seen.add(txt); frags.flow.push(txt); }
    }
  }
  const appearance = {};
  profile.noduleRegions.forEach((k) => (appearance[k] = appearanceOf(frags[k] || [])));
  return { fragments: frags, appearance };
}

/* ============================================================
   ORGAN PROFILES
   ============================================================ */
const ORGANS = {
  thyroid: {
    key: 'thyroid', examZh: '甲状腺及颈部超声', examEn: 'Thyroid & neck US',
    noduleRegions: ['left', 'right'], escalation: ['lymph', 'flow'],
    isSuspicious: (s) => /点状强回声|微钙化|纵横比\s*[＞>]|边缘不规则|边缘不光整|边缘模糊|极低回声/.test(s || ''),
    parse: (c) => parseThyroid(c),
    regions: [
      { key: 'left', name: '左侧叶', en: 'Left lobe', hintZh: '左叶径线、结节', hintEn: 'dimensions, nodules', cost: 16, match: ['左侧叶', '左叶'], alias: ['左', 'left', 'l'], negZh: '左侧叶未见明显异常声像。', negEn: 'Left lobe unremarkable.' },
      { key: 'right', name: '右侧叶', en: 'Right lobe', hintZh: '右叶径线、结节', hintEn: 'dimensions, nodules', cost: 16, match: ['右侧叶', '右叶'], alias: ['右', 'right', 'r'], negZh: '右侧叶未见明显异常声像。', negEn: 'Right lobe unremarkable.' },
      { key: 'isthmus', name: '峡部', en: 'Isthmus', hintZh: '峡部厚度', hintEn: 'thickness', cost: 8, match: ['峡部'], alias: ['峡', 'isthmus'], negZh: '峡部未见明显增厚。', negEn: 'No significant thickening of the isthmus.' },
      { key: 'size', name: '大小/形态', en: 'Size & morphology', hintZh: '体积、对称性、肿大', hintEn: 'volume, symmetry', cost: 10, match: ['大小', '形态', '体积'], alias: ['大小', '形态', '体积', '肿大', 'size', 'morphology', 'volume'], negZh: '甲状腺大小、形态未见明显异常。', negEn: 'Thyroid normal in size and morphology.' },
      { key: 'echo', name: '实质回声', en: 'Parenchymal echo', hintZh: '回声、网格状、均匀度', hintEn: 'echotexture', cost: 10, match: ['实质回声'], alias: ['实质', '回声', '质地', 'echo', 'parenchyma', 'texture', 'echotexture'], negZh: '实质回声均匀，未见明显异常。', negEn: 'Parenchymal echotexture homogeneous, unremarkable.' },
      { key: 'capsule', name: '包膜/表面', en: 'Capsule & surface', hintZh: '包膜、表面', hintEn: 'capsule, surface', cost: 8, match: ['包膜', '表面'], alias: ['包膜', '表面', 'capsule', 'surface'], negZh: '包膜完整，表面光滑。', negEn: 'Capsule intact, surface smooth.' },
      { key: 'flow', name: '血流 (CDFI)', en: 'Color Doppler', hintZh: '结节/实质血流', hintEn: 'vascularity', cost: 16, match: ['__flow__'], alias: ['血流', '彩超', '彩色多普勒', '多普勒', 'cdfi', 'doppler', 'flow', 'color', 'vascularity'], negZh: '未探及明显异常血流信号。', negEn: 'No significant abnormal blood flow detected.' },
      { key: 'spectral', name: '频谱/动脉', en: 'Spectral Doppler', hintZh: '上动脉 PSV、频谱', hintEn: 'artery PSV', cost: 18, match: ['__spectral__'], alias: ['频谱', '动脉', '上动脉', 'psv', 'spectral', 'artery', 'pw'], negZh: '未见异常频谱多普勒表现，上动脉流速正常。', negEn: 'No abnormal spectral Doppler; superior thyroid artery velocity normal.' },
      { key: 'palpation', name: '探头触诊', en: 'Sonopalpation', hintZh: '加压、压痛', hintEn: 'probe tenderness', cost: 8, match: ['__palp__'], alias: ['触诊', '压痛', '加压', '挤压', 'palpation', 'tenderness', 'press'], negZh: '加压扫查未引出明显压痛。', negEn: 'No tenderness elicited on probe compression.' },
      { key: 'lymph', name: '颈部淋巴结', en: 'Cervical nodes', hintZh: '双侧颈部', hintEn: 'bilateral neck', cost: 12, match: ['淋巴结', '颈部'], alias: ['淋巴', '颈', 'lymph', 'node', 'nodes'], negZh: '双侧颈部未探及明显肿大淋巴结。', negEn: 'No significantly enlarged lymph nodes in the bilateral neck.' },
    ],
    distractors: [
      { key: 'liver', name: '肝脏', en: 'Liver', hintZh: '上腹部', hintEn: 'upper abdomen', distractor: true, cost: 14, match: ['肝脏', '肝'], alias: ['肝', '肝脏', 'liver'] },
      { key: 'breast', name: '乳腺', en: 'Breast', hintZh: '胸壁', hintEn: 'chest wall', distractor: true, cost: 14, match: ['乳腺', '乳房'], alias: ['乳腺', '乳房', 'breast'] },
      { key: 'kidney', name: '肾脏', en: 'Kidney', hintZh: '腹膜后', hintEn: 'retroperitoneum', distractor: true, cost: 14, match: ['肾脏', '肾'], alias: ['肾', '肾脏', 'kidney', 'renal'] },
      { key: 'abdomen', name: '腹部', en: 'Abdomen', hintZh: '腹腔', hintEn: 'abdomen', distractor: true, cost: 14, match: ['腹部', '腹腔'], alias: ['腹部', '腹腔', 'abdomen', 'belly'] },
    ],
  },

  breast: {
    key: 'breast', examZh: '乳腺及腋窝超声', examEn: 'Breast & axilla US',
    noduleRegions: ['leftBreast', 'rightBreast'], escalation: ['axilla', 'flow'],
    isSuspicious: (s) => /毛刺|成角|微小分叶|分叶状|边缘不光整|边缘模糊|边界不清|微钙化|点状强回声|纵横比|垂直|蟹足|不规则|血流丰富|丰富血流/.test(s || ''),
    defaultKey: 'gland',
    ownerOf(cl) {
      if (/腋下|腋窝/.test(cl)) return 'axilla';
      const lesion = /结节|占位|团块|低回声区|无回声区|囊性|实性|肿物|囊肿/.test(cl);
      if (lesion && /左乳|左侧乳/.test(cl)) return 'leftBreast';
      if (lesion && /右乳|右侧乳/.test(cl)) return 'rightBreast';
      if (/左乳|左侧乳/.test(cl)) return 'leftBreast';
      if (/右乳|右侧乳/.test(cl)) return 'rightBreast';
      if (/乳导管|导管/.test(cl)) return 'duct';
      if (/皮肤|皮下|脂肪层|悬韧带|软组织/.test(cl)) return 'skin';
      if (/淋巴结|淋巴门/.test(cl)) return 'axilla';
      return null;
    },
    parse(c) { return stickyParse(c, this); },
    regions: [
      { key: 'leftBreast', name: '左侧乳腺', en: 'Left breast', hintZh: '钟点定位、结节', hintEn: 'clock position, nodules', cost: 16, match: ['左侧乳腺', '左乳'], alias: ['左乳', '左侧乳腺', '左', 'left'], negZh: '左侧乳腺未见明确占位性病变。', negEn: 'No definite mass in the left breast.' },
      { key: 'rightBreast', name: '右侧乳腺', en: 'Right breast', hintZh: '钟点定位、结节', hintEn: 'clock position, nodules', cost: 16, match: ['右侧乳腺', '右乳'], alias: ['右乳', '右侧乳腺', '右', 'right'], negZh: '右侧乳腺未见明确占位性病变。', negEn: 'No definite mass in the right breast.' },
      { key: 'gland', name: '腺体结构', en: 'Glandular tissue', hintZh: '结构、回声、致密度', hintEn: 'structure, echotexture', cost: 12, match: ['腺体'], alias: ['腺体', '结构', '回声', 'gland', 'glandular', 'parenchyma', 'tissue'], negZh: '腺体结构未见明显异常，回声均匀。', negEn: 'Glandular structure unremarkable, homogeneous echotexture.' },
      { key: 'duct', name: '乳导管', en: 'Ducts', hintZh: '导管扩张', hintEn: 'ductal dilatation', cost: 8, match: ['乳导管', '导管'], alias: ['导管', '乳导管', 'duct', 'ducts'], negZh: '乳导管未见扩张。', negEn: 'No ductal dilatation.' },
      { key: 'skin', name: '皮肤/皮下', en: 'Skin & subcutis', hintZh: '皮肤、脂肪层、悬韧带', hintEn: 'skin, fat, Cooper', cost: 8, match: ['皮肤', '皮下'], alias: ['皮肤', '皮下', '脂肪层', '悬韧带', 'skin', 'subcutaneous', 'subcutis', 'cooper'], negZh: '皮肤及皮下脂肪层未见明显异常。', negEn: 'Skin and subcutaneous fat layer unremarkable.' },
      { key: 'flow', name: '血流 (CDFI)', en: 'Color Doppler', hintZh: '结节/腺体血流', hintEn: 'vascularity', cost: 16, match: ['__flow__'], alias: ['血流', '彩超', '彩色多普勒', '多普勒', 'cdfi', 'doppler', 'flow', 'color', 'vascularity'], negZh: '未探及明显异常血流信号。', negEn: 'No significant abnormal blood flow detected.' },
      { key: 'axilla', name: '腋下淋巴结', en: 'Axillary nodes', hintZh: '双侧腋窝', hintEn: 'bilateral axillae', cost: 14, match: ['腋下', '腋窝', '淋巴结'], alias: ['腋下', '腋窝', '淋巴', 'axilla', 'axillary', 'node', 'nodes'], negZh: '双侧腋下未见明显肿大淋巴结。', negEn: 'No significantly enlarged axillary lymph nodes.' },
    ],
    distractors: [
      { key: 'thyroid', name: '甲状腺', en: 'Thyroid', hintZh: '颈前', hintEn: 'anterior neck', distractor: true, cost: 14, match: ['甲状腺'], alias: ['甲状腺', 'thyroid'] },
      { key: 'liver', name: '肝脏', en: 'Liver', hintZh: '上腹部', hintEn: 'upper abdomen', distractor: true, cost: 14, match: ['肝脏', '肝'], alias: ['肝', '肝脏', 'liver'] },
      { key: 'kidney', name: '肾脏', en: 'Kidney', hintZh: '腹膜后', hintEn: 'retroperitoneum', distractor: true, cost: 14, match: ['肾脏', '肾'], alias: ['肾', '肾脏', 'kidney', 'renal'] },
    ],
  },

  liver: {
    key: 'liver', examZh: '肝胆胰脾超声', examEn: 'Hepatobiliary US',
    noduleRegions: ['liver'], escalation: ['portal', 'flow'],
    isSuspicious: (s) => /边界不清|形态不规则|声晕|镶嵌|癌栓|周边低回声|分叶|浸润|快进快出/.test(s || ''),
    defaultKey: 'liver',
    ownerOf(cl) {
      if (/胆囊/.test(cl)) return 'gallbladder';
      if (/胰腺|胰管/.test(cl)) return 'pancreas';
      if (/脾/.test(cl)) return 'spleen';
      if (/胆管|胆总管/.test(cl)) return 'ducts';
      if (/门静脉|门脉/.test(cl)) return 'portal';
      if (/肝/.test(cl)) return 'liver';
      return null;
    },
    parse(c) { return stickyParse(c, this); },
    regions: [
      { key: 'liver', name: '肝脏', en: 'Liver', hintZh: '形态、实质、占位', hintEn: 'shape, parenchyma, lesions', cost: 18, match: ['肝脏', '肝'], alias: ['肝', '肝脏', '肝右叶', '肝左叶', 'liver', 'hepatic'], negZh: '肝脏大小、形态如常，实质回声均匀，未见明确占位。', negEn: 'Liver normal in size and shape; homogeneous parenchyma; no focal lesion.' },
      { key: 'ducts', name: '胆管', en: 'Bile ducts', hintZh: '肝内外胆管', hintEn: 'intra/extrahepatic', cost: 8, match: ['胆管', '胆总管'], alias: ['胆管', '胆总管', 'duct', 'ducts', 'biliary'], negZh: '肝内外胆管未见扩张。', negEn: 'No intra- or extrahepatic biliary dilatation.' },
      { key: 'portal', name: '门静脉', en: 'Portal vein', hintZh: '主干内径、血流', hintEn: 'caliber, flow', cost: 10, match: ['门静脉', '门脉'], alias: ['门静脉', '门脉', 'portal', 'vein'], negZh: '门静脉主干内径正常。', negEn: 'Portal vein main trunk normal in caliber.' },
      { key: 'gallbladder', name: '胆囊', en: 'Gallbladder', hintZh: '壁、腔内', hintEn: 'wall, lumen', cost: 10, match: ['胆囊'], alias: ['胆囊', 'gallbladder', 'gb'], negZh: '胆囊大小、形态如常，壁不厚，腔内未见异常。', negEn: 'Gallbladder normal; wall not thickened; no abnormality in lumen.' },
      { key: 'pancreas', name: '胰腺', en: 'Pancreas', hintZh: '实质、胰管', hintEn: 'parenchyma, duct', cost: 12, match: ['胰腺', '胰管'], alias: ['胰腺', '胰管', 'pancreas'], negZh: '胰腺大小、形态如常，实质回声均匀，胰管不宽。', negEn: 'Pancreas normal; homogeneous parenchyma; duct not dilated.' },
      { key: 'spleen', name: '脾脏', en: 'Spleen', hintZh: '厚度、实质', hintEn: 'thickness, parenchyma', cost: 10, match: ['脾脏', '脾'], alias: ['脾', '脾脏', 'spleen', 'splenic'], negZh: '脾脏大小、形态如常，实质回声均匀。', negEn: 'Spleen normal in size; homogeneous parenchyma.' },
      { key: 'flow', name: '血流 (CDFI)', en: 'Color Doppler', hintZh: '门脉/病灶血流', hintEn: 'portal/lesion flow', cost: 14, match: ['__flow__'], alias: ['血流', '彩超', '彩色多普勒', '多普勒', 'cdfi', 'doppler', 'flow', 'color', 'vascularity'], negZh: '未探及明显异常血流信号。', negEn: 'No significant abnormal blood flow detected.' },
    ],
    distractors: [
      { key: 'thyroid', name: '甲状腺', en: 'Thyroid', hintZh: '颈前', hintEn: 'anterior neck', distractor: true, cost: 14, match: ['甲状腺'], alias: ['甲状腺', 'thyroid'] },
      { key: 'breast', name: '乳腺', en: 'Breast', hintZh: '胸壁', hintEn: 'chest wall', distractor: true, cost: 14, match: ['乳腺', '乳房'], alias: ['乳腺', '乳房', 'breast'] },
    ],
  },
};

// ---- report-set catalogue (drives the start-screen tick list) ----
// Canonical order; only sets actually present in data.js are shown, so the
// public build (thy_old stripped) hides the legacy set automatically.
const SET_ORDER = ['thy_old', 'thyroid', 'breast', 'liver'];
const SET_KEYS = SET_ORDER.filter((k) => window.CASES.some((c) => c.set === k));
const SET_ORGAN = { thy_old: 'thyroid', thyroid: 'thyroid', breast: 'breast', liver: 'liver' };

/* ============================================================
   ORGAN-DYNAMIC GLOBALS — re-pointed per case by applyOrgan()
   ============================================================ */
let ORGAN = ORGANS.thyroid;
let REGIONS = ORGAN.regions;
let DISTRACTORS = ORGAN.distractors;
let ALL_TARGETS = REGIONS.concat(DISTRACTORS);
let BUDGET_TOTAL = REGIONS.reduce((a, r) => a + r.cost, 0);

function applyOrgan(organKey) {
  ORGAN = ORGANS[organKey] || ORGANS.thyroid;
  REGIONS = ORGAN.regions;
  DISTRACTORS = ORGAN.distractors;
  ALL_TARGETS = REGIONS.concat(DISTRACTORS);
  BUDGET_TOTAL = REGIONS.reduce((a, r) => a + r.cost, 0);
}

const rName = (r) => (window.I18N.lang === 'zh' ? r.name : r.en);
const rHint = (r) => (window.I18N.lang === 'zh' ? r.hintZh : r.hintEn);
const regionNeg = (r) => (window.I18N.lang === 'zh' ? r.negZh : (r.negEn || r.negZh));

/* ============================================================
   STATE
   ============================================================ */
const state = {
  case: null,
  fragments: {},
  appearance: {},
  scanned: new Set(),
  findings: [],
  busy: false,
  lastRegion: null,
  submitted: null,
  mode: localStorage.getItem('us_mode') || 'easy',
  chatLog: [],
  budgetLeft: 0,
  scanOrder: [],
  distractorsScanned: new Set(),
  suspicionStep: -1,
  sets: loadSets(),     // selected report sets (tick list)
};

function loadSets() {
  try {
    const v = JSON.parse(localStorage.getItem('us_sets'));
    if (Array.isArray(v) && v.length) return v.filter((s) => SET_KEYS.includes(s));
  } catch (e) { /* ignore */ }
  return SET_KEYS.slice();   // default: all four
}
function saveSets() { localStorage.setItem('us_sets', JSON.stringify(state.sets)); }
function casePool() {
  const sel = new Set(state.sets);
  return window.CASES.filter((c) => sel.has(c.set));
}
function setCount(key) { return window.CASES.filter((c) => c.set === key).length; }

const $ = (id) => document.getElementById(id);
const screens = ['start', 'scan', 'report', 'score'];
function show(name) {
  screens.forEach((s) => $(`screen-${s}`).classList.toggle('active', s === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function activeScreen() {
  return (screens.find((s) => $(`screen-${s}`).classList.contains('active')) || 'start');
}

function updateCaseBadge() {
  if (!state.case) return;
  $('case-badge').textContent = `Case #${state.case.id} · ${rName({ name: ORGAN.examZh, en: ORGAN.examEn })}`;
}

function parseCase(c) {
  applyOrgan(c.organ);
  const { fragments, appearance } = ORGAN.parse(c);
  state.fragments = fragments;
  state.appearance = appearance;
}

/* ============================================================
   GAME FLOW
   ============================================================ */
function startCase() {
  const pool = casePool();
  if (!pool.length) { alert(t('set.none')); return; }
  const c = pool[Math.floor(Math.random() * pool.length)];
  state.case = c;
  state.scanned = new Set();
  state.findings = [];
  state.busy = false;
  state.lastRegion = null;
  state.submitted = null;
  state.scanOrder = [];
  state.distractorsScanned = new Set();
  state.suspicionStep = -1;
  parseCase(c);                       // sets ORGAN + fragments + appearance
  state.budgetLeft = BUDGET_TOTAL;

  updateCaseBadge();
  $('case-badge').classList.remove('hidden');
  $('btn-reset').classList.remove('hidden');
  $('btn-home').classList.remove('hidden');

  renderPatientStrip();
  buildRegionButtons();
  renderFindings();
  updateBudgetBar();
  resetMonitor();
  $('btn-finish').disabled = true;
  $('scan-status').textContent = t('scan.statusInitial');
  $('scan-bar').style.width = '0%';
  $('region-input').value = '';

  setupModeUI();
  if (state.mode === 'hard') {
    state.chatLog = [{ role: 'sys', kind: 'ask', key: 'chat.start' }];
    renderChat();
    $('chat-text').value = '';
  }
  show('scan');
}

function goHome() {
  state.case = null;
  state.scanned = new Set();
  state.findings = [];
  state.busy = false;
  state.lastRegion = null;
  state.submitted = null;
  state.chatLog = [];
  $('case-badge').classList.add('hidden');
  $('btn-reset').classList.add('hidden');
  $('btn-home').classList.add('hidden');
  buildSetPicker();
  refreshLibStat();
  show('start');
}

function setupModeUI() {
  const hard = state.mode === 'hard';
  $('easy-panel').classList.toggle('hidden', hard);
  $('hard-panel').classList.toggle('hidden', !hard);
  $('findings-section').classList.remove('hidden');
}

function setMode(m) {
  state.mode = m;
  localStorage.setItem('us_mode', m);
  document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  $('mode-desc').textContent = t(m === 'hard' ? 'mode.hardDesc' : 'mode.easyDesc');
}

/* ---- report-set tick list ---- */
function buildSetPicker() {
  const sel = new Set(state.sets);
  $('set-picker').innerHTML = SET_KEYS.map((k) => {
    const n = setCount(k);
    const on = sel.has(k);
    return `<label class="set-item ${on ? 'on' : ''}">
        <input type="checkbox" data-set="${k}" ${on ? 'checked' : ''} ${n ? '' : 'disabled'} />
        <span class="set-name">${t('set.' + k)}</span>
        <span class="set-count">${t('set.count', n)}</span>
      </label>`;
  }).join('');
  document.querySelectorAll('#set-picker input[type=checkbox]').forEach((cb) => {
    cb.addEventListener('change', onSetToggle);
  });
}
function onSetToggle() {
  const chosen = [...document.querySelectorAll('#set-picker input[type=checkbox]:checked')].map((cb) => cb.dataset.set);
  if (!chosen.length) {            // never allow an empty selection
    this.checked = true;
    return;
  }
  state.sets = chosen;
  saveSets();
  buildSetPicker();
  refreshLibStat();
}

function renderPatientStrip() {
  const c = state.case;
  if (!c) return;
  const sex = c.sex === '男' ? t('pat.male') : c.sex === '女' ? t('pat.female') : (c.sex || '—');
  const age = c.age != null ? t('pat.ageUnit', c.age) : '—';
  const labChips = Object.entries(c.labs || {})
    .map(([k, v]) => `<span class="pitem"><span>${k}</span><b>${v}</b></span>`).join('');
  $('patient-strip').innerHTML =
    `<span class="pitem"><span>${t('pat.sex')}</span><b>${sex}</b></span>` +
    `<span class="pitem"><span>${t('pat.age')}</span><b>${age}</b></span>` +
    `<span class="pitem"><span>${t('pat.exam')}</span><b>${rName({ name: ORGAN.examZh, en: ORGAN.examEn })}</b></span>` +
    (labChips ? `<span class="pitem"><span>${t('pat.labs')}</span></span>` + labChips : '');
}

function buildRegionButtons() {
  $('region-buttons').innerHTML = REGIONS.map((r) => {
    const afford = r.cost <= state.budgetLeft || state.scanned.has(r.key);
    return `<button class="region-btn ${state.scanned.has(r.key) ? 'scanned' : ''}" data-key="${r.key}" ${afford ? '' : 'disabled'}>
      <span class="check">✓</span>
      <span class="cost">⏱${r.cost}</span>
      ${rName(r)}
      <small>${rHint(r)}</small>
    </button>`;
  }).join('');
  document.querySelectorAll('.region-btn').forEach((b) => {
    b.addEventListener('click', () => doScan(b.dataset.key));
  });
}
function updateBudgetBar() {
  const pct = Math.max(0, (state.budgetLeft / BUDGET_TOTAL) * 100);
  $('budget-bar').style.width = pct + '%';
  $('budget-bar').style.background = pct < 25 ? 'var(--bad)' : pct < 50 ? 'var(--warn)' : '';
  $('budget-text').textContent = `${state.budgetLeft} / ${BUDGET_TOTAL}`;
}

function regionForms(r) {
  return [r.key, r.name, r.en, ...r.alias, ...r.match]
    .map((s) => String(s).toLowerCase())
    .filter((s) => s && !s.startsWith('__'));
}
function resolveRegion(text) {
  const q = text.trim().toLowerCase();
  if (!q) return null;
  for (const r of ALL_TARGETS) if (regionForms(r).includes(q)) return r;
  if (q.length < 2) return null;
  for (const r of ALL_TARGETS) {
    if (regionForms(r).some((f) => f.length >= 2 && (q.includes(f) || f.includes(q)))) return r;
  }
  return null;
}

function isSuspiciousText(s) { return ORGAN.isSuspicious(s); }
function canAfford(region) { return state.scanned.has(region.key) || region.cost <= state.budgetLeft; }

function doScan(key) {
  if (state.busy) return;
  const region = ALL_TARGETS.find((r) => r.key === key);
  if (!region) return;
  if (!canAfford(region)) { $('scan-status').textContent = t(state.budgetLeft < 8 ? 'budget.empty' : 'budget.low'); return; }
  state.busy = true;
  state.lastRegion = region;
  $('monitor-region').textContent = `${rName(region)}`;
  $('scan-status').textContent = t('scan.scanning', rName(region));

  animateScan(region, () => {
    if (!state.scanned.has(key)) { state.budgetLeft -= region.cost; state.scanOrder.push(key); }
    if (region.distractor) revealDistractor(region); else revealFindings(region);
    state.scanned.add(key);
    if (region.distractor) state.distractorsScanned.add(key);
    buildRegionButtons(); updateBudgetBar();
    $('btn-finish').disabled = state.findings.length === 0;
    $('scan-status').textContent = t('scan.done', rName(region));
    state.busy = false;
  });
}

function revealFindings(region) {
  if (state.scanned.has(region.key)) { renderFindings(); return; }
  const frags = state.fragments[region.key] || [];
  if (frags.length === 0) {
    state.findings.push({ regionKey: region.key, neg: true });
  } else {
    const isNoduleRegion = ORGAN.noduleRegions.includes(region.key);
    for (const f of frags) {
      const txt = f.endsWith('。') ? f : f + '。';
      const sus = isNoduleRegion && isSuspiciousText(txt);
      state.findings.push({ regionKey: region.key, zhText: txt, suspicious: sus });
      if (sus && state.suspicionStep < 0) state.suspicionStep = Math.max(0, state.scanOrder.length - 1);
    }
  }
  renderFindings();
}
function revealDistractor(region) {
  if (!state.scanned.has(region.key)) state.findings.push({ regionKey: region.key, distractor: true });
  renderFindings();
}

function findingHtml(f) {
  const region = ALL_TARGETS.find((r) => r.key === f.regionKey);
  if (f.distractor) {
    return `<div class="finding distractor"><div class="ftag">${rName(region)}</div><div class="ftext">${t('finding.distractor')}</div></div>`;
  }
  const isNeg = !!f.neg;
  const text = isNeg ? regionNeg(region) : tr(f.zhText);
  const tag = rName(region) + (f.suspicious ? ' ' + t('sus.tag') : '');
  return `<div class="finding ${isNeg ? 'negative' : ''}${f.suspicious ? ' suspicious' : ''}">
      <div class="ftag">${tag}</div>
      <div class="ftext">${escapeHtml(text)}</div>
    </div>`;
}
function renderFindings() {
  const list = $('findings-list');
  $('findings-count').textContent = state.findings.length;
  list.innerHTML = state.findings.length
    ? state.findings.map(findingHtml).join('')
    : `<p class="muted small empty-hint">${t('findings.empty')}</p>`;
}

function goReport() {
  $('recap-list').innerHTML = state.findings.length
    ? state.findings.map(findingHtml).join('')
    : `<p class="muted small">${t('report.recapEmpty')}</p>`;
  $('report-desc').value = '';
  $('report-concl').value = '';
  show('report');
}

/* ============================================================
   HARD MODE — chat-driven scanning
   ============================================================ */
function chatEntryHtml(e) {
  if (e.role === 'you') return `<div class="msg you">${escapeHtml(e.text)}</div>`;
  if (e.kind === 'ask') return `<div class="msg sys">${escapeHtml(t(e.key))}</div>`;
  if (e.kind === 'already') {
    const r = ALL_TARGETS.find((x) => x.key === e.regionKey);
    return `<div class="msg sys">${escapeHtml(t('chat.already', rName(r)))}</div>`;
  }
  if (e.kind === 'finding') {
    const f = e.finding;
    const r = ALL_TARGETS.find((x) => x.key === f.regionKey);
    if (f.distractor) return `<div class="msg sys finding distractor"><div class="mtag">${rName(r)}</div>${t('finding.distractor')}</div>`;
    const text = f.neg ? regionNeg(r) : tr(f.zhText);
    const tag = rName(r) + (f.suspicious ? ' ' + t('sus.tag') : '');
    return `<div class="msg sys finding${f.suspicious ? ' suspicious' : ''}"><div class="mtag">${tag}</div>${escapeHtml(text)}</div>`;
  }
  return '';
}
function renderChat() {
  const box = $('chat-messages');
  if (!box) return;
  box.innerHTML = state.chatLog.map(chatEntryHtml).join('');
  box.scrollTop = box.scrollHeight;
}
function chatPush(entry) { state.chatLog.push(entry); renderChat(); }

function isFinishCommand(s) {
  const q = s.trim().toLowerCase();
  const words = ['finish', 'finished', 'done', 'complete', 'completed', 'end', 'stop',
    '完成', '结束', '停止', '完成检查', '结束检查', '完成扫查'];
  return words.includes(q) || /^(完成|结束|停止)/.test(q);
}

function chatSubmit() {
  if (state.busy) return;
  const raw = $('chat-text').value.trim();
  if (!raw) return;
  $('chat-text').value = '';
  chatPush({ role: 'you', kind: 'text', text: raw });

  if (isFinishCommand(raw)) {
    if (state.findings.length === 0) { chatPush({ role: 'sys', kind: 'ask', key: 'chat.noFindings' }); return; }
    chatPush({ role: 'sys', kind: 'ask', key: 'chat.finishing' });
    setTimeout(goReport, 450);
    return;
  }
  const region = resolveRegion(raw);
  if (!region) { chatPush({ role: 'sys', kind: 'ask', key: 'chat.unrecognized' }); return; }
  if (!canAfford(region)) { chatPush({ role: 'sys', kind: 'ask', key: state.budgetLeft < 8 ? 'budget.empty' : 'budget.low' }); return; }
  doScanHard(region);
}

function doScanHard(region) {
  state.busy = true;
  state.lastRegion = region;
  $('monitor-region').textContent = rName(region);
  $('scan-status').textContent = t('chat.scanning', rName(region));
  const before = state.findings.length;
  const already = state.scanned.has(region.key);
  animateScan(region, () => {
    if (!already) { state.budgetLeft -= region.cost; state.scanOrder.push(region.key); }
    if (region.distractor) revealDistractor(region); else revealFindings(region);
    state.scanned.add(region.key);
    if (region.distractor) state.distractorsScanned.add(region.key);
    updateBudgetBar();
    $('btn-finish').disabled = state.findings.length === 0;
    $('scan-status').textContent = t('scan.done', rName(region));
    if (already) {
      chatPush({ role: 'sys', kind: 'already', regionKey: region.key });
      state.findings.filter((f) => f.regionKey === region.key)
        .forEach((f) => chatPush({ role: 'sys', kind: 'finding', finding: f }));
    } else {
      state.findings.slice(before).forEach((f) => chatPush({ role: 'sys', kind: 'finding', finding: f }));
    }
    chatPush({ role: 'sys', kind: 'ask', key: 'chat.next' });
    state.busy = false;
  });
}

/* ============================================================
   SCORING
   ============================================================ */
function submitReport() {
  const yourDesc = $('report-desc').value.trim();
  const yourConcl = $('report-concl').value.trim();
  if (!yourDesc && !yourConcl) { alert(t('report.alertEmpty')); return; }
  state.submitted = { desc: yourDesc, concl: yourConcl };
  renderScore();
  show('score');
}

function renderScore() {
  const c = state.case;
  const { desc: yourDesc, concl: yourConcl } = state.submitted;
  const yourFull = (yourDesc + '\n' + yourConcl).trim();

  const truthDesc = tr(c.description);
  const truthConcl = c.conclusion ? tr(c.conclusion) : '';
  const truthFull = (truthDesc + '\n' + truthConcl).trim();

  const b = window.Scoring.bleu(yourFull, truthFull);
  const f = window.Scoring.f1(yourFull, truthFull);
  const kt = window.Scoring.keyTermRecall(yourFull, truthFull);

  const avail = REGIONS.filter((r) => (state.fragments[r.key] || []).length > 0);
  const scannedAvail = avail.filter((r) => state.scanned.has(r.key)).length;
  const coverage = avail.length ? scannedAvail / avail.length : 1;

  const ktRate = kt.total ? kt.hit / kt.total : 1;
  const reportQ = 0.4 * ktRate + 0.3 * f.f1 + 0.3 * b.score;

  const rm = reasoningMetrics();

  let overall;
  if (rm.adaptivity === null) {
    overall = (0.40 * reportQ + 0.15 * coverage + 0.15 * rm.efficiency + 0.15 * rm.protocol) / 0.85;
  } else {
    overall = 0.40 * reportQ + 0.15 * coverage + 0.15 * rm.efficiency + 0.15 * rm.protocol + 0.15 * rm.adaptivity;
  }
  if (rm.perfect) overall = Math.min(1, overall + 0.05);

  const pct = Math.round(overall * 100);
  $('score-big').textContent = pct;
  const circ = 327;
  $('dial-fg').style.strokeDashoffset = String(circ - circ * overall);
  $('dial-fg').style.stroke = pct >= 60 ? 'var(--good)' : pct >= 35 ? 'var(--warn)' : 'var(--bad)';

  const adaptCell = rm.adaptivity === null
    ? `<div class="metric"><b>—</b><span>${t('m.adaptivityNA')}</span></div>`
    : `<div class="metric"><b>${Math.round(rm.adaptivity * 100)}%</b><span>${t('m.adaptivity')}</span></div>`;
  $('score-metrics').innerHTML = `
    <div class="metric"><b>${Math.round(reportQ * 100)}</b><span>${t('m.report')}</span></div>
    <div class="metric"><b>${Math.round(coverage * 100)}%</b><span>${t('m.cov', scannedAvail, avail.length)}</span></div>
    <div class="metric"><b>${Math.round(rm.efficiency * 100)}%</b><span>${t('m.efficiency')}</span></div>
    <div class="metric"><b>${Math.round(rm.protocol * 100)}%</b><span>${t('m.protocol')}</span></div>
    ${adaptCell}
    <div class="metric formula"><span>${t('score.formula')}</span></div>`;

  $('cmp-yours').innerHTML =
    `${escapeHtml(yourDesc) || `<span class="muted">${t('cmp.empty')}</span>`}` +
    (yourConcl ? `<div class="concl">${t('cmp.impression')}${escapeHtml(yourConcl)}</div>` : '');
  $('cmp-truth').innerHTML =
    `${escapeHtml(truthDesc)}` +
    (truthConcl ? `<div class="concl">${t('cmp.impression')}${escapeHtml(truthConcl)}</div>` : '');

  $('reveal-path').innerHTML = c.pathology
    ? escapeHtml(tr(c.pathology))
    : `<span class="muted">${t('reveal.noPath')}</span>`;
  $('reveal-labs').innerHTML = Object.entries(c.labs || {})
    .map(([k, v]) => `<span class="lab-chip">${k} <b>${v}</b></span>`).join('');

  const rows = REGIONS.map((r) => {
    const has = (state.fragments[r.key] || []).length > 0;
    const done = state.scanned.has(r.key);
    const note = !has ? t('cov.noPos') : done ? t('cov.done') : t('cov.missed');
    return `<div class="cov-row">
        <span class="cov-dot ${done ? 'yes' : (has ? 'no' : 'yes')}"></span>
        <span class="cov-name">${rName(r)}</span>
        <span class="cov-txt">${note}</span>
      </div>`;
  }).join('');
  $('coverage-list').innerHTML =
    `<p class="muted small" style="margin-top:0">${t('cov.summary', scannedAvail, avail.length)}</p>` + rows;

  const sus = caseSuspicion();
  const reasonRows = [];
  const row = (ok, txt) => `<div class="cov-row"><span class="cov-dot ${ok ? 'yes' : 'no'}"></span><span class="cov-txt">${txt}</span></div>`;
  reasonRows.push(`<p class="muted small" style="margin-top:0">${t('reason.budget', BUDGET_TOTAL - state.budgetLeft, BUDGET_TOTAL)}</p>`);
  reasonRows.push(`<p class="muted small" style="margin-top:0">${t('reason.ideal', rm.idealBudget, BUDGET_TOTAL - state.budgetLeft)}</p>`);
  if (rm.perfect) reasonRows.push(row(true, t('note.budgetPerfect')));
  reasonRows.push(rm.distractorCount > 0 ? row(false, t('note.distractorsScanned', rm.distractorCount)) : row(true, t('note.noDistractors')));
  if (rm.oop > 0) reasonRows.push(row(false, t('note.reportOOP', rm.oop)));
  if (!sus.suspicious) reasonRows.push(row(true, t('note.noSuspicion')));
  else if (rm.adaptivity >= 1) reasonRows.push(row(true, t('note.susEscalatedFull')));
  else if (rm.adaptivity > 0) reasonRows.push(row(false, t('note.susEscalatedPartial')));
  else reasonRows.push(row(false, t('note.susMissed')));
  $('reasoning-list').innerHTML = reasonRows.join('');
}

function caseSuspicion() {
  const regions = ORGAN.noduleRegions.filter((k) => isSuspiciousText((state.fragments[k] || []).join()));
  return { suspicious: regions.length > 0, regions };
}
function reportOOPCount() {
  const txt = ((state.submitted && state.submitted.desc || '') + ' ' + (state.submitted && state.submitted.concl || '')).toLowerCase();
  return DISTRACTORS.filter((d) => regionForms(d).some((a) => a.length >= 2 && txt.includes(a))).length;
}
function idealRegionSet() {
  const set = new Set();
  REGIONS.forEach((r) => { if ((state.fragments[r.key] || []).length > 0) set.add(r.key); });
  if (caseSuspicion().suspicious) ORGAN.escalation.forEach((k) => set.add(k));
  return set;
}

function reasoningMetrics() {
  const order = state.scanOrder;
  const idx = (k) => order.indexOf(k);
  const cost = (k) => (ALL_TARGETS.find((x) => x.key === k) || {}).cost || 0;
  const spent = order.reduce((a, k) => a + cost(k), 0);
  const sus = caseSuspicion();

  const ideal = idealRegionSet();
  const idealBudget = [...ideal].reduce((a, k) => a + cost(k), 0);
  let idealCovered = 0, waste = 0;
  new Set(order).forEach((k) => { if (ideal.has(k)) idealCovered += cost(k); else waste += cost(k); });
  const efficiency = (idealBudget + waste) > 0 ? idealCovered / (idealBudget + waste) : 1;
  const perfect = ideal.size > 0 && efficiency >= 0.999;

  const distractorCount = state.distractorsScanned.size;
  const oop = reportOOPCount();
  const protocol = Math.max(0, 1 - 0.34 * distractorCount - 0.2 * oop);

  let adaptivity = null;
  if (sus.suspicious) {
    const step = state.suspicionStep;
    const score1 = (k) => {
      const i = idx(k);
      if (i < 0) return 0;
      return (step >= 0 && i > step) ? 1 : 0.5;
    };
    const esc = ORGAN.escalation;
    adaptivity = esc.reduce((a, k) => a + score1(k), 0) / esc.length;
  }
  return { spent, idealBudget, efficiency, perfect, protocol, distractorCount, oop, adaptivity };
}

/* ============================================================
   CANVAS — stylized B-mode ultrasound (shared scaffold)
   ============================================================ */
const canvas = $('us-canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const APEX = { x: W / 2, y: 6 };
const FAN = { half: 0.62, rTop: 70, rBot: 450 };
const ACC = 'rgba(45,212,191,';

let speckle = null;
function makeSpeckle() {
  const off = document.createElement('canvas');
  off.width = W; off.height = H;
  const c = off.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    const g = Math.floor(20 + Math.random() * 70);
    c.fillStyle = `rgb(${g},${g},${g})`;
    c.fillRect(x, y, 1.6, 1.6);
  }
  speckle = off;
}
function fanPt(theta, r) { return { x: APEX.x + Math.sin(theta) * r, y: APEX.y + Math.cos(theta) * r }; }
function fanPath() {
  const steps = 40;
  ctx.beginPath();
  let p = fanPt(-FAN.half, FAN.rTop); ctx.moveTo(p.x, p.y);
  p = fanPt(-FAN.half, FAN.rBot); ctx.lineTo(p.x, p.y);
  for (let i = 1; i <= steps; i++) { p = fanPt(-FAN.half + (2 * FAN.half) * (i / steps), FAN.rBot); ctx.lineTo(p.x, p.y); }
  p = fanPt(FAN.half, FAN.rTop); ctx.lineTo(p.x, p.y);
  for (let i = 1; i <= steps; i++) { p = fanPt(FAN.half - (2 * FAN.half) * (i / steps), FAN.rTop); ctx.lineTo(p.x, p.y); }
  ctx.closePath();
}
function clipFan() { fanPath(); ctx.clip(); }
function speckleBg() {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  clipFan();
  if (!speckle) makeSpeckle();
  ctx.globalAlpha = 0.55; ctx.drawImage(speckle, 0, 0); ctx.globalAlpha = 1;
}
function paintEllipse(o) {
  ctx.fillStyle = ACC + '0.16)';
  ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx + 6, o.ry + 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ACC + '0.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]);
  ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx + 6, o.ry + 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}
function paintBand(x, y, w, h, r) {
  ctx.fillStyle = ACC + '0.14)'; roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = ACC + '0.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]);
  roundRect(x, y, w, h, r); ctx.stroke(); ctx.setLineDash([]);
}
function fillEllipse(o, color) {
  const grd = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, Math.max(o.rx, o.ry));
  grd.addColorStop(0, '#8089934d'); grd.addColorStop(1, color);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx, o.ry, o.rot || 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx, o.ry, o.rot || 0, 0, Math.PI * 2); ctx.fill();
}
function paintNodule(cx, cy, rx, ry, app) {
  if (!app || !app.hasNodule) return;
  let fill = '#3a3f47';
  if (app.echo === 'an') fill = '#04060a';
  else if (app.echo === 'hypo') fill = '#2b3038';
  else if (app.echo === 'iso') fill = '#6b7480';
  else if (app.echo === 'hyper') fill = '#aeb6c0';
  else if (app.echo === 'mixed') fill = '#454b55';
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  if (app.echo === 'mixed' || app.cystic) {
    ctx.fillStyle = '#04060a';
    ctx.beginPath(); ctx.ellipse(cx - 8, cy - 4, rx * 0.5, ry * 0.55, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  if (app.calc) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * rx * 0.7;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = app.echo === 'an' ? '#2dd4bf' : '#11151b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
}
function colorDots(x, y, w, h, n, dense) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(248,80,80,.75)' : 'rgba(80,140,248,.75)';
    ctx.fillRect(x + Math.random() * w, y + Math.random() * h, dense ? 3 : 2.4, dense ? 3 : 2.4);
  }
}

/* ---------- THYROID anatomy ---------- */
const ANAT_THY = {
  trachea: { x: W / 2, y: 330, r: 46 },
  isthmus: { x: W / 2, y: 250, w: 120, h: 20 },
  leftLobe: { x: W / 2 - 120, y: 280, rx: 60, ry: 78 },
  rightLobe: { x: W / 2 + 120, y: 280, rx: 60, ry: 78 },
  leftCarotid: { x: W / 2 - 195, y: 300, r: 17 },
  rightCarotid: { x: W / 2 + 195, y: 300, r: 17 },
  leftNode: { x: W / 2 - 215, y: 360, rx: 26, ry: 15 },
  rightNode: { x: W / 2 + 215, y: 360, rx: 26, ry: 15 },
};
function drawNoduleThy(lobe, app) {
  if (!app || !app.hasNodule) return;
  const o = ANAT_THY[lobe === 'left' ? 'leftLobe' : 'rightLobe'];
  paintNodule(o.x + (lobe === 'left' ? -6 : 6), o.y + 6, 30, 26, app);
}
function drawSpectrum(highVel) {
  const x0 = 150, y0 = 432, w = 340, h = highVel ? 78 : 48;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  roundRect(x0 - 10, y0 - h - 20, w + 20, h + 34, 6); ctx.fill();
  ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + w, y0); ctx.stroke();
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.beginPath();
  const cw = w / 4;
  for (let i = 0; i <= w; i++) {
    const ph = (i % cw) / cw;
    const v = ph < 0.12 ? ph / 0.12 : Math.exp(-(ph - 0.12) * 3) * 0.82 + 0.2;
    const y = y0 - v * h;
    if (i === 0) ctx.moveTo(x0, y); else ctx.lineTo(x0 + i, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#fbbf24'; ctx.font = '600 11px sans-serif'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('PW · superior thyroid a.' + (highVel ? '  ↑PSV' : ''), x0, y0 - h - 8);
  ctx.restore();
}
function drawPalpation() {
  ctx.save();
  ctx.strokeStyle = '#fbbf24'; ctx.fillStyle = '#fbbf24'; ctx.lineWidth = 3;
  for (const dx of [-62, 62]) {
    const x = W / 2 + dx;
    ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x, 214); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 8, 204); ctx.lineTo(x, 214); ctx.lineTo(x + 8, 204); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(248,80,80,.9)'; ctx.font = '700 22px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('✦', W / 2 - 62, 240); ctx.fillText('✦', W / 2 + 62, 240);
  ctx.textAlign = 'left';
  ctx.restore();
}
const CANVAS_THY = {
  base() {
    ctx.save();
    speckleBg();
    fillEllipse({ x: ANAT_THY.leftLobe.x, y: ANAT_THY.leftLobe.y, rx: ANAT_THY.leftLobe.rx, ry: ANAT_THY.leftLobe.ry }, '#6b7480');
    fillEllipse({ x: ANAT_THY.rightLobe.x, y: ANAT_THY.rightLobe.y, rx: ANAT_THY.rightLobe.rx, ry: ANAT_THY.rightLobe.ry }, '#6b7480');
    ctx.fillStyle = '#5c646f';
    roundRect(ANAT_THY.isthmus.x - ANAT_THY.isthmus.w / 2, ANAT_THY.isthmus.y - ANAT_THY.isthmus.h / 2, ANAT_THY.isthmus.w, ANAT_THY.isthmus.h, 8);
    ctx.fill();
    const tr0 = ANAT_THY.trachea;
    ctx.fillStyle = '#070707';
    ctx.beginPath(); ctx.arc(tr0.x, tr0.y, tr0.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(tr0.x, tr0.y, tr0.r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    for (const ca of [ANAT_THY.leftCarotid, ANAT_THY.rightCarotid]) {
      ctx.fillStyle = '#0a0d12';
      ctx.beginPath(); ctx.arc(ca.x, ca.y, ca.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  },
  highlight(region) {
    ctx.save(); clipFan();
    const A = state.appearance;
    const paintGland = () => {
      drawNoduleThy('left', A.left); drawNoduleThy('right', A.right);
      paintEllipse(ANAT_THY.leftLobe); paintEllipse(ANAT_THY.rightLobe);
    };
    switch (region.key) {
      case 'left': paintEllipse(ANAT_THY.leftLobe); drawNoduleThy('left', A.left); break;
      case 'right': paintEllipse(ANAT_THY.rightLobe); drawNoduleThy('right', A.right); break;
      case 'echo': paintGland(); break;
      case 'size': {
        paintGland();
        ctx.strokeStyle = '#e6edf6'; ctx.lineWidth = 2;
        for (const o of [ANAT_THY.leftLobe, ANAT_THY.rightLobe]) {
          for (const dy of [-o.ry - 6, o.ry + 6]) { ctx.beginPath(); ctx.moveTo(o.x - 9, o.y + dy); ctx.lineTo(o.x + 9, o.y + dy); ctx.stroke(); }
          ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(o.x, o.y - o.ry - 6); ctx.lineTo(o.x, o.y + o.ry + 6); ctx.stroke(); ctx.setLineDash([]);
        }
        break;
      }
      case 'capsule': {
        drawNoduleThy('left', A.left); drawNoduleThy('right', A.right);
        ctx.strokeStyle = ACC + '0.95)'; ctx.lineWidth = 3;
        for (const o of [ANAT_THY.leftLobe, ANAT_THY.rightLobe]) { ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx + 2, o.ry + 2, 0, 0, Math.PI * 2); ctx.stroke(); }
        break;
      }
      case 'isthmus': {
        const o = ANAT_THY.isthmus;
        paintBand(o.x - o.w / 2 - 6, o.y - o.h / 2 - 6, o.w + 12, o.h + 12, 8);
        break;
      }
      case 'lymph':
        for (const n of [ANAT_THY.leftNode, ANAT_THY.rightNode]) {
          ctx.fillStyle = '#2b3038';
          ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx, n.ry, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#aeb6c0';
          ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx * 0.4, n.ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
          paintEllipse({ x: n.x, y: n.y, rx: n.rx, ry: n.ry });
        }
        break;
      case 'flow': {
        drawNoduleThy('left', A.left); drawNoduleThy('right', A.right);
        const glandFlow = /增多|丰富|火海|加速/.test((state.fragments.flow || []).join());
        for (const lobe of ['left', 'right']) {
          const app = A[lobe];
          const o = ANAT_THY[lobe === 'left' ? 'leftLobe' : 'rightLobe'];
          ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
          ctx.strokeRect(o.x - 40, o.y - 40, 80, 80); ctx.setLineDash([]);
          const lobeTxt = (state.fragments[lobe] || []).join();
          const noduleFlow = app && app.hasNodule && /探及/.test(lobeTxt) && !/未探及/.test(lobeTxt);
          colorDots(o.x - 32, o.y - 36, 64, 72, glandFlow ? 30 : (noduleFlow ? 8 : 0), glandFlow);
        }
        break;
      }
      case 'spectral': {
        drawNoduleThy('left', A.left); drawNoduleThy('right', A.right);
        const o = ANAT_THY.rightLobe, gx = o.x - o.rx + 10, gy = o.y - 18;
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
        ctx.strokeRect(gx - 5, gy - 5, 10, 10);
        ctx.beginPath(); ctx.moveTo(gx, gy - 22); ctx.lineTo(gx, gy + 22); ctx.stroke();
        const highVel = /增多|加速|火海/.test((state.fragments.spectral || []).concat(state.fragments.flow || []).join());
        drawSpectrum(highVel);
        break;
      }
      case 'palpation': { paintGland(); drawPalpation(); break; }
    }
    ctx.restore();
  },
};

/* ---------- BREAST anatomy (layered cross-section) ---------- */
const ANAT_BR = {
  skinY: 98, subTop: 104, subBot: 156,
  glandTop: 158, glandBot: 300, cx: W / 2, halfW: 200,
  pectTop: 306, pectBot: 352,
  ribs: [{ x: W / 2 - 120, y: 392, r: 30 }, { x: W / 2, y: 398, r: 30 }, { x: W / 2 + 120, y: 392, r: 30 }],
  nodule: { left: { x: W / 2 - 80, y: 226 }, right: { x: W / 2 + 80, y: 226 }, rx: 30, ry: 24 },
  node: { x: W / 2 + 150, y: 250, rx: 30, ry: 18 },
};
function breastNoduleApp(side) { return state.appearance[side === 'left' ? 'leftBreast' : 'rightBreast']; }
const CANVAS_BR = {
  base() {
    ctx.save();
    speckleBg();
    const a = ANAT_BR;
    // subcutaneous fat band
    ctx.fillStyle = '#4a515b'; ctx.fillRect(a.cx - a.halfW, a.subTop, a.halfW * 2, a.subBot - a.subTop);
    // glandular layer (brighter, fibroglandular)
    ctx.fillStyle = '#6b7480'; ctx.fillRect(a.cx - a.halfW, a.glandTop, a.halfW * 2, a.glandBot - a.glandTop);
    ctx.fillStyle = 'rgba(170,182,192,.20)'; ctx.fillRect(a.cx - a.halfW, a.glandTop, a.halfW * 2, a.glandBot - a.glandTop);
    // Cooper's ligaments (thin bright diagonals in fat)
    ctx.strokeStyle = 'rgba(214,222,230,.5)'; ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(a.cx + i * 70 - 16, a.subTop); ctx.lineTo(a.cx + i * 70 + 16, a.glandTop); ctx.stroke();
    }
    // pectoral muscle band
    ctx.fillStyle = '#565d67'; ctx.fillRect(a.cx - a.halfW, a.pectTop, a.halfW * 2, a.pectBot - a.pectTop);
    // skin line (bright)
    ctx.strokeStyle = '#e6edf6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a.cx - a.halfW, a.skinY); ctx.lineTo(a.cx + a.halfW, a.skinY); ctx.stroke();
    // ribs with bright cortex + posterior shadow
    for (const rb of a.ribs) {
      ctx.fillStyle = '#0a0d12';
      ctx.beginPath(); ctx.arc(rb.x, rb.y, rb.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rb.x, rb.y, rb.r, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    }
    ctx.restore();
  },
  highlight(region) {
    ctx.save(); clipFan();
    const a = ANAT_BR;
    const drawNods = () => {
      if (breastNoduleApp('left') && breastNoduleApp('left').hasNodule) paintNodule(a.nodule.left.x, a.nodule.left.y, a.nodule.rx, a.nodule.ry, breastNoduleApp('left'));
      if (breastNoduleApp('right') && breastNoduleApp('right').hasNodule) paintNodule(a.nodule.right.x, a.nodule.right.y, a.nodule.rx, a.nodule.ry, breastNoduleApp('right'));
    };
    const glandBand = (x, w) => paintBand(x, a.glandTop - 4, w, a.glandBot - a.glandTop + 8, 10);
    switch (region.key) {
      case 'leftBreast': drawNods(); glandBand(a.cx - a.halfW, a.halfW); break;
      case 'rightBreast': drawNods(); glandBand(a.cx, a.halfW); break;
      case 'gland': drawNods(); glandBand(a.cx - a.halfW, a.halfW * 2); break;
      case 'skin': paintBand(a.cx - a.halfW, a.skinY - 6, a.halfW * 2, a.subBot - a.skinY + 10, 8); break;
      case 'duct': {
        drawNods();
        ctx.strokeStyle = ACC + '0.95)'; ctx.lineWidth = 2.5;
        for (const dx of [-46, -16, 16, 46]) {
          ctx.beginPath(); ctx.moveTo(a.cx, a.subTop); ctx.lineTo(a.cx + dx, a.glandBot - 14); ctx.stroke();
        }
        ctx.fillStyle = ACC + '0.9)';
        ctx.beginPath(); ctx.arc(a.cx, a.subTop, 5, 0, Math.PI * 2); ctx.fill();   // nipple convergence
        break;
      }
      case 'flow': {
        drawNods();
        for (const side of ['left', 'right']) {
          const app = breastNoduleApp(side);
          const o = a.nodule[side];
          if (app && app.hasNodule) {
            const rich = /丰富|增多/.test((state.fragments.flow || []).join());
            ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
            ctx.strokeRect(o.x - 36, o.y - 30, 72, 60); ctx.setLineDash([]);
            colorDots(o.x - 30, o.y - 24, 60, 48, rich ? 22 : 8, rich);
          }
        }
        break;
      }
      case 'axilla': {
        const n = a.node;
        ctx.fillStyle = '#2b3038';
        ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx, n.ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#aeb6c0';   // fatty hilum
        ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx * 0.45, n.ry * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        paintEllipse({ x: n.x, y: n.y, rx: n.rx, ry: n.ry });
        break;
      }
    }
    ctx.restore();
  },
};

/* ---------- LIVER anatomy (hepatobiliary sweep) ---------- */
const ANAT_LV = {
  diaphragmY: 96,
  liver: { x: W / 2 - 10, y: 235, rx: 220, ry: 140 },
  portal: { x1: W / 2 - 130, y1: 300, x2: W / 2 + 110, y2: 220 },
  ducts: [{ x1: W / 2 - 70, y1: 180, x2: W / 2 + 30, y2: 150 }, { x1: W / 2 - 40, y1: 210, x2: W / 2 + 70, y2: 200 }],
  gallbladder: { x: W / 2 - 150, y: 332, rx: 30, ry: 52, rot: -0.3 },
  pancreas: { x: W / 2 + 30, y: 372, w: 200, h: 26 },
  spleen: { x: W / 2 + 200, y: 300, rx: 40, ry: 60 },
  lesion: { x: W / 2 + 50, y: 210, rx: 34, ry: 28 },
};
function liverLesionApp() { return state.appearance.liver; }
function drawPortal(highlighted) {
  const p = ANAT_LV.portal;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0a0d12'; ctx.lineWidth = 22;
  ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
  ctx.strokeStyle = highlighted ? ACC + '0.95)' : '#9aa3ad'; ctx.lineWidth = highlighted ? 4 : 2.5;
  // echogenic walls
  const ang = Math.atan2(p.y2 - p.y1, p.x2 - p.x1), nx = Math.sin(ang) * 11, ny = -Math.cos(ang) * 11;
  ctx.beginPath(); ctx.moveTo(p.x1 + nx, p.y1 + ny); ctx.lineTo(p.x2 + nx, p.y2 + ny); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p.x1 - nx, p.y1 - ny); ctx.lineTo(p.x2 - nx, p.y2 - ny); ctx.stroke();
  ctx.restore();
}
const CANVAS_LV = {
  base() {
    ctx.save();
    speckleBg();
    const a = ANAT_LV;
    // liver parenchyma
    fillEllipse(a.liver, '#6b7480');
    // diaphragm — bright curved line at the far field top of the liver
    ctx.strokeStyle = '#e6edf6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(a.liver.x, a.liver.y + 120, 230, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
    // hepatic vessels / ducts (thin dark lines)
    ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 3;
    for (const d of a.ducts) { ctx.beginPath(); ctx.moveTo(d.x1, d.y1); ctx.lineTo(d.x2, d.y2); ctx.stroke(); }
    drawPortal(false);
    // gallbladder (anechoic)
    ctx.fillStyle = '#05080d';
    ctx.beginPath(); ctx.ellipse(a.gallbladder.x, a.gallbladder.y, a.gallbladder.rx, a.gallbladder.ry, a.gallbladder.rot, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#aeb6c0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(a.gallbladder.x, a.gallbladder.y, a.gallbladder.rx, a.gallbladder.ry, a.gallbladder.rot, 0, Math.PI * 2); ctx.stroke();
    // pancreas band
    ctx.fillStyle = '#5c646f'; roundRect(a.pancreas.x - a.pancreas.w / 2, a.pancreas.y - a.pancreas.h / 2, a.pancreas.w, a.pancreas.h, 10); ctx.fill();
    // spleen
    fillEllipse(a.spleen, '#646c77');
    ctx.restore();
  },
  highlight(region) {
    ctx.save(); clipFan();
    const a = ANAT_LV;
    const drawLesion = () => { const app = liverLesionApp(); if (app && app.hasNodule) paintNodule(a.lesion.x, a.lesion.y, a.lesion.rx, a.lesion.ry, app); };
    switch (region.key) {
      case 'liver': drawLesion(); paintEllipse(a.liver); break;
      case 'ducts': {
        drawLesion();
        ctx.strokeStyle = ACC + '0.95)'; ctx.lineWidth = 3;
        for (const d of a.ducts) { ctx.beginPath(); ctx.moveTo(d.x1, d.y1); ctx.lineTo(d.x2, d.y2); ctx.stroke(); }
        break;
      }
      case 'portal': drawLesion(); drawPortal(true); break;
      case 'gallbladder': paintEllipse({ x: a.gallbladder.x, y: a.gallbladder.y, rx: a.gallbladder.rx, ry: a.gallbladder.ry }); break;
      case 'pancreas': paintBand(a.pancreas.x - a.pancreas.w / 2 - 6, a.pancreas.y - a.pancreas.h / 2 - 6, a.pancreas.w + 12, a.pancreas.h + 12, 10); break;
      case 'spleen': paintEllipse(a.spleen); break;
      case 'flow': {
        drawLesion(); drawPortal(true);
        const rich = /丰富|增多|加速/.test((state.fragments.flow || []).join());
        const app = liverLesionApp();
        if (app && app.hasNodule) {
          ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
          ctx.strokeRect(a.lesion.x - 38, a.lesion.y - 32, 76, 64); ctx.setLineDash([]);
          colorDots(a.lesion.x - 32, a.lesion.y - 26, 64, 52, rich ? 18 : 6, rich);
        }
        // a little flow in the portal vein either way
        colorDots((a.portal.x1 + a.portal.x2) / 2 - 18, (a.portal.y1 + a.portal.y2) / 2 - 8, 36, 16, 8, true);
        break;
      }
    }
    ctx.restore();
  },
};

const CANVAS = { thyroid: CANVAS_THY, breast: CANVAS_BR, liver: CANVAS_LV };
function currentCanvas() { return CANVAS[ORGAN.key] || CANVAS_THY; }

function drawBase() { currentCanvas().base(); }
function drawRegionLabel(region) {
  const label = rName(region);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  roundRect(10, H - 34, 24 + label.length * 16, 24, 6); ctx.fill();
  ctx.fillStyle = '#2dd4bf'; ctx.font = '700 15px sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 18, H - 21);
}
function highlightDistractor(region) {
  ctx.save();
  clipFan();
  ctx.fillStyle = 'rgba(245,158,11,.10)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(245,158,11,.95)'; ctx.font = '700 20px sans-serif';
  ctx.textAlign = 'center'; ctx.fillText('⚠ ' + (window.I18N.lang === 'zh' ? '非本次检查区' : 'OUT OF PROTOCOL'), W / 2, 120);
  ctx.textAlign = 'left'; ctx.restore();
  const label = rName(region);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; roundRect(10, H - 34, 24 + label.length * 16, 24, 6); ctx.fill();
  ctx.fillStyle = '#f59e0b'; ctx.font = '700 15px sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 18, H - 21);
}
function highlightRegion(region) {
  if (region.distractor) { highlightDistractor(region); return; }
  currentCanvas().highlight(region);
  drawRegionLabel(region);
}
function animateScan(region, done) {
  const t0 = performance.now();
  const DUR = 1500;
  function frame(now) {
    const p = Math.min(1, (now - t0) / DUR);
    drawBase();
    ctx.save(); clipFan();
    const ang = -FAN.half + 2 * FAN.half * p;
    const x2 = APEX.x + Math.sin(ang) * FAN.rBot, y2 = APEX.y + Math.cos(ang) * FAN.rBot;
    const grd = ctx.createLinearGradient(APEX.x, APEX.y, x2, y2);
    grd.addColorStop(0, 'rgba(255,255,255,.0)');
    grd.addColorStop(1, 'rgba(180,255,245,.55)');
    ctx.strokeStyle = grd; ctx.lineWidth = 18;
    ctx.beginPath(); ctx.moveTo(APEX.x, APEX.y); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
    $('scan-bar').style.width = Math.round(p * 100) + '%';
    if (p < 1) { requestAnimationFrame(frame); }
    else { drawBase(); highlightRegion(region); done(); }
  }
  requestAnimationFrame(frame);
}
function resetMonitor() {
  drawBase();
  ctx.save(); clipFan();
  ctx.fillStyle = 'rgba(45,212,191,.8)'; ctx.font = '600 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t('scan.canvasHint'), W / 2, 110);
  ctx.textAlign = 'left';
  ctx.restore();
  $('monitor-region').textContent = t('scan.idle');
}
function redrawMonitor() {
  if (state.lastRegion) { drawBase(); highlightRegion(state.lastRegion); $('monitor-region').textContent = rName(state.lastRegion); }
  else resetMonitor();
}

/* ---------- utils ---------- */
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* ============================================================
   LANGUAGE
   ============================================================ */
function refreshLibStat() { $('lib-stat').textContent = t('start.lib', casePool().length); }

function applyLanguage() {
  window.I18N.applyStatic();
  refreshLibStat();
  buildSetPicker();
  $('mode-desc').textContent = t(state.mode === 'hard' ? 'mode.hardDesc' : 'mode.easyDesc');
  if (!state.case) return;
  updateCaseBadge();
  renderPatientStrip();
  buildRegionButtons();
  renderFindings();
  renderChat();
  if (activeScreen() === 'scan') {
    redrawMonitor();
    if (!state.busy) {
      $('scan-status').textContent = state.scanned.size
        ? t('scan.done', rName(state.lastRegion || REGIONS[0]))
        : t('scan.statusInitial');
    }
  }
  if (activeScreen() === 'report') goReportRecapOnly();
  if (activeScreen() === 'score' && state.submitted) renderScore();
}
function goReportRecapOnly() {
  $('recap-list').innerHTML = state.findings.length
    ? state.findings.map(findingHtml).join('')
    : `<p class="muted small">${t('report.recapEmpty')}</p>`;
}

/* ============================================================
   WIRING
   ============================================================ */
function scanFromText() {
  const r = resolveRegion($('region-input').value);
  if (!r) { $('scan-status').textContent = t('scan.unrecognized'); return; }
  $('region-input').value = '';
  doScan(r.key);
}

window.I18N.applyStatic();
buildSetPicker();
refreshLibStat();
resetMonitor();
setMode(state.mode);

document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('btn-chat-send').addEventListener('click', chatSubmit);
$('chat-text').addEventListener('keydown', (e) => { if (e.key === 'Enter') chatSubmit(); });
$('btn-start').addEventListener('click', startCase);
$('btn-finish').addEventListener('click', goReport);
$('btn-submit').addEventListener('click', submitReport);
$('btn-again').addEventListener('click', startCase);
$('btn-reset').addEventListener('click', startCase);
$('btn-home').addEventListener('click', goHome);
$('btn-scan-text').addEventListener('click', scanFromText);
$('region-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') scanFromText(); });
$('btn-review').addEventListener('click', () => { alert(t('score.reviewAlert') + tr(state.case.description)); });
$('btn-lang').addEventListener('click', () => { window.I18N.toggle(); applyLanguage(); });
