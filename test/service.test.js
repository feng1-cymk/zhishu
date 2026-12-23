import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runModel } from '../service.mjs'
import { instruction, readSuggestion } from '../src/prompts.js'
test('离线提示词与模型指令一致，能读入代码块并拒绝格式错误的回复', () => {
  assert.match(instruction('coach'), /两句/)
  assert.deepEqual(readSuggestion('```json\n["取值范围与取等"]\n```'), ['取值范围与取等'])
  assert.throws(() => readSuggestion('这是一道基础题'))
  assert.throws(() => readSuggestion('null'))
})
test('用模拟服务检查模型请求与四种任务，不连接外网', async (t) => {
  const saved = { ...process.env }
  process.env.AI_BASE_URL = 'https://mock.invalid/v1/'
  process.env.AI_MODEL = 'test-only'
  process.env.AI_API_KEY = 'test-only'
  const prompts = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(String(url), 'https://mock.invalid/v1/chat/completions')
    assert.equal(opts.headers.Authorization, 'Bearer test-only')
    const body = JSON.parse(opts.body)
    assert.equal(body.messages[1].content, '题干与统计')
    assert.equal(body.messages.length, 2)
    prompts.push(body.messages[0].content)
    return Response.json({ choices: [{ message: { content: '模拟模型返回' } }] })
  })
  try {
    for (const task of ['coach', 'tag', 'question', 'solve'])
      assert.equal(await runModel(task, '题干与统计'), '模拟模型返回')
    assert.equal(new Set(prompts).size, 4)
    assert.equal(prompts[0], instruction('coach'))
  } finally {
    for (const k of ['AI_BASE_URL', 'AI_MODEL', 'AI_API_KEY']) {
      if (saved[k] == null) delete process.env[k]
      else process.env[k] = saved[k]
    }
  }
})
