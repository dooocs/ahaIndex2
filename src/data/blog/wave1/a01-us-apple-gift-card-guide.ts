import { bold, bookmark, diagram, doc, h2, ol, p, quote, ul } from '../doc-kit.ts';
import { svgArrow, svgBox, svgCanvas, svgPanel, svgPathArrow, svgTable } from '../svg-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const channelDecisionSvg = svgCanvas({
  prefix: 'a01-ch',
  height: 368,
  title: '2026 年 12 月美区苹果礼品卡购卡路径决策图',
  subtitle: '第三方 B2B 批卡渠道因苹果合规审核大面积断货，官方直购与二手交易风险差异显著',
  footer: '核对日期：2026.12.23 · 渠道状态随风控动态变化，切勿为省小钱触碰黑卡',
  body: [
    // Root question
    svgBox({
      x: 24,
      y: 80,
      w: 174,
      h: 76,
      tone: 'ink',
      align: 'center',
      title: '需要给美区 Apple ID',
      lines: ['充值余额 / 续费订阅'],
    }),
    // Branch 1: Official Apple US
    svgPathArrow({
      prefix: 'a01-ch',
      d: 'M 198 100 L 234 100 L 234 114 L 266 114',
      tone: 'teal',
      label: '有外币卡',
      lx: 234,
      ly: 88,
    }),
    svgBox({
      x: 268,
      y: 78,
      w: 244,
      h: 82,
      tone: 'teal',
      stripe: true,
      badge: '首选 · 0 溢价',
      title: '苹果美国官网 / Apple Store App',
      lines: ['• App 切美区 + Wallet 绑 Visa/MC', '• $20–$50 更易过审，免税州地址'],
    }),
    svgArrow({ prefix: 'a01-ch', x1: 512, y1: 119, x2: 548, y2: 119, tone: 'teal' }),
    svgBox({
      x: 550,
      y: 84,
      w: 226,
      h: 70,
      tone: 'neutral',
      title: '预计 1–24 小时发码',
      lines: ['延迟先查订单与垃圾邮件', '切勿短时间重复下单触发砍单'],
    }),

    // Branch 2: B2B channels blocked
    svgPathArrow({
      prefix: 'a01-ch',
      d: 'M 111 156 L 111 206 L 266 206',
      tone: 'accent',
      dashed: true,
      label: '原支付宝渠道',
      lx: 185,
      ly: 198,
    }),
    svgBox({
      x: 268,
      y: 172,
      w: 244,
      h: 68,
      tone: 'accent',
      stripe: true,
      badge: '12 月审核断货',
      title: 'Pockyt / 万里汇 / SEAGM',
      lines: ['• Apple B2B 审核（12.3 通知）', '• 暂无恢复日期，8 档面额普遍缺货'],
    }),
    svgArrow({ prefix: 'a01-ch', x1: 512, y1: 206, x2: 548, y2: 206, tone: 'accent', dashed: true }),
    svgBox({
      x: 550,
      y: 176,
      w: 226,
      h: 60,
      tone: 'warm',
      title: '已买旧卡不受影响',
      lines: ['缺货仅影响新发卡', '存量美区卡仍可正常兑换'],
    }),

    // Branch 3: Second-hand / Amazon
    svgPathArrow({
      prefix: 'a01-ch',
      d: 'M 111 206 L 111 290 L 266 290',
      tone: 'ochre',
      label: '无外币卡',
      lx: 185,
      ly: 282,
    }),
    svgBox({
      x: 268,
      y: 254,
      w: 244,
      h: 72,
      tone: 'ochre',
      stripe: true,
      badge: '次选 · 有溢价',
      title: '闲鱼 / Amazon US 老号',
      lines: ['• 闲鱼全程平台内交易，只买兑换码', '• 第三方转售常见 35%–38% 溢价'],
    }),
    svgArrow({ prefix: 'a01-ch', x1: 512, y1: 290, x2: 548, y2: 290, tone: 'ochre' }),
    svgBox({
      x: 550,
      y: 256,
      w: 226,
      h: 68,
      tone: 'accent',
      title: '警惕两类高危陷阱',
      lines: ['• 远低于汇率 = 盗刷黑卡，易封号', '• 诱导加微信 / 代充 = 100% 骗局'],
    }),
  ].join(''),
});

const paymentBoundarySvg = svgCanvas({
  prefix: 'a01-pay',
  height: 332,
  title: '余额边界与闲鱼防骗对照：为什么 ChatGPT 礼品卡不能替代苹果卡？',
  subtitle: '两条计费链路完全隔离；二手购卡只要守住 3 条红线就能挡掉绝大多数骗局',
  footer: '提示：提交售后举证截图前务必打码遮挡完整 16 位卡密',
  body: [
    svgPanel({ x: 24, y: 74, w: 364, h: 118, title: '链路 A：Apple App Store 订阅', tag: '余额不互通', tone: 'teal' }),
    svgBox({ x: 38, y: 106, w: 146, h: 72, tone: 'neutral', align: 'center', title: '美区苹果礼品卡', lines: ['16 位代码兑换进', '美区 Apple ID 余额'] }),
    svgArrow({ prefix: 'a01-pay', x1: 184, y1: 142, x2: 218, y2: 142, tone: 'teal' }),
    svgBox({ x: 220, y: 106, w: 154, h: 72, tone: 'neutral', align: 'center', title: 'App Store 内购扣款', lines: ['ChatGPT / Claude /', 'iCloud 等苹果账单'] }),

    svgPanel({ x: 412, y: 74, w: 364, h: 118, title: '链路 B：OpenAI 官网钱包', tag: '国内不可兑', tone: 'accent' }),
    svgBox({ x: 426, y: 106, w: 146, h: 72, tone: 'neutral', align: 'center', title: 'ChatGPT 专用礼品卡', lines: ['要求购买与兑换时', '人都在美国 + 美元账单'] }),
    svgArrow({ prefix: 'a01-pay', x1: 572, y1: 142, x2: 606, y2: 142, tone: 'accent' }),
    svgBox({ x: 608, y: 106, w: 154, h: 72, tone: 'neutral', align: 'center', title: 'OpenAI Web Wallet', lines: ['仅限网页端订阅', '无法给 Apple ID 续费'] }),

    svgTable({
      x: 24,
      y: 206,
      rowH: 30,
      headerH: 28,
      cols: [
        { label: '常见场景 / 报错', width: 196 },
        { label: '真实原因', width: 256 },
        { label: '正确动作', width: 300 },
      ],
      rows: [
        [
          { text: '卖家要求加微信 / 私聊发货', bold: true },
          { text: '脱离闲鱼担保，纠纷无法举证' },
          { text: '立即终止交易（100% 按骗子处理）', tone: 'accent' },
        ],
        [
          { text: '兑换提示「未激活 / 已兑换」', bold: true },
          { text: '渠道未激活或缓存未刷新' },
          { text: '先重登 App Store，仍失败凭录屏找平台维权', tone: 'ochre' },
        ],
        [
          { text: '提示「需在其他地区兑换」', bold: true },
          { text: '卡片国家与当前 Apple ID 不一致' },
          { text: '核对账户国家设置，勿盲目再买新卡', tone: 'blue' },
        ],
      ],
    }),
  ].join(''),
});

export const a01AppleGiftCard: EditorialBlogInput = {
  id: 'a0100000-2026-4101-8000-000000000001',
  slug: '2026/us-apple-gift-card-guide',
  publishedAt: '2026-12-23T10:10:00+08:00',
  publishedUpdatedAt: '2026-12-23T10:10:00+08:00',
  title: '美区苹果礼品卡停售了吗？2026 年 12 月购卡渠道与闲鱼防骗指南',
  summary: '美区苹果礼品卡并未全球停售，缺货集中在受 Apple B2B 审核影响的第三方批卡渠道。一图看懂官方直购、二手购卡风险、余额边界与闲鱼防骗红线。',
  tags: ['美区苹果礼品卡', 'AI', '清单'],
  interactiveGuide: 'apple-gift-card',
  doc: doc(
    p(
      bold('先说结论：'),
      '截至 2026 年 12 月 23 日，苹果',
      bold('并未宣布全球停售'),
      '美区礼品卡。大面积缺货主要发生在支付宝内的 Pockyt Shop / 万里汇、SEAGM、Tremendous 等第三方 B2B 分销渠道——上游发卡商 Tillo 在 12 月 3 日通知称，苹果正在对 B2B 礼品卡项目进行合规审核，且未公布恢复时间。',
    ),
    h2('一图看懂：现在还能从哪里买？'),
    diagram(channelDecisionSvg, '图 1：2026 年 12 月美区苹果礼品卡购卡路径与风险分流'),
    ul([
      [bold('有双币 Visa / Mastercard：'), '优先走苹果美国官网或将 iOS Apple Store App 切到美国区配合 Apple Wallet 下单。$20–$50 小额比 $100 更易通过风控，使用美国免税州账单地址，发货通常需要 1–24 小时。'],
      [bold('有 Amazon US 老号：'), '可在亚马逊美区买电子礼品卡；新注册账号买数字卡极易触发风控锁号，不建议现注册。'],
      [bold('没有外币卡（走闲鱼）：'), '站长亲测可在闲鱼买到，但当前溢价普遍较高。务必只买「自兑卡密」，绝不交出 Apple ID 密码或验证码做所谓「代充」。'],
    ]),
    h2('闲鱼购卡 3 条防骗红线与余额边界'),
    diagram(paymentBoundarySvg, '图 2：Apple App Store 与 OpenAI Wallet 的余额隔离，以及二手购卡排错对照'),
    quote('核心防骗原则：凡是诱导你加微信、脱离闲鱼站内聊天或私下转账的，100% 当骗子处理，直接停止交易。'),
    ol([
      [bold('先查卖家近期评价：'), '重点翻有没有「卡密无效」「用后锁号」的差评；远低于汇率的低价卡大概率是盗刷黑卡，充进美区 Apple ID 可能导致封号。'],
      [bold('全程留痕在平台内：'), '在闲鱼聊天明确地区（美区）、面额、兑换失败处理方式，下单、收码、兑换录屏一气呵成。举证提交前记得遮住完整卡密。'],
      [bold('别把 ChatGPT 礼品卡当替代品：'), '万里汇里能看到的 ChatGPT 礼品卡只入 OpenAI 官网钱包，且要求购买与兑换时人都在美国、账号以美元计费，完全不能支付 Apple App Store 扣款的订阅。'],
    ]),
    h2('旧卡还能兑吗？'),
    p(
      '新卡缺货',
      bold('不会让存量旧卡失效'),
      '。登录美区 Apple ID → 打开 App Store → 点右上角头像 →「兑换代码」即可。若提示「已兑换」，先退出并重新登录 App Store 刷新余额；若提示「未激活」，保留订单凭证联系原渠道核实。',
    ),
    h2('官方入口与核对参考'),
    bookmark({
      url: 'https://www.apple.com/shop/buy-giftcard/giftcard',
      title: 'Apple US Official Gift Card Store',
      description: '苹果美国官网电子礼品卡直购入口，支持 $25 / $50 / $100 及自定义面额邮件发码。',
      tip: '建议使用美区免税州账单地址，小额试单避免连续重试触发风控。',
      tags: '官方渠道, 苹果礼品卡',
    }),
    bookmark({
      url: 'https://support.apple.com/zh-cn/118242',
      title: 'Apple 官方：如何兑换 Apple Gift Card',
      description: '官方兑换步骤及「未激活 / 地区不符 / 已兑换」错误排查说明。',
      tags: '官方文档, 排错',
    }),
  ),
};
