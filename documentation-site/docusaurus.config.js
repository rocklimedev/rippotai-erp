import path from 'node:path';
import { themes } from 'prism-react-renderer';
import { categories, description, docsDir, docRoute, origin, slash } from './site-content.mjs';
import { parseMarkdown, remarkContentLinks, textOf } from './scripts/content-links.mjs';

export default {
  title: 'INOS Documentation',
  tagline: description,
  url: origin,
  baseUrl: '/',
  trailingSlash: true,
  favicon: 'img/rippotai-favicon.png',
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  staticDirectories: ['static', '.generated/static'],
  i18n: { defaultLocale: 'en', locales: ['en'] },
  markdown: {
    format: 'detect',
    mermaid: true,
    hooks: { onBrokenMarkdownLinks: 'throw', onBrokenMarkdownImages: 'throw' },
    async parseFrontMatter(params) {
      const result = await params.defaultParseFrontMatter(params);
      const relative = slash(path.relative(docsDir, path.resolve(params.filePath)));
      if (relative.startsWith('../')) return result;
      result.frontMatter.slug ??= docRoute(relative).replace(/\/$/, '');
      const first = parseMarkdown(result.content).children.find((node) => node.type === 'paragraph');
      const summary = first ? textOf(first).replace(/\s+/g, ' ').trim() : description;
      result.frontMatter.description ??= summary.length > 155 ? `${summary.slice(0, 152)}…` : summary;
      return result;
    },
  },
  presets: [
    ['classic', {
      docs: {
        path: '../documentation',
        routeBasePath: '/',
        sidebarPath: './sidebars.js',
        async sidebarItemsGenerator(args) {
          const items = await args.defaultSidebarItemsGenerator(args);
          const guide = categories().find(({ name }) => name === args.item.dirName)?.entry;
          if (!guide || items.length < 2) return items;
          const id = guide.replace(/\.mdx?$/i, '');
          return items.filter((item) => item.type !== 'doc' || item.id !== id);
        },
        breadcrumbs: true,
        beforeDefaultRemarkPlugins: [remarkContentLinks],
      },
      blog: false,
      theme: { customCss: './src/css/custom.css' },
      sitemap: { ignorePatterns: ['/search/', '/404.html'] },
    }],
  ],
  themes: [
    '@docusaurus/theme-mermaid',
    ['@easyops-cn/docusaurus-search-local', {
      hashed: true,
      language: ['en'],
      docsDir: '../documentation',
      docsRouteBasePath: '/',
      indexBlog: false,
      indexPages: false,
      highlightSearchTermsOnTargetPage: true,
      explicitSearchResultPath: true,
      searchResultContextMaxLength: 105,
    }],
  ],
  themeConfig: {
    image: 'img/rippotai-favicon.png',
    metadata: [{ name: 'description', content: description }],
    colorMode: { defaultMode: 'light', respectPrefersColorScheme: true },
    docs: { sidebar: { hideable: true, autoCollapseCategories: false } },
    tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 4 },
    navbar: {
      title: 'INOS Documentation',
      logo: { alt: '', src: 'img/rippotai-favicon.png', width: 28, height: 28 },
      items: [
        { to: '/overview/', label: 'Guides', position: 'left' },
        { to: '/#topics', label: 'Browse topics', position: 'left' },
        { to: '/resources/', label: 'Resources', position: 'left' },
        { type: 'html', position: 'right', value: '<span class="inos-current">Current</span>' },
        { type: 'search', position: 'right' },
      ],
    },
    prism: {
      theme: themes.github,
      darkTheme: themes.dracula,
      additionalLanguages: ['bash', 'docker', 'ini', 'powershell', 'sql', 'hcl'],
    },
  },
};
