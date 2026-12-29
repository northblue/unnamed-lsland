# 无名岛 / Unnamed Island

更新于 2026-12-29。包名 `unnamed-island`，应用在 `../code/`。Next.js App Router + JavaScript + Three.js，数据库采用 Prisma。

## 文档导航

| 文档 | 用途 |
| --- | --- |
| [运行说明](../code/README.md) | 新环境启动、操作、数据库迁移与代码入口 |
| [共享 PostgreSQL 图形界面部署](../deploy/postgres/README.md) | UGREEN Compose、独立项目库 / 账号、备份与验证状态 |
| [独立 NAS PostgreSQL 项目文档](../../nas-postgres/doc/README.md) | 共享数据库的部署、存储、安全、备份恢复与脚本；位于相邻独立项目 |
| [小岛 PostgreSQL 适配](postgresql-app-adapter.md) | 双数据库模式、基线迁移与当前验证边界 |
| [自动发布与 NAS 更新](nas-auto-update.md) | 推送触发构建、已验证镜像频道、定时更新和失败回退 |
| [共享密码与 Tunnel](nas-public-access.md) | 固定密码、会话、NAS 更新与公网域名启用顺序 |
| [局域网访问](nas-lan-access.md) | NAS IP、3080 端口、APP_ORIGIN 与迁移后启用顺序 |
| [Mac → NAS 存档迁移](island-save-migration.md) | 只读导出、完整本地备份、拒绝覆盖的 SQL 导入与核对 |
| [小岛独立容器与镜像发布](nas-island-container.md) | Dockerfile、GHCR 手动发布、绿联独立项目与未验证步骤 |
| [无名岛 NAS 首次部署计划](unnamed-island-nas-plan.md) | 当前代码差距、现有存档迁移、Compose / Tunnel 分阶段落地 |
| [NAS 发布规范建议稿](nas-deployment-standard.md) | Mac → CI 镜像 → UGREEN Compose / Tunnel，应用与模型服务分开；尚未落地 |
| [用户与权限方案](users-and-permissions-plan.md) | 邀请制个人岛、公开临时试玩、访客 AI 额度与旧存档迁移；账号与 `/demo` 已完成本地隔离预览，生产迁移与访客 AI 待实现 |
| [当前规划](development-plan.md) | 已确认方案、玩法数值、模块边界和后续范围 |
| [长期路线图](world-roadmap.md) | 从可生活的小岛到共同探索的星球，含世界引擎与地理研究 |
| [开发进度](progress.md) | 当前完成度、验证证据、限制和阶段历史 |
| [三种海浪对比](references/water-trial.md) | WateryJS、AnyWater、Swash 在同一海岸的实测数据与本机复现 |
| [物理与伙伴动作](references/physics-rapier.md) | Rapier 胶囊碰撞、动作稳定、学习入口与阶段边界 |
| [海底漫游](references/island-diving.md) | 岸边装备点、自动环游 / 自由游动、深度与水下跟随镜头 |
| [环岛冲浪](references/island-surfing.md) | 扩大海面、立体翻卷浪 / 青绿海水、取板点与冲浪控制 / 保存边界 |
| [灯塔高地与伙伴花园](references/landmarks-pets.md) | 岩石灯塔、半场球场、大向日葵和自主玩耍的猫狗 |
| [球形天空与轻云岸浪](references/sky-volume.md) | 透明穹顶、云 / 鸟出入边界及沙滩薄浪 |
| [细致星光与星座](references/constellations.md) | 星座轮廓、双语名称、响应式布局与验证截图 |
| [细星空与人物升级](references/fine-stars-explorer.md) | 夜空 v2、星光 / 星芒、精细人物与提示词记录 |
| [热带海岸与倒影升级](references/marine-tropical-upgrade.md) | 倒影、鲸跃、海豹、灯塔光束、海螺 / 螃蟹及椰子树 |
| [鹦鹉 AI 聊天](references/parrot-ai.md) | Mac / NAS Ollama 配置、独立模型适配层和验证边界 |
| [绯红金刚鹦鹉](references/scarlet-macaw.md) | 分层羽毛、弯喙 / 脚爪、栖枝动作与近景入口 |
| [动物模型与许可](references/animal-models.md) | 鱼与鸟类来源、CC0 许可、转换和验证 |
| [美术参考与截图](references/README.md) | 用户参考图、程序生成截图和素材来源说明 |
| [历史交接](driftwood-island-handoff.md) | 早期讨论背景，过时建议不作为当前指令 |

## 当前可玩内容

| 系统 | 已实现 |
| --- | --- |
| 探索与建造 | 扩大的沙滩 / 草地 / 草坡 / 高地 / 山丘 / 沙丘，层叠岩坡与石阶，Rapier 人物 / 猫狗 / 建筑碰撞、受困自动检测 / 回到安全空地，木石采集 / 漂流物收集，小屋预览与推荐空地 |
| 潜水 | 西南岸装备点取面镜 / 气瓶，自动环游或自由游动，上浮 / 下潜，近景跟随自由环视与安全回岸；不消耗氧气 |
| 冲浪 | 东岸木架取板，同浪浪壁滑行、近景跟随 / 全岛视角切换，W/S 加减速、A/D 调整离岸距离、E 回岸；绕圈 / 航道为会话状态 |
| 钓鱼 | 岸边抛竿，从浮标附近实际游过的小鱼中随机钓获，分类鱼篓、24 条容量海边观赏鱼池；四类海鱼及鱼池使用骨骼动画模型，双语近距离观察页 |
| 昼夜 | 现实 24 小时或 60 / 24 / 12 分钟一天，时间预览、油画太阳 / 月亮，细星点与 ✨ 星芒闪烁、仙后座 / 猎户座 / 南十字座 |
| AI 鹦鹉（本地） | 逐段文字聊天、RAG 玩法检索、[鹦鹉朗读](references/parrot-ai.md#鹦鹉朗读--voice-playback)（管理员和高级用户可切换自动朗读或仅文字，普通用户点按朗读）；已连接 Mac Ollama 14B，可配置 NAS Ollama，聊天只保留在当前页面 |
| 海岸生态 | 扩大至半径 50 的海域、29 片珊瑚 / 水草花园、透明海水、风浪 / 岸浪、果冻晃动 / 水花，开放路线鱼群与大型海洋访客，带羽翼骨骼的小鸟 / 海鸥拍翼、滑翔与停栖，细化灯塔光束、鲸鱼喷水 / 偶尔跃水、章鱼 / 海马 / 斑点魟鱼、海豚 / 海豹巡游、沙滩海螺 / 螃蟹、细致绯红金刚鹦鹉（西岸栖枝 / 近景预览） |
| 树木与声音 | 资源树逐步再生，精细椰子树 / 阔叶树 / 伞状树冠混排、分层风摆、雾状轻云与球形天空边界，可选合成海风 / 浪声 / 鸟鸣，默认静音 |
| 岛上景点与伙伴 | 层叠灯塔高地、石阶 / 木平台 / 守塔小屋，可捡球 / 运球 / 投篮的半场球场、低于树冠的向日葵（白天追日 / 夜晚垂头），带纹理和骨骼动画的 3 猫 / 3 狗自主玩耍；景点镜头快捷按钮 |
| 存档与管理 | 本地 D1 自动保存岛名、材料、资源点、玩家位置、建筑、鱼篓和鱼池；管理面板可改岛名、材料与建筑 |
| 界面 | 中文 / English，镜头旋转、缩放、俯视 / 斜俯视 / 侧视，窄屏面板折叠、专注小岛一键隐藏 / 恢复菜单 |

本地当前仍采用 Wrangler 模拟 D1（底层 SQLite）；NAS 使用共享 PostgreSQL，各项目独立库 / 账号。NAS 基线迁移和 Mac 旧岛导入 / 校验已成功，局域网首页、health、存档接口均实际返回 200，仍共用当前岛屿。共享密码入口已实现并通过 CI 临时 PostgreSQL / 登录 / 重启验收，认证镜像已由用户在 NAS 启用，公网经 Tunnel 的未登录跳转已实测；main 自动发布与 NAS 更新器已通过 CI，用户已确认 NAS 更新器运行，日志重复显示当前版本 UP TO DATE；不等同于个人账号系统。离线试玩不保存；昼夜速度、预览和声音开关是会话设置，语言偏好单独保存在浏览器。

桌面保留键鼠操作。窄屏和以触控为主的设备使用摇杆、活动按钮与折叠菜单，见[手机触控](../code/README.md#手机触控)。实机兼容性和性能待验证。测试与 NAS 发布状态见[开发进度](progress.md)。

## 协作方式

保持小步可玩，规则与 Three.js 外观分离，数据库只在服务端访问。新文案集中维护中文与英文，新增外部素材核对许可。每轮记录已实现、已验证与未验证项；后续建议不自动视为已批准需求。
