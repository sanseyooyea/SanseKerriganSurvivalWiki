import { requireUser } from '~/server/utils/auth'
import { getConsent, setConsent, RESEARCH_TERMS_VERSION } from '~/server/utils/research'

/**
 * 同意 / 撤回研究留存。body: { consent: boolean, version: number }
 * version 是用户看到并同意的声明版本，低于当前版本的同意不被接受（需要重新阅读新版声明）。
 * 撤回立即删除本人的全部留存，返回 removed。
 */
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const body = await readBody(event).catch(() => null)
  if (!body || typeof body.consent !== 'boolean') throw createError({ statusCode: 400, message: '参数错误' })
  const version = Number(body.version) || 0
  if (body.consent && version < RESEARCH_TERMS_VERSION) {
    throw createError({ statusCode: 409, message: '研究留存声明已更新，请更新上传器后重新阅读并确认' })
  }
  const { removed } = setConsent(user.id, body.consent, version)
  return { ...getConsent(user.id), removed }
})
