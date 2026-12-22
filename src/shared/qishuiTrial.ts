/**
 * 汽水音乐试听接入（实验分支 feature/qishui-search-trial）共享类型与 IPC 通道名。
 *
 * 说明：
 * - 仅用于主进程 / 预加载 / 渲染进程之间传递只读的搜索结果与音频地址；
 * - 不含任何账号、Cookie 或登录凭证；
 * - 若需整块回滚汽水功能，删除本文件及所有引用 `qishuiTrial` / `qishui` 的新增文件即可。
 */
export const QISHUI_TRIAL_CHANNELS = {
  search: 'qishui-trial:search',
  audio: 'qishui-trial:audio'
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
