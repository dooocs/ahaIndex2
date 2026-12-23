# ahaIndex2 — 向上研究所 (AmazingIndex)

面向中国独立开发者与 AI 构建者的核验决策站（`https://www.amazingindex.com`），基于 Astro 6 SSG + React 18 + Tailwind CSS 4 构建，静态产物发布至阿里云杭州 OSS 并由阿里云 CDN EdgeScript 承载 301/410 路由。

## 核心模块

- **工具与福利核验 (`/deals`)**：基于 `ahaIndexSync` 持续核验的免费 API、云托管、SaaS 及教育权益对照表（`src/data/free-resources.json`、`src/data/deals.json`），严格校验官方条款与国内开通条件。
- **创业收入案例库 (`/startups`)**：独立开发者与小型 SaaS 团队 MRR/ARR 收入披露与获客路径核对。
- **深度技术专栏 (`/blog/<YYYY>/<slug>`)**：Astro SSG 静态渲染的技术深潜与实操指南（合并仓库 `src/data/blog/` 与 Supabase `public.blog_posts`）。
- **人物志 (`/people`)**：跨渠道核验的独立创作者档案。
- **AI 原生公开接口**：`/llms.txt` 与 `/api/v1/verified-deals.json`，供 AI 搜索引擎与编程 Agent 直接检索有效核验数据。

## 本地开发与验证

环境要求：Node.js `>= 22.12.0`、Python `3.12+`。

```bash
npm ci
npm run dev
```

提交或发版前验证：

```bash
npm test
python3 -m unittest discover tests -p "test_*.py"
npm run build
```

管理鉴权、构建范围与阿里云 OSS/CDN 部署契约详见 [AGENTS.md](AGENTS.md)。
