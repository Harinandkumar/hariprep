// Where every mock comes from, and the search copy for each exam page.
// One place, so every page tells the same honest story: an official paper, a
// paper rebuilt from a candidate's response sheet, or a practice mock we wrote.
const OFFICIAL = {
  'gate-cse-2025-official-paper': { body: 'IIT Roorkee', paper: 'GATE 2025 CS1 question paper and official answer key' },
  'gate-cse-2024-official-paper': { body: 'IIT', paper: 'GATE 2024 CS1 question paper and final answer key' },
  'bpsc-tre-3-computer-science-pyq-22-jul-2024-set-e': { body: 'BPSC', paper: 'TRE 3.0 Computer Science final answer key, 22 July 2024, Set E' },
  'bpsc-tre-3-english-class-11-12-pyq-22-jul-2024-set-e': { body: 'BPSC', paper: 'TRE 3.0 English (Class 11-12) question booklet, 22 July 2024, Set E, with BPSC provisional answer key' },
};

// pyq      official previous year paper, published by the conducting body
// sheet    questions printed on a candidate's real response sheet
// practice written by HariPrep in the exam pattern
// sample   short sample written by HariPrep to try the interface
function kind(test, examSlug) {
  if (OFFICIAL[test.slug]) return 'pyq';
  if (examSlug === 'bihar-stet') return 'sheet';
  if (/\(sample\)/i.test(test.title || '')) return 'sample';
  return 'practice';
}

function source(test) {
  const o = OFFICIAL[test.slug];
  return o ? o : null;
}

// Search title and description per exam. Written from what the pages actually
// hold: no year is claimed unless the paper is that year's official paper.
const SEO = {
  'gate-cse': {
    title: 'GATE CSE Mock Test: 2025 & 2024 Official Papers | HariPrep',
    desc: 'Attempt the GATE CSE 2025 and 2024 official papers (CS1) free in a GATE-style interface with the official answer keys. Instant score and question-wise review.',
  },
  'ibps-po': {
    title: 'IBPS PO Mains Mock Test: 155-Question Pattern | HariPrep',
    desc: 'Two full-length IBPS PO Mains pattern mocks: 155 questions, 200 marks, 3 hours, separate section timers and 1/4 negative marking. Free, instant results.',
  },
  'bihar-stet': {
    title: 'Bihar STET Paper 2 Computer Science Mock Tests | HariPrep',
    desc: 'Practise Bihar STET Paper 2 Computer Science papers taken from candidates\' official response sheets: 150 MCQs, 150 minutes, no negative marking. Free.',
  },
  'bihar-daroga': {
    title: 'Bihar Daroga (Police SI) Mock Test: 100 Questions | HariPrep',
    desc: 'Bihar Police Sub-Inspector pattern mock: 100 questions, 200 marks, 2 hours. Written by HariPrep, not an official paper. Free, with instant scoring.',
  },
  'bssc-cgl': {
    title: 'BSSC CGL Mock Test: 150-Question Pattern Paper | HariPrep',
    desc: 'BSSC CGL pattern mock: 150 questions, 600 marks, 2 hours 15 minutes. HariPrep-written practice, not an official paper. Free, with instant results.',
  },
  'bihar-aedo': {
    title: 'Bihar AEDO Prelims Mock Test: 150 Questions | HariPrep',
    desc: 'BPSC Bihar AEDO prelims pattern mock: 150 questions, 150 marks, 2 hours. HariPrep-written practice, not an official paper. Free, with instant scoring.',
  },
  'bpsc-tre-4-computer-science': {
    title: 'BPSC TRE Previous Year Papers with BPSC Answer Keys | HariPrep',
    desc: 'Official BPSC TRE 3.0 papers, 22 July 2024, Class 11-12: English (80 questions) and Computer Science (78), each scored against the answer key BPSC published. Free.',
  },
  'tcs-nqt': {
    title: 'TCS NQT Mock Test: Foundation + Advanced, 83 Qs | HariPrep',
    desc: 'Full TCS NQT pattern mock: Foundation 65 MCQs plus Advanced 15 and 3 coding problems, real section timers, Python runs in your browser. Free.',
  },
  'ssc-cgl': {
    title: 'SSC CGL Tier 1 Mock Test: Sample Paper | HariPrep',
    desc: 'SSC CGL Tier 1 sample mock: 4 sections, 0.5 negative marking, exam-style interface. Free practice with instant results and a question-wise review.',
  },
  'jee-main': {
    title: 'JEE Main Mock Test: Sample Paper with MCQ and NAT | HariPrep',
    desc: 'JEE Main Paper 1 sample mock with MCQ and numerical questions, +4/-1 marking and an exam-style interface. Free, with instant results.',
  },
  'neet-ug': {
    title: 'NEET UG Mock Test: Sample Paper | HariPrep',
    desc: 'NEET UG sample mock: Physics, Chemistry and Biology MCQs with +4/-1 marking in an exam-style interface. Free, with instant results.',
  },
};

function seo(exam) {
  const s = SEO[exam.slug];
  if (s) return s;
  return {
    title: exam.name + ' Mock Test: Free Online Practice | HariPrep',
    desc: (exam.name + ': ' + (exam.description || '')).slice(0, 155),
  };
}

module.exports = { kind, source, seo, OFFICIAL };
