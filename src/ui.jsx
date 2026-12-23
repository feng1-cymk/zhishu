import { instruction, readSuggestion } from './prompts.js'
import React, { useState, useEffect, useRef } from 'react'
import {
  X,
  ArrowRight,
  ChevronRight,
  Sparkles,
  Download,
  Plus,
  ArrowLeft,
  Info,
  FileUp,
  Check,
} from 'lucide-react'
import { pct, fmt, avg } from './core.js'

export const Button = ({ children, icon: Icon, kind = '', ...rest }) => (
  <button type="button" className={'btn ' + kind} {...rest}>
    {Icon && <Icon size={16} />} {children}
  </button>
)
export const Back = ({ onClick, children = '返回' }) => (
  <Button kind="text" icon={ArrowLeft} onClick={onClick}>
    {children}
  </Button>
)
export const Card = ({ children, className = '' }) => (
  <div className={'card ' + className}>{children}</div>
)
export function Meter({ rate, alt = false }) {
  return (
    <div className="meter">
      <div
        className={alt ? 'violet' : ''}
        style={{ width: Math.max(0, Math.min(100, rate * 100)) + '%' }}
      />
    </div>
  )
}
export const Heading = ({ title, sub, children }) => (
  <div className="row spread">
    <div>
      <h2>{title}</h2>
      {sub && <p className="muted small">{sub}</p>}
    </div>
    {children}
  </div>
)
export const Note = ({ title = '教学建议', children, kind = '' }) => (
  <div className={'note ' + kind}>
    <b>
      <Sparkles size={16} /> {title}
    </b>
    <div>{children}</div>
  </div>
)
export const Tag = ({ children, kind = '' }) => <span className={'tag ' + kind}>{children}</span>
export const Stat = ({ items }) => (
  <div className="stats">
    {items.map(([label, value, foot]) => (
      <div className="stat" key={label}>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{foot}</small>
      </div>
    ))}
  </div>
)
export function Modal({ title, close, children, wide = false }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      className={wide ? 'wide' : ''}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <Button kind="icon" aria-label="关闭" icon={X} onClick={close} />
      </div>
      <div className="modal-body stack">{children}</div>
    </dialog>
  )
}
export function FilePick({ accept, label, load, disabled = false }) {
  const input = useRef()
  return (
    <>
      <input
        type="file"
        aria-label={label}
        ref={input}
        hidden
        accept={accept}
        onChange={(e) => {
          const file = e.target.files[0]
          e.target.value = ''
          if (file) load(file)
        }}
      />
      <Button icon={FileUp} disabled={disabled} onClick={() => input.current.click()}>
        {label}
      </Button>
    </>
  )
}
export function Formula({ value }) {
  return (
    <span className="math">
      {String(value || '')
        .split(/(\d+\/[a-zA-Z](?!\w))/g)
        .map((s, i) =>
          /^\d+\/[a-zA-Z]$/.test(s) ? (
            <span key={i} className="frac">
              <span>{s.split('/')[0]}</span>
              <span>{s.at(-1)}</span>
            </span>
          ) : (
            s
          ),
        )}
    </span>
  )
}
export const Empty = ({ title, children, action }) => (
  <div className="card empty">
    <Info />
    <h2>{title}</h2>
    <p className="muted">{children}</p>
    {action}
  </div>
)
export function Wave() {
  return (
    <svg className="wave" viewBox="0 0 390 118" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="glow" x1="0" y1="0" x2="390" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4876ec" stopOpacity=".01" />
          <stop offset=".38" stopColor="#4375f3" />
          <stop offset=".8" stopColor="#6d96ff" />
          <stop offset="1" stopColor="#68b5fa" stopOpacity=".02" />
        </linearGradient>
      </defs>
      {Array.from({ length: 23 }, (_, i) => (
        <path
          key={i}
          stroke="url(#glow)"
          strokeWidth="1.4"
          opacity={0.86 - i * 0.022}
          d={`M-12 ${67 + i * 2} C78 ${129 - i * 3} 116 ${-47 + i * 8} 190 ${42 + i * 2.65} S302 ${-46 + i * 9} 412 ${26 + i * 3.6}`}
        />
      ))}
      <g fill="#4e82f9">
        <circle cx="190" cy="42" r="4" />
        <circle cx="190" cy="42" r="11" opacity=".14" />
        <circle cx="93" cy="21" r="2.5" opacity=".5" />
      </g>
      <path d="M190 42V111M312 11V111" stroke="#3567ed" strokeDasharray="2 4" opacity=".4" />
    </svg>
  )
}
export function Bars({ data, onSelect, label = '得分率', selected, unit = '%', max = 1 }) {
  return (
    <div className="bars flexScroll">
      {data.map(([name, value, extra], i) => {
        const tip =
          name +
          ' · ' +
          label +
          ' ' +
          (unit === '%' ? pct(value) : value + unit) +
          (extra ? ' · ' + extra : '')
        return (
          <button
            key={i}
            title={tip}
            aria-label={tip}
            className={'bar ' + (i === selected ? 'chosen' : '')}
            disabled={!onSelect}
            onClick={() => onSelect?.(i)}
          >
            <span className="bar-top">{unit === '%' ? pct(value) : value}</span>
            <div className="barArea">
              <span
                style={{ height: Math.max(value ? 2 : 0, (100 * value) / max) + '%' }}
                className={unit === '%' && value < 0.7 ? 'weak' : ''}
              />
            </div>
            <small>{name}</small>
          </button>
        )
      })}
    </div>
  )
}
export function Trend({ rows, legend = '班级得分率', comparison = '班级平均', pick }) {
  const [at, setAt] = useState(rows.length - 1)
  if (!rows.length) return <p className="muted">暂无可比记录。</p>
  const k = Math.min(at, rows.length - 1),
    row = rows[k] || rows.at(-1)
  const x = (i) => (rows.length === 1 ? 205 : 40 + (i * 360) / (rows.length - 1)),
    y = (v) => 151 - v * 135
  return (
    <div className="trend">
      <div className="row small">
        <span className="blueDot">{legend}</span>
        {rows.some((r) => r[2] != null) && <span className="purpleDot">{comparison}</span>}
      </div>
      <svg viewBox="0 0 432 181" aria-label="历次得分率变化">
        {[0, 0.5, 1].map((n) => (
          <g key={n}>
            <text x="0" y={y(n) + 4}>
              {pct(n)}
            </text>
            <path d={`M38 ${y(n)}H413`} stroke="#dfe8f5" strokeDasharray="4 4" />
          </g>
        ))}
        {[2, 1].map((col, idx) => (
          <g key={col} style={{ color: idx ? '#376ae3' : '#9574e6' }}>
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray={idx ? '' : '5 4'}
              d={rows
                .map((r, i) =>
                  r[col] == null
                    ? ''
                    : (i && rows[i - 1][col] != null ? 'L' : 'M') + x(i) + ' ' + y(r[col]),
                )
                .join(' ')}
            />
            {rows.map(
              (r, i) =>
                r[col] != null && (
                  <circle
                    key={i}
                    cx={x(i)}
                    cy={y(r[col])}
                    r={k === i ? 5 : 3}
                    stroke="currentColor"
                    fill="white"
                    strokeWidth="2.5"
                  />
                ),
            )}
          </g>
        ))}
        {rows.map((r, i) => (
          <g key={i}>
            <rect
              x={x(i) - Math.min(20, 180 / rows.length)}
              width={Math.min(40, 360 / rows.length)}
              height="175"
              fill="transparent"
              onMouseEnter={() => setAt(i)}
              onClick={() => setAt(i)}
            >
              <title>{r[0] + ' ' + pct(r[1])}</title>
            </rect>
            {(i === 0 || i === rows.length - 1 || rows.length < 7) && (
              <text x={x(i)} y="173" textAnchor="middle">
                {r[3] || i + 1}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="row spread small">
        <select aria-label="查看历史时间点" value={k} onChange={(e) => setAt(+e.target.value)}>
          {rows.map((r, i) => (
            <option key={i} value={i}>
              {r[0]}
            </option>
          ))}
        </select>
        <span>
          {pct(row[1])}
          {row[2] != null && ' / ' + pct(row[2])}
        </span>
      </div>
      {rows.length === 1 && <p className="muted small">仅有一次记录，再导入一次可看变化。</p>}
    </div>
  )
}
export function Online({ app, summary, task = 'coach', label = '生成 AI 讲评建议', apply }) {
  const [open, setOpen] = useState(false),
    [pasted, setPasted] = useState(''),
    [input, setInput] = useState(''),
    [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false)
  const { status, refresh } = app
  const canSend = status.active && status.remaining > 0
  function useReply(text) {
    try {
      apply(readSuggestion(text))
      setOpen(false)
    } catch (e) {
      setMsg(e.message)
    }
  }
  async function go() {
    setBusy(true)
    setMsg('')
    try {
      const res = await fetch('/api/advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, summary: input }),
      })
      const json = await res.json()
      if (!res.ok) throw Error(json.error)
      if (apply) {
        useReply(json.answer)
      } else setMsg(json.answer)
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBusy(false)
      refresh()
    }
  }
  return (
    <>
      <Button
        icon={Sparkles}
        kind="tint"
        onClick={() => {
          setInput(summary)
          setPasted('')
          setMsg('')
          setOpen(true)
        }}
      >
        {label}
      </Button>
      {open && (
        <Modal title={label} close={() => !busy && setOpen(false)}>
          {canSend ? (
            <p>
              服务 {status.provider} · 今日剩余 {status.remaining}{' '}
              次。仅发送任务说明和下方材料。请先移除身份信息。
            </p>
          ) : (
            <Note title="当前使用本地分析">
              {status.active ? '今日额度已用完。' : '在线模型尚未配置。'}
              可先移除身份信息，再复制提示词到自己的 AI 工具。
            </Note>
          )}
          <details>
            <summary>查看任务说明</summary>
            <p className="pre">{instruction(task)}</p>
          </details>
          <textarea
            aria-label="发送前预览"
            rows="8"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <div className="row">
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(instruction(task) + '\n\n' + input)
                  app.notify('已复制')
                } catch {
                  app.notify('请直接选中内容复制')
                }
              }}
            >
              复制完整提示词
            </Button>
            {canSend && (
              <Button kind="primary" disabled={busy || !status.remaining || !input.trim()} onClick={go}>
                {busy ? '生成中…' : '确认发送'}
              </Button>
            )}
          </div>
          {apply && (
            <details>
              <summary>粘贴其他 AI 工具的回复</summary>
              <label>
                请粘贴完整 JSON，应用后仍需校对
                <textarea
                  rows="4"
                  maxLength={32000}
                  value={pasted}
                  aria-label="AI 回复"
                  onChange={(e) => setPasted(e.target.value)}
                />
              </label>
              <Button kind="tint" disabled={busy || !pasted.trim()} onClick={() => useReply(pasted)}>
                填入待核内容
              </Button>
            </details>
          )}
          {msg && (
            <Note title={apply ? '请核对返回内容' : '讲评建议 · 待核对'}>
              <p className="pre">{msg}</p>
            </Note>
          )}
        </Modal>
      )}
    </>
  )
}
