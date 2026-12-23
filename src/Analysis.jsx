import React, { useState } from 'react'
import {
  Button,
  Note,
  Stat,
  Heading,
  Card,
  Empty,
  Tag,
  Bars,
  Trend,
  Back,
  Meter,
  Formula,
  Online,
} from './ui'
import {
  pct,
  fmt,
  avg,
  sum,
  levels,
  action,
  mastery,
  studentLog,
  report,
  history,
  samePaper,
} from './core.js'
import {
  ChevronRight,
  Download,
  Plus,
  ArrowRight,
  BookOpenCheck,
  Search,
  ClipboardList,
  ArrowUpDown,
  Printer,
} from 'lucide-react'
import { csvFile } from './files.js'

function Roster({ app, r, filter = () => true }) {
  const [q, setQ] = useState(''),
    [sort, setSort] = useState('score')
  const items = r.students.filter((x) => filter(x) && x.id.toLowerCase().includes(q.toLowerCase()))
  if (sort === 'id') items.sort((a, b) => a.id.localeCompare(b.id, 'zh', { numeric: true }))
  if (sort === 'low') items.reverse()
  const details = items.map((x) => [
    x.id,
    x.score == null ? '缺分' : fmt(x.score),
    pct(x.ratio),
    x.rank ?? '—',
    x.tier || '待补全',
  ])
  return (
    <Card>
      <Heading title="学生成绩排名" sub={'共 ' + items.length + ' 位 · 同分并列，缺分不排名'}>
        <Button
          icon={Download}
          onClick={() =>
            csvFile([['匿名编号', '总分', '得分率', '班内排名', '分层'], ...details], r.w.name + '-成绩')
          }
        >
          导出表格
        </Button>
      </Heading>
      <div className="row">
        <input
          placeholder="搜索匿名编号"
          aria-label="搜索匿名编号"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select aria-label="成绩排序" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="score">成绩从高到低</option>
          <option value="low">成绩从低到高</option>
          <option value="id">按编号排列</option>
        </select>
      </div>
      <div className="table scroll">
        <table>
          <thead>
            <tr>
              {['匿名编号', '总分', '得分率', '排名', '分层', '个人记录'].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((x, i) => (
              <tr key={x.id} onClick={() => app.person(x.id)}>
                {details[i].map((v, j) => (
                  <td key={j}>
                    {j === 0 ? (
                      <button className="plain">{v}</button>
                    ) : j === 4 ? (
                      <Tag kind={x.ratio < 0.6 ? 'warm' : ''}>{v}</Tag>
                    ) : (
                      v
                    )}
                  </td>
                ))}
                <td>
                  <ChevronRight size={15} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!items.length && <p className="muted">没有匹配的学生。</p>}
    </Card>
  )
}
function Overview({ app }) {
  const { reports: r, c } = app,
    latest = r.at(-1)
  const ids = new Set(r.flatMap((x) => x.students.map((s) => s.id)))
  return (
    <div className="stack">
      <Stat
        items={[
          ['在册编号', ids.size, '历次记录去重'],
          ['累计作业', r.length, '已有成绩'],
          ['班级平均', pct(avg(r.map((x) => x.rate).filter((x) => x != null))), '各次得分率均值'],
          ['最近一次', pct(latest?.rate), '班级得分率'],
          ['待处理', c.works.filter((w) => !w.rows.length).length, '未导入成绩'],
        ]}
      />
      <Card>
        <Heading title="近期作业" sub="点击一行，查看报告或补录成绩">
          <Button icon={Plus} kind="primary" onClick={() => app.importWork()}>
            新增作业
          </Button>
        </Heading>
        {c.works.length ? (
          <div className="table">
            <table>
              <thead>
                <tr>
                  {['作业 / 章节', '布置日期', '有效人数', '平均分', '及格率', '状态', ''].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...c.works]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((w) => {
                    const rep = r.find((x) => x.w.id === w.id)
                    const go = () => (rep ? app.analysis('report', w.id) : app.importWork(w))
                    return (
                      <tr key={w.id} onClick={go}>
                        <td>
                          <button className="plain">{w.name}</button>
                          <small>{w.unit}</small>
                        </td>
                        <td>{w.date}</td>
                        <td>{rep ? rep.count + ' / ' + w.rows.length : '—'}</td>
                        <td>{fmt(rep?.mean)}</td>
                        <td>{pct(rep?.pass)}</td>
                        <td>
                          <Tag kind={!rep ? 'warm' : ''}>{rep ? '查看报告' : '待导入'}</Tag>
                        </td>
                        <td>
                          <ChevronRight size={16} />
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        ) : (
          <p>可以先创建作业，稍后再补充原卷和匿名小分表。</p>
        )}
      </Card>
      {latest && (
        <>
          <div className="cols">
            <Card>
              <Heading title="班级成绩趋势" sub="按满分折算得分率" />
              <Trend rows={r.map((x) => [x.w.name, x.rate, null, x.w.date.slice(5)])} />
            </Card>
            <Card>
              <Heading title="历史薄弱点" sub="按历次答题分值汇总，近期权重更高" />
              <div className="topicList">
                {mastery(r)
                  .slice(0, 6)
                  .map((t) => (
                    <button
                      key={t.topic}
                      onClick={() => app.analysis('topic', t.points.at(-1).id, t.topic)}
                    >
                      <span>{t.topic}</span>
                      <Meter rate={t.rate} alt={t.rate < 0.7} />
                      <b>{pct(t.rate)}</b>
                    </button>
                  ))}
              </div>
              <Button kind="text" onClick={() => app.openPaper()} icon={BookOpenCheck}>
                用历史记录组卷
              </Button>
            </Card>
          </div>
          <Roster app={app} r={latest} />
        </>
      )}
    </div>
  )
}
function Distribution({ app, r }) {
  const [group, setGroup] = useState(null)
  const bands = Array.from({ length: 10 }, (_, i) => ({
    label: i === 9 ? '90–100' : i * 10 + '–' + (i * 10 + 9),
    members: r.complete.filter((x) => Math.min(9, Math.floor(x.ratio * 10)) === i),
  }))
  const data = bands.map((b) => [
    b.label,
    b.members.length,
    pct(r.count ? b.members.length / r.count : null),
  ])
  const focus = (label, members) => setGroup({ label, members })
  const grades = levels.map((t, i) => ({
    t,
    m: r.complete.filter((x) => x.tier === t),
    range: ['≥90%', '80–<90%', '70–<80%', '60–<70%', '<60%'][i],
  }))
  return (
    <>
      <Stat
        items={[
          ['有效成绩', r.count + ' / ' + r.students.length, '缺分记录不计入'],
          ['平均分', fmt(r.mean), '满分 ' + r.full],
          ['及格率', pct(r.pass), '得分率 ≥60%'],
          ['最高分', fmt(r.top), '优秀 ' + grades[0].m.length + ' 人'],
          ['最低分', fmt(r.low), '待巩固 ' + grades[4].m.length + ' 人'],
        ]}
      />
      <div className="cols">
        <Card>
          <Heading title="成绩分布" sub="横轴为折算百分制的整数分段，点击柱形看名单" />
          <Bars
            data={data}
            label="人数"
            max={Math.max(1, ...data.map((d) => d[1]))}
            unit="人"
            onSelect={(i) => focus(bands[i].label, bands[i].members)}
          />
        </Card>
        <Card>
          <Heading title="学生分层" sub="以本次有效成绩为准，点击查看组员" />
          <div className="topicList">
            {grades.map((g) => (
              <button key={g.t} onClick={() => focus(g.t, g.m)}>
                <span>
                  {g.t}
                  <small>{g.range}</small>
                </span>
                <Meter rate={g.m.length / (r.count || 1)} alt={g.t === '待巩固'} />
                <b>
                  {g.m.length} 人 · {pct(r.count ? g.m.length / r.count : null)}
                </b>
              </button>
            ))}
          </div>
        </Card>
      </div>
      {group && (
        <Card>
          <Heading title={group.label + ' · ' + group.members.length + ' 人'}>
            <Button onClick={() => setGroup(null)}>收起</Button>
          </Heading>
          <Chips members={group.members} app={app} />
        </Card>
      )}
    </>
  )
}
function Chips({ members, app }) {
  return (
    <div className="row chips">
      {members.length ? (
        members.map((x) => (
          <button key={x.id} onClick={() => app.person(x.id)}>
            学号 {x.id}
          </button>
        ))
      ) : (
        <span className="muted small">没有符合条件的记录。</span>
      )}
    </div>
  )
}
function Questions({ r, app }) {
  const [n, setN] = useState(
    r.qs.find((q) => q.n === app.question)?.index ??
      r.qs.reduce((a, b) => ((a.rate ?? 2) < (b.rate ?? 2) ? a : b)).index,
  )
  const q = r.qs[n] || r.qs[0]
  return (
    <div className="stack">
      <Card>
        <Heading title="逐题得分" sub="按有效作答计算。失分人数包含部分得分，点击题号查看题目。">
          <Button
            icon={Download}
            onClick={() =>
              csvFile(
                [
                  ['题号', '考点', '分值', '有效人数', '得分率', '平均分', '失分人数', '零分人数'],
                  ...r.qs.map((q) => [
                    q.n,
                    q.topic,
                    q.max,
                    q.count,
                    pct(q.rate),
                    fmt(q.mean),
                    q.miss.length,
                    q.zero,
                  ]),
                ],
                r.w.name + '-逐题分析',
              )
            }
          >
            导出逐题表
          </Button>
        </Heading>
        <Bars
          data={r.qs.map((q) => ['第' + q.n + '题', q.rate, q.topic])}
          selected={n}
          onSelect={setN}
        />
        <div className="table scroll">
          <table>
            <thead>
              <tr>
                {['题号', '满分', '得分率', '平均分', '失分人数', '零分', '知识点'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.qs.map((x, i) => (
                <tr key={i} onClick={() => setN(i)} className={n === i ? 'selected' : ''}>
                  <td>
                    <button className="plain">第 {x.n} 题</button>
                  </td>
                  <td>{x.max}</td>
                  <td>{pct(x.rate)}</td>
                  <td>{fmt(x.mean)}</td>
                  <td>
                    {x.miss.length} / {x.count}
                  </td>
                  <td>{x.zero}</td>
                  <td>
                    <Tag>{x.topic}</Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <Heading
          title={'第 ' + q.n + ' 题 · ' + q.topic}
          sub={q.correct + ' 人满分，' + (r.students.length - q.count) + ' 人缺分'}
        >
          <Button kind="tint" onClick={() => app.analysis('topic', r.w.id, q.topic)}>
            查看知识点
          </Button>
        </Heading>
        {q.clip && <img className="sourceClip" src={q.clip.src} alt="原题截图" />}
        <Formula clip={q.clip} number={q.n} value={q.text || '未录入题干，可在「校对作业」中补全。'} />
        {q.answer && (
          <details>
            <summary>参考答案</summary>
            {q.answer}
          </details>
        )}
        <h3>本题失分学生</h3>
        <Chips members={q.miss} app={app} />
      </Card>
    </div>
  )
}
function Topics({ app, r }) {
  const cur = r.topics.find((x) => x.topic === app.focus) || r.topics[0]
  const list = cur.items.slice().sort((a, b) => (a.rate ?? 2) - (b.rate ?? 2))
  const log = app.reports
    .filter((x) => x.w.date <= r.w.date)
    .flatMap((x) => {
      const q = x.topics.find((t) => t.topic === cur.topic)
      return q ? [[x.w.name, q.rate, null, x.w.date.slice(5)]] : []
    })
  return (
    <>
      <div className="cols">
        <Card>
          <Heading title="知识点掌握排名" sub="按得分率从低到高，点击联动诊断" />
          <div className="topicList scroll">
            {r.topics.map((t) => (
              <button
                key={t.topic}
                className={t === cur ? 'picked' : ''}
                onClick={() => app.setFocus(t.topic)}
              >
                <span>{t.topic}</span>
                <Meter rate={t.rate} alt={t.rate < 0.7} />
                <b>{pct(t.rate)}</b>
              </button>
            ))}
          </div>
        </Card>
        <Card>
          <Heading
            title={cur.topic}
            sub={'得分率 ' + pct(cur.rate) + ' · 关联 ' + list.length + ' 题'}
          />
          {list.map((q, i) => (
            <div className="diagnosis" key={q.n}>
              <div className="row spread">
                <b>
                  第 {q.n} 题 · {pct(q.rate)}
                </b>
                <Tag kind={i ? '' : 'warm'}>{q.miss.length} 人失分</Tag>
              </div>
              <p>
                <Formula clip={q.clip} number={q.n} value={q.text || '尚未补充原题'} />
              </p>
            </div>
          ))}
          <Note title="代表题与面批线索">
            {action(cur.topic)}
            <p className="small">
              第 {list[0].n} 题有 {list[0].zero} 人零分，{list[0].miss.length - list[0].zero}{' '}
              人部分得分。需结合原作答核实原因。
            </p>
          </Note>
          <Button
            kind="primary"
            icon={Plus}
            disabled={cur.topic === '未标注'}
            onClick={() => app.openPaper(cur.topic)}
          >
            作为组卷重点
          </Button>
        </Card>
      </div>
      <div className="cols">
        <Card>
          <Heading title="同一考点的历次表现" sub="截至本次作业，题目难度可能不同" />
          <Trend rows={log} />
        </Card>
        <Card>
          <Heading title="关联失分名单" sub="同一考点多次失分只展示一次" />
          <Chips
            app={app}
            members={[...new Map(list.flatMap((q) => q.miss).map((x) => [x.id, x])).values()]}
          />
        </Card>
      </div>
    </>
  )
}
function strategies(r) {
  const topics = r.topics.filter((x) => x.rate != null),
    low = topics[0],
    good = topics.at(-1)
  const weak = r.qs.filter((q) => q.count && q.rate < 0.7)
  const people = r.complete.filter((x) => x.ratio < 0.6),
    middle = r.complete.filter((x) => x.ratio >= 0.6 && x.ratio < 0.8)
  return [
    [
      '优先讲评',
      low
        ? low.topic +
          ' · ' +
          pct(low.rate) +
          '。回看第 ' +
          low.items.map((x) => x.n).join('、') +
          ' 题。' +
          action(low.topic)
        : '请先补充小分。',
    ],
    [
      '集中失分题',
      weak.length
        ? '得分率低于 70% 的有 ' +
          weak.length +
          ' 题。' +
          weak
            .slice(0, 6)
            .map((q) => '第 ' + q.n + ' 题（' + q.miss.length + ' 人失分）')
            .join('、') +
          '。先收集不同解法，再集中讨论。'
        : '各有记录题目得分率均达到 70%，可抽查理由与关键步骤。',
    ],
    [
      '分层辅导',
      '低于 60% 的 ' +
        people.length +
        ' 人先完成带提示的基础题。60% 至不足 80% 的 ' +
        middle.length +
        ' 人完成一组变式并写出关键条件。其余同学尝试选做题并互评。',
    ],
    [
      '巩固与复测',
      good
        ? good.topic +
          ' 的得分率为 ' +
          pct(good.rate) +
          '。' +
          (good.rate >= 0.85 ? '减少重复计算，保留一道迁移题。' : '安排一次短测检查基础步骤。') +
          '下次比较同一考点的得分率和失分人数。'
        : '暂无可评估考点。',
    ],
  ]
}
function Guidance({ app, r }) {
  const plans = strategies(r)
  const input =
    '请分析本次作业的共性问题，给出可执行的分层教学建议。以下是按题汇总的数据。\n' +
    r.qs
      .map(
        (q) =>
          `第${q.n}题 ${q.topic} 得分率${pct(q.rate)} 失分${q.miss.length}/${q.count} 题干${q.text || '无文字，请仅参考考点和得分数据'}`,
      )
      .join('\n')
  return (
    <>
      <Heading title="教学改进与分层辅导" sub="本地规则初稿，可用在线 AI 补充建议">
        <Online app={app} summary={input} />
      </Heading>
      <div className="cols">
        {plans.map(([name, msg], i) => (
          <Card key={i}>
            <Heading title={name} />
            <p>{msg}</p>
            {i === 0 && (
              <Button kind="text" onClick={() => app.openPaper(r.topics[0].topic)}>
                带入班级组卷 →
              </Button>
            )}
            {i === 2 && <Chips app={app} members={r.complete.filter((x) => x.ratio < 0.6)} />}
          </Card>
        ))}
      </div>
    </>
  )
}
async function reportFile(app, r) {
  const { exportReport } = await import('./export')
  await exportReport(app.c.name + ' · ' + r.w.name + '学情报告', [
    (app.demo ? '模拟数据 · ' : '') +
      r.w.date +
      '　有效成绩 ' +
      r.count +
      ' 人　平均 ' +
      fmt(r.mean) +
      ' / ' +
      r.full +
      '　及格率 ' +
      pct(r.pass),
    { title: '成绩分层' },
    levels.map((t) => t + ' ' + r.complete.filter((x) => x.tier === t).length + ' 人').join('　'),
    { title: '逐题表现' },
    ...r.qs.map(
      (q) =>
        '第 ' +
        q.n +
        ' 题   ' +
        q.topic +
        '　平均 ' +
        fmt(q.mean) +
        ' / ' +
        q.max +
        '　得分率 ' +
        pct(q.rate) +
        '　失分 ' +
        q.miss.length +
        ' 人',
    ),
    { title: '知识点分析' },
    ...r.topics.map(
      (t) => t.topic + '　' + pct(t.rate) + '　对应第 ' + t.items.map((q) => q.n).join('、') + ' 题',
    ),
    { title: '教学建议 · 待教师复核' },
    ...strategies(r).map((x) => x.join('　')),
  ])
}
const views = {
  overview: '班级总览',
  report: '作业报告',
  questions: '逐题分析',
  topic: '知识点诊断',
  guide: '分层辅导',
  rank: '学生排名',
}
export function Analysis({ app }) {
  const { tab, r } = app
  return (
    <div className="stack">
      <div className="tabs">
        {Object.entries(views).map(([k, v]) => (
          <button
            key={k}
            className={k === tab ? 'chosen' : ''}
            onClick={() => app.analysis(k, r?.w.id)}
            disabled={!r && k !== 'overview'}
          >
            {v}
          </button>
        ))}
      </div>
      {tab === 'overview' || !r ? (
        <Overview app={app} />
      ) : (
        <>
          <div className="row spread">
            <select
              value={r.w.id}
              aria-label="选择作业"
              onChange={(e) => app.analysis(tab, e.target.value)}
            >
              {[...app.reports].reverse().map((x) => (
                <option key={x.w.id} value={x.w.id}>
                  {x.w.date} · {x.w.name}
                </option>
              ))}
            </select>
            <div className="row">
              <Button onClick={() => app.importWork(r.w)}>校对作业</Button>
              <Button
                kind="tint"
                icon={Download}
                onClick={() => reportFile(app, r).catch((e) => app.notify(e.message))}
              >
                导出报告
              </Button>
            </div>
          </div>
          <div key={r.w.id} className="stack">
            {tab === 'report' && (
              <>
                <Distribution r={r} app={app} />
                <Questions r={r} app={app} />
                <Topics r={r} app={app} />
                <Guidance r={r} app={app} />
                <Roster r={r} app={app} />
              </>
            )}
            {tab === 'questions' && <Questions r={r} app={app} />}
            {tab === 'topic' && <Topics r={r} app={app} />}
            {tab === 'guide' && <Guidance r={r} app={app} />}
            {tab === 'rank' && <Roster r={r} app={app} />}
          </div>
        </>
      )}
    </div>
  )
}
export function Students({ app }) {
  const ids = [...new Set(app.reports.flatMap((r) => r.students.map((x) => x.id)))].sort((a, b) =>
    a.localeCompare(b, 'zh', { numeric: true }),
  )
  const id = ids.includes(app.student) ? app.student : ids[0]
  const log = studentLog(app.reports, id),
    rows = log.filter((x) => x.score != null),
    last = log.at(-1)
  const [n, setN] = useState(null)
  if (!last)
    return (
      <Empty title="还没有学生记录" action={<Button onClick={() => app.importWork()}>导入成绩</Button>}>
        用稳定的匿名学号连接历次作业。
      </Empty>
    )
  const rec = log.find((x) => x.r.w.id === n) || last
  return (
    <div className="stack">
      <div className="row spread">
        <select
          aria-label="选择学生"
          value={id}
          onChange={(e) => {
            app.setStudent(e.target.value)
            setN(null)
          }}
        >
          {ids.map((k) => (
            <option key={k} value={k}>
              学号 {k}
            </option>
          ))}
        </select>
        <Button icon={ClipboardList} kind="tint" onClick={() => app.toggleTask(id)}>
          {app.c.tasks.includes(id) ? '移出面批清单' : '加入面批清单'}
        </Button>
      </div>
      {app.c.tasks.length > 0 && (
        <Card>
          <Heading title="面批清单" sub="点击学号切换档案，面批完成后可移出" />
          <Chips app={app} members={app.c.tasks.map((id) => ({ id }))} />
        </Card>
      )}
      <Stat
        items={[
          ['历次平均', pct(avg(rows.map((x) => x.ratio))), '按得分率计算'],
          ['最近成绩', fmt(last.score), '满分 ' + last.r.full],
          ['本次排名', last.rank ?? '—', '共 ' + last.r.count + ' 人'],
          ['有效记录', rows.length, '共 ' + log.length + ' 次'],
        ]}
      />
      <div className="cols">
        <Card>
          <Heading title="个人与班级趋势" sub="两条线均按各次满分折算" />
          <Trend
            key={id}
            rows={log.map((x) => [x.r.w.name, x.ratio, x.r.rate, x.r.w.date.slice(5)])}
            legend="本人"
          />
        </Card>
        <Card>
          <Heading title="逐题得分率" sub={rec.r.w.name} />
          <Bars
            data={rec.r.qs.map((q, i) => [
              '第' + q.n + '题',
              rec.marks[i] == null ? null : rec.marks[i] / q.max,
              q.topic,
            ])}
          />
        </Card>
      </div>
      <Card>
        <Heading title="历史作业记录" sub="选择记录查看该次逐题表现" />
        <div className="table">
          <table>
            <thead>
              <tr>
                {['作业', '日期', '个人成绩', '班均分', '班级排名', '本次状态'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...log].reverse().map((x) => (
                <tr
                  className={x === rec ? 'selected' : ''}
                  key={x.r.w.id}
                  onClick={() => setN(x.r.w.id)}
                >
                  <td>
                    <button className="plain">{x.r.w.name}</button>
                  </td>
                  <td>{x.r.w.date}</td>
                  <td>{fmt(x.score)}</td>
                  <td>{fmt(x.r.mean)}</td>
                  <td>{x.rank || '—'}</td>
                  <td>{x.tier || '缺分'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>本次需回看</h3>
        {rec.r.qs
          .filter((q, i) => rec.marks[i] !== q.max)
          .map((q) => (
            <div className="line" key={q.n}>
              第 {q.n} 题 · {q.topic}　{fmt(rec.marks[q.index])} / {q.max}　
              <Formula clip={q.clip} number={q.n} value={q.text} />
            </div>
          ))}
        {rec.score === rec.r.full && <p>本次全部满分。</p>}
      </Card>
    </div>
  )
}
export function Compare({ app }) {
  const { c, db, reports } = app
  const [other, setOther] = useState(db.classes.find((x) => x.id !== c.id)?.id),
    [id, setId] = useState('')
  const b =
    db.classes.find((x) => x.id === other && x.id !== c.id) || db.classes.find((x) => x.id !== c.id)
  if (!b || !reports.length)
    return (
      <Empty title="需要两个班的同卷记录" action={<Button onClick={app.manage}>管理班级</Button>}>
        请在两个班中导入题号、分值和题干相同的作业，再比较表现。
      </Empty>
    )
  const a = reports.find((x) => x.w.id === id) || reports.at(-1),
    peer = report(
      history(b)
        .filter((w) => samePaper(w, a.w))
        .at(-1),
    )
  return (
    <div className="stack">
      <div className="row">
        <b>{c.name} 与</b>
        <select aria-label="另一班" value={b.id} onChange={(e) => setOther(e.target.value)}>
          {db.classes
            .filter((x) => x.id !== c.id)
            .map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
        </select>
        <select aria-label="对比作业" value={a.w.id} onChange={(e) => setId(e.target.value)}>
          {reports.map((x) => (
            <option value={x.w.id} key={x.w.id}>
              {x.w.name}
            </option>
          ))}
        </select>
      </div>
      {!peer ? (
        <Empty title="未匹配到相同试卷">
          两班需要题号、满分、题干和顺序一致，无题干时还会核对作业名称。
        </Empty>
      ) : (
        <>
          <div className="cols">
            {[a, peer].map((r, i) => (
              <Card key={i}>
                <Heading title={i ? b.name : c.name} sub={r.w.date + ' · ' + r.count + ' 人有效'} />
                <h2>
                  平均 {pct(r.rate)}　及格率 {pct(r.pass)}
                </h2>
                <Note title="本次优先回看">
                  {r.topics[0].topic}　{pct(r.topics[0].rate)}
                </Note>
                <Button kind="text" onClick={() => app.openPaper(null, i ? b.id : c.id)}>
                  根据本班历史组卷 →
                </Button>
              </Card>
            ))}
          </div>
          <Card>
            <Heading title="相同试题的得分率差异" sub="差值为当前班减对比班，单位为百分点。" />
            <div className="table">
              <table>
                <thead>
                  <tr>
                    <th>题目</th>
                    <th>{c.name}</th>
                    <th>{b.name}</th>
                    <th>差值</th>
                  </tr>
                </thead>
                <tbody>
                  {a.qs.map((q, i) => {
                    const p = peer.qs[i]
                    return (
                      <tr key={q.n}>
                        <td>
                          第 {q.n} 题 · {q.topic}
                        </td>
                        {[q, p].map((z, j) => (
                          <td key={j}>
                            {pct(z.rate)}
                            <Meter rate={z.rate} alt={!!j} />
                          </td>
                        ))}
                        <td>{q.rate != null && p.rate != null ? fmt((q.rate - p.rate) * 100) : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
