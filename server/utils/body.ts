import type { H3Event } from 'h3'

/**
 * 边读边计数的请求体读取：超过 limit 立即中止，内存占用 ≈ 文件本身大小。
 * 不用 readMultipartFormData：h3 的 multipart 解析逐字节压入 JS 数组，
 * 5MB 文件实测让 Node RSS 涨 ~200MB，在 768m 的容器里不可接受。
 * Content-Length 缺失（chunked）时同样受此上限约束。
 */
export function readCappedBody(event: H3Event, limit: number, tooLargeMessage: string): Promise<Buffer> {
  const req = event.node.req
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    let done = false
    const fail = (err: Error) => {
      if (done) return
      done = true
      req.removeAllListeners('data')
      req.resume() // 丢弃剩余数据，让连接能正常返回 413
      reject(err)
    }
    req.on('data', (c: Buffer) => {
      if (done) return
      total += c.length
      if (total > limit) return fail(createError({ statusCode: 413, message: tooLargeMessage }))
      chunks.push(c)
    })
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks, total)) } })
    req.on('error', fail)
    req.on('aborted', () => fail(createError({ statusCode: 400, message: '上传中断' })))
  })
}

/** 按用户的滑动窗口计数（进程内）：commit=false 只检查不计数 */
export function createRateWindow(windowMs: number) {
  const map = new Map<number, number[]>()
  return (id: number, max: number, commit: boolean): boolean => {
    const now = Date.now()
    const ts = (map.get(id) || []).filter(t => now - t < windowMs)
    map.set(id, ts)
    if (ts.length >= max) return false
    if (commit) ts.push(now)
    return true
  }
}
