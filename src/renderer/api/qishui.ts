/**
 * 汽水音乐试听接入（实验分支 feature/qishui-labs）渲染进程 API 封装。
 *
 * 所有网络请求都通过预加载暴露的 IPC 交给主进程完成（见 src/main/modules/qishuiTrial.ts），
 * 渲染进程只负责组织数据与调用现有播放链路。全部为匿名只读接口，不涉及登录与写操作。
 */
import type { SongResult } from '@/types/music';
import { isElectron } from '@/utils';

import type {
  QishuiTrialArtistDetailResponse,
  QishuiTrialAudioResponse,
  QishuiTrialFeedModesResponse,
  QishuiTrialLyricResponse,
  QishuiTrialPlaylistDetailResponse,
  QishuiTrialPlaylistsResponse,
  QishuiTrialRadiosResponse,
  QishuiTrialSearchResponse,
  QishuiTrialTrack,
  QishuiTrialTrackDetailResponse,
  QishuiTrialTracksResponse
} from '../../shared/qishuiTrial';

export type {
  QishuiTrialArtistDetail,
  QishuiTrialComment,
  QishuiTrialFeedMode,
  QishuiTrialPlaylist,
  QishuiTrialRadio
} from '../../shared/qishuiTrial';

const UNAVAILABLE_SEARCH: QishuiTrialSearchResponse = {
  ok: false,
  items: [],
  hasMore: false,
  error: '汽水搜索仅在桌面客户端可用'
};
const UNAVAILABLE_CLIENT = '汽水功能仅在桌面客户端可用';

/** 列表行数据：曲目 + 解析出的音频信息（完整 / 试听 / 不可播） */
export interface QishuiRow extends QishuiTrialTrack {
  audio?: QishuiTrialAudioResponse;
}

const hasBridge = (name: keyof typeof window.api): boolean =>
  isElectron && typeof window.api?.[name] === 'function';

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
  if (!hasBridge('qishuiTrialSearch')) return UNAVAILABLE_SEARCH;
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

export const searchQishuiPlaylists = async (
  keyword: string,
  limit = 20,
  offset = 0
): Promise<QishuiTrialPlaylistsResponse> => {
  if (!hasBridge('qishuiTrialSearchPlaylists')) {
    return { ok: false, items: [], hasMore: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialSearchPlaylists(keyword, limit, offset);
  } catch (error) {
    console.error('[Qishui] search playlists invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '汽水歌单搜索调用失败' };
  }
};

export const fetchQishuiPlaylistTracks = async (
  playlistId: string,
  ownerId = '',
  cursor = ''
): Promise<QishuiTrialPlaylistDetailResponse> => {
  if (!hasBridge('qishuiTrialPlaylistTracks')) {
    return { ok: false, items: [], hasMore: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialPlaylistTracks(playlistId, ownerId, cursor);
  } catch (error) {
    console.error('[Qishui] playlist tracks invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '获取汽水歌单失败' };
  }
};

export const fetchQishuiFeedModes = async (): Promise<QishuiTrialFeedModesResponse> => {
  if (!hasBridge('qishuiTrialFeedModes')) {
    return { ok: false, items: [], error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialFeedModes();
  } catch (error) {
    console.error('[Qishui] feed modes invoke failed:', error);
    return { ok: false, items: [], error: '获取汽水推荐场景失败' };
  }
};

export const fetchQishuiFeed = async (
  scene?: string,
  preference?: string
): Promise<QishuiTrialTracksResponse> => {
  if (!hasBridge('qishuiTrialFeed')) {
    return { ok: false, items: [], hasMore: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialFeed(scene, preference);
  } catch (error) {
    console.error('[Qishui] feed invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '获取汽水推荐歌曲失败' };
  }
};

export const fetchQishuiRecommendPlaylists = async (
  offset = 0,
  count = 10
): Promise<QishuiTrialPlaylistsResponse> => {
  if (!hasBridge('qishuiTrialRecommendPlaylists')) {
    return { ok: false, items: [], hasMore: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialRecommendPlaylists(offset, count);
  } catch (error) {
    console.error('[Qishui] recommend playlists invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '获取汽水推荐歌单失败' };
  }
};

export const fetchQishuiRadios = async (): Promise<QishuiTrialRadiosResponse> => {
  if (!hasBridge('qishuiTrialRadios')) {
    return { ok: false, items: [], error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialRadios();
  } catch (error) {
    console.error('[Qishui] radios invoke failed:', error);
    return { ok: false, items: [], error: '获取汽水电台失败' };
  }
};

export const fetchQishuiRadioTracks = async (
  radioId: string,
  count = 10
): Promise<QishuiTrialTracksResponse> => {
  if (!hasBridge('qishuiTrialRadioTracks')) {
    return { ok: false, items: [], hasMore: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialRadioTracks(radioId, count);
  } catch (error) {
    console.error('[Qishui] radio tracks invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '获取汽水电台歌曲失败' };
  }
};

export const fetchQishuiArtistDetail = async (
  artistId: string
): Promise<QishuiTrialArtistDetailResponse> => {
  if (!hasBridge('qishuiTrialArtistDetail')) {
    return { ok: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialArtistDetail(artistId);
  } catch (error) {
    console.error('[Qishui] artist detail invoke failed:', error);
    return { ok: false, error: '获取汽水歌手信息失败' };
  }
};

export const fetchQishuiArtistSongs = async (
  artistId: string,
  limit = 50,
  offset = 0
): Promise<QishuiTrialTracksResponse> => {
  if (!hasBridge('qishuiTrialArtistSongs')) {
    return { ok: false, items: [], hasMore: false, error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialArtistSongs(artistId, limit, offset);
  } catch (error) {
    console.error('[Qishui] artist songs invoke failed:', error);
    return { ok: false, items: [], hasMore: false, error: '获取汽水歌手歌曲失败' };
  }
};

export const fetchQishuiTrackDetail = async (
  trackId: string
): Promise<QishuiTrialTrackDetailResponse> => {
  if (!hasBridge('qishuiTrialTrackDetail')) {
    return {
      ok: false,
      lyric: '',
      comments: [],
      commentCount: 0,
      artistTracks: [],
      chartTracks: [],
      error: UNAVAILABLE_CLIENT
    };
  }
  try {
    return await window.api.qishuiTrialTrackDetail(trackId);
  } catch (error) {
    console.error('[Qishui] track detail invoke failed:', error);
    return {
      ok: false,
      lyric: '',
      comments: [],
      commentCount: 0,
      artistTracks: [],
      chartTracks: [],
      error: '获取汽水歌曲详情失败'
    };
  }
};

export const fetchQishuiLyric = async (trackId: string): Promise<QishuiTrialLyricResponse> => {
  if (!hasBridge('qishuiTrialLyric')) {
    return { ok: false, content: '', error: UNAVAILABLE_CLIENT };
  }
  try {
    return await window.api.qishuiTrialLyric(trackId);
  } catch (error) {
    console.error('[Qishui] lyric invoke failed:', error);
    return { ok: false, content: '', error: '获取汽水歌词失败' };
  }
};

/** 汽水曲目 ID 为 15-30 位数字字符串（超出 JS 安全整数），与网易云 ID 天然区分 */
export const isQishuiTrackId = (id: string | number): boolean =>
  /^\d{15,30}$/.test(String(id ?? ''));

/**
 * 把汽水曲目转换成播放器认识的 SongResult。
 * 不注入 audio 时不带 playMusicUrl，仅用于展示/占位；
 * 注入 audio 且成功时直接带上代理地址，播放时跳过网易云解析链路。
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
