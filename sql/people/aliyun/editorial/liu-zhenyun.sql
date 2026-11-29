-- 刘震云人物档案。由有编辑权限的站主在人物源库载入，生成一组待发布草稿。
-- 保留现有同名记录和所有已有人物的排位。待复核后使用现有变更集发布流程。
begin;

do $edit$
declare
  content jsonb := $content$
{
  "sources": [
    {
      "key": "yanjin",
      "title": "延津县政府｜著名作家刘震云",
      "url": "https://yanjin.gov.cn/newsinfo/5.html",
      "published_at": null,
      "kind": "official"
    },
    {
      "key": "pku",
      "title": "北京大学新闻网｜刘震云：挑战荒漠化的语言",
      "url": "https://news.pku.edu.cn/info/3021/140721.htm",
      "published_at": "2008-01-16",
      "kind": "self"
    },
    {
      "key": "cwa",
      "title": "中国作协会员辞典｜刘震云",
      "url": "https://www.chinawriter.com.cn/n1/2016/0627/c404939-28490036.html",
      "published_at": "2016-06-27",
      "kind": "official"
    },
    {
      "key": "interview",
      "title": "刘震云、张英｜和文学恋爱",
      "url": "https://www.chinawriter.com.cn/n1/2022/1226/c405057-32593555.html",
      "published_at": "2022-12-26",
      "kind": "self"
    },
    {
      "key": "tower",
      "title": "刘震云访谈｜数学不好的人不能成为好作家",
      "url": "https://www.chinawriter.com.cn/n1/2016/1122/c403994-28885486.html",
      "published_at": "2016-11-22",
      "kind": "self"
    },
    {
      "key": "home",
      "title": "郭宝亮｜先锋姿态、批判精神、创新追求",
      "url": "https://www.chinawriter.com.cn/n1/2021/0716/c429370-32159387.html",
      "published_at": "2021-07-16",
      "kind": "critic"
    },
    {
      "key": "famine",
      "title": "刘震云访谈｜灾难，我们拒绝遗忘",
      "url": "https://www.chinawriter.com.cn/news/2012/2012-11-29/147799.html",
      "published_at": "2012-11-29",
      "kind": "self"
    },
    {
      "key": "reviews",
      "title": "中国作家网｜流民寻根的“布道”与“抒情”",
      "url": "https://www.chinawriter.com.cn/n1/2025/0620/c404030-40505028.html",
      "published_at": "2025-06-20",
      "kind": "critic"
    },
    {
      "key": "award",
      "title": "中国作协｜历届茅盾文学奖获奖作品一览",
      "url": "https://www.chinawriter.com.cn/n1/2019/0816/c405645-31300293.html",
      "published_at": "2023-08-11",
      "kind": "official"
    },
    {
      "key": "excerpt",
      "title": "《花城》｜《一日三秋》节选",
      "url": "https://www.chinawriter.com.cn/n1/2021/0721/c418960-32164924.html",
      "published_at": "2021-07-22",
      "kind": "self"
    },
    {
      "key": "salty",
      "title": "新华网｜《咸的玩笑》书写普通人生活中的难与暖",
      "url": "https://www.xinhuanet.com/politics/20251205/c26c64de9636423eb398c4f3a3456494/c.html",
      "published_at": "2025-12-05",
      "kind": "report"
    },
    {
      "key": "world",
      "title": "人民文学出版社｜刘震云获第13届花踪世界华文文学奖",
      "url": "https://www.chinawriter.com.cn/n1/2026/0901/c404090-40790195.html",
      "published_at": "2026-09-01",
      "kind": "official"
    }
  ],
  "events": [
    {
      "date": "1958-05-01",
      "prec": "month",
      "title": "生于河南延津",
      "valence": "turn",
      "importance": 2,
      "body": "刘震云出生在河南延津的农家，童年主要由外祖母照料。他在后来的访谈里多次谈到外祖母和乡邻给他的影响。",
      "commentary": "延津的亲人、乡音和说笑方式，后来都变成了他理解人物的线索。",
      "sources": [
        "yanjin",
        "pku",
        "interview"
      ]
    },
    {
      "date": "1973-01-01",
      "prec": "year",
      "title": "十五岁参军",
      "valence": "turn",
      "importance": 2,
      "body": "1973年入伍，至1978年退役。据他回忆，有位在部队写诗的战友鼓励他试着写东西。",
      "commentary": "写作最早由一个熟悉他的人点出来。那时他看得见的第一步，是先把事情说清楚。",
      "sources": [
        "pku",
        "cwa"
      ]
    },
    {
      "date": "1978-01-01",
      "prec": "year",
      "title": "回乡教书，考入北大",
      "valence": "turn",
      "importance": 3,
      "body": "退役后短暂回乡当中学教师。同年参加高考，进入北京大学中文系。在校期间开始试写小说，也向学生刊物《未名湖》投稿。",
      "commentary": "参军、教书和进大学，让他在成为职业写作者前就接触了几种很不相同的日常生活。",
      "sources": [
        "pku",
        "interview"
      ]
    },
    {
      "date": "1982-01-01",
      "prec": "year",
      "title": "毕业进入《农民日报》",
      "valence": "turn",
      "importance": 2,
      "body": "从北京大学中文系毕业，进入《农民日报》，后来历任记者、文化部主任和编委。他也继续写小说和投稿。",
      "commentary": "报社是谋生的地方，也是接触工作秩序和人情往来的现场。",
      "sources": [
        "pku",
        "cwa",
        "tower"
      ]
    },
    {
      "date": "1987-01-01",
      "prec": "year",
      "title": "《塔铺》在《人民文学》发表",
      "valence": "up",
      "importance": 3,
      "body": "短篇小说《塔铺》在《人民文学》发表，写一群乡村青年为高考复习的生活，后来获全国优秀短篇小说奖。其后有《新兵连》《单位》等作品发表。",
      "commentary": "他把自己熟悉的高考年代交给一群有各自难处的人物。读者能看到，一场考试如何牵动不同人的日子。",
      "sources": [
        "yanjin",
        "cwa",
        "tower"
      ]
    },
    {
      "date": "1991-01-01",
      "prec": "year",
      "title": "《一地鸡毛》写进日常琐事",
      "valence": "turn",
      "importance": 3,
      "body": "《一地鸡毛》发表，围绕小林的工作与家庭展开。同年，刘震云从北京师范大学与鲁迅文学院合办的研究生班毕业。",
      "commentary": "豆腐、家务和单位里的难处，都有具体的人在承担。他开始让细小的摩擦支撑整篇小说。",
      "sources": [
        "cwa",
        "reviews",
        "home"
      ]
    },
    {
      "date": "1992-01-01",
      "prec": "year",
      "title": "发表《温故一九四二》",
      "valence": "turn",
      "importance": 3,
      "body": "发表带有调查笔记色彩的《温故一九四二》，追查1942年河南饥荒与逃荒者的遭遇。九十年代也陆续创作了几部长篇故乡小说。",
      "commentary": "和《一地鸡毛》并着读，可以看见他的笔怎么从眼前的日常转入历史，又继续追问具体的人怎样过日子。",
      "sources": [
        "famine",
        "home"
      ]
    },
    {
      "date": "2003-01-01",
      "prec": "year",
      "title": "《手机》把说话变成题目",
      "valence": "turn",
      "importance": 2,
      "body": "长篇《手机》出版，冯小刚执导的同名电影同年上映。小说通过主持人严守一的工作与私生活，写手机进入日常后说话方式和人际关系的变化。",
      "commentary": "问一个人说了什么之外，他也开始追问，这句话对谁说，有哪些事又只能瞒着对方。",
      "sources": [
        "pku",
        "reviews",
        "interview"
      ]
    },
    {
      "date": "2009-01-01",
      "prec": "year",
      "title": "出版《一句顶一万句》",
      "valence": "up",
      "importance": 3,
      "body": "《一句顶一万句》出版，分为出延津与回延津两部，借两代人的出走和返乡写人与人寻找谈得来的人。",
      "commentary": "这部书把平时很少被认真追问的事写到了中心。身边人再多，找到一个能说心里话的人也要靠运气，靠一次次试探。",
      "sources": [
        "reviews",
        "world"
      ]
    },
    {
      "date": "2011-08-20",
      "prec": "day",
      "title": "获第八届茅盾文学奖",
      "valence": "up",
      "importance": 3,
      "body": "《一句顶一万句》获第八届茅盾文学奖。",
      "commentary": "这部小说的分量也在于它问的事不分读者出身。谁都经历过想说一件事，却一时想不起可以找谁。",
      "sources": [
        "award",
        "interview"
      ]
    },
    {
      "date": "2012-01-01",
      "prec": "year",
      "title": "《一九四二》上映",
      "valence": "up",
      "importance": 2,
      "body": "刘震云担任电影《一九四二》的编剧，冯小刚执导，改编自《温故一九四二》。这年他的长篇《我不是潘金莲》也问世。",
      "commentary": "早年的调查写作进入了电影。小说中的一个地方史问题，到了影院里有了更广的受众。",
      "sources": [
        "famine",
        "reviews"
      ]
    },
    {
      "date": "2021-07-01",
      "prec": "month",
      "title": "《一日三秋》再回延津",
      "valence": "turn",
      "importance": 2,
      "body": "长篇小说《一日三秋》问世。书中有在延津寻笑话的花二娘，也有离乡者、豫剧演员和寻常父子。",
      "commentary": "笑话在他笔下有了更多用处。一个人讲笑话的时候，也可能是在把难过的事讲给别人听。",
      "sources": [
        "excerpt",
        "reviews"
      ]
    },
    {
      "date": "2025-12-01",
      "prec": "month",
      "title": "出版《咸的玩笑》",
      "valence": "turn",
      "importance": 2,
      "body": "长篇小说《咸的玩笑》出版，写杜太白从中学教师到红白事主持人、街头小贩的身份变化。",
      "commentary": "他把注意力放在一次变故过后的生活上。头衔丢了，人还是要重新安顿自己，也还会遇见愿意搭把手的人。",
      "sources": [
        "salty",
        "world"
      ]
    },
    {
      "date": "2026-08-01",
      "prec": "month",
      "title": "当选花踪世界华文文学奖得主",
      "valence": "up",
      "importance": 2,
      "body": "马来西亚《星洲日报》花踪文学奖工委会公布，刘震云当选第13届花踪世界华文文学奖得主。",
      "commentary": "延津的口音和家常事写得足够具体，才能让远方的读者在完全不同的地方认出相似的人情。",
      "sources": [
        "world"
      ]
    }
  ],
  "arcs": [
    {
      "label": "延津乡土",
      "role": "在故乡长大",
      "color": "olive",
      "lane": 0,
      "start": "1958-05-01",
      "start_prec": "month",
      "end": "1973-01-01",
      "end_prec": "year",
      "summary": "外祖母、乡亲和家常话，是以后反复回到延津写作的起点。",
      "sources": [
        "yanjin",
        "pku",
        "interview"
      ]
    },
    {
      "label": "西北军旅",
      "role": "士兵",
      "color": "gray",
      "lane": 1,
      "start": "1973-01-01",
      "start_prec": "year",
      "end": "1978-01-01",
      "end_prec": "year",
      "summary": "参军五年，受到写诗战友的鼓励。",
      "sources": [
        "pku",
        "cwa"
      ]
    },
    {
      "label": "北大中文系",
      "role": "学生",
      "color": "blue",
      "lane": 0,
      "start": "1978-01-01",
      "start_prec": "year",
      "end": "1982-01-01",
      "end_prec": "year",
      "summary": "退役后考入北大，在校时开始练习写小说。",
      "sources": [
        "pku",
        "interview"
      ]
    },
    {
      "label": "新闻工作与早期小说",
      "role": "记者、小说作者",
      "color": "teal",
      "lane": 1,
      "start": "1982-01-01",
      "start_prec": "year",
      "end": "1992-01-01",
      "end_prec": "year",
      "summary": "在《农民日报》工作，从《塔铺》《单位》写到《一地鸡毛》和《温故一九四二》。",
      "sources": [
        "cwa",
        "home"
      ]
    },
    {
      "label": "写故乡和人怎样说话",
      "role": "小说家",
      "color": "violet",
      "lane": 0,
      "start": "1992-01-01",
      "start_prec": "year",
      "end": "2021-01-01",
      "end_prec": "year",
      "summary": "沿着故乡、历史和言说展开长篇。从《手机》到《一句顶一万句》，说话成为一条贯穿的线索。",
      "sources": [
        "home",
        "reviews",
        "world"
      ]
    },
    {
      "label": "幽默里写人的处境",
      "role": "小说家",
      "color": "orange",
      "lane": 1,
      "start": "2021-07-01",
      "start_prec": "month",
      "end": null,
      "end_prec": null,
      "summary": "《一日三秋》和《咸的玩笑》继续写生活的难处，也写普通人是怎样在平常日子里找乐趣的。",
      "sources": [
        "excerpt",
        "salty"
      ]
    }
  ],
  "achievements": [
    {
      "period": "1987–1988",
      "text": "《塔铺》获全国优秀短篇小说奖",
      "sources": [
        "cwa",
        "yanjin"
      ]
    },
    {
      "period": "2011",
      "text": "《一句顶一万句》获第八届茅盾文学奖",
      "sources": [
        "award"
      ]
    },
    {
      "period": "2026",
      "text": "第13届花踪世界华文文学奖",
      "sources": [
        "world"
      ]
    }
  ],
  "take": "我喜欢刘震云写普通人的眼光。他在离开延津、读书、做记者之后，还一次次回到自己熟悉的人，听他们怎样过日子。从《塔铺》里把希望押在考试上的青年，到《一句顶一万句》里找人说话的人，再到《咸的玩笑》里换了几次营生的杜太白，他给这些人物留了足够的篇幅。看完他写的人，再去看身边一个平常人，会想多问一句，也愿意多听一会儿。"
}
$content$::jsonb;
  edit_id uuid;
  person_id_value uuid;
  source_id_value uuid;
  target_id_value uuid;
  source_ids jsonb := '{}'::jsonb;
  entry jsonb;
  source_key text;
  event_order integer := 0;
  arc_order integer := 0;
  achievement_order integer := 0;
  next_rank integer;
begin
  if not public.can_edit() then
    raise exception '人物草稿需要编辑权限';
  end if;

  if exists (select 1 from public.persons where slug = 'liu-zhenyun' or name_zh = '刘震云' or name = '刘震云') then
    raise notice '刘震云已存在，保留现有档案';
    return;
  end if;

  insert into public.changesets (title, note, origin)
  values ('刘震云 · 人物档案', '人生主线、事件、成就和出处', 'manual')
  returning id into edit_id;

  select coalesce(max(featured_rank), 0) + 1 into next_rank from public.persons;
  insert into public.persons
    (slug, name, name_zh, birth_date, birth_prec, birth_place, role, fields, take_text, take_updated_at, draft, changeset_id)
  values
    ('liu-zhenyun', 'Liu Zhenyun', '刘震云', date '1958-05-01', 'month', '河南新乡延津',
     '小说家、编剧', array['中国当代文学', '小说', '编剧'], content->>'take', date '2026-11-29',
     case when next_rank <= 100 then jsonb_build_object('featured_rank', next_rank) end, edit_id)
  returning id into person_id_value;

  for entry in select value from jsonb_array_elements(content->'sources') loop
    insert into public.sources (url, canonical_url, title, published_at, kind, changeset_id)
    values (entry->>'url', entry->>'url', entry->>'title', (entry->>'published_at')::date, entry->>'kind', edit_id)
    on conflict (canonical_url) do nothing
    returning id into source_id_value;
    if source_id_value is null then
      select id into strict source_id_value from public.sources where canonical_url = entry->>'url' and status = 'published';
    end if;
    source_ids := source_ids || jsonb_build_object(entry->>'key', source_id_value);
  end loop;

  for entry in select value from jsonb_array_elements(content->'events') loop
    event_order := event_order + 1;
    insert into public.tl_events
      (event_date, date_prec, title, valence, importance, then_text, commentary, sort, changeset_id)
    values
      ((entry->>'date')::date, entry->>'prec', entry->>'title', entry->>'valence',
       (entry->>'importance')::smallint, entry->>'body', entry->>'commentary', event_order, edit_id)
    returning id into target_id_value;

    insert into public.tl_event_people (event_id, person_id, changeset_id)
    values (target_id_value, person_id_value, edit_id);

    for source_key in select value from jsonb_array_elements_text(entry->'sources') loop
      insert into public.citations (source_id, target_type, target_id, changeset_id)
      values ((source_ids->>source_key)::uuid, 'event', target_id_value, edit_id);
    end loop;
  end loop;

  for entry in select value from jsonb_array_elements(content->'arcs') loop
    arc_order := arc_order + 1;
    insert into public.tl_arcs
      (person_id, label, role_text, color, lane, start_date, start_prec, end_date, end_prec, summary, sort, changeset_id)
    values
      (person_id_value, entry->>'label', entry->>'role', entry->>'color', (entry->>'lane')::smallint,
       (entry->>'start')::date, entry->>'start_prec', (entry->>'end')::date, entry->>'end_prec',
       entry->>'summary', arc_order, edit_id)
    returning id into target_id_value;

    for source_key in select value from jsonb_array_elements_text(entry->'sources') loop
      insert into public.citations (source_id, target_type, target_id, changeset_id)
      values ((source_ids->>source_key)::uuid, 'arc', target_id_value, edit_id);
    end loop;
  end loop;

  for entry in select value from jsonb_array_elements(content->'achievements') loop
    achievement_order := achievement_order + 1;
    insert into public.person_achievements (person_id, period_text, text, sort, changeset_id)
    values (person_id_value, entry->>'period', entry->>'text', achievement_order, edit_id)
    returning id into target_id_value;

    for source_key in select value from jsonb_array_elements_text(entry->'sources') loop
      insert into public.citations (source_id, target_type, target_id, changeset_id)
      values ((source_ids->>source_key)::uuid, 'achievement', target_id_value, edit_id);
    end loop;
  end loop;
end
$edit$;

commit;

select id, title, status
from public.changesets
where id = (select changeset_id from public.persons where slug = 'liu-zhenyun');
