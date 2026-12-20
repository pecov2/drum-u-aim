#!/usr/bin/env python3
"""U-AIM DRUM blog builder.

Reads tools/blog/posts/*.md and writes blog/<slug>/index.html, blog/index.html
and the /blog/ entries of sitemap.xml. Run from anywhere:
    python3 -I tools/blog/build.py
Rhythm figures ([[grid:NAME]]) are drawn from the patterns in js/songs.js, so a
figure always matches what the app plays.
"""
import html, json, os, re, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
POSTS = os.path.join(ROOT, 'tools', 'blog', 'posts')
OUT = os.path.join(ROOT, 'blog')
SITE = 'https://drum.u-aim.com'
CSSV = '2'

CATS = [
    ('start', 'はじめる', 'ドラムを始めたばかりの人へ。セットの名前、持ち方、最初の練習。'),
    ('beat', '基本のリズム', '8ビート、16ビート、4つ打ち、シャッフル。まず体に入れたいリズム。'),
    ('tech', 'テクニック', 'フィルイン、ゴーストノート、ツーバス。曲を叩けるようになる技。'),
    ('practice', '練習のしかた', 'メトロノーム、テンポの上げ方、リズム感。上達を早める練習法。'),
    ('gear', '電子ドラムと道具', '電子ドラムをパソコンにつなぐ、遅れをなくす、録音して残す。'),
]

# ---------------------------------------------------------------- patterns from songs.js
def load_patterns():
    src = open(os.path.join(ROOT, 'js', 'songs.js'), encoding='utf-8').read()
    body = src[src.index('const P = {'):src.index('};', src.index('const P = {'))]
    pats = {}
    for m in re.finditer(r"^\s*(\w+)\s*:\s*\{(.*)\},?\s*$", body, re.M):
        name, inner = m.group(1), m.group(2)
        rows = {}
        for r in re.finditer(r"(\w+)\s*:\s*((?:'[^']*'\s*\+?\s*)+)", inner):
            rows[r.group(1)] = ''.join(re.findall(r"'([^']*)'", r.group(2)))
        pats[name] = rows
    return pats

ROWS = [  # key in songs.js, label, keyboard, colour
    ('cr', 'クラッシュ', 'W', '#ffb81c'),
    ('rd', 'ライド', 'I', '#ff8a1f'),
    ('rb', 'ライドベル', 'O', '#ff8a1f'),
    ('ho', 'ハイハット(開)', 'E', '#14bfae'),
    ('hh', 'ハイハット', 'D', '#14bfae'),
    ('sn', 'スネア', 'F', '#ff4f5e'),
    ('rm', 'クロススティック', 'G', '#ff4f5e'),
    ('t1', 'ハイタム', 'J', '#3d8bff'),
    ('t2', 'ロータム', 'K', '#7b61ff'),
    ('t3', 'フロアタム', 'L', '#c04dff'),
    ('bd', 'キック', 'Space', '#ff6a2b'),
    ('hp', 'ハイハットペダル', 'S', '#14bfae'),
]

def grid_html(pats, name, caption):
    p = pats[name]
    n = max(len(v) for v in p.values())
    trip = n % 12 == 0 and n % 16 != 0
    per = 3 if trip else 4
    heads = []
    for i in range(n):
        beat, sub = divmod(i, per)
        heads.append(str(beat + 1) if sub == 0 else ('&' if (not trip and sub == 2) else '・'))
    out = ['<figure class="groove" style="--n:%d">' % n]
    out.append('<div class="g-row g-head"><span class="g-lab"></span>' + ''.join('<i class="%s">%s</i>' % ('b' if (i % per == 0) else '', html.escape(h)) for i, h in enumerate(heads)) + '</div>')
    for key, lab, kb, col in ROWS:
        if key not in p:
            continue
        cells = []
        for i, ch in enumerate(p[key].ljust(n, '.')):
            cls = {'x': 'on', 'X': 'on acc', 'o': 'on gh'}.get(ch, '')
            if i % per == 0:
                cls += ' b'
            cells.append('<i class="%s"></i>' % cls.strip())
        out.append('<div class="g-row" style="--c:%s"><span class="g-lab">%s<kbd>%s</kbd></span>%s</div>' % (col, lab, kb, ''.join(cells)))
    allc = ''.join(p.values())
    leg = '色のついたマス=叩く' + ('、白い点=強く(アクセント)' if 'X' in allc else '') + ('、枠だけ=ごく小さく(ゴースト)' if 'o' in allc else '')
    out.append('<figcaption>%s<small>%s。%s。</small></figcaption></figure>' % (html.escape(caption), '1小節を3連符で12に分けた図' if trip else '1小節を16分音符で16に分けた図', leg))
    return '\n'.join(out)

# ---------------------------------------------------------------- tiny markdown
def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'\{\{(.+?)\}\}', r'<kbd>\1</kbd>', s)
    def link(m):
        t, u = m.group(1), m.group(2)
        ext = u.startswith('http') and not u.startswith(SITE)
        return '<a href="%s"%s>%s</a>' % (html.escape(u, quote=True), ' rel="noopener" target="_blank"' if ext else '', t)
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, s)
    return s

def app_cta(spec):
    parts = spec.split('|')
    href, label = parts[0], parts[1]
    sub = parts[2] if len(parts) > 2 else ''
    if href.startswith('#'):
        href = '/' + href
    return ('<a class="cta-app" href="%s"><span class="cta-ic" aria-hidden="true"></span><span class="cta-t"><b>%s</b>%s</span><span class="cta-go" aria-hidden="true">→</span></a>'
            % (html.escape(href, quote=True), inline(label), ('<small>%s</small>' % inline(sub)) if sub else ''))

def render(md, pats):
    lines = md.strip('\n').split('\n')
    out, para, i, toc = [], [], 0, []
    def flush():
        if para:
            out.append('<p>%s</p>' % inline(' '.join(para)).replace(' 　', ''))
            para.clear()
    while i < len(lines):
        ln = lines[i].rstrip()
        if not ln.strip():
            flush(); i += 1; continue
        m = re.match(r'\[\[(\w+):(.+)\]\]$', ln.strip())
        if m:
            flush()
            kind, arg = m.group(1), m.group(2)
            if kind == 'grid':
                name, _, cap = arg.partition('|')
                out.append(grid_html(pats, name, cap or ''))
            elif kind == 'app':
                out.append(app_cta(arg))
            i += 1; continue
        if ln.startswith('## '):
            flush(); t = ln[3:].strip(); hid = 's%d' % (len(toc) + 1); toc.append((hid, t))
            out.append('<h2 id="%s">%s</h2>' % (hid, inline(t))); i += 1; continue
        if ln.startswith('### '):
            flush(); out.append('<h3>%s</h3>' % inline(ln[4:].strip())); i += 1; continue
        if ln.startswith('> '):
            flush(); buf = []
            while i < len(lines) and lines[i].startswith('> '):
                buf.append(lines[i][2:]); i += 1
            out.append('<aside class="tip"><p>%s</p></aside>' % inline(' '.join(buf))); continue
        if re.match(r'^- ', ln):
            flush(); items = []
            while i < len(lines) and lines[i].startswith('- '):
                items.append(lines[i][2:]); i += 1
            out.append('<ul>%s</ul>' % ''.join('<li>%s</li>' % inline(x) for x in items)); continue
        if re.match(r'^\d+\. ', ln):
            flush(); items = []
            while i < len(lines) and re.match(r'^\d+\. ', lines[i]):
                items.append(re.sub(r'^\d+\. ', '', lines[i])); i += 1
            out.append('<ol>%s</ol>' % ''.join('<li>%s</li>' % inline(x) for x in items)); continue
        if ln.startswith('|'):
            flush(); rows = []
            while i < len(lines) and lines[i].startswith('|'):
                cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-+:?', c) for c in cells):
                    rows.append(cells)
                i += 1
            head, body = rows[0], rows[1:]
            out.append('<div class="tbl"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (
                ''.join('<th>%s</th>' % inline(c) for c in head),
                ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % inline(c) for c in r) for r in body)))
            continue
        para.append(ln.strip()); i += 1
    flush()
    return '\n'.join(out), toc

def parse(path):
    raw = open(path, encoding='utf-8').read()
    m = re.match(r'---\n(.*?)\n---\n(.*)$', raw, re.S)
    meta = {}
    for ln in m.group(1).split('\n'):
        k, _, v = ln.partition(':')
        meta[k.strip()] = v.strip()
    meta['body'] = m.group(2)
    meta['related'] = [x.strip() for x in meta.get('related', '').split(',') if x.strip()]
    meta['order'] = int(meta.get('order', '99'))
    meta['seq'] = int(meta.get('seq', '0'))
    return meta

# ---------------------------------------------------------------- page chrome
MARK = '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="22" r="13" fill="none" stroke="currentColor" stroke-width="3"/><ellipse cx="20" cy="16" rx="13" ry="5" fill="currentColor" opacity=".35"/><path d="M5 4 L19 15 M35 4 L21 15" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>'

def head(title, desc, url, ld, ogtype='article'):
    return '''<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>%(t)s</title>
<meta name="description" content="%(d)s">
<link rel="canonical" href="%(u)s">
<meta name="theme-color" content="#ffffff">
<meta name="color-scheme" content="light">
<meta property="og:type" content="%(ot)s">
<meta property="og:site_name" content="U-AIM DRUM">
<meta property="og:title" content="%(t)s">
<meta property="og:description" content="%(d)s">
<meta property="og:url" content="%(u)s">
<meta property="og:image" content="%(s)s/og.png?v=2">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@500;700;800&family=Nunito:wght@700;800;900&display=swap">
<link rel="stylesheet" href="/blog/blog.css?v=%(cv)s">
%(ld)s
</head>
<body>
<a class="skip" href="#main">本文へ移動</a>
<header class="top">
  <a class="brand" href="/" aria-label="U-AIM DRUM トップ">%(mark)s<span class="brand-t"><b>U-AIM <em>DRUM</em></b><small>ブラウザで叩けるドラム</small></span></a>
  <nav class="tabs" aria-label="メニュー">
    <a href="/#play">叩く</a><a href="/#songs">曲</a><a href="/#lessons">レッスン</a><a href="/blog/" aria-current="page">記事</a>
  </nav>
  <a class="btn primary small go-app" href="/">アプリを開く</a>
</header>
''' % {'t': html.escape(title), 'd': html.escape(desc), 'u': url, 'ot': ogtype, 's': SITE, 'cv': CSSV,
       'ld': '\n'.join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in ld),
       'mark': MARK}

FOOT = '''<footer class="foot">
  <div class="foot-in">
    <p class="foot-brand">U-AIM <em>DRUM</em></p>
    <p>ドラムの練習に役立つ記事と、ブラウザで叩けるドラムアプリ。リズムの図はアプリのレッスンと同じパターンから作っています。</p>
    <nav aria-label="U-AIM DRUM"><a href="/">アプリ</a><a href="/#songs">曲</a><a href="/#lessons">レッスン</a><a href="/blog/">記事一覧</a></nav>
    <nav aria-label="U-AIMのサイト"><a href="https://u-aim.com/">U-AIM</a><a href="https://shogi.u-aim.com/">詰将棋</a><a href="https://lang.u-aim.com/">ことばラボ</a><a href="https://spirit.u-aim.com/">Myon</a><a href="https://aim.u-aim.com/">AIM UNIVERSITY</a><a href="https://app.u-aim.com/">U-AIM APP</a></nav>
    <p class="copy">© U-AIM</p>
  </div>
</footer>
<script src="/ads.js" defer></script>
</body>
</html>
'''

def jdate(d):
    y, m, dd = d.split('-')
    return '%d年%d月%d日' % (int(y), int(m), int(dd))

def card(p, cls='card'):
    return ('<a class="%s" href="/blog/%s/"><span class="c-cat">%s</span><b>%s</b><span class="c-d">%s</span></a>'
            % (cls, p['slug'], dict((c[0], c[1]) for c in CATS)[p['cat']], html.escape(p['title']), html.escape(p['description'])))

def build():
    pats = load_patterns()
    posts = [parse(os.path.join(POSTS, f)) for f in sorted(os.listdir(POSTS)) if f.endswith('.md')]
    bys = {p['slug']: p for p in posts}
    catname = dict((c[0], c[1]) for c in CATS)
    for p in posts:
        assert p['cat'] in catname, p['slug']
        p['related'] = [r for r in p['related'] if r in bys and r != p['slug']]  # a link to a post that isn't out yet is dropped
    posts.sort(key=lambda p: (CATS.index(next(c for c in CATS if c[0] == p['cat'])), p['order']))
    for idx, p in enumerate(posts):
        body, toc = render(p['body'], pats)
        url = '%s/blog/%s/' % (SITE, p['slug'])
        upd = p.get('updated', p['date'])
        ld = [
            {'@context': 'https://schema.org', '@type': 'BlogPosting', 'headline': p['title'], 'description': p['description'],
             'datePublished': p['date'] + 'T09:00:00+09:00', 'dateModified': upd + 'T09:00:00+09:00', 'inLanguage': 'ja',
             'mainEntityOfPage': url, 'url': url, 'image': SITE + '/og.png?v=2',
             'author': {'@type': 'Organization', 'name': 'U-AIM', 'url': 'https://u-aim.com/'},
             'publisher': {'@type': 'Organization', 'name': 'U-AIM', 'url': 'https://u-aim.com/', 'logo': {'@type': 'ImageObject', 'url': SITE + '/icon-512.png'}},
             'isPartOf': {'@type': 'Blog', 'name': 'U-AIM DRUM 記事', 'url': SITE + '/blog/'},
             'articleSection': catname[p['cat']], 'keywords': p.get('keywords', '')},
            {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': 'U-AIM DRUM', 'item': SITE + '/'},
                {'@type': 'ListItem', 'position': 2, 'name': '記事', 'item': SITE + '/blog/'},
                {'@type': 'ListItem', 'position': 3, 'name': p['title'], 'item': url}]},
        ]
        rel = [bys[r] for r in p['related']]
        prev = posts[idx - 1] if idx > 0 else None
        nxt = posts[idx + 1] if idx + 1 < len(posts) else None
        tochtml = ''
        if len(toc) >= 3:
            tochtml = '<nav class="toc" aria-label="この記事の目次"><p>目次</p><ol>%s</ol></nav>' % ''.join('<li><a href="#%s">%s</a></li>' % (h, inline(t)) for h, t in toc)
        page = head(p['title'] + ' | U-AIM DRUM', p['description'], url, ld)
        page += '''<main id="main" class="post">
<nav class="crumbs" aria-label="現在地"><a href="/">U-AIM DRUM</a><span>/</span><a href="/blog/">記事</a><span>/</span><a href="/blog/#%(cat)s">%(catn)s</a></nav>
<article>
<header class="post-head">
  <p class="kicker">%(catn)s</p>
  <h1>%(title)s</h1>
  <p class="lead">%(lead)s</p>
  <p class="meta"><time datetime="%(date)s">%(jd)s</time>%(upd)s</p>
</header>
%(toc)s
<div class="prose">
%(body)s
</div>
</article>
<section class="try">
  <h2>読んだら、すぐ叩いてみよう</h2>
  <p>U-AIM DRUMは、開いてすぐ叩けるブラウザのドラムです。キーボード・スマホのタップ・USBの電子ドラムで、登録なし・無料で使えます。</p>
  <div class="try-btns">%(cta)s<a class="btn big" href="/#lessons">レッスン一覧</a></div>
</section>
%(rel)s
<nav class="pn" aria-label="前後の記事">%(prev)s%(next)s</nav>
</main>
''' % {'cat': p['cat'], 'catn': catname[p['cat']], 'title': html.escape(p['title']), 'lead': inline(p.get('lead', p['description'])),
       'date': p['date'], 'jd': jdate(p['date']), 'upd': ('<span>更新 %s</span>' % jdate(upd)) if upd != p['date'] else '',
       'toc': tochtml, 'body': body,
       'cta': '<a class="btn primary big" href="%s">%s</a>' % (html.escape(('/' + p['app']) if p.get('app', '').startswith('#') else p.get('app', '/'), quote=True), html.escape(p.get('applabel', 'アプリで叩く'))),
       'rel': ('<section class="related"><h2>あわせて読みたい</h2><div class="cards">%s</div></section>' % ''.join(card(r) for r in rel)) if rel else '',
       'prev': ('<a class="pn-prev" href="/blog/%s/"><small>前の記事</small>%s</a>' % (prev['slug'], html.escape(prev['title']))) if prev else '<span></span>',
       'next': ('<a class="pn-next" href="/blog/%s/"><small>次の記事</small>%s</a>' % (nxt['slug'], html.escape(nxt['title']))) if nxt else '<span></span>'}
        page += FOOT
        d = os.path.join(OUT, p['slug'])
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(page)

    # index
    url = SITE + '/blog/'
    ld = [{'@context': 'https://schema.org', '@type': 'Blog', 'name': 'U-AIM DRUM 記事', 'url': url, 'inLanguage': 'ja',
           'description': 'ドラム初心者のための叩き方・練習方法・電子ドラムの使い方。',
           'publisher': {'@type': 'Organization', 'name': 'U-AIM', 'url': 'https://u-aim.com/'},
           'blogPost': [{'@type': 'BlogPosting', 'headline': p['title'], 'url': '%s/blog/%s/' % (SITE, p['slug']), 'datePublished': p['date']} for p in posts]},
          {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
              {'@type': 'ListItem', 'position': 1, 'name': 'U-AIM DRUM', 'item': SITE + '/'},
              {'@type': 'ListItem', 'position': 2, 'name': '記事', 'item': url}]}]
    page = head('ドラムの叩き方・練習方法の記事一覧 | U-AIM DRUM', 'ドラム初心者のための記事。8ビートの叩き方、練習方法、リズム感の鍛え方、電子ドラムをパソコンにつなぐ方法まで。読んだらそのままブラウザのドラムで叩けます。', url, ld, 'website')
    secs = []
    for cid, cn, cd in CATS:
        ps = [p for p in posts if p['cat'] == cid]
        if not ps:
            continue
        secs.append('<section class="cat" id="%s"><h2>%s</h2><p>%s</p><div class="cards">%s</div></section>' % (cid, cn, cd, ''.join(card(p) for p in ps)))
    chips = ''.join('<a href="#%s">%s</a>' % (c[0], c[1]) for c in CATS)
    newest = sorted(posts, key=lambda p: (p['date'], p.get('seq', 0)), reverse=True)
    latest = [p for p in newest if p.get('seq')][:6]
    newsec = ''
    if latest:
        newsec = '<section class="cat" id="new"><h2>新着</h2><p>毎朝1本ずつ、新しい記事を足しています。</p><div class="cards">%s</div></section>' % ''.join(
            card(p).replace('<span class="c-cat">', '<span class="c-cat"><time datetime="%s">%s</time> ・ ' % (p['date'], jdate(p['date'])), 1) for p in latest)
    page += '''<main id="main" class="blog-index">
<header class="idx-head">
  <p class="kicker">Drum Guide</p>
  <h1>ドラムの叩き方と練習の記事</h1>
  <p class="lead">はじめての8ビートから、ゴーストノート、電子ドラムをパソコンにつなぐ方法まで。どの記事にもリズムの図とアプリへのリンクがあるので、読んだらすぐに叩いて確かめられます。</p>
  <nav class="chips" aria-label="カテゴリー">%s</nav>
</header>
%s
%s
<section class="try">
  <h2>まずは1回叩いてみる</h2>
  <p>U-AIM DRUMはブラウザで開くだけで叩けます。パソコンならキーボードの{F}でスネア、Spaceでキック。</p>
  <div class="try-btns"><a class="btn primary big" href="/">ドラムを叩く</a><a class="btn big" href="/#game/l1-1">はじめての8ビート</a></div>
</section>
</main>
''' % (chips, newsec, '\n'.join(secs))
    page = page.replace('{F}', '<kbd>F</kbd>')
    page += FOOT
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(page)

    # sitemap: keep every non-blog url, then the blog
    sm = os.path.join(ROOT, 'sitemap.xml')
    src = open(sm, encoding='utf-8').read()
    keep = [m for m in re.findall(r'<url>.*?</url>', src, re.S) if '/blog/' not in m]
    blog = ['<url><loc>%s/blog/</loc><lastmod>%s</lastmod></url>' % (SITE, max(p.get('updated', p['date']) for p in posts))]
    blog += ['<url><loc>%s/blog/%s/</loc><lastmod>%s</lastmod></url>' % (SITE, p['slug'], p.get('updated', p['date'])) for p in posts]
    open(sm, 'w', encoding='utf-8').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  %s\n</urlset>\n' % '\n  '.join(keep + blog))
    # the guide cards on the app's top page: the newest daily posts first, then the core posts
    ip = os.path.join(ROOT, 'index.html')
    top = open(ip, encoding='utf-8').read()
    a, b = '<!-- blog-guide:start -->', '<!-- blog-guide:end -->'
    if a in top and b in top:
        core = [bys[x] for x in ('8beat', 'how-to-start', 'edrum-pc', 'rhythm-sense', 'fill-in', 'home-practice') if x in bys]
        pick = []
        for p in latest[:3] + core:
            if p not in pick:
                pick.append(p)
        pick = pick[:6]
        cards = '\n'.join('        <section><h2><span>%02d</span><a href="/blog/%s/">%s</a></h2><p>%s</p></section>' % (
            i + 1, p['slug'], html.escape(p.get('short') or p['title'].split('｜')[0]), html.escape(p.get('blurb') or p['description'])) for i, p in enumerate(pick))
        guide = '''%s
    <section class="keys-help guide">
      <h2>ドラムの練習記事</h2>
      <div class="features" style="margin:0 0 18px">
%s
      </div>
      <a class="btn" href="/blog/">記事をすべて見る(%d本)</a>
    </section>
    %s''' % (a, cards, len(posts), b)
        top = top[:top.index(a)] + guide + top[top.index(b) + len(b):]
        open(ip, 'w', encoding='utf-8').write(top)
    print('built %d posts' % len(posts))

if __name__ == '__main__':
    build()
