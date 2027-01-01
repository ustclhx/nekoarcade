# Neko Arcade 收录表

每款游戏一行；网站页面由 `sites/nekoarcade.com/gen/build.ts` 按这份表和 `gen/reviews/` 生成。

- `catalog-en.jsonl`：英文作者的游戏，一行一条
- `catalog-ja.jsonl`：日文作者的游戏，一行一条
- 截图存在 `catalog/plays/<en|ja>/<id>/`，上线时挑用的再传成站点素材；封面传上去的那张原件存成 `cover.jpg`，gen/covers.json 的 w、h 写它的真实宽高；另裁了卡片图的，原件存成 `card.jpg`，宽高写在 card_w、card_h（test/covers.test.ts 核对）

## 每条的字段
| 字段 | 说明 |
|---|---|
| id | 小写英文短名，唯一，如 `pixel-garden-jane` |
| title | 游戏原名（照原页面写，不翻译） |
| author / author_url | 作者署名和作者页面 |
| url | 原游戏页面（玩的地方） |
| platform | itch.io / 作者自建站 / GitHub Pages / 官网 / 其他（官网 = 游戏自己的官方网站，按钮写 Play on Official Site / 公式サイトで遊ぶ / 去官网玩；作者自建站和其他显示域名） |
| lang | en / ja（作者和游戏的主要语言） |
| model / model_evidence | 作者自己说用什么 AI 做的（Claude、Claude Fable 5.2、Claude Code、ChatGPT、Gemini、未注明），依据写原文和出处网址；作者没写就填「未注明」，不猜。出处只有本站 /submit 投稿表单、没有公开网址的：依据写「本站 /submit 投稿」、投稿日期和表单原文，不写 http 开头的网址（资料栏就没有「来源」链接），并在这一款的 test/<id>-page.test.ts 登记 submitted，三语正文写明是作者投稿自述；没登记的照旧必须有出处网址（检查：test/outlink-page.ts 的 sourceErrors） |
| embed / embed_evidence | yes = 站内玩，依据和实测见下面「能否嵌入」；no = 只能外链；拿不准填 no |
| cover_url | 作者自己公开的封面图地址（itch.io 封面、作者页的图），没有就空 |
| mobile | yes / no / partial（390 宽触屏实测） |
| needs_webgpu | true = 游戏要 WebGPU，详情页显示「需要支持 WebGPU 的浏览器」提示；必须同时写 needs_webgpu_source（官方说明网址）和 needs_webgpu_quote（写明 WebGPU 的原文），不需要就不写 |
| purchases | 游戏里有内购才写，现在只有 cosmetic（可选、只是外观）：详情页导语下面单独一行写明，文字在 gen/ui.json 的 paid_cosmetic；没有内购的不写 |
| source_url / license | 作者公开了源码仓库的才写：仓库 https 地址和许可证（SPDX 名，如 MIT；仓库没有许可证写「无许可」），两项一起写；详情页作者框多一条「源代码（MIT）」或「源代码（没有开源许可）」链接，没写的游戏页面不变。没有开源许可的仓库 embed 一律 no，也不镜像源码。没公开仓库、官网也没有许可声明的，只写 license「无许可」、不写 source_url，同样不许站内嵌入（如 highvale、shuto-edenfall、astra-arcade、tordam、ridgeline-mtb、diceparty-pool）；唯一的例外是 `catalog/frame-urls.json` 这一款既有主人逐款批准原文、又有作者在本站 /submit 同意嵌入这个地址的投稿记录（author_consent）。公开了仓库却没有许可的没有例外 |
| model_basis | 作者对模型的说法有多明确：stated（作者明说用它做的）/ tag（只打了标签）/ mention（只提了一句）。2026-12-24 起放开收录的必须写；不是 stated 的，三语页面和卡片不许写成「用它做的」（test/model-claims.test.ts） |
| related_urls | 正文里要链接的其他网址（https 地址数组）：同作者其他作品的官网和发布帖（如 Highvale 页里的姊妹作 Vale Free Drive），素材的署名和许可页（如 Blind Crest 仓库里的 licenses.txt）；正文只能链收录表记下的网址 |
| played_at | 开始玩的时间（开始那一刻 `date -Iseconds`，带时区） |
| played_end | 结束玩的时间（同上；手机检查在它之后做） |
| play_sessions | 中途断过、分几段玩的才写：每段 [开始, 结束]，第一段开始 = played_at，最后一段结束 = played_end；play_notes 里也写明分段 |
| play_minutes | played_end − played_at 的分钟数，分段的按 play_sessions 各段相加（一位小数，不估）；同一个 worker 的两条记录时间段不许重叠 |
| play_notes | 试玩记录：玩法一句话、做到了哪一步、亮点、毛病、有没有出错（照实写） |
| shots | 截图文件名（2 张） |
| scores | { fun, polish, mobile, ai_use } 各 1～5，按评分标准打 |
| genres | 玩法，1～2 个，只能是 action / puzzle / arcade / sim / casual / roguelike / escape（逐款看标题、作者简介和试玩记录人工判断；上卡片的都要写，首页筛选用） |
| status | ok（玩满 5 分钟、已评分） / short（没玩满 5 分钟，不评分） / broken（打不开、玩不了） / skipped（不符合收录条件，写原因） |

## 试玩过的和只收集的（12-04 主人改定）

上线前不要求每款试玩，先收作者简介和社区评论，试玩上线后每天补。

| 字段 | 说明 |
|---|---|
| played | true = 按计时规矩试玩过（有 played_at / played_end / play_minutes / scores / play_notes）；false = 只收集了简介和评论（scores 必须是 null，不写编辑分） |
| intro_notes | 作者简介的中文要点 3～5 条（我们自己的概括，不复制原文） |
| intro_url | 作者简介出处 |
| community | { rating, rating_count, comments_count（按人数：同一个人发几条算 1，不算作者本人、广告，也不算到处留一句画面描述的账号，如 Foundry Bell；notes 里的人数同样算）, notes（玩家普遍好评 / 差评的中文概括，带依据条数）, quote（可选，最多一句短原话）, quote_url, sources（看过的评论页） } |

## 放开收录的批次

`catalog/index-batches.json` 列出哪天放开哪几款的详情页（英日成对放开，中文版全部不收录）；第一批固定是 2026-12-04 的原 5 款。

- 普通批次：日期比前一批晚（严格递增），每批 2～4 款，不写 approved。
- 主人逐项批准的批次：日期、游戏 ID 和批准原文（approved）都和固定名单（test/index-pace.test.ts 的 OWNER_BATCHES）完全一致，才可以只放一款。
- 同日并列：只有同一天的每一批都是上面这种主人逐项批准的批次才放行；普通批次不能和任何一批同一天。
- 一款只放开一次。

检查：test/index-pace.test.ts。

## 活动专题页

`catalog/events.json` 登记活动专题页（/events/<id>，英日中各一版），文字在 `sites/nekoarcade.com/gen/src/<语言>/events/<id>.md`。活动页不算游戏，不进收录表、数量统计和搜索索引。

| 字段 | 说明 |
|---|---|
| id | 网址里的短名 |
| date | 主人批准的日期 |
| approved | 主人批准原文，和 `gen/events.ts` 的固定名单、test/ai-game-jam-page.test.ts 的名单一字不差，是英日页放开收录的条件之一（另一条是源稿写完，见下）；没批准就不写，页面照常生成但不收录、不进站点地图 |
| card_on | 在哪些列表页第 1 页挂入口卡：/、/new、/vibe-coded-games（三语同步；中文没有 /vibe-coded-games）；没批准的活动必须留空，写了构建会报错；活动结束就清空 |
| card | 入口卡那一句话，en、ja、zh |

每种语言的源稿各有一个完成标记：页头写 `"finished": true` 才算写完。没写就是占位稿，即使活动已经批准，这种语言的页也是 noindex、不进站点地图、不出入口卡；源稿写了 `"noindex": true` 的、`status` 不是 `ready`（引擎不发布）的同样处理。标了 finished 但正文是空白，或还留着 TODO、待补这类占位字样，构建会报错：写完再标，或先删掉 finished。

中文页一律不收录。页面内容更新日期写在 `gen/pinned-dates.json`，补录作品或改了事实时把 modified 一起改成当天。

检查：test/ai-game-jam-page.test.ts。

## 能否嵌入（12-04 改定，12-20 事项 364 加官网名单）

| 字段 | 说明 |
|---|---|
| embed | 写 yes 要两样都有：依据（作者原话、作者给的嵌入代码、平台公开条文，或主人逐款批准）和实测能加载的地址（下面的名单）；否则 no。embed=yes 却找不到合格地址，生成直接报错 |
| embed_basis | embed=yes 时必填：author_words / author_embed_code / platform_terms / owner_approved（主人逐款批准：catalog/owner-approvals.json 的名单，或 catalog/frame-urls.json 里写了批准原文的那条） |
| embed_quote | embed=yes 时必填：原话或条文原文；owner_approved 时填主人批准原文（如 `catalog/frame-urls.json` 那条的 approved，一字不差） |
| embed_source | embed=yes 时必填：原话或条文所在网址（不能是游戏文件地址，如 itch.io/embed-upload/…）；owner_approved 时填仓库里的批准记录路径，如 `catalog/frame-urls.json` |
| embed_evidence | 文字说明 |
| frame_loads | 技术上能不能在框架里加载（yes / no）；这不是许可 |
| frame_loads_evidence | 加载测试的地址和结果 |

站内框只用「允许站内嵌入的地址」名单里的地址（gen/build.ts 的 frameCheck，两份收录表每一行 embed=yes 都查，没有短评的也查；名单里登记了的那款一律按名单核对；卡片小标「站内直玩」和 games.json 都按它）：itch.io 作者本人上传的 embed-upload 地址；或 `catalog/frame-urls.json` 给某一款登记的游戏官网地址——每条写 id、url、approved（主人批准原文）、checked（对这个地址的 X-Frame-Options 和 CSP frame-ancestors 响应头实测，写上地址）；名单里的游戏收录表必须写 license：有公开许可证的写 SPDX 名和 source_url，没有的写「无许可」，空着直接报错；没有公开许可（license「无许可」、没有公开仓库）的还要写 author_consent：via 写「本站 /submit 投稿」，date 是投稿日期，embed 照抄投稿选的「creator allows embedding」，allowed_url 是投稿允许嵌入的地址（去掉 utm 等追踪参数，和 url 一字不差），quote 整行照抄投稿原话。生成脚本能核对的只有：这几项写全、选的是允许、原话是表单写出的那一句、原话里的地址去掉追踪参数后就是登记的地址；它核对不了投稿是不是真的收到、投稿人是不是作者，这两样登记前要人工看原信。别处来的作者原话暂不算，要先人工核对，再改 gen/license.ts 放行。官网地址要是规范写法（https、不带用户名密码、主机名小写不带结尾的点），和收录表这一款的 url 在同一个官网上；收录表要 embed=yes、embed_basis=owner_approved、frame_loads=yes，embed_quote 照抄 approved、embed_source 写 catalog/frame-urls.json，frame_loads_evidence 一字不差写着这个地址的浏览器实测。名单外的地址不出站内框；改回外链的游戏把名单里那条删掉。apex-formula 是加这条检查时已有的欠账（embed=yes 但没测框架加载，照旧外链），记在 gen/build.ts 的 EMBED_DEBT，只许减少。

Spawn 上的游戏一律 embed=no：Spawn 服务条款 4(j) 禁止 frame、4(o) 禁止聚合站（https://www.spawn.co/terms-of-service）。

swingverse.app 上的游戏一律 embed=no：官网响应头 `content-security-policy: frame-ancestors 'self' https://x.com https://twitter.com https://*.x.com https://*.twitter.com`，只许它自己和 X 嵌入（2026-12-17 `curl -sIL https://swingverse.app` 实测）。也不自托管它仓库里的代码或角色包。

检查：test/catalog-embed.test.ts。
