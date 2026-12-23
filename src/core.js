import { extras, labels } from './demo.js'

export const sum = (xs) => xs.reduce((a, b) => a + b, 0)
export const avg = (xs) => (xs.length ? sum(xs) / xs.length : null)
export const pct = (x) => (x == null ? '—' : Number((100 * x).toFixed(1)) + '%')
export const fmt = (x) => (x == null ? '—' : Number(x.toFixed(2)))
export const uid = () => crypto.randomUUID()
export const tier = (r) =>
  r >= 0.9 ? '优秀' : r >= 0.8 ? '良好' : r >= 0.7 ? '中等' : r >= 0.6 ? '及格' : '待巩固'
export const levels = ['优秀', '良好', '中等', '及格', '待巩固']
export const history = (c) =>
  [...c.works].filter((w) => w.rows.length).sort((a, b) => a.date.localeCompare(b.date))
export const samePaper = (a, b) =>
  !!(
    a &&
    b &&
    a.qs.length === b.qs.length &&
    a.qs.every(
      (q, i) =>
        q.n === b.qs[i].n &&
        q.max === b.qs[i].max &&
        q.clip?.src === b.qs[i].clip?.src &&
        q.text.replace(/\s/g, '') === b.qs[i].text.replace(/\s/g, '') &&
        (q.text || q.clip || a.name === b.name),
    )
  )
export function report(w) {
  if (!w?.rows.length) return null
  const full = sum(w.qs.map((q) => q.max))
  const students = w.rows
    .map((r) => {
      const real = r.marks.filter((x) => x != null)
      const score = real.length === w.qs.length ? sum(real) : null
      return { ...r, score, ratio: score == null ? null : score / full }
    })
    .sort(
      (a, b) => (b.score ?? -1) - (a.score ?? -1) || a.id.localeCompare(b.id, 'zh', { numeric: true }),
    )
  const complete = students.filter((x) => x.score != null)
  let last
  complete.forEach((x, i) => {
    x.rank = i && Math.abs(x.score - complete[i - 1].score) < 1e-7 ? last : i + 1
    last = x.rank
    x.tier = tier(x.ratio)
  })
  const qs = w.qs.map((q, i) => {
    const marks = students.map((r) => r.marks[i]).filter((x) => x != null)
    const count = marks.length,
      got = sum(marks),
      possible = count * q.max
    const miss = students.filter((r) => r.marks[i] != null && r.marks[i] < q.max)
    return {
      ...q,
      index: i,
      count,
      got,
      possible,
      rate: possible ? got / possible : null,
      mean: avg(marks),
      miss,
      correct: count - miss.length,
      zero: marks.filter((x) => x === 0).length,
    }
  })
  const topics = [...new Set(qs.map((q) => q.topic))]
    .map((topic) => {
      const items = qs.filter((q) => q.topic === topic)
      const possible = sum(items.map((q) => q.possible)),
        got = sum(items.map((q) => q.got))
      return { topic, items, possible, got, rate: possible ? got / possible : null }
    })
    .sort((a, b) => (a.rate ?? 2) - (b.rate ?? 2))
  return {
    w,
    qs,
    full,
    students,
    complete,
    topics,
    count: complete.length,
    mean: avg(complete.map((x) => x.score)),
    rate: avg(complete.map((x) => x.ratio)),
    pass: avg(complete.map((x) => Number(x.ratio >= 0.6))),
    top: complete[0]?.score,
    low: complete.at(-1)?.score,
  }
}
export function mastery(reps) {
  const map = new Map()
  reps.forEach((r, i) => {
    const weight = 1 / (1 + 0.3 * (reps.length - 1 - i))
    r.topics.forEach((t) => {
      if (t.rate == null || !t.topic || t.topic === '未标注') return
      const p = map.get(t.topic) || { topic: t.topic, points: [], got: 0, possible: 0 }
      p.points.push({ id: r.w.id, name: r.w.name, rate: t.rate, date: r.w.date })
      p.got += weight * t.got
      p.possible += weight * t.possible
      p.rate = p.got / p.possible
      map.set(t.topic, p)
    })
  })
  return [...map.values()].sort((a, b) => a.rate - b.rate)
}
export function weakList(stats) {
  const threshold = stats.some((x) => x.rate < 0.7) ? 0.7 : 0.8
  return stats
    .filter((x) => x.rate < threshold)
    .slice(0, 2)
    .map((x) => x.topic)
}
export function studentLog(reps, id) {
  return reps.flatMap((r) => {
    const row = r.students.find((x) => x.id === id)
    return row ? [{ ...row, r }] : []
  })
}
export function repeatMiss(reps, topic) {
  const rs = reps.filter((r) => r.qs.some((q) => q.topic === topic && q.count)).slice(-2)
  if (rs.length !== 2) return []
  const marks = (r, x) => {
    const qs = r.qs.filter((q) => q.topic === topic && x.marks[q.index] != null)
    const mx = sum(qs.map((q) => q.max))
    return mx ? sum(qs.map((q) => x.marks[q.index])) / mx : null
  }
  return rs[1].students.flatMap((x) => {
    const a = rs[0].students.find((a) => a.id === x.id)
    if (!a) return []
    const before = marks(rs[0], a),
      now = marks(rs[1], x)
    return before != null && now != null && before < 0.5 && now < 0.5 ? [{ id: x.id, before, now }] : []
  })
}
export function action(topic) {
  const goals = {
    直线与圆的位置关系: '先找圆心和半径，再比较弦心距与半径，检查交点与相切条件。',
    圆的弦与中点: '过圆心作弦的垂线，再用半弦长、弦心距与半径建立关系。',
    两圆的位置关系: '先求圆心距，再与两半径之和、两半径之差的绝对值比较。',
    [labels[0]]: '先检查每一项是否为正数，再决定能否使用基本不等式。',
    [labels[1]]: '先圈出两项，检验它们的积是否固定，写出取等条件。',
    [labels[2]]: '先找出固定的积，再让学生说明两项相等时是否满足已知条件。',
    [labels[3]]: '让学生把和写成常数，比较两个数接近时和相距较远时的乘积。',
    [labels[4]]: '把两题放在一起，先问「取等点在两个范围内都能取到吗？」再用作差法验证最小值。',
    [labels[5]]: '让学生把带系数的项看成整体，先算两项的乘积，再写出等号成立的条件。',
  }
  return (
    goals[topic] ||
    '先展示一道代表题，要求学生标出关键条件并说出第一步。核对原作答后，再安排一道只改变一个条件的题。'
  )
}
// A sequence of isolated glyphs cannot be repaired by removing line breaks.
// PDF operators often paint all superscripts first, then variables and signs.
export function fragmented(text = '') {
  if (/[\ue000-\uf8ff\ufffd]/.test(text)) return true
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  let tiny = 0,
    consecutive = 0
  for (const line of lines) {
    if (line.length <= 2 && !/[\u4e00-\u9fff]/.test(line)) {
      tiny++
      if (++consecutive >= 5) return true
    } else consecutive = 0
  }
  return tiny >= 5 && tiny * 2 >= lines.length
}
export function brokenQuestion(q) {
  return !q.clip && fragmented(q.text)
}
export function infer(text) {
  const t = text.replace(/\s/g, '')
  if (!/椭圆|双曲线|抛物线|圆锥|圆柱/.test(t)) {
    if (/两圆|公切线|公共弦|圆.*(?:外切|内切)|圆.*与圆/.test(t)) return '两圆的位置关系'
    if (/圆/.test(t) && /弦|中点/.test(t)) return '圆的弦与中点'
    if (/圆/.test(t) && /直线|斜率|圆心|半径|切线|交于|圆上|与圆/.test(t)) return '直线与圆的位置关系'
  }
  const rules = [
    ['取值范围与取等', /取等|等号|[xX][≥≤]|[xX](?:>=|<=)|[xX]∈[（(【\[]/],
    ['带系数配凑', /配凑|[2-9][uaxy]\+[0-9]*[vby].*最小/],
    ['定积求和', /定积|(?:uv|xy|ab)=.+最小/],
    ['定和求积', /定和|(?:x\+y|a\+b)=.+最大/],
    ['正数条件', /正数条件|异号|直接.*不等式/],
    ['导数与单调性', /导数|单调|求导|切线|极值/],
    ['函数零点', /零点|实根/],
    ['三角函数', /sin|cos|tan|三角/],
    ['数列', /数列|通项|等差|等比|前n项/],
    ['圆锥曲线', /椭圆|抛物线|双曲线/],
    ['立体几何', /棱柱|棱锥|二面角|正方体|异面/],
    ['概率统计', /概率|抽样|随机|方差/],
    ['集合', /集合|∩|∪/],
    ['向量', /向量/],
    ['常规求最值', /最小值|基本不等式/],
    ['函数', /函数|f\(x\)/],
  ]
  return rules.find(([, re]) => re.test(t))?.[0] || '未标注'
}
export const topicSet = [
  ...labels,
  '圆的弦与中点',
  '直线与圆的位置关系',
  '两圆的位置关系',
  '函数',
  '导数与单调性',
  '函数零点',
  '三角函数',
  '数列',
  '圆锥曲线',
  '立体几何',
  '概率统计',
  '集合',
  '向量',
]
export function splitPaper(raw) {
  const text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 65248))
  const out = []
  for (let line of text.split('\n')) {
    line = line.trim()
    if (!line || /^(第\s*\d+\s*页|[一二三四五六七八九十]+[、.．]|[-—]\s*\d+\s*[-—])/.test(line)) continue
    if (/^(参考答案|答案与解析|答案解析)\s*[:：]?\s*$/.test(line)) break
    const match = line.match(
      /^(?:第\s*(\d{1,3})\s*题[.．。:：、]?|(\d{1,3})\s*(?:[.．](?!\d)|[、。)）:：]))\s*(.*)$/,
    )
    if (match)
      out.push({ n: match[1] || match[2], text: match[3], answer: '', hint: '', hard: false, max: 5 })
    else if (out.length) out.at(-1).text += '\n' + line
  }
  return out.map((q) => {
    for (const [key, re] of [
      ['answer', /(?:【(?:参考)?答案】|(?:参考)?答案[:：])([\s\S]*)/],
      ['hint', /(?:【提示】|提示[:：])([\s\S]*)/],
    ]) {
      const m = q.text.match(re)
      if (m) {
        q[key] = m[1].trim()
        q.text = q.text.slice(0, m.index).trim()
      }
    }
    const pts = q.text.match(/^[（(【[]\s*(\d+)\s*分/)
    if (pts && +pts[1] > 0) q.max = +pts[1]
    const label = q.text.match(/^【([^】]{1,24})】/)
    q.topic = label?.[1] || infer(q.text)
    if (label) q.text = q.text.slice(label[0].length).trim()
    q.hard = /挑战|选做|探究/.test(q.text)
    q.text = q.text.replace(/^【(?:选做|挑战)】/, '')
    return q
  })
}
// Cover the chosen topics before adding more questions from the same topic.
// Suggestions never count as original questions or enter the draft automatically.
export function selectPaper(source, stats, chosen, limit = 5) {
  const topics = [...new Set(chosen)]
  const distinct = new Map()
  source.forEach((q) => {
    if (brokenQuestion(q)) return
    const text = q.clip ? 'image:' + q.n : q.text.replace(/\s/g, '')
    if (!distinct.has(text) || (!topics.includes(distinct.get(text).topic) && topics.includes(q.topic)))
      distinct.set(text, q)
  })
  const sorted = [...distinct.values()]
  const rate = (t) => stats.find((x) => x.topic === t)?.rate ?? 1
  const matches = (t) =>
    sorted.filter((q) => q.topic === t).sort((a, b) => Number(a.hard) - Number(b.hard))
  const missing = topics.filter((t) => !source.some((q) => q.topic === t))
  const selected = []
  const append = (q) => {
    if (q && selected.length < limit && !selected.includes(q)) selected.push(q)
  }
  topics.forEach((t) => append(matches(t)[0]))
  const companion = { [labels[4]]: labels[1], [labels[5]]: labels[2], [labels[3]]: labels[2] }
  topics.forEach((t) => append(matches(companion[t])[0]))
  topics.forEach((t) => append(matches(t).find((q) => q.hard)))
  topics.forEach((t) => append(matches(t).find((q) => !q.hard && !selected.includes(q))))
  sorted.sort((a, b) => Number(a.hard) - Number(b.hard) || rate(a.topic) - rate(b.topic)).forEach(append)
  selected.sort(
    (a, b) =>
      Number(!!a.hard) - Number(!!b.hard) ||
      Number(topics.includes(a.topic)) - Number(topics.includes(b.topic)),
  )
  const draft = selected.map((q) => ({
    ...q,
    origin: '原卷',
    reason: topics.includes(q.topic)
      ? '针对已确认的补练重点'
      : topics.some((t) => companion[t] === q.topic)
        ? '作为对比题，突出条件的变化'
        : '兼顾原卷基础训练',
  }))
  const gaps = missing.map((topic) => ({ topic, suggestion: extras.find((q) => q.topic === topic) }))
  return {
    draft,
    gaps,
    unserved: topics.filter((t) => !missing.includes(t) && !selected.some((q) => q.topic === t)),
  }
}
export function validStore(x) {
  const str = (t) => typeof t === 'string'
  const validQ = (q) =>
    q &&
    str(q.topic) &&
    str(q.text) &&
    str(q.n) &&
    q.n.length > 0 &&
    Number.isFinite(q.max) &&
    q.max > 0 &&
    ['answer', 'hint'].every((k) => q[k] == null || str(q[k])) &&
    (!q.clip ||
      (str(q.clip.src) &&
        q.clip.src.startsWith('data:image/jpeg;base64,/9j/') &&
        q.clip.src.length < 850000 &&
        Number.isFinite(q.clip.ratio) &&
        q.clip.ratio > 0 &&
        q.clip.ratio < 8))
  const list = (qs) =>
    Array.isArray(qs) &&
    qs.length > 0 &&
    qs.length <= 200 &&
    qs.every(validQ) &&
    new Set(qs.map((q) => q.n)).size === qs.length
  return (
    Array.isArray(x?.classes) &&
    x.classes.length > 0 &&
    new Set(x.classes.map((c) => c.id)).size === x.classes.length &&
    x.classes.every(
      (c) =>
        str(c.id) &&
        str(c.name) &&
        Array.isArray(c.tasks) &&
        c.tasks.every(str) &&
        Array.isArray(c.works) &&
        c.works.every(
          (w) =>
            str(w.name) &&
            str(w.id) &&
            str(w.unit) &&
            str(w.date) &&
            list(w.qs) &&
            Array.isArray(w.rows) &&
            w.rows.every(
              (r) =>
                str(r.id) &&
                Array.isArray(r.marks) &&
                r.marks.length === w.qs.length &&
                r.marks.every(
                  (m, i) => m === null || (Number.isFinite(m) && m >= 0 && m <= w.qs[i].max),
                ),
            ),
        ),
    ) &&
    (!x.paper || (str(x.paper.name) && list(x.paper.qs)))
  )
}
