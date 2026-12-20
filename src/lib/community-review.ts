import type { SupabaseClient } from '@supabase/supabase-js';
import { communityFunctionFetch } from './community-transport.ts';
import { isSiteOwnerCandidate } from './site-admin.ts';

export type ReviewStatus = 'pending' | 'published' | 'rejected' | 'withdrawn';

export interface ReviewPost {
  id: number;
  nickname: string;
  city: string;
  age: number;
  gender: string;
  title: string;
  status: ReviewStatus;
  occupation?: string;
  about?: string;
  looking_for?: string;
  review_reason?: string;
  reviewed_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ReviewPhoto {
  id: string;
  url: string;
  thumb: string;
  width?: number;
  height?: number;
}

export interface ReviewDetail {
  post: ReviewPost;
  contact: { contact: string; share_contact: boolean; public_contact?: boolean } | null;
  photos: ReviewPhoto[];
  version: string;
}

export type ReviewCounts = Record<ReviewStatus, number>;

export interface ReviewAccessResponse {
  owner: boolean;
  pendingCount: number;
}

export interface ReviewListResponse {
  posts: ReviewPost[];
  more: boolean;
  counts?: ReviewCounts | null;
}

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: '待审核',
  published: '已发布',
  rejected: '未通过',
  withdrawn: '已下架',
};

export function validateReviewPhotoUrl(value: unknown, baseUrl: string): string {
  if (typeof value !== 'string') throw new Error('invalid_photo');
  const expected = new URL(baseUrl);
  const url = new URL(value);
  if (
    url.origin !== expected.origin
    || url.username
    || url.password
    || url.hash
    || !url.pathname.startsWith('/storage/v1/object/sign/meet-photos/')
    || !url.searchParams.get('token')
  ) {
    throw new Error('invalid_photo');
  }
  return url.href;
}

export function explainReviewError(error: unknown, mode: 'owner' | 'link' = 'owner'): string {
  const code = error instanceof Error ? error.message : '';
  const messages: Record<string, string> = {
    login_required: '登录已过期，请重新登录站主账号。',
    owner_required: '当前账号没有社区帖审核权限。',
    review_unauthorized: mode === 'link'
      ? '审核授权已失效，请重新打开专属审核链接。'
      : '审核授权已失效，请重新登录站主账号。',
    post_changed: '帖子已被修改或处理，请重新查看最新内容后再审核。',
    post_missing: '帖子已被删除。',
    invalid_review: '当前状态不允许此操作，或未填写拒绝 / 下架原因。',
    photos_not_ready: '照片尚未就绪，暂不能审核。',
    forbidden_origin: '当前网址未获准使用审核服务。',
    origin_denied: '当前网址未获准使用审核服务。',
  };
  return messages[code] || '审核服务暂不可用，请稍后重试。';
}

export async function ownerReviewRequest<T = Record<string, unknown>>(
  config: { url: string; key: string },
  client: Pick<SupabaseClient, 'auth'>,
  input: Record<string, unknown>,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  const { data: { session }, error } = await client.auth.getSession();
  if (error || !session || !isSiteOwnerCandidate(session.user)) {
    throw new Error('owner_required');
  }
  const timeout = AbortSignal.timeout(20000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await communityFunctionFetch(config, fetcher)(`${config.url}/functions/v1/meet-api/meet-review`, {
    method: 'POST',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal: combined,
    headers: {
      'Content-Type': 'application/json',
      apikey: config.key,
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(input),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || 'review_unavailable');
  return data as T;
}
