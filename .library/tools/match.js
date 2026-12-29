/* 本地规则匹配。浏览器预览与 Node 入口共用，既不联网也不读取提示词正文。 */
(function (root) {
  'use strict'

  const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().trim()
  const saving = /(?:^|[,。!?\n])\s*(?:请|麻烦|帮我|给我|先|我想|把这(?:个|段|条))*(?:收藏|收录|入库|存下|存起来)|(?:提示词|模板|技能|prompt).{0,12}(?:收藏|入库|存起来|存到|放到|加入|停用|禁用|原文)/
  const manage = /(?:找回?|查找|查看|搜[寻索]?|收藏|收集|保存|存入|整理|添加|修改|更新|管理|禁用|关闭|停用|删除|推荐|匹配|启用).{0,24}(?:提示词|模板|技能|prompt)/
  const optOut = /(?:不用|不要|不套|不使用|别|禁止|跳过|不想|无需|不需要).{0,12}(?:提示词|模板|技能|prompt)/
  const academic = /论文|文献|学术|投稿|期刊|科研|实验|顶刊|组会|\b(?:papers?|scientific|sci|nature)\b/
  const work = /论文|文献|[这那本此]篇文章|\bpapers?\b/
  const reading = /(?:带(?:着)?我|陪我|帮我|给我)?(?:(?<![好难查观])看(?:看|懂|一下|下)?|精读|阅读|读(?:读|懂|透)?|研读|解读|讲(?:解|讲|一讲)?|理解|分析|梳理|总结|拆解|啃(?:透)?|通读)|\b(?:read|explain|summari[sz]e|review)\b/
  const subject = /主要(?:讲|做)|讲了?什么|讲的啥|贡献|创新点|研究动机|(?:核心|研究)思路|技术路线(?!图)|研究问题|(?:研究|解决)了什么|对比.{0,4}篇/
  const diagram = /方法图|方法示意图|模型图|架构图|框架图|网络结构图|技术路线图|多面板图|图形摘要/
  const figure = /出图|绘制|作图|可视化|图表?绘制|(?:画|绘|制作|做|生成|设计|重绘|改|修|调整|优化|美化|重排|排版|重做|重制|重新排).{0,18}?(?:图|曲线|示意|架构|流程|figure)/
  const visual = /审美|美化|美观|变美|好看|漂亮|高级(?:感|一点|一些|点)|更高级|质感|格调|精致|难看|太丑|很丑|有点丑|不够美|太土|顺眼|有设计感|[配用]色|色彩|色调|颜色搭配|排版|版式|字体|字号|留白|布局|(?<![架结])构图|(?<!计算机)视觉|美术|风格|动效|动画|渲染|(?:图|海报|封面).{0,8}润色/
  const frontend = /前端|网站|网页|页面|界面|首屏|首页|主页|落地页|海报|幻灯片|演示文稿|宣传册|封面|插画|插图|图标|排个版|设计稿|\b(?:ui|ux|html|css|pptx?|logo|figma|frontend|front-end|landing page|website|webpage|powerpoint)\b/
  const asksMeaning = /(?:图|figure|虚线|图例|坐标轴|曲线|箭头|颜色|符号).{0,12}(?:什么意思|表示|代表|怎么看|含义|说明了|怎么理解|啥意思)/
  const readsChart = /(?:解释|解读|讲|说明|(?<![难好])看).{0,14}(?:图|figure|曲线|虚线|箭头)/
  const builtins = new Set(['paper', 'figure', 'design'])

  // 保留原话中的命中片段。自定义标题与触发词只作字面匹配。
  function phrase(text, entry) {
    const terms = [entry.title, ...(entry.triggers || [])].filter(Boolean)
    let result
    for (const term of terms) {
      const key = normalize(term)
      if (!key || (builtins.has(entry.id) && /^(?:看|读|图|论文|文献|paper|设计|研究|实验|绘图|画图)$/.test(key))) continue
      const index = text.indexOf(key)
      if (index >= 0 && (!result || index < result.index || (index === result.index && key.length > result[0].length))) {
        result = { 0: String(term), index }
      }
    }
    return result
  }

  function matchPrompts(text, entries = []) {
    const input = normalize(text)
    if (!input || saving.test(input) || manage.test(input) || optOut.test(input)) return []
    const active = entries.filter(e => e.enabled !== false)
    const hits = new Map()
    function hit(id, tag, cue, offset = 0) {
      if (!cue) return
      const index = offset + cue.index
      if (!hits.has(id) || index < hits.get(id).index) {
        hits.set(id, { id, index, reason: tag + ' · ' + cue[0] })
      }
    }

    let hasWork = false
    let hasTopic = false
    let hasFigure = false
    const tasks = input.replace(/然后|接着|再(?=帮|做|绘|读|用|画|看|把|给|美化)/g, ',')
    for (const clause of tasks.matchAll(/[^,。;!?\n]+/gu)) {
      const part = clause[0].trim()
      const offset = clause.index
      if (/^(?:请|先|暂时|这次|也)*(?:不(?:用|想|必|要|需要)|别|无需|跳过)/.test(part)) continue
      hasWork ||= work.test(part)
      hasTopic ||= academic.test(part)
      hasFigure ||= hasTopic && /图|figure/.test(part)
      for (const entry of active) {
        if (!builtins.has(entry.id)) hit(entry.id, '匹配', phrase(part, entry), offset)
      }
      if (/翻译|译成|译为|翻成|翻到|英译中|中译英|转成中文|转为英文|校对|拼写|提取文字/.test(part) && !/并且/.test(part)) continue
      const style = part.match(visual)
      if (asksMeaning.test(part) || (readsChart.test(part) && !style && !/画|绘制|重绘/.test(part))) continue

      const read = part.match(reading) || part.match(subject)
      const diagramCue = part.match(diagram)
      const drawing = ((hasTopic || diagramCue) && part.match(figure)) || diagramCue || (hasFigure && style)
      const front = part.match(frontend)
      const picks = {
        paper: hasWork && read && !/(?:看|读|讲).{0,10}(?:论文|paper|文献)(?:绘图|中的图|里的图|图表)/.test(part) && read,
        figure: drawing,
        design: style || front
      }
      const tags = { paper: '读论文', figure: '论文绘图', design: style ? '视觉审美' : '前端与设计' }
      for (const entry of active) {
        if (!builtins.has(entry.id)) continue
        const cue = picks[entry.id] || phrase(part, entry)
        hit(entry.id, tags[entry.id], cue, offset)
      }
    }
    return [...hits.values()].sort((a, b) => a.index - b.index || Number(b.id === 'figure') - Number(a.id === 'figure'))
      .map(({ id, reason }) => ({ id, reason }))
  }

  if (typeof module === 'object' && module.exports) module.exports = matchPrompts
  else root.matchPrompts = matchPrompts
})(globalThis)
