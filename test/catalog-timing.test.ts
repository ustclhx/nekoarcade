// 试玩记录的时间要真实：开始、结束都是当场记的时间，时长按两者算，同一个收录表里时间段不重叠，玩满 5 分钟才能评分。
// 出过的事：几款同时开着玩、play_minutes 是估的（2026-12-04）。
// 只收集了简介和评论、没试玩的（played 不是 true）不查时间，但不许有编辑分。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '..', 'catalog');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^catalog-.*\.jsonl$/.test(f)) : [];

for (const f of files) {
  test(`${f}：试玩时间真实、不重叠`, () => {
    const rows = readFileSync(join(dir, f), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    const spans: { id: string; a: number; b: number }[] = [];
    for (const r of rows) {
      if (r.status === 'skipped' || r.status === 'broken') continue;
      const where = `${f} 里的 ${r.id}`;
      if (r.played !== true) {
        assert.ok(!r.scores, `${where}：没试玩过（played 不是 true）不许有编辑分，scores 写 null；试玩过的补上 played: true`);
        continue;
      }
      assert.ok(r.played_at && r.played_end, `${where}：要有 played_at 和 played_end（开始和结束时当场跑 date -Iseconds）`);
      const a = Date.parse(r.played_at), b = Date.parse(r.played_end);
      assert.ok(b > a, `${where}：played_end 要晚于 played_at`);
      // 中途断过、分几段玩的写 play_sessions（每段 [开始, 结束]）：时长按各段相加，首尾要等于 played_at、played_end；没写的就是一口气玩完的一段
      const parts = (r.play_sessions ?? [[r.played_at, r.played_end]]).map((s: string[]) => s.map((x) => Date.parse(x))) as [number, number][];
      assert.ok(parts[0]![0] === a && parts.at(-1)![1] === b, `${where}：play_sessions 第一段的开始和最后一段的结束要等于 played_at、played_end`);
      parts.forEach(([x, y], i) => assert.ok(y > x && (i === 0 || x >= parts[i - 1]![1]), `${where}：play_sessions 第 ${i + 1} 段要先开始后结束，并接在上一段之后`));
      const mins = parts.reduce((n, [x, y]) => n + y - x, 0) / 60000;
      assert.ok(Math.abs(mins - r.play_minutes) <= 0.15, `${where}：play_minutes 写的 ${r.play_minutes}，按开始结束（分段的按各段相加）算是 ${mins.toFixed(1)}，改成算出来的值`);
      if (r.status === 'ok') {
        assert.ok(mins >= 5, `${where}：只玩了 ${mins.toFixed(1)} 分钟，不到 5 分钟要标 short、不评分`);
        assert.ok(r.scores, `${where}：ok 的要有评分`);
      } else assert.equal(r.status, 'short', `${where}：status 只能是 ok / short / broken / skipped`);
      if (r.status === 'short') assert.ok(!r.scores, `${where}：没玩满 5 分钟的不评分（scores 写 null）`);
      for (const [x, y] of parts) spans.push({ id: r.id, a: x, b: y });
    }
    spans.sort((x, y) => x.a - y.a);
    for (let i = 1; i < spans.length; i++)
      assert.ok(spans[i].a >= spans[i - 1].b, `${f}：${spans[i - 1].id} 和 ${spans[i].id} 的试玩时间重叠了，一次只玩一款`);
  });
}
