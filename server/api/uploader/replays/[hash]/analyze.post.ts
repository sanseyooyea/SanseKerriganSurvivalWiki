import { requireUser } from '~/server/utils/auth'
import { isValidHash } from '~/server/utils/replays'
import { enqueueAnalysis, requestAutoAnalysis } from '~/server/utils/uploader'

/**
 * 客户端「在 wiki 分析」：把已上传的录像放进分析队列，返回分析页地址（页面自己会轮询解析进度）。
 * body { auto: true } 是「上传后自动生成回放」发来的：只登记，等解析队列空闲再处理（status = waiting）。
 */
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const hash = String(getRouterParam(event, 'hash') || '').toLowerCase()
  if (!isValidHash(hash)) throw createError({ statusCode: 400, message: '无效的录像编号' })
  let auto = false
  try { auto = (await readBody(event))?.auto === true } catch {}
  const res = auto ? requestAutoAnalysis(hash, user.id) : enqueueAnalysis(hash, user.id, user.role === 'admin')
  if (!res.ok) throw createError({ statusCode: res.statusCode, message: res.message })
  return { status: res.status, path: `/replays/${hash}` }
})
