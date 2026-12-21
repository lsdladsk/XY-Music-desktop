import { app, BrowserWindow, ipcMain, net, shell } from 'electron';
import electronUpdater, {
  type ProgressInfo,
  type UpdateDownloadedEvent,
  type UpdateInfo
} from 'electron-updater';

import {
  APP_UPDATE_RELEASE_URL,
  APP_UPDATE_STATUS,
  type AppUpdateState,
  createDefaultAppUpdateState
} from '../../shared/appUpdate';

const { autoUpdater } = electronUpdater;

type CheckUpdateOptions = {
  manual?: boolean;
};

let updateState: AppUpdateState = createDefaultAppUpdateState(app.getVersion());
let isInitialized = false;
let checkForUpdatesPromise: Promise<AppUpdateState> | null = null;
let downloadUpdatePromise: Promise<AppUpdateState> | null = null;

const isAutoUpdateSupported = (): boolean => {
  if (!app.isPackaged) {
    return false;
  }

  if (process.platform === 'linux') {
    return Boolean(process.env.APPIMAGE);
  }

  return true;
};

/**
 * 把底层网络/HTTP 错误转换成用户看得懂的提示，
 * 尤其是 GitHub 无法访问或 Release 元数据缺失的情况。
 */
const formatUpdateError = (error: unknown): string => {
  const cause = (error as { cause?: unknown } | null)?.cause;
  const causeMessage =
    cause instanceof Error
      ? cause.message
      : typeof cause === 'string'
        ? cause
        : (cause as { message?: string } | null)?.message || '';
  const rawMessage =
    (error instanceof Error ? error.message : typeof error === 'string' ? error : '') ||
    causeMessage;
  const combined = `${rawMessage} ${causeMessage}`.trim();
  const message = rawMessage.trim() || '检查更新失败';
  const lower = combined.toLowerCase();

  const isNetworkError =
    lower.includes('enotfound') ||
    lower.includes('getaddrinfo') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('socket hang up') ||
    lower.includes('timeout') ||
    lower.includes('net::err') ||
    lower.includes('err_internet') ||
    lower.includes('err_name') ||
    lower.includes('err_connection') ||
    lower.includes('err_proxy') ||
    lower.includes('err_timed_out') ||
    lower.includes('err_failed') ||
    lower.includes('unable to verify') ||
    lower.includes('certificate') ||
    lower.includes('github.com');

  if (isNetworkError) {
    return '无法连接 GitHub，请检查网络或代理设置后重试，也可以点击“官网更新”手动下载安装包。';
  }

  if (
    lower.includes('latest.yml') ||
    lower.includes('404') ||
    lower.includes('no published versions') ||
    lower.includes('cannot find')
  ) {
    return '未找到可用的更新信息（GitHub Release 可能尚未上传更新文件），请点击“官网更新”手动下载安装包。';
  }

  if (lower.includes('403') || lower.includes('rate limit')) {
    return 'GitHub 访问受限（可能是请求过于频繁），请稍后重试或点击“官网更新”手动下载安装包。';
  }

  return message;
};

const compareVersions = (a: string, b: string): number => {
  const aParts = a.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const bParts = b.split('.').map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(aParts.length, bParts.length);

  for (let i = 0; i < length; i++) {
    const aPart = aParts[i] || 0;
    const bPart = bParts[i] || 0;
    if (aPart > bPart) return 1;
    if (aPart < bPart) return -1;
  }

  return 0;
};

/**
 * 开发模式下手动检查更新：直接查询 GitHub 最新 Release 做版本对比。
 * 这样在 dev 下也能得到“已是最新版本 / 发现新版本 / 无法连接 GitHub”的明确反馈，
 * 而不会因为 electron-updater 在未打包环境下静默跳过检查导致点击无反应。
 */
const checkUpdateInDev = async (): Promise<AppUpdateState> => {
  setUpdateState({
    status: APP_UPDATE_STATUS.checking,
    errorMessage: null,
    checkedAt: Date.now()
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response: Response;
    try {
      response = await net.fetch(
        'https://api.github.com/repos/lsdladsk/XY-Music-desktop/releases/latest',
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'XYMusicPlayer'
          },
          signal: controller.signal
        }
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      tag_name?: string;
      body?: string;
      published_at?: string;
    };
    const latestVersion = (data.tag_name || '').replace(/^v/i, '');
    if (!latestVersion) {
      throw new Error('未找到版本信息');
    }

    if (compareVersions(latestVersion, app.getVersion()) > 0) {
      applyUpdateInfo(APP_UPDATE_STATUS.available, {
        version: latestVersion,
        releaseDate: data.published_at || '',
        releaseNotes: data.body || ''
      });
    } else {
      setUpdateState({
        status: APP_UPDATE_STATUS.notAvailable,
        availableVersion: null,
        releaseNotes: '',
        releaseDate: null,
        errorMessage: null,
        checkedAt: Date.now()
      });
    }
  } catch (error) {
    const isAbort = error instanceof Error && error.name === 'AbortError';
    setUpdateState({
      status: APP_UPDATE_STATUS.error,
      errorMessage: formatUpdateError(isAbort ? 'timeout' : error),
      checkedAt: Date.now()
    });
  }

  return updateState;
};

const normalizeReleaseNotes = (releaseNotes: UpdateInfo['releaseNotes']): string => {
  if (typeof releaseNotes === 'string') {
    return releaseNotes;
  }

  if (Array.isArray(releaseNotes)) {
    return releaseNotes
      .map((item) => {
        const version = item.version ? `## ${item.version}` : '';
        return [version, item.note].filter(Boolean).join('\n');
      })
      .join('\n\n');
  }

  return '';
};

const broadcastUpdateState = () => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('app-update:state', updateState);
  }
};

const setUpdateState = (partial: Partial<AppUpdateState>) => {
  updateState = {
    ...updateState,
    ...partial
  };
  broadcastUpdateState();
};

const resetUpdateState = () => {
  updateState = {
    ...createDefaultAppUpdateState(app.getVersion()),
    supported: isAutoUpdateSupported()
  };
};

const getUnsupportedMessage = () => {
  if (!app.isPackaged) {
    return '当前环境为开发模式，自动更新仅在打包后的应用内可用';
  }

  if (process.platform === 'linux') {
    return '当前 Linux 安装方式不支持自动更新，请前往官网下载安装包更新';
  }

  return '当前环境不支持自动更新，请前往官网下载安装包更新';
};

const applyUpdateInfo = (
  status: AppUpdateState['status'],
  info?: Pick<UpdateInfo, 'version' | 'releaseDate' | 'releaseNotes'>
) => {
  setUpdateState({
    status,
    availableVersion: info?.version ?? null,
    releaseDate: info?.releaseDate ?? null,
    releaseNotes: info ? normalizeReleaseNotes(info.releaseNotes) : '',
    releasePageUrl: APP_UPDATE_RELEASE_URL,
    errorMessage: null,
    checkedAt: Date.now()
  });
};

const checkForUpdates = async (options: CheckUpdateOptions = {}): Promise<AppUpdateState> => {
  if (!updateState.supported) {
    if (!app.isPackaged && options.manual) {
      return await checkUpdateInDev();
    }
    const errorMessage = options.manual ? getUnsupportedMessage() : null;
    setUpdateState({
      status: options.manual ? APP_UPDATE_STATUS.error : APP_UPDATE_STATUS.idle,
      errorMessage
    });
    return updateState;
  }

  if (
    updateState.status === APP_UPDATE_STATUS.available ||
    updateState.status === APP_UPDATE_STATUS.downloading ||
    updateState.status === APP_UPDATE_STATUS.downloaded
  ) {
    return updateState;
  }

  if (checkForUpdatesPromise) {
    return await checkForUpdatesPromise;
  }

  checkForUpdatesPromise = (async () => {
    try {
      setUpdateState({
        status: APP_UPDATE_STATUS.checking,
        errorMessage: null,
        checkedAt: Date.now()
      });
      const result = await autoUpdater.checkForUpdates();
      // electron-updater 在未打包等场景会静默跳过检查且不触发任何事件，
      // 这里兜底一次，避免前端状态一直卡在 checking（表现为点击无反应）。
      if (!result && updateState.status === APP_UPDATE_STATUS.checking) {
        setUpdateState({
          status: APP_UPDATE_STATUS.error,
          errorMessage: getUnsupportedMessage(),
          checkedAt: Date.now()
        });
      }
      return updateState;
    } catch (error) {
      setUpdateState({
        status: APP_UPDATE_STATUS.error,
        errorMessage: formatUpdateError(error),
        checkedAt: Date.now()
      });
      return updateState;
    } finally {
      checkForUpdatesPromise = null;
    }
  })();

  return await checkForUpdatesPromise;
};

const downloadUpdate = async (): Promise<AppUpdateState> => {
  if (!updateState.supported) {
    setUpdateState({
      status: APP_UPDATE_STATUS.error,
      errorMessage: getUnsupportedMessage()
    });
    return updateState;
  }

  if (updateState.status === APP_UPDATE_STATUS.downloaded) {
    return updateState;
  }

  if (!hasDownloadableUpdate()) {
    setUpdateState({
      status: APP_UPDATE_STATUS.error,
      errorMessage: '当前没有可下载的更新'
    });
    return updateState;
  }

  if (downloadUpdatePromise) {
    return await downloadUpdatePromise;
  }

  downloadUpdatePromise = (async () => {
    try {
      await autoUpdater.downloadUpdate();
      return updateState;
    } catch (error) {
      setUpdateState({
        status: APP_UPDATE_STATUS.error,
        errorMessage: formatUpdateError(error)
      });
      return updateState;
    } finally {
      downloadUpdatePromise = null;
    }
  })();

  return await downloadUpdatePromise;
};

const hasDownloadableUpdate = () => {
  return updateState.status === APP_UPDATE_STATUS.available;
};

const openReleasePage = async (): Promise<boolean> => {
  await shell.openExternal(updateState.releasePageUrl || APP_UPDATE_RELEASE_URL);
  return true;
};

export function setupUpdateHandlers(mainWindow: BrowserWindow) {
  if (isInitialized) {
    mainWindow.webContents.once('did-finish-load', () => {
      mainWindow.webContents.send('app-update:state', updateState);
    });
    return;
  }

  isInitialized = true;
  resetUpdateState();

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    setUpdateState({
      status: APP_UPDATE_STATUS.checking,
      errorMessage: null,
      checkedAt: Date.now()
    });
  });

  autoUpdater.on('update-available', (info) => {
    applyUpdateInfo(APP_UPDATE_STATUS.available, info);
  });

  autoUpdater.on('update-not-available', () => {
    setUpdateState({
      status: APP_UPDATE_STATUS.notAvailable,
      availableVersion: null,
      releaseNotes: '',
      releaseDate: null,
      errorMessage: null,
      checkedAt: Date.now()
    });
  });

  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    setUpdateState({
      status: APP_UPDATE_STATUS.downloading,
      downloadProgress: progress.percent,
      downloadedBytes: progress.transferred,
      totalBytes: progress.total,
      bytesPerSecond: progress.bytesPerSecond,
      errorMessage: null
    });
  });

  autoUpdater.on('update-downloaded', (info: UpdateDownloadedEvent) => {
    setUpdateState({
      status: APP_UPDATE_STATUS.downloaded,
      availableVersion: info.version,
      releaseNotes: normalizeReleaseNotes(info.releaseNotes),
      releaseDate: info.releaseDate,
      downloadProgress: 100,
      downloadedBytes: info.files.reduce((total, file) => total + (file.size ?? 0), 0),
      totalBytes: info.files.reduce((total, file) => total + (file.size ?? 0), 0),
      bytesPerSecond: 0,
      errorMessage: null
    });
  });

  autoUpdater.on('error', (error) => {
    setUpdateState({
      status: APP_UPDATE_STATUS.error,
      errorMessage: formatUpdateError(error)
    });
  });

  ipcMain.handle('app-update:get-state', async () => {
    return updateState;
  });

  ipcMain.handle('app-update:check', async (_event, options?: CheckUpdateOptions) => {
    return await checkForUpdates(options);
  });

  ipcMain.handle('app-update:download', async () => {
    return await downloadUpdate();
  });

  ipcMain.handle('app-update:quit-and-install', async () => {
    autoUpdater.quitAndInstall(false, true);
    return true;
  });

  ipcMain.handle('app-update:open-release-page', async () => {
    return await openReleasePage();
  });

  mainWindow.webContents.once('did-finish-load', () => {
    mainWindow.webContents.send('app-update:state', updateState);
  });
}
