/**
 * 成功音源记库测试
 *
 * 覆盖并行竞速"快速定位"所依赖的核心行为：
 *  - 历史成功源被排到候选最前
 *  - 同一源命中累积、换源重置为 1
 *  - 明确失败时降权，归零删除
 *  - 已停用/不在候选中的历史源被忽略
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows = new Map<number, any>();

vi.mock('@/services/musicDB', () => ({
  musicDB: {
    getData: vi.fn(async (_store: string, id: number) => rows.get(id)),
    saveData: vi.fn(async (_store: string, rec: any) => {
      rows.set(rec.id, rec);
    }),
    deleteData: vi.fn(async (_store: string, id: number) => {
      rows.delete(id);
    }),
    getAllData: vi.fn(async () => Array.from(rows.values()))
  }
}));

import {
  getPreferredSourceKey,
  prioritizeByHistory,
  recordFailure,
  recordSuccess
} from '../src/renderer/services/musicSource/successSourceRegistry';

describe('successSourceRegistry', () => {
  beforeEach(() => rows.clear());

  it('没有历史时保持原候选顺序', async () => {
    const order = await prioritizeByHistory(1, [{ key: 'netease' }, { key: 'pyncmd' }]);
    expect(order).toEqual(['netease', 'pyncmd']);
  });

  it('成功后把该源排到最前并可读出', async () => {
    await recordSuccess(1, 'pyncmd', 'Pyncmd');
    expect(await getPreferredSourceKey(1)).toBe('pyncmd');
    const order = await prioritizeByHistory(1, [{ key: 'netease' }, { key: 'pyncmd' }]);
    expect(order).toEqual(['pyncmd', 'netease']);
  });

  it('同一源命中累积次数，换源重置为 1', async () => {
    await recordSuccess(1, 'netease', 'Netease');
    await recordSuccess(1, 'netease', 'Netease');
    expect(rows.get(1).hits).toBe(2);
    await recordSuccess(1, 'pyncmd', 'Pyncmd');
    expect(rows.get(1).hits).toBe(1);
    expect(rows.get(1).key).toBe('pyncmd');
  });

  it('失败降权，归零后删除记录', async () => {
    await recordSuccess(1, 'netease', 'Netease');
    await recordSuccess(1, 'netease', 'Netease');
    expect(rows.get(1).hits).toBe(2);
    await recordFailure(1, 'netease');
    expect(rows.get(1).hits).toBe(1);
    await recordFailure(1, 'netease');
    expect(rows.has(1)).toBe(false);
    expect(await getPreferredSourceKey(1)).toBeNull();
  });

  it('历史源不在候选中则忽略', async () => {
    await recordSuccess(1, 'plugin:old', 'Old plugin');
    const order = await prioritizeByHistory(1, [{ key: 'netease' }, { key: 'pyncmd' }]);
    expect(order).toEqual(['netease', 'pyncmd']);
  });
});
