import { kickForwarder, cleanupFiles, feedAutoAnalysis } from '~/server/utils/uploader'
import { removeOrphanFiles } from '~/server/utils/research'

/**
 * 服务启动后唤醒上传器转发队列（处理上次没转发完的），并每小时清理一次过期文件。
 * 转发队列本身由上传请求唤醒，有待重试任务时自己定时唤醒，这里只是兜底。
 * 另外每 15 秒看一次解析队列，空闲时送一条「自动生成回放」请求进去。
 */
export default defineNitroPlugin(() => {
  setTimeout(() => {
    try { kickForwarder() } catch (e) { console.error('[uploader] 启动转发队列失败', e) }
  }, 5000).unref?.()
  setInterval(() => {
    try { cleanupFiles(); removeOrphanFiles(); kickForwarder() } catch (e) { console.error('[uploader] 定时任务失败', e) }
  }, 60 * 60 * 1000).unref?.()
  setInterval(() => {
    try { feedAutoAnalysis() } catch (e) { console.error('[uploader] 自动生成回放调度失败', e) }
  }, 15_000).unref?.()
})
