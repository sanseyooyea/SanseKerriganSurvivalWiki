/**
 * 上传器发布信息。exe 不进 git，由 `python deploy_paramiko.py release-uploader` 上传到服务器的
 * data/downloads/，并写 data/uploader-release.json：
 *   {
 *     "latest": "2.0.0",            // 最新版本
 *     "min": "2.0.0",               // 低于它的客户端必须更新才能继续上传（协议不兼容时用）
 *     "file": "KS2ReplayUploader-2.0.0.exe",   // data/downloads/ 下的文件名
 *     "publishedAt": "2026-12-17",
 *     "notes": "…",                 // 更新说明，客户端和下载页都会显示
 *     "github": "https://github.com/…/releases"   // 可选，备用下载
 *   }
 * 两个文件都不随常规部署覆盖（pack-local.sh / deploy 均排除）。
 */
import { createHash } from 'crypto'
import { createReadStream, readFileSync, statSync } from 'fs'
import { basename, join } from 'path'

const DATA = join(process.cwd(), 'data')
const RELEASE_FILE = join(DATA, 'uploader-release.json')
export const DOWNLOAD_DIR = join(DATA, 'downloads')

export interface UploaderRelease {
  latest: string
  min: string
  notes: string
  publishedAt: string
  github: string
  /** 下载页地址（客户端提示更新时打开） */
  url: string
  /** 可下载的文件；未发布时为 null */
  download: { name: string; path: string; size: number; sha256: string } | null
}

let hashCache: { key: string; sha256: string } | null = null

function sha256Of(path: string, key: string): Promise<string> {
  if (hashCache?.key === key) return Promise.resolve(hashCache.sha256)
  return new Promise((resolve, reject) => {
    const h = createHash('sha256')
    createReadStream(path)
      .on('data', (d) => h.update(d))
      .on('error', reject)
      .on('end', () => {
        const sha256 = h.digest('hex')
        hashCache = { key, sha256 }
        resolve(sha256)
      })
  })
}

/** 只允许 data/downloads/ 下的 .exe 文件名，防止发布配置写错导致越界读文件 */
export function safeFileName(name: unknown): string | null {
  if (typeof name !== 'string' || !name) return null
  const b = basename(name)
  if (b !== name || !/^[\w.\-]+\.exe$/i.test(b)) return null
  return b
}

export async function getUploaderRelease(): Promise<UploaderRelease> {
  let rel: Record<string, unknown> = {}
  try { rel = JSON.parse(readFileSync(RELEASE_FILE, 'utf-8')) } catch {}
  const latest = String(rel.latest || process.env.UPLOADER_LATEST || '2.0.0')
  const out: UploaderRelease = {
    latest,
    min: String(rel.min || process.env.UPLOADER_MIN || '2.0.0'),
    notes: String(rel.notes || ''),
    publishedAt: String(rel.publishedAt || ''),
    github: String(rel.github || ''),
    url: String(rel.url || process.env.UPLOADER_URL || 'https://wiki.ks2.top/uploader'),
    download: null,
  }
  const name = safeFileName(rel.file)
  if (name) {
    const path = join(DOWNLOAD_DIR, name)
    try {
      const st = statSync(path)
      if (st.isFile()) {
        const sha256 = await sha256Of(path, `${path}:${st.size}:${st.mtimeMs}`)
        out.download = { name, path, size: st.size, sha256 }
      }
    } catch {}
  }
  return out
}
