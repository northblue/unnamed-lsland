> 2027-01-02 NAS 已上线[极光三岛 e940dae](releases/e940dae.json)，沿用邀请制账号和一号岛存档。回退到单岛版 [v1.0.0](https://github.com/northblue/unnamed-lsland/releases/tag/v1.0.0) 时请用[旧版镜像清单](releases/aa53b13.json)和[恢复步骤](../../doc/nas-auto-update.md#v100)。`main` 应用源码推送通过验收后会自动发布，实验在 `experiment/next` 分支进行。

> 下方模板及同目录 `release.json` 保留旧版部署和存档迁移验证所需的配置。请勿用这些模板覆盖现有正式站的账号、网络和环境配置。

# Unnamed Island NAS container templates

操作步骤与验证状态见 [小岛独立容器与镜像发布](../../doc/nas-island-container.md)。

- compose.ugreen.yaml：独立 Web 项目，外接既有数据库网络；已固定发布镜像摘要，只需在 NAS 私下填写 DATABASE_URL。
- compose.tools.ugreen.yaml：可选维护项目，默认只看迁移 status 并退出；deploy 必须单独选择。

Web / tools 镜像已发布并核对匿名拉取、摘要和 linux/amd64，版本见 release.json；NAS 公网前端已自动更新，具体版本与验证边界见 release.json / progress.md。基础模板没有端口映射，未设置 APP_ORIGIN 时仍仅 localhost。新增 compose.lan.ugreen.yaml 为 192.168.4.82:3080 局域网版本；先导入旧岛，再更新现有 Web 项目，保留已填写的 DATABASE_URL。局域网家庭共享模式不含独立登录，不配置 Tunnel / 公网入口。详见局域网说明。

局域网操作见 [nas-lan-access.md](../../doc/nas-lan-access.md)；旧版摘要保留在 releases/，不要在已有岛屿时重复导入迁移包。
