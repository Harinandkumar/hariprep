// Read a Bihar STET response sheet PDF (the "Candidate Response Report" exported
// from the BSEB portal) and turn it into per-question answers.
//
// The PDF is parsed in memory only: nothing is written to disk, the database or
// the logs, and candidate details (name, application no, roll no, centre) are
// never extracted, stored or returned.
//
// Layout of the report, one block per question:
//   Question No. N
//   <question text, English + Hindi>
//   Option 1 / Option 2 / Option 3 / Option 4   (option texts)
//   Selected Answer    Option x
//   Correct Answer     Option y
// The text layer also carries a scattered watermark (BS, 19, 26, 66, 86, and
// fragments of the application number), and the answer value can sit a line or
// two below its label, so the reader walks lines and looks ahead.
const path = require('path');

let pdfjsPromise = null;
function getPdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
}

async function extractTokens(buf) {
  const pdfjs = await getPdfjs();
  const base = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: false,
    isEvalSupported: false,
    disableFontFace: true,
    standardFontDataUrl: path.join(base, 'standard_fonts') + path.sep,
    cMapUrl: path.join(base, 'cmaps') + path.sep,
    cMapPacked: true,
    verbosity: 0,
  }).promise;
  const pages = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const toks = [];
      for (const it of tc.items) {
        const s = (it.str || '').replace(/\u00a0/g, ' ').trim();
        if (!s) continue;
        const tr = it.transform || [];
        toks.push({ x: Number(tr[4]) || 0, y: Number(tr[5]) || 0, str: s });
      }
      toks.sort((a, b) => b.y - a.y || a.x - b.x);
      pages.push(toks);
      page.cleanup();
    }
    return { pages, numPages: doc.numPages };
  } finally {
    try { await doc.destroy(); } catch (e) {}
  }
}

// Group the tokens of one page into lines (same baseline).
function toLines(toks) {
  const lines = [];
  for (const t of toks) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(t.y - last.y) <= 2) last.t.push(t);
    else lines.push({ y: t.y, t: [t] });
  }
  for (const l of lines) l.t.sort((a, b) => a.x - b.x);
  return lines;
}

const OPT = /^Option\s*([1-4])$/i;
const QNUM = /^(?:Question\s*No\.?)?\s*\.?\s*(\d{1,3})$/i;

// The label sits at the left margin, but watermark tokens can share its line and
// sort before it, so look for the label anywhere on the left side of the line.
function labelText(line) {
  for (const t of line.t) {
    if (t.x > 120) continue;
    const s = t.str.toLowerCase();
    if (/^question/.test(s) || /^selected/.test(s) || /^correct/.test(s)) return s;
  }
  return '';
}

function questionNumber(line) {
  let seenLabel = false;
  for (const t of line.t) {
    if (t.x > 200) continue;
    if (!seenLabel) {
      if (/^question/i.test(t.str)) seenLabel = true;
      continue;
    }
    const m = QNUM.exec(t.str);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 300) return n;
    }
  }
  return 0;
}

// Find "Option N" in a line, ignoring the left-margin option labels.
function optionValue(line) {
  const t = line.t;
  for (let i = 0; i < t.length; i++) {
    if (t[i].x < 120) continue;
    let m = OPT.exec(t[i].str);
    if (m) return Number(m[1]);
    if (/^Option$/i.test(t[i].str)) {
      for (let j = i + 1; j < Math.min(t.length, i + 4); j++) {
        if (/^Option$/i.test(t[j].str)) break;
        if (/^[1-4]$/.test(t[j].str) && t[j].x > t[i].x && t[j].x - t[i].x < 60) return Number(t[j].str);
      }
    }
  }
  return 0;
}

function readReport(pages) {
  const found = new Map();
  let cur = null;
  for (const toks of pages) {
    const lines = toLines(toks);
    for (let i = 0; i < lines.length; i++) {
      const lab = labelText(lines[i]);
      if (lab.startsWith('question')) {
        const n = questionNumber(lines[i]);
        cur = n ? { n, selected: 0, correct: 0 } : null;
        if (cur) found.set(n, cur);
        continue;
      }
      if (!cur) continue;
      if (lab.startsWith('selected') || lab.startsWith('correct')) {
        const key = lab.startsWith('selected') ? 'selected' : 'correct';
        let v = optionValue(lines[i]);
        // the value sometimes lands on a following line, before the next label
        for (let j = i + 1; !v && j < lines.length && j <= i + 6; j++) {
          const l2 = labelText(lines[j]);
          if (l2.startsWith('question') || l2.startsWith('selected') || l2.startsWith('correct')) break;
          v = optionValue(lines[j]);
        }
        if (v && !cur[key]) cur[key] = v;
      }
    }
  }
  return found;
}

// The paper name printed on the sheet (e.g. "Computer Science P2 7 Nov 2026").
// Only this one field is taken from the header: name, application no, roll no
// and centre are never read.
function readSubject(pages) {
  const first = pages[0] || [];
  for (const line of toLines(first)) {
    const hasLabel = line.t.some((t) => t.x < 120 && /^subject/i.test(t.str));
    if (!hasLabel) continue;
    const parts = line.t.filter((t) => t.x > 200).map((t) => t.str);
    const s = parts.join(' ').replace(/\s+/g, ' ').trim().replace(/\bP (\d)\b/g, 'P$1');
    if (s) return s.slice(0, 80);
  }
  return '';
}

async function parse(buf, fallbackKey) {
  const { pages, numPages } = await extractTokens(buf);
  const total = pages.reduce((a, p) => a + p.length, 0);
  if (!total) {
    return { error: 'no-text', message: 'This PDF has no selectable text, so it looks like a scan or an image. Please download the response sheet PDF from the BSEB portal again and upload that file.' };
  }
  const found = readReport(pages);
  const answers = [...found.values()].filter((q) => q.selected || q.correct);
  if (answers.length < 10) {
    return { error: 'format', message: 'We could not find the answer table in this PDF. It does not look like a BSEB STET response sheet (the "Candidate Response Report" file from the portal).' };
  }

  answers.sort((a, b) => a.n - b.n);
  const rows = [];
  let correct = 0, wrong = 0, unattempted = 0, unknown = 0;
  let keyCmp = 0, keyAgree = 0;
  for (const q of answers) {
    const yours = q.selected || 0;
    const key = q.correct || 0;
    let st;
    if (!yours) { st = 'unattempted'; unattempted++; }
    else if (!key) { st = 'unknown'; unknown++; }
    else if (yours === key) { st = 'correct'; correct++; }
    else { st = 'wrong'; wrong++; }
    if (fallbackKey && fallbackKey[q.n - 1] && key) {
      keyCmp++;
      if (fallbackKey[q.n - 1] === key) keyAgree++;
    }
    rows.push({ n: q.n, yours: yours || null, correct: key || null, st });
  }
  const max = answers.length;
  const scored = correct + wrong;
  return {
    numPages,
    subject: readSubject(pages),
    max,
    rows,
    correct,
    wrong,
    unattempted,
    unknown,
    percent: max ? Math.round((correct / max) * 1000) / 10 : 0,
    attempted: scored,
    keyMatch: keyCmp ? { compared: keyCmp, agree: keyAgree } : null,
  };
}

module.exports = { parse, extractTokens, readReport };
