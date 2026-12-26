import { bold, bookmark, code, codeBlock, copyTable, doc, h2, p, redBold } from '../doc-kit.ts';
import type { EditorialBlogInput } from '../types.ts';

const aiGiftCardPromptJson = JSON.stringify(
  {
    task: '美区苹果官网买电子礼品卡，填好表单与免税地址，停在卡号框由我填卡付款',
    default_amount_usd: 50,
    us_tax_free_billing: {
      country: 'United States',
      street: '801 SW 10th Ave',
      zip: '97205',
      city_state: 'Portland, OR',
      phone: '5039885123',
    },
    steps: [
      '1. 若用户未提供姓名拼音或邮箱，先向用户确认，勿编造邮箱',
      '2. 打开 https://www.apple.com/shop/buy-giftcard/giftcard',
      '3. 选 Email 与面额；收/发件均填用户信息，选 No message 加购',
      '4. 购物袋点 Check Out，登录页点 Continue as Guest 游客结账',
      '5. 选 Credit or Debit Card，填姓名邮箱与上方免税地址（输邮编带出州）',
      '6. 勿询问卡号与 CVV，光标停在卡号框移交我本人填卡并点 Place Your Order',
    ],
  },
  null,
  2,
);

export const a01AppleGiftCard: EditorialBlogInput = {
  id: 'a0100000-2026-4101-8000-000000000001',
  slug: '2026/us-apple-gift-card-guide',
  publishedAt: '2026-12-23T10:10:00+08:00',
  publishedUpdatedAt: '2026-12-26T19:56:00+08:00',
  title: '苹果美区礼品卡购买防骗指南',
  summary: '只需一张国内银行 Visa 卡，买卡不需要苹果美区账号、不需要美国地址和手机号；一键复制配置让 AI 操作浏览器自动填单，或使用文中免税州地址手动在苹果美国官网 0 溢价直购。',
  tags: ['美区苹果礼品卡', 'AI', '清单'],
  interactiveGuide: 'apple-gift-card',
  doc: doc(
    h2('最佳购买方法'),
    p(
      bold('1）购买门槛：'),
      '需要一张 ',
      redBold('Visa 卡'),
      '，国内银行就可以办理（确认开启境外线上支付即可）；买卡全程',
      redBold('不需要苹果美区账号、不需要地址和手机号'),
      '（免税州地址与电话已内置在下方配置中）。',
    ),
    p(
      bold('2）一键复制给 AI 自动填单：'),
      '先向 AI 提供你的',
      bold('姓名拼音和邮箱'),
      '（默认买 50 美金，',
      bold('建议单次购买 100 美金或以下，不容易触发苹果和银行风控'),
      '），再一键复制给 AI，让 AI 操作浏览器把网页内容都填好，你支付时只需要负责填 ',
      bold('Visa 卡的卡号和 CVV（及有效期）'),
      ' 就行了。',
    ),
    codeBlock(aiGiftCardPromptJson, 'json'),
    p(
      bold('3）核对收卡邮箱：'),
      bold('邮箱一定不要填错'),
      '，提交付款后经苹果 15 分钟～2 小时常规审核，最终 16 位礼品卡卡密会直接发到这个邮箱里。',
    ),
    h2('手动操作购买'),
    p(
      '如果不使用 AI，你也可以直接点击下方苹果美国官网入口手动购买（同样建议单次买 ',
      bold('$100 或以下'),
      ' 防风控）。选 ',
      code('Email'),
      ' 与面额 → 填好收发件姓名拼音与收卡邮箱 → 选 ',
      code('No message'),
      ' 加入购物袋 → 点 ',
      code('Check Out'),
      ' 后选 ',
      bold('Continue as Guest（游客结账）'),
      ' → 选 ',
      bold('Credit or Debit Card'),
      '，账单地址直接复制下方俄勒冈免税州信息（0 消费税）：',
    ),
    bookmark({
      url: 'https://www.apple.com/shop/buy-giftcard/giftcard',
      title: 'Apple US Official Gift Card Store（点击直达购买）',
      description: '苹果美国官网电子礼品卡直购页，打开后请确认网页最底部地区显示为 United States。',
      tip: '支持 $25 / $50 / $100 及自定义面额，国内 Visa 卡 + 游客结账即可 0 税费原价购买。',
      tags: '官方直购, 0 溢价',
    }),
    copyTable({
      colLabel: '结账表单字段',
      colValue: '填写值（点击复制 · 悬停查看说明）',
      rows: [
        {
          label: 'Country/Region',
          sub: '国家 / 地区',
          value: 'United States',
          tip: '保持默认美国即可，无需切换其他国家',
        },
        {
          label: 'Street Address',
          sub: '免税州街道地址',
          value: '801 SW 10th Ave',
          tip: '第二行 Apartment/Suite（套房）留空不填',
        },
        {
          label: 'Zip Code',
          sub: '免税州邮编',
          value: '97205',
          tip: '填入后 City, State 会自动带出 Portland, OR（0 消费税）',
        },
        {
          label: 'Phone Number',
          sub: '美国电话',
          value: '5039885123',
          tip: '波特兰公立图书馆固定座机，仅作格式校验，卡密只发邮箱',
        },
      ],
      note: '备用免税州地址：街道 525 SW Morrison St · 邮编 97204（Portland, OR）· 电话 5032229996',
    }),
    h2('旧卡兑换与官方说明'),
    p(
      '收到邮件卡密或手头有旧卡时，登录美区 Apple ID → 打开 App Store → 点右上角头像 →「兑换代码」即可。若提示「已兑换」，先重登 App Store 刷新余额；若提示「未激活」，保留订单凭证联系原渠道核实。',
    ),
    bookmark({
      url: 'https://support.apple.com/zh-cn/118242',
      title: 'Apple 官方：如何兑换 Apple Gift Card',
      description: '官方兑换步骤及「未激活 / 地区不符 / 已兑换」错误排查说明。',
      tags: '官方文档, 排错',
    }),
  ),
};
