import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evidence, proofread } from '../src/proof.js'
import { cleanReply, mathText } from '../src/mathText.js'
import { parseScan } from '../src/vision.js'

test('题干以完整的原卷文字为准，不把 ab 的条件误读为 a+b，不带入答案', () => {
  const line = '1. 【正数条件】判断命题「只要 ab > 0，就有 a + b ≥ 2√(ab)」是否为真，并说明理由。'
  const proof = evidence([{ str: line }, { str: '答案：错误。' }], '1')
  const [q] = parseScan('【题】1|不等式|判断命题只要 a+b>0，就有 a+b≥2√(ab) 是否为真，并说明理由。', 1)
  const result = proofread(q, proof)
  assert.equal(result.question.topic, '正数条件')
  assert.match(result.question.text, /ab > 0/)
  assert.doesNotMatch(result.question.text, /错误|答案/)
  assert.equal(result.alternative, q.text)
  assert.match(result.note, /差异/)
  assert.equal(proofread({ ...q, n: '2' }, proof).question.text, q.text)
  assert.equal(proofread({ ...q, continued: true }, proof).question.text, q.text)
})
test('从旧式公式的高括号还原区间，仅核对匹配的选项与端点', () => {
  const rows = ['1．', '取值范围', 'A', '．', '\uf0e9', '\uf0f9', 'B', '．', '\uf0e9', '\uf0f6']
  const proof = evidence(
    rows.map((str, i) => ({ str, transform: [0, 0, 0, 0, i] })),
    '1',
    true,
  )
  const [q] = parseScan('【题】1|区间|取值范围 A. [0, 2) B. (0, 2]', 1)
  const result = proofread(q, proof)
  assert.equal(result.question.text, '取值范围 A. [0, 2] B. [0, 2)')
  assert.match(result.note, /区间开闭/)
  assert.match(result.note, /根号/)
  assert.doesNotMatch(proofread({ ...q, text: '填空___' }, proof).note, /根号/)
  assert.equal(proofread(q).question.text, q.text)
})
test('教师端清理常用数学排版符号，保留未支持的命令和小数指数', () => {
  const reply = JSON.stringify({
    hint: '取值？',
    answer: String.raw`$a+b \ge 2\sqrt{ab}$，$x^{2} \ne 0$`,
  })
  assert.equal(JSON.parse(cleanReply('solve', reply)).answer, 'a+b ≥ 2√(ab)，x² ≠ 0')
  assert.equal(mathText(String.raw`\frac{\sqrt{a^2+b^2}}{c}`), '((√(a²+b²))/(c))')
  assert.equal(mathText(String.raw`\unknown{x} x^2.5 y^35`), String.raw`\unknown{x} x^2.5 y^35`)
})
