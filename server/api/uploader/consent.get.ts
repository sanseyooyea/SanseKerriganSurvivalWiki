import { requireUser } from '~/server/utils/auth'
import { getConsent } from '~/server/utils/research'

/** 当前用户的研究留存同意状态（声明见 /uploader/privacy） */
export default defineEventHandler((event) => {
  const user = requireUser(event)
  return getConsent(user.id)
})
