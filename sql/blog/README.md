# 博客存储

博客读写使用官网已经选定的杭州合并项目
`spb-bp1i9c0v2h0d8a82`。入口为 `/blog`，站主通过现有的邮箱登录进入
`/blog/edit`。独立试写预览里的示例文章和浏览器草稿没有导入。

- `public.blog_posts` 持久化标题、摘要、标签、Tiptap JSON 和每篇文章的版本号。
  存草稿只更新 `draft`，发布才更新 `published`。首次发布日期与文章 ID 保持稳定。
- `meet-api/blog` 在访客端只提供发布列表和已发布正文。管理动作复用
  `authorizeSiteOwner` 和数据库的 `site_admin_authorize`。
- 媒体复用相亲贴使用的阿里云 Supabase Storage 和现有 Function 服务端授权。
  付费实例的 Storage 由阿里云托管在私有 OSS 上。博客单独使用私有桶 `blog-media`，
  对象路径为 `<文章 UUID>/<媒体 UUID>.<扩展名>`。
- 正文只记录媒体 ID、替代文本和宽度。Function 给站主签发指定对象的上传链接，
  浏览器直传且禁止覆盖。保存前核对对象的类型和大小，读取时只为可见文章版本签发读链接。
  GIF、动态 WebP 和视频按原文件保存。已上传但未被引用的对象可以按两个版本的引用
  与 Storage 清单核对后清理。
- 文章详情页评论继续使用现有 `dooocs/ahaIndex2` 的「博客评论」分类。设置 GitHub
  Actions 变量 `GISCUS_BLOG_CATEGORY_ID` 后，按文章 UUID 关联讨论。

## 部署顺序

1. 在合并项目确认现有的站主绑定和 `site_admin_authorize(uuid)`，依次执行
   `20261130131557_blog_posts.sql` 与 `20261208120000_blog_published_updated_at.sql`，然后运行只做回滚测试的 `blog.test.sql`。
2. 执行 `20261130144626_blog_media.sql`，创建博客私有 Storage 桶和浏览器角色的专用限制策略。
   复用 `meet-api` 的 `SUPABASE_SERVICE_ROLE_KEY` 及内外网网关配置。
3. 单文件打包后更新合并项目中的 `meet-api`，沿用其网关 JWT 配置，由现有 GoTrue
   检查处理私有请求。保留已部署 Function 的配置与现有路由。

   ```sh
   npm ci
   npx --no-install esbuild sql/dark-room/edge/index.ts --bundle --platform=neutral \
     --format=esm --target=es2022 --outfile=/tmp/aha-blog-function/index.ts
   ```

4. 用现有官网部署流程构建 Astro。文章 URL 为 `/blog/post?id=<文章 UUID>`，与 OSS
   静态页面兼容，内容在访问时从合并项目加载。发布与更新无需重建官网。
5. 用站主账号写一篇草稿并上传测试媒体，在无登录窗口验证草稿不可读。发布后从另一
   浏览器打开文章链接，确认正文、媒体和新版本渲染正常。
