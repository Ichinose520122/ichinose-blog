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

从页面右上角的「管理后台」进入，手机端入口显示为「后台」。登录后点击「快捷操作」中的「项目网址」，或进入「项目管理 → 批量设置网址」。可以在同一页填写所有项目的访问地址，点击「试开」核对目标，再点击「保存网址」。已有源码地址的项目可清空访问地址以恢复原跳转。项目页的「源码」链接在单个项目的编辑界面单独维护。

首页按置顶状态和发布时间排列文章。在“外观设置”中可以调整每页文章数、主图快捷入口、首页文章分类与精选项目。两个及以上分类有公开文章时，首页才显示分类栏。访问者可直接分享筛选或翻页后的地址。未设置封面的文章采用纯文字排版。

按 `/` 打开搜索，可用空格组合多个关键词。搜索支持文章标题、摘要、正文、分类、标签及项目资料，优先展示标题匹配的结果，每次最多显示 30 条。使用上下方向键选中结果，按 Enter 打开，按 Esc 关闭。关闭站内搜索后，搜索接口也会关闭。

- **写文章**　输入标题与 Markdown 正文。在工具栏插入小标题、引用、链接、代码块或图片。正文下方显示预览，点击“预览”可暂时收起输入框。文章地址自动生成，可修改为唯一的小写英文、数字与短横线组合。修改已发布文章地址后，旧地址以 301 跳转到当前地址。草稿、回收站和未到发布时间的文章不会通过旧地址公开。历史地址在文章永久删除前保留。
- **暂存与草稿**　停止输入约 0.8 秒后，编辑器会将未提交的内容单独暂存在服务器。看到“已暂存”后，可以从概览或文章管理继续。编辑已发布文章时，暂存不会更改公开版本。点击“转为草稿”会将文章下线。没有保存到服务器的内容在关闭窗口时可能丢失。
- **历史版本**　每篇保留最近 30 份修改前内容、冲突副本及恢复前快照。两个窗口同时修改同一篇时，后提交的暂存会进入历史版本。点击“刷新版本”后检查两份内容，再选择恢复到暂存。恢复操作保留当前文章地址，发布仍需手动确认。永久删除文章时会清理相应历史及旧地址。
- **编辑工具**　使用 Ctrl 或 Command 加 S 立即暂存，配合 B、I、K 分别插入加粗、斜体和链接。导入 Markdown 会追加到正文末尾，导出仅包含正文及原有图片链接。手机与桌面预览展示文章正文排版。开启自动摘要后，每次保存都会按正文提取前 100 个字符。关闭后可自行填写摘要。
- **定时发布**　使用北京时间。选择未来时间并点击“定时发布”。时间到达后，新的前台访问会显示文章。已打开的页面需要刷新。给已公开文章重新设定未来时间，会使其在到期前下线。
- **分类与标签**　在文章编辑页输入新分类和逗号分隔的标签。在“分类与标签”可批量改名或移除。删除文章先移入回收站，可还原为草稿。永久删除会同时删除关联留言。
- **图片库**　支持 PNG、JPEG、WebP、GIF，单张不超过 12 MB。可批量上传，或在正文编辑区粘贴、拖入图片。原文件会写入数据库，不自动压缩或移除元数据。图片地址可公开访问，包括尚未发布的草稿所用图片，请勿上传隐私文件。
- **项目管理**　可设置访问地址、源码地址、图标、分组及首页精选状态。使用上下箭头调整顺序。隐藏项目后，项目列表、文章下方的项目入口和项目搜索结果会同步更新。
- **碎碎念**　在“碎碎念”中发布文字、单张配图及关联项目，支持定时和仅自己可见。公开内容在 `/notes` 展示。最近动态按发布时间合并公开文章和碎碎念。显示开关与条数位于“外观设置”。
- **冒险相册**　默认从 Roco World 公开接口 `https://roco.nekopara.cc/api/gallery` 读取首批最多 24 张图片的展示信息，缓存 5 分钟。访客浏览器从该域名加载随机顺序的缩略图。图库不可用时保留内置插画。可在“外观设置”关闭或设定 4 到 60 秒的切换间隔。已开启减少动态效果的浏览器默认暂停。
- **留言管理**　独立留言板 `/guestbook` 默认开启，文章留言默认关闭。两者可在“站点资料”分别配置。开启独立留言板后，电脑和手机顶栏的后台入口旁会显示“留言板”按钮。清空回复并保存可单独移除回复。
- **最近留言**　首页默认在“最近动态”下方按提交时间倒序展示三条已审核的留言，无公开留言时自动隐藏。在“外观设置”中可切换至“冒险相册”下方、调整首页条数（1 至 10 条）、选择独立留言板或公开且允许留言的文章，也可同时展示两种来源。关闭相册后，留言回到首页下方。点击“全部留言”可在 `/comments` 分页查看，每页最多 15 条。点击卡片可定位到原留言。来源筛选、昵称头像、站长回复和来源名称设置同时作用于这两个列表。撤回留言、关闭对应栏目或下线文章后，刷新列表即不再展示相关留言。
- **手机首页**　开启主图快捷入口与精选项目，并为精选项目设置访问网址后，手机首页显示前四个精选项目。可在项目编辑页指定入口短标题。手机菜单包含主题和 GitHub 入口，后台入口保留在顶栏。
- **留言防刷**　独立留言板和文章留言共享频率限制，默认每次间隔 20 秒，每 10 分钟最多 5 条，每 24 小时最多 20 条。可在“站点资料 → 留言防刷”调整。按 IPv4 地址或 IPv6 /64 网段合并计数。同一来源在 10 分钟内不能重复提交相同正文。全站每分钟最多接收 30 条，每小时最多 300 条。成功提交的计数与内容摘要单独保留约 24 小时，删除留言或重启服务不会重置限额。
- **来源 IP**　留言提交时，系统在 SQLite 表 `comments` 的 `ip` 列记录完整地址。旧版留言不补录。管理员可在“留言管理”查看、筛选、复制 IP，并可限制单个地址留言 24 小时或提前解除。审核、撤回、回复和文章改址不影响来源记录。永久删除留言时一并删除该行的 IP，已生成的备份仍包含当时的数据。使用代理时请核对下文的来源地址配置。
- **站点资料与外观**　关于页的 `{{site}}` 会随站点名称同步更新。可调整站名、作者、寄语、公告、页脚、关于页、图标、背景图、配色、字体、栏目标题、展示数量及控件。访客本人选择的明暗模式优先于站点默认主题。导航与友链可添加、排序、删除。链接支持完整 HTTP(S) 地址或以 / 开头的站内路径。
- **统计**　统计前台页面请求次数，不统计已登录管理员的访问。刷新和爬虫访问可能增加计数，不代表独立访客人数。

## 数据与恢复

升级前请下载完整备份。首次启动新版时，服务器会在原 SQLite 数据库中补充暂存版本字段、历史版本、文章地址和站长回复表。旧版默认关于页开头会使用动态站名，其他自定义介绍保留原文。

默认目录为项目内的 `data/`，也可用环境变量 `DATA_DIR` 指定。首次启动用 [content.mjs](content.mjs) 初始化 9 个项目和 3 篇可见示例文章。后续内容以数据库为准。上线前可在后台将示例转为草稿。

本系统面向单管理员个人博客。请尽量在一个窗口集中编辑。保存正式内容时会核对版本，出现冲突时请先复制修改内容再刷新。暂存按文章保留最近一份。单篇正文最多 30 万字符，全部文章、项目和设置的序列化数据合计小于 790 万字节，上传图片单独存储。登录有效期为 12 小时，重启服务后需要重新登录。

默认每天在服务器本地生成一次完整备份，保留最近 7 个日期的文件。在“数据与安全”可关闭自动备份或下载当前快照。手动下载会更新当天备份。数据库包含留言人的 IP、图片和管理员密码哈希，请将备份保存在受信任的位置，并定期另存到服务器之外。磁盘空间需预留多份数据库的容量。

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

两份配置任选其一。多个网站同机时，可由博客统一管理各域名的 HTTPS 和证书。

| 文件 | 服务 | 入口 |
| --- | --- | --- |
| [compose.yaml](compose.yaml)（默认） | 博客和 Caddy | TCP 80、443 和 UDP 443。博客走私有网络，图库与其他网站共用 `ichinose-proxy` |
| [compose.app.yaml](compose.app.yaml) | 仅博客 | 由已有代理通过 `ichinose-blog:4317` 访问，不发布主机端口 |

### 博客统一代理

将域名解析到同一台服务器，使用 `main` 分支中的 `compose.yaml`、[Caddyfile](Caddyfile)、[deploy/](deploy/)、[sites/](sites/) 和 [.env.example](.env.example)。以下命令在 Linux 服务器的博客目录执行。

```sh
cp -n .env.example .env
chmod 600 .env
```

编辑博客自己的 `.env`。域名不带协议、端口或路径。首次启动前用密码管理器生成至少 24 位的独立随机密码，填入 `ADMIN_PASSWORD`。不要复用图库密码或提交 `.env`。仅启用博客时，将 `ROCO_DOMAIN` 留空，省略所有 `SITE_数字` 行。

```dotenv
DOMAIN=example.com
ROCO_DOMAIN=roco.example.com
ROCO_MAX_REQUEST_SIZE=32MB
SITE_1=ip.example.com,ip-query,3000
SITE_2=chat.example.com,fiora,9200
SITE_3=chat2.example.com,chat,9200
```

图库使用 [roco-world 默认配置](https://github.com/Ichinose520122/roco-world/blob/main/compose.yaml)。从旧版图库自带的 Caddy 迁移时，先按[迁移说明](#从图库自带的-caddy-迁移)操作。首次安装或从原博客双站配置升级时，保留原目录、项目名、环境文件和卷，执行以下命令。启动脚本会在 `ichinose-proxy` 不存在时创建该网络，随后校验配置并启动服务。升级时旧版代理容器会被替换一次。已由博客代理图库的旧部署，请先按[合并图库网络](#合并图库网络)更新图库。

```sh
docker compose pull
sh deploy/proxy.sh up
docker compose logs --tail=80 blog caddy
```

如需图库，在图库目录配置其独立的 `.env` 并执行 `docker compose up -d --no-build --wait app`。将以下域名替换为实际值，仅检查已启用的站点。

```sh
curl -fsS https://example.com/healthz
curl -fsS https://roco.example.com/healthz
```

访问博客的 `/admin/`，登录后修改管理员密码。首次初始化成功后可清空 `.env` 内的 `ADMIN_PASSWORD` 并执行 `docker compose up -d --force-recreate blog`。此变量只在空数据库上设置初始密码。博客使用独立的 `blog_data` 卷，不会自动导入 Windows 本地数据库。迁移时使用备份文件，在停止博客容器后向空数据卷恢复。

### 合并图库网络

已由博客 Caddy 代理、图库仍使用旧网络 `ichinose-roco` 的部署，只需迁移一次。更新两个仓库的配置，保留原目录、项目名、`.env` 和数据卷。以下示例从图库目录开始，假定两仓库同级。若使用了额外的图片卷配置，继续叠加原配置。

```sh
docker network inspect ichinose-proxy >/dev/null 2>&1 || docker network create ichinose-proxy
docker compose up -d --no-build --wait app
cd ../ichinose-blog
sh deploy/proxy.sh up
curl -fsS https://roco.example.com/healthz
```

请替换检查命令中的域名。网络切换会重建相关容器，期间可能短暂中断。沿用 `ROCO_DOMAIN` 和 `ROCO_MAX_REQUEST_SIZE`，无需再为图库添加 `SITE_数字`。确认服务正常后，可用 `docker network inspect ichinose-roco` 检查旧网络，确认没有容器或其他项目使用时再手动移除。仅执行 `reload` 无法更改容器的网络连接。

### 增加其他网站

1. 为网站配置 DNS。将提供 HTTP 服务的容器接入 `ichinose-proxy`。以下示例将网络别名设为 `ip-query`，应用在容器内监听 `0.0.0.0:3000`。在该网站自己的 Compose 中合并这些字段，保留原有镜像、环境和私有网络。

```yaml
services:
  web:
    networks:
      default: {}
      proxy:
        aliases:
          - ip-query

networks:
  proxy:
    external: true
    name: ichinose-proxy
```

2. 在目标网站目录执行 `docker compose up -d` 使网络配置生效。每个网站使用唯一的网络别名。共享网络中的容器可以互相访问，仅接入可信的 Web 服务。数据库和缓存应保留在各项目的私有网络内。代理使用容器内端口，无需为它发布主机端口。
3. 在博客目录的 `.env` 添加一行，例如 `SITE_1=ip.example.com,ip-query,3000`。格式为 `SITE_数字=域名,Docker网络别名,HTTP端口`。每行使用独立编号，允许跳号，重复编号会由 Compose 合并。域名使用 ASCII 或 Punycode，端口为 1 到 65535。每个域名仅配置一次。
4. 在博客目录执行以下命令。以后修改或删除对应的 `SITE_数字` 行，再执行相同命令即可。已加入网络的网站无需重复接入。

```sh
sh deploy/proxy.sh reload
```

`reload` 通过短时运行的 `caddy-config` 容器读取最新配置。该容器禁用网络，博客管理员密码被置空。配置通过格式检查和 Caddy 校验后才会原子替换生成文件并请求正在运行的 Caddy 热重载。校验失败会保留旧文件和正在运行的规则。只检查配置可执行 `sh deploy/proxy.sh check`。仅编辑文件不会自动改变运行中的路由。若修改博客自身的 `DOMAIN`，还需执行 `docker compose up -d blog` 更新应用的 `SITE_ORIGIN`。

[IP 查询](https://github.com/Ichinose520122/ip-query) 的镜像已包含前端与 API，容器内端口为 `3000`。两套 Fiora 分别通过 `fiora:9200` 和 `chat:9200` 访问。只保留已部署服务对应的配置。

格式校验无法确认 DNS、证书签发或上游可用性。遇到 502 时，使用 `docker network inspect ichinose-proxy` 检查容器及网络，再核对别名、监听地址和端口。查看日志可执行 `docker compose logs --tail=80 caddy`。

以 IP 查询为例，在博客目录执行 `docker compose exec -T caddy wget -qO- http://ip-query:3000/health`。如果上游可用，但日志仍在请求旧端口，核对 `.env` 后运行 `sh deploy/proxy.sh reload`，再通过 `https://ip.example.com/health` 验证。重启 IP 查询容器不会更新 Caddy 已加载的路由。

### 自定义 Caddy 规则

有上传限制、路径分流或其他特殊需求时，可复制 [sites/example.caddy.example](sites/example.caddy.example) 为 `sites/media.caddy`，修改域名和上游后执行 `sh deploy/proxy.sh reload`。只加载 `sites/` 直属目录中的 `*.caddy` 文件。不要再用 `SITE_数字` 重复声明该域名。这些文件可执行完整的 Caddy 配置指令，仅使用可信内容。本地 `*.caddy` 文件已排除在 Git 之外，请自行备份。

### 从图库自带的 Caddy 迁移

先备份图库，保留原目录、项目名、数据卷和 `.env`。如图库已设置 `COMPOSE_FILE=compose.caddy.yaml`，请先移除该行。将图库原来的 `DOMAIN` 和 `MAX_REQUEST_SIZE` 分别填入博客的 `ROCO_DOMAIN` 和 `ROCO_MAX_REQUEST_SIZE`。先拉取两边镜像，在博客目录准备网络、校验并单独启动博客。以下命令假定两个仓库为同级目录，图库使用默认数据卷，且两边已更新到新版配置。若有额外图片卷，继续叠加原来的图片卷配置。

```sh
docker network inspect ichinose-proxy >/dev/null 2>&1 || docker network create ichinose-proxy
sh deploy/proxy.sh check
docker compose up -d blog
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

在完整源码目录中运行 `node --test` 执行测试。使用源码构建容器时，在配置好 `.env` 并创建 `ichinose-proxy` 网络后执行以下命令。

```sh
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

## 资源与许可

- [插画记录](artwork.md)
- [Marked 许可](vendor/marked-LICENSE.md)
- [Lucide 图标许可](vendor/lucide-LICENSE)
