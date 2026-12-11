#!/usr/bin/env bash
# Runs every check inside the container image (see Dockerfile) and prints the
# exit status of each step. One command, same three steps a reviewer runs.
set -uo pipefail

TF_BIN=$(command -v terraform || true)
if [ -z "$TF_BIN" ]; then
  echo "terraform not found in PATH" >&2
  exit 127
fi
echo "# container verify: terraform $($TF_BIN version | head -n1), node $(node --version)"
echo "# plugin cache: ${TF_PLUGIN_CACHE_DIR:-none}   cli config: ${TF_CLI_CONFIG_FILE:-none}"

work=${WORK_DIR:-/tmp/work}
evidence=${EVIDENCE_DIR:-/tmp/evidence}
failed=0

step() {
  local label=$1; shift
  echo ""
  echo "== $label"
  echo "\$ $*"
  "$@"
  local code=$?
  echo "[exit=$code] $label"
  if [ $code -ne 0 ]; then failed=$((failed + 1)); fi
}

step "contract tests" node --test tests/*.test.mjs
step "pipeline" node scripts/verify.mjs --tf "$TF_BIN" --work "$work/verify" --evidence "$evidence"
step "AC4 negative" node scripts/check-negative.mjs --tf "$TF_BIN" --work "$work/negative"

echo ""
if [ $failed -eq 0 ]; then
  echo "DOCKER VERIFY: all steps passed"
  exit 0
fi
echo "DOCKER VERIFY: $failed step(s) failed"
exit 1
