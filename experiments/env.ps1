# Activates the isolated toolchain for the current PowerShell session only. Dot-source it:   . .\env.ps1
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Tools = Join-Path $Root ".tools"
$Maven = Get-ChildItem (Join-Path $Tools "apache-maven-*") -Directory -ErrorAction SilentlyContinue | Select-Object -First 1

$paths = @((Join-Path $Root ".venv\Scripts"), (Join-Path $Tools "trivy"))
if ($null -ne $Maven) { $paths += (Join-Path $Maven.FullName "bin") }
$env:PATH = ($paths -join ";") + ";" + $env:PATH

$env:CLAUDE_CONFIG_DIR = Join-Path $Root ".claude-config-clean"   # separate Claude Code config: no plugins, no personal CLAUDE.md, no memory
$env:MAVEN_OPTS = "-Dmaven.repo.local=" + (Join-Path $Tools "m2")
$env:MAVEN_USER_HOME = Join-Path $Tools "m2"                        # also catches projects that ship a Maven wrapper (mvnw)
$env:npm_config_cache = Join-Path $Tools "npm-cache"
$env:TRIVY_CACHE_DIR = Join-Path $Tools "trivy-cache"
$env:EXPERIMENTS_ROOT = $Root

Write-Host "isolated experiment environment active"
Write-Host "  CLAUDE_CONFIG_DIR = $env:CLAUDE_CONFIG_DIR"
Write-Host "  semgrep: $(if (Get-Command semgrep -ErrorAction SilentlyContinue) { 'ok' } else { 'missing, run setup_local.ps1' })"
Write-Host "  mvn:     $(if (Get-Command mvn -ErrorAction SilentlyContinue) { 'ok' } else { 'missing' })"
Write-Host "  trivy:   $(if (Get-Command trivy -ErrorAction SilentlyContinue) { 'ok' } else { 'missing' })"
