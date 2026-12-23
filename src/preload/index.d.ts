import { ElectronAPI } from '@electron-toolkit/preload';

import type { AppUpdateState } from '../shared/appUpdate';
import type { NativeMenuCommand, NativeMenuState } from '../shared/nativeMenu';
import type {
  QishuiTrialArtistDetailResponse,
  QishuiTrialAudioResponse,
  QishuiTrialFeedModesResponse,
  QishuiTrialLyricResponse,
  QishuiTrialPlaylistDetailResponse,
  QishuiTrialPlaylistsResponse,
  QishuiTrialRadiosResponse,
  QishuiTrialSearchResponse,
  QishuiTrialTrackDetailResponse,
  QishuiTrialTracksResponse
} from '../shared/qishuiTrial';

interface API {
  setNativeMenuState: (state: NativeMenuState) => void;
  onNativeMenuCommand: (callback: (command: NativeMenuCommand) => void) => () => void;
  minimize: () => void;
  maximize: () => void;
  isMaximized: () => Promise<boolean>;
  onWindowMaximizedState: (callback: (maximized: boolean) => void) => () => void;
  toggleFullScreen: () => void;
  isFullScreen: () => Promise<boolean>;
  onWindowFullScreenState: (callback: (fullscreen: boolean) => void) => () => void;
  beginLyricWindowControls: (showButtons: boolean) => number;
  setLyricWindowControls: (
    scopeId: number,
    action: 'update' | 'leave',
    showButtons: boolean
  ) => void;
  close: () => void;
  quitApp: () => void;
  dragStart: (data: any) => void;
  miniTray: () => void;
  miniWindow: () => void;
  restore: () => void;
  restart: () => void;
  resizeWindow: (width: number, height: number) => void;
  resizeMiniWindow: (showPlaylist: boolean) => void;
  openLyric: () => void;
  sendLyric: (data: any) => void;
  sendSong: (data: any) => void;
  unblockMusic: (id: number, data: any, enabledSources?: string[]) => Promise<any>;
  onLyricWindowClosed: (callback: () => void) => void;
  onLyricWindowReady: (callback: () => void) => void;
  getAppUpdateState: () => Promise<AppUpdateState>;
  checkAppUpdate: (manual?: boolean) => Promise<AppUpdateState>;
  downloadAppUpdate: () => Promise<AppUpdateState>;
  installAppUpdate: () => Promise<boolean>;
  openAppUpdatePage: () => Promise<boolean>;
  onAppUpdateState: (callback: (state: AppUpdateState) => void) => void;
  removeAppUpdateListeners: () => void;
  onLanguageChanged: (callback: (locale: string) => void) => void;
  importCustomApiPlugin: () => Promise<{ name: string; content: string } | null>;
  importLxMusicScript: () => Promise<{ name: string; content: string } | null>;
  importMusicSourcePlugin: () => Promise<{ name: string; content: string; path?: string } | null>;
  fetchMusicSourcePlugin: (url: string) => Promise<{ name: string; content: string; url: string }>;
  readBootstrapSources: () => Promise<string[]>;
  invoke: (channel: string, ...args: any[]) => Promise<any>;
  getSearchSuggestions: (keyword: string) => Promise<any>;
  /** 汽水音乐试听接入：匿名搜索 */
  qishuiTrialSearch: (
    keyword: string,
    limit?: number,
    offset?: number
  ) => Promise<QishuiTrialSearchResponse>;
  /** 汽水音乐试听接入：获取曲目音频地址（VIP 为试听片段） */
  qishuiTrialAudio: (trackId: string) => Promise<QishuiTrialAudioResponse>;
  /** 汽水音乐（匿名）：搜索歌单 */
  qishuiTrialSearchPlaylists: (
    keyword: string,
    limit?: number,
    offset?: number
  ) => Promise<QishuiTrialPlaylistsResponse>;
  /** 汽水音乐（匿名）：歌单详情与曲目 */
  qishuiTrialPlaylistTracks: (
    playlistId: string,
    ownerId?: string,
    cursor?: string
  ) => Promise<QishuiTrialPlaylistDetailResponse>;
  /** 汽水音乐（匿名）：推荐场景模式列表 */
  qishuiTrialFeedModes: () => Promise<QishuiTrialFeedModesResponse>;
  /** 汽水音乐（匿名）：推荐歌曲流 */
  qishuiTrialFeed: (scene?: string, preference?: string) => Promise<QishuiTrialTracksResponse>;
  /** 汽水音乐（匿名）：推荐歌单流 */
  qishuiTrialRecommendPlaylists: (
    offset?: number,
    count?: number
  ) => Promise<QishuiTrialPlaylistsResponse>;
  /** 汽水音乐（匿名）：电台列表 */
  qishuiTrialRadios: () => Promise<QishuiTrialRadiosResponse>;
  /** 汽水音乐（匿名）：电台歌曲流 */
  qishuiTrialRadioTracks: (radioId: string, count?: number) => Promise<QishuiTrialTracksResponse>;
  /** 汽水音乐（匿名）：歌手详情 */
  qishuiTrialArtistDetail: (artistId: string) => Promise<QishuiTrialArtistDetailResponse>;
  /** 汽水音乐（匿名）：歌手热门歌曲 */
  qishuiTrialArtistSongs: (
    artistId: string,
    limit?: number,
    offset?: number
  ) => Promise<QishuiTrialTracksResponse>;
  /** 汽水音乐（匿名）：曲目详情（热评 / 相关歌手歌曲 / 榜单歌曲 / 歌词） */
  qishuiTrialTrackDetail: (trackId: string) => Promise<QishuiTrialTrackDetailResponse>;
  /** 汽水音乐（匿名）：逐字歌词原文 */
  qishuiTrialLyric: (trackId: string) => Promise<QishuiTrialLyricResponse>;
  lxMusicHttpRequest: (request: { url: string; options: any; requestId: string }) => Promise<any>;
  lxMusicHttpCancel: (requestId: string) => Promise<void>;
  /** 扫描指定文件夹中的本地音乐文件 */
  scanLocalMusic: (folderPath: string) => Promise<{ files: string[]; count: number }>;
  /** 扫描指定文件夹中的本地音乐文件（包含修改时间） */
  scanLocalMusicWithStats: (
    folderPath: string
  ) => Promise<{ files: { path: string; modifiedTime: number }[]; count: number }>;
  /** 批量解析本地音乐文件元数据 */
  parseLocalMusicMetadata: (
    filePaths: string[]
  ) => Promise<import('../renderer/types/localMusic').LocalMusicMeta[]>;
  // Download manager
  downloadAdd: (task: any) => Promise<string>;
  downloadAddBatch: (tasks: any) => Promise<{ batchId: string; taskIds: string[] }>;
  downloadPause: (taskId: string) => Promise<void>;
  downloadResume: (taskId: string) => Promise<void>;
  downloadCancel: (taskId: string) => Promise<void>;
  downloadCancelAll: () => Promise<void>;
  downloadGetQueue: () => Promise<any[]>;
  downloadSetConcurrency: (n: number) => void;
  downloadGetCompleted: () => Promise<any[]>;
  downloadDeleteCompleted: (filePath: string) => Promise<boolean>;
  downloadClearCompleted: () => Promise<boolean>;
  getEmbeddedLyrics: (filePath: string) => Promise<string | null>;
  downloadProvideUrl: (taskId: string, url: string) => Promise<void>;
  onDownloadProgress: (cb: (data: any) => void) => void;
  onDownloadStateChange: (cb: (data: any) => void) => void;
  onDownloadBatchComplete: (cb: (data: any) => void) => void;
  onDownloadRequestUrl: (cb: (data: any) => void) => void;
  removeDownloadListeners: () => void;
}

// 自定义IPC渲染进程通信接口
interface IpcRenderer {
  send: (channel: string, ...args: any[]) => void;
  invoke: (channel: string, ...args: any[]) => Promise<any>;
  on: (channel: string, listener: (...args: any[]) => void) => () => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    electron: ElectronAPI;
    api: API;
    ipcRenderer: IpcRenderer;
    $message: any;
  }
}
