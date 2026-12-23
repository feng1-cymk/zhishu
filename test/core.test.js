import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo, blank, material, labels } from '../src/demo.js'
import {
  mastery,
  report,
  history,
  weakList,
  repeatMiss,
  studentLog,
  splitPaper,
  selectPaper,
  validStore,
  samePaper,
} from '../src/core.js'
import { matrix, checkedRows, matchScores } from '../src/files.js'
const [a, b] = demo().classes
const ra = history(a).map(report),
  rb = history(b).map(report)
const one = mastery(ra),
  two = mastery(rb)
test('每次作业产生可重算的汇总，两个班使用同卷', () => {
  assert.deepEqual(
    ra.at(-1).qs.map((q) => q.correct),
    [46, 42, 39, 34, 19, 30],
  )
  assert.deepEqual(
    rb.at(-1).qs.map((q) => q.correct),
    [46, 40, 43, 34, 36, 18],
  )
  assert.equal(samePaper(ra.at(-1).w, rb.at(-1).w), true)
  assert.equal(samePaper(ra[0].w, rb.at(-1).w), false)
  assert.deepEqual(weakList(one), [labels[4]])
  assert.deepEqual(weakList(two), [labels[5]])
  assert.ok(ra.at(-1).qs[4].rate > 19 / 48)
})
test('核对 48 人满分、部分分和并列名次', () => {
  const r = ra.at(-1)
  assert.equal(r.count, 48)
  assert.equal(r.full, 100)
  assert.equal(r.pass, 0.875)
  assert.equal(r.students[0].rank, 1)
  r.students.forEach((x) => assert.equal(x.rank, 1 + r.students.filter((y) => y.score > x.score).length))
})
test('缺分不等于零分，不参与总分排名', () => {
  const s = structuredClone(a.works[0])
  s.rows[0].marks[0] = null
  s.rows[1].marks[0] = 0
  const r = report(s)
  assert.equal(r.count, 47)
  assert.equal(r.qs[0].count, 47)
  assert.equal(r.qs[1].count, 48)
  assert.equal(r.students.find((x) => x.id === '01').score, null)
  assert.ok(r.qs[0].miss.some((x) => x.id === '02'))
})
test('时间顺序影响加权分，只有一次不能判连续失分', () => {
  assert.notEqual(one[0].rate, mastery([...ra].reverse())[0].rate)
  assert.deepEqual(repeatMiss([ra[0]], labels[4]), [])
  assert.ok(repeatMiss(ra, labels[4]).every((x) => x.before < 0.5 && x.now < 0.5))
  assert.equal(studentLog(ra, '02').length, 4)
})
test('同一原卷分别按两个班的薄弱点选题，均有挑战题', () => {
  const picks = [one, two].map((stats) => selectPaper(material, stats, weakList(stats)))
  assert.notDeepEqual(
    picks[0].draft.map((q) => q.n),
    picks[1].draft.map((q) => q.n),
  )
  picks.forEach(({ draft, gaps }, i) => {
    assert.equal(gaps.length, 0)
    assert.ok(draft.every((q) => q.origin === '原卷' && q.text === material[+q.n - 1].text))
    assert.equal(draft.at(-1).hard, true)
    assert.equal(draft.at(-1).topic, [one, two][i][0].topic)
  })
})
test('原卷缺考点才建议补题，建议不自动加入', () => {
  const p = selectPaper(
    material.filter((q) => q.topic !== labels[4]),
    one,
    [labels[4]],
  )
  assert.equal(p.gaps.length, 1)
  assert.ok(p.gaps[0].suggestion)
  assert.ok(p.draft.every((q) => q.topic !== labels[4] && q.origin === '原卷'))
  const capped = selectPaper(material, one, [labels[4], labels[5]], 1)
  assert.equal(capped.gaps.length, 0)
  assert.equal(capped.unserved.length, 1)
  const duplicate = selectPaper([material[0], { ...material[0], n: '2' }], one, [])
  assert.equal(duplicate.draft.length, 1)
})
test('原卷无对应标签且题库无补题时不挪用其他题型', () => {
  const p = selectPaper(material, one, ['圆锥曲线'])
  assert.equal(p.gaps[0].suggestion, undefined)
})
test('题号、提示、考点和答案能分别解析', () => {
  const p = splitPaper(
    '第一部分\n1. 【定积求和】已知 xy=4，求 x+y 的最小值。\n提示：考虑相等情形\n答案：4\n第2题 若 x ≥ 4，求 x+4/x 的最小值。\n3、正数 u、v 满足 uv=9，求4u+v的最小值。',
  )
  assert.equal(p.length, 3)
  assert.deepEqual(
    p.map((q) => q.topic),
    [labels[2], labels[4], labels[5]],
  )
  assert.equal(p[0].answer, '4')
  assert.equal(p[0].hint, '考虑相等情形')
})
test('按题号匹配乱序成绩，忽略姓名及总分', () => {
  const data = matrix([
    ['学号', '姓名', '第2题', '第1题', '总分'],
    ['满分', null, 8, 6, 14],
    ['001', '不采集', 7, 3, 10],
    ['002', '不采集', 0, null, 0],
  ])
  const qs = matchScores(material.slice(0, 2), data)
  assert.equal(qs[0].max, 6)
  assert.deepEqual(checkedRows(qs, data), [
    { id: '001', marks: [3, 7] },
    { id: '002', marks: [null, 0] },
  ])
  assert.throws(() => checkedRows(qs.slice(0, 1), data))
  assert.throws(() =>
    checkedRows(
      qs.map((q) => ({ ...q, max: 1 })),
      data,
    ),
  )
  assert.throws(() =>
    matrix([
      ['编号', 'Q1'],
      ['01', 2],
      ['01', 0],
    ]),
  )
  assert.throws(() =>
    matrix([
      ['编号', 'Q1'],
      ['01', -1],
    ]),
  )
})
test('两类数据都可备份，损坏的成绩被拒绝', () => {
  const d = demo()
  assert.equal(validStore(d), true)
  assert.equal(validStore(blank()), true)
  d.classes[1].works[0].rows[0].marks[0] = 200
  assert.equal(validStore(d), false)
})
