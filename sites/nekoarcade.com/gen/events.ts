// 活动专题页（/events/<id>）的收录守卫：catalog/events.json 写了主人批准原文的才放开收录，原文要和这里的固定名单一字不差。
// 没写 approved 的活动页照常生成，但不收录、不进站点地图、不挂入口卡；批准了但某种语言的稿子没写完（源稿没写 finished: true），那种语言也一样
export interface EventEntry { id: string; date: string; approved?: string; card_on?: string[]; card?: Record<'en' | 'ja' | 'zh', string> }
export const OWNER_EVENTS = [
  { id: 'asmongold-ai-game-jam', date: '2027-01-01', approved: '主人批准事项 501（2027-01-01）：nekoarcade.com 立即开工上线 Asmongold $100K AI Game Jam 英日专题与参赛游戏榜单页（「立即开工上线（抢占开赛首周窗口，后续分两次补录精选参赛可玩游戏）」）' },
];
export const eventIdOf = (path: string) => /^(?:\/(?:ja|zh))?\/events\/([^/]+)$/.exec(path)?.[1];
// 清单里的错（空数组 = 没问题）；lists 是能挂入口卡的页
export function eventErrors(events: EventEntry[], lists: string[]): string[] {
  const errors: string[] = [], seen = new Set<string>();
  for (const e of events) {
    const where = `catalog/events.json 的 ${e.id}`;
    if (seen.has(e.id)) errors.push(`${where} 写了两次：一个活动只留一条`);
    seen.add(e.id);
    if (e.approved === undefined) {
      if (e.card_on?.length) errors.push(`${where} 没有批准原文 approved，不能挂入口卡：删掉 card_on，或先请主人批准`);
      continue;
    }
    const owner = OWNER_EVENTS.find((x) => x.id === e.id);
    if (!owner) errors.push(`${where} 写了 approved，但不在固定名单里：先请主人批准，再把 id、日期和批准原文加进 gen/events.ts 的 OWNER_EVENTS 和 test/ai-game-jam-page.test.ts 的名单；没批准就删掉 approved（页面不收录）`);
    else if (owner.approved !== e.approved || owner.date !== e.date) errors.push(`${where}：date 和 approved 要一字不差照抄批准记录（${owner.date}，「${owner.approved}」）`);
    for (const p of e.card_on ?? []) if (!lists.includes(p)) errors.push(`${where} 的 card_on 写了 ${p}：只能是 ${lists.join('、')}`);
    if (e.card_on?.length && !(e.card?.en && e.card.ja && e.card.zh)) errors.push(`${where} 挂了入口卡，card 要写 en、ja、zh 三句`);
  }
  return errors;
}
// 没写完的稿子里常见的占位字样
export const PLACEHOLDER = /\b(?:TODO|FIXME|TBD)\b|placeholder|lorem ipsum|占位|待补|仮テキスト/i;
// 放开的活动页网址：活动有批准原文，这种语言的源稿写了 finished: true、status 是 ready（引擎只发布 ready 的页），也没写 noindex: true。其余的页 noindex、不进站点地图、不出这种语言的入口卡
export function openEventPaths(events: EventEntry[], source: (id: string, l: 'en' | 'ja' | 'zh') => { meta: object; body: string }): Set<string> {
  const open = new Set<string>();
  for (const e of events)
    for (const l of ['en', 'ja', 'zh'] as const) {
      const { meta, body } = source(e.id, l), m = meta as { finished?: unknown; noindex?: unknown; status?: unknown };
      if (m.finished !== true) continue;
      // 去掉 HTML 注释和标签后什么字都不剩，也算空白
      if (!body.replace(/<!--[\s\S]*?-->|<[^>]*>|&nbsp;/g, '').trim()) throw new Error(`gen/src/${l}/events/${e.id}.md 写了 finished: true，正文却是空白：写完再标 finished；没写完就删掉 finished（页面不收录、不挂入口卡）`);
      const hole = PLACEHOLDER.exec(JSON.stringify(meta) + body);
      if (hole) throw new Error(`gen/src/${l}/events/${e.id}.md 写了 finished: true，正文或标题里却还有占位「${hole[0]}」：写完再标 finished；没写完就删掉 finished（页面不收录、不挂入口卡）`);
      if (e.approved !== undefined && m.status === 'ready' && m.noindex !== true) open.add(`${l === 'en' ? '' : `/${l}`}/events/${e.id}`);
    }
  return open;
}
