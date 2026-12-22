/**
 * 汽水音乐试听接入（实验分支 feature/qishui-search-trial）渲染进程 API 封装。
 *
 * 所有网络请求都通过预加载暴露的 IPC 交给主进程完成（见 src/main/modules/qishuiTrial.ts），
 * 渲染进程只负责组织数据与调用现有播放链路。
 */
import type { SongResult } from '@/types/music';
import { isElectron } from '@/utils';

import type {
  QishuiTrialAudioResponse,
  QishuiTrialSearchResponse,
  QishuiTrialTrack
} from '../../shared/qishuiTrial';

const UNAVAILABLE_SEARCH: QishuiTrialSearchResponse = {
  ok: false,
  items: [],
  hasMore: false,
  error: '汽水搜索仅在桌面客户端可用'
};

/** 列表行数据：搜索结果 + 解析出的音频信息（完整 / 试听 / 不可播） */
export interface QishuiRow extends QishuiTrialTrack {
  audio?: QishuiTrialAudioResponse;
}

/** 把通用 SongResult（历史/队列里拿到的）还原成汽水收藏/喜欢 store 需要的 track 快照 */
export const songToQishuiTrack = (song: Partial<SongResult>): QishuiTrialTrack => {
  const artists = ((song.ar?.length ? song.ar : song.artists) ?? []) as Array<{
    id?: string | number;
    name?: string;
  }>;
  return {
    id: String(song.id ?? ''),
    name: song.name || '未知歌曲',
    artists: artists
      .map((artist) => ({
        id: String(artist?.id ?? ''),
        name: String(artist?.name ?? '').trim()
      }))
      .filter((artist) => Boolean(artist.name)),
    durationMs: Number(song.dt ?? song.duration ?? 0) || 0,
    coverUrl: song.picUrl || song.al?.picUrl || ''
  };
};

export const searchQishui = async (
  keyword: string,
  limit = 20,
  offset = 0
): Promise<QishuiTrialSearchResponse> => {
  if (!isElectron || typeof window.api?.qishuiTrialSearch !== 'function') {
    return UNAVAILABLE_SEARCH;
  }
  try {
    return await window.api.qishuiTrialSearch(keyword, limit, offset);
  } catch (error) {
    console.error('[Qishui] search invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '汽水搜索调用失败' };
  }
};

export const fetchQishuiAudio = async (trackId: string): Promise<QishuiTrialAudioResponse> => {
  if (!isElectron || typeof window.api?.qishuiTrialAudio !== 'function') {
    return { ok: false, error: '汽水播放仅在桌面客户端可用' };
  }
  try {
    return await window.api.qishuiTrialAudio(trackId);
  } catch (error) {
    console.error('[Qishui] audio invoke failed:', error);
    return { ok: false, error: '获取汽水音频地址失败' };
  }
};

/**
 * 把汽水搜索条目转换成播放器认识的 SongResult。
 * 不注入 audio 时不带 playMusicUrl，仅用于展示/占位；
 * 注入 audio 且成功时直接带上 HTTPS 直链，播放时跳过网易云解析链路。
 */
export const buildQishuiSong = (
  track: QishuiTrialTrack,
  audio?: QishuiTrialAudioResponse
): SongResult => {
  const artists = track.artists.length ? track.artists : [{ id: '', name: '未知歌手' }];
  const ar = artists.map((artist) => ({ id: Number(artist.id) || 0, name: artist.name })) as any;
  // 试听曲目只下发片段：把时长改成片段真实时长，进度条才不会按整首时长空跑
  const previewMs = audio?.ok && audio.isPreview ? Number(audio.previewDurationMs) || 0 : 0;
  const playableMs = previewMs > 0 ? previewMs : track.durationMs;
  return {
    id: track.id,
    name: track.name,
    picUrl: track.coverUrl,
    ar,
    artists: ar,
    al: { id: 0, name: '', picUrl: track.coverUrl } as any,
    song: {
      artists: ar.map((artist: any) => ({ id: artist.id, name: artist.name })),
      name: track.name,
      id: track.id
    },
    dt: playableMs,
    duration: playableMs,
    source: 'qishui',
    playMusicUrl: audio?.ok && audio.url ? audio.url : undefined
  } as SongResult;
};
