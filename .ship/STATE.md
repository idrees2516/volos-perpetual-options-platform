# Quant 2.0 ship — state & runbook

## 目标
把本地 11 个 Quant 2.0 提交（集成分支 `feat/quant2-ship` = 76471f2，464 tests green，
tsc 0 errors）推到 GitHub `idrees2516/volos-perpetual-options-platform` 的 main。

## 关键事实
- 本地集成分支：`feat/quant2-ship` = `76471f2388d0981b7530fd984d1f912626dd20c6`
- diff 基准（推送时的 origin/main）：`1c80d91870fcd3e73574fe28e1b97dcc37be1ffd`（PR #26 merge）
- 期望最终树（bootstrap 校验用）：`8b3abf54721d2a60ec6b29cdaec84579fae2c012`
- GIF blob（可抽查）：`2bfb24df64ed06b7da7f8549f7d3400adf07dc87`
- diff 构成：54 文件 = 49 文本（869KB）+ 5 二进制（10.8MB：10MB GIF + 4 张 studio PNG）
- tarball：`.ship/quant2-ship.tar.gz`（10,969,043 字节），
  sha256 `dcbff62d988f07449ed7873777f4d0ca58025d1691946fd7c9fc5e219d8a1e21`
- 重建：`bash .ship/rebuild-tarball.sh`（沙箱 /tmp 被回收后用）

## 已完成（2026-11-27）
- [x] 远端分支 `feat/quant2-ship` 已建（origin/main 副本起步）
- [x] 4/54 载荷文件已通过 MCP 直接推上（普通文件写入正常）：
      vlm-check.mjs, scriptlab/loop/route.ts, live-num.tsx, ai/providers/route.ts
      （远端分支现指向 b9165bc3ada547c42f2d24b8f395e2f5ce8e294c）
- [x] tarball 已验证托管在 tmpfiles.org（60 分钟过期，执行时要重新上传换新链接）
- [x] keep-alive：3000 主应用 HTTP 200

## 阻塞（需要用户动作）
GitHub App（MCP 插件）**对 `.github/workflows/**` 路径写入 403**（缺 Workflows:write 权限），
普通文件写入正常。→ bootstrap workflow 推不上去，10.8MB 二进制也因此无法经 API 交付
（文本全量直推 ≈ 27 万 token，会撑爆会话；二进制内联根本不可能）。

用户修复路径：GitHub → Settings → Applications → 对应 GitHub App（MCP 插件）
→ 确认 volos-perpetual-options-platform 在授权仓库内，且 Workflows 权限 = Read and write。

## 授权后的一键流程（下一轮执行）
1. （如 /tmp 被回收）`bash .ship/rebuild-tarball.sh` 重建 tarball
2. 上传 tmpfiles：`curl -sS -F "file=@/tmp/quant2-ship.tar.gz" https://tmpfiles.org/api/v1/upload`
   → 从返回 HTML/JSON 提取带时间戳签名的直链（形如
   `https://tmpfiles.org/dl/<epoch>.<sig>/<id>/quant2-ship.tar.gz`；注意 /dl/<id>/ 短链会
   302 回 HTML 页，必须用完整带签名 URL）
3. 填模板 `.ship/bootstrap-workflow.template.yml` 的 `__TARBALL_URL__` / `__TARBALL_SHA256__`
4. MCP `push_files` 推到 `feat/quant2-ship`（.github/workflows/quant2-ship-bootstrap.yml）
5. 等 Action 跑完（~2 分钟），`get_commit feat/quant2-ship` 核对：
   树 == 8b3abf54…，GIF blob == 2bfb24df…
6. MCP `create_pull_request`（feat/quant2-ship → main）+ `merge_pull_request`
7. 清理：合并后从 main 删 bootstrap workflow 文件；机器端（instabox key 需用户重新放入
   .env.local——沙箱回收清掉了）停 8899、删 ~/quant2-ship.tar.gz 和 stage-test.txt
8. 更新 worklog、部署验证（3000 应用当前运行的是旧代码，机器 pull + 重建后才含 Quant 2.0）

## 回退选项（用户不想动权限时）
- A. 我分批直推 49 个文本文件（~27 万 token，有会话中断风险），二进制（GIF+4 PNG）仍无法
     上 → 文档图片缺失，不完整。
- B. 用户自己推：下载 tarball 解压到本地 clone 上 commit+push（最完整、无权限要求）。
