import { useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BlogCardPost } from '@/src/lib/astro-blog';
import { isTechnicalPost, journalDate } from '@/src/lib/journal';
import StoryFeature from './StoryFeature';

const categories = [
  { value: 'stories', label: '成长故事' },
  { value: 'tech', label: '技术笔记' },
  { value: 'all', label: '全部' },
] as const;

export default function BlogList({ posts }: { posts: BlogCardPost[] }) {
  const [category, setCategory] = useState<typeof categories[number]['value']>('stories');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const group = useMemo(() => posts.filter((post) => category === 'all' || isTechnicalPost(post) === (category === 'tech')), [posts, category]);
  const tags = [...new Set(group.flatMap((post) => post.tags))];
  const search = query.trim().toLowerCase();
  const filtered = group.filter((post) => (!tag || post.tags.includes(tag))
    && (!search || post.title.toLowerCase().includes(search) || post.summary.toLowerCase().includes(search)));
  const filtering = Boolean(tag || search);
  const featured = !filtering ? filtered[0] : undefined;
  const entries = featured ? filtered.slice(1) : filtered;
  const multipleYears = new Set(posts.map((post) => post.date.slice(0, 4))).size > 1;

  function toggleSearch() {
    if (searchOpen) {
      setQuery('');
      setSearchOpen(false);
      trigger.current?.focus();
    } else {
      setSearchOpen(true);
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  return (
    <div className="journal-index">
      <header className="page-title-row">
        <div className="illustrated-title">
          <img src="/artwork/album.webp" width="78" height="72" alt="" />
          <h1 className="page-heading">成长日志</h1>
        </div>
        <Button variant="ghost" size="icon" className="sm:hidden" ref={trigger}
          aria-controls="journal-search" aria-expanded={searchOpen} aria-label={searchOpen ? '关闭搜索' : '打开搜索'} onClick={toggleSearch}>
          {searchOpen ? <X size={20} /> : <Search size={20} />}
        </Button>
        <div id="journal-search" className={`relative w-full sm:block sm:w-72 ${!searchOpen ? 'hidden' : ''}`}>
          <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input ref={input} type="search" value={query} aria-label="搜索文章" placeholder="搜索文章标题或摘要"
            className="h-11 rounded-full border-border bg-white px-10 shadow-none"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape' && searchOpen) toggleSearch(); }} />
          {query && <button type="button" aria-label="清除搜索" className="absolute inset-y-0 right-0 grid w-10 place-items-center"
            onClick={() => { setQuery(''); input.current?.focus(); }}><X size={16} /></button>}
        </div>
      </header>
      <nav className="chapter-tabs mt-4 sm:mt-5" aria-label="日志分类">
        {categories.map(({ value, label }) => (
          <button type="button" key={value} aria-pressed={category === value} onClick={() => { setCategory(value); setTag(null); }}>
            {label}
          </button>
        ))}
      </nav>
      {featured && <StoryFeature post={featured} />}
      <section aria-label="浏览成长日志">
        <div className="journal-filters">
          <div className="journal-tags scrollbar-hide" role="group" aria-label="按标签筛选">
            {[null, ...tags].map((item) => (
              <button key={item ?? 'all'} aria-pressed={item === tag} onClick={() => setTag(tag === item ? null : item)}>
                {item || '全部标签'}
              </button>
            ))}
          </div>
          <span className="shrink-0 text-sm text-muted-foreground" aria-live="polite">{filtered.length} 篇</span>
        </div>
        {entries.map((post) => (
          <a key={post.slug} className="journal-entry" href={`/blog/${post.slug}`}>
            <time dateTime={post.date}>{multipleYears && `${post.date.slice(0, 4)}年`}{journalDate(post.date)}</time>
            <div>
              <h2>{post.title}</h2>
              <p>{post.summary}</p>
            </div>
            <span>{post.readingTime} 分钟阅读</span>
          </a>
        ))}
        {!filtered.length && (
          <div className="grid justify-items-center gap-3 py-14 text-center">
            <p className="font-semibold">{filtering ? '没有找到匹配的文章' : '这个分类还没有文章'}</p>
            {filtering && <Button variant="outline" onClick={() => { setQuery(''); setTag(null); }}>清除筛选</Button>}
          </div>
        )}
      </section>
    </div>
  );
}
