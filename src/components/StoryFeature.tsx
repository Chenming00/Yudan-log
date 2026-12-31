import type { BlogCardPost } from '@/src/lib/astro-blog';
import { isTechnicalPost, journalDate, storyArt } from '@/src/lib/journal';

export default function StoryFeature({ post }: { post: BlogCardPost }) {
  const illustrated = !isTechnicalPost(post);
  const birthStory = post.slug === 'yudan-birth-story';
  return (
    <a href={`/blog/${post.slug}`} className={`story-feature journal-story ${illustrated ? '' : 'story-note'}`}>
      <div className="story-copy">
        <div className="story-meta">
          <time dateTime={post.date}>{journalDate(post.date)}</time>
          <span>{post.readingTime} 分钟阅读</span>
        </div>
        <h2>{post.title}</h2>
        <p>{birthStory ? '“亲爱的鱼蛋，这是你来到我们身边的故事。”' : post.summary}</p>
      </div>
      {illustrated && <img alt="" width="1248" height="462" src={storyArt(post.date)} />}
    </a>
  );
}
