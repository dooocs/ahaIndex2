import { createHash } from 'node:crypto';
import type { Person } from './people.ts';

type Fact = readonly [label: string, value: string];
export interface PracticeHighlight {
  revision: string;
  summary: string;
  facts: readonly [Fact, Fact] | readonly [Fact, Fact, Fact];
}

// 只绑定公开标题和经历，换头像、调整排位不会导致文案失效。
export function practiceRevision(headline: string, record: Person['record']): string {
  const source = [headline, ...record.map(({ text }) => text)].map(text => text.trim().replace(/\s+/g, ' '));
  return createHash('sha256').update(JSON.stringify(source)).digest('hex').slice(0, 16);
}

export function practiceHighlight(slug: string, headline: string, record: Person['record']) {
  const entry = reviewedHighlights.get(slug);
  return entry && entry.revision === practiceRevision(headline, record) ? entry : undefined;
}

// 依据 /people/<slug> 的标题、起点和实践编写。档案更新后需重新核对再更新 revision。
export const reviewedHighlights: ReadonlyMap<string, PracticeHighlight> = new Map<string, PracticeHighlight>([
  ['kookybread', {
    revision: '18e88672ee67175d',
    summary: '查一次运动记录要切换两款应用。于是自学编程，把健康数据放到同一页。',
    facts: [['学编程', '38 岁'], ['作品', 'Me'], ['进展', '已上架']],
  }],
  ['sanqiao-sankyu', {
    revision: 'ba75980253f2ae4e',
    summary: '笔记搬完就很少再用，转存越多成本越高。他决定继续服务付费老用户。',
    facts: [['复盘', '2025 年'], ['独立开发', '第 2 年'], ['决定', '不再追加投入']],
  }],
  ['elijah-lee', {
    revision: 'fb563a6c805f97d1',
    summary: '早高峰没座位，晚上写稿又挤占陪家人的时间。他试着改乘更早的地铁。',
    facts: [['往返通勤', '约 90 分钟'], ['提前出发', '10 分钟'], ['可写稿', '约 40 分钟']],
  }],
  ['huanxi-run', {
    revision: '65da8621e5a17c2d',
    summary: '有了女儿，工作日还要长时间通勤。几乎停练 3 年后，他重新开始跑步。',
    facts: [['每天通勤', '约 80 分钟'], ['复跑', '2022.02'], ['当年跑量', '1,000 公里']],
  }],
  ['yali-resumex', {
    revision: 'b58dcd302480bca5',
    summary: '没学过编程，先在朋友圈接改简历的单，弄清求职者的难处后才开始做产品。',
    facts: [['专业', '人机交互'], ['初期交付', '手工修改'], ['开发方式', '无代码']],
  }],
  ['yunying-xiaowanzi', {
    revision: 'f81822ce817f40bd',
    summary: '访谈收入有限，仍保留免费阅读，另开付费社群。收入为作者截至 2025 年初的自述。',
    facts: [['开始时间', '2022.10'], ['邀约人数', '89 位'], ['累计收入', '1,164 元']],
  }],
  ['silou-teleread', {
    revision: 'c832a0d599b49086',
    summary: '先选定长期跟读的外文刊物，再按主题整理素材，为每期播客写逐字稿。',
    facts: [['从业经历', '杂志编辑'], ['制作方式', '独立制作'], ['单期时长', '约 30 分钟']],
  }],
  ['phoebe-voong-fadel', {
    revision: 'd299b16dc598ad29',
    summary: '照顾孩子很难有固定的学习时间。孩子睡下后，她有时能学 3 小时，有时完全没空。',
    facts: [['照顾孩子', '2 个'], ['转行年龄', '36 岁'], ['去向', '前端开发']],
  }],
  ['qin-shaowei', {
    revision: 'f3dc6c16b714b2ca',
    summary: '上班时维护开源编辑器，有人愿意付费后才辞职，给企业做批量打印和电商制图。',
    facts: [['前端经验', '10 多年'], ['收费方式', '企业版、定制开发']],
  }],
  ['andrew-young-truss', {
    revision: '7ffdf7dc2b69c4a5',
    summary: '两个新项目都没赚到钱，他回头给仍有人用的免费桁架工具加了付费功能。',
    facts: [['起点', 'React 练习'], ['测试版', '2025.10'], ['收到订阅', '上线当月']],
  }],
  ['morton-five', {
    revision: '0c0cb38c0998cedd',
    summary: '复工后，夫妻把送托和通勤排在一起。妈妈下午坐地铁去取车，再去接孩子。',
    facts: [['家庭用车', '1 辆'], ['早上送托', '爸爸'], ['下午接娃', '妈妈']],
  }],
  ['tansuo-zhou', {
    revision: '05aa1a751988ff1b',
    summary: '为省咖啡钱，和同事合买手冲器具。后来更多同事加入，一起分摊成本、轮换咖啡豆。',
    facts: [['起步', '2 人合购'], ['开铺时间', '工作日 11:00、13:00']],
  }],
  ['miaomiao-nenrin', {
    revision: 'e2c92d8c797ef751',
    summary: '担心应用停更后取不回日记，改用纯文本。同月同日的记录按年份写在一起。',
    facts: [['归档方式', '按月日'], ['假设写 100 年', '最多 366 份']],
  }],
  ['panpan-curtains', {
    revision: 'cccbe34c7b71e974',
    summary: '订单越来越多，现场服务却离不开自己。于是重新评估体力、复购和客单价。',
    facts: [['经营时间', '4 年'], ['服务家庭', '约 50 户'], ['经营决定', '暂停扩张']],
  }],
  ['qiuqiu-openbuild', {
    revision: '60ab3161c6ca77b8',
    summary: '大理旅居后，她辞去原来的工作，从尝试兼职到加入 OpenBuild，做起开发者关系。',
    facts: [['旅居', '2022 年'], ['探索期', '约 10 个月'], ['远程入职', '2023 年']],
  }],
  ['yuesite-putong', {
    revision: '226cd4d6afbb0aa3',
    summary: '用家用车送货，20 天跑了 56 单。按本人自述的流水折算，未扣电费和车损。',
    facts: [['累计流水', '2,627 元'], ['日均流水', '131.35 元'], ['单均流水', '约 46.91 元']],
  }],
  ['cui-qiwen', {
    revision: '41a9eb89def4228a',
    summary: '早晨集中浏览中外媒体，感兴趣的先存入稍后读，值得长期保留的再标星归档。',
    facts: [['新闻源', '约 40 个'], ['筛选轮次', '2 轮'], ['工具', 'RSS＋笔记']],
  }],
  ['lola-ojabowale', {
    revision: '52afe5f781368d39',
    summary: '在亚特兰大组织植物饮食活动，吸引了试用者。膳食计划没能留住持续付费的用户。',
    facts: [['兴趣小组', '100 多人'], ['运营时间', '2 年'], ['项目结果', '已关停']],
  }],
  ['journey-workday', {
    revision: '6ee3760239b02cbd',
    summary: '午休健身经常碰上会议拖堂，还得提前订餐。把锻炼挪到早晨后，也避开了高峰。',
    facts: [['原计划', '午休健身'], ['尝试时长', '近半年'], ['调整后', '早饭前']],
  }],
  ['wu-yinglan', {
    revision: 'baee13aeb88a2c29',
    summary: '硕士毕业后推三轮车卖糯米饭。算上房租和人力后曾经亏损，后来也尝试记录和供货。',
    facts: [['专业', '民族学'], ['地点', '贵阳'], ['生意', '糯米饭摊']],
  }],
  ['su-lisheng', {
    revision: '62443a9582d6ac6b',
    summary: '女友发来一段恋爱视频，触发了他做应用的念头。生活片段也可以只留给自己。',
    facts: [['作品', '人生瞬间'], ['产品阶段', '首款独立作品']],
  }],
  ['yani-campus', {
    revision: '830fa7870f101bfb',
    summary: '读书期间在宿舍做美甲，还在校园和商场边摆摊，比较不同地点的客群。',
    facts: [['场地', '校内、校外'], ['另一次尝试', '二手相机交易']],
  }],
  ['kai-qwerty', {
    revision: 'e41fae8a8d04372f',
    summary: '把键盘输入和背单词放到同一次练习里。推广时，针对具体读者写简短的图文介绍。',
    facts: [['项目形式', '开源'], ['投入时间', '业余'], ['推广方式', '图文介绍']],
  }],
  ['nina-jervis', {
    revision: 'f5bbfdfd3c5aaa9e',
    summary: '招聘顾问推荐的职位很难打动她。转行后，她帮客户写简历和自传，也把博客编成书。',
    facts: [['人力资源经历', '15 年'], ['写作起点', '日常博客']],
  }],
  ['megatron-reqable', {
    revision: 'afa15a8f5d73a735',
    summary: '从技术负责人转做独立开发，继续打磨熟悉的 API 调试工具，独自处理用户反馈。',
    facts: [['开发地点', '图书馆'], ['独立开发', '15 个月'], ['产品', 'Reqable']],
  }],
  ['wang-fanqiao', {
    revision: '77e08cf54cd9be2b',
    summary: '商业约稿之外，她把生活里好笑或感人的片段画成漫画，让喜欢的动物反复登场。',
    facts: [['个人作品', '海豹漫画'], ['发布账号', 'sealandfriends']],
  }],
  ['dan-hendriksen', {
    revision: 'eb02eab2ea6bf6be',
    summary: '找不到愿接小单的骑行服厂家，就和朋友自己做。后来一起骑车的大车队也来下单。',
    facts: [['最初需求', '4 件骑行服'], ['经营方式', '合伙定制']],
  }],
  ['virginia-balseiro', {
    revision: '0ce02d42ac873a6e',
    summary: '全职教书时，她试过午休和下班后学习，最后把最费脑的编程题留给课前。',
    facts: [['上班时间', '早上 7 点'], ['学完课程', '9 个月'], ['平台', 'freeCodeCamp']],
  }],
  ['amos-moze', {
    revision: '8230bca89864c878',
    summary: '离职后独立做记账应用。从调研、设计、测试到建站推广，亲自走了一遍。',
    facts: [['曾任职', 'HTC、Garmin'], ['首款作品', 'MOZE']],
  }],
  ['xiaobao-sports', {
    revision: 'a778c3b5de077e90',
    summary: '一次越野跑了约 14 个半小时，打消了挑战百公里的念头，此后主动缩短比赛距离。',
    facts: [['2025 年参赛', '13 场'], ['这次越野', '70 公里'], ['后续最长', '45 公里']],
  }],
  ['sharath-kuruganty', {
    revision: '9a9a91636f3e0666',
    summary: '原本只想练习发布产品。有人看到介绍页后表示愿意付费，他才动手搭试用版。',
    facts: [['开始做产品', '2018 年'], ['发布介绍页', '2020 年'], ['开发方式', '无代码']],
  }],
  ['xingmei-morningrocks', {
    revision: 'c862e0e3fcf86ad1',
    summary: '做设计的同时兼职编辑知乎日报的设计主题。后来把写作和视觉设计用在宇宙科普上。',
    facts: [['设计经历', '5 年'], ['独立运营', 'MorningRocks']],
  }],
  ['cai-xiaomi', {
    revision: '06d49662c3bcf230',
    summary: '做过外企财务主管。她从朋友圈走到市集，试过摄影和女装，也练习向陌生人介绍自己。',
    facts: [['受访时副业经历', '3 年多'], ['自由职业', '约 1 年']],
  }],
  ['zhao-chunxiang', {
    revision: 'b2d8b961b38e3a20',
    summary: '写过剧本、做过产品经理，转向独立开发后把食物识别和日常饮食记录放进一个应用。',
    facts: [['作品', '胃之书'], ['开发耗时', '两个半月']],
  }],
  ['vlad-priadko', {
    revision: '87f5d21cbe0ca454',
    summary: '想省去店铺长租，却买到无法通过当地检查的餐车。请教手艺人，改造后才开始出摊。',
    facts: [['地点', '温哥华'], ['改车耗时', '约 1 年'], ['经营方式', '移动咖啡车']],
  }],
  ['ivan-first-marathon', {
    revision: '6814edb8cba8e7fc',
    summary: '先放慢速度跑完 5 公里，再用跑走结合的方式挑战全马。目标是关门前抵达终点。',
    facts: [['首马', '2023.10'], ['完赛用时', '5 小时 36 分']],
  }],
  ['ivone-flashgo', {
    revision: 'f115cb18def0755b',
    summary: '记计划要分别打开日历、待办和备忘录。借助 AI，把这些功能做进了同一个界面。',
    facts: [['原来使用', '3 款应用'], ['开发耗时', '1 周'], ['作品', 'FlashGO']],
  }],
  ['brock-mcgoff', {
    revision: '83920f21076f2e2c',
    summary: '在软件公司全职上班时开始写男装博客，后来逐渐把精力转到自己的网站上。',
    facts: [['最初投入', '业余'], ['后来', '全职经营'], ['内容方向', '男装']],
  }],
  ['tiancai-nini', {
    revision: 'ecaf211daec109bf',
    summary: '从固定岗位转向自由职业时，她把演示文稿的设计能力用在可以多次出售的模板上。',
    facts: [['曾任职', '腾讯'], ['产品', '演示文稿模板']],
  }],
  ['celianjun', {
    revision: '27fd05d2848b9dda',
    summary: '一开始负责素材和推广，后来为解决办事难题自学做小程序，又把应用前后端连了起来。',
    facts: [['起点', '运营'], ['开发辅助', 'Gemini'], ['结果', '应用过审']],
  }],
  ['jinzhou-antdv', {
    revision: '6ff642fb404f895a',
    summary: '开源组件用的人越来越多，答疑和售后也占用时间。他开始研究模板定价与服务成本。',
    facts: [['项目', 'Ant Design Vue'], ['探索收入', '模板、定制']],
  }],
  ['tania-james', {
    revision: '4648b599cac9de92',
    summary: '教书和写小说都要专心。她尽量在其他工作开始前碰一碰自己的稿子，也允许偶尔做不到。',
    facts: [['写作时段', '清晨'], ['目标时长', '30 分钟']],
  }],
  ['zhong-ying', {
    revision: '9199fbfea30a0564',
    summary: '把工具上架到海外商店后，界面已经译成英文，分享入口却还围绕国内用户设计。',
    facts: [['产品', 'Pin'], ['当时的分享入口', '微信、QQ']],
  }],
  ['yan-lu-photo', {
    revision: 'ecf76e0c63253ed0',
    summary: '曾为联合国在华机构拍摄，后来逐渐转向线上摄影教育，也开始经营付费社群。',
    facts: [['转向线上', '2017 年起'], ['教程', '璐摄'], ['更新频率', '每周']],
  }],
  ['natagon-profitabilly', {
    revision: '8094ed7e25a49d82',
    summary: '为看清项目进展和收支，业余做了软件。主动联系客户后开始盈利，最终决定停止经营。',
    facts: [['调研', '2 周'], ['开发', '6 周'], ['结局', '盈利后关闭']],
  }],
  ['kaleb-garner', {
    revision: '394642ba020d359e',
    summary: '膝伤打断棒球生涯。在视光诊所工作时，他用免费课程自学编程，后来进入医疗软件行业。',
    facts: [['学习资源', 'freeCodeCamp、100Devs'], ['首个开发岗', '前端']],
  }],
  ['chen-suiyi', {
    revision: 'ceb064a66fb99a9e',
    summary: '在乡村独立做软件。回顾这一年时，他谈到注册公司，也谈到转型前保留稳定收入。',
    facts: [['复盘年份', '2023 年'], ['当年盈利产品', '2 款']],
  }],
  ['hanfeng-run', {
    revision: '836287c923eb8003',
    summary: '为准备半马，对比两座体育场的开门时间，选择了更适合上班前训练的跑道。',
    facts: [['黄龙开门', '7:00'], ['拱墅开门', '5:30'], ['固定训练', '每周二']],
  }],
  ['wilson-wilson', {
    revision: '0bff2da8cf76dd46',
    summary: '把客户评价放到客户自己的网站上，让访客顺便认识这款工具。参与推广的客户可挂推荐链接。',
    facts: [['产品', 'Senja'], ['推广入口', '评价组件署名']],
  }],
  ['jojo-chulong', {
    revision: 'a6243082ffd1f7c9',
    summary: '从做漫画汉化到进入漫画行业，开始组织创作者和读者，尝试制作不同题材的商业漫画。',
    facts: [['发起项目', '出笼'], ['协作工具', '共享文档、原型']],
  }],
  ['weixin-shenzhen', {
    revision: '93b060ec5c9120f2',
    summary: '在深圳卖过饰品，也为创作者做过咨询。转向自由职业后，在播客里复盘独自接活的经历。',
    facts: [['所在城市', '深圳'], ['节目', '新深圳女孩']],
  }],
  ['han-zhongzan', {
    revision: '7df60d7520f6aee2',
    summary: '学工业设计，毕业后做产品经理。为了实现自己的想法，自学编程，把种树和现实地理结合。',
    facts: [['作品顺序', '第 3 款应用'], ['游戏', '开垦世界']],
  }],
  ['jessica-freeman', {
    revision: '65f63a7fd8f80b38',
    summary: '喜欢设计，却很难适应公司的高压工时。她在职时就积累客户，算清收入后才独立接单。',
    facts: [['获客渠道', '社交平台'], ['客户', '创业者、非营利机构']],
  }],
  ['hallee', {
    revision: 'd8cc6535dd13ae08',
    summary: '转行后想系统读设计书，搬家才发现多数书只读一次。于是试着把阅读和长期收藏分开。',
    facts: [['城市', '深圳'], ['借书方式', '就近取还、邮寄']],
  }],
  ['tao-xinle', {
    revision: '9f1291fe7bbeeb21',
    summary: '从公司里的 iOS 开发转到独立做产品，和小团队一起探索不同方向，再回头复盘增长。',
    facts: [['扫描工具', '白描'], ['其他作品', '西江月、两个西柚']],
  }],
  ['milly-tamati', {
    revision: 'c7bdc1512b20b48d',
    summary: '围绕难用一个职位概括自己的从业者写邮件通讯，读者还可以加入社群讨论自己的定位。',
    facts: [['项目', 'Generalist World'], ['配套内容', '个人定位指南']],
  }],
  ['simon-awen', {
    revision: 'b1a6731fc380a5db',
    summary: '靠演示文稿特长入行，后来做产品、研究数据可视化，业余把演示技巧写成系列教程。',
    facts: [['毕业年份', '2013 年'], ['起点', '分析师'], ['后续', '自由设计师']],
  }],
  ['zhiqiang-haye', {
    revision: '08ef47d4900665fe',
    summary: '从技术社区走向独立做产品，除了写代码，还得自己琢磨营销和运营。',
    facts: [['参与维护', 'Chaos Mesh'], ['独立产品', 'Haye.ai']],
  }],
  ['saga-su', {
    revision: 'fab9c77444d3c776',
    summary: '从现有工具的用户抱怨中找机会。用户规模相近时，他更关心多少人愿意付钱解决问题。',
    facts: [['从业背景', '企业软件'], ['目标市场', '海外']],
  }],
  ['goukonglan', {
    revision: 'aec514c3c1e9b532',
    summary: '在同一家公司工作多年，住处变了几次。他按路线记录每次搬家后通勤时间的变化。',
    facts: [['记录跨度', '近 7 年'], ['一次雨天排队', '2.5 小时'], ['当次全程', '4.5 小时']],
  }],
  ['bluesky-shuangpin', {
    revision: '8061e020b89aae0a',
    summary: '同学看到双拼键位图就担心要背整张表。他把练习搬到手机上，让新手能直接上手。',
    facts: [['练习内容', '双拼输入'], ['平台', '微信小程序']],
  }],
  ['ke-li-ang-art', {
    revision: '460ddc175c1748c6',
    summary: '自由职业之后，专门留出一年重返常规职场，看看稳定岗位和个人艺术创作能否兼顾。',
    facts: [['观察期', '2023 年'], ['经历行业', '婚纱、户外、新能源']],
  }],
  ['philip-baretto', {
    revision: '271d5511a7527c65',
    summary: '注意到新手把静态文件放到网上很费力，他先做了托管工具，再到社区找早期用户。',
    facts: [['开始时间', '2019 年'], ['首单契机', 'Product Hunt 发布']],
  }],
  ['joshua-silver', {
    revision: 'ffcb6cf3dde47259',
    summary: '担心转行要重新读学位。和转过行的朋友聊过后，找到了一条边工作边受训的路径。',
    facts: [['原岗位', '产品管理'], ['新岗位', '救护助理'], ['城市', '伦敦']],
  }],
  ['li-jie-consulting', {
    revision: '06d7020b8fd76240',
    summary: '在朋友圈宣布创业，老朋友带来第一单。后来他在社群里回答专业问题，也拿到了大客户。',
    facts: [['首位客户', '相识 5 年'], ['首单报价周期', '3 个月']],
  }],
  ['jensding', {
    revision: 'fd85d3bfcdf39de1',
    summary: '担心孩子只从屏幕认识世界，就一起逛超市，拿手边的实物对照家庭开销。',
    facts: [['地点', '超市'], ['观察对象', '米面、肉蛋、蔬果']],
  }],
  ['ivan-nedelkovski', {
    revision: 'd9bfcaa2f92ec2b3',
    summary: '每天在平台筛项目、写提案，重复劳动越来越多。他先给自己做工具，再让同行实测接单。',
    facts: [['平台', 'Upwork'], ['原型耗时', '1 个周末'], ['作品', 'Lancer']],
  }],
  ['brian-casel', {
    revision: '3d8b5eb5992f86bb',
    summary: '做过几门自筹资金的生意，后来转向教人用 AI 制作软件，把免费演示和实操课程分开。',
    facts: [['免费渠道', 'YouTube'], ['付费内容', '课程、模板、社区']],
  }],
  ['rourou-bakery', {
    revision: '4220298bb1047baa',
    summary: '最初把代购的面包送到寝室楼下。第二家店位置偏，经营吃力，后来关店转做品牌运营。',
    facts: [['起步', '大三'], ['开店经历', '2 家'], ['转行地点', '上海']],
  }],
  ['dahuang-surf', {
    revision: 'bc60494f14afc4b6',
    summary: '离开地产公司后也试过重返职场。遇到合伙人后，在乡村开冲浪店，装修用上了老本行。',
    facts: [['专业', '建筑学'], ['地产管培生', '5 个月'], ['开店方式', '合伙']],
  }],
  ['keith-perhac', {
    revision: 'c9104a6b07a2cda8',
    summary: '客户看过分析结果后想自己登录查看。团队逐渐补上账号和计费，把内部工具独立出来。',
    facts: [['原用途', '团队内部分析'], ['产品', 'SegMetrics']],
  }],
  ['zhili-xingzou', {
    revision: '1021e168c518c729',
    summary: '翻相册时，旅途中的雨和家里的茶叶罐带回了不同的记忆，也提醒自己还有没写完的稿子。',
    facts: [['年终总结搁置', '1 年'], ['重新动笔', '2026 年初']],
  }],
  ['daoge-clock', {
    revision: '8f714967153a6001',
    summary: '时钟用途很简单，设备和用户偏好却越来越多。他得在响应功能请求与保持简洁间取舍。',
    facts: [['代表作', '极简时钟'], ['另一款应用', '极简笔记']],
  }],
  ['ali-abouelatta', {
    revision: 'd536ccd82c3e2fa1',
    summary: '每期通讯都追问一个产品最早的客户从哪来。第一次在 Product Hunt 发布时收获寥寥。',
    facts: [['研究范围', '前 1,000 位客户'], ['首次发布', '新增 2 位订阅者']],
  }],
  ['anuo-shanghai', {
    revision: '69705483d78b5852',
    summary: '白天在陆家嘴上班，业余经营小店。大部分面积留给烘焙设备，工作日依赖外卖。',
    facts: [['店铺面积', '31 平方米'], ['客座', '2 个'], ['城市', '上海']],
  }],
  ['lain-ux', {
    revision: '6ca95dc49c8de5d6',
    summary: '做过科技图书翻译和审校，也给《离线》写稿。后来用手绘草图探索用户体验设计。',
    facts: [['学术背景', '认知神经科学博士'], ['受访年份', '2015 年']],
  }],
  ['dabaodan-yiwu', {
    revision: '3b02691af75c3911',
    summary: '围绕义乌做播客，也带听众到当地游学。在播客节上分享独自经营时如何应对收入波动。',
    facts: [['受访时开公司', '2 个月'], ['业务', '播客、游学']],
  }],
  ['qiao-miao', {
    revision: '035fa9936dc65520',
    summary: '用一次需要出行的考试倒推年度计划。先算自己愿意付出的代价，再约定检查进展的时间。',
    facts: [['复盘年份', '2025 年'], ['考虑成本', '备考时间、出行预算']],
  }],
  ['jackie-worlds', {
    revision: '039b1ede6b844681',
    summary: '参加过黑客松，还搭了一套辅助制作应用的流程。制作互动世界时，他把模型花费也记了下来。',
    facts: [['制作耗时', '1 个多月'], ['互动世界', '183 个'], ['自述模型费', '2,000 多元']],
  }],
  ['jenny-xie', {
    revision: 'ac3ca09876a159f4',
    summary: '白天做编辑，晚上和周末写小说。她接受个人创作时偶尔绕路，进展不像编辑短稿那样明确。',
    facts: [['写作地点', '咖啡馆'], ['一次坐了', '6 小时'], ['有时只写', '2 句话']],
  }],
  ['kyle-connors', {
    revision: '24c81657ae600d91',
    summary: '客户不熟悉团队的缺陷管理软件，他业余做了简化版。免费方案很宽松，团队很少需要升级。',
    facts: [['产品', 'BugTower'], ['早期免费版', '多人、多项目']],
  }],
  ['komal-pandya-rao', {
    revision: 'ed62efc1acc6657f',
    summary: '白天在银行做产品管理，晚上和周末学画。创业后既向别人授权图案，也开发自己的文具。',
    facts: [['品牌', 'The Design Palette'], ['自制商品', '文具、贺卡']],
  }],
  ['jason-zigelbaum', {
    revision: '4b08180b3e9f8541',
    summary: '报表能看到顾客在哪一步离开，却很难说明原因。他做问卷，在客户购买或离开时直接提问。',
    facts: [['获客渠道', 'Shopify 应用商店'], ['经营方式', '独立经营']],
  }],
  ['jeff-notes', {
    revision: 'b53d12ba11c7535f',
    summary: '写得更多，订阅也在增长，持续忙碌却让他感到消耗。他开始用笔记梳理自己真正看重的事。',
    facts: [['职业', '产品经理'], ['记录工具', '焦虑盒子']],
  }],
  ['bhanu-teja-pachipulusu', {
    revision: 'feaeaed04710b7e3',
    summary: '让作者在 Notion 里写文章，再发布到博客。后来重写产品，重点控制使用量增长后的服务器成本。',
    facts: [['早期产品', 'MDX.one'], ['重写后', 'Feather']],
  }],
  ['lillian-li', {
    revision: '77eda56b5e3137a9',
    summary: '等人时下意识就想刷手机。她试着把手机留在口袋里，观察周围那些意想不到的小插曲。',
    facts: [['练习时间', '日常空档'], ['用途', '小说素材']],
  }],
  ['xuan-playlist', {
    revision: '81cdc93e6e30e9cc',
    summary: '在网易云音乐整理歌单获得播放收入。她还拆解了热播剧带来的集中搜索如何触达新听众。',
    facts: [['本职工作', '财务'], ['举例剧集', '玫瑰的故事']],
  }],
  ['dan-brown-ux', {
    revision: 'e67f12e714988941',
    summary: '对原来的工作失去兴趣后，他开始找不同岗位的同事交流。经前同事提醒，申请了内部空缺。',
    facts: [['原岗位', '技术写作'], ['转入', '体验设计'], ['跳槽前积累', '约 3 年']],
  }],
  ['daniel-abebe', {
    revision: '8261f2f1ee3002e9',
    summary: '第一次创业没核实需求就借钱开发。再创业时先访谈企业，产品未完成就签下了预付合同。',
    facts: [['联系企业', '80 家'], ['交流', '20 次'], ['首份合同', '预付']],
  }],
  ['mou-hui', {
    revision: 'd2eeefb603708c74',
    summary: '时间记录一旦漏记就容易放弃。练字时，他换了一支容易打理的笔，允许自己停一天再继续。',
    facts: [['开始练字', '2025.10'], ['临摹', '兰亭集序']],
  }],
  ['alex-hu-weplate', {
    revision: '8eb21ea0eedb108c',
    summary: '从学生用餐问题出发，试着把技术卖给学校餐饮团队。即便提出免费试用，采购仍很难推进。',
    facts: [['首轮接触', '十多所学校'], ['项目周期', '8 个月'], ['结果', '已关停']],
  }],
  ['lauren-martin', {
    revision: 'efae7d81d9c784e8',
    summary: '原本准备做纺织品设计，巡演改变了职业计划。演出少了以后，重新画了乐队以外的题材。',
    facts: [['全职入团', '2016 年'], ['后续方向', '插画创作']],
  }],
  ['zailushang-chengdu', {
    revision: 'b8d81db9641d4af9',
    summary: '建筑师回到成都后，在小红书介绍家乡的腊肠和腊肉。首月订单很少，后来一篇笔记带来转机。',
    facts: [['此前工作', '中东'], ['回国后', '成都'], ['副业', '家乡特产']],
  }],
  ['preeti-nigam', {
    revision: 'e2e011488baa5b0f',
    summary: '做过公关和教学，转行前先存下生活费，系统学设计，再把真实问题写成求职案例。',
    facts: [['储备生活费', '任教期间'], ['转向', '体验设计']],
  }],
  ['james-tu', {
    revision: '31d445a98222f53b',
    summary: '从手机换到微单、单反，最后又回到手机。拍摄时把站位、视角和观察距离当作练习。',
    facts: [['记录周期', '365 天'], ['拍摄频率', '每天 1 张'], ['主力', 'iPhone 5s']],
  }],
  ['omer-taban', {
    revision: 'e65d651d13cdca1e',
    summary: '开发了带游戏机制的团队工具，直到首批用户全部离开才回头访谈，后来结束了项目。',
    facts: [['首批用户流失', '4 周内'], ['推广渠道', 'X、Product Hunt']],
  }],
  ['ashley-dreyfus', {
    revision: 'ecc6b9e9dadec40b',
    summary: '打工时想攒钱买块绘图板。后来她把长了腿的树、喝咖啡的猫画进插画和壁画。',
    facts: [['第一份工作', '冰淇淋店'], ['创作方向', '插画、壁画']],
  }],
  ['emma-kershaw', {
    revision: '70ada55d6362736a',
    summary: '在医院整理病历时就想靠写作谋生。先用博客和编辑实习积累作品，后来开始自由接稿。',
    facts: [['原岗位', '医院行政'], ['时尚文案经历', '1 年']],
  }],
  ['lav-crnobrnja', {
    revision: '79d54fa09fc617b5',
    summary: '团队扩大后，请假管理变得费力。他们先做了能用的版本，等用户提出要求再加日历等功能。',
    facts: [['首版平台', 'Slack'], ['支持假别', '1 种']],
  }],
  ['francois-mommens', {
    revision: '5bff0951bd51beb3',
    summary: '为确认合作方是否保留约好的外链，他把手工回访变成自动监测，后来又开放部分免费工具。',
    facts: [['首版开发', '约 3 周'], ['工具', 'Linkody']],
  }],
]);
