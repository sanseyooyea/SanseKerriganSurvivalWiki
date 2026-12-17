/**
 * 录像上传器（KS2ReplayUploader 客户端）的服务端：收录像 → 头部校验 → 转发给 Lucy。
 *
 * 和网页上的录像分析（server/utils/replays.ts）是两条独立的队列：
 *  - 这里只管「送到 Lucy」：文件存 data/uploader/<hash>.SC2Replay，单 worker 依次转发；
 *  - 用户在客户端点「在 wiki 分析」时，才把文件复制进分析队列（见 enqueueAnalysis），
 *    不会因为批量上传把 2C2G 服务器的解析队列塞满。
 *  - 客户端开了「上传后自动生成回放」时发的是自动请求（见 requestAutoAnalysis）：先记在本表，
 *    只在解析队列完全空闲时一条条送进去（feedAutoAnalysis），永远排在网页手动上传和手动分析后面。
 *
 * Lucy 转发链路：POST LUCY_UPLOAD_URL（默认 replay.kerrigansurvival.com/upload，即原版上传器用的中转）
 *   → Discord webhook → Lucy 机器人解析计分。中转只认 User-Agent 以 kerrigan-survival-uploader/ 开头的请求，
 *   返回 200 表示已发到 Discord；Lucy 最终是否计分（表情回应）这里拿不到。
 *
 * 状态 lucy_status：
 *   pending  排队待转发      sending 转发中
 *   sent     已送达 Lucy     rejected 头部校验不是 KS2 / 中转拒收（不再重试）
 *   failed   多次网络错误后放弃（客户端可重新上传触发重试）
 */
import { spawn } from 'child_process'
import { join } from 'path'
import { existsSync, mkdirSync, readFileSync, unlinkSync, copyFileSync, readdirSync, statSync } from 'fs'
import { getDb } from '~/server/utils/db'
import { dropResearch } from '~/server/utils/research'
import { rawPath, prepareStorage, kickQueue, MAX_QUEUED, MAX_QUEUED_PER_USER, type ReplayRow } from '~/server/utils/replays'

export const UPLOADER_DIR = join(process.cwd(), 'data', 'uploader')
const PARSER = join(process.cwd(), 'scripts', 'replay', 'parse_replay.py')
const PYTHON = process.env.REPLAY_PYTHON || (process.platform === 'win32' ? 'python' : 'python3')

/** 中转拒收超过 3MB 的文件，这里同样限制 */
export const UPLOADER_MAX_BYTES = 3 * 1024 * 1024
/** 全站待转发上限；再多直接 503，让客户端稍后重试 */
export const UPLOADER_MAX_PENDING = 2000
/** 单个用户同时待转发上限 */
export const UPLOADER_MAX_PENDING_PER_USER = 200

const LUCY_URL = process.env.LUCY_UPLOAD_URL || 'https://replay.kerrigansurvival.com/upload'
const LUCY_UA = process.env.LUCY_UPLOAD_UA || 'kerrigan-survival-uploader/2.0.0 (ks2-wiki relay)'
/** 设为 0 时只收录像、不转发（例如 Lucy 中转维护期间） */
const LUCY_ENABLED = process.env.LUCY_FORWARD_ENABLED !== '0'
/** 两次转发之间至少间隔（毫秒）：中转是同步发 Discord webhook，webhook 有频率限制 */
const LUCY_MIN_INTERVAL_MS = Number(process.env.LUCY_MIN_INTERVAL_MS || 1500)
const LUCY_TIMEOUT_MS = 60_000
const MAX_ATTEMPTS = 6
/** 已送达的文件保留天数（供「在 wiki 分析」使用），过期删除 */
const KEEP_DAYS = Number(process.env.UPLOADER_KEEP_DAYS || 7)
const PRECHECK_TIMEOUT_MS = 30_000
// 预检只读录像头（load_level=1），可能与录像解析子进程同时运行；容器总共 768m，这里单独限地址空间
const PRECHECK_MEM_MB = Number(process.env.UPLOADER_PRECHECK_MEM_MB || 256)
/** 自动生成回放：每人 24 小时内最多请求多少局、全站最多积压多少局 */
const AUTO_PER_USER_DAY = Number(process.env.UPLOADER_AUTO_ANALYZE_PER_DAY || 30)
const AUTO_MAX_WAITING = Number(process.env.UPLOADER_AUTO_ANALYZE_MAX_WAITING || 300)

export type LucyStatus = 'pending' | 'sending' | 'sent' | 'rejected' | 'failed'

export interface SubmissionRow {
  hash: string
  user_id: number | null
  file_name: string
  size: number
  played_at: string | null
  lucy_status: LucyStatus
  lucy_error: string
  lucy_attempts: number
  next_attempt_at: number
  source: 'wiki' | 'direct'
  precheck: string | null
  created_at: string
  sent_at: string | null
  auto_analyze: number
  auto_analyze_by: number | null
  auto_analyze_at: number
}

export const uploadPath = (hash: string) => join(UPLOADER_DIR, `${hash}.SC2Replay`)

function safeUnlink(p: string) {
  try { unlinkSync(p) } catch {}
}

export function prepareUploaderStorage() {
  if (!existsSync(UPLOADER_DIR)) mkdirSync(UPLOADER_DIR, { recursive: true })
}

/** 给客户端看的状态；analysis 为 wiki 分析器里的状态（没有为 null） */
export function publicSubmission(r: SubmissionRow, analysis?: string | null, meId = 0) {
  let precheck = null
  if (r.precheck) { try { precheck = JSON.parse(r.precheck) } catch {} }
  return {
    hash: r.hash,
    lucy: r.lucy_status,
    error: r.lucy_error || '',
    source: r.source,
    fileName: r.file_name,
    playedAt: r.played_at,
    createdAt: r.created_at,
    sentAt: r.sent_at,
    mine: !!meId && r.user_id === meId,
    analysis: analysis ?? null,
    precheck,
  }
}

/** 一批 hash 的状态（含分析器状态） */
export function getSubmissions(hashes: string[], meId = 0) {
  if (!hashes.length) return {}
  const db = getDb()
  const ph = hashes.map(() => '?').join(',')
  const rows = db.prepare(`SELECT * FROM uploader_submissions WHERE hash IN (${ph})`).all(...hashes) as SubmissionRow[]
  const an = db.prepare(`SELECT hash, status FROM replays WHERE hash IN (${ph})`).all(...hashes) as { hash: string; status: string }[]
  const anMap = new Map(an.map(a => [a.hash, a.status]))
  const out: Record<string, ReturnType<typeof publicSubmission>> = {}
  for (const r of rows) out[r.hash] = publicSubmission(r, anMap.get(r.hash) ?? (r.auto_analyze === 1 ? 'waiting' : null), meId)
  return out
}

// ---------------- 转发队列 ----------------

let running = false
let recovered = false
let lastSendAt = 0
let timer: ReturnType<typeof setTimeout> | null = null

function recoverOnce() {
  if (recovered) return
  recovered = true
  prepareUploaderStorage()
  // 上次进程退出时还在转发的，放回队列（中转按文件 MD5 命名，Lucy 自己也按对局去重，重发无害）
  getDb().prepare(`UPDATE uploader_submissions SET lucy_status = 'pending' WHERE lucy_status = 'sending'`).run()
  cleanupFiles()
}

/** 唤醒转发队列；已在运行则直接返回（单 worker） */
export function kickForwarder() {
  recoverOnce()
  if (running) return
  running = true
  setImmediate(drain)
}

/** 有待重试的任务时，到点再唤醒 */
function scheduleWake(atMs: number) {
  if (timer) clearTimeout(timer)
  const delay = Math.max(1000, Math.min(atMs - Date.now(), 10 * 60 * 1000))
  timer = setTimeout(() => { timer = null; kickForwarder() }, delay)
  timer.unref?.()
}

async function drain() {
  const db = getDb()
  try {
    for (;;) {
      const job = db.prepare(`
        SELECT * FROM uploader_submissions
        WHERE lucy_status = 'pending' AND next_attempt_at <= ?
        ORDER BY next_attempt_at, created_at, rowid LIMIT 1`).get(Date.now()) as SubmissionRow | undefined
      if (!job) {
        const next = db.prepare(`
          SELECT MIN(next_attempt_at) AS t FROM uploader_submissions WHERE lucy_status = 'pending'`).get() as { t: number | null }
        if (next.t) scheduleWake(next.t)
        break
      }
      db.prepare(`UPDATE uploader_submissions SET lucy_status = 'sending', lucy_attempts = lucy_attempts + 1 WHERE hash = ?`).run(job.hash)
      await processJob(job)
    }
  } catch (e) {
    console.error('[uploader] 转发队列异常', e)
  } finally {
    running = false
  }
}

async function processJob(job: SubmissionRow) {
  const db = getDb()
  const file = uploadPath(job.hash)
  if (!existsSync(file)) {
    finish(job.hash, 'failed', '服务器上的录像文件已丢失，请重新上传')
    return
  }

  // 1) 头部校验（只做一次；结果存 precheck）
  if (!job.precheck) {
    const pc = await runPrecheck(file)
    if (!pc.ok) {
      if (pc.retry) return retryLater(job, pc.error)
      finish(job.hash, 'rejected', pc.error)
      safeUnlink(file)
      return
    }
    db.prepare(`UPDATE uploader_submissions SET precheck = ? WHERE hash = ?`).run(pc.json, job.hash)
  }

  if (!LUCY_ENABLED) {
    // 暂停转发：放回队列，稍后再看
    db.prepare(`UPDATE uploader_submissions SET lucy_status = 'pending', lucy_attempts = lucy_attempts - 1,
      next_attempt_at = ? WHERE hash = ?`).run(Date.now() + 10 * 60 * 1000, job.hash)
    return
  }

  // 2) 转发
  const wait = lastSendAt + LUCY_MIN_INTERVAL_MS - Date.now()
  if (wait > 0) await new Promise(r => setTimeout(r, wait))
  lastSendAt = Date.now()

  let res: Response
  try {
    res = await fetch(LUCY_URL, {
      method: 'POST',
      headers: { 'User-Agent': LUCY_UA, 'Content-Type': 'application/octet-stream' },
      body: readFileSync(file),
      signal: AbortSignal.timeout(LUCY_TIMEOUT_MS),
    })
  } catch (e: any) {
    return retryLater(job, `连接 Lucy 失败：${e?.name === 'TimeoutError' ? '超时' : (e?.message || e)}`)
  }
  if (res.ok) {
    db.prepare(`UPDATE uploader_submissions SET lucy_status = 'sent', lucy_error = '', sent_at = datetime('now')
      WHERE hash = ?`).run(job.hash)
    return
  }
  if (res.status === 429 || res.status >= 500) {
    return retryLater(job, `Lucy 中转暂时不可用（HTTP ${res.status}）`)
  }
  // 418 等：中转判定文件无效或 UA 不被接受，重试也没用
  console.error(`[uploader] Lucy 拒收 ${job.hash}: HTTP ${res.status}`)
  finish(job.hash, 'rejected', `Lucy 中转拒收（HTTP ${res.status}）`)
}

function retryLater(job: SubmissionRow, error: string) {
  const attempts = job.lucy_attempts + 1
  if (attempts >= MAX_ATTEMPTS) {
    finish(job.hash, 'failed', error)
    return
  }
  // 30s、1m、2m、4m、8m…
  const backoff = Math.min(30_000 * 2 ** (attempts - 1), 30 * 60 * 1000)
  getDb().prepare(`UPDATE uploader_submissions SET lucy_status = 'pending', lucy_error = ?, next_attempt_at = ?
    WHERE hash = ?`).run(error, Date.now() + backoff, job.hash)
}

function finish(hash: string, status: LucyStatus, error: string) {
  getDb().prepare(`UPDATE uploader_submissions SET lucy_status = ?, lucy_error = ? WHERE hash = ?`).run(status, error, hash)
  // 未通过校验的（不是 KS2 等）不留作研究
  if (status === 'rejected') dropResearch(hash)
}

function runPrecheck(file: string): Promise<{ ok: true; json: string } | { ok: false; retry: boolean; error: string }> {
  return new Promise((resolve) => {
    const child = spawn(PYTHON, ['-I', PARSER, file, '--precheck', '--max-mem-mb', String(PRECHECK_MEM_MB)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => { if (stdout.length < 16_000) stdout += d })
    child.stderr.on('data', (d) => { if (stderr.length < 4_000) stderr += d })
    const t = setTimeout(() => child.kill('SIGKILL'), PRECHECK_TIMEOUT_MS)
    child.on('error', (err) => {
      clearTimeout(t)
      console.error('[uploader] 无法启动解析器', err)
      resolve({ ok: false, retry: true, error: '服务器校验组件不可用' })
    })
    child.on('close', (code) => {
      clearTimeout(t)
      if (code === 0) {
        const line = stdout.trim().split('\n').pop() || ''
        try { JSON.parse(line); resolve({ ok: true, json: line }) } catch { resolve({ ok: false, retry: false, error: '校验器输出异常' }) }
        return
      }
      if (code === 2) return resolve({ ok: false, retry: false, error: stderr.trim().split('\n').pop() || '不是凯瑞甘生存2录像' })
      if (code === 3) return resolve({ ok: false, retry: false, error: '录像文件损坏或版本不受支持' })
      resolve({ ok: false, retry: true, error: '服务器校验失败' })
    })
  })
}

/** 已送达且过了保留期的文件、被拒收/失败的残留文件，删掉 */
export function cleanupFiles() {
  const db = getDb()
  const old = db.prepare(`
    SELECT hash FROM uploader_submissions
    WHERE (lucy_status = 'sent' AND COALESCE(sent_at, created_at) < datetime('now', ?))
       OR (lucy_status IN ('rejected', 'failed') AND created_at < datetime('now', '-1 day'))`).all(`-${KEEP_DAYS} days`) as { hash: string }[]
  for (const r of old) safeUnlink(uploadPath(r.hash))
  // 孤儿文件（库里没记录的）
  try {
    const known = new Set((db.prepare(`SELECT hash FROM uploader_submissions`).all() as { hash: string }[]).map(r => r.hash))
    for (const f of readdirSync(UPLOADER_DIR)) {
      const h = f.replace(/\.SC2Replay$/, '')
      if (!known.has(h)) {
        const p = join(UPLOADER_DIR, f)
        // 刚写入、还没来得及入库的不删
        try { if (Date.now() - statSync(p).mtimeMs > 10 * 60 * 1000) safeUnlink(p) } catch {}
      }
    }
  } catch {}
}

// ---------------- 交给 wiki 分析器 ----------------

/**
 * 把上传器收到的录像放进 wiki 分析队列。
 * 已在分析器里（排队/解析中/完成）的直接返回；文件已过保留期的返回 gone。
 */
export function enqueueAnalysis(hash: string, userId: number, isAdmin: boolean):
  { ok: true; status: string } | { ok: false; statusCode: number; message: string } {
  const db = getDb()
  const existing = db.prepare(`SELECT * FROM replays WHERE hash = ?`).get(hash) as ReplayRow | undefined
  if (existing && existing.status !== 'failed') return { ok: true, status: existing.status }

  const sub = db.prepare(`SELECT * FROM uploader_submissions WHERE hash = ?`).get(hash) as SubmissionRow | undefined
  if (!sub) return { ok: false, statusCode: 404, message: '服务器上没有这个录像，请先上传' }
  if (sub.lucy_status === 'rejected') return { ok: false, statusCode: 400, message: sub.lucy_error || '这个录像未通过校验' }
  const src = uploadPath(hash)
  if (!existsSync(src)) return { ok: false, statusCode: 410, message: '服务器上的录像文件已过保留期，请在客户端重新上传' }

  if (analysisBusy() >= MAX_QUEUED) return { ok: false, statusCode: 503, message: '解析队列已满，请稍后再试' }
  if (!isAdmin) {
    const mine = (db.prepare(`SELECT COUNT(*) AS n FROM replays WHERE uploader_id = ? AND status IN ('queued', 'processing')`)
      .get(userId) as { n: number }).n
    if (mine >= MAX_QUEUED_PER_USER) {
      return { ok: false, statusCode: 429, message: `你已有 ${mine} 个录像在排队解析，请等它们解析完` }
    }
  }

  insertAnalysis(hash, userId, sub)
  return { ok: true, status: 'queued' }
}

function analysisBusy(): number {
  return (getDb().prepare(`SELECT COUNT(*) AS n FROM replays WHERE status IN ('queued', 'processing')`).get() as { n: number }).n
}

/** 把暂存的录像复制进分析队列（调用方已确认文件存在、未被拒收） */
function insertAnalysis(hash: string, userId: number | null, sub: SubmissionRow) {
  prepareStorage()
  copyFileSync(uploadPath(hash), rawPath(hash))
  getDb().prepare(`
    INSERT INTO replays (hash, status, error, uploader_id, file_name, size, json_size, summary, created_at, parsed_at)
    VALUES (?, 'queued', '', ?, ?, ?, 0, NULL, datetime('now'), NULL)
    ON CONFLICT(hash) DO UPDATE SET status = 'queued', error = '', uploader_id = excluded.uploader_id,
      file_name = excluded.file_name, size = excluded.size, json_size = 0, summary = NULL, attempts = 0,
      created_at = datetime('now'), parsed_at = NULL
  `).run(hash, userId, sub.file_name, sub.size)
  kickQueue()
}

/**
 * 客户端「上传后自动生成回放」：只登记，等解析队列空闲时由 feedAutoAnalysis 送入。
 * 返回 waiting（已登记）或分析器里已有的状态。
 */
export function requestAutoAnalysis(hash: string, userId: number):
  { ok: true; status: string } | { ok: false; statusCode: number; message: string } {
  const db = getDb()
  const existing = db.prepare(`SELECT status FROM replays WHERE hash = ?`).get(hash) as { status: string } | undefined
  if (existing && existing.status !== 'failed') return { ok: true, status: existing.status }

  const sub = db.prepare(`SELECT * FROM uploader_submissions WHERE hash = ?`).get(hash) as SubmissionRow | undefined
  if (!sub) return { ok: false, statusCode: 404, message: '服务器上没有这个录像，请先上传' }
  if (sub.lucy_status === 'rejected') return { ok: false, statusCode: 400, message: sub.lucy_error || '这个录像未通过校验' }
  if (!existsSync(uploadPath(hash))) return { ok: false, statusCode: 410, message: '服务器上的录像文件已过保留期' }
  if (sub.auto_analyze === 1) return { ok: true, status: 'waiting' }
  // 之前自动分析失败过的不再自动重试，要重试请手动点
  if (existing) return { ok: true, status: existing.status }

  const now = Date.now()
  const mine = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE auto_analyze_by = ? AND auto_analyze_at > ?`)
    .get(userId, now - 24 * 3600 * 1000) as { n: number }).n
  if (mine >= AUTO_PER_USER_DAY) {
    return { ok: false, statusCode: 429, message: `24 小时内最多自动生成 ${AUTO_PER_USER_DAY} 局回放，其余可以手动点「wiki 分析」` }
  }
  const waiting = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE auto_analyze = 1`).get() as { n: number }).n
  if (waiting >= AUTO_MAX_WAITING) return { ok: false, statusCode: 503, message: '自动生成回放排队已满' }

  db.prepare(`UPDATE uploader_submissions SET auto_analyze = 1, auto_analyze_by = ?, auto_analyze_at = ? WHERE hash = ?`)
    .run(userId, now, hash)
  setImmediate(feedAutoAnalysis)
  return { ok: true, status: 'waiting' }
}

/** 解析队列完全空闲时，送一条最早的自动请求进去（定时调用；一次只送一条，保证手动请求优先） */
export function feedAutoAnalysis() {
  const db = getDb()
  if (analysisBusy() > 0) return
  for (;;) {
    const sub = db.prepare(`SELECT * FROM uploader_submissions WHERE auto_analyze = 1 ORDER BY auto_analyze_at LIMIT 1`)
      .get() as SubmissionRow | undefined
    if (!sub) return
    const existing = db.prepare(`SELECT status FROM replays WHERE hash = ?`).get(sub.hash) as { status: string } | undefined
    const fileOk = existsSync(uploadPath(sub.hash))
    if ((existing && existing.status !== 'failed') || !fileOk || sub.lucy_status === 'rejected') {
      // 已经有人手动分析过，或文件过期 / 未通过校验：不用再送
      db.prepare(`UPDATE uploader_submissions SET auto_analyze = ? WHERE hash = ?`).run(existing && existing.status !== 'failed' ? 2 : 3, sub.hash)
      continue
    }
    try {
      insertAnalysis(sub.hash, sub.auto_analyze_by ?? sub.user_id, sub)
      db.prepare(`UPDATE uploader_submissions SET auto_analyze = 2 WHERE hash = ?`).run(sub.hash)
    } catch (e) {
      console.error('[uploader] 自动生成回放失败', sub.hash, e)
      db.prepare(`UPDATE uploader_submissions SET auto_analyze = 3 WHERE hash = ?`).run(sub.hash)
    }
    return
  }
}
