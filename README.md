# 提示词库 · PromptLibrary

在 Codex 里直接说「带我看这篇论文」或「把这个页面做得更有质感」。用到专项提示词时，聊天里会显示 **已采用 · [论文阅读](原始收藏/论文精读.md)** 这样的原文链接。平常不用记口令。

[下载离线包](https://github.com/rong-24/PromptLibrary/releases/latest/download/PromptLibrary.zip) · [查看全部原文索引](.library/library.json) · [创建自己的副本](https://github.com/rong-24/PromptLibrary/generate)

## 直接用这个公开库

在每台电脑的 Codex 里各发一次下面这段。需要 Git 和 Node.js 18 或以上版本。

```text
请只读跟随 https://github.com/rong-24/PromptLibrary 。把它克隆到本机固定目录，已有同一克隆就复用。先审阅脚本，按「安装提示词.txt」的只读模式装到我的 Codex 用户级配置，保留其他设置。启用每天首次使用时同步。验证拉取和「阅读一下这篇论文」的匹配。不要上传我的内容。
```

在新的项目聊天里正常提问即可。每台电脑按当地日期，每天首次使用时查一次 GitHub 版本号，更新后才下载。同一天切换聊天或项目都用本地副本。没有后台轮询，不发送聊天内容。断网时继续使用本地版本。只点 GitHub 的 Follow 或 Star 不会配置电脑。

## 我也想收录自己的提示词

把这一段发给 Codex，再把这个聊天置顶为 **提示词注入**。需要 Git、Node.js 和登录了本人账号的 GitHub CLI。

```text
这个聊天叫「提示词注入」。请用 https://github.com/rong-24/PromptLibrary 作为模板，在我自己的 GitHub 账号下新建独立的私有仓库 PromptLibrary。若本人已有同名库，先验证用途及权限，不覆盖。按仓库「安装提示词.txt」的个人库模式安装，并启用每天首次使用时同步。我授权将今后明确收录的提示词及其原图同步到我的这个私有库。读「提示词注入.txt」作为后续规则。本消息不入库。
```

换电脑时让 Codex 克隆你自己的库，按同样的个人库模式安装。模板副本有独立历史，后续收藏互不影响。需要公开时，由库主明确指定目标和公开范围。[GitHub 同步细节](.library/kit-git/说明.md)

## 已经装过旧版

在旧电脑上发一次下面这段。首次升级涉及脚本和技能变更，需要审阅后快进。日常收藏会自动同步。

```text
请把本机 PromptLibrary 升级到最新版，保留已绑定的账号、可见性和读写模式。先确认没有未提交内容，核对 origin，拉取并审阅上游差异后只做快进更新。按新版安装提示词.txt 重新应用原模式，启用每天首次使用时同步并验证。日常只读本地，取消每个新任务联网拉取的旧规则。不要向仓库写测试数据。
```

想马上看到其他设备刚收录的内容，直接说「现在同步一下提示词库」。在本机收藏时立即检查远端并推送，不用等到第二天。遇到断网、文件冲突或上游脚本改动，同步可能延后。[每天如何同步](.library/kit-git/说明.md)

## 里面有什么

| 场景 | 一句日常请求 | 原文 |
| --- | --- | --- |
| 论文阅读 | 带我看这篇 paper | [完整转录](原始收藏/论文精读.md) · [截图](原始收藏/论文精读.jpg) |
| 论文绘图 | 画一张论文方法图 | [技能原文](.library/资料/AgentFigureGallery/上游指引.md) · [项目](https://github.com/Dsadd4/AgentFigureGallery) |
| 前端与审美 | 这个首页的排版再精致一点 | [完整原文](原始收藏/前端打磨.md) |
| 回答原则 | 默认静默使用，八条作为一条 | [完整原文](原始收藏/item-9a9d0f96aebdf0b7.md) |

后续新增内容以[实时索引](.library/library.json)为准。前三项带专用技能。新收藏直接通过索引按语义匹配，无需逐条安装技能。只想查看时，打开安装后生成的「提示词库.html」。网页显示本地规则的预计结果，实际是否采用看聊天中的提示。

<details>
<summary>只在本地用，或用自己的 ChatGPT Sites</summary>

下载离线包，完整解压后用 Codex 打开。任选一种方式。

- 本地保存。发「请按安装提示词.txt 的本机模式安装，并把本聊天设为提示词注入」。离线包是发布时的快照。
- 私人站点。发「请按 .library/kit-cloud/建站提示词.md，在我的账号里创建只对我可见的独立 ChatGPT Sites 提示词库并验证」。需要该账号能使用 Sites、私有插件和 R2。其他设备连接自己的插件后，复制[云端启用.txt](云端启用.txt)。[建站步骤](.library/kit-cloud/建站提示词.md)

私人站点、个人 GitHub 库与本地模式各自独立。不要给同一份收藏同时开两个写入目标。切换前先核对是否有未同步内容。
</details>

<details>
<summary>验证和卸载</summary>

在库根目录运行以下命令。测试使用临时资料，不向 GitHub 或 Sites 发布。

```sh
node .library/tests/match.test.cjs
node .library/tests/library.test.cjs
node .library/tests/install.test.cjs
node .library/kit-git/test.cjs
node .library/kit-cloud/test.cjs
```

检查本机安装用 `node .library/tools/install.cjs status`。取消本机规则及技能链接用 `node .library/tools/install.cjs uninstall`，原文和远程库保留。
</details>

论文绘图资料来自 [Dsadd4/AgentFigureGallery](https://github.com/Dsadd4/AgentFigureGallery)，保留[上游说明](.library/资料/AgentFigureGallery/README.zh-CN.md)与 [MIT 许可](.library/资料/AgentFigureGallery/LICENSE)。
