/**
 * 汽水音乐试听接入（实验分支 feature/qishui-search-trial）
 *
 * 独立主进程模块，只提供两个只读能力，不涉及登录、Cookie、下载或写入：
 * 1. 匿名搜索：车机协议（LunaOpenSDK），获取 client_token 后调用 /search/；
 * 2. 曲目音频：H5 SEO 接口 `/luna/h5/seo_track`，返回接口下发的 HTTPS 音频地址。
 *
 * 实测边界（2026-12-22）：
 * - 匿名可搜到汽水曲库（以翻唱/UGC 为主，部分原唱也能搜到）；
 * - 非 VIP / UGC 曲目返回完整音频；VIP 原唱只返回试听片段（30/60 秒），`preview` 非空；
 * - 不做音频解密，不接收账号凭证。
 */
import { randomBytes, randomUUID } from 'node:crypto';

import { ipcMain, net, protocol } from 'electron';
import fetch from 'node-fetch';

import {
  QISHUI_TRIAL_CHANNELS,
  type QishuiTrialArtist,
  type QishuiTrialAudioResponse,
  type QishuiTrialSearchResponse,
  type QishuiTrialTrack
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
const H5_TRACK_ENDPOINT = 'https://beta-luna.douyin.com/luna/h5/seo_track';
const WEB_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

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

const buildCoverUrl = (cover: unknown): string => {
  if (!cover || typeof cover !== 'object') return '';
  const raw = cover as { urls?: unknown; uri?: unknown; template_prefix?: unknown };
  const base = Array.isArray(raw.urls)
    ? raw.urls.find(
        (item): item is string =>
          typeof item === 'string' && /^https:\/\/([a-z0-9-]+\.)*douyinpic\.com\//i.test(item)
      )
    : undefined;
  const uri = typeof raw.uri === 'string' ? raw.uri : '';
  const prefix = typeof raw.template_prefix === 'string' ? raw.template_prefix : '';
  if (!base || !uri) return '';
  return prefix ? `${base}${uri}~${prefix}-resize:500:500.jpeg` : `${base}${uri}`;
};

const mapTrack = (raw: any): QishuiTrialTrack | null => {
  const base = raw?.base_info;
  if (!base?.id) return null;
  const id = String(base.id);
  if (!TRACK_ID_RE.test(id)) return null;
  const related = raw?.related_info ?? {};
  const display = raw?.display_info ?? {};
  const artists: QishuiTrialArtist[] = (
    Array.isArray(related.artist_links) ? related.artist_links : []
  )
    .map((artist: any) => ({
      id: String(artist?.id ?? ''),
      name: String(artist?.name ?? artist?.simple_display_name ?? '').trim()
    }))
    .filter((artist: QishuiTrialArtist) => Boolean(artist.name));
  return {
    id,
    name: String(base.name ?? '').trim() || '未知歌曲',
    artists,
    durationMs: Number(base.duration_ms) || 0,
    coverUrl: buildCoverUrl(display.cover_url)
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
};
