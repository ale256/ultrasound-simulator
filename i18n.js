/* ============================================================
   i18n — UI strings (zh / en) + deterministic report translator
   ============================================================ */
(function () {
  let LANG = localStorage.getItem('us_lang') || 'zh';

  // ---- UI strings. Each entry is {zh, en}; a value may be a function(args). ----
  const STR = {
    'app.subtitle': { zh: '超声模拟器 · 沙盒', en: 'Ultrasound Simulator · Sandbox' },
    'btn.reset': { zh: '重置', en: 'Reset' },
    'btn.home': { zh: '返回首页', en: 'Home' },
    'lang.toggle': { zh: 'EN', en: '中文' },

    'start.title': { zh: '检查准备', en: 'Examination Setup' },
    'start.desc': {
      zh: '系统将从真实超声报告库中随机抽取一例作为「金标准」。你扮演超声医师：选择扫查部位 → 系统返回该部位的真实声像所见 → 自行书写报告 → 与原始报告对比并打分 (BLEU)。',
      en: 'A ground-truth case is drawn at random from a library of real reports. You play the sonographer: choose a region to scan → the sandbox returns the real findings for that region → write your own report → get scored against the original (BLEU).',
    },
    'start.lib': {
      zh: (n) => `已选 ${n} 例真实超声报告作为金标准。`,
      en: (n) => `${n} real ultrasound reports selected as ground truth.`,
    },
    'start.button': { zh: '开始检查 · Start Examination', en: 'Start Examination' },

    'set.title': { zh: '报告集（可多选）', en: 'Report sets (select any)' },
    'set.thy_old': { zh: '甲状腺 · 旧版（含病理/化验）', en: 'Thyroid · legacy (with pathology/labs)' },
    'set.thyroid': { zh: '甲状腺 · 新版', en: 'Thyroid · new' },
    'set.breast': { zh: '乳腺', en: 'Breast' },
    'set.liver': { zh: '肝胆胰脾', en: 'Liver / abdomen' },
    'set.count': { zh: (n) => `${n} 例`, en: (n) => `${n} cases` },
    'set.none': { zh: '请至少选择一个报告集。', en: 'Please select at least one report set.' },

    'mode.label': { zh: '难度', en: 'Difficulty' },
    'mode.easy': { zh: '简单模式', en: 'Easy' },
    'mode.hard': { zh: '困难模式', en: 'Hard' },
    'mode.easyDesc': { zh: '用部位按钮扫查，并实时显示「声像所见记录」。', en: 'Scan with region buttons; a live findings log is shown.' },
    'mode.hardDesc': { zh: '无按钮：在对话中自行输入要扫查的部位（仍保留「声像所见记录」）。', en: 'No buttons: type where to scan in a chat (the findings log is still shown).' },

    'chat.start': { zh: '检查已开始。你想先扫查哪个部位？', en: 'Examination started. Which region would you like to scan first?' },
    'chat.next': { zh: '还想扫查哪个部位？（输入「完成」可结束检查）', en: 'Where would you like to scan next? (type "finish" to end the exam)' },
    'chat.unrecognized': { zh: '我没听清是哪个部位。请输入当前检查的部位名称（见上方按钮所列）。', en: "I couldn't tell which region that was. Type a region name for the current exam (see the region buttons)." },
    'chat.scanning': { zh: (r) => `正在扫查 ${r} …`, en: (r) => `Scanning ${r}…` },
    'chat.already': { zh: (r) => `${r} 之前已扫查过，这是当时的所见：`, en: (r) => `${r} was already scanned; here are those findings:` },
    'chat.noFindings': { zh: '你还没有扫查任何部位，先扫查一下再结束吧。', en: "You haven't scanned anything yet — scan a region before finishing." },
    'chat.finishing': { zh: '好的，检查结束。请书写你的报告。', en: 'Alright, examination complete. Please write your report.' },
    'chat.placeholder': { zh: '输入部位，或输入「完成」结束…', en: 'Type a region, or "finish" to end…' },
    'chat.send': { zh: '发送', en: 'Send' },

    'pat.sex': { zh: '性别', en: 'Sex' },
    'pat.age': { zh: '年龄', en: 'Age' },
    'pat.ageUnit': { zh: (a) => `${a} 岁`, en: (a) => `${a} y` },
    'pat.male': { zh: '男', en: 'Male' },
    'pat.female': { zh: '女', en: 'Female' },
    'pat.exam': { zh: '检查', en: 'Exam' },
    'pat.examVal': { zh: '甲状腺及颈部超声', en: 'Thyroid & neck US' },
    'pat.labs': { zh: '实验室', en: 'Labs' },

    'scan.selectTitle': { zh: '选择扫查部位', en: 'Select region to scan' },
    'scan.placeholder': { zh: '或输入部位名称…', en: 'or type a region name…' },
    'scan.scanBtn': { zh: '扫查', en: 'Scan' },
    'scan.idle': { zh: '待机 Idle', en: 'Idle' },
    'scan.statusInitial': { zh: '选择部位开始扫查', en: 'Select a region to begin scanning' },
    'scan.scanning': { zh: (r) => `正在扫查 ${r} …`, en: (r) => `Scanning ${r}…` },
    'scan.done': { zh: (r) => `${r} 扫查完成 ✓`, en: (r) => `${r} scanned ✓` },
    'scan.unrecognized': {
      zh: '无法识别该部位，请使用按钮或输入当前检查的部位名称。',
      en: 'Region not recognized — use the buttons or type a region name for the current exam.',
    },
    'scan.canvasHint': { zh: '选择部位开始扫查', en: 'select a region to begin' },
    'scan.finish': { zh: '完成检查 · Finish & Write Report', en: 'Finish & Write Report' },
    'findings.title': { zh: '声像所见记录', en: 'Findings log' },
    'findings.empty': { zh: '尚未扫查任何部位。你发现的所见会显示在这里。', en: 'No region scanned yet. Findings you discover will appear here.' },

    'report.title': { zh: '书写报告', en: 'Write your report' },
    'report.tip': { zh: '依据你扫查所得书写。仅就已扫查部位据实描述。', en: 'Base it on what you scanned. Describe only the regions you examined.' },
    'report.descLabel': { zh: '超声描述 · Findings', en: 'Findings (description)' },
    'report.conclLabel': { zh: '超声结果 / 印象 · Impression', en: 'Impression (conclusion)' },
    'report.descPh': { zh: '例：甲状腺左侧叶可见一个低回声结节，大小约…', en: 'e.g. The left thyroid lobe shows a hypoechoic nodule measuring approx…' },
    'report.conclPh': { zh: '例：甲状腺左侧叶低回声结节（TI-RADS 4a类）。', en: 'e.g. Hypoechoic nodule in the left lobe (TI-RADS category 4a).' },
    'report.submit': { zh: '提交并评分 · Submit & Score', en: 'Submit & Score' },
    'report.recapTitle': { zh: '你扫查到的所见', en: 'What you collected' },
    'report.recapEmpty': { zh: '（你没有记录任何所见）', en: '(you did not record any findings)' },
    'report.alertEmpty': { zh: '请至少填写超声描述。', en: 'Please fill in at least the findings description.' },

    'score.overallLabel': { zh: '综合', en: 'Overall' },
    'm.bleu': { zh: 'BLEU 文本相似度', en: 'BLEU (text)' },
    'm.f1': { zh: '词元重叠 F1', en: 'Token-overlap F1' },
    'm.keyterm': { zh: (h, t) => `关键术语命中 ${h}/${t}`, en: (h, t) => `Key terms ${h}/${t}` },
    'm.report': { zh: '报告质量', en: 'Report quality' },
    'm.cov': { zh: (a, b) => `部位覆盖 ${a}/${b}`, en: (a, b) => `Coverage ${a}/${b}` },
    'm.efficiency': { zh: '预算匹配度', en: 'Budget match' },
    'm.protocol': { zh: '协议规范性', en: 'Protocol adherence' },
    'm.adaptivity': { zh: '随机应变', en: 'Adaptivity' },
    'm.adaptivityNA': { zh: '随机应变（无可疑·不适用）', en: 'Adaptivity (no suspicion · N/A)' },
    'score.formula': {
      zh: '综合 = 报告质量 40% + 覆盖 15% + 预算匹配 15% + 规范 15% + 应变 15%（完美预算 +5；无可疑时应变权重并入其他）',
      en: 'Overall = report 40% + coverage 15% + budget-match 15% + protocol 15% + adaptivity 15% (perfect budget +5; adaptivity folded in when no suspicion)',
    },

    'budget.label': { zh: '时间预算', en: 'Time budget' },
    'budget.low': { zh: '⏱ 时间预算不足，无法扫查该部位。', en: '⏱ Not enough time budget for this region.' },
    'budget.empty': { zh: '⏱ 预算已耗尽，请完成检查。', en: '⏱ Budget exhausted — please finish the exam.' },
    'finding.distractor': { zh: '⚠ 该部位不属于本次检查协议（多余扫查）。', en: '⚠ This region is outside the current exam protocol (off-protocol scan).' },
    'sus.tag': { zh: '⚠ 可疑', en: '⚠ suspicious' },

    'reason.title': { zh: '临床决策评估 · Clinical reasoning', en: 'Clinical reasoning' },
    'reason.budget': { zh: (s, tot) => `用时 ${s} / ${tot} 单位（剩余 ${tot - s}）`, en: (s, tot) => `Time used ${s} / ${tot} (${tot - s} left)` },
    'reason.ideal': { zh: (ideal, spent) => `本例所需预算 ≈ ${ideal}（你实际用了 ${spent}）`, en: (ideal, spent) => `Ideal budget for this case ≈ ${ideal} (you spent ${spent})` },
    'note.budgetPerfect': { zh: '✓ 完美预算分配：恰好覆盖所需部位、无浪费（+5）', en: '✓ Perfect budget allocation: covered exactly what was needed, no waste (+5)' },
    'note.noDistractors': { zh: '未扫查协议外部位 ✓', en: 'No out-of-protocol regions scanned ✓' },
    'note.distractorsScanned': { zh: (n) => `⚠ 扫查了 ${n} 个协议外部位（扣分）`, en: (n) => `⚠ Scanned ${n} out-of-protocol region(s) (penalized)` },
    'note.reportOOP': { zh: (n) => `⚠ 报告中提及 ${n} 处协议外脏器`, en: (n) => `⚠ Report mentions ${n} out-of-protocol organ(s)` },
    'note.noSuspicion': { zh: '本例无可疑征象，无需升级扫查。', en: 'No suspicious finding in this case; no escalation required.' },
    'note.susEscalatedFull': { zh: '⚠ 发现可疑征象后，及时加扫了应做的补充部位 ✓', en: '⚠ Suspicious finding — escalated the warranted additional regions ✓' },
    'note.susEscalatedPartial': { zh: '⚠ 发现可疑征象，但补充扫查不完整或不及时', en: '⚠ Suspicious finding — escalation incomplete or not responsive' },
    'note.susMissed': { zh: '⚠ 发现可疑征象却未加扫应做的补充部位（漏诊风险）', en: '⚠ Suspicious finding but warranted escalation not performed (missed-workup risk)' },
    'cmp.yours': { zh: '你的报告', en: 'Your report' },
    'cmp.truth': { zh: '原始报告（金标准）', en: 'Original report (ground truth)' },
    'cmp.empty': { zh: '（空）', en: '(empty)' },
    'cmp.impression': { zh: '印象：', en: 'Impression: ' },
    'reveal.pathTitle': { zh: '病理结果 · Pathology', en: 'Pathology' },
    'reveal.hidden': { zh: '(检查时不可见)', en: '(hidden during exam)' },
    'reveal.noPath': { zh: '本例无病理结果（未行穿刺/手术）。', en: 'No pathology for this case (no biopsy/surgery performed).' },
    'cov.title': { zh: '扫查覆盖度 · Coverage', en: 'Coverage' },
    'cov.summary': { zh: (a, b) => `扫查覆盖 ${a}/${b} 个有阳性所见的部位。`, en: (a, b) => `Scanned ${a}/${b} regions that had positive findings.` },
    'cov.noPos': { zh: '本例无相关阳性所见', en: 'no positive finding in this case' },
    'cov.done': { zh: '已扫查', en: 'scanned' },
    'cov.missed': { zh: '⚠ 漏查了有阳性所见的部位', en: '⚠ missed a region with positive findings' },
    'score.again': { zh: '再来一例 · New Case', en: 'New Case' },
    'score.review': { zh: '查看本例完整原始描述', en: 'View full original description' },
    'score.reviewAlert': { zh: '原始超声描述：\n\n', en: 'Original ultrasound description:\n\n' },

    'neg.lymph': { zh: '双侧颈部未探及明显肿大淋巴结。', en: 'No significantly enlarged lymph nodes in the bilateral neck.' },
    'neg.isthmus': { zh: '峡部未见明显增厚。', en: 'No significant thickening of the isthmus.' },
    'neg.size': { zh: '甲状腺大小、形态未见明显异常。', en: 'Thyroid normal in size and morphology.' },
    'neg.echo': { zh: '实质回声均匀，未见明显异常。', en: 'Parenchymal echotexture homogeneous, unremarkable.' },
    'neg.capsule': { zh: '包膜完整，表面光滑。', en: 'Capsule intact, surface smooth.' },
    'neg.flow': { zh: '未探及明显异常血流信号。', en: 'No significant abnormal blood flow detected.' },
    'neg.spectral': { zh: '未见异常频谱多普勒表现，上动脉流速正常。', en: 'No abnormal spectral Doppler; superior thyroid artery velocity normal.' },
    'neg.palpation': { zh: '加压扫查未引出明显压痛。', en: 'No tenderness elicited on probe compression.' },
    'neg.default': { zh: '该部位未见明显异常声像。', en: 'No significant abnormality at this region.' },
  };

  function t(key, ...args) {
    const entry = STR[key];
    if (!entry) return key;
    const v = entry[LANG] != null ? entry[LANG] : entry.zh;
    return typeof v === 'function' ? v(...args) : v;
  }

  /* ============================================================
     Report translator — deterministic phrase mapping (zh -> en).
     Built for the templated thyroid-report vocabulary in the dataset.
     ============================================================ */
  const PAIRS = {
    // ---- compound / negated clauses first (longest win after sort) ----
    'CDFI于结节内未探及明显血流信号': 'CDFI: no significant blood flow detected within the nodule',
    'CDFI于结节内探及少许血流信号': 'CDFI: scant blood flow detected within the nodule',
    'CDFI于结节内探及丰富血流信号': 'CDFI: abundant blood flow detected within the nodule',
    '双侧颈部未探及明显肿大淋巴结': 'no significantly enlarged lymph nodes in the bilateral neck',
    '其内未见明显强回声灶': 'without obvious internal echogenic foci',
    '其内未见强回声灶': 'without internal echogenic foci',
    '其内见多发点状强回声': 'with multiple internal punctate echogenic foci',
    '其内见点状强回声': 'with internal punctate echogenic foci',
    '后伴“彗星尾”征': 'with a comet-tail artifact',
    '后伴声影': 'with posterior acoustic shadowing',
    '后方回声无改变': 'no posterior acoustic change',
    '后方回声增强': 'posterior acoustic enhancement',
    '后方回声衰减': 'posterior acoustic shadowing',
    '实质回声欠均匀': 'slightly heterogeneous parenchymal echogenicity',
    '实质回声不均匀': 'heterogeneous parenchymal echogenicity',
    '实质回声均匀': 'homogeneous parenchymal echogenicity',
    '内部回声欠均匀': 'slightly heterogeneous internal echogenicity',
    '内部回声不均匀': 'heterogeneous internal echogenicity',
    '内部回声均匀': 'homogeneous internal echogenicity',
    '囊实性混合回声结节': 'cystic-solid mixed-echogenicity nodule',
    '囊性无回声结节': 'cystic anechoic nodule',
    '实性低回声结节': 'solid hypoechoic nodule',
    '实性等回声结节': 'solid isoechoic nodule',
    '实性高回声结节': 'solid hyperechoic nodule',
    '混合回声结节': 'mixed-echogenicity nodule',
    '低回声结节': 'hypoechoic nodule',
    '等回声结节': 'isoechoic nodule',
    '无回声结节': 'anechoic nodule',
    '高回声结节': 'hyperechoic nodule',
    '边缘不规则': 'irregular margin',
    '边缘光滑': 'smooth margin',
    '边缘欠清': 'ill-defined margin',
    '边缘清晰': 'well-defined margin',
    '表面光滑': 'smooth surface',
    '包膜完整': 'intact capsule',
    '大小正常': 'normal in size',
    '体积偏小': 'small in volume',
    '体积增大': 'enlarged in volume',
    '请结合实验室检查': 'please correlate with laboratory tests',
    '建议超声引导下穿刺活检': 'US-guided fine-needle aspiration recommended',
    '请结合临床': 'please correlate clinically',
    '未探及明显血流信号': 'no significant blood flow detected',
    '探及少许血流信号': 'scant blood flow detected',
    '探及丰富血流信号': 'abundant blood flow detected',
    '肿大淋巴结': 'enlarged lymph node',
    '双侧颈部': 'bilateral neck',
    // ---- terms ----
    '甲状腺': 'thyroid',
    '左侧叶': 'left lobe', '左叶': 'left lobe',
    '右侧叶': 'right lobe', '右叶': 'right lobe',
    '峡部厚度': 'isthmus thickness', '峡部': 'isthmus',
    '左右径': 'transverse diameter', '前后径': 'AP diameter', '厚度': 'thickness',
    '大小约': 'measuring approximately', '大小': 'size', '体积': 'volume',
    '实质': 'parenchyma', '表面': 'surface', '包膜': 'capsule',
    '可见': 'shows', '较大的约': 'the largest measuring approx.', '较大的': 'the larger one',
    '一个': 'a', '多个': 'multiple', '数个': 'several', '多发': 'multiple',
    '囊实性': 'cystic-solid', '囊性': 'cystic', '实性': 'solid',
    '混合回声': 'mixed echogenicity',
    '低回声': 'hypoechoic', '等回声': 'isoechoic', '无回声': 'anechoic', '高回声': 'hyperechoic',
    '强回声灶': 'echogenic focus', '点状强回声': 'punctate echogenic foci', '微钙化': 'microcalcification',
    '强回声': 'echogenic', '钙化': 'calcification',
    '结节': 'nodule', '团块': 'mass', '占位': 'lesion',
    '纵横比': 'aspect ratio',
    '边缘': 'margin', '内部': 'internal', '其内': 'within it',
    '彗星尾': 'comet-tail', '声影': 'acoustic shadow', '后伴': 'with posterior', '后方回声': 'posterior echo', '回声': 'echogenicity',
    '下极': 'lower pole', '上极': 'upper pole', '中部': 'mid-portion', '中下部': 'mid-to-lower portion', '中上部': 'mid-to-upper portion',
    '于结节内': 'within the nodule', '血流信号': 'blood flow signal',
    '未探及': 'not detected', '探及': 'detected',
    '颈部': 'cervical region', '淋巴结': 'lymph node', '双侧': 'bilateral',
    '未见明显': 'no obvious', '未见': 'no', '明显': 'obvious', '正常': 'normal',
    '建议': 'recommend', '请结合': 'please correlate with', '其内见': 'with internal',
    // ---- pathology / oncology prose (best-effort) ----
    '石蜡切片报告': 'Paraffin section report', '冰冻切片': 'frozen section',
    '乳头状癌': 'papillary carcinoma', '滤泡癌': 'follicular carcinoma', '髓样癌': 'medullary carcinoma',
    '淋巴细胞性甲状腺炎': 'lymphocytic thyroiditis', '桥本': 'Hashimoto',
    '癌组织': 'tumor tissue', '癌栓': 'tumor thrombus', '癌转移': 'metastatic carcinoma',
    '转移': 'metastasis', '侵犯': 'invasion', '侵及': 'invading', '累及': 'involving',
    '脉管': 'vasculature', '神经': 'nerve', '被膜': 'capsule', '砂粒体': 'psammoma body',
    '中央区': 'central compartment', '胸腺组织': 'thymic tissue', '送检': 'submitted specimen',
    '甲状腺周围': 'perithyroidal', '直径': 'diameter', '肿物': 'mass',
    '癌': 'carcinoma', '灶': 'foci', '枚': '', '另见': 'also seen', '少许': 'a small amount of',
    '组织': 'tissue', '找及': 'identified', '其中': 'of which', '左侧': 'left', '右侧': 'right',
    '和': ' and ', '及': ' and ', '与': ' and ', '并': ' and ', '或': ' or ',
    // ---- diffuse thyroid disease (Hashimoto / subacute thyroiditis / hyperthyroidism) ----
    '彩色多普勒探及腺体内血流明显增多': 'color Doppler shows markedly increased blood flow within the gland',
    '彩色多普勒于实质内探及较丰富血流信号': 'color Doppler: fairly abundant blood flow within the parenchyma',
    '彩色多普勒于实质内探及丰富血流信号': 'color Doppler: abundant blood flow within the parenchyma',
    'CDFI于实质内探及少许血流信号': 'CDFI: scant blood flow within the parenchyma',
    'CDFI于其内探及较丰富血流信号': 'CDFI: fairly abundant blood flow within the lesion',
    'CDFI于其内探及丰富血流信号': 'CDFI: abundant blood flow within the lesion',
    'CDFI于其内探及少许血流信号': 'CDFI: scant blood flow within the lesion',
    '呈弥漫性、对称性肿大': 'with diffuse, symmetric enlargement',
    '呈“火海征”样改变': 'with a "sea-of-fire" (thyroid inferno) pattern',
    '实质回声减低、不均匀': 'reduced, heterogeneous parenchymal echogenicity',
    '内部回声减低、不均匀': 'reduced, heterogeneous internal echogenicity',
    '内见片状低回声区': 'with patchy hypoechoic areas',
    '探头挤压时有压痛': 'tenderness on probe compression',
    '甲状腺非对称性肿大': 'asymmetric thyroid enlargement',
    '稀疏的点状回声': 'sparse punctate echoes',
    '毒性弥漫性甲状腺肿': 'toxic diffuse goiter (Graves disease)',
    '桥本氏甲状腺炎': "Hashimoto's thyroiditis", '桥本甲状腺炎': "Hashimoto's thyroiditis",
    '亚急性甲状腺炎': 'subacute thyroiditis',
    '血流明显增多': 'markedly increased blood flow', '血流显著加速': 'markedly accelerated flow',
    '甲状腺上动脉': 'superior thyroid artery', '甲状腺肿大': 'thyroid enlargement',
    '呈网格状改变': 'with a grid-like (lattice) pattern',
    '内部呈弱回声': 'internally low-level echoes', '分布不均匀': 'unevenly distributed',
    '低回声区': 'hypoechoic area', '弥漫性肿大': 'diffuse enlargement',
    '边界不清': 'ill-defined border', '边界欠清': 'poorly-defined border', '边界': 'border',
    '范围约': 'extent approximately', '于实质内': 'within the parenchyma', '实质内': 'within the parenchyma',
    '腺体内': 'within the gland', '彩色多普勒': 'color Doppler',
    '较丰富': 'fairly abundant', '丰富': 'abundant',
    '网格状': 'grid-like', '片状': 'patchy', '稀疏': 'sparse', '弱回声': 'low-level echoes',
    '减低': 'reduced', '明显增多': 'markedly increased', '增多': 'increased',
    '弥漫性': 'diffuse', '对称性': 'symmetric', '非对称性': 'asymmetric', '局限性': 'focal',
    '甲状腺肿': 'goiter', '甲状腺炎': 'thyroiditis', '肿大': 'enlargement',
    '考虑': 'suggestive of', '可能': '', '形态正常': 'normal morphology', '形态': 'morphology',
    '火海征': '"sea of fire" sign', '样改变': '-like change', '改变': 'change',
    '体积偏大': 'enlarged in volume', '压痛': 'tenderness', '挤压': 'compression', '探头': 'probe',
    '分布': 'distribution', '血流': 'blood flow', '一': 'a', '左': 'left ', '右': 'right ',

    // ---- BREAST ----
    '双侧乳腺腺体结构稍紊乱': 'bilateral breast glandular architecture slightly disorganized',
    '未见明确占位性病变': 'no definite space-occupying lesion',
    '未见明显占位性病变': 'no obvious space-occupying lesion',
    '占位性病变': 'space-occupying lesion',
    '双侧乳腺': 'bilateral breasts', '左侧乳腺': 'left breast', '右侧乳腺': 'right breast',
    '左乳': 'left breast', '右乳': 'right breast', '乳腺': 'breast', '乳房': 'breast',
    '腺体结构': 'glandular architecture', '腺体层': 'glandular layer', '腺体': 'glandular tissue',
    '结构紊乱': 'disorganized architecture', '稍紊乱': 'slightly disorganized', '紊乱': 'disorganized',
    '乳导管不扩张': 'lactiferous ducts not dilated', '乳导管': 'lactiferous duct', '导管': 'duct',
    '皮下脂肪层': 'subcutaneous fat layer', '皮下': 'subcutaneous', '皮肤': 'skin', '脂肪层': 'fat layer',
    '软组织各层次显示清晰': 'soft-tissue layers clearly shown', '软组织': 'soft tissue', '层次': 'layers', '显示清晰': 'clearly shown',
    '乳房悬韧带': "Cooper's ligament", '悬韧带': "Cooper's ligament",
    '双侧腋下未见明显肿大淋巴结': 'no significantly enlarged axillary lymph nodes bilaterally',
    '双侧腋下': 'bilateral axillae', '腋下': 'axilla', '腋窝': 'axilla',
    '淋巴门': 'fatty hilum', '皮质': 'cortex',
    '距乳头': 'from the nipple', '乳头': 'nipple', '点钟': "o'clock", '方向': 'direction', '区': ' region',
    '密集点状强回声': 'dense punctate echogenic foci', '其流动': 'showing flow within',
    '绝经后改变': 'postmenopausal change', '腺体萎缩': 'glandular atrophy', '萎缩': 'atrophy',
    '切除术后': 'post-resection', '保乳术后': 'post breast-conserving surgery', '术后': 'post-operative', '原区域': 'in the original surgical bed',
    '边界尚清': 'fairly well-defined border', '边界清晰': 'well-defined border',
    '形态规整': 'regular shape', '形态欠规整': 'slightly irregular shape', '规整': 'regular', '欠规整': 'mildly irregular',

    // ---- LIVER / HEPATOBILIARY ----
    '肝内外胆管未见扩张': 'no intra- or extrahepatic biliary dilatation',
    '门静脉主干内径正常范围': 'main portal vein caliber within normal range',
    '胆囊大小形态如常': 'gallbladder normal in size and shape',
    '胰腺大小形态如常': 'pancreas normal in size and shape',
    '脾脏大小形态如常': 'spleen normal in size and shape',
    '实质回声细密增强': 'fine, dense, increased parenchymal echogenicity',
    '肝肾回声对比增强': 'increased hepatorenal echo contrast',
    '门静脉系统显示欠清晰': 'portal venous system poorly visualized',
    '因腹腔肠气干扰严重': 'due to severe bowel-gas interference',
    '图像显示欠满意': 'suboptimal image quality', '图像显示欠清晰': 'image display unclear',
    '肠气干扰': 'bowel-gas interference', '后场声衰减': 'far-field acoustic attenuation', '后场': 'far field',
    '肝脏形态饱满': 'plump liver contour', '形态饱满': 'plump in contour', '包膜光滑': 'smooth capsule',
    '肝右叶': 'right hepatic lobe', '肝左叶': 'left hepatic lobe', '右前叶': 'right anterior lobe', '右后叶': 'right posterior lobe',
    '肝内管道': 'intrahepatic vasculature', '肝内': 'intrahepatic', '肝脏': 'liver', '肝': 'liver',
    '门静脉主干': 'main portal vein', '门静脉': 'portal vein', '门脉': 'portal vein',
    '内径': 'caliber', '正常范围': 'within normal range', '主干': 'main trunk',
    '肝内外胆管': 'intra- and extrahepatic bile ducts', '胆总管': 'common bile duct', '胆管': 'bile duct',
    '胆囊': 'gallbladder', '壁不厚': 'wall not thickened', '壁': 'wall', '腔内': 'within the lumen', '透声好': 'good sound transmission',
    '胰腺': 'pancreas', '胰管不宽': 'pancreatic duct not widened', '胰管': 'pancreatic duct', '不宽': 'not widened',
    '脾脏': 'spleen', '脾': 'spleen', '肋下未及': 'not palpable below the costal margin', '厚为': 'thickness',
    '后壁回声增强': 'posterior wall acoustic enhancement', '后方回声增强': 'posterior acoustic enhancement',
    '片状低回声区': 'patchy hypoechoic area', '片状低回声': 'patchy hypoechoic', '低回声区': 'hypoechoic area',
    '走行欠清楚': 'course poorly seen', '走行': 'course', '管道': 'vasculature',
    '大小形态如常': 'normal in size and shape', '形态如常': 'normal in shape', '如常': 'normal',
    '稍细密': 'slightly fine and dense', '细密': 'fine and dense', '增强': 'increased', '衰减': 'attenuation',
    '未见扩张': 'no dilatation', '不扩张': 'not dilated', '扩张': 'dilatation',
    '对比': 'contrast', '光滑': 'smooth', '欠清晰': 'poorly visualized', '欠清楚': 'poorly seen', '欠均匀': 'slightly heterogeneous',

    // ---- shared polish (single chars / leftovers; longer phrases already win) ----
    '空间占位': 'space-occupying', '胸壁': 'chest wall', '大者': 'the largest one',
    '明确': 'definite', '占位病变': 'space-occupying lesion', '病变': 'lesion',
    '稍': 'slightly ', '其余': 'the rest', '余': 'the rest of the', '上述': 'the above',
    'Ca': 'cancer ', '见': 'shows ', '内': 'within ',
    'CDFI示': 'CDFI shows ', '显示段': 'the demonstrated segment', '显示': 'demonstrated', '示': 'shows ',
    '未见异常': 'no abnormality', '异常回声': 'abnormal echo', '异常': 'abnormality',
    '位于': 'located at', '于': 'at ', '约': 'approx. ',
    '不均匀': 'heterogeneous', '均匀': 'homogeneous', '增粗': 'coarsened',
    '处': ' site', '结构': 'structure', '扫查': 'on scanning', '周边': 'peripheral',
    '可探及': 'detectable', '可': '', '清晰': 'well-defined', '清楚': 'clearly seen', '晰': '',
    '欠': 'slightly ', '范围为': 'extent', '范围': 'extent',
    '尚': 'fairly ', '厚约': 'thickness approx. ', '厚': 'thickness',
    '为': ' is ', '段': ' segment', '透声': 'sound transmission',
  };
  const SORTED = Object.keys(PAIRS).sort((a, b) => b.length - a.length);

  function translate(text) {
    if (!text || LANG === 'zh') return text;
    let s = String(text);
    // TI-RADS category, handle full/half-width and letter sub-grades
    s = s.replace(/TI-?RADS\s*([0-9][a-c]?)\s*类/gi, 'TI-RADS category $1');
    s = s.replace(/纵横比\s*[＜<]\s*1/g, 'aspect ratio <1 (wider-than-tall)');
    s = s.replace(/纵横比\s*[＞>]\s*1/g, 'aspect ratio >1 (taller-than-wide)');
    for (const zh of SORTED) s = s.split(zh).join(PAIRS[zh] + ' ');
    // punctuation
    s = s
      .replace(/[，、]/g, ', ').replace(/[；;]/g, '; ').replace(/。/g, '. ')
      .replace(/[：:]/g, ': ').replace(/（/g, ' (').replace(/）/g, ') ')
      .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/类/g, '');
    // tidy spacing
    s = s.replace(/\s+([,.;:)])/g, '$1').replace(/\(\s+/g, '(')
      .replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n').trim();
    return s;
  }

  function applyStatic() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      el.placeholder = t(el.getAttribute('data-i18n-ph'));
    });
    document.documentElement.lang = LANG;
  }

  window.I18N = {
    t,
    translate,
    applyStatic,
    get lang() { return LANG; },
    setLang(l) { LANG = l; localStorage.setItem('us_lang', l); },
    toggle() { LANG = LANG === 'zh' ? 'en' : 'zh'; localStorage.setItem('us_lang', LANG); return LANG; },
  };
})();
