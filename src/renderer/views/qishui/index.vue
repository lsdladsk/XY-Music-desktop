<template>
  <div class="qishui-page h-full w-full bg-white dark:bg-black transition-colors duration-500">
    <n-scrollbar class="h-full">
      <div class="qishui-content pb-32">
        <!-- Header -->
        <section class="page-padding-x pt-8 pb-5">
          <div class="flex items-center gap-2 mb-2">
            <span class="exp-badge"><i class="ri-flask-line" /> 实验功能</span>
            <span class="source-badge"><i class="ri-music-2-fill" /> 汽水音乐</span>
          </div>
          <h1
            class="text-3xl md:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white mb-1"
          >
            汽水搜索
          </h1>
          <p class="text-neutral-500 dark:text-neutral-400">
            在网易云之外多搜一个曲库，点播放走现有播放器；VIP 原唱只提供试听片段，会如实标出来。
          </p>

          <!-- Search box -->
          <div class="qs-search mt-6">
            <i class="ri-search-line qs-search-icon" />
            <input
              v-model="keyword"
              class="qs-search-input"
              type="text"
              placeholder="搜索歌曲、歌手，例如：晴天"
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
            <span class="text-xs text-neutral-400">试试：</span>
            <button
              v-for="word in quickWords"
              :key="word"
              class="quick-chip"
              @click="searchWith(word)"
            >
              {{ word }}
            </button>
          </div>
        </section>

        <section class="page-padding-x">
          <!-- Initial state -->
          <div v-if="!submittedKeyword" class="qs-intro">
            <div class="intro-card">
              <div class="intro-icon intro-icon--green"><i class="ri-search-eye-line" /></div>
              <h3 class="intro-title">搜汽水曲库</h3>
              <p class="intro-desc">
                输入歌名或歌手，结果全部来自汽水音乐；独立页面，不影响现有网易云搜索结果。
              </p>
            </div>
            <div class="intro-card">
              <div class="intro-icon intro-icon--blue"><i class="ri-play-circle-line" /></div>
              <h3 class="intro-title">点歌直接播</h3>
              <p class="intro-desc">
                点任意一行即可播放，复用底部播放器、进度条与音量；「下一首」同样可用。
              </p>
            </div>
            <div class="intro-card">
              <div class="intro-icon intro-icon--amber"><i class="ri-information-line" /></div>
              <h3 class="intro-title">试听如实标注</h3>
              <p class="intro-desc">
                非 VIP / UGC 曲目返回完整音频；VIP 原唱只给 30 或 60 秒试听，会打上「试听」标记。
              </p>
            </div>
          </div>

          <!-- Result toolbar -->
          <div
            v-else-if="!loading && !errorMsg && tracks.length"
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
            <button class="play-all-btn" :disabled="playingAllLoading" @click="handlePlayAll">
              <n-spin v-if="playingAllLoading" :size="14" />
              <i v-else class="ri-play-circle-line text-lg" />
              <span>{{ playingAllLoading ? '准备播放列表' : '播放全部' }}</span>
            </button>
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
          <div v-else-if="submittedKeyword && !tracks.length" class="qs-state">
            <i class="ri-search-line text-5xl opacity-20" />
            <p class="text-neutral-600 dark:text-neutral-300">
              没有搜到「{{ submittedKeyword }}」相关的歌曲
            </p>
            <p class="text-xs text-neutral-400">换个关键词试试，比如改搜歌手名或翻唱版本</p>
          </div>

          <!-- Result list -->
          <template v-else-if="tracks.length">
            <div class="qs-list">
              <div
                v-for="(row, index) in tracks"
                :key="row.id"
                class="qs-row group"
                :class="{
                  'qs-row--active': isCurrentSong(row),
                  'qs-row--playing': isCurrentSong(row) && playerStore.isPlay
                }"
                @click="handlePlay(row)"
              >
                <div class="qs-index">
                  <span v-if="isCurrentSong(row) && playerStore.isPlay" class="qs-bars">
                    <i /><i /><i />
                  </span>
                  <template v-else>{{ pad(index + 1) }}</template>
                </div>

                <div class="qs-cover">
                  <img
                    v-if="row.coverUrl"
                    :src="row.coverUrl"
                    :alt="row.name"
                    loading="lazy"
                    @error="onCoverError($event)"
                  />
                  <i v-else class="ri-music-2-fill text-neutral-400" />
                </div>

                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="qs-title">{{ row.name }}</span>
                    <span
                      v-if="row.audio?.ok && row.audio.isPreview"
                      class="qs-badge qs-badge--preview"
                    >
                      <i class="ri-headphone-line" />
                      试听 {{ formatDuration(row.audio.previewDurationMs || 0) }}
                    </span>
                    <span v-else-if="row.audio?.ok" class="qs-badge qs-badge--full">
                      <i class="ri-check-line" />
                      完整
                    </span>
                    <span v-else-if="row.audio && !row.audio.ok" class="qs-badge qs-badge--error">
                      不可播
                    </span>
                  </div>
                  <div class="qs-artist">{{ artistText(row) }}</div>
                </div>

                <div class="qs-duration">{{ formatDuration(row.durationMs) }}</div>

                <button
                  class="qs-play-btn"
                  :class="{
                    'qs-play-btn--on': isCurrentSong(row) && playerStore.isPlay,
                    'qs-play-btn--current': isCurrentSong(row) && !playerStore.isPlay
                  }"
                  :title="isCurrentSong(row) && playerStore.isPlay ? '暂停' : '播放'"
                  @click.stop="handlePlay(row)"
                >
                  <n-spin v-if="loadingId === row.id" :size="14" />
                  <i
                    v-else
                    :class="
                      isCurrentSong(row) && playerStore.isPlay ? 'ri-pause-fill' : 'ri-play-fill'
                    "
                  />
                </button>
              </div>
            </div>

            <div v-if="hasMore" class="qs-more">
              <button class="qs-more-btn" :disabled="loadingMore" @click="loadMore()">
                <n-spin v-if="loadingMore" :size="14" />
                <i v-else class="ri-arrow-down-s-line" />
                <span>{{ loadingMore ? '加载中' : '加载更多' }}</span>
              </button>
            </div>

            <p class="qs-footnote">
              搜索来自汽水音乐匿名接口；标记「试听」的 VIP
              曲目只有试听片段。本页只做搜索与播放，不提供下载、收藏写入与歌词。
            </p>
          </template>
        </section>
      </div>
    </n-scrollbar>
    <play-bottom />
  </div>
</template>

<script lang="ts" setup>
import { createDiscreteApi } from 'naive-ui';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { buildQishuiSong, fetchQishuiAudio, searchQishui } from '@/api/qishui';
import PlayBottom from '@/components/common/PlayBottom.vue';
import { usePlayerStore } from '@/store/modules/player';
import { usePlaylistStore } from '@/store/modules/playlist';
import { secondToMinute } from '@/utils';

import type { QishuiTrialAudioResponse, QishuiTrialTrack } from '../../../shared/qishuiTrial';

defineOptions({
  name: 'Qishui'
});

interface QishuiRow extends QishuiTrialTrack {
  audio?: QishuiTrialAudioResponse;
}

const { message } = createDiscreteApi(['message']);

const route = useRoute();
const playerStore = usePlayerStore();
const playlistStore = usePlaylistStore();

const quickWords = ['晴天', '陈粒', '毛不易', '起风了'];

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

// 竞态守卫：只接受最后一次搜索的结果
let searchSeq = 0;

const pad = (n: number) => String(n).padStart(2, '0');
const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));
const artistText = (row: QishuiTrialTrack) =>
  row.artists.map((artist) => artist.name).join(' / ') || '未知歌手';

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
  const seq = ++searchSeq;
  keyword.value = value;
  submittedKeyword.value = value;
  loading.value = true;
  errorMsg.value = '';
  tracks.value = [];
  hasMore.value = false;
  nextCursor.value = '';
  loadingMore.value = false;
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

const searchWith = (word: string) => {
  keyword.value = word;
  void handleSearch(word);
};

const clearKeyword = () => {
  keyword.value = '';
  submittedKeyword.value = '';
  tracks.value = [];
  errorMsg.value = '';
  hasMore.value = false;
  nextCursor.value = '';
  loadingMore.value = false;
  searchSeq++;
  loading.value = false;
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
    // 只把已有直链的曲目放进播放列表，避免「下一首」落到没有地址的条目上
    const context = tracks.value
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
  if (!tracks.value.length || playingAllLoading.value) return;
  playingAllLoading.value = true;
  try {
    const snapshot = [...tracks.value];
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

const onCoverError = (event: Event) => {
  const target = event.target as HTMLImageElement;
  target.style.visibility = 'hidden';
};

onMounted(() => {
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

/* ── Badges ─────────────────────────────────────────── */
.exp-badge,
.source-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 9px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.6;
}
.exp-badge {
  background: #fef3c7;
  color: #b45309;
}
.dark .exp-badge {
  background: rgba(245, 158, 11, 0.14);
  color: #fbbf24;
}
.source-badge {
  background: #dcfce7;
  color: #15803d;
}
.dark .source-badge {
  background: rgba(34, 197, 94, 0.14);
  color: #4ade80;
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
.qs-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
  cursor: pointer;
  transition: background 0.15s;
  animation: qs-fade-in 0.35s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}
.qs-row + .qs-row {
  border-top: 1px solid #f3f4f6;
}
.dark .qs-row + .qs-row {
  border-top-color: #1f2937;
}
.qs-row:hover {
  background: #f9fafb;
}
.dark .qs-row:hover {
  background: rgba(255, 255, 255, 0.04);
}
.qs-row--active {
  background: rgba(34, 197, 94, 0.06);
}
.qs-row--active:hover {
  background: rgba(34, 197, 94, 0.09);
}
.dark .qs-row--active,
.dark .qs-row--active:hover {
  background: rgba(34, 197, 94, 0.09);
}
.qs-row--skeleton {
  cursor: default;
  animation: none;
}
.qs-row--skeleton:hover {
  background: transparent;
}

@keyframes qs-fade-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.qs-index {
  width: 24px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #9ca3af;
}
.qs-cover {
  width: 46px;
  height: 46px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}
.dark .qs-cover {
  background: #1f2937;
}
.qs-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.qs-title {
  font-size: 14px;
  font-weight: 600;
  color: #111827;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dark .qs-title {
  color: #f3f4f6;
}
.qs-row--active .qs-title {
  color: #16a34a;
}
.dark .qs-row--active .qs-title {
  color: #4ade80;
}
.qs-artist {
  margin-top: 2px;
  font-size: 12px;
  color: #6b7280;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dark .qs-artist {
  color: #9ca3af;
}

/* ── Row badges ─────────────────────────────────────── */
.qs-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.7;
  white-space: nowrap;
  flex-shrink: 0;
}
.qs-badge--preview {
  background: #fef3c7;
  color: #b45309;
}
.dark .qs-badge--preview {
  background: rgba(245, 158, 11, 0.16);
  color: #fbbf24;
}
.qs-badge--full {
  background: #dcfce7;
  color: #15803d;
}
.dark .qs-badge--full {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
}
.qs-badge--error {
  background: #f3f4f6;
  color: #9ca3af;
}
.dark .qs-badge--error {
  background: #1f2937;
  color: #9ca3af;
}

.qs-duration {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #9ca3af;
  flex-shrink: 0;
}
@media (max-width: 640px) {
  .qs-duration {
    display: none;
  }
  .qs-row {
    gap: 10px;
    padding: 10px 12px;
  }
}

.qs-play-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #4b5563;
  font-size: 16px;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s,
    transform 0.1s;
}
.dark .qs-play-btn {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}
.qs-row:hover .qs-play-btn {
  border-color: #22c55e;
  color: #16a34a;
}
.qs-play-btn:active {
  transform: scale(0.92);
}
.qs-play-btn--current {
  border-color: #22c55e;
  color: #16a34a;
}
.dark .qs-play-btn--current {
  border-color: #22c55e;
  color: #4ade80;
}
.qs-play-btn--on {
  border-color: transparent;
  background: #22c55e;
  color: #fff;
}
.qs-row:hover .qs-play-btn--on {
  border-color: transparent;
  background: #16a34a;
  color: #fff;
}
.dark .qs-play-btn--on {
  border-color: transparent;
  background: #22c55e;
  color: #fff;
}

/* ── Playing bars ───────────────────────────────────── */
.qs-bars {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  height: 12px;
}
.qs-bars i {
  display: block;
  width: 2px;
  height: 4px;
  border-radius: 1px;
  background: #22c55e;
  animation: qs-bounce 0.9s ease-in-out infinite;
}
.qs-bars i:nth-child(1) {
  animation-delay: 0s;
}
.qs-bars i:nth-child(2) {
  animation-delay: 0.18s;
}
.qs-bars i:nth-child(3) {
  animation-delay: 0.36s;
}
@keyframes qs-bounce {
  0%,
  100% {
    height: 4px;
  }
  50% {
    height: 12px;
  }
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

.qs-footnote {
  margin-top: 14px;
  font-size: 12px;
  line-height: 1.7;
  color: #9ca3af;
}
</style>
