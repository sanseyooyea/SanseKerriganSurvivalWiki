import Database from 'better-sqlite3'
import { join } from 'path'

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (db) return db
  const dbPath = join(process.cwd(), 'data', 'wiki.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  initSchema(db)
  return db
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      handle TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wiki_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category TEXT DEFAULT 'general',
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wiki_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_id INTEGER NOT NULL REFERENCES wiki_pages(id),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      edited_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_slug TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      content TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_id INTEGER UNIQUE NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- 用户建议/反馈：category(feature/bug/data/other)，
    -- status(pending待处理/accepted已采纳/rejected不采纳/done已完成)
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      category TEXT NOT NULL DEFAULT 'feature',
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- 点赞：一个用户对一条建议至多一票
    CREATE TABLE IF NOT EXISTS feedback_votes (
      feedback_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (feedback_id, user_id)
    );

    -- 流量统计：每次客户端页面浏览打一条点。
    -- day(本地日 YYYY-MM-DD) 便于按日聚合；visitor 是 IP+UA+day 的哈希，
    -- 含 day 盐 → 无法跨天追踪同一访客，UV 口径为「按日去重」，兼顾隐私。
    -- ref 仅存来源站点 host（不含完整 URL/参数），避免泄露敏感路径。
    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day TEXT NOT NULL,
      path TEXT NOT NULL,
      visitor TEXT NOT NULL,
      ref TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_pv_day ON page_views(day);
    CREATE INDEX IF NOT EXISTS idx_pv_day_visitor ON page_views(day, visitor);
    CREATE INDEX IF NOT EXISTS idx_pv_path ON page_views(path);

    -- Wiki 编辑审核队列：非管理员的编辑/新建先进此表，管理员审批后才落库。
    -- admin 直写不入队；editor/user 的 PUT 都会插一条 pending。
    -- status(pending待审/approved已通过/rejected已驳回)；is_new=1 表示新建页面提案。
    -- base_updated_at 记录提交时 live 页面的 updated_at，用于陈旧编辑检测（并发覆盖告警）。
    -- 审批时用 slug 重新定位页面，page_id 仅作提示，故不加强外键（避免阻塞删页/悬垂）。
    CREATE TABLE IF NOT EXISTS wiki_edit_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL,
      page_id INTEGER,
      is_new INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'general',
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT NOT NULL DEFAULT '',
      submitted_by INTEGER NOT NULL REFERENCES users(id),
      reviewed_by INTEGER REFERENCES users(id),
      base_updated_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_wer_status ON wiki_edit_reviews(status);
    CREATE INDEX IF NOT EXISTS idx_wer_slug ON wiki_edit_reviews(slug);
    CREATE INDEX IF NOT EXISTS idx_wer_submitter ON wiki_edit_reviews(submitted_by);

    -- 密码重置令牌（token 只存 SHA-256 哈希，原文通过邮件发给用户）
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_prt_user ON password_reset_tokens(user_id);

    -- 用户上传的录像：hash = 原始文件 MD5（天然去重）。
    -- status(queued排队/processing解析中/done完成/failed失败)；summary 为解析器 --summary 输出的列表摘要 JSON。
    -- 文件在 data/replays/<hash>.SC2Replay 与 <hash>.json.gz，见 server/utils/replays.ts。
    CREATE TABLE IF NOT EXISTS replays (
      hash TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'queued',
      error TEXT NOT NULL DEFAULT '',
      uploader_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      file_name TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0,
      json_size INTEGER NOT NULL DEFAULT 0,
      summary TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      parsed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_replays_status ON replays(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_replays_uploader ON replays(uploader_id, created_at);

    -- 录像里每个玩家的战绩：从 replays.summary 拆出，供「玩家对局记录」按句柄查询。
    -- 随 replays 行一起删（ON DELETE CASCADE）；可随时由 summary 重建（rebuildReplayPlayers）。
    -- played_at = 录像里的对局时间（不是上传时间）。won 为 NULL 表示未分胜负（中途结束）。
    CREATE TABLE IF NOT EXISTS replay_players (
      hash TEXT NOT NULL REFERENCES replays(hash) ON DELETE CASCADE,
      pid INTEGER NOT NULL,
      handle TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      role TEXT,
      role_en TEXT,
      team INTEGER,
      won INTEGER,
      mmr_before INTEGER,
      mmr_after INTEGER,
      hero_death_loop INTEGER,
      kills INTEGER,
      hero_damage INTEGER,
      minerals INTEGER,
      gas_fed INTEGER,
      apm INTEGER,
      upgrades INTEGER,
      loops INTEGER,
      map_key TEXT,
      played_at TEXT,
      PRIMARY KEY (hash, pid)
    );
    CREATE INDEX IF NOT EXISTS idx_rp_handle ON replay_players(handle COLLATE NOCASE, played_at);

    -- 录像上传器（KS2ReplayUploader）提交的录像：hash = 文件 MD5，与 replays.hash 同一命名空间。
    -- lucy_status(pending待转发/sending转发中/sent已送达Lucy/rejected拒收/failed放弃)，见 server/utils/uploader.ts。
    -- source：wiki = 经 wiki 转发；direct = 客户端在 wiki 不可用时直连 Lucy，事后补报。
    -- 文件在 data/uploader/<hash>.SC2Replay，送达后保留 UPLOADER_KEEP_DAYS 天供「在 wiki 分析」。
    CREATE TABLE IF NOT EXISTS uploader_submissions (
      hash TEXT PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      file_name TEXT NOT NULL DEFAULT '',
      size INTEGER NOT NULL DEFAULT 0,
      played_at TEXT,
      lucy_status TEXT NOT NULL DEFAULT 'pending',
      lucy_error TEXT NOT NULL DEFAULT '',
      lucy_attempts INTEGER NOT NULL DEFAULT 0,
      next_attempt_at INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'wiki',
      precheck TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      sent_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_us_status ON uploader_submissions(lucy_status, next_attempt_at);
    CREATE INDEX IF NOT EXISTS idx_us_user ON uploader_submissions(user_id, created_at);
  `)

  // ---- 增量列迁移（ALTER TABLE 不支持 IF NOT EXISTS，用 try/catch 保证幂等）----
  try { db.exec(`ALTER TABLE users ADD COLUMN email TEXT DEFAULT ''`) } catch {}
  try { db.exec(`ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0`) } catch {}
  try { db.exec(`CREATE UNIQUE INDEX idx_users_email ON users(email) WHERE email != ''`) } catch {}
  // 录像解析尝试次数：进程崩溃后重启不会对同一录像无限重试（见 server/utils/replays.ts）
  try { db.exec(`ALTER TABLE replays ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0`) } catch {}
  // 上传器「自动生成回放」：0 无 / 1 等待解析队列空闲 / 2 已交给解析队列 / 3 放弃（文件过期或未通过校验）
  try { db.exec(`ALTER TABLE uploader_submissions ADD COLUMN auto_analyze INTEGER NOT NULL DEFAULT 0`) } catch {}
  try { db.exec(`ALTER TABLE uploader_submissions ADD COLUMN auto_analyze_by INTEGER`) } catch {}
  try { db.exec(`ALTER TABLE uploader_submissions ADD COLUMN auto_analyze_at INTEGER NOT NULL DEFAULT 0`) } catch {}
  try { db.exec(`CREATE INDEX IF NOT EXISTS idx_us_auto ON uploader_submissions(auto_analyze, auto_analyze_at)`) } catch {}

  // 封禁：banned_until 为 UTC datetime 文本，'' = 未封禁；'9999-12-31 00:00:00' = 永久。
  // 被封禁用户仍可登录浏览，但一切写操作被 requireUser 拦下（见 server/utils/auth.ts）。
  try { db.exec(`ALTER TABLE users ADD COLUMN banned_until TEXT NOT NULL DEFAULT ''`) } catch {}
  try { db.exec(`ALTER TABLE users ADD COLUMN ban_reason TEXT NOT NULL DEFAULT ''`) } catch {}
  // 最近活跃（带 token 的请求，节流 10 分钟写一次）
  try { db.exec(`ALTER TABLE users ADD COLUMN last_seen_at TEXT`) } catch {}
  // 反馈合并：status = 'duplicate' 时指向保留的那条
  try { db.exec(`ALTER TABLE feedback ADD COLUMN duplicate_of INTEGER`) } catch {}
  // 讨论串最近活动时间，用于「最近更新」排序
  try { db.exec(`ALTER TABLE feedback ADD COLUMN last_activity_at TEXT`) } catch {}

  db.exec(`
    -- 反馈讨论串：kind = comment 普通回复 / status 状态变更事件（meta 存 {"from","to"}）/ merge 合并事件
    CREATE TABLE IF NOT EXISTS feedback_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feedback_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      kind TEXT NOT NULL DEFAULT 'comment',
      content TEXT NOT NULL DEFAULT '',
      meta TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_fr_feedback ON feedback_replies(feedback_id, created_at);

    -- 管理操作日志：谁在何时对什么做了什么。detail 为 JSON 文本。
    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_audit_time ON admin_audit_log(created_at);
    CREATE INDEX IF NOT EXISTS idx_comments_slug ON comments(page_slug, created_at);
  `)

  // 上传器研究留存（见 server/utils/research.ts）：当前同意状态、变更记录、留存的录像（每人每局一条）
  db.exec(`
    CREATE TABLE IF NOT EXISTS research_consent (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      consent INTEGER NOT NULL,
      version INTEGER NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS research_consent_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      consent INTEGER NOT NULL,
      version INTEGER NOT NULL,
      at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS research_replays (
      hash TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (hash, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_rr_user ON research_replays(user_id);
  `)
}
