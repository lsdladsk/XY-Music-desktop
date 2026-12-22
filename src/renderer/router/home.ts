const layoutRouter = [
  {
    path: '/',
    name: 'home',
    meta: {
      title: 'comp.home',
      icon: 'icon-Home',
      keepAlive: true,
      isMobile: true
    },
    component: () => import('@/views/home/index.vue')
  },
  {
    path: '/list',
    name: 'list',
    meta: {
      title: 'comp.list',
      icon: 'icon-Paper',
      keepAlive: true,
      isMobile: true
    },
    component: () => import('@/views/list/index.vue')
  },
  {
    path: '/album',
    name: 'album',
    meta: {
      title: 'comp.newAlbum.title',
      icon: 'ri-album-fill',
      keepAlive: true,
      isMobile: true
    },
    component: () => import('@/views/album/index.vue')
  },
  {
    path: '/guess',
    name: 'guess',
    meta: {
      title: 'comp.guessYouLike.title',
      icon: 'ri-sparkling-fill',
      isMobile: true
    },
    component: () => import('@/views/guess/index.vue')
  },
  {
    path: '/toplist',
    name: 'toplist',
    meta: {
      title: 'comp.toplist',
      icon: 'ri-bar-chart-grouped-fill',
      keepAlive: true,
      isMobile: true
    },
    component: () => import('@/views/toplist/index.vue')
  },
  {
    path: '/mv',
    name: 'mv',
    meta: {
      title: 'comp.mv',
      icon: 'icon-recordfill',
      keepAlive: true,
      isMobile: false,
      back: true,
      hideInSidebar: true
    },
    component: () => import('@/views/mv/index.vue')
  },
  {
    path: '/history',
    name: 'history',
    component: () => import('@/views/historyAndFavorite/index.vue'),
    meta: {
      title: 'comp.history',
      icon: 'icon-a-TicketStar',
      keepAlive: true,
      isMobile: true
    }
  },
  {
    path: '/local-music',
    name: 'localMusic',
    meta: {
      title: 'comp.localMusic',
      icon: 'ri-folder-music-fill',
      keepAlive: true,
      isMobile: false,
      electronOnly: true,
      hideInSidebar: true
    },
    component: () => import('@/views/local-music/index.vue')
  },
  {
    path: '/user',
    name: 'user',
    meta: {
      title: 'comp.user',
      icon: 'icon-Profile',
      keepAlive: true,
      noScroll: true,
      isMobile: true
    },
    component: () => import('@/views/user/index.vue')
  },
  {
    path: '/set',
    name: 'set',
    meta: {
      title: 'comp.settings',
      icon: 'ri-settings-3-fill',
      keepAlive: true,
      noScroll: true,
      back: true
    },
    component: () => import('@/views/set/index.vue')
  },
  {
    // 汽水音乐试听接入（实验分支 feature/qishui-search-trial）：独立页面，侧边栏隐藏
    // back: true → 顶部导航栏不显示 tabs，改为左上角返回按钮（与 MV/设置页一致）
    path: '/qishui',
    name: 'qishui',
    meta: {
      title: '汽水搜索',
      icon: 'ri-music-2-fill',
      keepAlive: true,
      isMobile: true,
      hideInSidebar: true,
      back: true
    },
    component: () => import('@/views/qishui/index.vue')
  },
  {
    // 汽水音乐本机收藏 / 喜欢列表页（数据仅存本机 localStorage）
    path: '/qishui/library',
    name: 'qishui-library',
    meta: {
      title: '汽水收藏',
      icon: 'ri-heart-3-fill',
      keepAlive: true,
      isMobile: true,
      hideInSidebar: true,
      back: true
    },
    component: () => import('@/views/qishui/library.vue')
  }
];
export default layoutRouter;
