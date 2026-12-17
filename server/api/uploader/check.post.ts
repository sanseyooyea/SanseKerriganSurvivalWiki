import { requireUser } from '~/server/utils/auth'
import { getSubmissions } from '~/server/utils/uploader'
import { isValidHash } from '~/server/utils/replays'

/**
 * 上传前批量查询：哪些录像服务器已经有了（任何人传的都算）。
 * 一局 4~8 个玩家都可能装了上传器，先查再传，避免重复上传同一个文件。
 * 请求：{ hashes: string[] }（最多 500 个 MD5）
 * 返回：{ known: { [hash]: submission } }，没有的 hash 不出现
 */
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const body = await readBody<{ hashes?: unknown }>(event)
  const list = Array.isArray(body?.hashes) ? body.hashes : []
  if (list.length > 500) throw createError({ statusCode: 400, message: '一次最多查询 500 个' })
  const hashes = [...new Set(list.map(h => String(h).toLowerCase()).filter(isValidHash))]
  return { known: getSubmissions(hashes, user.id) }
})
