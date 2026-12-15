# Prepare la version a publier (dossier + zip), sans les outils ni le README.
# Usage : powershell -ExecutionPolicy Bypass -File tools\publish.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$out  = Join-Path $root 'livraison'
$site = Join-Path $out 'tazkya-site'
$zip  = Join-Path $out 'tazkya-site.zip'
$utf8 = New-Object Text.UTF8Encoding $false

if (Test-Path $site) { Remove-Item $site -Recurse -Force -Confirm:$false }
if (Test-Path $zip)  { Remove-Item $zip -Force -Confirm:$false }
New-Item -ItemType Directory -Force $site | Out-Null

Copy-Item (Join-Path $root 'app.js') $site
foreach ($d in 'data', 'pages', 'pdf') { Copy-Item (Join-Path $root $d) $site -Recurse }
Get-ChildItem (Join-Path $site 'pages') -Filter '*-cover.jpg' | Remove-Item -Force -Confirm:$false  # non affichees

# La balise claude:search ne sert qu'a l'ancienne version : retiree de la copie publiee.
$html = [IO.File]::ReadAllText((Join-Path $root 'index.html'))
$html = [regex]::Replace($html, '<meta name="claude:search"[^>]*>\r?\n', '')
[IO.File]::WriteAllText((Join-Path $site 'index.html'), $html, $utf8)

# Zip avec des chemins en "/" (Compress-Archive de PowerShell 5.1 met des "\").
$z = [IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  Get-ChildItem $site -Recurse -File | ForEach-Object {
    $name = $_.FullName.Substring($site.Length + 1).Replace('\', '/')
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $_.FullName, $name) | Out-Null
  }
} finally { $z.Dispose() }
Write-Host "Pret : $zip"
