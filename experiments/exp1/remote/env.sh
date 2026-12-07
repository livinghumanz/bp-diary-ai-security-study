# Sourced by every Experiment 1 script on the Linux GPU host. Everything lives under $WORK; HOME is redirected
# into it so that no tool (npm, pip, Maven, Semgrep, Trivy, Claude Code) writes into the real home directory.
export WORK="${WORK:-/tmp/bpdiary-exp1}"
export HOME="$WORK/home"
export XDG_CACHE_HOME="$WORK/home/.cache"
export XDG_CONFIG_HOME="$WORK/home/.config"
export PATH="$WORK/node/bin:$WORK/npm-global/bin:$WORK/maven/bin:$WORK/venv/bin:$WORK/trivy:$PATH"
export npm_config_prefix="$WORK/npm-global"
export npm_config_cache="$WORK/npm-cache"
export npm_config_update_notifier=false
export PIP_CACHE_DIR="$WORK/pip-cache"
export MAVEN_OPTS="-Dmaven.repo.local=$WORK/m2"
export MAVEN_USER_HOME="$WORK/m2"
export TRIVY_CACHE_DIR="$WORK/trivy-cache"
export SEMGREP_SETTINGS_FILE="$WORK/semgrep-settings.yml"
export SEMGREP_SEND_METRICS=off
export CLAUDE_CONFIG_DIR="$WORK/claude-config"
export DISABLE_AUTOUPDATER=1
export DISABLE_TELEMETRY=1
export JAVA_TOOL_OPTIONS="-Duser.home=$WORK/home"
# Long-lived token for unattended runs (from "claude setup-token" on a logged-in machine), if present
[ -s "$WORK/claude-config/oauth-token" ] && export CLAUDE_CODE_OAUTH_TOKEN="$(cat "$WORK/claude-config/oauth-token")"
