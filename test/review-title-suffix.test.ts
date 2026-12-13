// 详情页 detail.title 站名后缀约定：英文不许以「Neko Arcade」结尾（站名由模板加），日文、中文必须以「 - Neko Arcade」结尾。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const reviewsDir = join(import.meta.dirname, '../sites/nekoarcade.com/gen/reviews');

test('gen/reviews 下 detail.title 站名后缀符合各语言约定（en 不以 Neko Arcade 结尾，ja/zh 以「 - Neko Arcade」结尾）', () => {
  const files = readdirSync(reviewsDir).filter((f) => f.endsWith('.json')).sort();
  const errors: string[] = [];
  for (const f of files) {
    const id = f.slice(0, -5);
    const data = JSON.parse(readFileSync(join(reviewsDir, f), 'utf8')) as {
      detail?: { title?: Partial<Record<'en' | 'ja' | 'zh', string>> };
    };
    const title = data.detail?.title;
    if (!title) continue;

    const en = (title.en ?? '').trim();
    if (/Neko Arcade$/.test(en)) {
      errors.push(`${id}（en）：detail.title 不能以「Neko Arcade」结尾，请删掉末尾站名后缀（站名由模板加），当前为：${en}`);
    }
    for (const lang of ['ja', 'zh'] as const) {
      const v = (title[lang] ?? '').trim();
      if (!v.endsWith(' - Neko Arcade')) {
        errors.push(`${id}（${lang}）：detail.title 必须以「 - Neko Arcade」结尾，请补上后缀，当前为：${v}`);
      }
    }
  }
  assert.equal(errors.length, 0, errors.join('\n'));
});
