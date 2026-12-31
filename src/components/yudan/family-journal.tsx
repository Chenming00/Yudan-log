import { ArrowRight, ChevronRight, Mail } from 'lucide-react';
import type { BlogCardPost } from '@/src/lib/astro-blog';
import { journalDate, storyArt } from '@/src/lib/journal';

const coverDescriptions = {
  '/yudan-boat.webp': '鱼蛋和咪咪坐在纸船上晒太阳',
  '/yudan-crawl.webp': '鱼蛋和咪咪一起追蝴蝶',
  '/yudan-steps.webp': '咪咪陪鱼蛋学走路',
  '/yudan-school.webp': '咪咪和小鸟陪着背上书包的鱼蛋',
};

export function TodayCover({ today, age }: { today: string; age: number }) {
  const stage = storyArt(today);
  const inBoat = stage === '/yudan-boat.webp';
  return (
    <div className={`today-cover ${inBoat ? 'cover-pond' : 'cover-meadow'}`}>
      <picture>
        {inBoat && <source media="(max-width: 639px)" srcSet="/artwork/pond-mobile.webp" />}
        <img className="cover-art" src={inBoat ? '/artwork/pond.webp' : stage} fetchPriority="high"
          alt={coverDescriptions[stage]} />
      </picture>
      <div className="cover-message">
        <h1>你好呀<span>，</span>鱼蛋
          <svg className="ink-heart" width="38" height="36" viewBox="0 0 44 41" aria-hidden="true">
            <path d="M17 35C13 27 1 15 5 8C8 3 16 6 21 16C26 4 36 1 39 7C43 15 24 28 17 35Z" />
            <path d="M18 36C17 33 5 21 4 13M21 15C26 5 36 1 39 8" />
          </svg>
        </h1>
        <p>{age ? <>我们已经相伴 <strong>{age}</strong> 天啦</> : '今天，我们终于见面啦'}</p>
        <a className="letter-link" href="/about#letter"><Mail size={18} />爸爸写给你的信<ChevronRight size={16} /></a>
      </div>
    </div>
  );
}

// The short lines on the three illustrated entries come from their original stories.
const keepsakes: Record<string, { art: string; excerpt: string }> = {
  'yudan-birth-story': { art: 'birth', excerpt: '亲爱的鱼蛋，这是你来到我们身边的故事。' },
  '28-week-prenatal-checkup-record': { art: 'letter', excerpt: '今天又见到宝宝啦。' },
  '00-prologue-a-sister-named-athena': { art: 'athena', excerpt: '在你还没来到这个世界的时候，我们家已经有一位小公主了。' },
};

export function FamilyJournal({ stories, today }: { stories: BlogCardPost[]; today: string }) {
  return (
    <section className="family-journal" aria-label="成长日志">
      <div className="journal-heading">
        <h2>成长日志</h2>
        <a href="/blog" className="text-link">全部日志<ArrowRight size={16} /></a>
      </div>
      {stories.map((story) => {
        const print = keepsakes[story.slug];
        const title = story.title.split('｜')[0];
        const date = (story.date.slice(0, 4) !== today.slice(0, 4) ? story.date.slice(0, 4) + '年' : '') + journalDate(story.date);
        return (
          <a key={story.slug} href={`/blog/${story.slug}`} className="journal-memory">
            <div className="memory-art">
              <img src={`/artwork/${print?.art ?? 'album'}.webp`} alt="" width="144" height="104" />
            </div>
            <div className="memory-copy">
              <time dateTime={story.date}>{date}</time>
              <h3>{title}</h3>
              <p>{print?.excerpt ?? story.summary}</p>
            </div>
            <ChevronRight size={18} className="memory-arrow" aria-hidden="true" />
          </a>
        );
      })}
    </section>
  );
}
