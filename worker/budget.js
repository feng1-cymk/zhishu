// A single SQLite-backed Durable Object serializes all reservations. Only counts
// and ephemeral, day-specific network identifiers are kept, never class content.
const dayLength = 86400000
export function allowance(previous, cap, visitor, now) {
  const day = Math.floor(now / dayLength)
  const ledger = previous?.day === day ? previous : { day, used: 0, visitors: {} }
  const total = Math.min(80, Math.max(0, Math.trunc(Number(cap) || 0)))
  const remaining = Math.max(0, total - ledger.used)
  if (!visitor) return { remaining }
  if (!remaining) return { remaining, error: '今日在线演示额度已用完，北京时间早上 8 点恢复。' }
  const record = ledger.visitors[visitor] || { used: 0, times: [] }
  if (record.used >= 24) return { remaining, error: '当前网络今日的体验次数已用完，请明天再试。' }
  const times = record.times.filter((at) => now - at < 60000)
  if (times.length >= 8) return { remaining, error: '请求较频繁，请稍等一分钟再试。' }
  ledger.visitors[visitor] = { used: record.used + 1, times: [...times, now] }
  ledger.used++
  return { remaining: remaining - 1, ledger }
}

export class ClassroomBudget {
  constructor(ctx, env) {
    this.ctx = ctx
    this.env = env
  }
  async fetch(request) {
    const visitor = request.headers.get('X-Visitor') || ''
    const state = await this.ctx.storage.get('quota')
    const { ledger, ...info } = allowance(state, this.env.DAILY_LIMIT, visitor, Date.now())
    if (ledger) await this.ctx.storage.put('quota', ledger)
    return Response.json(info)
  }
}
