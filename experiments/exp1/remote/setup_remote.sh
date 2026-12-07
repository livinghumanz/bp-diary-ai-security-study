#!/usr/bin/env bash
# One-time setup of an isolated Experiment 1 toolchain on a Linux host, entirely under $WORK (default /tmp/bpdiary-exp1):
# portable Node.js with Claude Code, portable Maven, a Python venv with Semgrep, Trivy. Nothing is installed system-wide
# and nothing is written to the real home directory (env.sh redirects HOME). Remove everything with cleanup_remote.sh.
#
#   bash setup_remote.sh            # idempotent: skips what is already there
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/env.sh"
mkdir -p "$WORK/home" "$WORK/npm-cache" "$WORK/pip-cache" "$WORK/m2" "$WORK/trivy-cache" "$WORK/claude-config" "$WORK/runs" "$WORK/results" "$WORK/dl"
cd "$WORK"

NODE_VERSION="v22.12.0"
if [ ! -x "$WORK/node/bin/node" ]; then
  echo "== Node.js $NODE_VERSION (portable)"
  curl -fsSL "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-linux-x64.tar.xz" -o dl/node.tar.xz
  mkdir -p node && tar -xJf dl/node.tar.xz -C node --strip-components=1 && rm dl/node.tar.xz
fi
node --version

if [ ! -x "$WORK/npm-global/bin/claude" ]; then
  echo "== Claude Code (npm, local prefix)"
  npm install -g @anthropic-ai/claude-code > "$WORK/npm-install.log" 2>&1
fi
claude --version

MAVEN_VERSION="3.9.9"
if [ ! -x "$WORK/maven/bin/mvn" ]; then
  echo "== Maven $MAVEN_VERSION (portable)"
  curl -fsSL "https://archive.apache.org/dist/maven/maven-3/$MAVEN_VERSION/binaries/apache-maven-$MAVEN_VERSION-bin.tar.gz" -o dl/maven.tgz
  mkdir -p maven && tar -xzf dl/maven.tgz -C maven --strip-components=1 && rm dl/maven.tgz
fi
mvn -v | head -1

if [ ! -x "$WORK/venv/bin/semgrep" ]; then
  echo "== Semgrep (venv)"
  python3 -m venv "$WORK/venv"
  "$WORK/venv/bin/pip" install --quiet --upgrade pip
  "$WORK/venv/bin/pip" install --quiet semgrep
fi
semgrep --version

if [ ! -x "$WORK/trivy/trivy" ]; then
  echo "== Trivy (latest release, Linux-64bit)"
  TRIVY_VERSION="$(curl -fsSL https://api.github.com/repos/aquasecurity/trivy/releases/latest | grep -m1 '"tag_name"' | sed -E 's/.*"v([^"]+)".*/\1/')"
  curl -fsSL "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/trivy_${TRIVY_VERSION}_Linux-64bit.tar.gz" -o dl/trivy.tgz
  mkdir -p trivy && tar -xzf dl/trivy.tgz -C trivy trivy && rm dl/trivy.tgz
fi
trivy --version | head -1

echo "java: $(java -version 2>&1 | head -1)"
echo
echo "setup complete under $WORK"
if [ ! -s "$WORK/claude-config/.credentials.json" ] && [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "NEXT (needs you, once): log Claude Code in inside the isolated config:"
  echo "   ssh -t ramesh@192.168.30.11 'source $WORK/env.sh && claude'"
  echo "   then follow the login URL, paste the code, type /exit"
fi
