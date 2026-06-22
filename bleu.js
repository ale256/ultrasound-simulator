// Character-level BLEU + helpers for scoring Chinese ultrasound reports.
// Chinese has no whitespace word boundaries, so we tokenize per-character
// while keeping ASCII runs (numbers, "TI-RADS", "mm", "CDFI") as single tokens.

(function () {
  function tokenize(text) {
    if (!text) return [];
    const tokens = [];
    let buf = '';
    const flush = () => { if (buf) { tokens.push(buf.toLowerCase()); buf = ''; } };
    for (const ch of String(text)) {
      if (/[A-Za-z0-9.\-]/.test(ch)) {           // keep latin/number/measurement runs together
        buf += ch;
      } else if (/\s/.test(ch)) {
        flush();
      } else if (/[一-鿿]/.test(ch)) {    // CJK -> one token per char
        flush();
        tokens.push(ch);
      } else {
        // punctuation: drop it so phrasing/punctuation differences aren't penalized
        flush();
      }
    }
    flush();
    return tokens;
  }

  function ngramCounts(tokens, n) {
    const m = new Map();
    for (let i = 0; i + n <= tokens.length; i++) {
      const g = tokens.slice(i, i + n).join('');
      m.set(g, (m.get(g) || 0) + 1);
    }
    return m;
  }

  // BLEU with up to 4-grams and add-1 (Laplace) smoothing on higher orders.
  function bleu(candidate, reference, maxN = 4) {
    const cand = tokenize(candidate);
    const ref = tokenize(reference);
    if (cand.length === 0) return { score: 0, precisions: [0, 0, 0, 0], bp: 0, candLen: 0, refLen: ref.length };

    const precisions = [];
    for (let n = 1; n <= maxN; n++) {
      const cCounts = ngramCounts(cand, n);
      const rCounts = ngramCounts(ref, n);
      let match = 0, total = 0;
      for (const [g, c] of cCounts) {
        total += c;
        match += Math.min(c, rCounts.get(g) || 0);
      }
      let p;
      if (n === 1) {
        p = total > 0 ? match / total : 0;
      } else {
        p = (match + 1) / (total + 1);          // smoothing so 0 higher-order matches don't zero out BLEU
      }
      precisions.push(p);
    }

    const bp = cand.length > ref.length ? 1 : Math.exp(1 - ref.length / Math.max(cand.length, 1));
    const usable = precisions.filter((p) => p > 0);
    let geoMean = 0;
    if (usable.length) {
      const logSum = precisions.reduce((s, p) => s + Math.log(Math.max(p, 1e-9)), 0);
      geoMean = Math.exp(logSum / maxN);
    }
    return {
      score: bp * geoMean,
      precisions,
      bp,
      candLen: cand.length,
      refLen: ref.length,
    };
  }

  // Token-overlap F1 (a more forgiving, interpretable companion metric).
  function f1(candidate, reference) {
    const cand = tokenize(candidate);
    const ref = tokenize(reference);
    if (!cand.length || !ref.length) return { f1: 0, precision: 0, recall: 0 };
    const rCounts = ngramCounts(ref, 1);
    const cCounts = ngramCounts(cand, 1);
    let overlap = 0;
    for (const [g, c] of cCounts) overlap += Math.min(c, rCounts.get(g) || 0);
    const precision = overlap / cand.length;
    const recall = overlap / ref.length;
    const f = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return { f1: f, precision, recall };
  }

  // Did the candidate capture key clinical entities present in the reference?
  function keyTermRecall(candidate, reference) {
    const terms = [
      '左侧叶', '右侧叶', '峡部', '实质', '回声', '结节', '囊性', '实性', '混合',
      '低回声', '等回声', '无回声', '强回声', '钙化', '纵横比', '边缘', '血流',
      'cdfi', '淋巴结', 'ti-rads', '光滑', '不规则', '钙化灶',
    ];
    const c = String(candidate || '').toLowerCase();
    const r = String(reference || '').toLowerCase();
    const inRef = terms.filter((t) => r.includes(t));
    const hit = inRef.filter((t) => c.includes(t));
    return { hit: hit.length, total: inRef.length, terms: inRef, matched: hit };
  }

  window.Scoring = { tokenize, bleu, f1, keyTermRecall };
})();
