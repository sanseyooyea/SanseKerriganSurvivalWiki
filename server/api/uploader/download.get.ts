import { createReadStream } from 'fs'
import { getUploaderRelease } from '~/server/utils/uploaderRelease'

/** 下载最新版上传器（匿名）。文件在 data/downloads/，见 server/utils/uploaderRelease.ts */
export default defineEventHandler(async (event) => {
  const rel = await getUploaderRelease()
  if (!rel.download) {
    throw createError({ statusCode: 404, statusMessage: '上传器暂未发布' })
  }
  const { name, path, size } = rel.download
  setHeaders(event, {
    'Content-Type': 'application/vnd.microsoft.portable-executable',
    'Content-Length': String(size),
    'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'public, max-age=600',
    'X-Content-Type-Options': 'nosniff',
  })
  return sendStream(event, createReadStream(path))
})
