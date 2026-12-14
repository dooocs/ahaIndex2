# 官网 HTTPS 自动续签

[Renew HTTPS](https://github.com/dooocs/ahaIndex2/actions/workflows/renew-https.yml) 只在本仓库的 `main` 分支运行。每天北京时间 10:17 排队检查，生产日报发出的 `pipeline-done` 事件也会独立触发检查。任务串行运行，不触发网站构建。

## 正常运行

1. 从阿里云 CDN 读取 `amazingindex.com` 和 `www.amazingindex.com` 当前绑定的证书。剩余有效期进入最后三分之一时，向 Let's Encrypt 申请一张覆盖两个域名的证书。阈值按实际签发时长计算。
2. 通过 HTTP-01 验证。任务在杭州 OSS 桶 `amazingindex` 的 `.well-known/acme-challenge/` 下创建随机令牌文件，检查两个域名的 HTTP 响应，再提交验证。主域名跳转到 www 时必须保留完整路径。正常结束和捕获异常时均清理本次创建的对象。强制中断后需检查残留的令牌文件。
3. 校验证书的域名、密钥和信任链。先部署主域名，等 CDN 配置和公网 TLS 指纹一致后，再用同一张证书的 ID 绑定 www。最后检查两个入口。若中途停止，下次自动检查会先验证新证书再补齐另一端。
4. 即使无需续签，也会新建 TLS 连接，核对两个域名的证书链、域名和 SHA-256 指纹。失败会将运行标红。请保留 GitHub Actions 失败通知，关注定时任务是否仍在触发。[GitHub 对长期无活动的公开仓库会暂停定时任务](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。

复用仓库的 `OSS_ACCESS_KEY_ID` 和 `OSS_ACCESS_KEY_SECRET`，需要相应验证目录的 OSS PutObject、DeleteObject，以及这两个域名的 CDN DescribeDomainCertificateInfo、SetCdnDomainSSLCertificate。无需 DNS 权限。每次签发都在运行内生成独立的 ACME 账号密钥和证书私钥，后者随证书链经 HTTPS 提交给阿里云。没有私钥文件、GitHub 缓存或构建产物需要保管。

## 手动运行与恢复

在 Actions → Renew HTTPS → Run workflow 选择 main。

- `auto` 是默认检查，故障恢复后先用它复查，不会因重试自动强制换证。
- `staging` 在 Let's Encrypt 测试环境执行完整签发，不改 CDN 绑定。修改验证路径后先用它检查。
- `rotate` 立即发起一次正式签发。仅用于受控换证，避免反复运行消耗签发额度。若新证书不能延长现有有效期，任务会拒绝部署。

若新证书部署异常，在阿里云 CDN → 证书服务中把两个域名重新关联到同一张仍有效的旧证书，然后运行 `auto` 复查。修复验证或部署权限后再重试。不要把私钥、API 请求原文或未脱敏的 SDK 异常打印到公开日志。
