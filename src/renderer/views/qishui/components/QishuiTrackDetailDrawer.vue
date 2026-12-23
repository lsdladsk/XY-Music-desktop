<template>
  <n-drawer :show="show" :width="460" placement="right" @update:show="emit('update:show', $event)">
    <n-drawer-content class="!p-0">
      <template #header>
        <div class="flex items-center gap-2">
          <h2 class="text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
            歌曲详情
          </h2>
          <span class="qs-d-tag">汽水 · 匿名数据</span>
        </div>
      </template>

      <n-scrollbar class="h-full">
        <div class="flex flex-col gap-6 px-5 py-4">
          <!-- Loading -->
          <template v-if="loading">
            <div class="flex gap-4">
              <div class="skeleton-shimmer h-20 w-20 flex-shrink-0 rounded-2xl" />
              <div class="flex-1 space-y-2 pt-1">
                <div class="skeleton-shimmer h-4 w-2/3 rounded-md" />
                <div class="skeleton-shimmer h-3 w-1/2 rounded-md" />
                <div class="skeleton-shimmer h-3 w-1/3 rounded-md" />
              </div>
            </div>
            <div class="space-y-2">
              <div
                v-for="i in 5"
                :key="i"
                class="skeleton-shimmer h-3 rounded-md"
                :style="{ width: `${90 - i * 8}%` }"
              />
            </div>
          </template>

          <!-- Error -->
          <div v-else-if="errorMsg" class="qs-d-state">
            <i class="ri-error-warning-line text-4xl opacity-40" />
            <p class="text-sm text-neutral-600 dark:text-neutral-300">{{ errorMsg }}</p>
            <button class="qs-d-retry" @click="loadDetail()">
              <i class="ri-refresh-line" /> 重试
            </button>
          </div>

          <template v-else-if="detail?.ok">
            <!-- 曲目头 -->
            <div class="flex gap-4">
              <div class="qs-d-cover">
                <img
                  v-if="trackCover"
                  :src="trackCover"
                  :alt="trackName"
                  @error="coverFailed = true"
                />
                <i v-else class="ri-music-2-fill" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="qs-d-title">{{ trackName }}</div>
                <div class="qs-d-artists">
                  <template v-if="trackArtists.length">
                    <template
                      v-for="(artist, index) in trackArtists"
                      :key="artist.id || `${artist.name}-${index}`"
                    >
                      <span v-if="index > 0" class="text-neutral-400"> / </span>
                      <span
                        v-if="isArtistLink(artist.id)"
                        class="qs-d-artist-link"
                        @click="goArtist(artist.id)"
                        >{{ artist.name }}</span
                      >
                      <span v-else>{{ artist.name }}</span>
                    </template>
                  </template>
                  <template v-else>未知歌手</template>
                </div>
                <div class="qs-d-meta">
                  <span>{{ formatDuration(trackDurationMs) }}</span>
                  <span
                    v-if="trackAudio?.ok && trackAudio.isPreview"
                    class="qs-d-badge qs-d-badge--preview"
                  >
                    <i class="ri-headphone-line" /> 试听
                    {{ formatDuration(trackAudio.previewDurationMs || 0) }}
                  </span>
                  <span v-else-if="trackAudio?.ok" class="qs-d-badge qs-d-badge--full">
                    <i class="ri-check-line" /> 完整
                  </span>
                  <span
                    v-else-if="trackAudio && !trackAudio.ok"
                    class="qs-d-badge qs-d-badge--muted"
                    >不可播</span
                  >
                </div>
                <div class="mt-3 flex items-center gap-2">
                  <button class="qs-d-play-btn" @click="handlePlayMain">
                    <i class="ri-play-fill" />
                    <span>播放</span>
                  </button>
                  <button class="qs-d-ghost-btn" title="收藏" @click="handleFavoriteMain">
                    <i
                      :class="
                        qishuiFavorites.isFavorite(trackId)
                          ? 'ri-heart-fill text-red-500'
                          : 'ri-heart-3-line'
                      "
                    />
                  </button>
                  <button class="qs-d-ghost-btn" title="喜欢" @click="handleLikeMain">
                    <i
                      :class="
                        qishuiLikes.isLiked(trackId)
                          ? 'ri-thumb-up-fill text-green-500'
                          : 'ri-thumb-up-line'
                      "
                    />
                  </button>
                </div>
              </div>
            </div>

            <!-- 歌词 -->
            <section v-if="lyricLines.length" class="flex flex-col gap-2">
              <div class="qs-d-h3">
                逐字歌词
                <span class="qs-d-hint">全屏播放页会同步高亮</span>
              </div>
              <div class="qs-d-lyrics" :class="{ 'qs-d-lyrics--open': lyricsExpanded }">
                <p v-for="(line, index) in lyricLines" :key="index">{{ line }}</p>
              </div>
              <button
                v-if="lyricLines.length > 8"
                class="qs-d-link-btn"
                @click="lyricsExpanded = !lyricsExpanded"
              >
                {{ lyricsExpanded ? '收起歌词' : `展开全部 ${lyricLines.length} 行` }}
              </button>
            </section>

            <!-- 热评 -->
            <section class="flex flex-col gap-3">
              <div class="qs-d-h3">
                热门评论
                <span class="qs-d-hint">
                  {{
                    detail.comments.length
                      ? `仅接口自带 ${detail.comments.length} 条热评 · 共 ${detail.commentCount} 条`
                      : '暂无评论'
                  }}
                </span>
              </div>
              <div v-if="detail.comments.length" class="flex flex-col gap-3">
                <div v-for="comment in detail.comments" :key="comment.id" class="qs-d-comment">
                  <img
                    v-if="comment.avatarUrl && !brokenAvatars.has(comment.id)"
                    :src="comment.avatarUrl"
                    class="qs-d-comment-avatar"
                    alt=""
                    @error="markAvatarBroken(comment.id)"
                  />
                  <div v-else class="qs-d-comment-avatar qs-d-comment-avatar--fallback">
                    <i class="ri-user-line" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="qs-d-comment-name">{{ comment.nickname || '匿名用户' }}</span>
                      <span class="qs-d-comment-meta">{{ formatDate(comment.createdAt) }}</span>
                    </div>
                    <p class="qs-d-comment-content">{{ comment.content }}</p>
                    <div class="qs-d-comment-meta flex items-center gap-3">
                      <span><i class="ri-thumb-up-line" /> {{ comment.likedCount }}</span>
                      <span v-if="comment.ipLabel">{{ comment.ipLabel }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- 相关歌手歌曲 -->
            <section v-if="detail.artistTracks.length" class="flex flex-col gap-2">
              <div class="qs-d-h3">
                相关歌手歌曲
                <span class="qs-d-hint">{{ detail.artistTracks.length }} 首</span>
              </div>
              <div class="qs-d-list">
                <qishui-song-row
                  v-for="(row, index) in artistRows"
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
                  @detail="showDetail(row)"
                  @artist="(artist) => goArtist(artist.id)"
                />
              </div>
            </section>

            <!-- 榜单歌曲 -->
            <section v-if="detail.chartTracks.length" class="flex flex-col gap-2">
              <div class="qs-d-h3">
                榜单歌曲
                <span class="qs-d-hint">{{ detail.chartTracks.length }} 首</span>
              </div>
              <div class="qs-d-list">
                <qishui-song-row
                  v-for="(row, index) in chartRows"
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
                  @detail="showDetail(row)"
                  @artist="(artist) => goArtist(artist.id)"
                />
              </div>
            </section>
          </template>
        </div>
      </n-scrollbar>
    </n-drawer-content>
  </n-drawer>
</template>

<script lang="ts" setup>
import { NDrawer, NDrawerContent, NScrollbar } from 'naive-ui';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import type { QishuiRow } from '@/api/qishui';
import { fetchQishuiTrackDetail } from '@/api/qishui';
import { usePlayerStore } from '@/store/modules/player';
import { useQishuiFavoritesStore } from '@/store/modules/qishuiFavorites';
import { useQishuiLikesStore } from '@/store/modules/qishuiLikes';
import { secondToMinute } from '@/utils';
import { parsePlayerLyrics } from '@/utils/lyricUtils';

import type {
  QishuiTrialAudioResponse,
  QishuiTrialTrack,
  QishuiTrialTrackDetailResponse
} from '../../../../shared/qishuiTrial';
import { useQishuiPlayer } from '../useQishuiPlayer';
import QishuiSongRow from './QishuiSongRow.vue';

const props = defineProps<{
  show: boolean;
  track: QishuiTrialTrack | null;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
}>();

const router = useRouter();
const playerStore = usePlayerStore();
const qishuiFavorites = useQishuiFavoritesStore();
const qishuiLikes = useQishuiLikesStore();

const {
  rows,
  loadingId,
  isCurrentSong,
  ensureAudio,
  setRows,
  handlePlay,
  handlePlayNext,
  handleToggleFavorite,
  handleToggleLike,
  handleDownload
} = useQishuiPlayer();

const loading = ref(false);
const errorMsg = ref('');
const detail = ref<QishuiTrialTrackDetailResponse | null>(null);
const lyricsExpanded = ref(false);
const coverFailed = ref(false);
const brokenAvatars = ref(new Set<string>());
let detailSeq = 0;

// 抽屉内点「歌曲详情」切到另一首时，先用列表行快照占位
const overrideTrack = ref<QishuiTrialTrack | null>(null);
// 当前展示的曲目：接口返回的完整 track > 列表行快照 > 父组件传入的快照
const activeTrack = computed<QishuiTrialTrack | null>(
  () => detail.value?.track ?? overrideTrack.value ?? props.track
);
const trackId = computed(() => String(activeTrack.value?.id ?? ''));
const trackName = computed(() => activeTrack.value?.name || '未知歌曲');
const trackArtists = computed(() => activeTrack.value?.artists ?? []);
const trackDurationMs = computed(() => activeTrack.value?.durationMs ?? 0);
const trackCover = computed(() => (coverFailed.value ? '' : activeTrack.value?.coverUrl || ''));

// 曲目播放/完整-试听标记：抽屉打开时顺带预取音频信息
const trackAudio = ref<QishuiTrialAudioResponse | undefined>();

const lyricLines = computed<string[]>(() => {
  const raw = detail.value?.lyric || '';
  if (!raw) return [];
  const parsed = parsePlayerLyrics(raw);
  return parsed.lrcArray.map((line) => line.text.trim()).filter(Boolean);
});

// 相关歌手歌曲 / 榜单歌曲 合并进同一个播放器上下文，便于「下一首」连续播放
const artistRows = computed<QishuiRow[]>(() =>
  (detail.value?.artistTracks ?? []).map(
    (track) => rows.value.find((row) => row.id === track.id) ?? { ...track }
  )
);
const chartRows = computed<QishuiRow[]>(() =>
  (detail.value?.chartTracks ?? []).map(
    (track) => rows.value.find((row) => row.id === track.id) ?? { ...track }
  )
);

const isArtistLink = (id: string) => /^\d{5,30}$/.test(String(id ?? ''));
const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));
const formatDate = (unixSeconds: number) => {
  if (!unixSeconds) return '';
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const markAvatarBroken = (id: string) => {
  const next = new Set(brokenAvatars.value);
  next.add(id);
  brokenAvatars.value = next;
};

const loadDetail = async (row?: QishuiRow | null) => {
  const target = row ?? props.track;
  const id = String(target?.id ?? '');
  if (!id) return;
  overrideTrack.value = row ?? null;
  const seq = ++detailSeq;
  loading.value = true;
  errorMsg.value = '';
  lyricsExpanded.value = false;
  coverFailed.value = false;
  detail.value = null;
  trackAudio.value = undefined;
  try {
    const res = await fetchQishuiTrackDetail(id);
    if (seq !== detailSeq) return;
    if (!res.ok) {
      errorMsg.value = res.error || '加载歌曲详情失败';
      return;
    }
    detail.value = res;
    setRows([...res.artistTracks, ...res.chartTracks], { prefetch: false });
    trackAudio.value = res.track ? await ensureAudio(res.track.id) : undefined;
  } catch (error) {
    console.error('[Qishui] load track detail failed:', error);
    if (seq === detailSeq) errorMsg.value = '加载歌曲详情失败，请稍后重试';
  } finally {
    if (seq === detailSeq) loading.value = false;
  }
};

const showDetail = (row: QishuiRow) => void loadDetail(row);

watch(
  () => [props.show, props.track?.id] as const,
  ([show]) => {
    if (show) void loadDetail(null);
  },
  { immediate: true }
);

const mainRow = computed<QishuiRow | null>(() => {
  const track = activeTrack.value;
  if (!track) return null;
  return { ...track, audio: trackAudio.value };
});

const handlePlayMain = () => {
  if (mainRow.value) void handlePlay(mainRow.value);
};
const handleFavoriteMain = () => {
  if (mainRow.value) handleToggleFavorite(mainRow.value);
};
const handleLikeMain = () => {
  if (mainRow.value) handleToggleLike(mainRow.value);
};

const goArtist = (artistId: string) => {
  if (!isArtistLink(artistId)) return;
  emit('update:show', false);
  void router.push({ name: 'qishui-artist', params: { id: artistId } });
};
</script>

<style scoped>
.qs-d-tag {
  padding: 2px 8px;
  border-radius: 9999px;
  background: #f0fdf4;
  color: #15803d;
  font-size: 10.5px;
  font-weight: 600;
}
.dark .qs-d-tag {
  background: rgba(34, 197, 94, 0.14);
  color: #4ade80;
}

.qs-d-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 56px 0;
  color: #9ca3af;
}
.qs-d-retry {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 16px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #374151;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.dark .qs-d-retry {
  border-color: #374151;
  background: transparent;
  color: #d1d5db;
}

.qs-d-cover {
  width: 80px;
  height: 80px;
  border-radius: 16px;
  overflow: hidden;
  background: #f3f4f6;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-size: 26px;
  flex-shrink: 0;
}
.dark .qs-d-cover {
  background: #1f2937;
}
.qs-d-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.qs-d-title {
  font-size: 16px;
  font-weight: 700;
  color: #111827;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dark .qs-d-title {
  color: #f9fafb;
}
.qs-d-artists {
  margin-top: 4px;
  font-size: 12.5px;
  color: #6b7280;
}
.dark .qs-d-artists {
  color: #9ca3af;
}
.qs-d-artist-link {
  cursor: pointer;
  transition: color 0.15s;
}
.qs-d-artist-link:hover {
  color: #16a34a;
  text-decoration: underline;
}
.dark .qs-d-artist-link:hover {
  color: #4ade80;
}
.qs-d-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #9ca3af;
}
.qs-d-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 600;
}
.qs-d-badge--preview {
  background: #fef3c7;
  color: #b45309;
}
.dark .qs-d-badge--preview {
  background: rgba(245, 158, 11, 0.16);
  color: #fbbf24;
}
.qs-d-badge--full {
  background: #dcfce7;
  color: #15803d;
}
.dark .qs-d-badge--full {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
}
.qs-d-badge--muted {
  background: #f3f4f6;
  color: #9ca3af;
}
.dark .qs-d-badge--muted {
  background: #1f2937;
}

.qs-d-play-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 14px;
  border: none;
  border-radius: 9999px;
  background: #22c55e;
  color: #fff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
}
.qs-d-play-btn:hover {
  background: #16a34a;
}
.qs-d-ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #6b7280;
  font-size: 15px;
  cursor: pointer;
}
.qs-d-ghost-btn:hover {
  border-color: #22c55e;
  color: #16a34a;
}
.dark .qs-d-ghost-btn {
  border-color: #374151;
  background: transparent;
  color: #9ca3af;
}

.qs-d-h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 700;
  color: #111827;
}
.dark .qs-d-h3 {
  color: #f3f4f6;
}
.qs-d-hint {
  font-size: 11px;
  font-weight: 400;
  color: #9ca3af;
}

.qs-d-lyrics {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 168px;
  overflow: hidden;
  padding: 10px 12px;
  border-radius: 12px;
  background: #fafafa;
  font-size: 12.5px;
  line-height: 1.6;
  color: #4b5563;
  -webkit-mask-image: linear-gradient(to bottom, #000 70%, transparent);
  mask-image: linear-gradient(to bottom, #000 70%, transparent);
}
.qs-d-lyrics--open {
  max-height: none;
  -webkit-mask-image: none;
  mask-image: none;
}
.dark .qs-d-lyrics {
  background: rgba(17, 24, 39, 0.6);
  color: #d1d5db;
}
.qs-d-link-btn {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: #16a34a;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dark .qs-d-link-btn {
  color: #4ade80;
}

.qs-d-comment {
  display: flex;
  gap: 10px;
}
.qs-d-comment-avatar {
  width: 30px;
  height: 30px;
  border-radius: 9999px;
  object-fit: cover;
  flex-shrink: 0;
  background: #f3f4f6;
}
.dark .qs-d-comment-avatar {
  background: #1f2937;
}
.qs-d-comment-avatar--fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-size: 14px;
}
.qs-d-comment-name {
  font-size: 12px;
  font-weight: 600;
  color: #374151;
}
.dark .qs-d-comment-name {
  color: #e5e7eb;
}
.qs-d-comment-meta {
  font-size: 11px;
  color: #9ca3af;
}
.qs-d-comment-content {
  margin: 2px 0 4px;
  font-size: 12.5px;
  line-height: 1.6;
  color: #4b5563;
  word-break: break-word;
}
.dark .qs-d-comment-content {
  color: #d1d5db;
}

.qs-d-list {
  border-radius: 16px;
  border: 1px solid #f3f4f6;
  background: #fff;
  overflow: hidden;
}
.dark .qs-d-list {
  border-color: #1f2937;
  background: #0a0a0a;
}
</style>
