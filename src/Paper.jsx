import React, { useState, useMemo } from 'react'
import { Button, Card, Note, Empty, Tag, Heading, Meter, Modal, Online, Formula } from './ui'
import {
  ArrowRight,
  ArrowUp,
  ArrowDown,
  FileUp,
  Check,
  Plus,
  Trash2,
  Download,
  Pencil,
  RefreshCw,
  Eye,
  FileText,
} from 'lucide-react'
import { mastery, weakList, pct, selectPaper, action, brokenQuestion, fragmented } from './core'
import { cloud } from './ai'
import { solveText } from './vision'
import Solutions, { Grade } from './Solutions'

function Edit({ app, q, save, close }) {
  const [item, set] = useState(q)
  const [grade, changeGrade] = useState('高一')
  function change(k, v) {
    set((x) => ({ ...x, [k]: v }))
  }
  return (
    <Modal title="核对题目与解答" close={close}>
      {item.clip && (
        <>
          <img className="sourceClip" src={item.clip.src} alt="导出题图" />
          <p className="small muted">本题按原图出卷。修改题干后将改为文字出卷，请重新核对解答。</p>
        </>
      )}
      <label>
        题干
        <textarea
          rows="3"
          value={item.text}
          placeholder={item.clip ? '原题见上方图片。如改用文字，请填写完整题目。' : ''}
          onChange={(e) =>
            set({
              ...item,
              text: e.target.value,
              clip: undefined,
              aiSolved: false,
              answer: '',
              hint: '',
            })
          }
        />
      </label>
      <Grade value={grade} change={changeGrade} />
      <label>
        对应考点
        <input value={item.topic} list="topics" onChange={(e) => change('topic', e.target.value)} />
      </label>
      <label>
        卷末提示
        <textarea rows="2" value={item.hint || ''} onChange={(e) => change('hint', e.target.value)} />
      </label>
      <label>
        教师版解答
        <textarea
          rows="8"
          value={item.answer || ''}
          onChange={(e) => change('answer', e.target.value)}
        />
      </label>
      <label className="inline">
        <input
          type="checkbox"
          checked={!!item.hard}
          onChange={(e) => change('hard', e.target.checked)}
        />
        标为挑战题
      </label>
      <div className="row spread">
        {(!item.clip || cloud) && (item.clip || (item.text.trim() && !fragmented(item.text))) ? (
          <Online
            app={app}
            image={item.clip?.src}
            task="solve"
            label="AI 拟写提示与解答"
            summary={solveText(item, grade)}
            apply={(response) => {
              if (typeof response.answer !== 'string' || typeof response.hint !== 'string')
                throw Error('请重新生成。')
              set((x) => ({ ...x, answer: response.answer, hint: response.hint, aiSolved: true }))
            }}
          />
        ) : (
          <p className="small muted">
            {item.clip ? '可在网页版用原图生成解析。' : '请先填入完整、可读的题干。'}
          </p>
        )}
        <Button
          kind="primary"
          disabled={(!item.clip && (!item.text.trim() || fragmented(item.text))) || !item.topic.trim()}
          onClick={() =>
            save({
              ...item,
              origin: item.text !== q.text && q.origin === '原卷' ? '原卷改编' : item.origin,
            })
          }
        >
          确认保存
        </Button>
      </div>
    </Modal>
  )
}
function Gap({ app, gap, add }) {
  const [ai, setAI] = useState(null)
  const suggested = ai || gap.suggestion
  return (
    <div className="gapbox">
      <h3>缺少「{gap.topic}」训练</h3>
      <p>已检查全部原卷题目，未找到同标签试题。可先校对原卷考点，或审核下面的补题。</p>
      {suggested && (
        <div className="stack compact">
          <Formula value={suggested.text} />
          <p>解答：{suggested.answer}</p>
        </div>
      )}
      <div className="row">
        {suggested && (
          <Button
            icon={Plus}
            onClick={() =>
              add({
                ...suggested,
                origin: ai ? 'AI 补题' : '题库补题',
                reason: '原卷缺少指定考点，教师确认后加入',
              })
            }
          >
            确认补入
          </Button>
        )}
        <Button
          onClick={() =>
            add(
              {
                text: '',
                topic: gap.topic,
                hint: '',
                answer: '',
                origin: '教师补题',
                reason: '原卷未覆盖，教师补充',
              },
              true,
            )
          }
        >
          自行补题
        </Button>
        <Online
          app={app}
          task="question"
          label="生成候选补题"
          summary={'仅补充以下考点的一道高中数学练习：' + gap.topic}
          apply={(v) => {
            if (!['text', 'hint', 'answer'].every((k) => typeof v[k] === 'string' && v[k].trim()))
              throw Error('题目或解答缺失，未采纳。')
            setAI({ text: v.text, hint: v.hint, answer: v.answer, topic: gap.topic })
          }}
        />
      </div>
    </div>
  )
}
const sorted = (qs) => [...qs].sort((a, b) => Number(!!a.hard) - Number(!!b.hard))
export default function Paper({ app }) {
  const { c, stats, reports, db } = app,
    source = db.paper
  const key = c.id + '|' + app.mode
  const saved = app.drafts[key]
  const damaged = source?.qs.some(brokenQuestion) || saved?.draft?.some(brokenQuestion)
  const fileTitle = source?.name?.match(/^(.+)\.(?:pdf|docx|txt)$/i)?.[1]
  const initial = app.seed?.id === c.id ? [app.seed.topic].filter(Boolean) : null
  const [depth, setDepth] = useState(saved?.depth ?? 0)
  const range = depth ? reports.slice(-depth) : reports
  const ms = useMemo(() => mastery(range), [reports, depth])
  const [focus, setFocus] = useState(initial?.length ? initial : saved?.topics || weakList(ms))
  const [limit, setLimit] = useState(saved?.limit || 5)
  const [name, setName] = useState(
    saved?.name || (fileTitle || reports.at(-1)?.w.unit || '高中数学') + ' · 个性化练习',
  )
  const [minutes, setMinutes] = useState(saved?.minutes || 20)
  const [edit, setEdit] = useState(null),
    [preview, setPreview] = useState(null),
    [working, setWorking] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [draft, setDraft] = useState(() => {
    if (initial?.length || !saved?.draft) return null
    if (saved.paperVersion && saved.paperVersion !== source?.version) return null
    const qs = saved.draft.map((q) =>
      q.fromImage ? { ...q, fromImage: undefined, clip: source?.qs.find((x) => x.n === q.n)?.clip } : q,
    )
    return qs.some((q, i) => saved.draft[i].fromImage && !q.clip) ? null : qs
  })
  const plan = selectPaper(source?.qs || [], ms, focus, Number(limit))
  const why =
    `依据${range.length} 次作业。` +
    (focus
      .map((t) => {
        const a = ms.find((x) => x.topic === t)
        return (
          t + (a ? '（加权得分率 ' + pct(a.rate) + '，' + a.points.length + ' 次）' : '（教师指定）')
        )
      })
      .join('、') || '没有指定薄弱点，按原卷与得分情况选题。')
  const setList = (qs, extra = {}) => {
    const order = sorted(qs)
    setDraft(order)
    // A crop belongs to the original paper. Drafts across classes share the
    // same image, so localStorage only needs to contain its bytes once.
    const compact = order.map((q) =>
      q.clip && q.origin === '原卷' ? { ...q, clip: undefined, fromImage: true } : q,
    )
    app.saveDraft(key, {
      topics: focus,
      depth,
      limit,
      draft: compact,
      paperVersion: source?.version,
      name,
      minutes,
      ...extra,
    })
  }
  const change = (topics, delta = {}) => {
    setFocus(topics)
    setDraft(null)
    app.saveDraft(key, { depth, limit, name, minutes, topics, ...delta })
  }
  const select = (t) => change(focus.includes(t) ? focus.filter((x) => x !== t) : [...focus, t])
  const generate = () => {
    setList(plan.draft)
    app.notify('已优先选取 ' + plan.draft.length + ' 道原卷题，未自动补题。')
    requestAnimationFrame(() =>
      document.querySelector('.draft-anchor')?.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
      }),
    )
  }
  const remove = (i) => setList(draft.filter((_, j) => j !== i))
  function move(i, step) {
    const arr = draft.slice(),
      next = i + step
    if (!arr[next] || !!arr[next].hard !== !!arr[i].hard) return
    ;[arr[next], arr[i]] = [arr[i], arr[next]]
    setList(arr)
  }
  const add = (q, manual) => (manual ? setEdit({ i: -1, q }) : setList([...draft, q]))
  const gaps = plan.gaps.filter((g) => !draft?.some((q) => q.topic === g.topic))
  const original = source?.qs || []
  const available = original.filter(
    (q) => !draft?.some((x) => x.n === q.n && x.origin.startsWith('原卷')),
  )
  async function download(teacher) {
    setWorking(true)
    try {
      const { exportPaper } = await import('./export')
      await exportPaper({
        teacher,
        draft,
        name: name.trim() || '班级练习',
        source: source.name,
        minutes,
        why,
        cls: c.name,
      })
    } catch (e) {
      app.notify('导出失败：' + e.message)
    } finally {
      setWorking(false)
    }
  }
  if (damaged)
    return (
      <Card>
        <Heading title="这份原卷的公式需要重新读取" sub={source?.name} />
        <p>
          检测到旧版导入的公式错序，已暂停使用这些题目组卷。请重新选择原
          PDF，系统会按题号截取原图，保留分式、根号和选项。
        </p>
        <div className="row">
          <Button kind="primary" icon={FileUp} onClick={() => app.importBank()}>
            重新导入原卷
          </Button>
          <Button onClick={() => app.importBank(source)}>手动校对原卷</Button>
        </div>
        <p className="muted small">重新确认后将更新统一练习和组卷草稿，班级成绩保持不变。</p>
      </Card>
    )
  return (
    <div className="stack">
      <Card>
        <Heading title="01　确认本班训练重点" sub="近期作业权重更高。勾选要补练的考点，也可以手动调整。">
          <select
            aria-label="历史范围"
            value={depth}
            onChange={(e) => {
              const v = +e.target.value
              setDepth(v)
              change(weakList(mastery(v ? reports.slice(-v) : reports)), { depth: v })
            }}
          >
            <option value="0">全部 {reports.length} 次</option>
            <option value="3">最近三次</option>
            <option value="1">仅最近一次</option>
          </select>
        </Heading>
        {ms.length ? (
          <>
            <div className="choices">
              {ms.map((t) => (
                <button
                  key={t.topic}
                  aria-pressed={focus.includes(t.topic)}
                  onClick={() => select(t.topic)}
                  className={focus.includes(t.topic) ? 'picked' : ''}
                >
                  <span className="row spread">
                    <b>{t.topic}</b>
                    {focus.includes(t.topic) && <Check size={16} />}
                  </span>
                  <Meter rate={t.rate} alt={t.rate < 0.7} />
                  <span className="muted small">
                    {pct(t.rate)} · {t.points.length} 次记录
                  </span>
                </button>
              ))}
            </div>
            <details>
              <summary>查看选题依据和历次表现</summary>
              <p>
                每次记录按 1 ÷（1 + 0.3 ×
                距最新作业的次数）加权，累计实得分除以累计满分。只使用有有效成绩且已标注的知识点。默认优先选得分率低于
                70% 的考点，最多两项。若没有，则从低于 80% 的考点中选择。
              </p>
              {ms.map((t) => (
                <p key={t.topic}>
                  {t.topic}　{t.points.map((x) => x.date + ' ' + pct(x.rate)).join(' → ')}
                </p>
              ))}
            </details>
          </>
        ) : (
          <p className="warmText">
            暂无已标注的历史小分。请先在学情分析中补充作业记录，当前仅能按题型和原卷顺序选题。
          </p>
        )}
      </Card>
      <Card>
        <Heading
          title="02　备课组统一练习"
          sub={
            source ? source.name + ' · ' + original.length + ' 道题' : '先导入备课组的 Word 或文字版 PDF'
          }
        >
          <div className="row">
            {source && <Button onClick={() => app.importBank(source)}>校对原卷</Button>}
            <Button kind="tint" icon={FileUp} onClick={() => app.importBank()}>
              导入原卷
            </Button>
          </div>
        </Heading>
        {source && (
          <>
            <div className="fields">
              <label>
                作业标题
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (draft) setList(draft, { name: e.target.value })
                  }}
                />
              </label>
              <label>
                原卷选题上限
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(+e.target.value)
                    change(focus, { limit: +e.target.value })
                  }}
                >
                  {[...new Set([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, original.length])]
                    .sort((a, b) => a - b)
                    .map((n) => (
                      <option key={n} value={n}>
                        {n} 题
                      </option>
                    ))}
                </select>
              </label>
              <label>
                建议用时（分钟）
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value)
                    if (draft) setList(draft, { minutes: e.target.value })
                  }}
                />
              </label>
            </div>
            <p className="small muted">{why}</p>
            <div className="row spread">
              <Button kind="text" onClick={() => setShowAll(!showAll)}>
                {showAll ? '收起原卷' : '查看原卷全部题目'} {original.length}
              </Button>
              <Button
                icon={draft ? RefreshCw : BookIcon}
                kind="primary"
                onClick={() => {
                  if (!draft || confirm('重新选题将替换当前草稿，继续吗？')) generate()
                }}
              >
                {draft ? '重新选题' : '从原卷生成班级试卷'}
              </Button>
            </div>
            {showAll &&
              original.map((q) => (
                <div className="line" key={q.n}>
                  第 {q.n} 题 · {q.topic}　<Formula value={q.text} clip={q.clip} number={q.n} />
                </div>
              ))}
          </>
        )}
      </Card>
      {!!draft && source && (
        <Card className="draft-anchor">
          <Heading
            title={'03　' + c.name + ' · 试卷草稿'}
            sub={
              '共 ' +
              draft.length +
              ' 题，原卷选用 ' +
              draft.filter((x) => x.origin.startsWith('原卷')).length +
              ' 题。补题须单独确认。'
            }
          />
          {plan.unserved.some((t) => !draft.some((q) => q.topic === t)) && (
            <p className="warmText">
              原卷已有「{plan.unserved.filter((t) => !draft.some((q) => q.topic === t)).join('、')}
              」，因题量上限或题干重复未自动选入。请调整上限或从下方原卷添加。
            </p>
          )}
          {draft.some((q) => q.clip) && (
            <p className="small muted">
              原图题会按原排版写入两份 Word。点题图可放大，左右滑动查看细节。
            </p>
          )}
          {cloud && draft.length > 0 && (
            <div className="row">
              <Solutions app={app} questions={draft} save={setList} />
              <span className="small muted">
                {draft.some((q) => q.clip) ? '按原题图生成，确认后才会发送' : '按年级生成，核对后采用'}
              </span>
            </div>
          )}
          {gaps.map((g) => (
            <Gap key={g.topic} app={app} gap={g} add={add} />
          ))}
          {draft.map((q, i) => (
            <div className="paper-row" key={i}>
              <div className="row spread">
                <div className="row">
                  <b>
                    {i + 1}. {q.hard ? '选做' : '必做'}
                  </b>
                  <Tag kind={q.origin === '原卷' ? '' : 'warm'}>
                    {q.origin}
                    {q.origin.startsWith('原卷') ? '第 ' + q.n + ' 题' : ''}
                  </Tag>
                  <Tag>{q.topic}</Tag>
                </div>
                <div className="row compact">
                  <Button
                    icon={ArrowUp}
                    kind="icon"
                    aria-label="上移"
                    disabled={!i || !!draft[i - 1].hard !== !!q.hard}
                    onClick={() => move(i, -1)}
                  />
                  <Button
                    icon={ArrowDown}
                    kind="icon"
                    aria-label="下移"
                    disabled={i === draft.length - 1 || !!draft[i + 1].hard !== !!q.hard}
                    onClick={() => move(i, 1)}
                  />
                  <Button icon={Pencil} kind="text" onClick={() => setEdit({ i, q })}>
                    校对
                  </Button>
                  <Button icon={Trash2} kind="icon" aria-label="移除" onClick={() => remove(i)} />
                </div>
              </div>
              <Formula value={q.text} clip={q.clip} number={q.n} />
              <div className="muted small">
                {q.reason} · {action(q.topic)}
              </div>
              <details>
                <summary>{q.answer ? '提示与答案' : '待补充解答'}</summary>
                <p>提示　{q.hint || '待补充'}</p>
                <p className="solutionText">答案　{q.answer || '可在校对中输入或调用 AI 拟写'}</p>
              </details>
            </div>
          ))}
          {available.length > 0 && (
            <details>
              <summary>再从原卷添加（{available.length}）</summary>
              {available.map((q) => (
                <div className="line row spread" key={q.n}>
                  <span>
                    第 {q.n} 题　
                    <Formula value={q.text} clip={q.clip} number={q.n} />
                  </span>
                  <Button
                    icon={Plus}
                    onClick={() => add({ ...q, origin: '原卷', reason: '教师手动选择' })}
                  >
                    加入
                  </Button>
                </div>
              ))}
            </details>
          )}
          {draft.some((q) => !q.answer) && (
            <p className="warmText">
              部分题目没有解答。请先在「校对」中补全，或导出带待核标记的教师版。
            </p>
          )}
          <div className="row">
            {[false, true].map((t) => (
              <Button
                key={String(t)}
                disabled={!draft.length || !(minutes > 0 && minutes <= 240)}
                icon={Eye}
                onClick={() => setPreview(t)}
              >
                {t ? '教师版' : '学生版'}预览
              </Button>
            ))}
            {[false, true].map((t) => (
              <Button
                key={String(t)}
                kind="primary"
                disabled={working || !draft.length || !(minutes > 0 && minutes <= 240)}
                icon={Download}
                onClick={() => download(t)}
              >
                {t ? '教师版' : '学生版'} Word
              </Button>
            ))}
          </div>
        </Card>
      )}
      {edit && (
        <Edit
          app={app}
          q={edit.q}
          close={() => setEdit(null)}
          save={(q) => {
            setList(edit.i < 0 ? [...draft, q] : draft.map((x, i) => (edit.i === i ? q : x)))
            setEdit(null)
          }}
        />
      )}
      {preview !== null && (
        <Modal title={preview ? '教师版预览' : '学生版预览'} close={() => setPreview(null)} wide>
          <h2>{name}</h2>
          <p>
            {c.name} · {minutes} 分钟
          </p>
          {preview && <p>{why}</p>}
          {draft.map((q, i) => (
            <div key={i} className="line">
              <strong>
                {i + 1}. {q.hard ? '选做' : '必做'}　
              </strong>
              <Formula value={q.text} clip={q.clip} number={q.n} />
              {preview && (
                <>
                  <p>
                    {q.reason} · {q.origin} {q.origin.startsWith('原卷') ? q.n : ''}
                  </p>
                  <p className="solutionText">解答　{q.answer || '待教师补充核对'}</p>
                </>
              )}
            </div>
          ))}
          <h3>卷末提示</h3>
          {draft.map((q, i) => (
            <p key={i}>
              {i + 1}. {q.hint || '写出已知条件，标出关键量，再检查结论是否满足原题。'}
            </p>
          ))}
          <Button kind="primary" icon={Download} disabled={working} onClick={() => download(preview)}>
            下载 Word
          </Button>
        </Modal>
      )}
    </div>
  )
}
const BookIcon = FileText
