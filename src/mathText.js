// The browser and Word export share the same editable, plain math text.
// Unrecognized commands remain visible for review, never evaluated as HTML.
const symbols = {
  ge: '≥',
  geq: '≥',
  le: '≤',
  leq: '≤',
  gt: '>',
  lt: '<',
  ne: '≠',
  neq: '≠',
  geqslant: '≥',
  leqslant: '≤',
  pm: '±',
  mp: '∓',
  cdot: '·',
  times: '×',
  div: '÷',
  approx: '≈',
  equiv: '≡',
  infty: '∞',
  pi: 'π',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  sigma: 'σ',
  phi: 'φ',
  varphi: 'φ',
  omega: 'ω',
  angle: '∠',
  triangle: '△',
  perp: '⊥',
  parallel: '∥',
  circ: '°',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  varnothing: '∅',
  Rightarrow: '⇒',
  Leftrightarrow: '⇔',
  to: '→',
  therefore: '∴',
  because: '∵',
  forall: '∀',
  exists: '∃',
  ldots: '…',
  cdots: '…',
  mid: '|',
  lvert: '|',
  rvert: '|',
  vert: '|',
  quad: ' ',
  qquad: ' ',
  left: '',
  right: '',
  sin: 'sin ',
  cos: 'cos ',
  tan: 'tan ',
  log: 'log',
  ln: 'ln ',
  max: 'max ',
  min: 'min ',
}
export function mathText(input) {
  let s = input
    .replace(/\$\$?([^$]+?)\$\$?/g, '$1')
    .replace(/\\[()[\]]/g, '')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\\([A-Za-z]+)/g, (m, k) => (Object.hasOwn(symbols, k) ? symbols[k] : m))
    .replace(/\\(?:mathbb|mathrm|text|textbf|boxed)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\(?:overrightarrow|vec)\s*\{([^{}]*)\}/g, '向量 $1')
    .replace(/\^\{([23])\}/g, '^$1')
    .replace(/\^(?:\(2\)|2(?!\d|\.\d))/g, '²')
    .replace(/\^(?:\(3\)|3(?!\d|\.\d))/g, '³')
    .replace(/\^\{?°\}?/g, '°')
  for (let i = 0; i < 8; i++) {
    const next = s
      .replace(/\\sqrt\s*\{([^{}]+)\}/g, '√($1)')
      .replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))')
      .replace(/([_^])\{([^{}]+)\}/g, '$1($2)')
    if (next === s) break
    s = next
  }
  return s
    .replace(/\\sqrt\s*(\d)/g, '√($1)')
    .replace(/\\[dt]?frac\s*(\d)(\d)/g, '($1/$2)')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\\%/g, '%')
}
export function cleanReply(task, reply) {
  if (task === 'coach') return mathText(reply)
  if (task !== 'solve' && task !== 'question') return reply
  const result = JSON.parse(reply)
  for (const key of ['text', 'hint', 'answer'])
    if (typeof result?.[key] === 'string') result[key] = mathText(result[key])
  return JSON.stringify(result)
}
