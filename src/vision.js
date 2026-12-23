import { mathText } from './mathText.js'

export function parseScan(text, page) {
  if (text.trim() === '【无题】') return []
  const chunks = text.split(/【题】/).slice(1)
  if (!chunks.length) throw Error('未识别到题目，请对照原页重试。')
  return chunks.map((part) => {
    // Only the first two separators delimit fields. |AB| is mathematical content.
    const m = part.trim().match(/^(\d{1,3})\s*[|｜]([^|｜\n]{1,48})[|｜]([\s\S]+)$/)
    if (!m || !m[3].trim() || !m[2].trim()) throw Error('题号或题干识别不完整。请检查原页后重试。')
    const content = mathText(m[3].trim())
    return {
      n: String(+m[1]),
      page,
      topic: m[2].trim(),
      max: 5,
      text: content.replace(/^【选做】/, '').trim(),
      hard: /【选做】|【挑战】/.test(content),
      answer: '',
      hint: '',
    }
  })
}
export function combinePages(records) {
  const all = []
  for (const [p, items] of Object.entries(records).sort(([a], [b]) => Number(a) - Number(b))) {
    for (const item of items) {
      if (item.n === '0') {
        const q = all.at(-1)
        if (!q || q.page !== Number(p) - 1)
          throw Error('第 ' + p + ' 页从上一题续写，请同时识别前一页或手动合并。')
        q.text += '\n' + item.text
        q.continued = true
      } else all.push({ ...item })
    }
  }
  return all
}
export function anchors(items, view) {
  const list = items
    .filter((i) => i.str?.trim())
    .map((i) => ({
      x: i.transform[4] / view.width,
      y: 1 - i.transform[5] / view.height,
      text: i.str.trim(),
    }))
  const marks = []
  for (let j = 0; j < list.length; j++) {
    const a = list[j],
      b = list[j + 1]
    if (a.x > 0.2 || a.y < 0.01 || a.y > 0.97) continue
    const joined =
      a.text + (b && Math.abs(a.y - b.y) < 0.007 && b.x > a.x && b.x - a.x < 0.07 ? b.text : '')
    const m = joined.match(/^(?:第(\d{1,3})题|(\d{1,3})[．.、](?!\d))/)
    if (m) marks.push({ n: String(+(m[1] || m[2])), y: a.y })
  }
  marks.sort((a, b) => a.y - b.y)
  if (
    view.rotation ||
    marks.some((a, i) => i > 0 && (a.y - marks[i - 1].y < 0.025 || +a.n <= +marks[i - 1].n))
  )
    return []
  return marks
}
export function pickPages(raw, total) {
  const numbers = new Set()
  for (const segment of raw.split(/[,，、]/)) {
    const range = segment.trim().match(/^(\d+)(?:\s*[-至–]\s*(\d+))?$/)
    if (!range) throw Error('请填写页码，例如 1-3,5。')
    const start = Number(range[1]),
      end = Number(range[2] || range[1])
    if (start < 1 || end > total || end < start) throw Error('所选页码不在文件范围内。')
    for (let j = start; j <= end; j++) numbers.add(j)
  }
  if (numbers.size > 6) throw Error('一次最多处理 6 页，可分次继续识别。')
  return [...numbers].sort((a, b) => a - b)
}
export const scanGuide =
  '识别本页的所有数学试题，按原题编号输出。不要解答。注意绝对值和向量箭头，保留根号并严格判断根号的范围，分数请分别看清上方分子及下方分母，逐字核实每个选项的开闭区间。'
export const solveText = (q, grade) =>
  '教学阶段：' +
  grade +
  '。用本年级已学的知识。' +
  (q.clip
    ? '请直接阅读所附原题图。审题时先写出关键条件和数学式。逐一核对上下标、负号、分式、向量箭头、根号与选项端点。看不清时说明待核，不猜测。'
    : '题目如下：\n' + q.text)
