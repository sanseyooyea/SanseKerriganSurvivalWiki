/**
 * 带登录头的 $fetch，失败时自动弹错误提示并返回 null（调用方无需再 try/catch）。
 * 需要拿到错误自行处理时传 { silent: true }，此时错误照常抛出。
 */
export function useApi() {
  const { authHeaders } = useAuth()
  const toast = useToast()
  async function api<T = any>(url: string, opts: Record<string, any> & { silent?: boolean } = {}): Promise<T | null> {
    const { silent, ...rest } = opts
    try {
      return await $fetch<T>(url, { ...rest, headers: { ...authHeaders.value, ...(rest.headers || {}) } })
    } catch (e: any) {
      if (silent) throw e
      toast.err(errMsg(e))
      return null
    }
  }
  return api
}
