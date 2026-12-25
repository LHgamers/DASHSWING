// Downscale an image so it can be reviewed: node tools/verify/resize.mjs <in> <out> [width]
import sharp from 'sharp'
const [src, dst, width = 1100] = process.argv.slice(2)
await sharp(src).resize({ width: Number(width), withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(dst)
console.log('wrote', dst)
