# 博客存储与 SSG 发布

博客读写使用官网已经选定的杭州合并项目
`spb-bp1i9c0v2h0d8a82`。访客阅读页（`/blog` 与 `/blog/<YYYY>/<slug>`）为 Astro SSG 静态页面，
站主通过现有的邮箱登录进入 `/blog/edit` 写作。

- `public.blog_posts` 持久化标题、摘要、标签、二级路径 `slug`（`<YYYY>/<slug>`）、Tiptap JSON 和每篇文章的版本号。
  存草稿只更新 `draft`，发布才更新 `published` 并锁定正式 `slug`。首次发布日期与文章 ID 保持稳定。
- `slug` 默认由服务端按文章标题、摘要与正文翻译成简短英文名（配置 `BLOG_SLUG_LLM_KEY` / `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `GH_MODELS_TOKEN` 时调用模型翻译，未配置或超时则回退到本地主题词典提取），并按 `<slug>` → `<slug>-<MM>` → `<slug>-2` 三级防冲突。
- `meet-api/blog` 处理编辑器的草稿读写、媒体上传签名、`suggest_slug` 翻译和发布，管理动作复用
  `authorizeSiteOwner` 和数据库的 `site_admin_authorize`。发布成功后若配置了 `GITHUB_BLOG_DISPATCH_TOKEN`，
  会自动触发 `.github/workflows/blog-deploy.yml` 增量构建并刷新 CDN/IndexNow。
- 媒体在编辑和草稿阶段继续存放在私有桶 `blog-media`（`<文章 UUID>/<媒体 UUID>.<扩展名>`），
  构建发布时由 `scripts/sync-blog-media.ts` 仅将**已发布文章**引用的图片/视频增量同步至官网 OSS `/blog/media/<文章 UUID>/<媒体 UUID>.<扩展名>`（长缓存 `immutable`），保证静态页面和 `og:image` 长期有效且不暴露草稿媒体。
- 旧链接 `/blog/post?id=<文章 UUID>` 保留为 `noindex` 重定向页，自动跳转至新的 `/blog/<YYYY>/<slug>`。
- 文章详情页评论继续使用现有 `dooocs/ahaIndex2` 的「博客评论」分类。设置 GitHub
  Actions 变量 `GISCUS_BLOG_CATEGORY_ID` 后，仍按 `blog:<文章 UUID>` 关联讨论，旧评论无缝保留。

## 部署顺序

1. 在合并项目确认现有的站主绑定和 `site_admin_authorize(uuid)`，依次执行：
   - `20261130131557_blog_posts.sql`
   - `20261208120000_blog_published_updated_at.sql`
   - `20261220124000_blog_list_cover.sql`
   - `20261223120000_blog_slug.sql`
   然后运行只做回滚测试的 `blog.test.sql`。
2. 如已有存量已发布文章，先在本地用 `.env`（含 `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`，可选 `DEEPSEEK_API_KEY`）预览并回填语义化英文 `slug`：

   ```sh
   node --experimental-strip-types --env-file-if-exists=.env scripts/backfill-blog-slugs.mjs
   node --experimental-strip-types --env-file-if-exists=.env scripts/backfill-blog-slugs.mjs --apply
   ```

3. 执行 `20261130144626_blog_media.sql`，确保博客私有 Storage 桶和浏览器角色的专用限制策略存在。
4. 为 `meet-api` 按需配置环境变量：
   - `GITHUB_BLOG_DISPATCH_TOKEN`（推荐：仅含 `dooocs/ahaIndex2` `Contents: write` 权限的 Fine-grained PAT，发布文章后自动触发 `blog-deploy.yml`）
   - `DEEPSEEK_API_KEY` 或 `BLOG_SLUG_LLM_URL` + `BLOG_SLUG_LLM_KEY`（可选：按文章内容自动翻译简短英文 slug）
   单文件打包后更新合并项目中的 `meet-api`：

   ```sh
   npm ci
   npx --no-install esbuild sql/dark-room/edge/index.ts --bundle --platform=neutral \
     --format=esm --target=es2022 --outfile=/tmp/aha-blog-function/index.ts
   ```

5. 运行 GitHub Actions 的 **Build & Deploy** 或 **Blog Deploy** 构建静态博客页、同步已发布媒体并更新 `sitemap-blog.xml`。
6. 验证 `/blog` 与 `/blog/<YYYY>/<slug>` 首屏直出 HTML、图片/画板/书签卡片正常展示、旧 `/blog/post?id=<uuid>` 正常跳转，以及无登录状态下草稿不可见。
