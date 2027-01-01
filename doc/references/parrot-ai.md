# 鹦鹉聊天与模型连接 / Parrot chat and model connection

更新于 2027-01-01。正式站已发布短答和岛名识别，采用邮箱验证码登录，支持访客文字聊天，配置 NAS Ollama 的 qwen3.5:2b 和内置玩法提示。本机 3109 使用独立账号、Mac Ollama 与本地知识检索。测试范围见[开发进度](../progress.md)。

## 当前体验

点鹦鹉或右下角“与鹦鹉聊天”打开文字对话；等待时歪头，回复时轻动嘴。支持中文 / English、简短上下文、停止等待、关闭和清空；聊天只保留在当前页面内存，刷新即清空，不写入岛屿存档。已接入可选 RAG 玩法检索，详见下文；登录版支持自动和点按朗读。没有长期记忆、带路或 AI 修改游戏状态。

首次连接失败时可以直接点「重新连接」。若聊天窗口提示登录过期，先在新标签页重新登录同一个账号，返回原窗口后点「重新连接」。失败的问题会回到输入框，确认后点「发送」。重连只检查当前登录与模型配置，不提交问题，也不保证模型服务一定在线。

![本机 Ollama 实际回答](../screenshots/landmarks/parrot-ollama-chat.png)

## 访客文字聊天 / Guest text chat

在 `/demo` 点击鹦鹉或「与鹦鹉聊天」。手机上先收起工具菜单。访客请求使用独立的 `/api/demo/parrot/chat`，不携带会员凭据，响应只包含文字，不提供朗读。NAS 上的访客与会员共用 Ollama，分开计算短时频率，无每日文字次数限制。详见[权限与服务器资源](../users-and-permissions-plan.md#5-鹦鹉与服务器资源)。

## 鹦鹉朗读 / Voice playback

开启语音后，管理员和高级用户默认使用「语音和文字 / Voice + text」。每条新回复完整显示后自动朗读一次。普通用户和公开试玩仅提供文字。服务端在签发朗读凭证、合成语音时分别检查当前身份，降级后既有凭证也不能生成新语音。升级为高级用户后重新打开聊天即可获取新设置。

在聊天窗口顶部切换「仅文字 / Text only」会停止当前播放，取消正在等待的朗读。已经发送给语音服务的请求仍可能计费。切回语音后只自动朗读之后新提问的回复。浏览器按账号保存选择，同一浏览器中的其他账号独立设置。禁用本地存储时只能在当前页面记住选择。浏览器拦截播放时，可点按播放已生成的音频，无需再次合成。

本机 3109 用 `--email --local-owner --chat` 启动。将以下三项保存在 `code/.env.local`，用自己的密钥和支持中英文的音色 ID 替换占位内容，重启个人预览。不要把密钥放在浏览器、截图、聊天或仓库里。临时账号预览会强制关闭语音。

```dotenv
PARROT_VOICE_ENABLED=1
ELEVENLABS_API_KEY=<your-api-key>
ELEVENLABS_VOICE_ID=<your-voice-id>
# 可选。全站共享，最近 31 天累计。
PARROT_VOICE_MONTHLY_CHARS=18000
```

- 收到完整回复后，服务端为不超过 600 个 UTF-16 代码单元的文字生成 30 分钟有效的签名，绑定账号、正文、音色及回复语言。自动朗读或点按生成音频时，`/api/parrot/speech` 才将这条文字及合成参数发往 [ElevenLabs 的文字转语音接口](https://elevenlabs.io/docs/api-reference/text-to-speech/convert)。模型选用 [Eleven Flash v2.5](https://elevenlabs.io/docs/overview/models)。不附带提问、其余对话或存档。语音生成可能产生费用。
- 先检查 24 小时内的尝试次数，每账号 5 次、全站 20 次。各自周期从首次尝试开始。再检查最近 31 天的全站字符数。超过字符预算的尝试会计入次数，但不扣字符，不调用 ElevenLabs。文字聊天和已生成音频的同页重播不受影响。
- 达到次数、字符上限或收到 ElevenLabs 的 `quota_exceeded` 时暂停本次对话的自动朗读，保留账号原来的设置。供应商明确拒绝额度后，此服务进程暂停向其发起请求 15 分钟。恢复后可重新打开聊天。建议在 [ElevenLabs 密钥管理](https://elevenlabs.io/docs/api-reference/authentication) 为小岛单独设置积分上限。
- 播放时触发鹦鹉开合嘴部，暂停、结束或关闭面板时停止。动画随播放状态变化，不逐字对口型。重播使用本页音频。清空对话、回复退出最近五轮、退出页面时释放音频。首次生成失败保留文字，不自动重试。
- 2026-12-28 在独立预览用静音 MP3 验证了中文及英文按钮、播放、停止、重播和清空。2026-12-29 通过朗读处理函数实测 ElevenLabs 的 George，中英文均生成了可解码的有声 MP3。Jade 试用时返回 402。已用模拟音频验证管理员自动朗读、切换模式和刷新保留选择。个人账号下的实际播放、听感、费用和移动端仍待验证。

### 朗读字符预算

[ElevenLabs API 定价](https://elevenlabs.io/pricing/api)列出的 Flash / Turbo 免费额度约为 20,000 字符，免费 API 对音色库也有限制。小岛默认留出 10% 余量，使用 18,000 个字符。按每条 50 个字符计算，约能生成 360 条短回复。[官方额度重置说明](https://elevenlabs.io/docs/help-center/account/general/when-do-my-credits-reset)中的续期日期取决于账号，因此小岛使用滚动 31 天，每笔用量在生成请求发出约 31 天后单独释放。

- `PARROT_VOICE_MONTHLY_CHARS` 可设为 1–20,000 的整数。省略使用默认值，填 0、空值或其他无效值则停用新朗读。更改后重启服务，不会清除已有记录。
- 服务端按已签名回复的 UTF-16 长度预留字符。常用汉字、英文字母、空格和标点各占一个单位，部分表情占两个。服务端只在现有 `AuthAttempt` 表中保存随机标识、数量和过期时间。预留操作在数据库事务中完成，避免同时消耗同一份余额。服务异常或取消后不退回已经预留的字符，因为请求可能已经产生用量。
- 预算只覆盖同一数据库记录的小岛用量，不查询 ElevenLabs 账户余额。其他应用、其他部署和启用前的用量需要另行预留。是否产生费用以服务商账单为准。

## 可替换的连接层

浏览器 ParrotChat → /api/parrot/chat → parrotChat.js 对话规则 → llmProvider.js 适配器 → 模型服务。鹦鹉动作只接收 idle / thinking / speaking，不依赖服务地址或模型类型。

当前仅实现原生 Ollama 适配器。Mac / NAS 的 Ollama 复用同一适配器，修改服务端地址和模型即可；后续其他厂商 API 在 llmProvider.js 注册适配器，统一返回回复字符串，不必改界面或 Three.js 模型。尚未实现其他厂商协议，未知 provider 会明确报配置错误，不静默切换。

Mac 本地配置放在 code/.env.local（已忽略，不提交）：

```dotenv
PARROT_LLM_PROVIDER=ollama
PARROT_LLM_BASE_URL=http://127.0.0.1:11434
PARROT_LLM_MODEL=qwen3:14b
```

也兼容旧的 OLLAMA_BASE_URL / OLLAMA_MODEL 名称，PARROT_LLM_* 优先。修改后重新加载 / 重启服务。未设置模型名时聊天未启用，其他玩法和容器健康不依赖模型服务。

NAS 部署后，在 Web 容器的 environment 中设置同样变量。若与名为 ollama 的服务共享可达 Docker 网络，地址可为 http://ollama:11434；实际服务名和网络尚未核对。NAS Web 调 Mac Ollama 时需使用 Mac 的可达内网 IP，容器中的 127.0.0.1 指向容器自己。Mac 还需允许内网连接且保持开机，现阶段没有改动其监听或 NAS 网络配置。

不需要把模型接口加入公网 Tunnel，浏览器始终只访问小岛后端。Ollama 默认绑定本机回环地址，网络监听说明见 [官方 FAQ](https://docs.ollama.com/faq)。

本地账号预览默认关闭聊天。用已有的独立构建目录运行 `node scripts/preview-accounts.mjs <构建目录> --port=3102 --chat` 可启用 Mac Ollama 和随应用打包的玩法索引。若要测试 NAS 上的对话模型，在同一命令前设置 `PARROT_LLM_BASE_URL` 和 `PARROT_LLM_MODEL`，并选择空闲端口。这个预览继续使用本机 BGE-M3 做检索，游戏存档在临时数据库中。

## 当前调用边界

- 沿用小岛 Host / Origin 和当前账号或共享模式的会话校验；浏览器不能指定模型、请求地址或 system 提示。
- 请求正文最多 24 KB、对话最多 12 条、总文字最多 10000 字符；只接收交替 user / assistant 且最后为 user。当前 UI 保留最近 5 轮。
- 关闭 RAG 时服务端附带静态玩法知识；启用时使用检索资料，两种模式均附带白名单 HUD 数值；HUD 为非权威显示快照，AI 没有任何写存档 / 调用游戏动作的工具。
- 每进程最多 1 个模型请求并发、每分钟最多 12 次；60 秒超时，取消信号传递给模型请求。上游响应读取上限 64 KB，不透传内部地址或原始错误。
- 每次提问附上当前显示的岛名。服务端只接受 1–40 字符的单行名称，在最新用户消息中作为数据传入，优先于旧对话里的岛名。名称不参与向量检索。中英文直接问岛名时跳过检索和模型生成，仍执行会话、限流和语音校验。
- Ollama 默认一句话，使用 96 tokens 上限、4096 上下文、think:false、temperature:0.4 和 keep_alive:15m。聊天窗口通过 [Ollama 流式响应](https://docs.ollama.com/api/streaming) 逐段展示文字，普通 JSON 调用仍可用。只有完整回答才加入历史记录和显示引用。检索仍使用中英双语向量，送给模型时按界面语言选取对应段落。建造差额由游戏规则计算。当前已实测 Qwen 模型，其他模型须实测兼容。模型关闭 / 未安装 / 超时只影响聊天，不触发 Web 健康失败或保存回退。

原生接口依据：[Ollama Chat API](https://docs.ollama.com/api/chat)。

## 14B 与较大模型的一次对比

在本机对同一道潜水问题、相同提示和关闭思考模式做一次短问答，不代表完整质量 / 性能基准：

| 本机模型标签 | 总耗时（含加载） | 加载耗时 | 生成速度 |
| --- | --- | --- | --- |
| qwen3:14b | 7.65 秒 | 5.08 秒 | 约 21.4 tokens/秒 |
| qwen3.8:27b | 13.72 秒 | 9.93 秒 | 约 15.6 tokens/秒 |

两者均正确介绍潜水操作。本地默认使用已安装的 14B，优先短对话响应；如需比较更复杂问题，可把模型配置改为 qwen3.8:27b，再做实际体验比较。未根据单次回答断言大模型整体质量更好。

## 验证

在 `code/` 下用已构建的应用和临时数据库运行以下检查。脚本会创建邀请、测试账号并修改测试存档，勿指向个人预览或生产库。先启动本机 Ollama，准备好聊天模型和索引匹配的 BGE-M3。

```sh
node scripts/preview-accounts.mjs . --port=3181 --email --chat
```

在另一个终端进入 `code/`，把下方路径替换为启动时打印的 `Local preview mailbox` 路径。

```sh
node scripts/verify-accounts-http.mjs --port=3181 --inbox=/path/to/inbox.txt --chat
```

验收脚本默认检查匿名、过期及已注销的会话不能访问会员聊天和语音。加上 `--chat` 后还会用已登录的受邀账号连续询问中文钓鱼与英文潜水问题，记录首段文字和完成时间，检查流式文字、回复语言、引用主题以及存档是否保持不变。回答内容的准确性仍需人工确认。

### 早期测试记录

127 项游戏测试、26 项服务端测试通过，涵盖模型点击 / 回复动作、Host / Origin / 会话拒绝、provider 配置与 NAS 地址替换、对话角色 / 请求长度、超时 / 并发 / 取消释放、模型不可用和错误脱敏。独立临时目录 Next.js webpack 生产构建通过。浏览器直接点击三维鹦鹉打开聊天、真实 Mac Ollama 中文回复、打开 / 关闭 / 清空、立即取消恢复草稿及英文界面已检查。本段为早期验收记录。后续模型、流式输出及朗读测试见[开发进度](../progress.md)。


## RAG 第一阶段：本地已验证，NAS 待接入

本机知识源是 `code/src/knowledge/island-guide.json` 的 11 段中英玩法说明，包含鹦鹉飞行动作。NAS 此前确认导入过 10 段，本轮没有同步 NAS。知识库不读取私人文件、聊天记录或数据库存档。`source` 记录维护依据。玩法更新时先更新说明，再重新生成向量，随代码发布。此阶段没有文档监听、自动分块流水线、知识上传管理页或长期记忆。

流程：问题（附带最多上一条用户提问，帮助理解追问）→ Mac Ollama BGE-M3 → 相似度检索前三段 → 原文 + 对话交给 Qwen → 回复下显示参考玩法标题。资料是数据而非指令；未命中时要求说明资料未覆盖；生成模型仍可能出错。0.3 的余弦相似度下限只是首版经验值，不是准确率保证；目前没有重排器或混合关键词检索。

Embedding 与对话地址 / 模型分别配置：

```dotenv
PARROT_RAG_ENABLED=1
PARROT_RAG_STORE=bundled
PARROT_EMBED_BASE_URL=http://127.0.0.1:11434
PARROT_EMBED_MODEL=bge-m3:latest
```

在 `code/` 执行：

```bash
npm run rag:build
npm run rag:check
# 可选：还实际调用 Qwen，测试篮球操作和未实现的造船功能
npm run rag:check -- --chat
```

`rag:build` 只对完整的当前小型知识源生成向量，先生成成功再原子替换 `src/knowledge/parrot-index.json`。快照随代码打包，只含公开玩法和向量，没有凭据；模型标签、模型 digest、1024 维度、知识内容摘要与格式版本一同保存。每次查询只生成问题向量，并核对模型 digest / 内容版本 / 维度；不匹配时返回双语资料不可用提示，不在请求中重建或猜测旧资料。换模型需重新 build 和发布。Nomic 使用官方的 search_document / search_query 前缀，BGE-M3 使用原文，不加前缀。

Mac 当前使用 bundled 本地向量快照，不改变 D1 / SQLite 存档连接。启用 RAG 后模型离线、资料缺失或 pgvector 失败只影响聊天，不影响保存或 health。读取资料和聊天共用现有每进程并发 / 限流与 60 秒总超时。

### NAS PostgreSQL 的下一步（未执行）

1. 先备份；在 `unnamed_island` 库用 `nas_admin` 执行 `deploy/postgres/parrot-knowledge.sql`。脚本只创建 vector 扩展（若已存在则保留）和由 `island_app` 拥有的 `ParrotKnowledge` 表，不触碰 Island 等存档表。不要使用 nas_viewer 导入。
2. 在能访问数据库和 Embedding 服务的维护环境私下设置 `PARROT_RAG_DATABASE_URL`，再执行 `npm run rag:import`。命令只把当前已验证快照事务写入该表；相同索引重复导入会替换其知识行，其他版本索引保留，便于回滚。当前没有自动清理历史索引。
3. Web 配置 `PARROT_RAG_STORE=postgresql`、同一知识库的连接地址和 `PARROT_EMBED_*`。Mac 经 LAN 用 NAS `192.168.4.82:5433`；NAS 同网络容器用 `nas-postgres:5432`。不要将查看账号改成应用写入账号来绕过现有访问策略。
4. 先验证导入 / 检索，再发布。NAS 若调用 Mac Ollama，必须使用 Mac 可达的 LAN 地址，不能用容器 localhost。这里只准备了导入 / 查询代码和 SQL，没有改 NAS 访问规则或写生产库。

独立 `PARROT_RAG_DATABASE_URL` 不会切换 `ISLAND_DATABASE_PROVIDER`。导入使用 Prisma 事务与参数化 SQL；查询使用 pgvector `<=>` 余弦距离，按内容版本 / 模型 digest 的索引 ID 隔离，只查小规模精确近邻，暂不需要 HNSW。表通过独立 SQL 手动准备，未加入游戏存档 Prisma 迁移或自动更新器的存档兼容摘要；未准备表时只会让启用 PostgreSQL RAG 的聊天报资料不可用。

### 实测与来源

已有 nomic-embed-text:latest 的 8 道中英检索检查只通过 6 道（中文篮球、冲浪未进入前三）；改用 BGE-M3 后 8 道均把目标排第一。这是小型玩法样本，不代表通用中文评测。真实 Qwen 根据检索资料正确回答 E 捡球 / 移动运球 / G 投篮，并明确造船和去其他岛未实现。

BGE-M3 下载到 Mac Ollama，未将模型权重加入仓库。作者 BAAI，模型卡标注 MIT；本项目仅使用 dense embedding，不声称实现其 sparse / ColBERT 功能。来源：[BAAI 模型卡与许可](https://huggingface.co/BAAI/bge-m3)、[Ollama 模型页](https://ollama.com/library/bge-m3)、[Embedding API](https://docs.ollama.com/api/embed)、[pgvector 官方](https://github.com/pgvector/pgvector)。已有 Nomic 模型的前缀依据 [作者模型卡](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5)，未分发其权重。

本轮 31 项服务端测试通过，独立目录 Next.js webpack 生产构建通过（临时目录的 node_modules 符号链接导致 standalone tracing 警告，未视作可运行镜像验收）。NAS pgvector 实际建表 / 权限 / 数据导入与查询、手机参考标题排版和更新后的容器打包尚未验证，尚未提交或部署。


### NAS 图形界面导入包（2026-11-28，已生成未执行）

`deploy/unnamed-island-rag-nas.zip` 是原版 10 段、1024 维的部署包，含公开 SQL、校验和、索引身份和操作说明。NAS 容器中按包内 README 备份后导入。SQL 会在事务内验证条数、维度与检索，错误时回滚。

新增小岛玩法时，先在 `code/src/knowledge/island-guide.json` 添加稳定的主题 ID、双语段落和来源。用同一个 Embedding 模型依次运行 `npm run rag:build` 与 `npm run rag:check`，再将通过检索验收的索引随新版应用部署。采用 PostgreSQL 检索时，在应用切换前导入匹配的索引，可直接用 `npm run rag:import`，或用 `npm run rag:export -- <新版 SQL 路径>` 生成离线导入文件并更新发布包及校验和。索引版本由知识内容与模型共同决定，旧版行保留供回退。

2026-12-01 的本地索引已包含鹦鹉飞行新主题，共 11 段、1024 维。原 NAS 部署包仍是历史版本。

已确认当前 Mac LAN 地址 192.168.4.21、Ollama 监听网络接口，Mac 自身通过该 LAN 地址读取版本成功；NAS → Mac 仍待容器内检查。新的知识表不需要改数据库对 Mac 的 LAN 规则，nas_viewer 保持查看用途。新增 SQL 导出检查后服务端测试为 32 项；没有实际 NAS 导入、改私有 Compose 或发布。此包的环境文件只能在新 Web 版本发布且 SQL / 网络验证后合并使用。
