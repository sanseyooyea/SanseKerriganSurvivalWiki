import { kickForwarder, cleanupFiles } from '~/server/utils/uploader'

/**
 * 服务启动后唤醒上传器转发队列（处理上次没转发完的），并每小时清理一次过期文件。
 * 转发队列本身由上传请求唤醒，有待重试任务时自己定时唤醒，这里只是兜底。
 */
export default defineNitroPlugin(() => {
  setTimeout(() => {
    try { kickForwarder() } catch (e) { console.error('[uploader] 启动转发队列失败', e) }
  }, 5000).unref?.()
  setInterval(() => {
    try { cleanupFiles(); kickForwarder() } catch (e) { console.error('[uploader] 定时任务失败', e) }
  }, 60 * 60 * 1000).unref?.()
})
