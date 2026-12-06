#!/bin/bash
# 一键刷新对局数据并部署上线。把原来的手动多步收敛成一条命令：
#
#   fetch_dump.py  →  拉取官方最新 dump（Google Drive，走本地代理）
#                     + 重建 data/{balance.json,stats.db,meta-history.json}
#                       （stats.db 不进 git，只随 pack-local.sh 打包上线）
#                     + 若数据有变化则提交【恰好一条】data commit（不 push）
#   ↓  仅当本次产生了新提交才继续（数据无变化则到此为止，不折腾部署）
#   git push       →  data commit 按项目约定直推 origin/main（无需 PR）
#   pack-local.sh  →  本机 nuxt build 打包（balance/meta-history 是构建时 import，
#                     必须重新 build 才能让新数据进 bundle）
#   deploy         →  SFTP 上传 + 服务器 docker compose 重建并重启
#
# 为什么不能「服务端自动拉」：官方 dump 在 Google Drive，阿里云服务器直连不了，
# 拉取只能在有 VPN 的本地做（见 scripts/fetch_dump.py 注释）。本脚本把本地这一串
# 手动操作变成一条命令，这是当前约束下最省事的形态。
#
# 用法（SSH 密钥 ~/.ssh/ks2_server 登录服务器，见 deploy_paramiko.py）：
#   bash refresh-and-deploy.sh            # 常规：无新 dump 则不部署
#   bash refresh-and-deploy.sh --force    # 强制重下最新 dump 再走全流程
#   bash refresh-and-deploy.sh --no-deploy  # 只刷新+提交+推送，不部署
#
# 透传给 fetch_dump.py 的参数：--force / --no-build / --no-commit（见该脚本）。
#
# 退出码：0 成功或数据无变化；10 工作区不在 main / 有未提交改动，本次跳过（不算失败，
# 计划任务第二天再试）；3 本地有非 data 的未推送提交；4 部署后线上校验失败；其他为出错。
set -euo pipefail
cd "$(dirname "$0")"

KEY="${KS2_SSH_KEY:-$HOME/.ssh/ks2_server}"
[ -f "$KEY" ] || { echo "找不到部署用 SSH 私钥 $KEY（可用 KS2_SSH_KEY 指定）"; exit 2; }
PROXY="${HTTPS_PROXY:-http://127.0.0.1:7890}"   # fetch 和 git push 都走它翻墙
PY="${PY:-python}"

# --no-deploy 是本脚本自己的开关，不能透传给 fetch_dump.py；先把它剥掉。
DEPLOY=1
FETCH_ARGS=()
for a in "$@"; do
  if [ "$a" = "--no-deploy" ]; then DEPLOY=0; else FETCH_ARGS+=("$a"); fi
done

# 安全闸：计划任务和日常开发共用这个工作区。若此刻停在功能分支或有未提交改动，
# 继续跑会把统计提交到错误分支、并把半成品代码打包上线——直接跳过，下次再试。
# （stats.db 等已在 .gitignore 里，不影响判断。）
branch=$(git branch --show-current)
dirty=$(git status --porcelain)
if [ "$branch" != "main" ] || [ -n "$dirty" ]; then
  echo "工作区不满足自动刷新条件（分支=${branch:-detached}，未提交改动 $(printf '%s' "$dirty" | grep -c . || true) 项）——本次跳过。"
  [ -n "$dirty" ] && printf '%s\n' "$dirty" | head -10
  exit 10
fi

before=$(git rev-parse HEAD)

echo "=== 1) 拉取最新 dump + 重建数据 + 提交（无 push） ==="
HTTPS_PROXY="$PROXY" "$PY" scripts/fetch_dump.py "${FETCH_ARGS[@]}"

# 不能只看本次 HEAD 是否移动：计划任务 KS2WikiFetchDump 会独立跑 fetch_dump.py，
# 先一步下载+提交（但不 push）。之后再跑本脚本时 dump 已是最新、HEAD 不动，
# 那条 data commit 就会永远卡在本地。所以改为看「本地是否领先 origin/main」。
git -c http.proxy="$PROXY" -c https.proxy="$PROXY" fetch -q origin main
ahead=$(git rev-list --count origin/main..HEAD)
if [ "$ahead" = "0" ]; then
  echo ""
  echo "数据无变化（本地与 origin/main 一致）——跳过 push / 打包 / 部署。"
  exit 0
fi
# 只自动推送 data commit；混有其他未推送提交时不替人做决定。
non_data=$(git log --format='%h %s' origin/main..HEAD | grep -v '^[0-9a-f]* data: ' || true)
if [ -n "$non_data" ]; then
  echo ""
  echo "本地领先 origin/main 的提交里有非 data 提交，未自动推送："
  echo "$non_data"
  exit 3
fi
if [ "$before" = "$(git rev-parse HEAD)" ]; then
  echo "本次无新 dump，但有 $ahead 条此前（如计划任务）产生、尚未推送的 data commit："
else
  echo "新提交："
fi
git log --oneline origin/main..HEAD

echo ""
echo "=== 2) 推送 data commit 到 origin/main ==="
git -c http.proxy="$PROXY" -c https.proxy="$PROXY" push origin HEAD:main

if [ "$DEPLOY" = "0" ]; then
  echo ""
  echo "--no-deploy：已刷新并推送，未部署。稍后可执行：$PY deploy_paramiko.py deploy"
  exit 0
fi

echo ""
echo "=== 3) 本地构建打包 ==="
bash pack-local.sh

echo ""
echo "=== 4) 部署到线上 ==="
"$PY" deploy_paramiko.py deploy

# deploy 退出码 0 不代表新数据真的上线（曾出现把旧包重发一遍的「假部署」）。
# 用本次 balance.json 的总局数去线上 /balance 页找，找到才算成功；容器启动需要几秒，重试 2 分钟。
echo ""
echo "=== 5) 线上校验 ==="
SITE="${KS2_SITE:-https://wiki.ks2.top}"
games=$("$PY" -c "import json;print(format(json.load(open('data/balance.json',encoding='utf-8'))['global']['games'],','))")
ok=0
for i in $(seq 1 12); do
  if curl -fsS -m 20 "$SITE/balance" 2>/dev/null | grep -q "$games"; then ok=1; break; fi
  sleep 10
done
if [ "$ok" != "1" ]; then
  echo "线上校验失败：$SITE/balance 未出现本次总局数 $games"
  exit 4
fi
echo "线上 /balance 已显示 $games 局。"

echo ""
echo "完成：数据已刷新到 $(git show -s --format=%s HEAD) 并部署上线。"
