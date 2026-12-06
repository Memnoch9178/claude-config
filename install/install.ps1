# Installateur Windows — delegue toute la logique a tools/lifecycle.mjs.
# Par defaut : simulation. Aucune elevation de privileges, aucun push.
param(
    [switch]$Apply,
    [switch]$FromGitHub,
    [switch]$NoPlugin,
    [switch]$Help,
    [string]$Ref = "",
    [string]$Profile = "developer",
    [string]$Target = "",
    [string]$Machine = "",
    [string]$RepoUrl = "",
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$Rest
)

$ErrorActionPreference = "Stop"

if (-not $RepoUrl) {
    $RepoUrl = if ($env:CLAUDE_CONFIG_REPO_URL) { $env:CLAUDE_CONFIG_REPO_URL } else { "https://github.com/Memnoch9178/claude-config.git" }
}

function Show-Usage {
    @"
usage: install/install.ps1 [options]

  -Apply             ecrit la configuration (sinon simulation)
  -NoPlugin          n'installe pas le plugin GPLMS (installe par defaut)
  -FromGitHub        clone le depot distant dans un repertoire temporaire
  -Ref <ref>         branche ou tag a cloner (avec -FromGitHub)
  -Profile <nom>     profil de settings (defaut : developer)
  -Machine <nom>     surcharge machine (facultatif)
  -Target <dir>      repertoire cible (defaut : $env:CLAUDE_CONFIG_DIR ou $HOME\.claude)
  -Help              cette aide

L'installateur delegue au cycle de vie : node tools/lifecycle.mjs.
Il ne fait aucun push, aucune elevation de privileges et n'installe pas
Claude Code lui-meme.
"@
}

if ($Help -or ($Rest -contains "--help") -or ($Rest -contains "-h")) {
    Show-Usage
    exit 0
}
if ($Rest -and $Rest.Count -gt 0) {
    [Console]::Error.WriteLine("install: option inconnue: $($Rest -join ' ')")
    exit 2
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $scriptDir
$temp = $null

foreach ($command in @("node", "git", "python")) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        [Console]::Error.WriteLine("install: $command requis")
        exit 3
    }
}

if ($FromGitHub) {
    $temp = Join-Path $env:TEMP ("claude-config-install-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $temp | Out-Null
    $cloneArgs = @("clone", "--depth", "1")
    if ($Ref) { $cloneArgs += @("--branch", $Ref) }
    $cloneArgs += @($RepoUrl, (Join-Path $temp "repo"))
    git @cloneArgs
    $root = Join-Path $temp "repo"
}

if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    Write-Warning "install: Claude Code absent du PATH ; l'installer d'abord"
    if ($Apply) { exit 3 }
}

if (-not $Target) {
    $Target = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
}

Write-Host "install: referentiel $root, cible $Target, profil $Profile, apply=$Apply"

& node (Join-Path $root "tools/lifecycle.mjs") doctor --repo $root --target $Target --json
$doctorStatus = $LASTEXITCODE
if ($doctorStatus -eq 2) {
    [Console]::Error.WriteLine("install: diagnostic en erreur ; corriger avant de deployer")
    exit 2
}

$deployArgs = @(
    (Join-Path $root "tools/lifecycle.mjs"),
    "deploy",
    "--root", $root,
    "--os", "windows",
    "--profile", $Profile,
    "--target", $Target
)
if ($Machine) { $deployArgs += @("--machine", $Machine) }
if ($Apply) { $deployArgs += @("--apply", "--with-hooks", "--with-agents", "--with-claude-md", "--with-rules", "--with-skills") }

& node @deployArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($Apply -and -not $NoPlugin) {
    $pluginSource = if ($FromGitHub) { $RepoUrl } else { $root }
    $previousConfigDir = $env:CLAUDE_CONFIG_DIR
    $env:CLAUDE_CONFIG_DIR = $Target
    foreach ($pluginName in @("gplms", "headless-browser")) {
        Write-Host "install: installation du plugin $pluginName depuis $pluginSource"
        & node (Join-Path $root "plugins/gplms/scripts/lifecycle.mjs") install --plugin $pluginName --source $pluginSource --scope user --json
        $pluginStatus = $LASTEXITCODE
        if ($pluginStatus -ne 0) {
            if ($previousConfigDir) { $env:CLAUDE_CONFIG_DIR = $previousConfigDir } else { Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue }
            [Console]::Error.WriteLine("install: installation du plugin $pluginName echouee")
            exit 2
        }
    }
    if ($previousConfigDir) { $env:CLAUDE_CONFIG_DIR = $previousConfigDir } else { Remove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue }
}
exit 0
