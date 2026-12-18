export interface Toast { id: number; kind: 'ok' | 'err' | 'info'; text: string }

let seq = 0
/** 全局轻提示：右下角堆叠，3.5 秒自动消失 */
export function useToast() {
  const toasts = useState<Toast[]>('toasts', () => [])
  const push = (kind: Toast['kind'], text: string) => {
    const id = ++seq
    toasts.value = [...toasts.value.slice(-3), { id, kind, text }]
    if (import.meta.client) setTimeout(() => dismiss(id), kind === 'err' ? 6000 : 3500)
  }
  const dismiss = (id: number) => { toasts.value = toasts.value.filter(t => t.id !== id) }
  return {
    toasts,
    dismiss,
    ok: (t: string) => push('ok', t),
    err: (t: string) => push('err', t),
    info: (t: string) => push('info', t),
  }
}

/** 从 $fetch 错误里取出服务端给的中文消息 */
export function errMsg(e: any, fallback = '操作失败'): string {
  return e?.data?.message || e?.statusMessage || e?.message || fallback
}
