<template>
  <div class="qishui-page h-full w-full bg-white dark:bg-black transition-colors duration-500">
    <n-scrollbar class="h-full">
      <!-- ===== 首页：简约搜索入口 ===== -->
      <div v-if="!submittedKeyword" class="qs-landing">
        <div class="qs-landing-top">
          <button class="qs-lib-btn" @click="openLibrary('favorite')">
            <i class="ri-heart-3-line" />
            <span>收藏 {{ favoriteCount }}</span>
          </button>
          <button class="qs-lib-btn" @click="openLibrary('like')">
            <i class="ri-thumb-up-line" />
            <span>喜欢 {{ likeCount }}</span>
          </button>
        </div>

        <div class="qs-landing-hero">
          <h1 ref="titleElRef" class="qs-wordmark" aria-label="汽水音乐">
            <span class="qs-wm-1">汽</span>
            <span class="qs-wm-2">水</span>
            <span class="qs-wm-3">音</span>
            <span class="qs-wm-4">乐</span>
            <span class="qs-beta-badge qs-wm-beta" title="实验室功能，接口与行为可能随时变化">
              <i class="ri-flask-line" />
              BETA · 实验室
            </span>
          </h1>

          <div class="qs-search qs-landing-search">
            <i class="ri-search-line qs-search-icon" />
            <input
              v-model="keyword"
              class="qs-search-input"
              type="text"
              :placeholder="
                searchMode === 'track'
                  ? '搜索歌曲、歌手，例如：晴天'
                  : '搜索歌单，例如：周杰伦、民谣'
              "
              :disabled="loading"
              @keydown.enter="handleSearch()"
            />
            <button v-if="keyword" class="qs-clear-btn" title="清空" @click="clearKeyword">
              <i class="ri-close-line" />
            </button>
            <button
              class="qs-search-btn"
              :disabled="loading || !keyword.trim()"
              @click="handleSearch()"
            >
              <n-spin v-if="loading" :size="14" />
              <span>{{ loading ? '搜索中' : '搜索' }}</span>
            </button>
          </div>

          <div class="qs-mode-switch qs-landing-modes">
            <button
              class="qs-mode-btn"
              :class="{ 'qs-mode-btn--on': searchMode === 'track' }"
              @click="switchMode('track')"
            >
              <i class="ri-music-2-line" />
              <span>搜歌曲</span>
            </button>
            <button
              class="qs-mode-btn"
              :class="{ 'qs-mode-btn--on': searchMode === 'playlist' }"
              @click="switchMode('playlist')"
            >
              <i class="ri-playlist-fill" />
              <span>搜歌单</span>
            </button>
          </div>

          <div class="qs-entries">
            <button class="qs-entry" @click="openEntry('qishui-feed')">
              <span class="qs-entry-icon qs-entry-icon--green">
                <i class="ri-sparkling-2-line" />
              </span>
              <span class="min-w-0 text-left">
                <span class="qs-entry-title">推荐歌曲</span>
                <span class="qs-entry-desc">按场景发现好歌</span>
              </span>
            </button>
            <button class="qs-entry" @click="openEntry('qishui-recommend')">
              <span class="qs-entry-icon qs-entry-icon--amber">
                <i class="ri-play-list-2-line" />
              </span>
              <span class="min-w-0 text-left">
                <span class="qs-entry-title">推荐歌单</span>
                <span class="qs-entry-desc">精选歌单，点开就能播</span>
              </span>
            </button>
          </div>

          <!-- 最近搜索（仅存本机） -->
          <div v-if="recentSearches.length" class="qs-recent">
            <div class="qs-recent-head">
              <span><i class="ri-history-line" /> 最近搜索</span>
              <button class="qs-recent-clear" @click="clearRecentSearches">清空</button>
            </div>
            <div class="qs-recent-list">
              <button
                v-for="item in recentSearches"
                :key="`${item.mode}:${item.keyword}`"
                class="qs-recent-chip"
                :title="item.mode === 'playlist' ? '搜索歌单' : '搜索歌曲'"
                @click="searchRecent(item)"
              >
                <i :class="item.mode === 'playlist' ? 'ri-playlist-fill' : 'ri-music-2-line'" />
                <span>{{ item.keyword }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== 搜索结果 ===== -->
      <div v-else class="qishui-content pb-32">
        <!-- Header -->
        <section class="page-padding-x pt-1 pb-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <h1
                ref="titleElRef"
                class="text-3xl md:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white mb-1"
              >
                汽水音乐
              </h1>
              <span class="qs-beta-badge" title="实验室功能，接口与行为可能随时变化">
                <i class="ri-flask-line" />
                BETA · 实验室
              </span>
            </div>
            <div class="flex items-center gap-2">
              <button class="qs-lib-btn" @click="openLibrary('favorite')">
                <i class="ri-heart-3-line" />
                <span>收藏 {{ favoriteCount }}</span>
              </button>
              <button class="qs-lib-btn" @click="openLibrary('like')">
                <i class="ri-thumb-up-line" />
                <span>喜欢 {{ likeCount }}</span>
              </button>
            </div>
          </div>

          <!-- Search box -->
          <div class="qs-search mt-4">
            <i class="ri-search-line qs-search-icon" />
            <input
              v-model="keyword"
              class="qs-search-input"
              type="text"
              :placeholder="
                searchMode === 'track'
                  ? '搜索歌曲、歌手，例如：晴天'
                  : '搜索歌单，例如：周杰伦、民谣'
              "
              :disabled="loading"
              @keydown.enter="handleSearch()"
            />
            <button v-if="keyword" class="qs-clear-btn" title="清空" @click="clearKeyword">
              <i class="ri-close-line" />
            </button>
            <button
              class="qs-search-btn"
              :disabled="loading || !keyword.trim()"
              @click="handleSearch()"
            >
              <n-spin v-if="loading" :size="14" />
              <span>{{ loading ? '搜索中' : '搜索' }}</span>
            </button>
          </div>

          <div class="mt-3 flex flex-wrap items-center gap-2">
            <div class="qs-mode-switch">
              <button
                class="qs-mode-btn"
                :class="{ 'qs-mode-btn--on': searchMode === 'track' }"
                @click="switchMode('track')"
              >
                <i class="ri-music-2-line" />
                <span>搜歌曲</span>
              </button>
              <button
                class="qs-mode-btn"
                :class="{ 'qs-mode-btn--on': searchMode === 'playlist' }"
                @click="switchMode('playlist')"
              >
                <i class="ri-playlist-fill" />
                <span>搜歌单</span>
              </button>
            </div>
          </div>
        </section>

        <section class="page-padding-x">
          <!-- ===== 歌曲结果 ===== -->
          <template v-if="searchMode === 'track'">
            <!-- Result toolbar -->
            <div
              v-if="!loading && !errorMsg && tracks.length"
              class="flex flex-wrap items-center justify-between gap-3 mb-3"
            >
              <div class="text-sm text-neutral-500 dark:text-neutral-400">
                「{{ submittedKeyword }}」已加载 {{ tracks.length }} 首
                <span v-if="hasMore" class="text-neutral-400">· 还有更多</span>
                <span v-else-if="tracks.length" class="text-neutral-400">· 已全部加载</span>
                <span v-if="checkedCount" class="text-neutral-400">
                  · 已检测 {{ checkedCount }} 首（完整 {{ fullCount }} / 试听 {{ previewCount }}）
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  v-if="fullCount > 0"
                  class="fav-filter-btn"
                  :class="{ 'fav-filter-btn--on': onlyFull }"
                  :title="onlyFull ? '显示全部结果' : '只看可完整播放的曲目（过滤试听片段）'"
                  @click="onlyFull = !onlyFull"
                >
                  <i :class="onlyFull ? 'ri-checkbox-circle-fill' : 'ri-checkbox-circle-line'" />
                  <span>只看完整版 {{ fullCount }}</span>
                </button>
                <button
                  v-if="resultFavoriteCount > 0"
                  class="fav-filter-btn"
                  :class="{ 'fav-filter-btn--on': onlyFavorites }"
                  :title="onlyFavorites ? '显示全部结果' : '只看已收藏的曲目'"
                  @click="onlyFavorites = !onlyFavorites"
                >
                  <i :class="onlyFavorites ? 'ri-heart-fill' : 'ri-heart-3-line'" />
                  <span>只看收藏 {{ resultFavoriteCount }}</span>
                </button>
                <button class="play-all-btn" :disabled="playingAllLoading" @click="handlePlayAll">
                  <n-spin v-if="playingAllLoading" :size="14" />
                  <i v-else class="ri-play-circle-line text-lg" />
                  <span>{{ playingAllLoading ? '准备播放列表' : '播放全部' }}</span>
                </button>
              </div>
            </div>

            <!-- Loading skeleton -->
            <div v-if="loading" class="qs-list">
              <div v-for="i in 8" :key="i" class="qs-row qs-row--skeleton">
                <div class="qs-index">--</div>
                <div class="skeleton-shimmer qs-cover" />
                <div class="min-w-0 flex-1 space-y-2">
                  <div class="skeleton-shimmer h-3.5 w-2/5 rounded-md" />
                  <div class="skeleton-shimmer h-3 w-1/5 rounded-md" />
                </div>
                <div class="skeleton-shimmer h-3 w-10 rounded-md" />
              </div>
            </div>

            <!-- Error -->
            <div v-else-if="errorMsg" class="qs-state">
              <i class="ri-error-warning-line text-4xl opacity-50" />
              <p class="text-neutral-600 dark:text-neutral-300">{{ errorMsg }}</p>
              <button class="qs-retry-btn" @click="handleSearch()">
                <i class="ri-refresh-line" /> 重试
              </button>
            </div>

            <!-- Empty -->
            <div v-else-if="!tracks.length" class="qs-state">
              <i class="ri-search-line text-5xl opacity-20" />
              <p class="text-neutral-600 dark:text-neutral-300">
                没有搜到「{{ submittedKeyword }}」相关的歌曲
              </p>
              <p class="text-xs text-neutral-400">换个关键词试试，比如改搜歌手名或翻唱版本</p>
            </div>

            <!-- Result list -->
            <template v-else>
              <div v-if="visibleTracks.length" class="qs-list">
                <qishui-song-row
                  v-for="(row, index) in visibleTracks"
                  :key="row.id"
                  :row="row"
                  :index="index"
                  :active="isCurrentSong(row)"
                  :playing="isCurrentSong(row) && playerStore.isPlay"
                  :loading="loadingId === row.id"
                  :favorite="qishuiFavorites.isFavorite(row.id)"
                  :liked="qishuiLikes.isLiked(row.id)"
                  @play="handlePlay(row)"
                  @play-next="handlePlayNext(row)"
                  @toggle-favorite="handleToggleFavorite(row)"
                  @toggle-like="handleToggleLike(row)"
                  @download="handleDownload(row)"
                  @detail="openDetail(row)"
                  @artist="goArtist"
                />
              </div>

              <div v-else class="qs-state qs-state--inline">
                <i class="ri-filter-off-line text-4xl opacity-30" />
                <p class="text-sm text-neutral-600 dark:text-neutral-300">
                  当前筛选条件下没有可显示的曲目
                </p>
                <p class="text-xs text-neutral-400">
                  完整版 {{ fullCount }} 首 · 已收藏 {{ resultFavoriteCount }} 首（当前结果范围内）
                </p>
                <button class="qs-retry-btn" @click="clearFilters">
                  <i class="ri-refresh-line" /> 清除筛选
                </button>
              </div>

              <div v-if="hasMore" class="qs-more">
                <button class="qs-more-btn" :disabled="loadingMore" @click="loadMore()">
                  <n-spin v-if="loadingMore" :size="14" />
                  <i v-else class="ri-arrow-down-s-line" />
                  <span>{{ loadingMore ? '加载中' : '加载更多' }}</span>
                </button>
              </div>
            </template>
          </template>

          <!-- ===== 歌单结果 ===== -->
          <template v-else>
            <div
              v-if="!loading && !playlistErrorMsg && playlists.length"
              class="mb-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div class="text-sm text-neutral-500 dark:text-neutral-400">
                「{{ submittedKeyword }}」找到 {{ playlists.length }} 个歌单
                <span v-if="playlistHasMore" class="text-neutral-400">· 还有更多</span>
                <span v-else class="text-neutral-400">· 已全部加载</span>
              </div>
            </div>

            <div v-if="loading" class="qs-pl-grid">
              <div v-for="i in 8" :key="i" class="min-w-0">
                <div class="skeleton-shimmer aspect-square rounded-2xl" />
                <div class="skeleton-shimmer mt-2 h-3 w-4/5 rounded-md" />
                <div class="skeleton-shimmer mt-1.5 h-3 w-1/2 rounded-md" />
              </div>
            </div>

            <div v-else-if="playlistErrorMsg" class="qs-state">
              <i class="ri-error-warning-line text-4xl opacity-50" />
              <p class="text-neutral-600 dark:text-neutral-300">{{ playlistErrorMsg }}</p>
              <button class="qs-retry-btn" @click="handleSearch()">
                <i class="ri-refresh-line" /> 重试
              </button>
            </div>

            <div v-else-if="!playlists.length" class="qs-state">
              <i class="ri-playlist-fill text-5xl opacity-20" />
              <p class="text-neutral-600 dark:text-neutral-300">
                没有搜到「{{ submittedKeyword }}」相关的歌单
              </p>
              <p class="text-xs text-neutral-400">换个关键词试试，比如改搜歌手名或歌曲名</p>
            </div>

            <template v-else>
              <div class="qs-pl-grid">
                <qishui-playlist-card
                  v-for="playlist in playlists"
                  :key="playlist.id"
                  :title="playlist.title"
                  :cover-url="playlist.coverUrl"
                  :subtitle="playlistSubtitle(playlist)"
                  badge="歌单"
                  @select="openPlaylist(playlist)"
                />
              </div>

              <div v-if="playlistHasMore" class="qs-more">
                <button
                  class="qs-more-btn"
                  :disabled="playlistLoadingMore"
                  @click="loadMorePlaylists()"
                >
                  <n-spin v-if="playlistLoadingMore" :size="14" />
                  <i v-else class="ri-arrow-down-s-line" />
                  <span>{{ playlistLoadingMore ? '加载中' : '加载更多' }}</span>
                </button>
              </div>
            </template>
          </template>
        </section>
      </div>
    </n-scrollbar>
    <play-bottom />
    <qishui-track-detail-drawer v-model:show="detailVisible" :track="detailTrack" />
  </div>
</template>

<script lang="ts" setup>
import { createDiscreteApi } from 'naive-ui';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import {
  buildQishuiSong,
  fetchQishuiAudio,
  type QishuiRow,
  type QishuiTrialPlaylist,
  searchQishui,
  searchQishuiPlaylists
} from '@/api/qishui';
import PlayBottom from '@/components/common/PlayBottom.vue';
import { useDownload } from '@/hooks/useDownload';
import { useScrollTitle } from '@/hooks/useScrollTitle';
import { usePlayerStore } from '@/store/modules/player';
import { usePlaylistStore } from '@/store/modules/playlist';
import { useQishuiFavoritesStore } from '@/store/modules/qishuiFavorites';
import { useQishuiLikesStore } from '@/store/modules/qishuiLikes';
import { secondToMinute } from '@/utils';

import type { QishuiTrialAudioResponse } from '../../../shared/qishuiTrial';
import QishuiPlaylistCard from './components/QishuiPlaylistCard.vue';
import QishuiSongRow from './components/QishuiSongRow.vue';
import QishuiTrackDetailDrawer from './components/QishuiTrackDetailDrawer.vue';

defineOptions({
  name: 'Qishui'
});

const { message } = createDiscreteApi(['message']);

const route = useRoute();
const router = useRouter();
const playerStore = usePlayerStore();
const playlistStore = usePlaylistStore();
const qishuiFavorites = useQishuiFavoritesStore();
const qishuiLikes = useQishuiLikesStore();
const { downloadMusic } = useDownload();

const keyword = ref('');
const submittedKeyword = ref('');
const loading = ref(false);
const errorMsg = ref('');
const tracks = ref<QishuiRow[]>([]);
const loadingId = ref('');
const playingAllLoading = ref(false);
const hasMore = ref(false);
const nextCursor = ref('');
const loadingMore = ref(false);
const onlyFavorites = ref(false);
const onlyFull = ref(false);

// 搜索模式：歌曲 / 歌单
type SearchMode = 'track' | 'playlist';
const searchMode = ref<SearchMode>('track');
const playlists = ref<QishuiTrialPlaylist[]>([]);
const playlistErrorMsg = ref('');
const playlistLoadingMore = ref(false);
const playlistHasMore = ref(false);
let playlistOffset = 0;

// 最近搜索：仅保存在本机，最多 8 条
const RECENT_SEARCH_KEY = 'qishui-recent-searches';
const RECENT_SEARCH_LIMIT = 8;
type RecentSearch = { keyword: string; mode: SearchMode };
const recentSearches = ref<RecentSearch[]>([]);

const loadRecentSearches = () => {
  try {
    const raw = localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    recentSearches.value = parsed
      .filter(
        (item): item is RecentSearch =>
          Boolean(item) &&
          typeof item.keyword === 'string' &&
          Boolean(item.keyword.trim()) &&
          (item.mode === 'track' || item.mode === 'playlist')
      )
      .slice(0, RECENT_SEARCH_LIMIT)
      .map((item) => ({ keyword: item.keyword.trim(), mode: item.mode }));
  } catch {
    /* 本地数据损坏时忽略 */
  }
};

const persistRecentSearches = () => {
  try {
    localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(recentSearches.value));
  } catch {
    /* 存储不可用时忽略 */
  }
};

const recordRecentSearch = (value: string, mode: SearchMode) => {
  const list = recentSearches.value.filter(
    (item) => !(item.keyword === value && item.mode === mode)
  );
  recentSearches.value = [{ keyword: value, mode }, ...list].slice(0, RECENT_SEARCH_LIMIT);
  persistRecentSearches();
};

const searchRecent = (item: RecentSearch) => {
  searchMode.value = item.mode;
  keyword.value = item.keyword;
  void handleSearch(item.keyword);
};

const clearRecentSearches = () => {
  recentSearches.value = [];
  persistRecentSearches();
};

// 歌曲详情抽屉
const detailVisible = ref(false);
const detailTrack = ref<QishuiRow | null>(null);

// 页面标题滚出视口后，在顶部导航栏（返回按钮旁）显示「汽水音乐」
const titleElRef = ref<HTMLElement | null>(null);
useScrollTitle('汽水音乐', titleElRef);

// 竞态守卫：只接受最后一次搜索的结果
let searchSeq = 0;

const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));

const currentQishuiId = computed(() => {
  const current = playerStore.currentSong;
  return current?.source === 'qishui' ? String(current.id) : '';
});
const isCurrentSong = (row: QishuiRow) => currentQishuiId.value === row.id;

const checkedCount = computed(() => tracks.value.filter((row) => Boolean(row.audio)).length);
const fullCount = computed(
  () => tracks.value.filter((row) => row.audio?.ok && !row.audio.isPreview).length
);
const previewCount = computed(
  () => tracks.value.filter((row) => row.audio?.ok && row.audio.isPreview).length
);

// 「只看收藏」：只筛选当前结果里已收藏的曲目；若都取消了则自动回退到全部
const resultFavoriteCount = computed(
  () => tracks.value.filter((row) => qishuiFavorites.isFavorite(row.id)).length
);
const favoriteCount = computed(() => qishuiFavorites.favorites.length);
const likeCount = computed(() => qishuiLikes.likes.length);
// 「只看完整版」：过滤掉试听片段、不可播与尚未检测完的曲目；与收藏筛选叠加生效
const visibleTracks = computed(() => {
  let list = tracks.value;
  if (onlyFull.value) {
    list = list.filter((row) => row.audio?.ok && !row.audio.isPreview);
  }
  if (onlyFavorites.value && resultFavoriteCount.value > 0) {
    list = list.filter((row) => qishuiFavorites.isFavorite(row.id));
  }
  return list;
});
const clearFilters = () => {
  onlyFull.value = false;
  onlyFavorites.value = false;
};
const openLibrary = (tab: 'favorite' | 'like') => {
  void router.push({ name: 'qishui-library', query: { tab } });
};
const openEntry = (name: 'qishui-feed' | 'qishui-recommend') => {
  void router.push({ name });
};

// ==================== 音频地址解析（按曲目缓存，去重） ====================

const audioRequests = new Map<string, Promise<QishuiTrialAudioResponse>>();

const applyAudioToRow = (trackId: string, result: QishuiTrialAudioResponse) => {
  const row = tracks.value.find((item) => item.id === trackId);
  if (!row) return;
  row.audio = result;
  // 已经在播放队列里的同一首歌补上直链，保证「下一首 / 上一首」能直接播放
  if (result.ok && result.url) {
    playlistStore.updateSong(buildQishuiSong(row, result));
  }
};

const ensureAudio = (trackId: string): Promise<QishuiTrialAudioResponse> => {
  const cached = audioRequests.get(trackId);
  if (cached) {
    return cached.then((result) => {
      applyAudioToRow(trackId, result);
      return result;
    });
  }
  const request = fetchQishuiAudio(trackId)
    .then((result) => {
      if (!result.ok || !result.url) audioRequests.delete(trackId);
      applyAudioToRow(trackId, result);
      return result;
    })
    .catch(() => {
      audioRequests.delete(trackId);
      return { ok: false, error: '获取汽水音频地址失败' } as QishuiTrialAudioResponse;
    });
  audioRequests.set(trackId, request);
  return request;
};

/** 搜索结果返回后后台预取音频地址（3 并发），让列表尽快显示「完整 / 试听」标记 */
const prefetchAudio = (rows: QishuiRow[]) => {
  const queue = [...rows];
  const worker = async () => {
    while (queue.length) {
      const next = queue.shift();
      if (!next) return;
      await ensureAudio(next.id);
    }
  };
  void Promise.all([worker(), worker(), worker()]);
};

// ==================== 搜索 / 播放 ====================

const handleSearch = async (input?: string) => {
  const value = (input ?? keyword.value).trim();
  if (!value) return;
  const mode = searchMode.value;
  const seq = ++searchSeq;
  keyword.value = value;
  submittedKeyword.value = value;
  recordRecentSearch(value, mode);
  loading.value = true;
  if (mode === 'track') {
    errorMsg.value = '';
    tracks.value = [];
    hasMore.value = false;
    nextCursor.value = '';
    loadingMore.value = false;
    onlyFavorites.value = false;
    onlyFull.value = false;
    try {
      const res = await searchQishui(value, 20, 0);
      if (seq !== searchSeq) return;
      if (!res.ok) {
        errorMsg.value = res.error || '汽水搜索失败，请稍后重试';
        return;
      }
      tracks.value = res.items.map((item) => ({ ...item }));
      hasMore.value = res.hasMore;
      nextCursor.value = res.nextCursor || String(res.items.length);
      if (tracks.value.length) prefetchAudio(tracks.value);
    } catch (error) {
      console.error('[Qishui] search failed:', error);
      if (seq === searchSeq) errorMsg.value = '汽水搜索失败，请稍后重试';
    } finally {
      if (seq === searchSeq) loading.value = false;
    }
    return;
  }

  // 歌单搜索
  playlistErrorMsg.value = '';
  playlists.value = [];
  playlistHasMore.value = false;
  playlistOffset = 0;
  playlistLoadingMore.value = false;
  try {
    const res = await searchQishuiPlaylists(value, 20, 0);
    if (seq !== searchSeq) return;
    if (!res.ok) {
      playlistErrorMsg.value = res.error || '汽水歌单搜索失败，请稍后重试';
      return;
    }
    playlists.value = res.items;
    playlistHasMore.value = res.hasMore;
    playlistOffset = res.items.length;
  } catch (error) {
    console.error('[Qishui] search playlists failed:', error);
    if (seq === searchSeq) playlistErrorMsg.value = '汽水歌单搜索失败，请稍后重试';
  } finally {
    if (seq === searchSeq) loading.value = false;
  }
};

/** 加载下一页：接口每页 20 条，用上一页返回的 next_cursor 作为下一页 cursor */
const loadMore = async () => {
  if (loadingMore.value || loading.value || !hasMore.value) return;
  const seq = searchSeq;
  loadingMore.value = true;
  try {
    const res = await searchQishui(
      submittedKeyword.value,
      20,
      Number(nextCursor.value) || tracks.value.length
    );
    if (seq !== searchSeq) return;
    if (!res.ok) {
      message.warning(res.error || '加载更多失败，请稍后重试');
      return;
    }
    const seen = new Set(tracks.value.map((item) => item.id));
    const appended = res.items.filter((item) => !seen.has(item.id)).map((item) => ({ ...item }));
    if (appended.length) {
      tracks.value = [...tracks.value, ...appended];
      prefetchAudio(appended);
    }
    hasMore.value = res.hasMore;
    nextCursor.value = res.nextCursor || String(tracks.value.length);
  } catch (error) {
    console.error('[Qishui] load more failed:', error);
    message.warning('加载更多失败，请稍后重试');
  } finally {
    if (seq === searchSeq) loadingMore.value = false;
  }
};

const clearKeyword = () => {
  keyword.value = '';
  submittedKeyword.value = '';
  tracks.value = [];
  errorMsg.value = '';
  hasMore.value = false;
  nextCursor.value = '';
  loadingMore.value = false;
  onlyFavorites.value = false;
  onlyFull.value = false;
  playlists.value = [];
  playlistErrorMsg.value = '';
  playlistHasMore.value = false;
  playlistLoadingMore.value = false;
  playlistOffset = 0;
  searchSeq++;
  loading.value = false;
};

const switchMode = (mode: SearchMode) => {
  if (searchMode.value === mode) return;
  searchMode.value = mode;
  // 已有搜索词时切换模式，直接用当前关键词在新模式下重新搜索
  if (submittedKeyword.value) void handleSearch(submittedKeyword.value);
};

const loadMorePlaylists = async () => {
  if (playlistLoadingMore.value || loading.value || !playlistHasMore.value) return;
  const seq = searchSeq;
  playlistLoadingMore.value = true;
  try {
    const res = await searchQishuiPlaylists(submittedKeyword.value, 20, playlistOffset);
    if (seq !== searchSeq) return;
    if (!res.ok) {
      message.warning(res.error || '加载更多歌单失败，请稍后重试');
      return;
    }
    const seen = new Set(playlists.value.map((item) => item.id));
    const appended = res.items.filter((item) => !seen.has(item.id));
    if (appended.length) {
      playlists.value = [...playlists.value, ...appended];
      playlistOffset += res.items.length;
    }
    playlistHasMore.value = res.hasMore && res.items.length > 0;
  } catch (error) {
    console.error('[Qishui] load more playlists failed:', error);
    message.warning('加载更多歌单失败，请稍后重试');
  } finally {
    if (seq === searchSeq) playlistLoadingMore.value = false;
  }
};

const playlistSubtitle = (playlist: QishuiTrialPlaylist) => {
  const parts: string[] = [];
  if (playlist.trackCount > 0) parts.push(`${playlist.trackCount} 首`);
  if (playlist.ownerName) parts.push(playlist.ownerName);
  return parts.join(' · ') || playlist.desc;
};

const openDetail = (row: QishuiRow) => {
  detailTrack.value = row;
  detailVisible.value = true;
};

const goArtist = (artist: { id: string }) => {
  if (!/^\d{5,30}$/.test(String(artist.id ?? ''))) return;
  void router.push({ name: 'qishui-artist', params: { id: artist.id } });
};

const openPlaylist = (playlist: QishuiTrialPlaylist) => {
  void router.push({
    name: 'qishui-playlist',
    params: { id: playlist.id },
    query: playlist.ownerId ? { owner: playlist.ownerId } : {}
  });
};

const handlePlay = async (row: QishuiRow) => {
  if (loadingId.value === row.id) return;
  const wasPlayingSame = isCurrentSong(row) && playerStore.isPlay;
  if (!isCurrentSong(row)) loadingId.value = row.id;
  try {
    const audio = await ensureAudio(row.id);
    if (!audio.ok || !audio.url) {
      message.warning(audio.error || '该曲目暂时无法播放');
      return;
    }
    const latestRow = tracks.value.find((item) => item.id === row.id) ?? row;
    // 只把当前可见（含筛选）且已有直链的曲目放进播放列表，避免「下一首」落到没有地址/被筛掉的条目
    const context = visibleTracks.value
      .filter((item) => item.audio?.ok && item.audio.url)
      .map((item) => buildQishuiSong(item, item.audio));
    const target =
      context.find((song) => String(song.id) === row.id) ?? buildQishuiSong(latestRow, audio);
    if (!context.some((song) => String(song.id) === row.id)) context.push(target);

    playerStore.prepareSongPlayback(target, context);
    await playerStore.setPlay(target);

    if (!wasPlayingSame && latestRow.audio?.ok && latestRow.audio.isPreview && playerStore.isPlay) {
      message.info(
        `《${latestRow.name}》是 VIP 曲目，只能播放试听片段（约 ${formatDuration(
          latestRow.audio.previewDurationMs || 0
        )}）`
      );
    }
  } catch (error) {
    console.error('[Qishui] play failed:', error);
    message.error('播放失败，请稍后重试');
  } finally {
    if (loadingId.value === row.id) loadingId.value = '';
  }
};

const handlePlayAll = async () => {
  if (!visibleTracks.value.length || playingAllLoading.value) return;
  playingAllLoading.value = true;
  try {
    const snapshot = [...visibleTracks.value];
    await Promise.all(snapshot.map((item) => ensureAudio(item.id)));
    const playable = snapshot.filter((item) => item.audio?.ok && item.audio.url);
    if (!playable.length) {
      message.warning('当前结果里没有可播放的曲目');
      return;
    }
    const songs = playable.map((item) => buildQishuiSong(item, item.audio));
    playerStore.setPlayList(songs);
    await playerStore.setPlay(songs[0]);
  } catch (error) {
    console.error('[Qishui] play all failed:', error);
    message.error('播放失败，请稍后重试');
  } finally {
    playingAllLoading.value = false;
  }
};

/** 下一首播放：先把曲目转成带可用直链的 SongResult，再插入播放队列 */
const handlePlayNext = async (row: QishuiRow) => {
  try {
    const audio = await ensureAudio(row.id);
    if (!audio.ok || !audio.url) {
      message.warning(audio.error || '该曲目暂时无法播放');
      return;
    }
    const latestRow = tracks.value.find((item) => item.id === row.id) ?? row;
    playerStore.addToNextPlay(buildQishuiSong(latestRow, audio));
    message.success(`已将《${row.name}》添加到下一首播放`);
  } catch (error) {
    console.error('[Qishui] play next failed:', error);
    message.error('添加下一首播放失败，请稍后重试');
  }
};

/** 收藏（心形）：只保存在本机（不写入网易云账号） */
const handleToggleFavorite = (row: QishuiRow) => {
  const liked = qishuiFavorites.toggle(row);
  message.success(liked ? `已收藏《${row.name}》` : `已取消收藏《${row.name}》`);
};

/** 喜欢（大拇指）：只保存在本机，与收藏互不影响 */
const handleToggleLike = (row: QishuiRow) => {
  const liked = qishuiLikes.toggle(row);
  message.success(liked ? `已喜欢《${row.name}》` : `已取消喜欢《${row.name}》`);
};

/** 下载：复用现有下载队列；主进程会把 qishui-media:// 还原成上游直链 */
const handleDownload = async (row: QishuiRow) => {
  try {
    const audio = await ensureAudio(row.id);
    if (!audio.ok || !audio.url) {
      message.warning(audio.error || '该曲目暂时无法下载');
      return;
    }
    const latestRow = tracks.value.find((item) => item.id === row.id) ?? row;
    await downloadMusic(buildQishuiSong(latestRow, audio));
  } catch (error) {
    console.error('[Qishui] download failed:', error);
    message.error('下载失败，请稍后重试');
  }
};

onMounted(() => {
  loadRecentSearches();
  const fromQuery = String(route.query.keyword ?? '').trim();
  if (fromQuery) {
    keyword.value = fromQuery;
    void handleSearch(fromQuery);
  }
});

// keepAlive 下页面只挂载一次，带关键词跳转时需手动响应
watch(
  () => route.query.keyword,
  (value) => {
    const next = String(value ?? '').trim();
    if (next && next !== keyword.value.trim()) {
      keyword.value = next;
      void handleSearch(next);
    }
  }
);
</script>

<style scoped>
.qishui-page {
  position: relative;
}

.qishui-content {
  max-width: 1080px;
  margin: 0 auto;
}

/* ── Search box ─────────────────────────────────────── */
.qs-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 54px;
  padding: 0 6px 0 16px;
  border-radius: 18px;
  border: 1.5px solid #e5e7eb;
  background: #f9fafb;
  transition:
    border-color 0.2s,
    background 0.2s,
    box-shadow 0.2s;
}
.qs-search:focus-within {
  border-color: #22c55e;
  background: #fff;
  box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.1);
}
.dark .qs-search {
  border-color: #374151;
  background: #111827;
}
.dark .qs-search:focus-within {
  border-color: #22c55e;
  background: #0a0a0a;
  box-shadow: 0 0 0 4px rgba(34, 197, 94, 0.12);
}
.qs-search-icon {
  font-size: 18px;
  color: #9ca3af;
  flex-shrink: 0;
}
.qs-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-size: 15px;
  color: #111827;
}
.dark .qs-search-input {
  color: #f3f4f6;
}
.qs-search-input::placeholder {
  color: #9ca3af;
}
.qs-clear-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: #9ca3af;
  font-size: 15px;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background 0.15s,
    color 0.15s;
}
.qs-clear-btn:hover {
  background: #e5e7eb;
  color: #4b5563;
}
.dark .qs-clear-btn:hover {
  background: #1f2937;
  color: #d1d5db;
}
.qs-search-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 42px;
  padding: 0 22px;
  border: none;
  border-radius: 13px;
  background: #22c55e;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background 0.15s,
    transform 0.1s,
    opacity 0.15s;
}
.qs-search-btn:hover:not(:disabled) {
  background: #16a34a;
}
.qs-search-btn:active:not(:disabled) {
  transform: scale(0.97);
}
.qs-search-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.quick-chip {
  padding: 4px 12px;
  border: none;
  border-radius: 9999px;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}
.quick-chip:hover {
  background: #dcfce7;
  color: #15803d;
}
.dark .quick-chip {
  background: #1f2937;
  color: #9ca3af;
}
.dark .quick-chip:hover {
  background: rgba(34, 197, 94, 0.14);
  color: #4ade80;
}

/* ── Intro cards ────────────────────────────────────── */
.qs-intro {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-top: 8px;
}
@media (max-width: 768px) {
  .qs-intro {
    grid-template-columns: 1fr;
  }
}
.intro-card {
  padding: 20px;
  border-radius: 20px;
  border: 1px solid #f3f4f6;
  background: #fafafa;
}
.dark .intro-card {
  border-color: #1f2937;
  background: rgba(17, 24, 39, 0.5);
}
.intro-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  font-size: 19px;
  margin-bottom: 12px;
}
.intro-icon--green {
  background: #dcfce7;
  color: #16a34a;
}
.intro-icon--blue {
  background: #dbeafe;
  color: #2563eb;
}
.intro-icon--amber {
  background: #fef3c7;
  color: #d97706;
}
.dark .intro-icon--green {
  background: rgba(34, 197, 94, 0.14);
  color: #4ade80;
}
.dark .intro-icon--blue {
  background: rgba(59, 130, 246, 0.16);
  color: #60a5fa;
}
.dark .intro-icon--amber {
  background: rgba(245, 158, 11, 0.14);
  color: #fbbf24;
}
.intro-title {
  font-size: 14px;
  font-weight: 700;
  color: #111827;
  margin-bottom: 6px;
}
.dark .intro-title {
  color: #f9fafb;
}
.intro-desc {
  font-size: 12.5px;
  line-height: 1.65;
  color: #6b7280;
}
.dark .intro-desc {
  color: #9ca3af;
}

/* ── Play all ───────────────────────────────────────── */
.play-all-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 18px;
  border: none;
  border-radius: 9999px;
  background: #22c55e;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(34, 197, 94, 0.22);
  transition:
    background 0.15s,
    transform 0.1s,
    opacity 0.15s;
}
.play-all-btn:hover:not(:disabled) {
  background: #16a34a;
  transform: translateY(-1px);
}
.play-all-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

/* ── List ───────────────────────────────────────────── */
.qs-list {
  border-radius: 22px;
  border: 1px solid #f3f4f6;
  background: #fff;
  overflow: hidden;
}
.dark .qs-list {
  border-color: #1f2937;
  background: #0a0a0a;
}

/* 加载骨架（真实列表行样式在 QishuiSongRow.vue） */
.qs-row--skeleton {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
}
.qs-row--skeleton + .qs-row--skeleton {
  border-top: 1px solid #f3f4f6;
}
.dark .qs-row--skeleton + .qs-row--skeleton {
  border-top-color: #1f2937;
}
.qs-row--skeleton .qs-index {
  width: 24px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #9ca3af;
}
.qs-row--skeleton .qs-cover {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  flex-shrink: 0;
  overflow: hidden;
}

/* 「只看收藏」筛选按钮 */
.fav-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background: #fff;
  color: #6b7280;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.fav-filter-btn:hover {
  border-color: #ef4444;
  color: #ef4444;
}
.fav-filter-btn--on {
  border-color: #ef4444;
  background: #fef2f2;
  color: #dc2626;
}
.dark .fav-filter-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
.dark .fav-filter-btn:hover {
  border-color: #f87171;
  color: #f87171;
}
.dark .fav-filter-btn--on {
  border-color: #f87171;
  background: rgba(239, 68, 68, 0.14);
  color: #fca5a5;
}

/* 收藏 / 喜欢 列表入口 */
.qs-lib-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 13px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background: #fff;
  color: #4b5563;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.qs-lib-btn i {
  font-size: 14px;
}
.qs-lib-btn:hover {
  border-color: #22c55e;
  color: #16a34a;
  background: #f0fdf4;
}
.dark .qs-lib-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
.dark .qs-lib-btn:hover {
  border-color: #22c55e;
  color: #4ade80;
  background: rgba(34, 197, 94, 0.12);
}

.qs-state--inline {
  padding: 48px 0;
  border-radius: 22px;
  border: 1px dashed #e5e7eb;
  background: #fafafa;
}
.dark .qs-state--inline {
  border-color: #1f2937;
  background: rgba(17, 24, 39, 0.4);
}

/* ── States ─────────────────────────────────────────── */
.qs-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 72px 0;
  color: #9ca3af;
}
.qs-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  padding: 7px 16px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #374151;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s;
}
.qs-retry-btn:hover {
  border-color: #22c55e;
  color: #16a34a;
}
.dark .qs-retry-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}

.qs-more {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}
.qs-more-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 26px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #374151;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    opacity 0.15s;
}
.qs-more-btn:hover:not(:disabled) {
  border-color: #22c55e;
  color: #16a34a;
}
.qs-more-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}
.dark .qs-more-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
.dark .qs-more-btn:hover:not(:disabled) {
  border-color: #22c55e;
  color: #4ade80;
}

/* ── Beta 标识与提示条 ──────────────────────────────── */
.qs-beta-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 10px;
  border-radius: 9999px;
  background: #fef3c7;
  color: #b45309;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
  border: 1px solid #fde68a;
}
.qs-beta-badge i {
  font-size: 13px;
}
.dark .qs-beta-badge {
  background: rgba(245, 158, 11, 0.14);
  border-color: rgba(245, 158, 11, 0.3);
  color: #fbbf24;
}
.qs-beta-bar {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 14px;
  border: 1px solid #fde68a;
  background: #fffbeb;
  color: #92400e;
  font-size: 12.5px;
  line-height: 1.6;
}
.qs-beta-bar i {
  font-size: 15px;
  margin-top: 1px;
  flex-shrink: 0;
}
.qs-beta-bar strong {
  font-weight: 700;
}
.dark .qs-beta-bar {
  border-color: rgba(245, 158, 11, 0.28);
  background: rgba(245, 158, 11, 0.08);
  color: #fcd34d;
}

/* ── 搜索模式切换 ───────────────────────────────────── */
.qs-mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 9999px;
  background: #f3f4f6;
}
.dark .qs-mode-switch {
  background: #1f2937;
}
.qs-mode-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 14px;
  border: none;
  border-radius: 9999px;
  background: transparent;
  color: #6b7280;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}
.qs-mode-btn:hover {
  color: #16a34a;
}
.qs-mode-btn--on {
  background: #fff;
  color: #16a34a;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}
.dark .qs-mode-btn {
  color: #9ca3af;
}
.dark .qs-mode-btn--on {
  background: #0f172a;
  color: #4ade80;
}

/* ── 歌单网格 ───────────────────────────────────────── */
.qs-pl-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 18px 16px;
}
@media (max-width: 1200px) {
  .qs-pl-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 900px) {
  .qs-pl-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .qs-pl-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 12px;
  }
}

/* ── 简约首页（Google 风格入口页） ─────────────────── */
.qs-landing {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - 64px);
  padding: 12px 20px 48px;
  box-sizing: border-box;
}
.qs-landing-top {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.qs-landing-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 660px;
  margin: 0 auto;
  padding: 9vh 0 4vh;
}
.qs-wordmark {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0 2px;
  margin: 0 0 8px;
  font-size: clamp(42px, 6.4vw, 68px);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.15;
  color: #000;
  user-select: none;
}
.dark .qs-wordmark {
  color: #fff;
}
.qs-wm-1,
.qs-wm-2,
.qs-wm-3,
.qs-wm-4 {
  color: inherit;
}
.qs-wm-beta {
  margin-left: 14px;
  height: 24px;
  padding: 0 10px;
  font-size: 11px;
  letter-spacing: 0.02em;
  align-self: center;
}

.qs-landing-search {
  width: 100%;
  height: 58px;
  margin-top: 30px;
  padding: 0 8px 0 20px;
  border-radius: 9999px;
  border: 1px solid #dfe1e5;
  background: #fff;
  box-shadow: 0 1px 6px rgba(32, 33, 36, 0.08);
  gap: 10px;
}
.qs-landing-search:focus-within {
  border-color: #dfe1e5;
  background: #fff;
  box-shadow: 0 1px 10px rgba(32, 33, 36, 0.16);
}
.dark .qs-landing-search {
  border-color: #374151;
  background: #111827;
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.5);
}
.dark .qs-landing-search:focus-within {
  border-color: #374151;
  background: #111827;
  box-shadow: 0 1px 14px rgba(0, 0, 0, 0.6);
}
.qs-landing-search .qs-search-input {
  font-size: 16px;
}
.qs-landing-search .qs-search-btn {
  height: 44px;
  padding: 0 24px;
  border-radius: 9999px;
  font-size: 14px;
}
.qs-landing-modes {
  margin-top: 16px;
}

.qs-entries {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  width: 100%;
  max-width: 520px;
  margin-top: 34px;
}
.qs-entry {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid transparent;
  border-radius: 20px;
  background: #f1f3f4;
  cursor: pointer;
  transition:
    background 0.2s,
    transform 0.15s,
    box-shadow 0.2s;
}
.qs-entry:hover {
  background: #e8eaed;
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.06);
}
.qs-entry:active {
  transform: scale(0.985);
}
.dark .qs-entry {
  background: #1f2937;
}
.dark .qs-entry:hover {
  background: #273244;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
}
.qs-entry-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 9999px;
  font-size: 19px;
  flex-shrink: 0;
}
.qs-entry-icon--green {
  background: #dcfce7;
  color: #16a34a;
}
.qs-entry-icon--amber {
  background: #fef3c7;
  color: #d97706;
}
.dark .qs-entry-icon--green {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
}
.dark .qs-entry-icon--amber {
  background: rgba(245, 158, 11, 0.16);
  color: #fbbf24;
}
.qs-entry-title {
  display: block;
  font-size: 14px;
  font-weight: 700;
  color: #202124;
  line-height: 1.4;
}
.dark .qs-entry-title {
  color: #f3f4f6;
}
.qs-entry-desc {
  display: block;
  margin-top: 1px;
  font-size: 12px;
  color: #5f6368;
  line-height: 1.4;
}
.dark .qs-entry-desc {
  color: #9ca3af;
}

/* ── 最近搜索 ────────────────────────────────────────── */
.qs-recent {
  width: 100%;
  max-width: 520px;
  margin-top: 22px;
}
.qs-recent-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
  color: #5f6368;
}
.qs-recent-head span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 600;
}
.qs-recent-head i {
  font-size: 14px;
}
.qs-recent-clear {
  padding: 2px 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #9ca3af;
  font-size: 12px;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}
.qs-recent-clear:hover {
  background: #f0fdf4;
  color: #16a34a;
}
.qs-recent-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.qs-recent-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 6px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 9999px;
  background: #fff;
  color: #3c4043;
  font-size: 12.5px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}
.qs-recent-chip span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.qs-recent-chip i {
  flex-shrink: 0;
  font-size: 13px;
  color: #9ca3af;
}
.qs-recent-chip:hover {
  border-color: #22c55e;
  background: #f0fdf4;
  color: #16a34a;
}
.qs-recent-chip:hover i {
  color: #16a34a;
}
.dark .qs-recent-head {
  color: #9ca3af;
}
.dark .qs-recent-clear:hover {
  background: rgba(34, 197, 94, 0.12);
  color: #4ade80;
}
.dark .qs-recent-chip {
  border-color: #374151;
  background: #111827;
  color: #d1d5db;
}
.dark .qs-recent-chip:hover {
  border-color: #22c55e;
  background: rgba(34, 197, 94, 0.12);
  color: #4ade80;
}
.dark .qs-recent-chip:hover i {
  color: #4ade80;
}

@media (max-width: 560px) {
  .qs-entries {
    grid-template-columns: 1fr;
    max-width: 360px;
    margin-top: 28px;
  }
  .qs-landing-hero {
    padding: 5vh 0 3vh;
  }
  .qs-wm-beta {
    margin-left: 8px;
  }
}
</style>
