# 人物：怎么写一个人

人物内容存在**阿里云 Supabase**，草稿、发布、修订历史都在那里。新闻库（官方
Supabase，构建读的那个）只保存一份**发布快照**，由阿里云的定时任务自动写入。
GitHub 上的构建和任务只碰新闻库，不碰阿里云。

```
你编辑 / 发布 ──▶ 阿里云（唯一来源）
                   │  ▲
         发布快照  │  │  头像、AI 提议
                   ▼  │
          阿里云 pg_cron 同步任务
                   │  ▲
                   ▼  │
     新闻库 people_snapshots / people_outbox ◀── GitHub：头像任务
                   │
                   ▼
     GitHub 构建（每小时）──▶ OSS 上的 /people 页面
```

网址是 `/people/<slug>`。改完发布后约 2 分钟进新闻库，下一次每小时部署上线。

## 在哪里改

在阿里云 Supabase 里改，不要再改新闻库的 `people`、`person_profiles`：它们是迁移前的
旧表，已停止使用，改了也不会生效。新闻库的 `people_snapshots` 每次同步都会被覆盖，也不要手改。

阿里云的表（结构见 `sql/people/aliyun/001_persons_domain.sql`）：

| 表 | 一行是 |
| --- | --- |
| `persons` | 一个人：身份、蜗牛说、照片、出生、首页排位、发布状态 |
| `tl_events` + `tl_event_people` | 一件事和它涉及的人（一件事可以属于几个人） |
| `tl_arcs` | 人生主线（金山 1992–2007），可挂到 `entities` 里的公司/学校 |
| `tl_states` | 身份 / 财富 / 家庭等状态区间，列由 `tl_dimensions` 决定 |
| `person_achievements`、`person_labels`、`person_stances`、`person_comparisons` | 右栏：成就、别人怎么叫他、立场、对照 |
| `sources` + `citations` | 来源和它支撑的内容 |

每张内容表都有 `status`（`draft` / `published` / `archived`）和 `draft`（对已发布行的待发布修改）。

- 新内容先是草稿，执行 `select publish_row('表名', id);` 上线。
- 改已发布的内容：把改动写进 `draft` 字段，线上不变；`publish_row` 后才生效。
- 一批改动（例如 AI 起草的）放在一个变更集里：`select publish_changeset(id);` 整批上线，
  `select reject_changeset(id);` 整批丢弃。
- 每次增删改都自动记进 `revisions`；`select revert_revision(修订号);` 生成一个反向变更集，
  发布后即回滚。

管理员名单在阿里云的 `site_staff` 表里，只能在 SQL 编辑器里改。

## 三种状态

| 状态 | 怎么判断 | 线上效果 |
| --- | --- | --- |
| 草稿 | `persons.status = 'draft'` | 不进快照，不发布 |
| 评价待写 | 已发布，`take_text` 为空 | 有页面，但 `noindex`，不进 sitemap；只显示身份和最近动态 |
| 已写 | 已发布，有 `take_text` | 正常收录，进 sitemap；列表里显示「看清他的那件事」 |

## 人物页类型

| 页面 | 谁用 | 数据 |
| --- | --- | --- |
| 人生网格页 | 有人生主线（`tl_arcs`）或状态（`tl_states`）的人，目前是雷军 | `src/lib/life-grid.ts` 直接读快照 |
| 个人实践页 | `person_group` 为以下六个方向之一 | `PracticePage.astro` 展示起点、实践、编辑建议和公开来源 |
| 普通人物页 | 其余的人（多数是动态里的 X 博主） | 快照还原成旧结构，按 `src/lib/people.ts` 校验 |

人生网格页：行是年份（有事件的年份单独一行，安静的年份折叠），列是年龄、主线泳道、每个状态维度、
事件。点一个事件，右边的“现场”显示那一刻的年龄、身份、财富、家庭、正在坚持的主线，来源分成
“当时”（发布于事件期间或其后 45 天内）和“后来”；引用上标了 `citations.phase` 的以标注为准。
人生网格页总是收录（进 sitemap）。有主线或状态、但没有已发布事件或日期不完整的人，退回普通人物页并在日志里警告。

普通人物页的校验：一个人不符合时，构建不会失败，而是**跳过这个人**并在日志里警告
（`人物 xxx 没有发布：……`），其他人照常上线。普通页不认识「高光」事件和缺正反方的「争议」。

## 人物首页（最多 100 人）

个人实践档案从人物快照读取，姓名可以用本人公开使用的署名。填写 `persons.role` 和 `person_group`（独立开发、副业实践、内容创作、一人经营、职业转型、日常习惯）。`take_text` 第一段为一句能说明具体经历的标题，空行后为编辑写给读者的「可以试试」。在 `person_achievements` 按 `sort` 顺序至少写两条事实记录，`period_text` 用「起点」「实践」。给人物本身绑定至少一个有公开网址的来源，给相应记录绑定证据。不确定的数字或个人信息留空，自述标明口径。未填手动照片时优先使用已核对的公开头像，其余显示姓名首字。

列表先展示姓名、身份和分类，再展示经历摘要和 2–3 项事实。搜索覆盖身份、原始标题、摘要、事实标签及数值。金额区分流水、收入、利润和成本，自述或折算值在摘要中说明口径。没有可靠数字时可以写作品、方法或实际结果。

列表文案在 `src/lib/people-highlights.ts` 的 `reviewedHighlights` 中按 slug 维护。核对该人物已发布的标题和「起点」「实践」后，用 `practiceRevision(headline, person.record)` 计算这版资料的 `revision`。标题或经历内容改变时，构建会自动改用快照原题并收起旧事实，等待重新核对。换头像和调整推荐顺序不影响匹配。

原有人物如需重新推荐，沿用 `src/lib/people-editorial.ts` 中的入选理由、肖像和署名。
排位是阿里云 `persons.featured_rank`
（1–100，不能重复）；没有排位的人不上首页，但个人页、动态里的链接、sitemap 都照旧。

在阿里云 SQL 编辑器里一次性设定名单，数组顺序就是排位，不在数组里的人移出首页：

```sql
select set_featured_people(array['lei-jun', 'sam-altman']);
```

排位不算内容更新，不改人物的更新日期；改完 2 分钟内同步，下一次部署上线。排了位但没有页面的人
（例如还是草稿，或普通页校验没通过）不会出现在首页。

## 同步

阿里云里的三个定时任务（`sql/people/aliyun/006_people_sync.sql`）：

| 任务 | 频率 | 做什么 |
| --- | --- | --- |
| `people-sync-push` | 每 2 分钟 | 把有改动的已发布人物推成快照；下线的人删除快照 |
| `people-sync-pull` | 每 10 分钟 | 处理新闻库 `people_outbox` 里的消息（目前是头像） |
| `people-sync-reconcile` | 每天 04:23 | 逐人比对快照指纹，不一致的重推（兜住改别人名字这类间接变化） |

在阿里云查看：`select people_sync_overview();`（任务积压、最近错误）。等不及 2 分钟：
`select people_sync_push_run();`。

阿里云调用新闻库只用一个同步令牌（存在阿里云 Vault，新闻库只存哈希），只能调用
`people_sync_push / state / pull / ack` 四个函数（`sql/people/005_sync_channel.sql`）。
构建发现超过 6 小时没有同步时会在日志里警告。

## 照片

人物首页只刷新头像。「添加照片 / 更换照片」入口保留在人物详情页，只在已验证的
`szqsunny@outlook.com` 账号通过 Function 的固定账号 ID 校验后展示。
支持粘贴图片、拖拽、文件选择和头像裁剪。上传、保存均经过 Function，普通用户
不能直接写入图片桶或调用保存 RPC。部署顺序和权限测试见
[`sql/site-admin/README.md`](../sql/site-admin/README.md)。该规则也适用于后续管理功能。

手动照片存于阿里云项目的 `people-portraits` 公共读桶，由 Function 单独写入，
并设置 `persons.avatar_is_manual`。人物页会读取最新公开照片地址，保存后即可展示；
原有快照同步和静态构建也会保留此地址。自动头像任务和已在队列里的任务都不能覆盖手动照片。

GitHub Actions 的 **People Avatars** 每天 05:30（北京时间）跑一次，也可以手动触发
（可选只看不改的 dry run）：给每个已发布、有 `x_handle` 或 `github_handle` 的人取照片，
X 头像（unavatar.io）优先，其次 GitHub 头像，存到 OSS 的 `media/people/avatars/`，再把地址写进
新闻库的 `people_outbox`。阿里云的同步任务 10 分钟内把它写进 `persons.avatar_url`，再推一份新快照，
页面在下一次每小时部署时换上新照片。照片没变就什么都不做；某个人取不到就跳过并警告。

在阿里云里手动填一个不在 `media/people/avatars/` 下的地址，任务就不再覆盖它。照片只能是
`https://www.amazingindex.com/…` 下的地址，别的地址同步任务会拒收。换照片不改变人物的更新日期。

需要的 secrets：`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`（写 `people_outbox`）、
`OSS_ACCESS_KEY_ID`、`OSS_ACCESS_KEY_SECRET`。

## 写真人的底线

- 事实和观点分开：事件的 `then_text` 只写发生了什么，你的判断写在 `take_text` 和 `commentary`。
- 争议两边都要有（`sides`），每条都有来源。
- 立场轴每条都要有依据链接，没有依据就不画。
- 发布前每个来源都要有链接；还没找到链接的来源可以先留着，但这个人不会上线。
