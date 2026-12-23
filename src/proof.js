import { splitPaper } from './core.js'

// In older equation editors the top of an extended delimiter identifies its
// shape. The remaining glyphs just extend it vertically. Use visual x order.
const bracketTops = {
  '\uf0e6': '(',
  '\uf0f6': ')',
  '\uf0e9': '[',
  '\uf0f9': ']',
  '\uf028': '(',
  '\uf029': ')',
  '\uf05b': '[',
  '\uf05d': ']',
}
const compact = (s) => s.replace(/[\s「」“”"'，,。．.、]/g, '').replace(/−/g, '-')
const symbols = (s) =>
  s
    .normalize('NFKC')
    .replace(/[^0-9A-Za-z]/g, '')
    .split('')
    .sort()
    .join('')

export function evidence(items, n, longRule) {
  const lines = items.filter((i) => i.str?.trim())
  const first = lines[0]?.str.trim() || ''
  // A complete line in a single Unicode text run is a stronger transcription
  // than an image guess. Exclude multi-run formulae, footers and fragments.
  const printed = splitPaper(first)[0]
  if (
    printed?.n === n &&
    printed.text.length >= 5 &&
    !/[\ufffd\ue000-\uf8ff]/.test(first) &&
    lines.slice(1).every((i) => /^(?:【?(?:参考)?答案[】：:]|【?提示[】：:])/.test(i.str.trim()))
  ) {
    return { printed, labeled: /【[^】]{1,24}】/.test(first) }
  }
  const raw = lines.map((i) => i.str).join('')
  if (!raw.trim()) return {}
  const choices = {}
  let key
  for (const [index, item] of lines.entries()) {
    const label =
      item.str.trim().match(/^([A-D])[.．、]/)?.[1] ||
      (/^[A-D]$/.test(item.str.trim()) && /^[.．、]/.test(lines[index + 1]?.str.trim())
        ? item.str.trim()
        : '')
    if (label) {
      key = label
      choices[key] = []
    } else if (key && bracketTops[item.str]) {
      choices[key].push({ x: item.transform[4], ch: bracketTops[item.str] })
    }
  }
  const ends = {}
  for (const [letter, group] of Object.entries(choices)) {
    const seq = group
      .sort((a, b) => a.x - b.x)
      .map((o) => o.ch)
      .join('')
    if (/^(?:[([][)\]])+$/.test(seq)) ends[letter] = seq
  }
  return {
    fingerprint: symbols(
      raw.replace(/^\s*(?:第\s*)?\d+\s*(?:题|[．.、])/, '').replace(/[\ue000-\uf8ff]/g, ''),
    ),
    ends,
    longRule,
    vector: /\uf075+\uf072/.test(raw),
  }
}

function alignIntervals(text, ends) {
  if (!ends || Object.keys(ends).length < 2 || !/范围|区间|取值|集合/.test(text)) return text
  const parts = text.split(/([A-D]\s*[.．、])/)
  for (let i = 1; i < parts.length; i += 2) {
    const shape = ends[parts[i][0]]
    const values = parts[i + 1].split(/([∪]|\s+U\s+)/)
    if (!shape || values.length + 1 !== shape.length) continue
    for (let j = 0; j < values.length; j += 2) {
      values[j] = values[j].replace(
        /^(\s*)[(（\[](.+?[,，].+?)[)）\]](\s*[。.]?\s*)$/s,
        (_, before, body, after) => before + shape[j] + body + shape[j + 1] + after,
      )
    }
    parts[i + 1] = values.join('')
  }
  return parts.join('')
}

// Match by page and original question number before comparing. Any conflict is
// visible in the review UI. No OCR evidence or alternate text is sent to AI.
export function proofread(q, proof = {}) {
  if (q.continued) return { question: q }
  const notes = []
  let question = { ...q }
  const print = proof.printed
  if (print?.n === q.n && !/〔见原图〕/.test(q.text)) {
    const text = q.text.replace(/^【[^】]{1,24}】/, '').trim()
    const common = print.text.match(/[\u4e00-\u9fff]/g) || []
    if (
      common.length >= 4 &&
      common.filter((c) => text.includes(c)).length >= common.length * 0.8 &&
      text.length < print.text.length * 1.6 + 5
    ) {
      if (compact(print.text) !== compact(text))
        notes.push('AI 转录与 PDF 文字有差异，已保留原文，请对照截图。')
      question = {
        ...q,
        text: print.text,
        topic: proof.labeled ? print.topic : q.topic,
        hard: print.hard || q.hard,
        max: print.max,
      }
    }
  } else {
    const adjusted = alignIntervals(q.text, proof.ends)
    if (adjusted !== q.text) notes.push('已按原卷字符修正区间开闭，请复查。')
    question.text = adjusted
    if (proof.fingerprint && proof.fingerprint !== symbols(q.text))
      notes.push('数字或字母与文字层不一致，请核对分式、上下标和点名。')
    if (proof.longRule && !/√|_{2,}/.test(q.text))
      notes.push('原图有长横线，请核对是否漏了根号或分数线。')
    if (proof.vector && !/向量|→|⃗/.test(q.text)) notes.push('原卷含向量箭头，请核对数量积。')
  }
  if (/待核|见原图|\\[a-zA-Z]+/.test(question.text)) notes.push('有未确认的符号或图示，请补充题意。')
  return { question, note: notes.join(' '), alternative: q.text !== question.text ? q.text : '' }
}
