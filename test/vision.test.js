import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseScan, combinePages, anchors, pickPages } from '../src/vision.js'
import { extract } from '../worker/index.js'

test('保留线段符号、次方和选项端点，页间续写不合并到错误题目', () => {
  const page = parseScan('【题】3|弦长|若 |AB|=4，求 r^(2) 的范围。 A. [1,4/3) B. (1,4/3] ', 2)
  const cont = parseScan('【题】0|续题|C. [1,2) D. (1,2]', 3)
  const joined = combinePages({ 3: cont, 2: page })
  assert.equal(joined.length, 1)
  assert.equal(joined[0].text, '若 |AB|=4，求 r² 的范围。 A. [1,4/3) B. (1,4/3]\nC. [1,2) D. (1,2]')
  assert.equal(page[0].continued, undefined)
  assert.throws(() => combinePages({ 3: cont }))
  assert.throws(() => parseScan('仅输出一段推断文字', 1))
  assert.equal(extract({ response: '【题】3|弦长|若 |AB|=4' }, 'scan'), '【题】3|弦长|若 |AB|=4')
})
test('页码去重、范围上限和跨行题号切片', () => {
  assert.deepEqual(pickPages('1，3-5,4', 6), [1, 3, 4, 5])
  assert.throws(() => pickPages('1-7', 9))
  assert.throws(() => pickPages('0', 9))
  const item = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] })
  const a = anchors(
    [item('1', 50, 700), item('．计算', 57, 700), item('2. 已知', 50, 480), item('3. 右栏', 400, 700)],
    { width: 600, height: 800 },
  )
  assert.deepEqual(
    a.map((m) => m.n),
    ['1', '2'],
  )
})
