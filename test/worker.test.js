import test from 'node:test'
import assert from 'node:assert/strict'
import worker, { ClassroomBudget, extract } from '../worker/index.js'
import { allowance } from '../worker/budget.js'
import { instruction } from '../src/prompts.js'

test('模型配额按 UTC 日期重置，按网络和全站分别限流', () => {
  let ledger
  for (let i = 0; i < 24; i++) {
    const at = Math.floor(i / 8) * 61000 + i
    ledger = allowance(ledger, 80, 'one', at).ledger
    if (i === 7) assert.match(allowance(ledger, 80, 'one', at + 1).error, /频繁/)
  }
  assert.match(allowance(ledger, 80, 'one', 200000).error, /网络/)
  assert.equal(allowance(ledger, 80, 'two', 200000).remaining, 55)
  assert.match(allowance(ledger, 25, 'three', 200000).error, /额度/)
  assert.equal(allowance(ledger, 80, 'one', 86400000).remaining, 79)
  assert.equal(allowance(undefined, 0, '', 0).remaining, 0)
  assert.equal(allowance(undefined, 999, '', 0).remaining, 80)
})

test('生成内容解析，拒绝缺字段、截断答案和空标签', () => {
  const format = (text) => ({ choices: [{ message: { content: text }, finish_reason: 'stop' }] })
  assert.deepEqual(
    JSON.parse(extract(format('【题干】求最小值。\n【提示】作差。\n【解答】等号成立。'), 'question')),
    { text: '求最小值。', hint: '作差。', answer: '等号成立。' },
  )
  assert.throws(() => extract(format('【解答】答案'), 'solve'))
  assert.throws(() => extract(format('[""]'), 'tag'))
  assert.throws(() =>
    extract({ choices: [{ message: { content: '答案' }, finish_reason: 'length' }] }, 'coach'),
  )
  assert.match(instruction('tag'), /取值范围与取等/)
  assert.match(instruction('solve', true), /【解答】/)
  assert.match(instruction('solve'), /JSON/)
})

test('仅允许工作台来源、限定任务与输入长度，调用前扣减，计数器不保存材料', async () => {
  const SITE = 'https://feng1-cymk.github.io'
  let ledger,
    calls = 0
  const storage = {
    async get() {
      return ledger
    },
    async put(k, v) {
      ledger = v
    },
  }
  const budget = new ClassroomBudget({ storage }, { DAILY_LIMIT: '2' })
  const env = {
    SITE,
    BUDGET: {
      idFromName: (x) => x,
      get: () => ({ fetch: (url, init) => budget.fetch(new Request(url, init)) }),
    },
    AI: {
      run: async (model, options) => {
        assert.match(model, /gemma/)
        assert.equal(options.messages[1].content, '模拟数据')
        calls++
        if (calls === 2) throw Error('private')
        return { choices: [{ message: { content: '追问' } }] }
      },
    },
  }
  async function call(body, origin = SITE) {
    return worker.fetch(
      new Request('https://test.invalid/api/' + (body ? 'advice' : 'status'), {
        method: body ? 'POST' : 'GET',
        headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.3' },
        body: body ? JSON.stringify(body) : undefined,
      }),
      env,
    )
  }
  const input = { task: 'coach', summary: '模拟数据' }
  assert.equal((await call(input, 'https://invalid.example')).status, 403)
  assert.equal((await call({ ...input, task: 'constructor' })).status, 400)
  assert.equal((await call({ ...input, summary: '题'.repeat(1500) })).status, 413)
  assert.equal((await (await call()).json()).remaining, 2)
  const success = await call(input)
  assert.equal(success.headers.get('Access-Control-Allow-Origin'), SITE)
  assert.equal((await success.json()).answer, '追问')
  const failure = await call(input)
  assert.equal(failure.status, 503)
  assert.doesNotMatch(await failure.text(), /private/)
  assert.equal((await call(input)).status, 429)
  assert.equal(calls, 2)
  assert.doesNotMatch(JSON.stringify(ledger), /模拟数据|192\.0\.2\.3/)
})
