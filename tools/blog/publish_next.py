#!/usr/bin/env python3
"""Publish the next queued article (run every morning by .github/workflows/daily-blog.yml).

    python3 -I tools/blog/publish_next.py           # publish one
    python3 -I tools/blog/publish_next.py --check   # check every queued article, publish nothing

The oldest file in tools/blog/queue/ moves to tools/blog/posts/ with today's date (JST),
the blog is rebuilt, and every page is checked. If anything is wrong, all changes are
undone and nothing is published that day (exit 0, with a message), so a bad article
never goes live. The queue is fixed by hand and the next run tries again.
"""
import datetime, glob, html, importlib.util, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Q = os.path.join(ROOT, 'tools', 'blog', 'queue')
POSTS = os.path.join(ROOT, 'tools', 'blog', 'posts')
REQUIRED = ['slug', 'cat', 'title', 'description', 'lead', 'keywords', 'app', 'applabel', 'related', 'short', 'blurb']

spec = importlib.util.spec_from_file_location('blogbuild', os.path.join(ROOT, 'tools', 'blog', 'build.py'))
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)

def song_ids():
    return set(re.findall(r"id: '([\w-]+)'", open(os.path.join(ROOT, 'js', 'songs.js'), encoding='utf-8').read()))

def published_slugs():
    return {B.parse(f)['slug'] for f in glob.glob(os.path.join(POSTS, '*.md'))}

def check_post(path, ok_slugs, ids, pats):
    """Problems in one article, as a list of strings (empty = fine)."""
    errs = []
    try:
        p = B.parse(path)
    except Exception as e:
        return ['frontmatter: %s' % e]
    for k in REQUIRED:
        if k not in p or (k != 'related' and not str(p[k]).strip()):
            errs.append('missing %s' % k)
    if p.get('cat') not in [c[0] for c in B.CATS]:
        errs.append('bad cat %r' % p.get('cat'))
    if not re.fullmatch(r'[a-z0-9-]+', p.get('slug', '')):
        errs.append('bad slug')
    if len(p.get('description', '')) > 140:
        errs.append('description too long')
    body = p.get('body', '')
    if len(re.sub(r'\s', '', body)) < 600:
        errs.append('body too short')
    for g in re.findall(r'\[\[grid:(\w+)', body):
        if g not in pats:
            errs.append('unknown grid %s' % g)
    links = re.findall(r'\]\((/[^)\s]*)\)', body) + re.findall(r'\[\[app:([^|\]]+)', body) + [p.get('app', '')]
    for u in links:
        u = '/' + u if u.startswith('#') else u
        m = re.match(r'^/#game/([\w-]+)$', u)
        if m and m.group(1) not in ids:
            errs.append('unknown song %s' % u)
        m = re.match(r'^/blog/([\w-]+)/(#.*)?$', u)
        if m and m.group(1) not in ok_slugs:
            errs.append('link to unpublished article %s' % u)
        if not (u in ('/', '/blog/') or re.match(r'^/#(play|songs|lessons|settings|game/[\w-]+)$', u) or re.match(r'^/blog/[\w-]+/(#[\w-]+)?$', u)):
            errs.append('odd link %s' % u)
    try:
        out, _ = B.render(body, pats)
        if re.search(r'\[\[|\{\{|\*\*', out):
            errs.append('unrendered markup')
    except Exception as e:
        errs.append('render: %s' % e)
    return errs

def check_site():
    errs = []
    ids = song_ids()
    for f in glob.glob(os.path.join(ROOT, 'blog', '**', 'index.html'), recursive=True):
        s = open(f, encoding='utf-8').read()
        for g in re.findall(r'href="/#game/([\w-]+)"', s):
            if g not in ids:
                errs.append('%s: unknown song %s' % (f, g))
        for b in re.findall(r'href="/blog/([\w-]+)/', s):
            if not os.path.exists(os.path.join(ROOT, 'blog', b, 'index.html')):
                errs.append('%s: dead link %s' % (f, b))
        if '<h1>' not in s or s.count('<script type="application/ld+json">') < 2:
            errs.append('%s: page incomplete' % f)
    return errs

def jst_today():
    return (datetime.datetime.utcnow() + datetime.timedelta(hours=9)).strftime('%Y-%m-%d')

def main():
    pats = B.load_patterns(); ids = song_ids()
    queue = sorted(glob.glob(os.path.join(Q, '*.md')))
    if '--check' in sys.argv:
        ok = published_slugs(); bad = 0; seen = set()
        for f in queue:
            e = check_post(f, ok, ids, pats)
            slug = B.parse(f).get('slug') if not e or 'frontmatter' not in e[0] else None
            if slug in ok or slug in seen:
                e.append('slug already used')
            seen.add(slug)
            if e:
                bad += 1; print(os.path.basename(f), '->', '; '.join(e))
        print('%d queued, %d with problems' % (len(queue), bad))
        sys.exit(1 if bad else 0)
    if not queue:
        print('queue empty: nothing to publish'); return
    src = queue[0]
    e = check_post(src, published_slugs(), ids, pats)
    if e:
        print('SKIP %s: %s' % (os.path.basename(src), '; '.join(e))); return
    seq = max([B.parse(f)['seq'] for f in glob.glob(os.path.join(POSTS, '*.md'))] + [0]) + 1
    raw = open(src, encoding='utf-8').read()
    raw = re.sub(r'^date:.*\n', '', raw, flags=re.M)
    raw = raw.replace('---\n', '---\ndate: %s\nseq: %d\n' % (jst_today(), seq), 1)
    dst = os.path.join(POSTS, 'd%03d-%s' % (seq, os.path.basename(src).split('-', 1)[-1]))
    open(dst, 'w', encoding='utf-8').write(raw)
    os.remove(src)
    try:
        B.build()
        errs = check_site()
        if errs:
            raise RuntimeError('; '.join(errs[:5]))
    except Exception as ex:
        subprocess.run(['git', 'checkout', '--', '.'], cwd=ROOT)
        subprocess.run(['git', 'clean', '-fdq', '--', 'blog', 'tools/blog'], cwd=ROOT)
        print('SKIP (undone): %s' % ex); return
    print('PUBLISHED %s (%d left in queue)' % (B.parse(dst)['slug'], len(queue) - 1))

if __name__ == '__main__':
    main()
