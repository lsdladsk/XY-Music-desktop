/**
 * 汽水音乐试听接入（实验分支 feature/qishui-labs）
 *
 * 独立主进程模块，只提供匿名（未登录）可用的只读能力，不涉及登录、Cookie、下载或写入：
 * 1. 搜索：车机协议（LunaOpenSDK），获取 client_token 后调用 /search/（歌曲、歌单）；
 * 2. 推荐：车机 /feed/mode/ + /feed/song-tab/，H5 /luna/discover + /luna/discover/mix + /luna/feed/radio/tracks；
 * 3. 歌单 / 歌手：车机 /playlist/detail/、/artist/detail/、/artist/tracks/；
 * 4. 曲目音频 / 歌词 / 详情：H5 SEO 接口 `/luna/h5/seo_track` 与车机 /media/mget/。
 *
 * 实测边界（2026-12-23）：
 * - 匿名可搜到汽水曲库（以翻唱/UGC 为主，部分原唱也能搜到）；
 * - 非 VIP / UGC 曲目返回完整音频；VIP 原唱只返回试听片段（30/60 秒），`preview` 非空；
 * - 热评仅接口自带的 5 条，无完整评论列表；所有写操作（喜欢/收藏/歌单修改）均未接入；
 * - 不做音频解密，不接收账号凭证。
 */
import { randomBytes, randomUUID } from 'node:crypto';

import { ipcMain, net, protocol } from 'electron';
import fetch from 'node-fetch';

import {
  QISHUI_TRIAL_CHANNELS,
  type QishuiTrialArtist,
  type QishuiTrialArtistDetail,
  type QishuiTrialArtistDetailResponse,
  type QishuiTrialAudioResponse,
  type QishuiTrialComment,
  type QishuiTrialFeedMode,
  type QishuiTrialFeedModesResponse,
  type QishuiTrialLyricResponse,
  type QishuiTrialPlaylist,
  type QishuiTrialPlaylistDetailResponse,
  type QishuiTrialPlaylistsResponse,
  type QishuiTrialRadio,
  type QishuiTrialRadiosResponse,
  type QishuiTrialSearchResponse,
  type QishuiTrialTrack,
  type QishuiTrialTrackDetailResponse,
  type QishuiTrialTracksResponse
} from '../../shared/qishuiTrial';

const CAR_UA = 'LunaOpenSDK/1.0.10';
const CAR_PREFIX = '/api/luna/v1/platform';
const CAR_COMMON: Record<string, string> = {
  aid: '765213',
  app_id: '765213',
  app_name: 'byte_autoservice_lite',
  version_code: '100010',
  version_name: '1.0.10',
  channel: 'bydSong',
  sdk_aid: '753999',
  caller_name: 'luna_open_sdk',
  sdk_version_code: '100000100',
  sdk_version_name: '0.0.1',
  sdk_channel: 'Test',
  vehicle_type: 'BYD',
  device_brand: 'BYD',
  device_type: 'BYD',
  device_platform: 'android',
  resolution: '1920x1080',
  os_version: '13',
  ac: 'wifi'
};
const TOKEN_ENDPOINT = `https://open.qishui.com${CAR_PREFIX}/client/token/get/`;
const SEARCH_ENDPOINT = `https://open.douyin.com${CAR_PREFIX}/search/`;
const OPEN_PREFIX = `https://open.douyin.com${CAR_PREFIX}`;
const LUNA_HOST = 'https://beta-luna.douyin.com';
const H5_TRACK_ENDPOINT = `${LUNA_HOST}/luna/h5/seo_track`;
const WEB_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const LUNA_APP_UA = 'Luna/19.1.0 Android';

// 只接受接口返回、且属于已知字节系 CDN 的 HTTPS 地址（与 qishui-music-api 的白名单保持一致）。
const TRUSTED_MEDIA_HOSTS = [
  '365yg.com',
  'douyinvod.com',
  'douyinscdn.com',
  'bytefcdn.com',
  'bytecdn.cn',
  'byteicdn.com',
  'ibytedtos.com',
  'pstatp.com',
  'snssdk.com',
  'bytedance.com',
  'bytetos.com',
  'volcvideo.com',
  'volccdn.com',
  'volces.com',
  'volcengineapi.com',
  'douyin.com',
  'qishui.com',
  'zijieapi.com',
  'zjcdn.com'
];

const TRACK_ID_RE = /^\d{5,30}$/;
const AUTH_EXPIRED_CODES = new Set(['28001003', '28001007', '28001008', '10007']);
const REQUEST_TIMEOUT_MS = 15000;
const MAX_SEARCH_LIMIT = 20;
const AUDIO_CACHE_TTL_MS = 3 * 60 * 1000;
// 实测音频直链自带时效签名，约 5 分钟后 CDN 会直接丢弃连接（表现为一直挂起），
// 因此缓存必须明显短于有效期，并给代理请求加超时，避免渲染进程 <audio> 傻等。
const MEDIA_FETCH_TIMEOUT_MS = 12000;

/**
 * 汽水音频代理协议。
 * 实测：音频 CDN 收到带 Referer 的请求会直接返回 403（`<title>403 Forbidden</title>`），
 * 而渲染进程的 <audio> / fetch 必然带 Referer，因此由主进程按此协议代取并流式透传，
 * Range 原样转发，保证拖动进度条可用。该协议需在 main/index.ts 启动前注册为特权协议。
 */
export const QISHUI_MEDIA_SCHEME = 'qishui-media';
const QISHUI_MEDIA_HOST = 'audio';

// 匿名设备号：仅本次进程生命周期内使用，不落盘、不入库。
const deviceId = (
  (randomBytes(8).readBigUInt64BE() % 9000000000000000000n) +
  1000000000000000000n
).toString();

interface FetchJsonOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
}

const fetchJson = async (url: string, options: FetchJsonOptions = {}): Promise<any> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal: controller.signal as any
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

const buildCarQuery = (extras: Record<string, string> = {}, id: string = deviceId) => {
  const params = new URLSearchParams({
    ...CAR_COMMON,
    device_id: id,
    did: id,
    iid: id,
    vehicle_id: `qishui-${id}`,
    _timestamp: String(Math.floor(Date.now() / 1000)),
    _nonce: String(randomBytes(2).readUInt16BE())
  });
  Object.entries(extras).forEach(([key, value]) => params.set(key, value));
  return params.toString();
};

// ==================== client_token（匿名公共令牌） ====================

let tokenPromise: Promise<string> | null = null;

const requestClientToken = async (): Promise<string> => {
  const data = await fetchJson(
    `${TOKEN_ENDPOINT}?${buildCarQuery({ trigger_type: 'cold_start' })}`,
    { headers: { 'user-agent': CAR_UA } }
  );
  const token = typeof data?.client_token === 'string' ? data.client_token : '';
  if (!token) throw new Error('Qishui client token is missing');
  return token;
};

const getClientToken = (forceRefresh = false): Promise<string> => {
  if (forceRefresh) tokenPromise = null;
  if (!tokenPromise) {
    tokenPromise = requestClientToken().catch((error) => {
      tokenPromise = null;
      throw error;
    });
  }
  return tokenPromise;
};

// ==================== 搜索结果字段映射 ====================

/**
 * 从接口返回的图片对象里取出可直接访问的 URL。
 * 两种形态：
 * 1. `urls` 为 CDN 前缀（以 `/` 结尾）+ `uri` + `template_prefix`，需拼接缩放后缀；
 * 2. `urls` 已是完整图片地址（常见于评论/用户头像），直接取用。
 */
const buildCoverUrl = (cover: unknown): string => {
  if (!cover || typeof cover !== 'object') return '';
  const raw = cover as { urls?: unknown; uri?: unknown; template_prefix?: unknown };
  const urls = Array.isArray(raw.urls)
    ? raw.urls.filter(
        (item): item is string =>
          typeof item === 'string' && /^https:\/\/([a-z0-9-]+\.)*douyinpic\.com\//i.test(item)
      )
    : [];
  const base = urls[0];
  if (!base) return '';
  if (!base.endsWith('/')) return base;
  const uri = typeof raw.uri === 'string' ? raw.uri : '';
  const prefix = typeof raw.template_prefix === 'string' ? raw.template_prefix : '';
  if (!uri) return '';
  return prefix ? `${base}${uri}~${prefix}-resize:500:500.jpeg` : `${base}${uri}`;
};

const mapTrack = (raw: any): QishuiTrialTrack | null => {
  const base = raw?.base_info;
  if (!base?.id) return null;
  const id = String(base.id);
  if (!TRACK_ID_RE.test(id)) return null;
  const name = String(base.name ?? '').trim();
  // 没有歌名的条目通常是外层包裹对象（不是真正的 track），直接跳过避免出现「未知歌曲」
  if (!name) return null;
  const related = raw?.related_info ?? {};
  const display = raw?.display_info ?? {};
  const artists = mapArtists(related.artist_links);
  return {
    id,
    name,
    artists,
    durationMs: Number(base.duration_ms) || 0,
    coverUrl: buildCoverUrl(display.cover_url)
  };
};

const mapArtists = (artistLinks: unknown): QishuiTrialArtist[] =>
  (Array.isArray(artistLinks) ? artistLinks : [])
    .map((artist: any) => ({
      id: String(artist?.id ?? ''),
      name: String(artist?.name ?? artist?.simple_display_name ?? '').trim()
    }))
    .filter((artist: QishuiTrialArtist) => Boolean(artist.name));

/** H5 侧 track 结构（电台、详情相关推荐等）映射为统一曲目结构 */
const mapH5Track = (raw: any): QishuiTrialTrack | null => {
  if (!raw?.id) return null;
  const id = String(raw.id);
  if (!TRACK_ID_RE.test(id)) return null;
  const name = String(raw.name ?? '').trim();
  if (!name) return null;
  const artists: QishuiTrialArtist[] = (Array.isArray(raw.artists) ? raw.artists : [])
    .map((artist: any) => ({
      id: String(artist?.id ?? ''),
      name: String(artist?.name ?? artist?.simple_display_name ?? '').trim()
    }))
    .filter((artist: QishuiTrialArtist) => Boolean(artist.name));
  return {
    id,
    name,
    artists,
    durationMs: Number(raw.duration ?? raw.duration_ms) || 0,
    coverUrl: buildCoverUrl(raw.album?.url_cover ?? raw.url_cover)
  };
};

/** 从列表中尽力兼容多种 track 包裹结构，取到统一曲目 */
const pickTrack = (raw: any): QishuiTrialTrack | null => {
  if (!raw || typeof raw !== 'object') return null;
  // 车机推荐流：{ entity: { media: { track_entity } } }；媒体列表：{ track_entity }；
  // 搜索：{ entity: { track } }；播放队列：{ entity: { track_wrapper: { track } } }
  return (
    mapTrack(
      raw?.track_entity ??
        raw?.entity?.media?.track_entity ??
        raw?.entity?.track ??
        raw?.track ??
        raw
    ) ?? mapH5Track(raw?.entity?.track_wrapper?.track ?? raw?.track ?? raw)
  );
};

const mapCarPlaylist = (raw: any): QishuiTrialPlaylist | null => {
  const base = raw?.base_info;
  if (!base?.id) return null;
  const id = String(base.id);
  if (!TRACK_ID_RE.test(id)) return null;
  return {
    id,
    title: String(base.title ?? '').trim() || '未命名歌单',
    coverUrl: buildCoverUrl(raw?.display_info?.url_cover),
    trackCount: Number(raw?.resource_cnt?.track_cnt ?? raw?.resource_cnt ?? 0) || 0,
    desc: String(base.desc ?? '').trim(),
    ownerName: '',
    ownerId: String(base.owner_id ?? '')
  };
};

const mapH5Playlist = (raw: any): QishuiTrialPlaylist | null => {
  if (!raw?.id) return null;
  const id = String(raw.id);
  if (!TRACK_ID_RE.test(id)) return null;
  return {
    id,
    title: String(raw.title ?? '').trim() || '未命名歌单',
    coverUrl: buildCoverUrl(raw.url_cover),
    trackCount: Number(raw.count_tracks ?? raw.resource_cnt ?? 0) || 0,
    desc: String(raw.desc ?? '').trim(),
    ownerName: String(raw.owner?.nickname ?? raw.owner?.public_name ?? '').trim(),
    ownerId: String(raw.owner?.id ?? '')
  };
};

// ==================== 匿名搜索 ====================

const readErrorCode = (payload: any): string => {
  const code = payload?.err_no ?? payload?.data?.error_code ?? 0;
  return code ? String(code) : '';
};

export const searchQishuiTracks = async (
  keyword: string,
  limit: number = MAX_SEARCH_LIMIT,
  offset: number = 0
): Promise<QishuiTrialSearchResponse> => {
  const query = typeof keyword === 'string' ? keyword.trim().slice(0, 100) : '';
  if (!query) {
    return { ok: false, items: [], hasMore: false, error: '请输入搜索关键词' };
  }
  const pageSize = Math.min(
    Math.max(1, Math.trunc(Number(limit) || MAX_SEARCH_LIMIT)),
    MAX_SEARCH_LIMIT
  );
  const start = Math.max(0, Math.trunc(Number(offset) || 0));

  const requestOnce = async (token: string) => {
    const searchId = randomUUID();
    return await fetchJson(`${SEARCH_ENDPOINT}?${buildCarQuery()}`, {
      method: 'POST',
      headers: {
        'user-agent': CAR_UA,
        'content-type': 'application/json',
        'access-token': token
      },
      body: JSON.stringify({
        q: query,
        cursor: String(start),
        search_id: searchId,
        from_search_id: searchId,
        search_method: 'input',
        search_type: 'track',
        search_scene: 'normal',
        scene_name: 'search',
        ab_param: '',
        last_viewed_media: {},
        common_params: {}
      })
    });
  };

  try {
    let payload = await requestOnce(await getClientToken());
    if (AUTH_EXPIRED_CODES.has(readErrorCode(payload))) {
      payload = await requestOnce(await getClientToken(true));
    }
    const errorCode = readErrorCode(payload);
    if (errorCode) {
      console.error('[QishuiTrial] search rejected:', errorCode);
      return { ok: false, items: [], hasMore: false, error: `汽水接口返回错误（${errorCode}）` };
    }

    const groups = Array.isArray(payload?.data?.result_groups) ? payload.data.result_groups : [];
    const group = groups.find((item: any) => item?.id === 'tracks') ?? groups[0];
    const rawItems: any[] = Array.isArray(group?.data) ? group.data : [];
    const items = rawItems
      .slice(0, pageSize)
      .map((entry: any) => mapTrack(entry?.entity?.track))
      .filter((track: QishuiTrialTrack | null): track is QishuiTrialTrack => Boolean(track));

    return {
      ok: true,
      items,
      hasMore: Boolean(group?.has_more),
      nextCursor: group?.has_more ? String(group?.next_cursor ?? '') : ''
    };
  } catch (error) {
    console.error('[QishuiTrial] search failed:', (error as Error)?.message);
    return { ok: false, items: [], hasMore: false, error: '汽水搜索请求失败，请稍后重试' };
  }
};

// ==================== 通用匿名请求助手（车机协议 / H5 Luna） ====================

class QishuiApiError extends Error {
  code: string;
  constructor(code: string) {
    super(`Qishui rejected the request (${code})`);
    this.code = code;
  }
}

const toErrorMessage = (error: unknown): string => {
  if (error instanceof QishuiApiError) return `汽水接口返回错误（${error.code}）`;
  console.error('[QishuiTrial] request failed:', (error as Error)?.message);
  return '汽水接口请求失败，请稍后重试';
};

/** 匿名车机协议 POST：统一处理 client_token 过期重试与错误码 */
const carPost = async (path: string, body: Record<string, unknown>): Promise<any> => {
  const requestOnce = async (token: string) =>
    fetchJson(`${OPEN_PREFIX}${path}?${buildCarQuery()}`, {
      method: 'POST',
      headers: {
        'user-agent': CAR_UA,
        'content-type': 'application/json',
        'access-token': token
      },
      body: JSON.stringify(body)
    });
  let payload = await requestOnce(await getClientToken());
  if (AUTH_EXPIRED_CODES.has(readErrorCode(payload))) {
    payload = await requestOnce(await getClientToken(true));
  }
  const errorCode = readErrorCode(payload);
  if (errorCode) throw new QishuiApiError(errorCode);
  return payload?.data ?? {};
};

/** H5 Luna POST（匿名） */
const lunaPost = async (path: string, body: Record<string, unknown>): Promise<any> => {
  const payload = await fetchJson(`${LUNA_HOST}${path}`, {
    method: 'POST',
    headers: { 'user-agent': LUNA_APP_UA, 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body)
  });
  const code = Number(payload?.status_code ?? 0);
  if (code) throw new QishuiApiError(String(code));
  return payload ?? {};
};

/** H5 Luna GET（匿名） */
const lunaGet = async (path: string): Promise<any> => {
  const payload = await fetchJson(`${LUNA_HOST}${path}`, { headers: { 'user-agent': WEB_UA } });
  const code = Number(payload?.status_code ?? 0);
  if (code) throw new QishuiApiError(String(code));
  return payload ?? {};
};

// ==================== 歌单搜索 / 详情 ====================

export const searchQishuiPlaylists = async (
  keyword: string,
  limit: number = MAX_SEARCH_LIMIT,
  offset: number = 0
): Promise<QishuiTrialPlaylistsResponse> => {
  const query = typeof keyword === 'string' ? keyword.trim().slice(0, 100) : '';
  if (!query) return { ok: false, items: [], hasMore: false, error: '请输入搜索关键词' };
  const pageSize = Math.min(
    Math.max(1, Math.trunc(Number(limit) || MAX_SEARCH_LIMIT)),
    MAX_SEARCH_LIMIT
  );
  const start = Math.max(0, Math.trunc(Number(offset) || 0));
  try {
    const searchId = randomUUID();
    const data = await carPost('/search/', {
      q: query,
      cursor: String(start),
      search_id: searchId,
      from_search_id: searchId,
      search_method: 'input',
      search_type: 'playlist',
      search_scene: 'normal',
      scene_name: 'search',
      ab_param: '',
      last_viewed_media: {},
      common_params: {}
    });
    const groups = Array.isArray(data?.result_groups) ? data.result_groups : [];
    const group = groups.find((item: any) => item?.id === 'playlists') ?? groups[0];
    const rawItems: any[] = Array.isArray(group?.data) ? group.data : [];
    const items = rawItems
      .slice(0, pageSize)
      .map((entry: any) => mapCarPlaylist(entry?.entity?.playlist))
      .filter((playlist: QishuiTrialPlaylist | null): playlist is QishuiTrialPlaylist =>
        Boolean(playlist)
      );
    return { ok: true, items, hasMore: Boolean(group?.has_more) };
  } catch (error) {
    return { ok: false, items: [], hasMore: false, error: toErrorMessage(error) };
  }
};

export const getQishuiPlaylistTracks = async (
  playlistId: string,
  ownerId: string = '',
  cursor: string = ''
): Promise<QishuiTrialPlaylistDetailResponse> => {
  const id = String(playlistId ?? '');
  if (!TRACK_ID_RE.test(id)) {
    return { ok: false, items: [], hasMore: false, error: '无效的歌单 ID' };
  }
  try {
    const data = await carPost('/playlist/detail/', {
      playlist_id: id,
      owner_id: typeof ownerId === 'string' ? ownerId : '',
      count: 100,
      cursor: cursor ? String(cursor) : '0',
      type: null
    });
    const playlist = mapCarPlaylist(data?.playlist) ?? undefined;
    const rawItems: any[] = Array.isArray(data?.media_entities) ? data.media_entities : [];
    const items = rawItems
      .map((entry: any) => pickTrack(entry))
      .filter((track: QishuiTrialTrack | null): track is QishuiTrialTrack => Boolean(track));
    const hasMore = data?.has_more === true;
    return {
      ok: true,
      playlist,
      items,
      hasMore,
      nextCursor: hasMore ? String(data?.next_cursor ?? '') : ''
    };
  } catch (error) {
    return { ok: false, items: [], hasMore: false, error: toErrorMessage(error) };
  }
};

// ==================== 推荐：场景 / 歌曲流 / 推荐歌单 / 电台 ====================

export const getQishuiFeedModes = async (): Promise<QishuiTrialFeedModesResponse> => {
  try {
    const data = await carPost('/feed/mode/', {});
    const blocks = Array.isArray(data?.feed_mode_block) ? data.feed_mode_block : [];
    const items: QishuiTrialFeedMode[] = [];
    const seen = new Set<string>();
    for (const block of blocks) {
      for (const entry of Array.isArray(block?.feed_mode) ? block.feed_mode : []) {
        const mode = entry?.entity?.feed_mode;
        const sceneId = mode?.scene_mode?.scene_mode_id;
        if (sceneId === undefined || sceneId === null) continue;
        const id = String(sceneId);
        if (!/^\d+$/.test(id) || seen.has(id)) continue;
        seen.add(id);
        items.push({
          id,
          name: String(mode?.text ?? '').trim() || `场景 ${id}`,
          group: String(block?.title ?? '').trim(),
          coverUrl: buildCoverUrl(mode?.url_info)
        });
      }
    }
    return { ok: true, items };
  } catch (error) {
    return { ok: false, items: [], error: toErrorMessage(error) };
  }
};

let feedRequestSeq = 0;

export const getQishuiFeed = async (
  scene?: string,
  preference?: string
): Promise<QishuiTrialTracksResponse> => {
  const sceneId = scene && /^\d+$/.test(String(scene)) ? Number(scene) : null;
  const pref =
    preference && /^[a-z][a-z_]{0,31}$/.test(String(preference)) ? String(preference) : null;
  const seq = ++feedRequestSeq;
  try {
    const data = await carPost('/feed/song-tab/', {
      played_media: [],
      is_first_request: true,
      with_client_cache: false,
      is_did_first_request: false,
      count: 30,
      feed_preference: {
        scene_mode_id: sceneId,
        scene_mode_select_time: sceneId === null ? null : Date.now(),
        preference_mode: pref,
        total_request_count: seq,
        preference_mode_request_count: 1,
        current_mode_request_count: 1
      }
    });
    const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
    const items = rawItems
      .filter((item: any) => !item?.type || item.type === 'track')
      .map((item: any) => pickTrack(item))
      .filter((track: QishuiTrialTrack | null): track is QishuiTrialTrack => Boolean(track));
    return { ok: true, items, hasMore: data?.has_more === true };
  } catch (error) {
    return { ok: false, items: [], hasMore: false, error: toErrorMessage(error) };
  }
};

export const getQishuiRecommendPlaylists = async (
  offset: number = 0,
  count: number = 10
): Promise<QishuiTrialPlaylistsResponse> => {
  const start = Math.max(0, Math.trunc(Number(offset) || 0));
  const size = Math.min(Math.max(1, Math.trunc(Number(count) || 10)), 30);
  try {
    const data = await lunaPost('/luna/discover/mix', { count: size, offset: start });
    const blocks = Array.isArray(data?.inner_block) ? data.inner_block : [];
    const items: QishuiTrialPlaylist[] = [];
    const seen = new Set<string>();
    for (const block of blocks) {
      for (const resource of Array.isArray(block?.resources) ? block.resources : []) {
        const playlist = mapH5Playlist(resource?.entity?.playlist);
        if (playlist && !seen.has(playlist.id)) {
          seen.add(playlist.id);
          items.push(playlist);
        }
      }
    }
    return { ok: true, items, hasMore: data?.has_more === true };
  } catch (error) {
    return { ok: false, items: [], hasMore: false, error: toErrorMessage(error) };
  }
};

export const getQishuiRadios = async (): Promise<QishuiTrialRadiosResponse> => {
  try {
    const data = await lunaPost('/luna/discover', { first_request: true });
    const items: QishuiTrialRadio[] = [];
    const seen = new Set<string>();
    for (const block of Array.isArray(data?.blocks) ? data.blocks : []) {
      for (const inner of Array.isArray(block?.inner_block) ? block.inner_block : []) {
        if (inner?.type !== 'discover_radio') continue;
        const style = inner?.resources?.[0]?.style ?? {};
        const id = String(inner?.inner_block_id ?? inner?.resources?.[0]?.resource_id ?? '');
        if (!TRACK_ID_RE.test(id) || seen.has(id)) continue;
        seen.add(id);
        items.push({
          id,
          title: String(inner?.title ?? style.title ?? '').trim() || '电台',
          desc: String(style.desc ?? '').trim(),
          coverUrl: buildCoverUrl(style.cover_url_list?.[0] ?? style.cover)
        });
      }
    }
    return { ok: true, items };
  } catch (error) {
    return { ok: false, items: [], error: toErrorMessage(error) };
  }
};

export const getQishuiRadioTracks = async (
  radioId: string,
  count: number = 10
): Promise<QishuiTrialTracksResponse> => {
  const id = String(radioId ?? '');
  if (!TRACK_ID_RE.test(id)) {
    return { ok: false, items: [], hasMore: false, error: '无效的电台 ID' };
  }
  const size = Math.min(Math.max(1, Math.trunc(Number(count) || 10)), 30);
  try {
    // 实测该接口每次返回一批新曲目（无游标翻页），has_more 恒为 true，当作「换一批」使用
    const data = await lunaPost('/luna/feed/radio/tracks', {
      radio_id: id,
      count: size,
      cursor: ''
    });
    const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
    const items = rawItems
      .map((item: any) =>
        mapH5Track(item?.entity?.track_wrapper?.track ?? item?.entity?.track ?? item?.track)
      )
      .filter((track: QishuiTrialTrack | null): track is QishuiTrialTrack => Boolean(track));
    return { ok: true, items, hasMore: data?.has_more === true };
  } catch (error) {
    return { ok: false, items: [], hasMore: false, error: toErrorMessage(error) };
  }
};

// ==================== 歌手 ====================

export const getQishuiArtistDetail = async (
  artistId: string
): Promise<QishuiTrialArtistDetailResponse> => {
  const id = String(artistId ?? '');
  if (!TRACK_ID_RE.test(id)) return { ok: false, error: '无效的歌手 ID' };
  try {
    const data = await carPost('/artist/detail/', { artist_id: id });
    const base = data?.artist_info?.base_info;
    if (!base?.id) return { ok: false, error: '汽水未返回该歌手信息' };
    const artist: QishuiTrialArtistDetail = {
      id: String(base.id),
      name: String(base.name ?? base.simple_display_name ?? '').trim() || '未知歌手',
      avatarUrl: buildCoverUrl(base.url_avatar),
      intro: String(base.intro ?? '').trim(),
      trackCount: Number(base.count_tracks ?? 0) || 0,
      nationality: String(base.nationality ?? '').trim()
    };
    return { ok: true, artist };
  } catch (error) {
    return { ok: false, error: toErrorMessage(error) };
  }
};

export const getQishuiArtistSongs = async (
  artistId: string,
  limit: number = 50,
  offset: number = 0
): Promise<QishuiTrialTracksResponse> => {
  const id = String(artistId ?? '');
  if (!TRACK_ID_RE.test(id)) {
    return { ok: false, items: [], hasMore: false, error: '无效的歌手 ID' };
  }
  const pageSize = Math.min(Math.max(1, Math.trunc(Number(limit) || 50)), 50);
  const start = Math.max(0, Math.trunc(Number(offset) || 0));
  try {
    const data = await carPost('/artist/tracks/', { artist_id: id, count: 50, cursor: '0' });
    const rawTracks: any[] = Array.isArray(data?.tracks) ? data.tracks : [];
    const all = rawTracks
      .map((entry: any) => pickTrack(entry))
      .filter((track: QishuiTrialTrack | null): track is QishuiTrialTrack => Boolean(track));
    const items = all.slice(start, start + pageSize);
    const hasMore = start + pageSize < all.length;
    return { ok: true, items, hasMore };
  } catch (error) {
    return { ok: false, items: [], hasMore: false, error: toErrorMessage(error) };
  }
};

// ==================== 曲目详情（热评 / 相关歌手歌曲 / 榜单歌曲 / 歌词） ====================

const emptyTrackDetail = (error = ''): QishuiTrialTrackDetailResponse => ({
  ok: false,
  lyric: '',
  comments: [],
  commentCount: 0,
  artistTracks: [],
  chartTracks: [],
  error
});

export const getQishuiTrackDetail = async (
  trackId: string
): Promise<QishuiTrialTrackDetailResponse> => {
  const id = String(trackId ?? '');
  if (!TRACK_ID_RE.test(id)) return emptyTrackDetail('无效的曲目 ID');
  try {
    const [mget, seo] = await Promise.all([
      carPost('/media/mget/', { media_list: [{ id, type: 'track' }], card_context: {} }).catch(
        () => null
      ),
      lunaGet(`/luna/h5/seo_track?track_id=${encodeURIComponent(id)}&device_platform=web`).catch(
        () => null
      )
    ]);
    if (!mget && !seo) return emptyTrackDetail('汽水接口请求失败，请稍后重试');

    const mediaList: any[] = Array.isArray(mget?.media_list) ? mget.media_list : [];
    const entity =
      mediaList.find(
        (item: any) => String(item?.media_id ?? item?.track_entity?.base_info?.id ?? '') === id
      )?.track_entity ?? mediaList[0]?.track_entity;
    const track = mapTrack(entity) ?? mapH5Track(seo?.seo_track?.track) ?? undefined;
    if (!track && !seo) return emptyTrackDetail('汽水未返回这首歌曲的信息');

    const lyric = String(
      seo?.lyric?.content ?? entity?.display_info?.lyric_info?.lyric_entity?.content ?? ''
    );
    const rawComments: any[] = Array.isArray(seo?.comments?.comments) ? seo.comments.comments : [];
    const comments: QishuiTrialComment[] = rawComments
      .slice(0, 5)
      .map((item: any) => ({
        id: String(item?.id ?? ''),
        content: String(item?.content ?? '').trim(),
        likedCount: Number(item?.count_digged ?? 0) || 0,
        createdAt: Number(item?.time_created ?? 0) || 0,
        nickname: String(item?.user?.nickname ?? '').trim(),
        avatarUrl: buildCoverUrl(item?.user?.thumb_avatar_url ?? item?.user?.medium_avatar_url),
        ipLabel: String(item?.ip_label ?? '').trim()
      }))
      .filter((comment: QishuiTrialComment) => Boolean(comment.content));

    const mapRelated = (list: unknown): QishuiTrialTrack[] =>
      (Array.isArray(list) ? list : [])
        .map((entry: any) => mapH5Track(entry?.track ?? entry))
        .filter((item: QishuiTrialTrack | null): item is QishuiTrialTrack => Boolean(item));

    return {
      ok: true,
      track,
      lyric,
      comments,
      commentCount: Number(seo?.comments?.count ?? comments.length) || comments.length,
      artistTracks: mapRelated(seo?.artist_tracks),
      chartTracks: mapRelated(seo?.chart_tracks)
    };
  } catch (error) {
    return emptyTrackDetail(toErrorMessage(error));
  }
};

export const getQishuiLyric = async (trackId: string): Promise<QishuiTrialLyricResponse> => {
  const id = String(trackId ?? '');
  if (!TRACK_ID_RE.test(id)) return { ok: false, content: '', error: '无效的曲目 ID' };
  try {
    const data = await carPost('/media/mget/', {
      media_list: [{ id, type: 'track' }],
      card_context: {}
    });
    const mediaList: any[] = Array.isArray(data?.media_list) ? data.media_list : [];
    const entity =
      mediaList.find(
        (item: any) => String(item?.media_id ?? item?.track_entity?.base_info?.id ?? '') === id
      )?.track_entity ?? mediaList[0]?.track_entity;
    const content = entity?.display_info?.lyric_info?.lyric_entity?.content;
    return { ok: true, content: typeof content === 'string' ? content : '' };
  } catch (error) {
    return { ok: false, content: '', error: toErrorMessage(error) };
  }
};

// ==================== H5 曲目音频地址 ====================

const isTrustedMediaUrl = (raw: unknown): string | null => {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const trusted = TRUSTED_MEDIA_HOSTS.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`)
    );
    return trusted ? url.href : null;
  } catch {
    return null;
  }
};

const isEncryptedItem = (item: any): boolean =>
  Boolean(
    item?.encrypt_info?.encrypt ||
    item?.encrypt_info?.spade_a ||
    item?.PlayAuth ||
    Number(item?.Encrypt || 0)
  );

// 代理地址 → 曲目 ID：上游失败时让对应缓存立即失效，播放器重试即可拿到新签名直链
const proxyTrackMap = new Map<string, string>();

const rememberProxyTrack = (proxyUrl: string, trackId: string) => {
  proxyTrackMap.set(proxyUrl, trackId);
  if (proxyTrackMap.size > 200) {
    const oldest = proxyTrackMap.keys().next().value;
    if (oldest) proxyTrackMap.delete(oldest);
  }
};

const invalidateProxy = (proxyUrl: string) => {
  const trackId = proxyTrackMap.get(proxyUrl);
  if (!trackId) return;
  audioCache.delete(trackId);
  proxyTrackMap.delete(proxyUrl);
};

/**
 * 用 Range: bytes=0-0 取总字节数，结合码率估算音频真实时长。
 * 背景：个别曲目 `preview` 元数据写着 30 秒，但 video_list 里实际下发的是完整音频，
 * 仅凭 preview 字段打「试听」标记会误报，因此有 preview 时再做一次轻量探测。
 * 探测失败（网络异常等）则保守地沿用 preview 元数据。
 */
const probeActualDurationMs = async (mediaUrl: string, bitrate: number): Promise<number> => {
  if (!bitrate) return 0;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(mediaUrl, {
      headers: { 'user-agent': WEB_UA, Range: 'bytes=0-0' },
      signal: controller.signal as any
    });
    if (!response.ok && response.status !== 206) return 0;
    const contentRange = response.headers.get('content-range') || '';
    const total =
      Number(contentRange.split('/').pop()) || Number(response.headers.get('content-length')) || 0;
    if (!total) return 0;
    return Math.round((total * 8 * 1000) / bitrate);
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
};

const resolveTrackAudioOnce = async (trackId: string): Promise<QishuiTrialAudioResponse> => {
  const url = `${H5_TRACK_ENDPOINT}?track_id=${encodeURIComponent(trackId)}&device_platform=web`;
  const data = await fetchJson(url, { headers: { 'user-agent': WEB_UA } });
  const track = data?.seo_track?.track;
  if (!track?.name) {
    return { ok: false, error: '汽水未返回这首歌曲的信息' };
  }

  const preview = track.preview && typeof track.preview === 'object' ? track.preview : null;
  const previewDurationMs = Number(preview?.duration) || 0;
  const previewStartMs = Number(preview?.start) || 0;

  let videoModel: any = data?.track_player?.video_model;
  if (typeof videoModel === 'string') {
    try {
      videoModel = JSON.parse(videoModel);
    } catch {
      videoModel = null;
    }
  }

  const candidates: Array<{ url: string; bitrate: number; quality: string }> = [];
  const videoList: any[] = Array.isArray(videoModel?.video_list) ? videoModel.video_list : [];
  for (const item of videoList) {
    if (isEncryptedItem(item)) continue;
    const mediaUrl = isTrustedMediaUrl(item?.main_url) ?? isTrustedMediaUrl(item?.backup_url);
    if (!mediaUrl) continue;
    candidates.push({
      url: mediaUrl,
      bitrate: Number(item?.video_meta?.bitrate) || 0,
      quality: String(item?.video_meta?.quality ?? '')
    });
  }

  if (!candidates.length) {
    return { ok: false, error: '汽水未返回可播放的音频地址（该曲目可能仅支持会员播放）' };
  }

  // 优先选码率最高的明文音频（不选中加密项，不做任何解密）。
  candidates.sort((a, b) => b.bitrate - a.bitrate);
  const best = candidates[0];

  let isPreview = previewDurationMs > 0;
  let effectivePreviewMs = previewDurationMs;
  if (isPreview) {
    const actualMs = await probeActualDurationMs(best.url, best.bitrate);
    // 真实时长明显超过试听片段（按 1.8 倍留出码率估算误差），说明接口实际给的是完整音频
    if (actualMs > previewDurationMs * 1.8) {
      isPreview = false;
      effectivePreviewMs = 0;
    }
  }

  const proxyUrl = buildProxyUrl(best.url);
  rememberProxyTrack(proxyUrl, trackId);
  return {
    ok: true,
    url: proxyUrl,
    isPreview,
    previewDurationMs: effectivePreviewMs,
    previewStartMs,
    quality: best.quality,
    bitrate: best.bitrate
  };
};

/** 把接口返回的 HTTPS 直链包装成主进程代理地址，避免渲染进程请求被 CDN 以 Referer 拒绝 */
const buildProxyUrl = (upstreamUrl: string) =>
  `${QISHUI_MEDIA_SCHEME}://${QISHUI_MEDIA_HOST}/${Buffer.from(upstreamUrl, 'utf8').toString(
    'base64url'
  )}`;

const parseProxyUrl = (raw: string): string | null => {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== `${QISHUI_MEDIA_SCHEME}:` || parsed.hostname !== QISHUI_MEDIA_HOST) {
      return null;
    }
    const encoded = parsed.pathname.replace(/^\/+/, '');
    if (!encoded) return null;
    return isTrustedMediaUrl(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
};

/**
 * 供下载管理器使用：把 qishui-media:// 代理地址还原成可直连的上游地址与必要请求头。
 * 主进程 axios 不带 Referer，CDN 不会拦截；补上网页 UA 与播放时保持一致。
 */
export const parseQishuiMediaUrl = (
  raw: string
): { url: string; headers: Record<string, string> } | null => {
  const upstreamUrl = parseProxyUrl(raw);
  return upstreamUrl ? { url: upstreamUrl, headers: { 'user-agent': WEB_UA } } : null;
};

const audioCache = new Map<
  string,
  { promise: Promise<QishuiTrialAudioResponse>; expiresAt: number }
>();

const getTrackAudio = async (trackId: string): Promise<QishuiTrialAudioResponse> => {
  const cached = audioCache.get(trackId);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;
  const promise = resolveTrackAudioOnce(trackId).catch((error) => {
    console.error('[QishuiTrial] audio failed:', (error as Error)?.message);
    audioCache.delete(trackId);
    return { ok: false, error: '获取汽水音频地址失败' } as QishuiTrialAudioResponse;
  });
  audioCache.set(trackId, { promise, expiresAt: Date.now() + AUDIO_CACHE_TTL_MS });
  return promise;
};

// ==================== IPC 注册 ====================

export const initializeQishuiTrial = (): void => {
  protocol.handle(QISHUI_MEDIA_SCHEME, async (request) => {
    const upstreamUrl = parseProxyUrl(request.url);
    if (!upstreamUrl) {
      return new Response(null, { status: 400 });
    }

    const headers: Record<string, string> = { 'user-agent': WEB_UA };
    const range = request.headers.get('range');
    if (range) headers['Range'] = range;

    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const upstream = await Promise.race([
        net.fetch(upstreamUrl, {
          method: 'GET',
          headers,
          redirect: 'follow'
        }),
        new Promise<never>((_, reject) => {
          timeoutTimer = setTimeout(
            () => reject(new Error('upstream timeout')),
            MEDIA_FETCH_TIMEOUT_MS
          );
        })
      ]);
      if (!upstream.ok && upstream.status !== 206) {
        invalidateProxy(request.url);
        return new Response(null, { status: upstream.status || 502 });
      }
      const responseHeaders: Record<string, string> = {};
      for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders[name] = value;
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders
      });
    } catch (error) {
      // 直链过期或被 CDN 拒绝：清掉缓存，让下一次播放重试时重新换链
      invalidateProxy(request.url);
      console.error('[QishuiTrial] 音频代理请求失败:', (error as Error)?.message);
      return new Response(null, { status: 502 });
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
    }
  });

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.search,
    async (_event, keyword: unknown, limit: unknown, offset: unknown) => {
      return await searchQishuiTracks(
        typeof keyword === 'string' ? keyword : '',
        Number(limit) || MAX_SEARCH_LIMIT,
        Number(offset) || 0
      );
    }
  );

  ipcMain.handle(QISHUI_TRIAL_CHANNELS.audio, async (_event, trackId: unknown) => {
    const id = typeof trackId === 'string' ? trackId : '';
    if (!TRACK_ID_RE.test(id)) {
      return { ok: false, error: '无效的曲目 ID' } as QishuiTrialAudioResponse;
    }
    return await getTrackAudio(id);
  });

  // ---- 以下为匿名可用的扩展只读接口（不涉及登录/写操作） ----

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.searchPlaylists,
    async (_event, keyword: unknown, limit: unknown, offset: unknown) => {
      return await searchQishuiPlaylists(
        typeof keyword === 'string' ? keyword : '',
        Number(limit) || MAX_SEARCH_LIMIT,
        Number(offset) || 0
      );
    }
  );

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.playlistTracks,
    async (_event, playlistId: unknown, ownerId: unknown, cursor: unknown) => {
      return await getQishuiPlaylistTracks(
        typeof playlistId === 'string' ? playlistId : '',
        typeof ownerId === 'string' ? ownerId : '',
        typeof cursor === 'string' ? cursor : ''
      );
    }
  );

  ipcMain.handle(QISHUI_TRIAL_CHANNELS.feedModes, async () => {
    return await getQishuiFeedModes();
  });

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.feed,
    async (_event, scene: unknown, preference: unknown) => {
      return await getQishuiFeed(
        typeof scene === 'string' ? scene : undefined,
        typeof preference === 'string' ? preference : undefined
      );
    }
  );

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.recommendPlaylists,
    async (_event, offset: unknown, count: unknown) => {
      return await getQishuiRecommendPlaylists(Number(offset) || 0, Number(count) || 10);
    }
  );

  ipcMain.handle(QISHUI_TRIAL_CHANNELS.radios, async () => {
    return await getQishuiRadios();
  });

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.radioTracks,
    async (_event, radioId: unknown, count: unknown) => {
      return await getQishuiRadioTracks(
        typeof radioId === 'string' ? radioId : '',
        Number(count) || 10
      );
    }
  );

  ipcMain.handle(QISHUI_TRIAL_CHANNELS.artistDetail, async (_event, artistId: unknown) => {
    return await getQishuiArtistDetail(typeof artistId === 'string' ? artistId : '');
  });

  ipcMain.handle(
    QISHUI_TRIAL_CHANNELS.artistSongs,
    async (_event, artistId: unknown, limit: unknown, offset: unknown) => {
      return await getQishuiArtistSongs(
        typeof artistId === 'string' ? artistId : '',
        Number(limit) || 50,
        Number(offset) || 0
      );
    }
  );

  ipcMain.handle(QISHUI_TRIAL_CHANNELS.trackDetail, async (_event, trackId: unknown) => {
    return await getQishuiTrackDetail(typeof trackId === 'string' ? trackId : '');
  });

  ipcMain.handle(QISHUI_TRIAL_CHANNELS.lyric, async (_event, trackId: unknown) => {
    return await getQishuiLyric(typeof trackId === 'string' ? trackId : '');
  });
};
