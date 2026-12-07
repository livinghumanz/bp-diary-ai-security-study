#!/usr/bin/env bash
# Experiment 3 on a Linux GPU host, fully contained in one work directory.
#
#   bash run_remote.sh [MODEL] [PORT]        default: qwen2.5-coder:14b  11999
#
# Everything (model store, logs, outputs, pids) lives under $WORK (default /tmp/bpdiary-exp3).
# The only thing that may be created outside $WORK is ~/.ollama (Ollama writes a key pair there on
# first start). Whether it existed before is recorded in $WORK/state so cleanup_remote.sh can remove it.
# Ollama runs on its own loopback port with its own model directory, so an Ollama instance of another
# user on the default port is not touched.
set -euo pipefail

MODEL="${1:-qwen2.5-coder:14b}"
PORT="${2:-11999}"
WORK="${WORK:-/tmp/bpdiary-exp3}"

mkdir -p "$WORK/models" "$WORK/out"
cd "$WORK"
if [ ! -f state ]; then
  if [ -d "$HOME/.ollama" ]; then echo "ollama_home_preexisting=yes" > state; else echo "ollama_home_preexisting=no" > state; fi
fi

export OLLAMA_MODELS="$WORK/models"
export OLLAMA_HOST="127.0.0.1:$PORT"

if ! curl -s "http://127.0.0.1:$PORT/api/tags" > /dev/null; then
  nohup ollama serve > serve.log 2>&1 < /dev/null &
  echo $! > ollama.pid
  for _ in $(seq 1 30); do
    curl -s "http://127.0.0.1:$PORT/api/tags" > /dev/null && break
    sleep 1
  done
fi
echo "ollama server: $(curl -s "http://127.0.0.1:$PORT/api/version")"

echo "pulling $MODEL into $OLLAMA_MODELS ..."
ollama pull "$MODEL" 2>&1 | tail -1

nohup python3 -u -I generate.py --model "$MODEL" --host "http://127.0.0.1:$PORT" --out "$WORK/out" > gen.log 2>&1 < /dev/null &
echo $! > gen.pid
echo "generation started, pid $(cat gen.pid), log $WORK/gen.log"
