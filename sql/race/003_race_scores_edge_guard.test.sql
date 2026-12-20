-- 西湖飞车 Edge 写入迁移自检：在执行完 003_race_scores_edge_guard.sql 后整段运行，最后自动 ROLLBACK。

begin;

-- 1. anon / authenticated 不能直接 INSERT，不能调用 race_submit_score，也不能读 player_key / ip_hash
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);

    begin
      insert into public.race_scores (player_key, nickname, laps, lap_ms, total_ms, best_lap_ms, version)
      values ('direct-key-0123456789abcdef0123456789abcdef', '直连测试', 2, '{85000,86000}', 171000, 85000, '2');
      raise exception 'check 1a: % can insert directly into race_scores', r;
    exception when insufficient_privilege then null;
    end;

    begin
      perform public.race_submit_score('rpc-key-0123456789abcdef0123456789abcdef', '测试', '{85000,86000}', 171000, 85000, '2', null);
      raise exception 'check 1b: % can execute race_submit_score', r;
    exception when insufficient_privilege then null;
    end;

    begin
      perform ip_hash from public.race_scores limit 1;
      raise exception 'check 1c: % can read ip_hash', r;
    exception when insufficient_privilege then null;
    end;

    begin
      perform player_key from public.race_scores limit 1;
      raise exception 'check 1d: % can read player_key', r;
    exception when insufficient_privilege then null;
    end;

    perform count(*) from public.race_leaderboard;
    reset role;
  end loop;
end $$;

-- 2. service_role 可以通过 race_submit_score 正常写入并返回最新个人最佳
set local role service_role;

do $$
declare
  res jsonb;
  ip_a text := repeat('a', 64);
begin
  res := public.race_submit_score(
    'svc-key-1-0123456789abcdef0123456789abcdef',
    ' 西湖测试 ',
    '{82000,83000}',
    165000,
    82000,
    '2',
    ip_a
  );
  if res->'best'->>'nickname' <> '西湖测试' then
    raise exception 'check 2a: unexpected nickname %', res;
  end if;
  if (res->'best'->>'total_ms')::int <> 165000 then
    raise exception 'check 2b: unexpected total_ms %', res;
  end if;

  -- 3. 同一玩家 100 秒内重复提交被拒绝
  begin
    perform public.race_submit_score(
      'svc-key-1-0123456789abcdef0123456789abcdef',
      '西湖测试',
      '{81000,82000}',
      163000,
      81000,
      '2',
      repeat('b', 64)
    );
    raise exception 'check 3: duplicate player submission within 100s was accepted';
  exception when program_limit_exceeded then null;
  end;

  -- 4. 同一 IP 10 分钟内超过 3 次（即使换 player_key）被限流
  perform public.race_submit_score('svc-key-2-0123456789abcdef0123456789abcdef', '车手二号', '{84000,85000}', 169000, 84000, '2', ip_a);
  perform public.race_submit_score('svc-key-3-0123456789abcdef0123456789abcdef', '车手三号', '{85000,86000}', 171000, 85000, '2', ip_a);
  begin
    perform public.race_submit_score('svc-key-4-0123456789abcdef0123456789abcdef', '车手四号', '{86000,87000}', 173000, 86000, '2', ip_a);
    raise exception 'check 4: 4th submission from same ip_hash within 10 minutes was accepted';
  exception when program_limit_exceeded then null;
  end;

  -- 5. 非法 ip_hash / 版本号被拒绝
  begin
    perform public.race_submit_score('svc-key-5-0123456789abcdef0123456789abcdef', '测试五', '{86000,87000}', 173000, 86000, '2', 'not-a-sha256');
    raise exception 'check 5a: bad ip_hash accepted';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.race_submit_score('svc-key-6-0123456789abcdef0123456789abcdef', '测试六', '{86000,87000}', 173000, 86000, '1', null);
    raise exception 'check 5b: old version accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

select 'race_scores_edge_guard: all checks passed' as result;
rollback;
