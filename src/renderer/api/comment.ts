import request from '@/utils/request';

/** 网易云评论用户（接口只返回展示所需字段的最小子集） */
export interface CommentUser {
  userId: number;
  nickname: string;
  avatarUrl?: string;
  vipType?: number;
}

/** 网易云评论的 IP 归属地信息（实测为对象，也可能缺省） */
export interface CommentIpLocation {
  ip?: string | null;
  location?: string;
  userId?: number;
}

/** 网易云歌曲评论 */
export interface MusicComment {
  commentId: number;
  content: string;
  /** 毫秒时间戳 */
  time: number;
  likedCount: number;
  liked?: boolean;
  ipLocation?: CommentIpLocation | string;
  user: CommentUser;
}

/** `/comment/music` 返回结构（已实测：无外层 data 包裹） */
export interface MusicCommentsResponse {
  code: number;
  total: number;
  more: boolean;
  comments: MusicComment[];
  hotComments?: MusicComment[];
  moreHot?: boolean;
}

/**
 * 获取网易云歌曲评论（只读）
 * 底层接口 `/api/v1/resource/comments/R_SO_4_{id}`，评论归属只取决于网易云歌曲 ID，
 * 与当前实际播放音源无关，因此换源后音频版本可能与评论不一致。
 */
export const getMusicComments = (id: number, offset = 0, limit = 20) => {
  return request.get<MusicCommentsResponse>('/comment/music', {
    params: { id, offset, limit }
  });
};
