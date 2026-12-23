import React, { useState } from 'react'
import { FilePick, Button, Tag, Modal, Online, Note } from './ui'
import { uid, topicSet, splitPaper, infer } from './core'
import { paperFile, scoresFile, matchScores, checkedRows } from './files'
import { Plus, Trash2, Check, Download } from 'lucide-react'
import { template } from './template'
import Scan from './Scan'
import { cloud, generate } from './ai'
import { scanGuide, parseScan } from './vision'
import { proofread } from './proof'

export function TopicsList({ app }) {
  const ts = new Set([
    ...topicSet,
    ...app.stats.map((x) => x.topic),
    ...(app.db.paper?.qs || []).map((q) => q.topic),
  ])
  return (
    <datalist id="topics">
      {[...ts].map((t) => (
        <option key={t} value={t} />
      ))}
    </datalist>
  )
}
const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
export default function Import({ app, config, close }) {
  const bank = config.bank,
    w = config.work,
    isEdit = !!w
  const [name, nameSet] = useState(w?.name || ''),
    [unit, setUnit] = useState(w?.unit || ''),
    [date, setDate] = useState(w?.date || today())
  const [qs, setQs] = useState(w?.qs || []),
    [input, setInput] = useState(
      w?.rows?.length ? { cols: w.qs.map((q) => ({ n: q.n, max: q.max })), rows: w.rows } : null,
    )
  const [raw, setRaw] = useState(''),
    [warn, setWarn] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [excelName, setExcelName] = useState(w?.rows?.length ? '已保存的成绩' : '')
  const [source, setSource] = useState(null)
  const [photos, setPhotos] = useState({})
  const [reviews, setReviews] = useState({})
  const [retrying, retry] = useState(-1)
  const [zoom, setZoom] = useState('')
  const [suggested, suggest] = useState(null)
  async function reread(q, i, clip) {
    if (!confirm('仅将上方这道题的截图发送给 Cloudflare Workers AI。请确认截图中没有个人信息。')) return
    setBusy(true)
    retry(i)
    setError('')
    suggest(null)
    try {
      const result = await generate(
        'scan',
        scanGuide + '请放大阅读这道题并转录，编号为 ' + q.n + '。',
        AbortSignal.timeout(80000),
        clip.src,
      )
      const items = parseScan(result.answer, q.page)
      if (items.length !== 1 || items[0].n !== q.n) throw Error('重读题号不匹配，原题已保留。')
      const { question, note } = proofread(items[0], clip.proof)
      suggest({ i, text: question.text, note })
    } catch (e) {
      setError(e instanceof TypeError ? '当前网络无法连接模型，请稍后再试。' : e.message)
    } finally {
      setBusy(false)
      retry(-1)
      app.refresh()
    }
  }
  const set = (i, delta) =>
    setQs(
      qs.map((q, j) =>
        j === i
          ? { ...q, ...('text' in delta ? { answer: '', hint: '', clip: undefined } : {}), ...delta }
          : q,
      ),
    )
  function accept(data, images) {
    suggest(null)
    setPhotos(images)
    const issues = {}
    const checked = data.map((q) => {
      const key = q.page + '-' + q.n
      const { question, note, alternative } = proofread(q, images[key]?.proof)
      if (note) issues[key] = { note, alternative }
      return question
    })
    setReviews(issues)
    setQs(input ? matchScores(checked, input) : checked)
    setWarn('已应用 AI 识别结果。请检查原卷中的根号、分母、选项和题图，再保存。')
    setError('')
  }
  async function load(f, type) {
    setBusy(true)
    setError('')
    try {
      if (type === 'scores') {
        const s = await scoresFile(f)
        setInput(s)
        setExcelName(f.name)
        setQs(matchScores(qs, s))
      } else {
        const d = await paperFile(f)
        setRaw(d.text)
        setSource(cloud && d.pages ? { file: f, pages: d.pages, id: uid() } : null)
        setPhotos({})
        setReviews({})
        suggest(null)
        if (!isEdit || !name) nameSet(bank ? f.name : f.name.replace(/\.\w+$/, ''))
        setWarn(d.warn)
        if (!d.qs.length) {
          setQs([])
          if (!cloud || !d.pages) setError('未识别到题号。请展开原文，以「1. 」开头分题后重新识别。')
          return
        }
        setQs(input ? matchScores(d.qs, input) : d.qs)
      }
    } catch (e) {
      setError(e.message || '读取失败，请检查格式。')
    } finally {
      setBusy(false)
    }
  }
  function split() {
    const data = splitPaper(raw)
    if (!data.length) {
      setError('请将每道题单独起行，以 1. 或 第1题 开头。')
      return
    }
    setQs(input ? matchScores(data, input) : data)
    setError('')
    setWarn('已从文本分题，请逐题核对。')
  }
  function save() {
    try {
      if (!name.trim() || (!bank && !date)) throw Error('请填写名称与日期。')
      if (!qs.length || qs.length > 200) throw Error('请提供 1 至 200 道题。')
      const cleaned = qs.map((q) => ({
        ...q,
        text: q.text.trim(),
        topic: q.topic.trim() || '未标注',
        max: Number(q.max),
        n: q.n.trim(),
      }))
      if (
        new Set(cleaned.map((q) => q.n)).size !== qs.length ||
        cleaned.some((q) => !q.n || !Number.isFinite(q.max) || q.max <= 0)
      )
        throw Error('题号不能空缺或重复，每道题满分必须大于 0。')
      if (cleaned.some((q) => !q.text && bank)) throw Error('备课组原卷必须有题干。')
      if (bank) {
        app.update((db) => ({ ...db, paper: { version: uid(), name: name.trim(), qs: cleaned } }))
        app.notify('已更新备课组原卷。选题方案将重新计算。')
      } else {
        const rows = checkedRows(cleaned, input)
        const item = {
          id: w?.id || uid(),
          name: name.trim(),
          date,
          unit: unit.trim(),
          qs: cleaned,
          rows,
        }
        app.editClass((c) => ({ ...c, works: [...c.works.filter((x) => x.id !== item.id), item] }))
        app.analysis(rows.length ? 'report' : 'overview', rows.length ? item.id : undefined)
        app.notify(rows.length ? '成绩已按题号匹配，已生成报告。' : '已保存，稍后可补充成绩。')
      }
      close()
    } catch (e) {
      setError(e.message)
    }
  }
  const confirmed = qs.filter((q) => input?.cols.some((c) => c.n === q.n) && q.text).length
  return (
    <Modal
      title={bank ? '备课组原卷 · 导入与校对' : (isEdit ? '校对作业' : '新增作业') + ' · ' + app.c.name}
      close={close}
      wide
    >
      {app.demo && (
        <div className="notice">
          当前为模拟班级。导入测试会留在演示区，私人记录请切换到「我的班级」。
        </div>
      )}
      <div className="fields">
        <label>
          {bank ? '原卷名称' : '作业名称'}
          <input
            placeholder="如 基本不等式课后练习"
            value={name}
            onChange={(e) => nameSet(e.target.value)}
          />
        </label>
        {!bank && (
          <>
            <label>
              布置日期
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label>
              课题或章节
              <input placeholder="课题（选填）" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </label>
          </>
        )}
      </div>
      <div className="well stack">
        <div className="row">
          <FilePick
            label={bank ? '选择 Word、PDF 或 TXT' : '上次作业原卷'}
            accept=".docx,.pdf,.txt"
            load={(f) => load(f, 'paper')}
            disabled={busy}
          />
          {!bank && (
            <FilePick
              label="匿名小分表"
              accept=".xlsx,.csv,.tsv"
              load={(f) => load(f, 'scores')}
              disabled={busy}
            />
          )}
          <span className="muted small">
            {busy
              ? '处理中…'
              : (cloud ? '支持 .docx、TXT、文字或扫描 PDF' : '支持 .docx、TXT、文字型 PDF') +
                (bank ? '' : '、Excel .xlsx 和 CSV')}
          </span>
        </div>
        <div className="row small">
          <a href={bank ? './samples/paper.docx' : './samples/homework.docx'} download>
            下载示例原卷
          </a>
          {!bank && (
            <Button kind="text" icon={Download} onClick={template}>
              下载匿名 Excel 模板
            </Button>
          )}
          <a href={bank ? './samples/paper.pdf' : './samples/homework.pdf'} download>
            PDF 示例
          </a>
        </div>
        {!bank && (
          <p className="small muted">
            首张表需含「学号」与「第1题」等列。建议在「满分」行填写各题分值，否则将预填题面分值或观察到的最高分，请务必校正。空白表示缺分。请勿上传姓名或联系方式。
          </p>
        )}
        {source && (
          <Scan key={source.id} source={source} app={app} accept={accept} lock={setBusy} busy={busy} />
        )}
        <details open={!!raw && !qs.length && !source}>
          <summary>粘贴题目或校正原文</summary>
          <textarea
            rows="6"
            placeholder={'1. 【取值范围与取等】已知 x ≥ 4，求 x + 4/x 的最小值。\n2. ……'}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          <Button onClick={split}>从文本重新分题</Button>
        </details>
        {warn && <p className="warmText small">{warn}</p>}
      </div>
      {input && (
        <div className="row">
          <Tag>{excelName}</Tag>
          <span>
            {input.rows.length} 人 · {input.cols.length} 个得分列 · 题干已匹配 {confirmed} 个
          </span>
          <Button kind="text" onClick={() => setQs(matchScores(qs, input))}>
            重新匹配
          </Button>
        </div>
      )}
      <div className="row spread">
        <b>逐题校对 · {qs.length} 题</b>
        <div className="row">
          {qs.length > 0 && (
            <Online
              app={app}
              label="AI 建议考点"
              task="tag"
              summary={
                '可选知识点：' +
                [...new Set([...app.stats.map((x) => x.topic), ...topicSet])].join('、') +
                '\n' +
                qs.map((q, i) => i + 1 + '. ' + q.text).join('\n')
              }
              apply={(arr) => {
                if (
                  !Array.isArray(arr) ||
                  arr.length !== qs.length ||
                  arr.some((x) => typeof x !== 'string' || !x.trim() || x.length > 48)
                )
                  throw Error('返回的标签与题目未对齐。')
                setQs(qs.map((q, i) => ({ ...q, topic: arr[i] })))
              }}
            />
          )}
          <Button
            icon={Plus}
            onClick={() =>
              setQs([
                ...qs,
                {
                  n: String(Math.max(0, ...qs.map((x) => Number(x.n) || 0)) + 1),
                  max: 5,
                  text: '',
                  topic: '',
                  answer: '',
                  hint: '',
                },
              ])
            }
          >
            添加题目
          </Button>
        </div>
      </div>
      {qs.length > 0 && (
        <p className="muted small">
          建议使用和历史作业相同的考点名称。
          {bank
            ? '标为挑战的题将归入选做区。确认后会替换当前区域的统一练习，重新计算所有班级的组卷草稿。'
            : '请核对题号、分值和知识点，得分列以题号关联。保存后将重算本班组卷方案。'}
        </p>
      )}
      {qs.some((q) => reviews[q.page + '-' + q.n]) && (
        <div className="row">
          <b className="small warmText">建议优先核对</b>
          {qs.map(
            (q, i) =>
              reviews[q.page + '-' + q.n] && (
                <Button
                  key={i}
                  kind="tint"
                  onClick={() =>
                    document.getElementById('review-' + i)?.scrollIntoView({ block: 'center' })
                  }
                >
                  第 {q.n} 题
                </Button>
              ),
          )}
        </div>
      )}
      <div className="editRows">
        {qs.map((q, i) => {
          const clip = photos[q.page + '-' + q.n] || q.clip
          const review = reviews[q.page + '-' + q.n]
          return (
            <div className="questionProof" key={i} id={'review-' + i}>
              {review && (
                <div className="well stack compact">
                  <b className="warmText small">{review.note}</b>
                  {review.alternative && (
                    <details>
                      <summary>查看 AI 首次转录</summary>
                      <p>{review.alternative}</p>
                    </details>
                  )}
                  <Button
                    kind="text"
                    onClick={() => setReviews({ ...reviews, [q.page + '-' + q.n]: null })}
                  >
                    已对照原卷核实
                  </Button>
                </div>
              )}
              {clip && (
                <div className="clipProof">
                  <span className="small muted">第 {q.page} 页 · 原题截图</span>
                  <div className="clipScroll">
                    <button
                      type="button"
                      aria-label={'放大或还原第 ' + q.n + ' 题原图'}
                      className={zoom === q.n ? 'clipZoomed' : 'clipZoom'}
                      onClick={() => setZoom(zoom === q.n ? '' : q.n)}
                    >
                      <img className="sourceClip" src={clip.src} alt={'第 ' + q.n + ' 题原图'} />
                    </button>
                  </div>
                  {cloud && (
                    <Button kind="tint" disabled={busy} onClick={() => reread(q, i, clip)}>
                      {retrying === i ? '正在放大识别…' : 'AI 放大重读这道题'}
                    </Button>
                  )}
                  {suggested?.i === i && (
                    <div className="well stack compact">
                      <b>重读结果 · 请核对括号、根号和分式</b>
                      {suggested.note && <span className="warmText small">{suggested.note}</span>}
                      <p>{suggested.text}</p>
                      <div className="row">
                        <Button
                          kind="primary"
                          onClick={() => {
                            set(i, { text: suggested.text })
                            suggest(null)
                          }}
                        >
                          替换这道题的文字
                        </Button>
                        <Button onClick={() => suggest(null)}>保留原文</Button>
                      </div>
                    </div>
                  )}
                  {bank && (
                    <label className="inline">
                      <input
                        type="checkbox"
                        checked={!!q.clip}
                        onChange={(e) =>
                          set(i, {
                            clip: e.target.checked ? { src: clip.src, ratio: clip.ratio } : undefined,
                          })
                        }
                      />
                      确认截图完整且不含答案，保留原图用于出卷
                    </label>
                  )}
                </div>
              )}
              <div className="editRow">
                <label>
                  题号
                  <input value={q.n} onChange={(e) => set(i, { n: e.target.value })} />
                </label>
                <label>
                  题干
                  <textarea
                    value={q.text}
                    rows={q.page ? 4 : 2}
                    placeholder="粘贴题干"
                    onChange={(e) => set(i, { text: e.target.value })}
                  />
                </label>
                <label>
                  考点
                  <input
                    list="topics"
                    value={q.topic}
                    onChange={(e) => set(i, { topic: e.target.value })}
                  />
                </label>
                {bank ? (
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={!!q.hard}
                      onChange={(e) => set(i, { hard: e.target.checked })}
                    />
                    挑战
                  </label>
                ) : (
                  <label>
                    满分
                    <input
                      type="number"
                      step=".5"
                      min=".5"
                      value={q.max}
                      onChange={(e) => set(i, { max: e.target.value })}
                    />
                  </label>
                )}
                <Button
                  kind="icon"
                  aria-label={'删除第' + q.n + '题'}
                  icon={Trash2}
                  onClick={() => setQs(qs.filter((_, j) => j !== i))}
                />
              </div>
            </div>
          )
        })}
      </div>
      <div className="modal-actions">
        {error && <p role="alert">{error}</p>}
        <Button onClick={close}>取消</Button>
        <Button kind="primary" icon={Check} onClick={save} disabled={busy}>
          {bank ? '确认原卷' : input ? '保存并生成报告' : '保存为待处理'}
        </Button>
      </div>
    </Modal>
  )
}
