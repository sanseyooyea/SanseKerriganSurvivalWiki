import { getUploaderRelease } from '~/server/utils/uploaderRelease'

/**
 * 上传器版本信息（匿名）。客户端用 latest / min / url 检查更新，下载页用其余字段。
 * 发布新版见 server/utils/uploaderRelease.ts 顶部说明。
 */
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  const rel = await getUploaderRelease()
  return {
    latest: rel.latest,
    min: rel.min,
    url: rel.url,
    notes: rel.notes,
    publishedAt: rel.publishedAt,
    github: rel.github,
    download: rel.download
      ? { url: '/api/uploader/download', name: rel.download.name, size: rel.download.size, sha256: rel.download.sha256 }
      : null,
  }
})
