import { instruction, readSuggestion } from '../src/prompts.js'
export { ClassroomBudget } from './budget.js'

const model = '@cf/google/gemma-4-26b-a4b-it'
const provider = 'Cloudflare Workers AI · Gemma 4'
const budgets = { coach: 700, tag: 900, question: 1100, solve: 1550, scan: 2600 }
const maxInputBytes = 4200
const size = (t) => new TextEncoder().encode(t).byteLength
const message = '在线模型暂时无法生成，请稍后重试。也可以复制完整提示词。'

export function extract(result, task) {
  const choice = result?.choices?.[0]
  const raw = choice?.message?.content ?? result?.response
  if (choice?.finish_reason === 'length' || typeof raw !== 'string') throw Error()
  const text = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  if (!text || /<think>|<\/think>/i.test(text) || text.length > 8000) throw Error()
  if (task === 'coach' || task === 'scan') return text
  let obj
  if (task !== 'tag' && text.includes('【提示】')) {
    const parts = text.match(/^(?:【题干】([\s\S]+?))?\s*【提示】([\s\S]+?)\s*【解答】([\s\S]+)$/)
    if (!parts) throw Error()
    obj = { text: parts[1], hint: parts[2], answer: parts[3] }
  } else obj = readSuggestion(text)
  if (task === 'tag') {
    if (
      !Array.isArray(obj) ||
      !obj.length ||
      obj.some((x) => typeof x !== 'string' || !x.trim() || x.length > 48)
    )
      throw Error()
    return JSON.stringify(obj.map((x) => x.trim()))
  }
  const keys = task === 'question' ? ['text', 'hint', 'answer'] : ['hint', 'answer']
  if (keys.some((k) => typeof obj[k] !== 'string' || !obj[k].trim())) throw Error()
  return JSON.stringify(Object.fromEntries(keys.map((k) => [k, obj[k].trim()])))
}
async function quota(env, request) {
  const obj = env.BUDGET.get(env.BUDGET.idFromName('all-classes'))
  const headers = {}
  if (request) {
    const network = request.headers.get('CF-Connecting-IP') || 'shared'
    const day = new Date().toISOString().slice(0, 10)
    const key = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(day + '|' + network))
    headers['X-Visitor'] = Array.from(new Uint8Array(key).slice(0, 16), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
  }
  return (await obj.fetch('https://budget.internal/count', { headers })).json()
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const path = new URL(request.url).pathname
    if (origin !== env.SITE) return new Response('Forbidden', { status: 403 })
    const headers = {
      'Access-Control-Allow-Origin': env.SITE,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    }
    const reply = (body, status = 200) => Response.json(body, { status, headers })
    const fail = (error, status) => reply({ error }, status)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    try {
      if (request.method === 'GET' && path === '/api/status') {
        const { remaining } = await quota(env)
        return reply({ active: true, provider, remaining, maxInputBytes })
      }
      if (request.method !== 'POST' || path !== '/api/advice') return fail('无此服务。', 404)
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || ''))
        return fail('需要 JSON 格式。', 415)
      if (Number(request.headers.get('content-length')) > 1450000)
        return fail('内容太长，请分批处理。', 413)
      let body
      try {
        const reader = request.body.getReader(),
          decoder = new TextDecoder()
        let total = 0,
          raw = ''
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          total += value.byteLength
          if (total > 1450000) {
            await reader.cancel()
            return fail('内容太长，请分批处理。', 413)
          }
          raw += decoder.decode(value, { stream: true })
        }
        body = JSON.parse(raw + decoder.decode())
      } catch {
        return fail('请求格式错误。', 400)
      }
      const { task, summary, image } = body || {}
      if (
        typeof task !== 'string' ||
        !Object.hasOwn(budgets, task) ||
        typeof summary !== 'string' ||
        !summary.trim()
      )
        return fail('请选择一种备课任务并提供有效材料。', 400)
      if (size(summary) > maxInputBytes) return fail('材料过长。请缩短题干或分批标注。', 413)
      if (task === 'scan' || (task === 'solve' && image != null)) {
        if (
          typeof image !== 'string' ||
          image.length > 1400000 ||
          !image.startsWith('data:image/jpeg;base64,/9j/') ||
          /[^a-zA-Z0-9+/=]/.test(image.slice(23))
        )
          return fail('页面图像无效，或超过大小限制。', 400)
      } else if (image != null) return fail('此任务只接收文字。', 400)
      const { remaining, error } = await quota(env, request)
      if (error) return reply({ error, remaining }, 429)
      const result = await env.AI.run(model, {
        messages: [
          { role: 'system', content: instruction(task, true) },
          {
            role: 'user',
            content:
              image != null
                ? [
                    { type: 'image_url', image_url: { url: image } },
                    { type: 'text', text: summary },
                  ]
                : summary,
          },
        ],
        max_completion_tokens: budgets[task],
        temperature: task === 'coach' ? 0.5 : 0.05,
        chat_template_kwargs: { enable_thinking: false },
        stream: false,
      })
      let answer
      try {
        answer = extract(result, task)
      } catch {
        return reply(
          {
            error:
              result?.choices?.[0]?.finish_reason === 'length'
                ? '本次回复超长，未采纳。请分批处理。'
                : '本次回复格式不完整，未改动原有材料。请缩短题目后再试。',
            remaining,
          },
          502,
        )
      }
      return reply({ answer, remaining, provider })
    } catch {
      return fail(message, 503)
    }
  },
}
