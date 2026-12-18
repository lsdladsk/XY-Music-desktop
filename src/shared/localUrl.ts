// local:// 协议 URL 拼接工具
// 主进程与渲染进程共用，确保所有本地文件 URL 走同一套编码策略，
// 否则音频/封面/缓存/下载在 edge-case 上行为分裂。

/** 新格式固定使用 `file` 作为 host，路径放在 pathname 中 */
const LOCAL_URL_PREFIX = 'local://file/';

/**
 * 把绝对文件路径转成 local:// 协议 URL。
 *
 * 编码顺序：
 * 1. \\ -> /（Windows 路径规范化）
 * 2. 按路径段 encodeURIComponent，再用 / 拼回去
 *
 * 不能使用 `local:///D:/...` 这种空 host 写法：在 Electron 40（Chromium）里
 * `local:///D%3A/...` 会被渲染进程的 URL 解析器判为非法 URL（audio 直接报
 * MEDIA_ELEMENT_ERROR: Media load rejected by URL safety check），而
 * `local:///D:/...` 会把盘符 D: 当成 host:port，解析成 host=d、pathname 丢掉
 * 盘符。固定 host=file 后，盘符/路径都落在 pathname 里，可被正常请求。
 */
export function filePathToLocalUrl(absPath: string): string {
  const normalized = absPath.replace(/\\/g, '/');
  const encoded = normalized.split('/').map(encodeURIComponent).join('/');
  return `${LOCAL_URL_PREFIX}${encoded}`;
}

/**
 * 把 local:// URL 还原成文件绝对路径。
 * 兼容旧格式 `local:///D%3A/...`、`local:////Music/x.mp3`（已持久化的播放列表/历史）。
 */
export function localUrlToFilePath(url: string): string | null {
  if (!url.startsWith('local://')) return null;

  if (url.startsWith(LOCAL_URL_PREFIX)) {
    const raw = url.slice(LOCAL_URL_PREFIX.length).split(/[?#]/)[0];
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  // 旧格式：local:///<path>，按原逻辑去掉前缀与 Windows 盘符前多余斜杠
  let filePath = url.replace(/^local:\/\/\/?/, '').split(/[?#]/)[0];
  try {
    filePath = decodeURIComponent(filePath);
  } catch {
    // keep raw
  }
  if (/^\/[a-zA-Z]:\//.test(filePath)) {
    filePath = filePath.slice(1);
  }
  return filePath;
}

/**
 * 将已持久化的旧格式 local:// URL 规整为新格式；非本地 URL 原样返回。
 */
export function normalizeLocalUrl(url: string): string {
  if (!url.startsWith('local://') || url.startsWith(LOCAL_URL_PREFIX)) return url;
  const filePath = localUrlToFilePath(url);
  return filePath ? filePathToLocalUrl(filePath) : url;
}
