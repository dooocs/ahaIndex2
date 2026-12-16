# 官网 HTTPS 自动续签

[Renew HTTPS](https://github.com/dooocs/ahaIndex2/actions/workflows/renew-https.yml) 只在本仓库的 `main` 分支运行。每天北京时间 10:17 排队检查，生产日报发出的 `pipeline-done` 事件也会独立触发检查。任务串行运行，不触发网站构建。

## 正常运行

1. 从阿里云 CDN 读取 `amazingindex.com` 和 `www.amazingindex.com` 当前绑定的证书。剩余有效期进入最后三分之一时，向 Let's Encrypt 申请一张覆盖两个域名的证书。阈值按实际签发时长计算。
2. 通过 HTTP-01 验证。任务在杭州 OSS 桶 `amazingindex` 的 `.well-known/acme-challenge/` 下创建随机令牌文件，检查两个域名的 HTTP 响应，再提交验证。主域名跳转到 www 时必须保留完整路径。正常结束和捕获异常时均清理本次创建的对象。强制中断后需检查残留的令牌文件。
3. 校验证书的域名、密钥和信任链。先部署主域名，等 CDN 配置和公网 TLS 指纹一致后，再用同一张证书的 ID 绑定 www。最后检查两个入口。若中途停止，下次自动检查会先验证新证书再补齐另一端。
4. 即使无需续签，也会新建 TLS 连接，核对两个域名的证书链、域名和 SHA-256 指纹。失败会将运行标红。请保留 GitHub Actions 失败通知。续签和到期告警的定时运行由 [Cloudflare Worker](https://github.com/dooocs/ahaIndexSync/tree/main/cloudflare/scheduler) 发起。若派发失败，GitHub 不会创建运行记录，需检查 Worker 日志和派发记录。

复用仓库的 `OSS_ACCESS_KEY_ID` 和 `OSS_ACCESS_KEY_SECRET`，需要相应验证目录的 OSS PutObject、DeleteObject，以及这两个域名的 CDN DescribeDomainCertificateInfo、SetCdnDomainSSLCertificate。无需 DNS 权限。每次签发都在运行内生成独立的 ACME 账号密钥和证书私钥，后者随证书链经 HTTPS 提交给阿里云。没有私钥文件、GitHub 缓存或构建产物需要保管。

## 手动运行与恢复

在 Actions → Renew HTTPS → Run workflow 选择 main。

- `auto` 是默认检查，故障恢复后先用它复查，不会因重试自动强制换证。
- `staging` 在 Let's Encrypt 测试环境执行完整签发，不改 CDN 绑定。修改验证路径后先用它检查。
- `rotate` 立即发起一次正式签发。仅用于受控换证，避免反复运行消耗签发额度。若新证书不能延长现有有效期，任务会拒绝部署。

若新证书部署异常，在阿里云 CDN → 证书服务中把两个域名重新关联到同一张仍有效的旧证书，然后运行 `auto` 复查。修复验证或部署权限后再重试。不要把私钥、API 请求原文或未脱敏的 SDK 异常打印到公开日志。

## 独立到期告警

[HTTPS 证书到期告警](https://github.com/dooocs/ahaIndex2/actions/workflows/https-expiry.yml) 每天北京时间 11:47、23:47 和收到 `pipeline-done` 时检查两个域名。它直接建立带 SNI 的 TLS 连接，在跳转前读取各自的线上证书。任务仅用 Python 标准库，无需阿里云凭据或续签脚本。

- 剩余时间首次进入 15 天、7 天、3 天内时触发告警。漏检后直接报当前最紧急的一档。证书或网络异常先重试两次，仍失败则告警。
- 通过失败的 Actions 运行触发 GitHub 邮件，需在[个人通知设置](https://github.com/settings/notifications)中启用 Actions 失败邮件。定时运行和外部事件的收件人取决于[触发账号](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)。GitHub 整体停调时这条渠道也会停。
- 按域名、证书指纹和档位，通过 Actions 缓存的空文件标记去重。握手失败按域名和北京时间日期去重，缓存被清理后可能再次告警。告警后先检查续签日志，再分别验证两个入口。
- 在主分支手动运行并勾选 `drill`，可用模拟 7 天档演练。它先检查真实网站，正常时用独立的演练标记验证去重，不触发真实到期邮件。再次运行可核对缓存命中。
