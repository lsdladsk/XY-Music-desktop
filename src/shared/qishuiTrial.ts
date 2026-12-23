/**
 * 汽水音乐试听接入（实验分支 feature/qishui-labs）共享类型与 IPC 通道名。
 *
 * 说明：
 * - 仅用于主进程 / 预加载 / 渲染进程之间传递只读的匿名接口数据；
 * - 不含任何账号、Cookie 或登录凭证，不包含写操作（喜欢/收藏/歌单修改等一律不接）；
 * - 若需整块回滚汽水功能，删除本文件及所有引用 `qishuiTrial` / `qishui` 的新增文件即可。
 */
export const QISHUI_TRIAL_CHANNELS = {
  search: 'qishui-trial:search',
  searchPlaylists: 'qishui-trial:search-playlists',
  audio: 'qishui-trial:audio',
  feedModes: 'qishui-trial:feed-modes',
  feed: 'qishui-trial:feed',
  playlistTracks: 'qishui-trial:playlist-tracks',
  recommendPlaylists: 'qishui-trial:recommend-playlists',
  radios: 'qishui-trial:radios',
  radioTracks: 'qishui-trial:radio-tracks',
  artistDetail: 'qishui-trial:artist-detail',
  artistSongs: 'qishui-trial:artist-songs',
  trackDetail: 'qishui-trial:track-detail',
  lyric: 'qishui-trial:lyric'
} as const;

export interface QishuiTrialArtist {
  id: string;
  name: string;
}

export interface QishuiTrialTrack {
  /** 汽水曲目 ID（19 位数字字符串，超出 JS 安全整数范围，始终按字符串传递） */
  id: string;
  name: string;
  artists: QishuiTrialArtist[];
  durationMs: number;
  coverUrl: string;
}

export interface QishuiTrialSearchResponse {
  ok: boolean;
  items: QishuiTrialTrack[];
  hasMore: boolean;
  /** 下一页游标（接口返回的 next_cursor），无更多时为空 */
  nextCursor?: string;
  error?: string;
}

export interface QishuiTrialAudioResponse {
  ok: boolean;
  /**
   * 音频播放地址：主进程代理 URL（qishui-media://audio/…），
   * 实际由主进程转发接口返回的 HTTPS 直链（CDN 会拒绝带 Referer 的浏览器请求）。
   */
  url?: string;
  /** 是否为试听片段（VIP 曲目只返回 30/60 秒片段） */
  isPreview?: boolean;
  previewDurationMs?: number;
  previewStartMs?: number;
  quality?: string;
  bitrate?: number;
  error?: string;
}

// ==================== 歌单 ====================

export interface QishuiTrialPlaylist {
  id: string;
  title: string;
  coverUrl: string;
  trackCount: number;
  desc: string;
  ownerName: string;
  ownerId: string;
}

export interface QishuiTrialPlaylistsResponse {
  ok: boolean;
  items: QishuiTrialPlaylist[];
  hasMore: boolean;
  error?: string;
}

export interface QishuiTrialPlaylistDetailResponse {
  ok: boolean;
  playlist?: QishuiTrialPlaylist;
  items: QishuiTrialTrack[];
  hasMore: boolean;
  nextCursor?: string;
  error?: string;
}

// ==================== 推荐 ====================

export interface QishuiTrialFeedMode {
  id: string;
  name: string;
  group: string;
  coverUrl: string;
}

export interface QishuiTrialFeedModesResponse {
  ok: boolean;
  items: QishuiTrialFeedMode[];
  error?: string;
}

export interface QishuiTrialTracksResponse {
  ok: boolean;
  items: QishuiTrialTrack[];
  hasMore: boolean;
  nextCursor?: string;
  error?: string;
}

export interface QishuiTrialRadio {
  id: string;
  title: string;
  desc: string;
  coverUrl: string;
}

export interface QishuiTrialRadiosResponse {
  ok: boolean;
  items: QishuiTrialRadio[];
  error?: string;
}

// ==================== 歌手 / 详情 / 歌词 ====================

export interface QishuiTrialArtistDetail {
  id: string;
  name: string;
  avatarUrl: string;
  intro: string;
  trackCount: number;
  nationality: string;
}

export interface QishuiTrialArtistDetailResponse {
  ok: boolean;
  artist?: QishuiTrialArtistDetail;
  error?: string;
}

export interface QishuiTrialComment {
  id: string;
  content: string;
  /** 点赞数 */
  likedCount: number;
  /** 评论时间（Unix 秒） */
  createdAt: number;
  nickname: string;
  avatarUrl: string;
  /** IP 属地（接口返回则展示） */
  ipLabel: string;
}

export interface QishuiTrialTrackDetailResponse {
  ok: boolean;
  track?: QishuiTrialTrack;
  /** 逐字歌词原文（汽水 YRC 格式，可直接交给现有歌词解析器） */
  lyric: string;
  /** 热门评论（接口只返回前 5 条，无完整分页列表） */
  comments: QishuiTrialComment[];
  commentCount: number;
  /** 相关歌手歌曲（接口返回约 10 首） */
  artistTracks: QishuiTrialTrack[];
  /** 榜单歌曲（接口返回约 15 首） */
  chartTracks: QishuiTrialTrack[];
  error?: string;
}

export interface QishuiTrialLyricResponse {
  ok: boolean;
  content: string;
  error?: string;
}
