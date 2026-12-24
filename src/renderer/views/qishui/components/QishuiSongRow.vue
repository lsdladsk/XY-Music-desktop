<template>
  <div
    class="qs-row group"
    :class="{ 'qs-row--active': active, 'qs-row--playing': playing }"
    @click="emit('play')"
    @contextmenu.prevent="openMenu"
  >
    <div class="qs-index">
      <span v-if="playing" class="qs-bars"><i /><i /><i /></span>
      <template v-else>{{ pad(index + 1) }}</template>
    </div>

    <div class="qs-cover">
      <img
        v-if="row.coverUrl"
        :src="row.coverUrl"
        :alt="row.name"
        loading="lazy"
        @error="onCoverError"
      />
      <i v-else class="ri-music-2-fill text-neutral-400" />
    </div>

    <div class="min-w-0 flex-1">
      <div class="flex min-w-0 items-center gap-2">
        <span class="qs-title">{{ row.name }}</span>
        <span v-if="row.audio?.ok && row.audio.isPreview" class="qs-badge qs-badge--preview">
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
      <div class="qs-artist">
        <template v-if="row.artists.length">
          <template
            v-for="(artist, artistIndex) in row.artists"
            :key="artist.id || `${artist.name}-${artistIndex}`"
          >
            <span v-if="artistIndex > 0" class="qs-artist-sep"> / </span>
            <span
              v-if="isArtistLink(artist.id)"
              class="qs-artist-link"
              title="查看歌手"
              @click.stop="emit('artist', artist)"
              >{{ artist.name }}</span
            >
            <span v-else>{{ artist.name }}</span>
          </template>
        </template>
        <template v-else>未知歌手</template>
      </div>
    </div>

    <div class="qs-duration">{{ formatDuration(row.durationMs) }}</div>

    <!-- 操作胶囊：直接沿用网易云 StandardSongItem #operating 的 DOM 结构与样式参数 -->
    <div
      class="song-item-operating flex items-center rounded-full ml-4 border dark:border-gray-700 border-gray-200 bg-light dark:bg-black"
      @click.stop
    >
      <div
        class="song-item-operating-like mr-2 cursor-pointer ml-4 transition-all"
        :title="favorite ? '取消收藏' : '收藏'"
        @click="emit('toggle-favorite')"
      >
        <!-- 已收藏：默认实心红心，鼠标移上去时画出裂痕变成「碎心」，暗示点击即取消收藏 -->
        <span v-if="favorite" class="qs-heart-wrap">
          <svg class="qs-heart" viewBox="0 0 24 24" aria-hidden="true">
            <path
              class="qs-heart-body"
              d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
            />
            <path class="qs-heart-crack" d="M12.9 3.6 L9.2 9.6 L14.9 11.5 L10.7 20.6" />
          </svg>
        </span>
        <i
          v-else
          class="iconfont icon-likefill text-xl transition text-gray-500 dark:text-gray-400 hover:text-red-500"
        />
      </div>
      <div
        class="song-item-operating-next mr-2 cursor-pointer transition-all"
        title="下一首播放"
        @click="emit('play-next')"
      >
        <i
          class="iconfont ri-skip-forward-fill text-xl transition text-gray-500 dark:text-gray-400 hover:text-green-500"
        />
      </div>
      <div
        class="song-item-operating-play cursor-pointer rounded-full w-10 h-10 flex justify-center items-center transition border dark:border-gray-700 border-gray-200 text-gray-900 dark:text-white bg-gray-300 dark:bg-gray-800"
        :class="{ 'qs-play-on': playing }"
        :title="playing ? '暂停' : '播放'"
        @click="emit('play')"
      >
        <n-spin v-if="loading" :size="16" />
        <i v-else class="iconfont text-xl" :class="playing ? 'icon-stop' : 'icon-playfill'" />
      </div>
    </div>

    <!-- 右键菜单：只列汽水接口能支持的动作 -->
    <n-dropdown
      :show="showMenu"
      :x="menuX"
      :y="menuY"
      :options="menuOptions"
      :z-index="99999999"
      placement="bottom-start"
      @update:show="showMenu = $event"
      @clickoutside="showMenu = false"
      @select="onMenuSelect"
    />
  </div>
</template>

<script lang="ts" setup>
import type { MenuOption } from 'naive-ui';
import { NDropdown, NSpin } from 'naive-ui';
import { computed, h, ref } from 'vue';

import type { QishuiRow } from '@/api/qishui';
import { secondToMinute } from '@/utils';

const props = defineProps<{
  row: QishuiRow;
  index: number;
  /** 是否为当前播放曲目 */
  active: boolean;
  /** 当前曲目是否正在播放 */
  playing: boolean;
  /** 正在解析音频地址 */
  loading: boolean;
  /** 是否已收藏（心形） */
  favorite: boolean;
  /** 是否已喜欢（大拇指） */
  liked: boolean;
}>();

const emit = defineEmits<{
  (e: 'play'): void;
  (e: 'play-next'): void;
  (e: 'toggle-favorite'): void;
  (e: 'toggle-like'): void;
  (e: 'download'): void;
  (e: 'detail'): void;
  (e: 'artist', artist: { id: string; name: string }): void;
}>();

const pad = (n: number) => String(n).padStart(2, '0');
const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));
const artistText = computed(
  () => props.row.artists.map((artist) => artist.name).join(' / ') || '未知歌手'
);
// 汽水歌手 ID 为数字串，能跳到歌手页；否则仅展示文本
const isArtistLink = (id: string) => /^\d{5,30}$/.test(String(id ?? ''));

const onCoverError = (event: Event) => {
  const target = event.target as HTMLImageElement;
  target.style.visibility = 'hidden';
};

// ==================== 右键菜单 ====================

const showMenu = ref(false);
const menuX = ref(0);
const menuY = ref(0);

const openMenu = (event: MouseEvent) => {
  menuX.value = event.clientX;
  menuY.value = event.clientY;
  showMenu.value = true;
};

const renderPreview = () =>
  h('div', { class: 'flex items-center gap-3 px-1 py-1 dark:text-white' }, [
    props.row.coverUrl
      ? h('img', {
          src: props.row.coverUrl,
          alt: '',
          class: 'h-10 w-10 flex-shrink-0 rounded-lg object-cover'
        })
      : h('div', {
          class:
            'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-neutral-100 dark:bg-neutral-800'
        }),
    h('div', { class: 'min-w-0 flex-1' }, [
      h(
        'div',
        {
          class: 'truncate text-sm font-medium',
          style: 'max-width: 170px;'
        },
        props.row.name
      ),
      h(
        'div',
        {
          class: 'mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400',
          style: 'max-width: 170px;'
        },
        artistText.value
      )
    ])
  ]);

const menuOptions = computed<MenuOption[]>(() => [
  {
    key: 'header',
    type: 'render',
    render: renderPreview
  },
  {
    key: 'd1',
    type: 'divider'
  },
  {
    label: '播放',
    key: 'play',
    icon: () => h('i', { class: 'ri-play-circle-line' })
  },
  {
    label: '下一首播放',
    key: 'playNext',
    icon: () => h('i', { class: 'ri-play-list-2-line' })
  },
  {
    label: props.liked ? '取消喜欢' : '喜欢',
    key: 'like',
    icon: () =>
      h('i', {
        class: props.liked ? 'ri-thumb-up-fill text-green-500' : 'ri-thumb-up-line'
      })
  },
  {
    label: '歌曲详情',
    key: 'detail',
    icon: () => h('i', { class: 'ri-information-line' })
  },
  {
    key: 'd2',
    type: 'divider'
  },
  {
    label: '下载歌曲',
    key: 'download',
    icon: () => h('i', { class: 'ri-download-line' })
  }
]);

const onMenuSelect = (key: string | number) => {
  showMenu.value = false;
  switch (key) {
    case 'play':
      emit('play');
      break;
    case 'playNext':
      emit('play-next');
      break;
    case 'favorite':
      emit('toggle-favorite');
      break;
    case 'like':
      emit('toggle-like');
      break;
    case 'detail':
      emit('detail');
      break;
    case 'download':
      emit('download');
      break;
    default:
      break;
  }
};
</script>

<style scoped>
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
  width: 48px;
  height: 48px;
  border-radius: 12px;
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
  font-size: 15px;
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
.qs-artist-link {
  cursor: pointer;
  transition: color 0.15s;
}
.qs-artist-link:hover {
  color: #16a34a;
  text-decoration: underline;
}
.dark .qs-artist-link:hover {
  color: #4ade80;
}

/* ── Badges ─────────────────────────────────────────── */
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

/* ── 操作胶囊：数值逐条对照 StandardSongItem.vue 的 #operating 样式（同一套 iconfont、20px 图标、w-10 h-10 圆键、ml-4/mr-2 间距） ── */
.song-item-operating {
  flex-shrink: 0;
  border-color: #e5e7eb;
  background: #fff;
}
.dark .song-item-operating {
  border-color: #374151;
  background: #000;
}
.song-item-operating .iconfont {
  font-size: 20px;
  line-height: 1;
}
.song-item-operating .icon-likefill {
  font-size: 20px;
  color: #6b7280;
  transition: color 0.15s;
}
.song-item-operating .icon-likefill:hover {
  color: #ef4444;
}
.dark .song-item-operating .icon-likefill {
  color: #9ca3af;
}
.dark .song-item-operating .icon-likefill:hover {
  color: #ef4444;
}
.song-item-operating .like-active,
.dark .song-item-operating .like-active {
  color: #ef4444;
}

/* ── 悬停碎心（取消收藏提示） ───────────────────────── */
.qs-heart-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
}
.qs-heart {
  width: 20px;
  height: 20px;
  overflow: visible;
  --qs-heart-crack-color: #f9fafb;
}
.dark .qs-heart {
  --qs-heart-crack-color: #141414;
}
.qs-heart-body {
  fill: #ef4444;
  transform-origin: 12px 12px;
  transition: fill 0.18s;
}
.qs-heart-crack {
  fill: none;
  stroke: var(--qs-heart-crack-color);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 28;
  stroke-dashoffset: 28;
  transition: stroke-dashoffset 0.22s ease-out;
}
.song-item-operating-like:hover .qs-heart-body {
  fill: #f43f5e;
  animation: qs-heart-break 0.28s ease-out forwards;
}
.song-item-operating-like:hover .qs-heart-crack {
  stroke-dashoffset: 0;
}
@keyframes qs-heart-break {
  0% {
    transform: scale(1);
  }
  45% {
    transform: scale(1.16) rotate(-5deg);
  }
  100% {
    transform: scale(1.06);
  }
}
.song-item-operating-next .iconfont {
  color: #6b7280;
  transition: color 0.15s;
}
.song-item-operating-next .iconfont:hover {
  color: #22c55e;
}
.dark .song-item-operating-next .iconfont {
  color: #9ca3af;
}
.dark .song-item-operating-next .iconfont:hover {
  color: #22c55e;
}
.song-item-operating-play {
  border-color: #e5e7eb;
  background: #d1d5db;
  color: #111827;
  transition:
    background 0.15s,
    color 0.15s,
    border-color 0.15s;
}
.dark .song-item-operating-play {
  border-color: #374151;
  background: #1f2937;
  color: #fff;
}
.song-item-operating-play:hover,
.song-item-operating-play.qs-play-on {
  background: #22c55e;
  border-color: #22c55e;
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

@media (max-width: 640px) {
  .qs-duration {
    display: none;
  }
  .qs-row {
    gap: 10px;
    padding: 10px 12px;
  }
  .song-item-operating {
    margin-left: 0;
  }
  .song-item-operating-like {
    margin-left: 10px;
  }
}
</style>
