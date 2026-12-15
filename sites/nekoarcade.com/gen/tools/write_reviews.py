# 写一批短评：python3 gen/tools/write_reviews.py <批次文件.py>
# 详情页正文里的评论区链接写 COMMENTS_URL，这里换成收录表里这一款的第一个评论来源，不手写网址
# 批次文件里定义 R = { id: { 'blurb': {en,ja,zh}, 'detail': {...可选} } } 和收录日期 ADDED（不写是 2026-12-04），这里补上收录日期和模型分组后存成 gen/reviews/<id>.json
import json, re, sys, os, runpy
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # gen/
root = os.path.dirname(os.path.dirname(os.path.dirname(here)))  # 仓库根目录
plays = {}
for f in ('catalog-en.jsonl', 'catalog-ja.jsonl'):
    for l in open(os.path.join(root, 'catalog', f)):
        if l.strip():
            g = json.loads(l); plays[g['id']] = g
B = runpy.run_path(sys.argv[1])
R = B['R']
for gid, v in R.items():
    g = plays[gid]
    assert g['status'] == 'ok', gid
    out = {'added': B.get('ADDED', '2026-12-04'), 'group': [k for k, w in (('claude', 'claude'), ('astra', 'astra')) if w in g['model'].lower()], 'blurb': v['blurb']}
    d = v.get('detail')
    if d:
        src = ((g.get('community') or {}).get('sources') or [g['url']])[0]
        s = json.dumps(d, ensure_ascii=False)
        d = json.loads(s.replace('COMMENTS_URL', src))
        out['detail'] = d
    json.dump(out, open(os.path.join(here, 'reviews', f'{gid}.json'), 'w'), ensure_ascii=False, indent=2)
print(len(R), 'written')
