/**
 * 应用改名后的 userData 一次性迁移
 *
 * productName 从 AlgerMusicPlayer 改为 XYMusicPlayer 后，Electron 的
 * app.getPath('userData') 指向新目录（%APPDATA%\XYMusicPlayer）。老用户的
 * config.json（17 个音源插件、收藏、播放历史、窗口状态）、IndexedDB 歌词/
 * URL 缓存、LocalStorage 都在旧目录 %APPDATA%\AlgerMusicPlayer。
 *
 * 本模块在 config.ts 实例化 electron-store 之前同步执行：仅当「新目录没有
 * config.json 且旧目录有」时，把旧目录整体复制到新目录（保留已存在的同名
 * 文件）。旧目录不删除，留作备份。之后每次启动因新 config.json 已存在而跳过。
 */
import fs from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

const LEGACY_APP_DIR_NAME = 'AlgerMusicPlayer';

const migrateLegacyUserData = () => {
  try {
    const newDir = app.getPath('userData');
    const oldDir = path.join(app.getPath('appData'), LEGACY_APP_DIR_NAME);
    if (oldDir === newDir) return;

    const newConfig = path.join(newDir, 'config.json');
    const oldConfig = path.join(oldDir, 'config.json');
    // 新目录已初始化，或旧目录没有可迁移的配置：跳过
    if (fs.existsSync(newConfig) || !fs.existsSync(oldConfig)) return;

    fs.mkdirSync(newDir, { recursive: true });
    fs.cpSync(oldDir, newDir, { recursive: true, force: false });
    console.log(`[userDataMigration] 已从 ${oldDir} 迁移到 ${newDir}`);
  } catch (error) {
    // 迁移失败不能阻断启动：最坏情况是新目录用默认配置，旧数据仍在备份目录
    console.error('[userDataMigration] 迁移失败:', error);
  }
};

migrateLegacyUserData();
