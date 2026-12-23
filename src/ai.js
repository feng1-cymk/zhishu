import { cleanReply } from './mathText'
// The static build only contains the public origin, never account credentials.
export const cloud =
  import.meta.env.MODE === 'pages' ? 'https://zhishu-math-ai.zhishu-math-workbench.workers.dev' : ''
export const provider = 'Cloudflare Workers AI · Gemma 4'
export const maxInputBytes = 4200
export function payloadBytes(input) {
  return new TextEncoder().encode(input).length
}
export async function generate(task, summary, signal, image) {
  const res = await fetch(cloud + '/api/advice', {
    method: 'POST',
    signal,
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task, summary, image }),
  })
  const data = await res.json()
  if (!res.ok || !data.answer) throw Error(data.error || '没有收到可用的回复，请稍后再试。')
  return { ...data, answer: cleanReply(task, data.answer) }
}
export function sampleDiscussion(id) {
  return id === 'g3'
    ? '① 第 2 题中，要让两项相等，x 应该取多少？第 5 题还允许取这个值吗？\n② 如果你猜最小值在左端点取到，该怎样用作差法证明？\n复测　把条件改为 x ≥ 3，请写出最小值以及取得它的条件。'
    : '① 第 3 题中，哪两个数的乘积不变？第 6 题改成 4u + v 后，两项的乘积是多少？\n② 想让这个和取到最小值，应该让哪两项相等？\n复测　保持 uv = 9，把式子改为 9u + v，请写出取等条件。'
}
