import request from '@/utils/request';

/**
 * 获取相似歌曲（匿名可用）
 * 返回的是旧版字段结构：artists / album / duration
 */
export const getSimilarSongs = (id: number | string, limit: number = 15) => {
  return request.get<any>('/simi/song', {
    params: { id, limit }
  });
};

/**
 * 获取歌手热门歌曲（匿名可用）
 */
export const getArtistTopSongs = (id: number | string) => {
  return request.get<any>('/artist/top/song', {
    params: { id }
  });
};
