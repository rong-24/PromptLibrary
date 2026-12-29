const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const matchPrompts = require('../tools/match.js')
const browser = {}
vm.runInNewContext(fs.readFileSync(require.resolve('../tools/match.js'), 'utf8'), browser)

const entries = [
  { id: 'design', title: '前端与审美', triggers: ['前端', '美化'], enabled: true },
  { id: 'figure', title: '论文绘图', triggers: ['科研画图', '方法图'], enabled: true },
  { id: 'paper', title: '论文阅读', triggers: ['论文', 'paper', '读文献'], enabled: true },
  { id: 'draft', title: '写作润色', triggers: ['重写文案', 'C++ 改写'], enabled: true },
  { id: 'disabled', title: '写周报', triggers: ['周报'], enabled: false }
]
const cases = [
  ['阅读一下这篇论文', ['paper']],
  ['带我看这篇 paper', ['paper']],
  ['你帮我读一下这篇文献', ['paper']],
  ['带我看这篇论文', ['paper']],
  ['带我看这篇paper', ['paper']],
  ['带我看这篇论文/paper', ['paper']],
  ['想读文献', ['paper']],
  ['讲讲这篇 Paper', ['paper']],
  ['帮我看下这篇论文', ['paper']],
  ['这篇论文的创新点是什么', ['paper']],
  ['对比这两篇论文', ['paper']],
  ['这篇文章，帮我梳理一下', ['paper']],
  ['论文绘图', ['figure']],
  ['科研绘图', ['figure']],
  ['把这个模型从输入到输出画成一张论文里能用的架构图', ['figure']],
  ['做一张期刊用的柱状图', ['figure']],
  ['用这组实验数据画折线图', ['figure']],
  ['前端', ['design']],
  ['我准备做个新网站', ['design']],
  ['首页重新设计一遍', ['design']],
  ['给这张图润色一下', ['design']],
  ['重新设计海报', ['design']],
  ['帮我排个版', ['design']],
  ['帮我把它弄得好看一点', ['design']],
  ['让这张PPT更有质感', ['design']],
  ['这套配色太丑', ['design']],
  ['动效怎么做更自然', ['design']],
  ['看看审美有什么问题', ['design']],
  ['帮我把这张论文图改得好看一点', ['figure', 'design']],
  ['论文图，帮我换配色', ['figure', 'design']],
  ['先解读论文再画个方法图', ['paper', 'figure']],
  ['读这篇paper再画个方法图', ['paper', 'figure']],
  ['带我看这篇论文，再画一张漂亮的方法图', ['paper', 'figure', 'design']],
  ['读这篇paper，做个网页', ['paper', 'design']],
  ['画个论文图，再讲一讲这篇论文', ['figure', 'paper']],
  ['写作润色', ['draft']],
  ['请重写文案，再帮我重写文案', ['draft']],
  ['试试 c++ 改写', ['draft']],
  ['写周报', []],
  ['收藏这段提示词：带我看这篇论文', []],
  ['把论文阅读提示词存到库里', []],
  ['帮我找之前前端审美的提示词', []],
  ['我想收藏这个提示词：“帮我读论文”', []],
  ['我之前收藏了什么论文阅读提示词', []],
  ['查看之前的前端提示词', []],
  ['这次不套模板，带我看论文', []],
  ['先不要用提示词，读这篇论文', []],
  ['这次不用模板，做个海报', []],
  ['不要画论文图，帮我读这篇paper', ['paper']],
  ['翻译论文摘要', []],
  ['只把论文图注翻成中文', []],
  ['请问论文图3里的虚线代表什么', []],
  ['论文图中的配色是什么意思', []],
  ['帮我看这篇论文的 Figure 3', []],
  ['只解释一下这篇论文中的架构图', []],
  ['修一下后台接口', []],
  ['告诉我今天星期几', []],
  ['', []]
]
for (const [input, expected] of cases) {
  const found = matchPrompts(input, entries)
  assert.deepEqual(found.map(hit => hit.id), expected, input)
  assert(found.every(hit => hit.reason.length > 0))
  assert.equal(JSON.stringify(found), JSON.stringify(browser.matchPrompts(input, entries)), input)
}
assert.deepEqual(matchPrompts('读论文', []), [])
assert.deepEqual(matchPrompts('读论文', [{ id: 'paper', enabled: false }]), [])
console.log('匹配检查已通过，含 ' + cases.length + ' 例双环境测试与 2 例空库/停用测试。')
