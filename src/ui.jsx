import { cloud, generate, sampleDiscussion, payloadBytes } from './ai'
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
import { pct, fmt, avg, fragmented } from './core.js'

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
export function Formula({ value, clip, number }) {
  const [zoom, toggle] = useState(false)
  if (clip)
    return (
      <span className="clipScroll displayedClip">
        <button
          type="button"
          aria-label={'放大或还原原卷第 ' + number + ' 题'}
          aria-pressed={zoom}
          className={zoom ? 'clipZoomed' : 'clipZoom'}
          onClick={() => toggle(!zoom)}
        >
          <img className="sourceClip" src={clip.src} alt={'原卷第 ' + number + ' 题'} />
        </button>
      </span>
    )
  if (fragmented(value || ''))
    return <span className="warmText small">题干中的公式已错序，请重新导入原 PDF。</span>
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
export function Online({
  app,
  summary,
  task = 'coach',
  label = '生成 AI 讲评建议',
  apply,
  sample,
  image,
}) {
  const [open, setOpen] = useState(false),
    [pasted, setPasted] = useState(''),
    [input, setInput] = useState(''),
    [msg, setMsg] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const controller = useRef(null)
  const { status, refresh } = app
  const canSend = status.active && (status.remaining == null || status.remaining > 0)
  const bytes = payloadBytes(input)
  const tooLong = bytes > status.maxInputBytes
  const isExample = !!sample && input === summary
  useEffect(() => () => controller.current?.abort(), [])
  function close() {
    controller.current?.abort()
    controller.current = null
    setOpen(false)
    setBusy(false)
  }
  function useReply(text) {
    try {
      apply(readSuggestion(text))
      close()
    } catch (e) {
      setError(e.message)
    }
  }
  async function go(value) {
    if (controller.current || !canSend || !value.trim()) return
    const job = new AbortController()
    controller.current = job
    const timeout = setTimeout(() => job.abort(), image ? 85000 : 40000)
    setBusy(true)
    setMsg('')
    setError('')
    try {
      const data = await generate(task, value, job.signal, image)
      if (controller.current !== job) return
      if (apply) useReply(data.answer)
      else setMsg(data.answer)
    } catch (e) {
      if (controller.current !== job) return
      setError(
        e.name === 'AbortError'
          ? '生成超时，请稍后再试。'
          : e instanceof TypeError
            ? '当前网络无法连接模型。可以重试，或将下方提示词复制到其他 AI 工具。'
            : e.message,
      )
    } finally {
      clearTimeout(timeout)
      if (controller.current === job) {
        controller.current = null
        setBusy(false)
      }
      refresh()
    }
  }
  function start() {
    setInput(summary)
    setPasted('')
    setMsg('')
    setError('')
    setOpen(true)
    if (sample && canSend) go(summary)
    else if (status.active) refresh()
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      app.notify('已复制')
    } catch {
      setError('浏览器未允许复制，请直接选中内容复制。')
    }
  }
  return (
    <>
      <Button icon={Sparkles} kind={sample ? 'primary' : 'tint'} onClick={start}>
        {label}
      </Button>
      {open && (
        <Modal title={label} close={close}>
          <div className="aiContent stack">
            {status.active && (
              <div className="row spread small muted">
                <span>{status.provider}</span>
                {status.remaining != null && <span>全站今日余 {status.remaining} 次</span>}
              </div>
            )}
            {busy && (
              <div className="aiWait" role="status">
                <span />
                正在根据{sample ? '模拟班级的作业表现' : '已确认的材料'}生成，请稍候…
              </div>
            )}
            {msg && (
              <div aria-live="polite">
                <Note title="AI 实时生成 · 请教师核对">
                  <p className="pre">{msg}</p>
                </Note>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {!canSend && !busy && !msg && (
              <Note title={status.active ? '今日额度已用完' : '当前使用本地分析'}>
                {status.active
                  ? cloud
                    ? '北京时间早上 8 点恢复。'
                    : '次日恢复。'
                  : '在线模型尚未配置。'}
                可以复制提示词到自己的 AI 工具。
              </Note>
            )}
            {isExample && !busy && !msg && (error || !canSend) && (
              <Note title="教研示例 · 非实时生成">
                <p className="pre">{sampleDiscussion(sample)}</p>
              </Note>
            )}
            {msg && (
              <div className="row">
                <Button kind="primary" onClick={() => copy(msg)}>
                  复制讲评建议
                </Button>
                {canSend && <Button onClick={() => go(input)}>再生成一版</Button>}
              </div>
            )}
            {isExample && (
              <p className="small muted">仅使用内置示例题和模拟班级汇总。可修改下方材料后重新生成。</p>
            )}
            <details open={!sample && !busy && !msg}>
              <summary>{sample ? '查看或修改生成依据' : '核对发送内容'}</summary>
              <div className="stack compact">
                {image ? (
                  <>
                    <p className="small">
                      确认后会将这道题的原图与下方文字发送给模型。请核实截图完整且不含个人信息。
                    </p>
                    <img className="sourceClip" src={image} alt="将发送的题图" />
                  </>
                ) : (
                  <p className="small">
                    仅发送任务说明与下方文字。请先移除姓名、编号等可识别信息。不会发送原始文件。
                  </p>
                )}
                <details>
                  <summary>查看任务说明</summary>
                  <p className="pre">{instruction(task, !!cloud)}</p>
                </details>
                <textarea
                  disabled={busy}
                  aria-label="发送前预览"
                  rows="7"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value)
                    setMsg('')
                    setError('')
                  }}
                />
                {tooLong && (
                  <p role="alert">
                    本次材料 {bytes} 字节，已超过 {status.maxInputBytes} 字节。请缩短或分批处理。
                  </p>
                )}
                <div className="row">
                  {canSend && (
                    <Button
                      kind="primary"
                      disabled={busy || !input.trim() || tooLong}
                      onClick={() => go(input)}
                    >
                      {busy ? '生成中…' : '确认发送'}
                    </Button>
                  )}
                  <Button onClick={() => copy(instruction(task) + '\n\n' + input)}>
                    复制完整提示词
                  </Button>
                </div>
              </div>
            </details>
            {canSend && isExample && error && !busy && (
              <Button kind="primary" onClick={() => go(input)}>
                重新连接模型
              </Button>
            )}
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
          </div>
        </Modal>
      )}
    </>
  )
}
