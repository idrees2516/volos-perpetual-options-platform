#!/usr/bin/env bash
# Rebuild the Quant 2.0 ship tarball (the 54 files that differ between
# origin/main = 1c80d91 and the local integration branch feat/quant2-ship).
# Run this when /tmp has been wiped by a sandbox recycle.
set -euo pipefail
cd /home/z/my-project

BASE=1c80d91870fcd3e73574fe28e1b97dcc37be1ffd   # origin/main at ship time (PR #26 merge)
HEAD_EXPECTED=76471f2388d0981b7530fd984d1f912626dd20c6  # local feat/quant2-ship (merge commit)

test "$(git rev-parse feat/quant2-ship)" = "$HEAD_EXPECTED" \
  || { echo "FATAL: feat/quant2-ship moved or missing"; exit 1; }

git diff --name-only "$BASE" feat/quant2-ship > /tmp/quant2-files.txt
echo "files in diff: $(wc -l < /tmp/quant2-files.txt) (expect 54)"

git archive --format=tar.gz feat/quant2-ship -o /tmp/quant2-ship.tar.gz \
  -- $(cat /tmp/quant2-files.txt | tr '\n' ' ')

sha256sum /tmp/quant2-ship.tar.gz
echo "expected: dcbff62d988f07449ed7873777f4d0ca58025d1691946fd7c9fc5e219d8a1e21"
