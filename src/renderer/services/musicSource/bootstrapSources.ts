/**
 * 首次启动预置音源
 *
 * 仅当插件库「完全为空」时（全新安装 / 用户清空后），读取项目根目录
 * sound_plugin.txt 里的在线链接，逐条走标准安装链路（含沙箱探测，坏脚本拒绝入库）。
 * 装完把成功的 plugin:<id> 写入 enabledMusicSources 与 musicSourceOrder。
 *
 * 注意：online 链接指向 latest.js，装的是调用当下的最新版本；此模块只负责
 * 「首次自动装好」，脚本的后续更新仍由设置页的「检查更新」负责。
 */
import { useSettingsStore } from '@/store';
import { isElectron } from '@/utils';

import { MusicSourcePluginStore } from './pluginStore';

/** 防止并发重入（App 启动只调一次，但保险起见加锁） */
let running = false;

/** 单条链接安装超时（毫秒） */
const PER_SOURCE_TIMEOUT = 25000;

/**
 * 启动时调用。幂等：
 *  - 非 Electron 环境跳过（无 IPC 通道）；
 *  - 插件库非空（用户已装过任何源）直接跳过，绝不覆盖用户配置；
 *  - 并发调用直接跳过。
 */
export const bootstrapDefaultSources = async (): Promise<void> => {
  if (!isElectron || running) return;
  running = true;
  try {
    // 关键：只要库里有任何一个插件，就认为用户已有自己的配置，不自动装
    if (MusicSourcePluginStore.getPlugins().length > 0) return;

    const urls = await window.api.readBootstrapSources();
    if (!urls.length) return;

    const settingsStore = useSettingsStore();
    const enabledKeys: string[] = [];
    let installed = 0;

    for (const url of urls) {
      try {
        const result = await Promise.race([
          window.api.fetchMusicSourcePlugin(url),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('下载超时')), PER_SOURCE_TIMEOUT)
          )
        ]);
        const { plugin } = await MusicSourcePluginStore.installFromSource(result.content, {
          name: result.name,
          sourceUrl: result.url
        });
        enabledKeys.push(`plugin:${plugin.id}`);
        installed++;
      } catch (error) {
        console.warn(`[bootstrap] 预置音源安装失败：${url}`, error);
      }
    }

    if (installed) {
      // 合并写入，避免覆盖已有的内置源（netease/gdmusic 等）
      const prevEnabled: string[] = settingsStore.setData.enabledMusicSources || [];
      const prevOrder: string[] = settingsStore.setData.musicSourceOrder || [];
      const mergedEnabled = Array.from(new Set([...prevEnabled, ...enabledKeys]));
      const mergedOrder = Array.from(new Set([...prevOrder, ...enabledKeys]));
      settingsStore.setSetData({
        enabledMusicSources: mergedEnabled,
        musicSourceOrder: mergedOrder
      });
    }
    console.log(`[bootstrap] 首次启动预置音源完成：成功 ${installed}/${urls.length}`);
  } catch (error) {
    console.error('[bootstrap] 首次启动预置音源失败:', error);
  } finally {
    running = false;
  }
};
