# 社区帖站主审核（个人中心后台）

社区帖（`/meet`）审核复用全站唯一的站主账号绑定（`szqsunny@outlook.com` + `public.site_owner`），不再依赖难以找回的私有链接密钥。

- **后端鉴权**：`meet-api/meet-review` 复用 `authorizeSiteOwner`（每次请求均向 GoTrue 校验登录令牌、已验证邮箱 `szqsunny@outlook.com`、非匿名、未封禁状态，再核验 `site_admin_authorize(uuid)`）。
- **数据库守卫**：`public.meet_review_owner_api` 和 `public.review_meet_post` 均为 `SECURITY INVOKER`，仅授权 `service_role`，并在 SQL 层再次校验 `public.site_admin_authorize(uuid)`。审核日志 `meet_review_events.reviewer` 记录 `owner:<站主 UUID>`。
- **前端入口**：
  - 个人中心 `/account`：普通用户完全不可见（默认 `hidden` 且不发任何审核接口请求）；站主 `szqsunny@outlook.com` 登录后，经服务端 `access` 校验通过才显示「站主后台 · 社区帖审核」工作台，支持直接审核、看原图、通过/拒绝/下架。
  - 独立审核页 `/meet/review`：同样支持站主账号直接登录审核，并保留旧版 `#key=` 链接兼容。

## 阿里云合并项目部署顺序（`spb-bp1i9c0v2h0d8a82`）

1. 确认已完成 [站主绑定](../site-admin/README.md)（`public.site_owner` 与 `public.site_admin_authorize` 已就绪）。
2. 在阿里云 Supabase SQL 编辑器依次执行：
   - `20261220_owner_meet_review.sql`
   - `20261220_owner_meet_review.test.sql`（全事务自动回滚，看到 `VERIFY_OK` 即通过）
3. 打包并更新现有 `meet-api` Edge Function（保持网关 JWT 关闭与原有环境变量不变，不新增函数槽位）：

   ```sh
   npm ci
   ./node_modules/.bin/esbuild sql/dark-room/edge/index.ts --bundle --platform=neutral \
     --format=esm --target=es2022 --outfile=/tmp/meet-api/index.js
   ```

4. 发布前端（合并到 `main` 触发部署，或执行站点部署流程）。
5. **可选（推荐）**：既然旧的专属审核链接已遗失，可在阿里云 Edge Function Secrets 中删除旧 `meet-review` 函数的 `COMMUNITY_REVIEW_KEY_HASH`，彻底作废历史私有链接。
