# Writes the exact tool versions used for the experiments to results/tool-versions.md. Run after ". .\env.ps1".
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$out = Join-Path $Root "results\tool-versions.md"
function Get-Ver($name, $cmd) {
    try { $v = (Invoke-Expression $cmd 2>&1 | Select-Object -First 1); if ($null -eq $v) { $v = "n/a" } } catch { $v = "not installed" }
    "| $name | $v |"
}
$lines = @(
    "# Tool versions (recorded $(Get-Date -Format 'yyyy-MM-dd HH:mm'))",
    "",
    "| Tool | Version |",
    "|---|---|",
    (Get-Ver "Claude Code" "claude --version"),
    (Get-Ver "Node.js" "node --version"),
    (Get-Ver "npm" "npm --version"),
    (Get-Ver "Java" "cmd /c java -version 2>&1"),
    (Get-Ver "Maven" "mvn -v"),
    (Get-Ver "Python (venv)" "python --version"),
    (Get-Ver "Semgrep" "semgrep --version"),
    (Get-Ver "Trivy" "trivy --version"),
    "",
    "Semgrep packs: p/owasp-top-ten, p/default, p/typescript, p/javascript, p/nodejs (TS runs); p/owasp-top-ten, p/default, p/java (Java runs).",
    "SonarQube: fill in edition and analysis date here.",
    "Claude Code model for Experiment 1: fill in the exact model id shown in run-result.json.",
    "Ollama / model for Experiment 3: see exp3/out/manifest.csv and exp3/README.md."
)
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
$lines | Out-File $out -Encoding utf8
Get-Content $out
