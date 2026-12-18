/**
 * 把项目根目录的 LOGO.png 同步成应用里实际使用的各个图标文件。
 * 用法：npm run logo
 *
 * 生成 / 覆盖：
 *  - src/renderer/assets/icon.png  左上角头像（AppMenu）
 *  - resources/icon.png            窗口 / 任务栏图标
 *  - resources/icon.ico            Windows 安装包 / 可执行文件图标（256x256）
 *  - build/icon.png                备用构建图标
 */
const fs = require('fs');
const path = require('path');
const { app, nativeImage } = require('electron');

const root = path.join(__dirname, '..');
const source = path.join(root, 'LOGO.png');

const toPng = (img, size) => {
  const resized = img.resize({ width: size, height: size, quality: 'best' });
  return resized.toPNG();
};

/** 生成单张 256x256 PNG 压缩的 ICO（Windows Vista+ 支持） */
const toIco = (pngBuffer) => {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(1, 4); // count

  const entry = Buffer.alloc(16);
  entry.writeUInt8(0, 0); // width 0 = 256
  entry.writeUInt8(0, 1); // height 0 = 256
  entry.writeUInt8(0, 2); // color count
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bit count
  entry.writeUInt32LE(pngBuffer.length, 8); // bytes in resource
  entry.writeUInt32LE(22, 12); // offset = 6 + 16

  return Buffer.concat([header, entry, pngBuffer]);
};

app.whenReady().then(() => {
  if (!fs.existsSync(source)) {
    console.error(`[logo] 找不到源文件：${source}`);
    app.exit(1);
    return;
  }

  const img = nativeImage.createFromPath(source);
  if (img.isEmpty()) {
    console.error('[logo] LOGO.png 读取失败（文件损坏或不是有效图片）');
    app.exit(1);
    return;
  }

  const png512 = toPng(img, 512);
  const png256 = toPng(img, 256);
  const png192 = toPng(img, 192);
  const png64 = toPng(img, 64);
  const png16 = toPng(img, 16);

  const targets = [
    ['src/renderer/assets/icon.png', png512], // 左上角头像
    ['resources/icon.png', png512], // 窗口 / 任务栏图标
    ['resources/icon_16x16.png', png16], // 系统托盘小图标
    ['resources/icon-192.png', png192], // PWA / 安装图标
    ['resources/icon-512.png', png512],
    ['resources/icon-512-maskable.png', png512],
    ['resources/icon.ico', toIco(png256)], // Windows 安装包 / exe 图标
    ['resources/favicon.ico', toIco(png64)], // 页面 favicon
    ['build/icon.png', png512] // 备用构建图标
  ];

  for (const [rel, data] of targets) {
    const filePath = path.join(root, rel);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, data);
    console.log(`[logo] 已更新 ${rel} (${data.length} bytes)`);
  }

  app.exit(0);
});
