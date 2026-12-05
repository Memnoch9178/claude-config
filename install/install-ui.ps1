# Installateur Windows de la console claude-config-ui.
#
# Une seule commande :
#   powershell -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.ps1 | iex"
#
# Installation par utilisateur, sans admin, sans secret, sans télémétrie.
# Le script vérifie la version, la taille et l'empreinte SHA-256 avant écriture.
[CmdletBinding()]
param(
    [switch]$Check,
    [switch]$DryRun,
    [switch]$Force,
    [switch]$Uninstall,
    [switch]$Clean,
    [switch]$NoOpen,
    [switch]$Yes,
    [switch]$WithCli,
    [switch]$Help,
    [string]$Ref = "main",
    [string]$BaseUrl = "",
    [string]$From = "",
    [string]$Repo = ""
)

$ErrorActionPreference = "Stop"
$RepoDefault = "Memnoch9178/claude-config"
$HtmlName = "claude-config-ui.html"
$ManifestName = "manifest.json"

if ($env:LOCALAPPDATA) {
    $DataHome = $env:LOCALAPPDATA
} else {
    $DataHome = Join-Path $HOME "AppData/Local"
}
$InstallDir = Join-Path $DataHome "claude-config-ui"
$InstallHtml = Join-Path $InstallDir $HtmlName
$InstallManifest = Join-Path $InstallDir $ManifestName
$Launcher = Join-Path $InstallDir "claude-config-ui.cmd"

function Write-Info([string]$Message) {
    [Console]::Out.WriteLine("install-ui: $Message")
}

function Fail([string]$Message) {
    [Console]::Error.WriteLine("install-ui: $Message")
    exit 2
}

function Show-Usage {
    @"
usage: install-ui.ps1 [options]

  -Check              compare la version installée et la version distante
  -DryRun             affiche les actions sans écrire
  -Force              réinstalle même si la version est identique
  -Uninstall          retire l'installation et le lanceur
  -Clean              retire les anciennes versions conservées
  -NoOpen             n'ouvre pas le navigateur
  -Ref <ref>          branche ou tag à télécharger (défaut : main)
  -BaseUrl <url>      base de téléchargement (tests ou miroir)
  -From <dir>         utilise un répertoire local contenant l'artefact
  -Repo <dir>         dépôt claude-config pour le mode application/CLI
  -WithCli            télécharge le dépôt dans l'installation si -Repo est absent
  -Yes                mode non interactif pour les opérations destructives
  -Help               cette aide

Installation par défaut :
  données : %LOCALAPPDATA%\claude-config-ui
  lanceur : %LOCALAPPDATA%\claude-config-ui\claude-config-ui.cmd

Aucun admin, aucun secret, aucune télémétrie.
"@
}

if ($Help) {
    Show-Usage
    exit 0
}

if (-not $BaseUrl) {
    $BaseUrl = "https://raw.githubusercontent.com/$RepoDefault/$Ref/ui/dist"
}
$BaseUrl = $BaseUrl.TrimEnd("/")

function Get-JsonValue([string]$Path) {
    return Get-Content -LiteralPath $Path -Raw | ConvertFrom-Json
}

function Get-Sha256([string]$Path) {
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Fetch-Artifact([string]$Name, [string]$Destination) {
    if ($From) {
        $local = Join-Path $From $Name
        if (-not (Test-Path -LiteralPath $local)) {
            Fail "artefact local absent: $local"
        }
        Copy-Item -LiteralPath $local -Destination $Destination -Force
        return
    }
    $url = "$BaseUrl/$Name"
    try {
        Invoke-WebRequest -Uri $url -OutFile $Destination -UseBasicParsing
    } catch {
        Fail "téléchargement impossible: $url ($($_.Exception.Message))"
    }
}

function Fetch-DistSupport([string]$Name, [string]$Destination, [string]$ExpectedSha) {
    Fetch-Artifact $Name $Destination
    $actual = (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $ExpectedSha) {
        Fail "empreinte invalide pour $Name : $actual, attendu $ExpectedSha"
    }
}

function Fetch-Support([string]$Name, [string]$Destination, [string]$ExpectedSha) {
    if ($From) {
        $local = Join-Path $From $Name
        if (-not (Test-Path -LiteralPath $local)) {
            $parent = Split-Path -Parent $From
            $local = Join-Path $parent $Name
        }
        if (-not (Test-Path -LiteralPath $local)) {
            Fail "fichier de support introuvable: $local"
        }
        Copy-Item -LiteralPath $local -Destination $Destination -Force
    } else {
        $supportBase = $BaseUrl -replace '/dist/?$', ''
        $url = "$supportBase/$Name"
        try {
            Invoke-WebRequest -Uri $url -OutFile $Destination -UseBasicParsing
        } catch {
            Fail "téléchargement impossible: $url ($($_.Exception.Message))"
        }
    }
    $actual = (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $ExpectedSha) {
        Fail "empreinte invalide pour $Name : $actual, attendu $ExpectedSha"
    }
}

function Open-Ui([string]$Path) {
    if ($NoOpen) { return }
    if (-not (Test-Path -LiteralPath $Path)) {
        Write-Info "fichier absent, ouverture ignorée: $Path"
        return
    }
    Start-Process -FilePath $Path | Out-Null
}

function Write-Launcher([string]$HtmlPath) {
    $content = @"
@echo off
rem claude-config-ui launcher
set "INSTALL=$InstallDir"
set "HTML=$HtmlPath"
set "PROJECT=%CD%"
set "REPO="
set "TARGET="
if exist "%INSTALL%\repo.txt" set /p REPO=<"%INSTALL%\repo.txt"
if exist "%INSTALL%\target.txt" set /p TARGET=<"%INSTALL%\target.txt"
if exist "%INSTALL%\launch.mjs" (
  set "ARGS=--daemon --html "%HTML%" --project "%PROJECT%""
  if defined REPO set "ARGS=%ARGS% --repo "%REPO%""
  if defined TARGET set "ARGS=%ARGS% --target "%TARGET%""
  node "%INSTALL%\launch.mjs" %ARGS%
  exit /b
)
start "" "%HTML%"
"@
    Set-Content -LiteralPath $Launcher -Value $content -Encoding ASCII
}

function Install-CliRepo {
    if (-not $WithCli) { return }
    if (-not $script:Repo) {
        $script:Repo = Join-Path $InstallDir "repo"
    }
    if (Test-Path -LiteralPath $script:Repo) {
        if (-not (Test-Path -LiteralPath $script:Repo -PathType Container)) {
            Fail "dépôt CLI invalide (fichier existant): $script:Repo"
        }
        return
    }
    $parent = Split-Path -Parent $script:Repo
    if ($parent -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    $repoUrl = if ($env:CLAUDE_CONFIG_REPO_URL) { $env:CLAUDE_CONFIG_REPO_URL } else { "https://github.com/$RepoDefault.git" }
    if (Get-Command git -ErrorAction SilentlyContinue) {
        Write-Info "téléchargement du dépôt CLI: $repoUrl ($Ref)"
        & git clone --depth 1 --branch $Ref $repoUrl $script:Repo
        if ($LASTEXITCODE -ne 0) { Fail "clone CLI impossible" }
    } else {
        $archive = Join-Path $Temp "repo.zip"
        $zipUrl = "https://github.com/$RepoDefault/archive/$Ref.zip"
        try {
            Invoke-WebRequest -Uri $zipUrl -OutFile $archive -UseBasicParsing
            Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $Temp "repo-extract") -Force
        } catch {
            Fail "téléchargement CLI impossible: $($_.Exception.Message)"
        }
        $extracted = Get-ChildItem -LiteralPath (Join-Path $Temp "repo-extract") -Directory | Select-Object -First 1
        if (-not $extracted) { Fail "archive CLI vide" }
        Move-Item -LiteralPath $extracted.FullName -Destination $script:Repo -Force
    }
}

if ($Uninstall) {
    if (-not $Yes) {
        $answer = Read-Host "Retirer $InstallDir ? [y/N]"
        if ($answer -notmatch "^(y|Y|yes|YES)$") {
            Write-Info "désinstallation annulée"
            exit 0
        }
    }
    if ($DryRun) {
        Write-Info "simulation: retirerait $InstallDir"
        exit 0
    }
    if (Test-Path -LiteralPath $Launcher) {
        Remove-Item -LiteralPath $Launcher -Force
        Write-Info "lanceur retiré: $Launcher"
    }
    if (Test-Path -LiteralPath $InstallDir) {
        Remove-Item -LiteralPath $InstallDir -Recurse -Force
        Write-Info "installation retirée: $InstallDir"
    } else {
        Write-Info "installation déjà absente: $InstallDir"
    }
    exit 0
}

if ($Clean -and -not $Check) {
    $versions = Join-Path $InstallDir "versions"
    if ($DryRun) {
        Write-Info "simulation: retirerait $versions"
        exit 0
    }
    if (Test-Path -LiteralPath $versions) {
        Remove-Item -LiteralPath $versions -Recurse -Force
        Write-Info "anciennes versions retirées"
    } else {
        Write-Info "aucune ancienne version à retirer"
    }
    if (Test-Path -LiteralPath $InstallDir) {
        Write-Info "installation conservée: $InstallDir"
    }
    exit 0
}

$Temp = Join-Path ([System.IO.Path]::GetTempPath()) ("claude-config-ui-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Temp -Force | Out-Null

try {
    $remoteManifestPath = Join-Path $Temp $ManifestName
    Fetch-Artifact $ManifestName $remoteManifestPath
    if (-not (Test-Path -LiteralPath $remoteManifestPath)) {
        Fail "manifeste absent après téléchargement"
    }
    $remoteManifest = Get-JsonValue $remoteManifestPath
    $remoteVersion = [string]$remoteManifest.version
    $remoteSha = [string]$remoteManifest.sha256
    $remoteBytes = [int64]$remoteManifest.bytes
    $remoteEntry = [string]$remoteManifest.entry
    $remoteServerSha = [string]$remoteManifest.serverSha256
    $remoteLauncherSha = [string]$remoteManifest.launcherSha256
    $remotePwaManifestSha = [string]$remoteManifest.pwaManifestSha256
    $remotePwaSwSha = [string]$remoteManifest.pwaServiceWorkerSha256
    $remotePwaIconSha = [string]$remoteManifest.pwaIconSha256

    if (-not $remoteVersion) { Fail "manifeste sans version" }
    if (-not $remoteSha) { Fail "manifeste sans empreinte sha256" }
    if ($remoteBytes -le 0) { Fail "manifeste sans taille" }
    if ($remoteEntry -ne $HtmlName) { Fail "entrée inattendue: $remoteEntry" }

    $installedVersion = ""
    if (Test-Path -LiteralPath $InstallManifest) {
        try {
            $installedManifest = Get-JsonValue $InstallManifest
            $installedVersion = [string]$installedManifest.version
        } catch {
            $installedVersion = ""
        }
    }

    if ($Check) {
        if (-not $installedVersion) {
            Write-Info "absent: aucune installation dans $InstallDir (distant: v$remoteVersion)"
            exit 1
        }
        if ($installedVersion -eq $remoteVersion) {
            Write-Info "à jour: installé v$installedVersion, distant v$remoteVersion"
            exit 0
        }
        Write-Info "mise à jour disponible: installé v$installedVersion, distant v$remoteVersion"
        exit 1
    }

    if ($DryRun) {
        if ($installedVersion -eq $remoteVersion -and -not $Force) {
            Write-Info "simulation: déjà installé v$installedVersion ; rien à faire"
        } else {
            Write-Info "simulation: installerait v$remoteVersion dans $InstallDir"
        }
        exit 0
    }

    if ($installedVersion -eq $remoteVersion -and -not $Force) {
        Write-Info "déjà installé: v$installedVersion dans $InstallDir"
        Install-CliRepo
        if ($script:Repo -and (Test-Path -LiteralPath $InstallDir)) {
            Set-Content -LiteralPath (Join-Path $InstallDir "repo.txt") -Value $script:Repo -Encoding UTF8
            Write-Info "dépôt CLI mis à jour: $script:Repo"
        }
        if (-not $NoOpen -and (Test-Path -LiteralPath (Join-Path $InstallDir "launch.mjs"))) {
            Start-Process -FilePath $Launcher | Out-Null
        } else {
            Open-Ui $InstallHtml
        }
        exit 0
    }

    $remoteHtmlPath = Join-Path $Temp $HtmlName
    Fetch-Artifact $HtmlName $remoteHtmlPath
    $actualBytes = (Get-Item -LiteralPath $remoteHtmlPath).Length
    if ($actualBytes -ne $remoteBytes) {
        Fail "taille inattendue: $actualBytes octets, attendu $remoteBytes"
    }
    $actualSha = Get-Sha256 $remoteHtmlPath
    if ($actualSha -ne $remoteSha) {
        Fail "empreinte SHA-256 invalide: $actualSha, attendu $remoteSha"
    }

    if ($remoteServerSha -and $remoteLauncherSha) {
        Fetch-Support "bridge.mjs" (Join-Path $Temp "bridge.mjs") $remoteServerSha
        Fetch-Support "launch.mjs" (Join-Path $Temp "launch.mjs") $remoteLauncherSha
    }
    if ($remotePwaManifestSha -and $remotePwaSwSha -and $remotePwaIconSha) {
        Fetch-DistSupport "manifest.webmanifest" (Join-Path $Temp "manifest.webmanifest") $remotePwaManifestSha
        Fetch-DistSupport "sw.js" (Join-Path $Temp "sw.js") $remotePwaSwSha
        Fetch-DistSupport "icon.svg" (Join-Path $Temp "icon.svg") $remotePwaIconSha
    }

    if ($installedVersion -and (Test-Path -LiteralPath $InstallDir)) {
        $oldDir = Join-Path (Join-Path $InstallDir "versions") $installedVersion
        New-Item -ItemType Directory -Path $oldDir -Force | Out-Null
        if (Test-Path -LiteralPath $InstallHtml) {
            Copy-Item -LiteralPath $InstallHtml -Destination (Join-Path $oldDir $HtmlName) -Force
        }
        if (Test-Path -LiteralPath $InstallManifest) {
            Copy-Item -LiteralPath $InstallManifest -Destination (Join-Path $oldDir $ManifestName) -Force
        }
        Write-Info "ancienne version conservée: v$installedVersion"
    }

    New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    Copy-Item -LiteralPath $remoteHtmlPath -Destination $InstallHtml -Force
    Copy-Item -LiteralPath $remoteManifestPath -Destination $InstallManifest -Force
    if ((Test-Path -LiteralPath (Join-Path $Temp "bridge.mjs")) -and (Test-Path -LiteralPath (Join-Path $Temp "launch.mjs"))) {
        Copy-Item -LiteralPath (Join-Path $Temp "bridge.mjs") -Destination (Join-Path $InstallDir "bridge.mjs") -Force
        Copy-Item -LiteralPath (Join-Path $Temp "launch.mjs") -Destination (Join-Path $InstallDir "launch.mjs") -Force
    }
    foreach ($asset in @("manifest.webmanifest", "sw.js", "icon.svg")) {
        $source = Join-Path $Temp $asset
        if (Test-Path -LiteralPath $source) {
            Copy-Item -LiteralPath $source -Destination (Join-Path $InstallDir $asset) -Force
        }
    }
    Install-CliRepo
    if ($script:Repo) {
        Set-Content -LiteralPath (Join-Path $InstallDir "repo.txt") -Value $script:Repo -Encoding UTF8
    } else {
        Remove-Item -LiteralPath (Join-Path $InstallDir "repo.txt") -Force -ErrorAction SilentlyContinue
    }
    Write-Launcher $InstallHtml

    Write-Info "installation: v$remoteVersion -> $InstallDir"
    Write-Info "lanceur: $Launcher"
    if (-not $NoOpen -and (Test-Path -LiteralPath (Join-Path $InstallDir "launch.mjs"))) {
        Start-Process -FilePath $Launcher | Out-Null
    } else {
        Open-Ui $InstallHtml
    }
} finally {
    if (Test-Path -LiteralPath $Temp) {
        Remove-Item -LiteralPath $Temp -Recurse -Force -ErrorAction SilentlyContinue
    }
}
