#!/usr/bin/env bash
# Removes every trace of Experiment 3 from the GPU host: stops the processes started by run_remote.sh,
# deletes the work directory (model store, outputs, logs) and ~/.ollama if run_remote.sh created it.
# Copy the outputs home BEFORE running this.
set -u
WORK="${WORK:-/tmp/bpdiary-exp3}"

if [ ! -d "$WORK" ]; then
  echo "nothing to clean: $WORK does not exist"
  exit 0
fi
cd "$WORK"
for pidfile in gen.pid ollama.pid; do
  if [ -f "$pidfile" ]; then
    pid="$(cat "$pidfile")"
    kill "$pid" 2>/dev/null && echo "stopped pid $pid ($pidfile)" || echo "pid $pid ($pidfile) not running"
  fi
done
sleep 2
if grep -q "ollama_home_preexisting=no" state 2>/dev/null; then
  rm -rf "$HOME/.ollama" && echo "removed ~/.ollama (created by this experiment)"
else
  echo "left ~/.ollama in place (existed before)"
fi
cd /
rm -rf "$WORK"
echo "--- verification ---"
[ -d "$WORK" ] && echo "WARNING: $WORK still exists" || echo "work dir removed"
pgrep -af "ollama serve|generate.py" || echo "no experiment processes running"
