import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

// The page header already prints the series name and chapter title together.
function omitRepeatedChapterTitle() {
  return (tree, file) => {
    const first = tree.children[0];
    if (first?.type !== 'heading' || first.depth !== 1 || first.children.length !== 1) return;
    const title = file.data.astro?.frontmatter?.title;
    const chapter = first.children[0];
    if (chapter.type === 'text' && title?.replace(/^《[^》]+》\s*/, '') === chapter.value) {
      tree.children.shift();
    }
  };
}

export default defineConfig({
  output: 'server',
  adapter: vercel(),
  integrations: [react()],
  markdown: {
    remarkPlugins: [omitRepeatedChapterTitle],
    shikiConfig: { theme: 'github-light', wrap: false },
  },
  vite: {
    server: {
      watch: {
        ignored: ['**/.npm-cache/**', '**/.pnpm-store/**', '**/.vercel/**', '**/.workbuddy/**', '**/test-results/**', '**/playwright-report/**'],
      },
    },
    build: {
      target: 'safari13',
    },
    resolve: {
      alias: {
        '@': new URL('.', import.meta.url).pathname,
      },
    },
  },
});
