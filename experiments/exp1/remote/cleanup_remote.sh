#!/usr/bin/env bash
# Removes the whole Experiment 1 installation from the Linux host. Copy $WORK/runs and $WORK/results home FIRST:
#   scp -r HOST:/tmp/bpdiary-exp1/runs/exp1 experiments/runs/
#   scp -r HOST:/tmp/bpdiary-exp1/results experiments/results-remote
set -u
WORK="${WORK:-/tmp/bpdiary-exp1}"
[ -d "$WORK" ] || { echo "nothing to clean: $WORK does not exist"; exit 0; }
pkill -f "run_exp1_remote.sh" 2>/dev/null && echo "stopped runner"
pkill -f "$WORK/npm-global" 2>/dev/null && echo "stopped claude processes"
sleep 2
rm -rf "$WORK"
echo "--- verification ---"
[ -d "$WORK" ] && echo "WARNING: $WORK still exists" || echo "work dir removed"
pgrep -af "claude|run_exp1" | grep -v pgrep || echo "no experiment processes running"
