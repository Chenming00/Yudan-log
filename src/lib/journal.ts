import { YUDAN_BIRTHDAY } from './yudan-profile';
import type { BlogCardPost } from './astro-blog';

const technicalTags = new Set(['技术笔记', 'API 教程', '开发工具', '项目介绍', '产品日志', 'Markdown', 'AI', 'Next.js']);

export function isTechnicalPost(post: BlogCardPost) {
  return post.tags.some((tag) => technicalTags.has(tag));
}

export function journalDate(date: string) {
  const [, month, day] = date.split('-');
  return Number(month) + '月' + Number(day) + '日';
}

// The artwork follows calendar months, independently of measured growth.
export function storyArt(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [birthYear, birthMonth, birthDay] = YUDAN_BIRTHDAY.split('-').map(Number);
  const age = (year - birthYear) * 12 + month - birthMonth - Number(day < birthDay);
  if (age >= 36) return '/yudan-school.webp';
  if (age >= 12) return '/yudan-steps.webp';
  if (age >= 6) return '/yudan-crawl.webp';
  return '/yudan-boat.webp';
}
