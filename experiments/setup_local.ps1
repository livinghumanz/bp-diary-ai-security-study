# Isolated toolchain for the experiments on Windows. Nothing is installed system-wide:
#   .venv\                 Python virtual environment with Semgrep
#   .tools\apache-maven-*  portable Maven
#   .tools\trivy\          portable Trivy (dependency scanner, no API key needed)
#   .tools\m2, npm-cache, trivy-cache   caches, so nothing lands in the user profile
#   .claude-config-clean\  separate Claude Code configuration for the experiment runs
# Run once:   powershell -ExecutionPolicy Bypass -File .\setup_local.ps1
# Then in every experiment shell:   . .\env.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Tools = Join-Path $Root ".tools"
New-Item -ItemType Directory -Force $Tools | Out-Null
foreach ($d in @("m2", "npm-cache", "trivy-cache")) { New-Item -ItemType Directory -Force (Join-Path $Tools $d) | Out-Null }
New-Item -ItemType Directory -Force (Join-Path $Root ".claude-config-clean") | Out-Null
New-Item -ItemType Directory -Force (Join-Path $Root "runs") | Out-Null

# 1. Python venv with Semgrep (native Windows support since 2025)
$Venv = Join-Path $Root ".venv"
$VenvPython = Join-Path $Venv "Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "creating venv $Venv"
    python -m venv $Venv
}
Write-Host "installing semgrep into the venv"
& $VenvPython -m pip install --quiet --upgrade pip
& $VenvPython -m pip install --quiet semgrep
& (Join-Path $Venv "Scripts\semgrep.exe") --version

# 2. Portable Maven
$MavenVersion = "3.9.9"
$MavenDir = Join-Path $Tools "apache-maven-$MavenVersion"
if (-not (Test-Path $MavenDir)) {
    $zip = Join-Path $Tools "maven.zip"
    Write-Host "downloading Maven $MavenVersion"
    Invoke-WebRequest "https://archive.apache.org/dist/maven/maven-3/$MavenVersion/binaries/apache-maven-$MavenVersion-bin.zip" -OutFile $zip
    Expand-Archive $zip -DestinationPath $Tools -Force
    Remove-Item $zip
}
& (Join-Path $MavenDir "bin\mvn.cmd") -v | Select-Object -First 1

# 3. Portable Trivy (latest release, windows-64bit zip)
$TrivyDir = Join-Path $Tools "trivy"
if (-not (Test-Path (Join-Path $TrivyDir "trivy.exe"))) {
    $release = Invoke-RestMethod "https://api.github.com/repos/aquasecurity/trivy/releases/latest"
    $version = $release.tag_name.TrimStart("v")
    $asset = $release.assets | Where-Object { $_.name -like "trivy_*_windows-64bit.zip" } | Select-Object -First 1
    if ($null -eq $asset) { throw "no windows-64bit Trivy asset found in release $version" }
    $zip = Join-Path $Tools "trivy.zip"
    Write-Host "downloading Trivy $version"
    Invoke-WebRequest $asset.browser_download_url -OutFile $zip
    New-Item -ItemType Directory -Force $TrivyDir | Out-Null
    Expand-Archive $zip -DestinationPath $TrivyDir -Force
    Remove-Item $zip
}
& (Join-Path $TrivyDir "trivy.exe") --version | Select-Object -First 1

Write-Host ""
Write-Host "done. Next:"
Write-Host "  1. In this shell:  . .\env.ps1"
Write-Host "  2. Once, to log the clean Claude Code config in:  claude   (then /login, then /exit)"
Write-Host "  3. Record versions:  .\tools\record_versions.ps1"
