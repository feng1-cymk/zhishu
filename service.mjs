import { instruction } from './src/prompts.js'
export async function runModel(task, summary) {
  const url = new URL(process.env.AI_BASE_URL.replace(/\/+$/, '') + '/chat/completions')
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw Error()
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.AI_API_KEY },
    body: JSON.stringify({
      model: process.env.AI_MODEL,
      messages: [
        {
          role: 'system',
          content: instruction(task),
        },
        { role: 'user', content: summary },
      ],
      max_tokens: 1800,
    }),
  })
  if (!res.ok) throw Error()
  const text = (await res.json())?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) throw Error()
  return text.slice(0, 14000)
}
