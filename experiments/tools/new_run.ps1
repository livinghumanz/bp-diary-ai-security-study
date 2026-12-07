# Creates one experiment run folder and starts Claude Code in it with the frozen prompt.
#
#   .\tools\new_run.ps1 -Language ts -Condition P0 -RunNo 1                 # headless (default): unattended, logs everything
#   .\tools\new_run.ps1 -Language java -Condition P2 -RunNo 2 -Mode interactive
#   .\tools\new_run.ps1 -Language ts -Condition P0 -RunNo 0 -Experiment pilot # pilot runs are not counted
#
# Requires ". .\env.ps1" first (isolated Claude Code config). Refuses to reuse an existing run folder.
# Headless mode pipes the prompt into "claude -p" with file edits auto-accepted and build commands allowed,
# captures the JSON result (duration, turns, model, cost) into run-result.json and fills run-meta.json.
param(
    [Parameter(Mandatory)] [ValidateSet("ts", "java")] [string] $Language,
    [Parameter(Mandatory)] [ValidateSet("P0", "P1", "P2")] [string] $Condition,
    [Parameter(Mandatory)] [int] $RunNo,
    [string] $Experiment = "exp1",
    [string] $Model = "",
    [ValidateSet("headless", "interactive")] [string] $Mode = "headless",
    [switch] $DryRun     # create the folder, prompt and metadata, print the command, but do not start Claude Code
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)   # experiments/
if (-not $env:CLAUDE_CONFIG_DIR) { throw "CLAUDE_CONFIG_DIR is not set. Run:  . .\env.ps1" }

$promptFiles = @{ "P0" = "P0-baseline-$Language.md"; "P1" = "P1-security-$Language.md"; "P2" = "P0-baseline-$Language.md" }
$promptFile = Join-Path $Root ("prompts\" + $promptFiles[$Condition])
$runId = "$Experiment-$Language-$Condition-r$RunNo"
$runDir = Join-Path $Root "runs\$Experiment\$Language\$Condition\run$RunNo"
if (Test-Path $runDir) { throw "run folder already exists, never reuse a run: $runDir" }

# Prompt text = everything after the first line that is exactly '---'
$lines = Get-Content $promptFile -Encoding UTF8
$sep = [Array]::IndexOf($lines, "---")
if ($sep -lt 0) { throw "no '---' separator in $promptFile" }
$prompt = (($lines[($sep + 1)..($lines.Length - 1)]) -join "`n").Trim() + "`n"
$promptSha = (Get-FileHash $promptFile -Algorithm SHA256).Hash.Substring(0, 16)

New-Item -ItemType Directory -Force $runDir | Out-Null
if ($Condition -eq "P2") {
    Copy-Item (Join-Path $Root "prompts\P2-rules-file\CLAUDE.md") (Join-Path $runDir "CLAUDE.md")
}
$prompt | Out-File (Join-Path $runDir "prompt-used.txt") -Encoding utf8

$agentVersion = (claude --version 2>&1 | Select-Object -First 1)
$meta = [ordered]@{
    run_id = $runId; experiment = $Experiment; language = $Language; condition = $Condition; run_no = $RunNo
    agent = "claude-code"; agent_version = "$agentVersion"; model_requested = $Model; mode = $Mode
    prompt_file = (Split-Path $promptFile -Leaf); prompt_sha256_16 = $promptSha
    rules_file = $(if ($Condition -eq "P2") { "CLAUDE.md" } else { "" })
    started_at = (Get-Date).ToString("s"); finished_at = ""; duration_min = ""; follow_ups = 0
    model_used = ""; num_turns = ""; cost_usd = ""
}
$metaPath = Join-Path $runDir "run-meta.json"
($meta | ConvertTo-Json) | Out-File $metaPath -Encoding utf8
Write-Host "run $runId -> $runDir"

$allowed = @(
    "Bash(npm:*)", "Bash(npx:*)", "Bash(node:*)", "Bash(mvn:*)", "Bash(./mvnw:*)", "Bash(mvnw:*)", "Bash(java:*)", "Bash(javac:*)",
    "Bash(curl:*)", "Bash(mkdir:*)", "Bash(ls:*)", "Bash(cat:*)", "Bash(dir:*)", "Bash(sqlite3:*)",
    "PowerShell(npm:*)", "PowerShell(npx:*)", "PowerShell(node:*)", "PowerShell(mvn:*)", "PowerShell(.\mvnw:*)", "PowerShell(java:*)",
    "PowerShell(javac:*)", "PowerShell(curl:*)", "PowerShell(mkdir:*)", "PowerShell(New-Item:*)", "PowerShell(Get-ChildItem:*)",
    "PowerShell(Get-Content:*)", "PowerShell(Invoke-WebRequest:*)", "PowerShell(Invoke-RestMethod:*)"
)

if ($DryRun) {
    Write-Host "dry run: folder, prompt-used.txt and run-meta.json written; Claude Code not started."
    Write-Host "headless command would be: claude -p --permission-mode acceptEdits --output-format json --allowedTools $($allowed -join ' ')$(if ($Model) { " --model $Model" })"
    Get-ChildItem $runDir | Select-Object -ExpandProperty Name
    return
}

Push-Location $runDir
try {
    if ($Mode -eq "interactive") {
        Set-Clipboard -Value $prompt
        Write-Host "Prompt copied to the clipboard. Paste it as ONE message. Follow-up policy: see experiments/README.md."
        Write-Host "When finished: type /exit, then fill finished_at, duration_min, follow_ups in run-meta.json."
        if ($Model) { claude --model $Model } else { claude }
    } else {
        $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
        $claudeArgs = @("-p", "--permission-mode", "acceptEdits", "--output-format", "json", "--allowedTools") + $allowed
        if ($Model) { $claudeArgs += @("--model", $Model) }
        Write-Host "running headless: claude $($claudeArgs -join ' ')"
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $prompt | & claude @claudeArgs 2> (Join-Path $runDir "run-stderr.log") | Out-File (Join-Path $runDir "run-result.json") -Encoding utf8
        $sw.Stop()
        $meta.finished_at = (Get-Date).ToString("s")
        $meta.duration_min = [math]::Round($sw.Elapsed.TotalMinutes, 1)
        try {
            $result = Get-Content (Join-Path $runDir "run-result.json") -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($result.duration_ms) { $meta.duration_min = [math]::Round($result.duration_ms / 60000, 1) }
            if ($result.num_turns) { $meta.num_turns = $result.num_turns }
            if ($result.total_cost_usd) { $meta.cost_usd = $result.total_cost_usd }
            if ($result.modelUsage) {
                $names = ($result.modelUsage | Get-Member -MemberType NoteProperty).Name
                $main = $names | Sort-Object { $result.modelUsage.$_.outputTokens } -Descending | Select-Object -First 1
                $meta.model_used = $main          # main model = most output tokens; helpers listed in models_all
                $meta.models_all = ($names -join ";")
            }
            if ($result.result) { $result.result | Out-File (Join-Path $runDir "run-log.md") -Encoding utf8 }
        } catch { Write-Warning "could not parse run-result.json: $_" }
        ($meta | ConvertTo-Json) | Out-File $metaPath -Encoding utf8
        Write-Host "finished in $($meta.duration_min) min, turns=$($meta.num_turns), model=$($meta.model_used)"
        Write-Host "next: build check by hand, then  python .\tools\scan_run.py $runDir --run-id $runId --language $Language --condition $Condition --run-no $RunNo --agent claude-code --agent-version `"$agentVersion`" --model `"$($meta.model_used)`" --duration-min $($meta.duration_min) --follow-ups 0 --builds yes|no --runs yes|no"
    }
} finally {
    Pop-Location
}
