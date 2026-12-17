import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * 上传器检查更新（匿名）。发布新版时改 data/uploader-release.json：
 *   { "latest": "2.0.1", "min": "2.0.0", "url": "https://.../KS2ReplayUploader.exe", "notes": "…" }
 * latest：最新版本；min：低于它的客户端必须更新才能继续上传（协议不兼容时用）。
 * 文件缺失时用环境变量 UPLOADER_LATEST / UPLOADER_MIN / UPLOADER_URL。
 */
const FILE = join(process.cwd(), 'data', 'uploader-release.json')

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  let rel: Record<string, unknown> = {}
  try { rel = JSON.parse(readFileSync(FILE, 'utf-8')) } catch {}
  return {
    latest: String(rel.latest || process.env.UPLOADER_LATEST || '2.0.0'),
    min: String(rel.min || process.env.UPLOADER_MIN || '2.0.0'),
    url: String(rel.url || process.env.UPLOADER_URL || 'https://wiki.ks2.top/uploader'),
    notes: String(rel.notes || ''),
  }
})
