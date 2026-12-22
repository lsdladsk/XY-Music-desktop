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
      <div class="qs-artist">{{ artistText }}</div>
    </div>

    <div class="qs-duration">{{ formatDuration(row.durationMs) }}</div>

    <!-- 操作胶囊：喜欢 / 下一首播放 / 播放暂停（与网易云列表行 StandardSongItem 同款） -->
    <div class="qs-operating" @click.stop>
      <button
        class="qs-op-like"
        :class="{ 'qs-op-like--on': favorite }"
        :title="favorite ? '取消喜欢' : '喜欢'"
        @click="emit('toggle-favorite')"
      >
        <i class="iconfont icon-likefill" />
      </button>
      <button class="qs-op-next" title="下一首播放" @click="emit('play-next')">
        <i class="iconfont ri-skip-forward-fill" />
      </button>
      <button
        class="qs-op-play"
        :class="{ 'qs-op-play--on': playing }"
        :title="playing ? '暂停' : '播放'"
        @click="emit('play')"
      >
        <n-spin v-if="loading" :size="16" />
        <i v-else class="iconfont" :class="playing ? 'icon-stop' : 'icon-playfill'" />
      </button>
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
  /** 是否已喜欢 */
  favorite: boolean;
}>();

const emit = defineEmits<{
  (e: 'play'): void;
  (e: 'play-next'): void;
  (e: 'toggle-favorite'): void;
  (e: 'download'): void;
}>();

const pad = (n: number) => String(n).padStart(2, '0');
const formatDuration = (ms: number) => secondToMinute(Math.max(0, Math.round((ms || 0) / 1000)));
const artistText = computed(
  () => props.row.artists.map((artist) => artist.name).join(' / ') || '未知歌手'
);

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
    label: props.favorite ? '取消喜欢' : '喜欢',
    key: 'favorite',
    icon: () =>
      h('i', {
        class: props.favorite ? 'ri-heart-fill text-red-500' : 'ri-heart-3-line'
      })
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

/* ── 操作胶囊（与网易云列表行 StandardSongItem 同款：白底灰边胶囊 + 实心喜欢/下一首 + 灰圆播放键） ── */
.qs-operating {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  margin-left: 16px;
  border-radius: 9999px;
  border: 1px solid #e5e7eb;
  background: #fff;
}
.dark .qs-operating {
  border-color: #374151;
  background: #000;
}

.qs-operating button {
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  cursor: pointer;
  padding: 0;
}

.qs-op-like {
  margin: 0 8px 0 16px;
  font-size: 20px;
  line-height: 1;
  color: #6b7280;
  transition:
    color 0.15s,
    transform 0.1s;
}
.qs-op-like:hover {
  color: #ef4444;
}
.qs-op-like:active {
  transform: scale(0.88);
}
.qs-op-like--on {
  color: #ef4444;
}
.dark .qs-op-like {
  color: #9ca3af;
}
.dark .qs-op-like:hover,
.dark .qs-op-like--on {
  color: #f87171;
}

.qs-op-next {
  margin-right: 8px;
  font-size: 20px;
  line-height: 1;
  color: #6b7280;
  transition:
    color 0.15s,
    transform 0.1s;
}
.qs-op-next:hover {
  color: #22c55e;
}
.qs-op-next:active {
  transform: scale(0.88);
}
.dark .qs-op-next {
  color: #9ca3af;
}
.dark .qs-op-next:hover {
  color: #4ade80;
}

.qs-op-play,
.qs-operating .qs-op-play {
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  font-size: 18px;
  line-height: 1;
  color: #111827;
  background: #d1d5db;
  border: 1px solid #e5e7eb;
  transition:
    background 0.15s,
    color 0.15s,
    border-color 0.15s,
    transform 0.1s;
}
.dark .qs-operating .qs-op-play {
  color: #f3f4f6;
  background: #1f2937;
  border-color: #374151;
}
.qs-operating .qs-op-play:hover,
.qs-operating .qs-op-play--on,
.qs-operating .qs-op-play--on:hover {
  background: #22c55e;
  border-color: #22c55e;
  color: #fff;
}
.qs-operating .qs-op-play:active {
  transform: scale(0.92);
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
  .qs-operating {
    margin-left: 0;
  }
  .qs-op-like {
    margin-left: 10px;
  }
}
</style>
