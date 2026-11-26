/**
 * build.mjs — esbuild 构建脚本
 *
 * 将 src/index.ts 编译为 lib/index.js (ESM)
 * 用法：node build.mjs
 */
import { build } from 'esbuild'

await build({
  entryPoints: ['src/index.ts'],
  outdir: 'lib',
  format: 'esm',
  platform: 'node',
  target: 'node18',
  bundle: false,
  sourcemap: true,
})

console.log('[build] 构建完成 → lib/index.js')
