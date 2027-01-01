# Neko Arcade（nekoarcade.com）

AI 做的网页游戏导航站，英文 /、日文 /ja、中文 /zh。网站跑在建站引擎上，这个仓库放它的源稿和收录表。

- `catalog/`：收录表（英日各一份）和试玩截图；字段说明见 `catalog/README.md`
- `catalog/events.json`：活动专题页 /events/<id> 的清单和批准记录，说明见 [catalog/README.md](catalog/README.md#活动专题页)
- `sites/nekoarcade.com/`：主题、页面源稿（`gen/src`）、每款游戏的卡片和详情页文字（`gen/reviews`）、生成脚本（`gen/build.ts`）
- `test/`：检查试玩时间、嵌入依据、封面、站名、收录批次和列表分页等

三种语言的首页、新收录和各模型列表（Claude、GPT-6.3 Astra）在构建时自动分页，每页 48 款。首页优先展示 `catalog/index-batches.json` 中的游戏（按分数，批次规则见 [catalog/README.md](catalog/README.md#放开收录的批次)），已放开收录的全部在第 1 页；英日首页剩下的位置先给没放开收录、但能站内玩的游戏，放不下的排在第 2 页最前；中文首页沿用原排序。英日首页有搜索和筛选（索引在 `sites/nekoarcade.com/data/catalog/`，推到引擎公共存储 `/_d/catalog/<语言>`，访客第一次用时才读）；英日页头的收藏抽屉也读这份索引（打开抽屉时才读），收藏和最近打开只存在访客浏览器里。第一页网址不变，从第二页起追加 `/page/2` 等路径。页码页允许跟随链接，设为不收录，不进站点地图和 IndexNow。推荐列表不分页。新收录按日期排，第 1 页给 `gen/new-keep.json` 名单里的已放开详情页留位。Claude 页列表上方有 Claude Opus 5.6 专区：短评写 `pin.claude`（名次）的游戏放在专区里，不在下面列表重复；没有作者署名、模型只有外部报道的作品写在 `gen/section-cards.json`，只在专区放一张外链卡，不算收录。

## 和 gefeisites-sites 的关系

推送、拉取、渲染检查和设计规范只在 gefeisites-sites 一处，这里不复制。把两个仓库检出在同一目录下（`../gefeisites-sites`），
那边的 `sites.external.json` 登记了本仓库，所以在 gefeisites-sites 里 `node scripts/push.ts nekoarcade.com` 就把这里的站推成草稿，发布后 `node scripts/push-data.ts nekoarcade.com` 推搜索索引。
生成脚本也从 `../gefeisites-sites` 读页面文件格式和引擎接口。

## 改内容的步骤

1. 改 `catalog/` 或 `sites/nekoarcade.com/gen/`，`npm run build` 生成页面；新游戏有封面的先 `npm run covers`
2. `npm run typecheck && npm test`
3. 推草稿：在 gefeisites-sites 里 `node scripts/push.ts nekoarcade.com`。搜索索引（`sites/nekoarcade.com/data/catalog/`）没有草稿，这一步只列出来，不推
4. 在引擎里预览、体检，主人同意后发布
5. 发布成功后马上推搜索索引：在 gefeisites-sites 里 `node scripts/push-data.ts nekoarcade.com`，推上去正式站立刻生效；还有没发布的改动时脚本会拒绝

合并前自动跑：类型检查、测试、重新生成页面并核对和提交的一致。自动检查用只读部署密钥（只授权读 gefeisites-sites）检出共用脚本，密钥存在本仓库的 Actions secrets 里。
