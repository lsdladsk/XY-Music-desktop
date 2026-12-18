/**
 * 成功音源记库（并行竞速的"快速定位"加速器）
 *
 * 记录每首歌历史上真正解析成功的音源，按命中次数加权。resolveSong 在发起
 * 并行竞速前读取它，把历史成功源排到最前（优先启动），从而让"这首歌上次用
 * 哪个源能播"的经验直接复用，避免每次都从第一个源重新排队等待。
 *
 * 存储落 IndexedDB（musicDB / music_source_success），单条按 songId：
 *   { id, key, name, hits, at }
 * 命中成功时 hits+1，明确失败（无结果/失效）时 hits-1，降到 0 即删除。
 * 上限 500 首、90 天未命中过期，防止无限增长。
 */
import { musicDB } from '@/services/musicDB';

const STORE = 'music_source_success';
const MAX_ENTRIES = 500;
const TTL_MS = 90 * 24 * 60 * 60 * 1000;

export type SuccessSourceRecord = {
  id: number;
  key: string;
  name: string;
  hits: number;
  at: number;
};

const safeGet = async (id: number): Promise<SuccessSourceRecord | null> => {
  try {
    const rec = (await musicDB.getData(STORE, id)) as SuccessSourceRecord | undefined;
    if (!rec) return null;
    if (Date.now() - rec.at > TTL_MS) {
      await musicDB.deleteData(STORE, id);
      return null;
    }
    return rec;
  } catch {
    return null;
  }
};

/** 读取这首歌历史最成功的音源 key（不存在返回 null） */
export const getPreferredSourceKey = async (songId: number): Promise<string | null> => {
  const rec = await safeGet(songId);
  return rec?.key ?? null;
};

/** 解析成功：记一笔，次数+1 */
export const recordSuccess = async (songId: number, key: string, name: string): Promise<void> => {
  try {
    const prev = await safeGet(songId);
    const rec: SuccessSourceRecord = {
      id: songId,
      key,
      name,
      hits: (prev?.key === key ? prev.hits : 0) + 1,
      at: Date.now()
    };
    await musicDB.saveData(STORE, rec);
    // 超量时按时间删掉最旧的记录，防止长期无限增长
    const all = (await musicDB.getAllData(STORE)) as SuccessSourceRecord[];
    if (all.length > MAX_ENTRIES) {
      const stale = all.sort((a, b) => a.at - b.at).slice(0, all.length - MAX_ENTRIES);
      for (const item of stale) await musicDB.deleteData(STORE, item.id);
    }
  } catch {
    // 记库失败不影响播放
  }
};

/** 指定音源明确失败：降权，归零即删除 */
export const recordFailure = async (songId: number, key: string): Promise<void> => {
  try {
    const prev = await safeGet(songId);
    if (!prev || prev.key !== key) return;
    if (prev.hits <= 1) {
      await musicDB.deleteData(STORE, songId);
    } else {
      await musicDB.saveData(STORE, { ...prev, hits: prev.hits - 1, at: Date.now() });
    }
  } catch {
    // 记库失败不影响播放
  }
};

/**
 * 把历史成功源排到候选列表最前；其余保持原顺序。
 * 仅当该 key 仍在本次候选中时才生效（音源被停用/卸载则忽略）。
 */
export const prioritizeByHistory = async (
  songId: number,
  candidates: { key: string }[]
): Promise<string[]> => {
  const preferred = await getPreferredSourceKey(songId);
  if (!preferred || !candidates.some((c) => c.key === preferred)) {
    return candidates.map((c) => c.key);
  }
  return [preferred, ...candidates.filter((c) => c.key !== preferred).map((c) => c.key)];
};
