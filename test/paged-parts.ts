// 三语 /new、/claude-games 的第 2、3 页（事项 156 审查第二轮）：翻页照旧带原来的正文、常见问题和结构化数据
export const PAGED = ['', '/ja', '/zh'].flatMap((l) => ['/new', '/claude-games'].flatMap((p) => [2, 3].map((n) => `${l}${p}/page/${n}`)));
export const pagedParts = (html: string) => ({
  prose: /<section class="wrap prose-wrap">[\s\S]*?<\/section>/.exec(html)?.[0] ?? '',
  faq: /<section class="wrap faq">[\s\S]*?<\/section>/.exec(html)?.[0] ?? '',
  jsonld: [...html.matchAll(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g)].map((m) => m[0]),
});
