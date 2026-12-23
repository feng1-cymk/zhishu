import test from 'node:test'
import assert from 'node:assert/strict'
import { fragmented, brokenQuestion, infer, samePaper, selectPaper } from '../src/core.js'
import { needsCrops, originalQuestion, mergeScan, pairTranscript } from '../src/proof.js'
import { solveText } from '../src/vision.js'
import worker from '../worker/index.js'

const raw = '已知直线\n(\n)\n1\n0\nl\na\nx\n-\n与圆交于两点，弦的最小值为'
test('按原题号合并校对稿，拒绝重复、漏题和错序文字', () => {
  const original = [make(1), make(2)]
  const a = { n: '2', text: '题干二', topic: '弦长', answer: '解答二' }
  const b = { n: '1', text: '题干一', topic: '半径', answer: '解答一' }
  const merged = pairTranscript(original, [a, b])
  assert.equal(merged[0].answer, '解答一')
  assert.equal(merged[0].clip, original[0].clip)
  assert.throws(() => pairTranscript(original, [a]))
  assert.throws(() => pairTranscript(original, [a, a]))
  assert.throws(() => pairTranscript(original, [a, { ...b, text: raw }]))
})
const make = (n) =>
  originalQuestion('' + n, 1, {
    src: 'data:image/jpeg;base64,/9j/' + n,
    ratio: 0.22,
    words: '已知直线与圆交于点弦的中点最小值',
  })
test('拦截旧版逐字换行与错序数学字形，不拦截正常选项', () => {
  assert.ok(brokenQuestion({ text: raw }))
  assert.ok(needsCrops([], raw))
  assert.ok(needsCrops([{ str: '\uf02b' }], '1. 计算'))
  assert.equal(fragmented('向量的坐标是\nA. (1,0)\nB. (0,1)\nC. (0,0)\nD. (1,1)'), false)
  assert.equal(infer(raw), '圆的弦与中点')
  assert.equal(selectPaper([{ text: raw }], [], [], 5).draft.length, 0)
})
test('不同原图不会因空题干合并，按题号匹配历史记录', () => {
  const qs = Array.from({ length: 20 }, (_, i) => make(i + 1))
  const { draft } = selectPaper(qs, [], [], 20)
  assert.equal(draft.length, 20)
  assert.equal(draft[8].clip.src, qs[8].clip.src)
  assert.equal(draft[8].text, '')
  assert.equal(draft[8].topic, '圆的弦与中点')
  assert.ok(!('words' in draft[8].clip))
  assert.equal(samePaper({ qs }, { qs: structuredClone(qs) }), true)
  assert.equal(samePaper({ qs }, { qs: qs.map((q) => ({ ...q, clip: make(1).clip })) }), false)
})
test('单题补录保留其他题目和原图；按图解题不带入误读的文字', () => {
  const qs = [make(1), make(2), make(3)]
  const incoming = { ...make(2), clip: undefined, text: '疑似误读' }
  const { checked } = mergeScan(qs, [incoming], {})
  assert.equal(checked.length, 3)
  assert.equal(checked[1].clip.src, qs[1].clip.src)
  assert.equal(checked[1].text, '疑似误读')
  assert.doesNotMatch(solveText(checked[1], '高二'), /疑似误读/)
  assert.match(solveText(checked[1], '高二'), /原题图/)
})
test('图片解题仅允许使用已确认题图的解题与识题任务，普通任务拒绝图像', async () => {
  const SITE = 'https://test.invalid'
  const image = 'data:image/jpeg;base64,/9j/AA=='
  let calls = 0
  const env = {
    SITE,
    BUDGET: { idFromName: (s) => s, get: () => ({ fetch: () => Response.json({ remaining: 2 }) }) },
    AI: {
      run: async (_, options) => {
        calls++
        assert.equal(options.messages[1].content[0].image_url.url, image)
        assert.equal(options.messages[1].content[1].text, '题意')
        return { response: '【提示】画图【解答】按题意验算' }
      },
    },
  }
  const send = (task, img) =>
    worker.fetch(
      new Request(SITE + '/api/advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: SITE },
        body: JSON.stringify({ task, summary: '题意', image: img }),
      }),
      env,
    )
  assert.equal((await send('coach', image)).status, 400)
  assert.equal((await send('solve', 'broken')).status, 400)
  assert.equal((await send('solve', image)).status, 200)
  assert.equal(calls, 1)
})
