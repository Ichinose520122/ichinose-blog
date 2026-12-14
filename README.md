# 林檎手记 · 博客管理系统

站点由 Node.js 24 提供服务，使用 SQLite 保存数据。安装包包含前台、管理后台、Markdown 解析器、图标及插画。运行时无需安装 npm 包。使用网站根路径部署。

## Docker 镜像

[GitHub Actions](https://github.com/Ichinose520122/ichinose-blog/actions/workflows/docker.yml) 在主分支推送、版本标签推送和手动触发时进行测试、构建与容器启动检查。拉取请求仅执行验证。镜像面向 Linux AMD64，发布到 [GitHub Container Registry](https://github.com/Ichinose520122/ichinose-blog/pkgs/container/ichinose-blog)。

| 镜像标签 | 用途 |
| --- | --- |
| `latest` | 主分支最新通过验证的构建 |
| `sha-xxxxxxx` | 固定到提交哈希的前七位 |
| `v1.0.0` 等 | 与推送的 Git 版本标签对应 |

默认使用 `ghcr.io/ichinose520122/ichinose-blog:latest`。可在 `.env` 中设置 `BLOG_IMAGE` 指定完整镜像地址和标签。私有包需要使用具有读取权限的账号登录 GHCR。更新时在项目目录执行 `docker compose pull blog` 和 `docker compose up -d`。工作流只发布应用镜像，日常发布文章无需触发构建。

## Windows 本地使用

1. 解压完整压缩包，进入项目目录。运行 [start.cmd](start.cmd)，保持窗口开启。若提示缺少环境，请安装 Node.js 24。
2. 浏览器打开 [管理后台](http://127.0.0.1:4317/admin/)。首次使用时自行设置至少 12 个字符的密码。首次设置只在本机模式下提供，不设默认密码。使用可信的个人电脑进行初始化。
3. 点击右上角“查看网站”打开[前台](http://127.0.0.1:4317/)。本机模式只监听 127.0.0.1。地址中的主机名需保持一致。
4. 停止服务时在命令窗口按 Ctrl+C。下次运行同一个目录中的启动脚本即可读取之前的数据。更换代码目录前请备份，避免在空目录中误建第二套站点。

也可从项目目录直接运行以下命令。

```sh
node server.mjs
```

## 内容编辑

- **写文章**　输入标题与 Markdown 正文。在工具栏插入小标题、引用、链接、代码块或图片。正文下方显示预览，点击“预览”可暂时收起输入框。文章地址自动生成，可修改为唯一的小写英文、数字与短横线组合。修改已发布文章地址会使原链接失效。
- **暂存与草稿**　停止输入约 0.8 秒后，编辑器会将未提交的内容单独暂存在服务器。看到“已暂存”后，可以从概览或文章管理继续。编辑已发布文章时，暂存不会更改公开版本。点击“转为草稿”会将文章下线。没有保存到服务器的内容在关闭窗口时可能丢失。
- **定时发布**　使用北京时间。选择未来时间并点击“定时发布”。时间到达后，新的前台访问会显示文章。已打开的页面需要刷新。给已公开文章重新设定未来时间，会使其在到期前下线。
- **分类与标签**　在文章编辑页输入新分类和逗号分隔的标签。在“分类与标签”可批量改名或移除。删除文章先移入回收站，可还原为草稿。永久删除会同时删除关联留言。
- **图片库**　支持 PNG、JPEG、WebP、GIF，单张不超过 12 MB。可批量上传，或在正文编辑区粘贴、拖入图片。原文件会写入数据库，不自动压缩或移除元数据。图片地址可公开访问，包括尚未发布的草稿所用图片，请勿上传隐私文件。
- **项目管理**　可设置访问地址、源码地址、图标、分组及首页精选状态。使用上下箭头调整顺序。隐藏项目后，项目列表、文章下方的项目入口和项目搜索结果会同步更新。
- **留言管理**　默认关闭。先在“站点资料”启用全站留言，并为目标文章打开“允许留言”。访客提交的内容通过审核后才会显示。可撤回或删除留言。
- **站点资料与外观**　可调整站名、作者、寄语、公告、页脚、关于页、图标、背景图、配色、字体、栏目标题、展示数量及控件。访客本人选择的明暗模式优先于站点默认主题。导航与友链可添加、排序、删除。链接支持完整 HTTP(S) 地址或以 / 开头的站内路径。
- **统计**　统计前台页面请求次数，不统计已登录管理员的访问。刷新和爬虫访问可能增加计数，不代表独立访客人数。

## 数据与恢复

默认目录为项目内的 `data/`，也可用环境变量 `DATA_DIR` 指定。首次启动用 [content.mjs](content.mjs) 初始化 9 个项目和 3 篇可见示例文章。后续内容以数据库为准。上线前可在后台将示例转为草稿。

本系统面向单管理员个人博客。请尽量在一个窗口集中编辑。保存正式内容时会核对版本，出现冲突时请先复制修改内容再刷新。暂存按文章保留最近一份。单篇正文最多 30 万字符，全部文章、项目和设置的序列化数据合计小于 790 万字节，上传图片单独存储。登录有效期为 12 小时，重启服务后需要重新登录。

默认每天在服务器本地生成一次完整备份，保留最近 7 个日期的文件。在“数据与安全”可关闭自动备份或下载当前快照。手动下载会更新当天备份。数据库包含图片和管理员密码哈希，请将备份保存在受信任的位置，并定期另存到服务器之外。磁盘空间需预留多份数据库的容量。

只使用自己信任的本系统备份文件。以下命令检查备份并恢复到一个尚不存在的新目录，不覆盖现有数据库。

```sh
node restore.mjs ringo-2026-12-14.sqlite data-restored
```

将文件名替换成实际下载的备份名。停止原服务，妥善保留原数据目录，然后将恢复后的目录改名为 `data` 或配置 `DATA_DIR` 指向该目录并重启。恢复后使用备份时的密码。不要将新数据库和旧的 WAL 日志混用。

## 登录保护

单管理员模式保留每个来源每分钟 12 次登录请求的入口限制。登录和修改密码时的原密码校验还共享以下保护。

- 同一来源在 15 分钟内累计 5 次验证失败，暂停该来源验证 15 分钟。验证成功会清除该来源的失败记录。
- 所有来源在 15 分钟内累计 12 次失败时，账号进入 5 秒冷却。继续失败会延长间隔，最长 60 秒。冷却期间的请求不会延长冷却。
- 触发限制时返回 HTTP 429 和 `Retry-After`。失败时间和来源摘要写入 SQLite，重启后仍生效，定期清理过期记录。单进程同时只执行一次管理密码校验。设计面向单实例。
- 应用默认使用连接来源地址。随附的双容器配置仅通过 Caddy 对外提供服务，由 Caddy 覆盖 `X-Real-IP`，应用容器启用 `TRUST_PROXY=1`。自行部署时，仅在应用端口只允许可信代理访问且代理覆盖该请求头时启用。部署在 CDN 后方还需配置可信代理链，避免多个访客共享同一来源配额。

## VPS 部署

两份配置任选其一。两个项目同机时，推荐由博客统一管理两个域名的 HTTPS 和证书。

| 文件 | 服务 | 入口 |
| --- | --- | --- |
| [compose.yaml](compose.yaml)（默认） | 博客和 Caddy | TCP 80、443 和 UDP 443。博客走私有网络，Caddy 通过 `ichinose-roco` 访问可选图库 |
| [compose.app.yaml](compose.app.yaml) | 仅博客 | 由已有代理通过 `ichinose-blog:4317` 访问，不发布主机端口 |

### 博客统一代理

1. 将两个域名解析到同一台服务器。使用 `main` 分支的 `compose.yaml`、[Caddyfile](Caddyfile) 和 [.env.example](.env.example)。在博客目录执行以下命令。外部网络只需创建一次，即使暂时只提供博客也需创建。

```sh
docker network inspect ichinose-roco >/dev/null 2>&1 || docker network create ichinose-roco
cp -n .env.example .env
chmod 600 .env
```

2. 编辑博客自己的 `.env`。域名不带协议或路径。`DOMAIN` 填博客主页域名，`ROCO_DOMAIN` 填不同的图库域名，留空则仅启用博客。首次启动前用密码管理器生成至少 24 位的独立随机密码，填入 `ADMIN_PASSWORD`。不要复用图库的密码或提交 `.env`。

```dotenv
DOMAIN=example.com
ROCO_DOMAIN=roco.example.com
ROCO_MAX_REQUEST_SIZE=32MB
```

3. 双站部署时，图库使用 [roco-world 默认配置](https://github.com/Ichinose520122/roco-world/blob/main/compose.yaml)，通过网络别名 `roco-world:3000` 访问。已有图库占用 80/443 时，先按下方迁移步骤操作。新装时先在图库目录配置独立的 `.env` 并执行 `docker compose up -d --no-build --wait app`，再在博客目录执行以下命令。将示例域名换成实际值，仅启用博客时跳过图库相关步骤。

```sh
docker compose config --quiet
docker compose pull
docker compose run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
docker compose up -d
docker compose logs --tail=80 blog caddy
curl -fsS https://example.com/healthz
curl -fsS https://roco.example.com/healthz
```

4. 访问博客的 `/admin/`，登录后修改管理员密码。首次初始化成功后可清空 `.env` 内的 `ADMIN_PASSWORD` 并执行 `docker compose up -d --force-recreate blog`。此变量只在空数据库上设置初始密码。

博客使用独立的 `blog_data` 卷，不会自动导入 Windows 本地数据库。迁移时使用备份文件，在停止博客容器后向空数据卷恢复。更新域名或替换 Caddyfile 后，在博客目录验证配置并执行 `docker compose up -d --no-deps --force-recreate caddy`。更新图库应用无需重启 Caddy。

### 从图库自带的 Caddy 迁移

先备份图库，保留原目录、项目名、数据卷和 `.env`。如图库已设置 `COMPOSE_FILE=compose.caddy.yaml`，请先移除该行。将图库原来的 `DOMAIN` 和 `MAX_REQUEST_SIZE` 分别填入博客的 `ROCO_DOMAIN` 和 `ROCO_MAX_REQUEST_SIZE`。先创建上述网络，拉取两边镜像，在博客目录运行上述配置验证命令和 `docker compose up -d blog`。以下命令假定两个仓库为同级目录，图库使用默认数据卷，且两边已更新到新版配置。若有额外图片卷，继续叠加原来的图片卷配置。

```sh
cd ../roco-world
docker compose -f compose.caddy.yaml stop caddy
docker compose up -d --no-build --wait app
cd ../ichinose-blog
docker compose up -d caddy
curl -fsS https://example.com/healthz
curl -fsS https://roco.example.com/healthz
```

切换期间会有短暂停机。博客的 Caddy 会使用自己的证书卷为图库申请证书。验证成功后，在图库目录执行 `docker compose -f compose.caddy.yaml rm -f caddy` 清理已停止的旧代理容器，保留原证书卷。若切换失败，在博客目录执行 `docker compose stop caddy` 释放端口，再到图库目录执行 `docker compose -f compose.caddy.yaml up -d --no-build` 恢复原入口。不要执行 `down -v`。

### 仅运行博客应用

在博客 `.env` 中设置 `DOMAIN`、初始密码和 `COMPOSE_FILE=compose.app.yaml`，将 `BLOG_PROXY_NETWORK` 指向已有代理所在的专用 Docker 网络，默认为 `ichinose-blog`。仅允许可信代理与博客加入该网络。代理须保留 Host 并覆盖 X-Real-IP。若从带 Caddy 的配置切换，请先用 `docker compose -f compose.yaml stop caddy` 释放端口。

```sh
docker compose pull blog
docker compose up -d blog
```

原生运行时将 `SITE_ORIGIN` 设为完整 HTTPS 来源，如 `https://blog.example.com`，末尾不加斜杠。首次启动必须提供 `ADMIN_PASSWORD`。

## 本地构建与测试

在完整源码目录中运行 `node --test` 执行测试。使用源码构建容器时，在配置好 `.env` 后执行以下命令。

```sh
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

## 资源与许可

- [插画记录](artwork.md)
- [Marked 许可](vendor/marked-LICENSE.md)
- [Lucide 图标许可](vendor/lucide-LICENSE)
