// 一次性把品牌页照片压到 1600px / q76，原始文件备份在 .taste-skill/originals
import { mkdirSync, copyFileSync } from "node:fs";
import { readdir, stat, rm, rename } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const dir = "public/brand";
const backup = ".taste-skill/originals";
mkdirSync(backup, { recursive: true });

const files = (await readdir(dir)).filter((f) => f.endsWith(".jpg"));
for (const file of files) {
  const path = join(dir, file);
  const before = (await stat(path)).size;
  copyFileSync(path, join(backup, file));
  const buf = await sharp(path)
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .jpeg({ quality: 76, progressive: true, mozjpeg: true })
    .toBuffer();
  const tmp = path.replace(/\.jpg$/, ".opt.jpg");
  await sharp(buf).jpeg({ quality: 76, progressive: true, mozjpeg: true }).toFile(tmp);
  await rm(path, { force: true });
  await rename(tmp, path);
  const after = (await stat(path)).size;
  console.log(`${file}: ${Math.round(before / 1024)}KB → ${Math.round(after / 1024)}KB`);
}


