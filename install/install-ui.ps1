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
    [switch]$Help,
    [string]$Ref = "main",
    [string]$BaseUrl = "",
    [string]$From = ""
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
start "" "$HtmlPath"
"@
    Set-Content -LiteralPath $Launcher -Value $content -Encoding ASCII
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
        Open-Ui $InstallHtml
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
    Write-Launcher $InstallHtml

    Write-Info "installation: v$remoteVersion -> $InstallDir"
    Write-Info "lanceur: $Launcher"
    Open-Ui $InstallHtml
} finally {
    if (Test-Path -LiteralPath $Temp) {
        Remove-Item -LiteralPath $Temp -Recurse -Force -ErrorAction SilentlyContinue
    }
}
