#!/usr/bin/env bash
# 一键部署：推送源码到 GitHub 并触发 Actions 云端构建未签名 IPA
# 用法：GITHUB_TOKEN=你的PAT bash deploy.sh [仓库名]
# PAT 需包含 repo 权限（勾 repo 全选即可）。
set -euo pipefail

REPO="${1:-eightd-report-studio}"
OWNER="${GITHUB_OWNER:-0liangliang0}"
TOKEN="${GITHUB_TOKEN:-}"
if [ -z "$TOKEN" ]; then
  echo "请先设置 GITHUB_TOKEN（含 repo 权限的 Personal Access Token）"; exit 1
fi

cd "$(dirname "$0")"
echo "==> 初始化 git 并配置带令牌的 remote"
git init -q 2>/dev/null || true
git config user.name  "8D Studio Builder"
git config user.email "builder@example.com"
git remote remove origin 2>/dev/null || true
git remote add origin "https://${TOKEN}@github.com/${OWNER}/${REPO}.git"

echo "==> 尝试创建远端仓库（若已存在会提示，忽略即可）"
curl -s -o /dev/null -w "create repo http=%{http_code}\n" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  -X POST https://api.github.com/user/repos \
  -d "{\"name\":\"${REPO}\",\"private\":false,\"auto_init\":true}" || true
sleep 2

echo "==> 提交并推送源码"
git add -A
git -c user.name="8D Studio Builder" -c user.email="builder@example.com" \
  commit -m "feat: 8D 报告助手 + Capacitor iOS 未签名 IPA 构建" || true
git branch -M main
git push -u origin main --force

echo "==> 触发 Actions 构建 IPA"
curl -s -o /dev/null -w "dispatch http=%{http_code}\n" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Accept: application/vnd.github+json" \
  -X POST "https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/build-ipa.yml/dispatches" \
  -d '{"ref":"main"}'

echo "完成。请到 https://github.com/${OWNER}/${REPO}/actions 查看构建进度，"
echo "构建完成后在 Releases 页面下载 8DReportAssistant.ipa。"
