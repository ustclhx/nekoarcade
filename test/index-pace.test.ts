// 收录节奏（saas总管 12-04）：中文版全部不收录；详情页只放开 index-batches.json 列过的，英日成对；每页都明确写 noindex；放开那天就是 lastmod（12-07）；放开的页标题、描述不超长（12-08）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const pages = join(import.meta.dirname, '../sites/nekoarcade.com/pages');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const meta = (f: string) => JSON.parse(readFileSync(f, 'utf8').split('---')[1]!) as { noindex?: boolean };
const batches = JSON.parse(readFileSync(join(import.meta.dirname, '../catalog/index-batches.json'), 'utf8')) as { batches: { date: string; ids: string[]; approved?: string }[] };
const released = new Set(batches.batches.flatMap((b) => b.ids));

test('每页都明确写了 noindex（省略会沿用引擎里的旧值）', () => {
  for (const f of walk(pages)) assert.equal(typeof meta(f).noindex, 'boolean', `${f} 没写 noindex：改 gen/build.ts 的 write，不要手改页面`);
});
test('中文版全部不收录', () => {
  for (const f of walk(join(pages, 'zh'))) assert.equal(meta(f).noindex, true, f);
  assert.equal(meta(join(pages, 'zh.md')).noindex, true);
});
test('英日详情页只放开批次里列过的，且成对', () => {
  for (const dir of [join(pages, 'games'), join(pages, 'ja', 'games')])
    for (const f of readdirSync(dir)) assert.equal(meta(join(dir, f)).noindex, !released.has(f.replace(/\.md$/, '')), `${dir}/${f}：放开收录要写进 catalog/index-batches.json`);
});
// 主人逐项批准的批次（单款，或像事项 424 这样一次两款）只有一张固定名单：日期、id、approved 原文都要完全一致。名单外的单款批次写了 approved 也不算，仍然 2～4 款。
const FIRST_BATCH = { date: '2026-12-04', ids: ['cinderwatch', 'due-shift', 'little-heros-dungeon-asobiai', 'we-are-car-carriers', 'heir-guitar'] };
const OWNER_BATCHES = [
  { date: '2026-12-16', ids: ['aftershock'], approved: '主人批准事项 329：Aftershock 单页上线（2026-12-16）' },
  { date: '2026-12-17', ids: ['swingverse'], approved: '主人批准事项 343：Swingverse 单页上线（2026-12-17）' },
  { date: '2026-12-20', ids: ['strada-passo-sera'], approved: '主人批准事项 364：STRADA · Passo Sera 单页上线（2026-12-20）' },
  { date: '2026-12-23', ids: ['standing-rain'], approved: '主人批准事项 392：Standing Rain 单页上线（2026-12-23）' },
  { date: '2026-12-24', ids: ['highvale'], approved: '主人批准事项 404：Highvale 单页上线（2026-12-24）' },
  { date: '2026-12-26', ids: ['shuto-edenfall'], approved: '主人批准事项 418：SHUTO / EDENFALL 单页上线（2026-12-26）' },
  { date: '2026-12-27', ids: ['astra-arcade', 'tordam'], approved: '主人批准事项 424：ASTRA Arcade 与 TORDAM 英日单页上线（2026-12-27）' },
  { date: '2026-12-28', ids: ['blind-crest'], approved: '主人批准事项 436：Blind Crest 英日单页与站内直玩上线（2026-12-28）' },
  { date: '2026-12-31', ids: ['dice-party-royale'], approved: '主人批准事项 490：Dice Party Royale 英日单页与站内直玩上线（2026-12-31）' },
  { date: '2026-12-31', ids: ['ridgeline-mtb'], approved: '主人批准事项 495：Ridgeline MTB 英日实测外链评测页上线（2026-12-31）' },
  { date: '2027-01-01', ids: ['diceparty-pool'], approved: '主人批准事项 510：DiceParty Pool 英日纯外链单页上线，注明含可选外观内购，不做站内嵌入（2027-01-01）' },
];
const EXCEPTION_TEXT = OWNER_BATCHES.map((x) => `${x.date} 的 ${x.ids.join(' 和 ')}（${/事项 \d+/.exec(x.approved)![0]}）`).join('、');
type Batch = { date: string; ids: string[]; approved?: string };
function batchErrors(list: Batch[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  list.forEach((b, i) => {
    if (i === 0) {
      if (b.date !== FIRST_BATCH.date || JSON.stringify(b.ids) !== JSON.stringify(FIRST_BATCH.ids) || b.approved !== undefined) errors.push(`第一批固定是 ${FIRST_BATCH.date} 的原 5 款（${FIRST_BATCH.ids.join('、')}），不能改；要放开新的往后加批次`);
    } else {
      const ownerBatch = (y: Batch) => OWNER_BATCHES.find((x) => y.date === x.date && JSON.stringify(y.ids) === JSON.stringify(x.ids));
      const exception = ownerBatch(b), prev = list[i - 1]!;
      // 同一天只许主人逐项批准的几批并列（2026-12-31 的事项 490 和 495）；其他批次日期必须递增
      if (!(b.date > prev.date || (b.date === prev.date && exception && ownerBatch(prev)))) errors.push(`${b.date}：批次日期要递增；同一天开两批，两批都要是主人逐项批准的名单`);
      if (exception) {
        if (b.approved !== exception.approved) errors.push(`${b.date}：${exception.ids.join('、')} 批次的 approved 要照抄批准记录「${exception.approved}」`);
      } else if (b.ids.length < 2 || b.ids.length > 4) errors.push(`${b.date} 放开了 ${b.ids.length} 款，要 2～4 款；例外只有固定名单里的 ${EXCEPTION_TEXT}，写了 approved 也不能再开新的单款批次——要开先请主人批准，再把日期、id 和批准原文加进 test/index-pace.test.ts 的 OWNER_BATCHES`);
      else if (b.approved !== undefined) errors.push(`${b.date}：approved 只用于主人逐项批准的名单（${EXCEPTION_TEXT}），其他批次不要写`);
    }
    for (const id of b.ids) { if (seen.has(id)) errors.push(`${id} 放开了两次`); seen.add(id); }
  });
  return errors;
}
test(`批次：日期递增（同一天只许主人逐项批准的几批并列）、一款只放开一次；第一批之后每批 2～4 款，主人逐项批准的名单是 ${EXCEPTION_TEXT}`, () => {
  assert.deepEqual(batchErrors(batches.batches), []);
});
test('批次检查拦得住：名单外再开单款批次（写了 approved 也一样）、例外批次的批准原文不对、例外换了日期或 id，都失败', () => {
  const extra = [...batches.batches, { date: '2099-01-01', ids: ['by-the-way'], approved: '主人批准（2099-01-01）' }];
  assert.ok(batchErrors(extra).some((e) => e.startsWith('2099-01-01 放开了 1 款')), '名单外再开一个单款批次应该失败');
  const sameDay = [...batches.batches, { date: batches.batches.at(-1)!.date, ids: ['by-the-way', 'by-the-way-2'] }];
  assert.ok(batchErrors(sameDay).some((e) => e.includes('批次日期要递增')), '名单外的批次不能和前一批同一天');
  for (const x of OWNER_BATCHES) {
    const isX = (b: Batch) => b.date === x.date && b.ids.join() === x.ids.join();
    const no = /事项 \d+/.exec(x.approved)![0];
    const noApproval = batches.batches.map((b) => (isX(b) ? { date: b.date, ids: b.ids } : b));
    assert.ok(batchErrors(noApproval).some((e) => e.includes(no)), `${x.ids[0]} 例外批次没写批准应该失败`);
    const bareApproval = batches.batches.map((b) => (isX(b) ? { ...b, approved: `${no.slice(3)} ${x.date}` } : b));
    assert.ok(batchErrors(bareApproval).some((e) => e.includes(no)), `${x.ids[0]} 批准只剩事项编号和日期应该失败`);
    const twoGames = batches.batches.map((b) => (isX(b) ? { ...b, ids: [...b.ids, 'by-the-way'] } : b));
    assert.ok(batchErrors(twoGames).some((e) => e.startsWith(`${x.date}：approved 只用于`)), `${x.ids[0]} 例外批次加了别的游戏就不再是例外`);
    const otherId = batches.batches.map((b) => (isX(b) ? { ...b, ids: ['by-the-way'] } : b));
    assert.ok(batchErrors(otherId).some((e) => e.startsWith(`${x.date} 放开了 1 款`)), `${x.date} 换成别的 id 就不在名单里，应该失败`);
  }
  // 事项 424 的两款要一起放开：少一款就不算
  const half = batches.batches.map((b) => (b.date === '2026-12-27' ? { ...b, ids: ['astra-arcade'] } : b));
  assert.ok(batchErrors(half).some((e) => e.startsWith('2026-12-27 放开了 1 款')), '事项 424 只放一款应该失败');
  // 两款的批准原文互换、日期挪到别的天，都不算
  const swapped = batches.batches.map((b) => (b.date === '2026-12-17' ? { ...b, approved: OWNER_BATCHES[0]!.approved } : b));
  assert.ok(batchErrors(swapped).some((e) => e.includes('事项 343')), 'swingverse 抄成事项 329 的批准应该失败');
  const moved = [...batches.batches.filter((b) => b.date !== '2026-12-17'), { date: '2026-12-18', ids: ['swingverse'], approved: OWNER_BATCHES[1]!.approved }];
  assert.ok(batchErrors(moved).some((e) => e.startsWith('2026-12-18 放开了 1 款')), 'swingverse 挪到别的日期就不在名单里，应该失败');
  // Strada（事项 364）：抄成别的事项、挪到别的日期、换成别的 id 都不算
  const stradaWrong = batches.batches.map((b) => (b.date === '2026-12-20' ? { ...b, approved: OWNER_BATCHES[1]!.approved } : b));
  assert.ok(batchErrors(stradaWrong).some((e) => e.includes('事项 364')), 'strada-passo-sera 抄成事项 343 的批准应该失败');
  const stradaMoved = [...batches.batches.filter((b) => b.date !== '2026-12-20'), { date: '2026-12-21', ids: ['strada-passo-sera'], approved: OWNER_BATCHES[2]!.approved }];
  assert.ok(batchErrors(stradaMoved).some((e) => e.startsWith('2026-12-21 放开了 1 款')), 'strada-passo-sera 挪到别的日期就不在名单里，应该失败');
  const stradaTitle = batches.batches.map((b) => (b.date === '2026-12-20' ? { ...b, approved: '主人批准事项 364：Strada 单页上线（2026-12-20）' } : b));
  assert.ok(batchErrors(stradaTitle).some((e) => e.includes('事项 364')), 'strada-passo-sera 的批准原文改了字应该失败');
  const firstSingle = batches.batches.map((b, i) => (i === 0 ? { date: b.date, ids: ['by-the-way'] } : b));
  assert.ok(batchErrors(firstSingle).some((e) => e.startsWith('第一批固定')), '首批改成单款应该失败');
  const firstMoved = batches.batches.map((b, i) => (i === 0 ? { ...b, date: '2026-12-03' } : b));
  assert.ok(batchErrors(firstMoved).some((e) => e.startsWith('第一批固定')), '首批改日期应该失败');
});
test('放开的英日详情页，内容更新日期（站点地图 lastmod）是放开那天', () => {
  for (const b of batches.batches)
    for (const id of b.ids)
      for (const dir of [join(pages, 'games'), join(pages, 'ja', 'games')]) {
        const m = meta(join(dir, `${id}.md`)) as { content?: { modified?: string } };
        assert.equal(m.content?.modified, b.date, `${dir}/${id}.md：放开日要写进 content.modified，改 gen/build.ts 的 write`);
      }
});
test('放开的英日详情页，标题不超过 60、描述不超过 160（按引擎体检的算法：字符串 length，标题先去首尾空白；超了搜索结果里会被截断）', () => {
  for (const id of released)
    for (const dir of [join(pages, 'games'), join(pages, 'ja', 'games')]) {
      const m = meta(join(dir, `${id}.md`)) as { title?: string; description?: string };
      const t = (m.title ?? '').trim().length, d = (m.description ?? '').length;
      assert.ok(t <= 60, `${dir}/${id}.md 标题 ${t}：改 gen/reviews/${id}.json 的 detail.title`);
      assert.ok(d <= 160, `${dir}/${id}.md 描述 ${d}：改 gen/reviews/${id}.json 的 detail.description`);
    }
});
