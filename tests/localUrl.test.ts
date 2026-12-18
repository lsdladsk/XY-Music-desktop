import { describe, expect, it } from 'vitest';

import { filePathToLocalUrl, localUrlToFilePath, normalizeLocalUrl } from '../src/shared/localUrl';

describe('localUrl', () => {
  it('builds a URL with the file host so Windows drive paths survive URL parsing', () => {
    const url = filePathToLocalUrl('D:\\落雪音源\\下载歌曲\\247 - CAGNET.mp3');

    expect(url.startsWith('local://file/')).toBe(true);
    expect(() => new URL(url)).not.toThrow();
    expect(new URL(url).pathname.startsWith('/D%3A/')).toBe(true);
    expect(localUrlToFilePath(url)).toBe('D:/落雪音源/下载歌曲/247 - CAGNET.mp3');
  });

  it('round-trips POSIX absolute paths', () => {
    const url = filePathToLocalUrl('/Music/My Song #1.mp3');

    expect(url).toBe('local://file//Music/My%20Song%20%231.mp3');
    expect(localUrlToFilePath(url)).toBe('/Music/My Song #1.mp3');
  });

  it('still reads legacy local:/// and local://// formats', () => {
    expect(localUrlToFilePath('local:///D%3A/%E8%90%BD%E9%9B%AA/x.mp3')).toBe('D:/落雪/x.mp3');
    expect(localUrlToFilePath('local:////Music/local-song.mp3')).toBe('/Music/local-song.mp3');
    expect(localUrlToFilePath('local:////C:/Music/song.mp3')).toBe('C:/Music/song.mp3');
  });

  it('normalizes persisted legacy URLs into the playable format', () => {
    const legacy = 'local:///D%3A/%E8%90%BD%E9%9B%AA/x.mp3';
    const normalized = normalizeLocalUrl(legacy);

    expect(normalized).toBe('local://file/D%3A/%E8%90%BD%E9%9B%AA/x.mp3');
    expect(normalizeLocalUrl(normalized)).toBe(normalized);
    expect(normalizeLocalUrl('https://example.com/a.mp3')).toBe('https://example.com/a.mp3');
  });
});
