# 无名岛 / Unnamed Island

更新：2026-11-15。Next.js App Router + JavaScript + Three.js；数据库默认采用 Prisma + Cloudflare D1，新增可选 Node PostgreSQL 模式供后续 NAS 部署；存档未迁移。

## 本机邀请预览

### 登录后直接回到自己的 1 号岛

[个人入口](http://127.0.0.1:3109/)和旧书签 `/?view=lagoon` 都直接进入自己的 01 岛。管理员、高级用户和普通用户沿用原账号的岛名、最近的主岛安全位置、资源、建筑、鱼获和鱼池。左上角显示个人岛名。电脑点「全景」，手机点「出行 → 全景」，即可前往 02 乐园岛和 03 珊瑚岛。也可以乘小火车、游泳或坐船。乐园积木、观赏鱼缸与旅途进度只在本页有效。

本机 3109 的测试存档与 NAS 正式站分开。[免登录三岛](http://127.0.0.1:3109/demo) 和旧书签 `/demo/lagoon` 从全景开始。即使已登录，试玩仍然使用样板岛，刷新会重置进度。可直达[小火车](http://127.0.0.1:3109/demo?view=train)、[海上度假屋](http://127.0.0.1:3109/demo?view=villa)和[热带鱼缸](http://127.0.0.1:3109/demo?view=tank)。3111 仅提供独立试玩。

### 成员与邀请

在[成员与邀请](http://127.0.0.1:3109/members)登录管理员账号。也可从个人岛的「成员与邀请」进入。选择普通用户或高级用户，点「创建邀请链接」，私下复制给受邀者。链接 7 天内可用一次。受邀者注册后点「刷新列表」，在普通用户旁点「升为高级用户」，核对用户名并确认。两种用户目前都可完整管理自己的小岛，均无管理其他账号的权限。

本机个人预览使用独立测试数据。把 `ISLAND_OWNER_EMAIL` 放在仅本机的 `.env.local` 中。在已有构建且该预览未运行时，从 `code/` 启动：

```sh
node --env-file=.env.local scripts/preview-accounts.mjs . --email --local-owner --port=3109 --chat
```

这里的 `--chat` 会为已登录玩家和 [试玩访客](http://127.0.0.1:3109/demo) 开启鹦鹉文字聊天。中英文共用同一个 Ollama 服务，按页面右上角的语言选择回复。聊天模型和地址取自 `.env.local` 的 `PARROT_LLM_MODEL`、`PARROT_LLM_BASE_URL`，预览的玩法检索使用本机 Ollama 的 `bge-m3:latest` 与随应用打包的索引。省略 `--chat` 会关闭两个语言的聊天。试玩聊天不登录、不存档、不提供朗读。可设 `PARROT_DEMO_CHAT_ENABLED=0` 单独关闭访客聊天。

聊天会边生成边显示。服务端配置 `PARROT_VOICE_ENABLED=1`、`ELEVENLABS_API_KEY` 和 `ELEVENLABS_VOICE_ID` 并重启个人预览后，[鹦鹉朗读](../doc/references/parrot-ai.md#鹦鹉朗读--voice-playback)才可用。管理员和高级用户默认自动朗读新回复，聊天窗口可切换到「仅文字」。普通用户和公开试玩仅提供文字。生成音频会将该条回复发给 ElevenLabs，同页重播复用已有音频。

小岛默认在最近 31 天内最多生成 18,000 个字符的语音。可在 `.env.local` 设置 `PARROT_VOICE_MONTHLY_CHARS`，范围为 1–20,000。设为 0 或填入无效值会关闭新语音。这个预算只统计共用同一数据库的小岛请求，其他应用也用同一个 ElevenLabs 账户时请相应调低。每 24 小时的个人和全站次数限制仍然生效。

选择「获取本机验证码」后，在 [本机收件箱](.wrangler/island-members-local/inbox.txt) 查看对应邮箱的最新六位验证码。每次申请会覆盖上一条，不会发送真实邮件。旧版预览的登录失效后，请重新登录一次。首次读取存档时若登录已过期，页面会自动返回登录页，无需执行 D1 迁移。

只有 `--local-owner` 预览会在 `.wrangler/island-members-local/` 中保留 `session.key` 和独立的 PostgreSQL 数据，正常重启后可继续使用未过期的登录、成员、邀请与测试岛。请勿分享密钥或收件箱，勿通过公网隧道发布。更改邮箱配置不会接管已存在的管理员。常规开发存档、NAS 和下方临时预览都与此目录分开。

个人账号数据库需按顺序应用账号及邀请等级迁移（D1 的 `0004`、`0005`，或 PostgreSQL 的 `20261129000000_personal_accounts`、`20261225000000_invitation_role`）。旧邀请按普通用户处理。正式环境仍须单独配置邮件服务、备份和验证旧岛归属，管理员只能通过受控的 `accounts:owner` 初始化。

### 临时密码预览

已安装依赖并完成 `npm run db:generate` 后，在 `code/` 目录运行 `npm run preview:accounts`。它会构建应用并启动仅本机可访问的 3100 服务。保留终端窗口，按 Ctrl+C 停止。若 3100 已有账号预览运行，直接访问即可。

打开[邀请管理](http://127.0.0.1:3100/members)，使用 [预览脚本](scripts/preview-accounts.mjs) 中的 `owner_preview` 测试账号登录。登录后会回到邀请页。[公开试玩](http://127.0.0.1:3100/demo) 不显示管理入口。预览使用内存数据库，关闭服务会清空测试账号、邀请和预览存档。生成的本机链接仅供同一台电脑测试。

### 试用邮箱验证码登录

在已有生产构建的 `code/` 目录运行 `node scripts/preview-accounts.mjs --email --port=3107`。如未构建，请先执行 `npm run build`。打开[邮箱预览](http://127.0.0.1:3107/login?next=/members)，填写 `owner@example.test`，点击「获取本机验证码」。启动日志的 `Local preview mailbox` 会给出本机收件箱路径，文件仅保留最近一次测试邮件的地址和验证码。预览不发真实邮件。数据库随进程退出清空，收件箱在系统临时目录中。

新账号环境可同时设置 `ISLAND_AUTH_MODE=accounts` 和 `ISLAND_ACCOUNT_LOGIN=email`。另需账号迁移、独立的 `ISLAND_ACCOUNT_SECRET`，初始化岛主时提供 `ISLAND_OWNER_EMAIL`。服务端使用 `RESEND_API_KEY` 和 `RESEND_FROM_EMAIL`。请先确认发件地址可用。已有密码用户的 `@island.invalid` 占位邮箱无法收信，先核对归属并绑定有效邮箱再切换。默认个人账号继续使用密码。

可选的 `RESEND_REPLY_TO` 指定回复地址，填写一个能收信的邮箱。收件人能看到此地址，点击回复时会用它。系统只向登录者发送验证码。留空时不添加回复地址，也不会自动公开管理员邮箱。此设置不会转发直接发给 `RESEND_FROM_EMAIL` 的新邮件。

## 本地运行

在 `code/` 下执行：

```sh
npm install
npm run db:generate
npm run db:migrate
npm run dev
```

打开 http://localhost:3000。本地通过 OpenNext 初始化 Wrangler 的 D1 模拟器，数据持久化在 `code/.wrangler/state/` 的 SQLite 文件中。重启开发服务器不会清空存档；删除该目录会丢失本地数据。无需 PostgreSQL、DATABASE_URL 或 Cloudflare 登录；本地没有配置 remote binding，不会读写生产数据。添加或修改 Next 配置后需要重启 dev。

WASD / 方向键移动，靠近树木或大石头按 E 采集。每处资源提供 3 份，建造小屋需要 6 木材和 3 石料。材料足够后可推荐空地并确认建造。拖动旋转、滚轮缩放，视角面板支持俯视、斜俯视及侧视。海面点击有涟漪和水花，拖动有弹性晃动；四类小鱼与鱼池使用 Quaternius CC0 骨骼模型，小鸟 / 海鸥使用 Mesh2Motion CC0 模型与动画；小鱼可钓获，鲸鱼 / 海豚使用骨骼模型，另有独立海豹和章鱼用于观赏；夜空与太阳另用 AI 生成的油画贴图。

岛名、材料、已采集资源状态、角色位置、建筑、分类鱼篓和鱼池会自动保存（变化后约 1 秒检查一次）；刷新从数据库恢复。界面“管理岛屿”可以修改名字、木材、石料及建筑位置，添加或移除小屋，保存前校验岸线、资源与建筑占地。管理界面修改不会扣建造配方材料；正常游戏建造仍会扣材料。海洋生物的路线 / 位置和水花不存档，语言偏好独立保存在 localStorage。

断开数据库时显示错误，可主动选择离线试玩；离线进度不会保存。写入失败有提示和重试，多标签页旧版本保存会报冲突，需要先保留修改再刷新，不会静默覆盖新存档。

## 操作速查

| 操作 | 方式 |
| --- | --- |
| 移动 / 采集 | WASD / 方向键；靠近资源按 E |
| 潜水 | 西南岸装备点按 E；自动环游 / 自由游动切换，空格上浮、C 下潜，E / Escape 返回岸上；跟随镜头可拖动环视 |
| 跳跃 | 空格；落地后可再次起跳，按住不会连跳；建造 / 等待鱼上钩时禁用 |
| 建造 / 取消 | 材料够后点放置小屋、推荐空地、确认；Esc 取消 |
| 钓鱼 | 靠岸按 F，点击海面或附近鱼群按钮；F / Esc 收竿退出 |
| 镜头 | 拖动、滚轮及视角按钮；建造时右键拖动 |
| 切换角色 | 从菜单或「选个角色去探险」快讯预览男孩和女孩，确认后当场切换。角色外观记在当前浏览器，试玩与各个人账号分开。不影响位置、动作和游戏存档。 |
| 小岛快讯 | 未读快讯每 6.5 秒轮换，点页码切换，点标题体验，点 × 收起全部。可从菜单回看。试玩与个人岛分开记录在当前浏览器。发布新快讯时在 `src/game/islandNews.js` 加入独立 ID，文案在 `messages.js` 的中英 `news` 中维护，新的操作在 `IslandGame.js` 中接入。 |
| 新年烟花 | 夜间在海上自动燃放。点「小岛快讯 → 午夜烟花」可直接跳到午夜。也可打开「视角控制 → 新年烟花」或 `/demo?fireworks=1` 看午夜场，切换圣诞树近景或返回全岛。开启减少动态效果时显示静态烟花。 |
| 昼夜 / 声音 | 时间面板选择速度及预览；管理按钮下方开启环境声 |
| 编辑 / 语言 | 管理岛屿；右上角中文 / EN |

如果键盘没有响应，先点击游戏画面恢复焦点。

### 手机触控

个人岛和 `/demo` 使用相同的触控布局。试玩进度只在当前页面有效，刷新会重置。

- 拖动左下摇杆移动，轻推慢走，松手停下。右下可以跳跃。靠近树、石头或海边漂流物时，点金色按钮采集或打捞。
- 凑齐 6 木材和 3 石料后点左上「建屋」。可以用推荐位置，也可以点岛面预览新位置，最后点「确认建造」。
- 点「钓鱼」后走近岸边，点近处海面选位置，或点「抛竿」瞄准附近鱼群。点「收竿」退出。
- 靠近篮球可捡球和投篮。去东岸冲浪板处冲浪，或去西南岸装备点潜水。潜水时可上浮、下潜、切换自动或自由游动，点「回岸」结束水上活动。
- 单指拖动画面环视，双指缩放。右上圆形按钮切换跟随和全岛视角。「菜单」里可切换语言、调时间、管理鱼池或回到安全空地。

## 保存内容

| 内容 | 保存位置 / 刷新行为 |
| --- | --- |
| 岛名、木石、资源点剩余量、玩家 XZ、建筑、鱼篓、鱼池 | D1；自动保存后刷新恢复 |
| 语言偏好 | 浏览器 localStorage；尽可能保留 |
| 昼夜速度、预览时间、声音开关 | 会话状态；刷新回到现实时间、静音 |
| 鱼群 / 鸟类位置、浮标、水花、风浪形变 | 不保存 |

## 默认 D1 模式的对应关系

| 内容 | 本地 | 未来生产 |
| --- | --- | --- |
| 数据库 | Wrangler 模拟的 D1，底层 SQLite | Cloudflare D1 |
| Prisma | PrismaD1 + DB binding | PrismaD1 + DB binding |
| 数据位置 | .wrangler/state | Cloudflare 管理的独立数据库 |
| 迁移 | npm run db:migrate（--local） | npm run db:deploy（--remote） |

已应用的本地迁移：`migrations/0001_island_persistence.sql` 建立基础表，`migrations/0002_fishing_catches.sql` 增量增加鱼篓，`migrations/0003_seaside_pond.sql` 增加鱼池。扩岛、昼夜和自然景观不需要新的数据库字段。

Prisma schema 在 `prisma/schema.prisma`；D1 SQL 迁移在 `migrations/`，由 Wrangler 跟踪。不要用 prisma migrate dev / deploy 或 db push 操作 D1。后续改表时，用 Prisma migrate diff 对比上一个 schema 与新 schema 生成 SQL，再审查并保存为新的顺序编号迁移；不要改写已应用的迁移。

数据库只在服务端访问。`src/lib/prisma.js` 每次请求按 DB binding 创建客户端，不跨请求缓存绑定。Island 用 JSON 保存建筑、资源点状态和分类鱼篓，与材料数量一起在单条带 revision 条件的 UPDATE 中保存，避免依赖 D1 不支持的 Prisma 交互式事务。User / GameSave 仍是未来认证的模型草案。

## PostgreSQL / NAS 准备状态

默认 Mac 开发和原 D1 存档保持不变。设置 `ISLAND_DATABASE_PROVIDER=postgresql` 和服务端 `DATABASE_URL` 后使用独立 PostgreSQL 客户端、每进程最多 5 个连接。只填写 URL 不会自动切换；切换模式不导入数据。`npm run db:generate` / `db:validate` 同时处理两份 schema。

PostgreSQL 的建表文件在 `prisma/postgresql/migrations/`；未来核对目标后用 `npm run db:pg:status` / `db:pg:deploy`。已在 CI 临时 PostgreSQL 17.12 通过迁移、读写 / 冲突 / 重启检查，尚未操作 NAS 应用库或导入现有岛屿；API 仍限定 localhost，Access / Origin / 镜像及逻辑存档迁移尚待完成，不能直接开放公网。首版按自己 / 家人共用一座岛实施，User / GameSave 仍是未接入的模型。

详见 [PostgreSQL 适配说明](../doc/postgresql-app-adapter.md)、[独立容器与镜像发布](../doc/nas-island-container.md) 和 [NAS 计划](../doc/unnamed-island-nas-plan.md)。原 `wrangler.jsonc` / OpenNext 仍保留 D1 开发与预览能力，真实生产 D1 未创建；NAS 是当前选定的发布方向。不要复用其他项目的库、账号或存档。

Docker 构建上下文为 code/，Dockerfile 的 web / tools 分别对应应用和显式迁移维护镜像。`ISLAND_STANDALONE=1` 启用 standalone；普通 D1 开发不启用。`/api/health` 只读查询 Island 表，数据库不可用或未建表返回 503，不初始化岛屿。现有 localhost API 限制保留，当前 Compose 没有公开端口或 Tunnel，不能直接作为公开上线配置。

## 现有存档导出

`npm run save:export` 使用只读 SQLite backup API 导出当前 D1 岛屿到被 Git / Docker 排除的 transfers/。完整 SQLite 副本保留本机，JSON / SQL 导入包含 checksum、事务和目标非空拒绝保护，不需要升级 NAS 镜像。步骤见 [Mac → NAS 存档迁移](../doc/island-save-migration.md)。

## 局域网访问

可显式设置 `APP_ORIGIN=http://192.168.4.82:3080`，再将 NAS 该 IP 的 3080 映射到容器 3000；默认未设置仍仅 localhost。写入需精确匹配 Origin，伪造 forwarded 头不放行。先迁移旧存档，再启用浏览器入口，具体版本和操作见 [局域网说明](../doc/nas-lan-access.md)。

## 猫狗素材署名

猫狗采用 Mesh2Motion 的绘制纹理和骨骼动画。猫为 Carrot / David Revoy（CC BY，原角色 Pepper&Carrot），狗及动画为 Mesh2Motion / Scott Petrovic（CC0）。具体来源、改动和许可链接见 [游戏附带 NOTICE](public/models/mesh2motion-pets/NOTICE.txt) 与 [素材记录](../doc/references/pet-models.md)。程序造型保留为加载失败回退。
