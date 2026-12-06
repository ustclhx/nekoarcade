// nekoarcade.com 的站名在任何语言里都固定写「Neko Arcade」：日本小游戏站 Pawse 用「ネコアーケード」做入口，
// 我们不能写成它的样子（主人 12-04 定）。页面源稿、生成的页面、界面文字、主题里都不许出现「ネコアーケード」这类日文写法。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const site = join(import.meta.dirname, '..', 'sites', 'nekoarcade.com');
const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)])) : []);
// 只拦「猫的各种写法＋アーケード」这种站名写法；单独的「ネコ」「猫」不拦（收录的游戏标题和短评里可能本来就有猫题材）
const BAD = /(ネコ|ねこ|猫|ニャンコ|にゃんこ)[\s・･]*(アーケード|あーけーど)/;

test('nekoarcade.com 不出现「ネコアーケード」类写法', () => {
  for (const f of [...walk(join(site, 'gen')), ...walk(join(site, 'pages')), ...walk(join(site, 'theme'))]) {
    if (!/\.(md|json|html|css|js|ts)$/.test(f) || f.endsWith('nekoarcade-name.test.ts')) continue;
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => assert.ok(!BAD.test(line), `${f}:${i + 1} 出现了「${BAD.exec(line)?.[0]}」：站名固定写 Neko Arcade，不写成日文或中文`));
  }
});
