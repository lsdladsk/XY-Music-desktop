/**
 * 歌曲级「解析命中音源」记录
 *
 * 播放链路里 URL 可能来自播放列表回填 / 磁盘缓存 / 持久化的当前歌曲，
 * 此时不会重新走 resolveSong，但仍需在「选择解析音源」面板显示上次命中的音源。
 * 这里用 localStorage 保存最近一小段时间的映射，切歌/重新解析时覆盖，失败时清除。
 */
export type ResolvedSourceRecord = {
  name: string;
  key: string;
  at: number;
};

const STORAGE_KEY = 'resolved-source-map';
const MAX_ENTRIES = 200;
const TTL_MS = 24 * 60 * 60 * 1000;

type StoreShape = Record<string, ResolvedSourceRecord>;

const readAll = (): StoreShape => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeAll = (data: StoreShape): void => {
  try {
    // 清理过期与超量条目，防止无限增长
    const now = Date.now();
    const entries = Object.entries(data)
      .filter(([, v]) => v && now - v.at < TTL_MS)
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // 存储配额异常不影响播放
  }
};

export const resolvedSourceRegistry = {
  set(songId: string | number, name: string, key: string): void {
    if (!songId || !name) return;
    const data = readAll();
    data[String(songId)] = { name, key: key || '', at: Date.now() };
    writeAll(data);
  },

  get(songId: string | number): ResolvedSourceRecord | null {
    if (!songId) return null;
    const record = readAll()[String(songId)];
    if (!record || Date.now() - record.at > TTL_MS) return null;
    return record;
  },

  clear(songId: string | number): void {
    if (!songId) return;
    const data = readAll();
    if (data[String(songId)]) {
      delete data[String(songId)];
      writeAll(data);
    }
  }
};
