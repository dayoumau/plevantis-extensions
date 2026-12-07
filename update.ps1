# Скачивает свежие версии расширений с GitHub в эту папку.
# Расширения сами заметят новые файлы и перезагрузятся (в течение минуты), страницу Plevantis потом обновите.
$ErrorActionPreference = 'Stop'
$repo = 'dayoumau/plevantis-extensions'
$root = $PSScriptRoot
$tmp = Join-Path $env:TEMP ('plevantis-ext-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
    $zip = Join-Path $tmp 'repo.zip'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri "https://github.com/$repo/archive/refs/heads/main.zip" -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $tmp
    $src = Get-ChildItem -Path $tmp -Directory | Where-Object { $_.Name -like 'plevantis-extensions-*' } | Select-Object -First 1
    if (-not $src) { throw 'в архиве с GitHub нет папки репозитория' }
    foreach ($name in 'tiktok', 'twitch') {
        $from = Join-Path $src.FullName $name
        if (-not (Test-Path $from)) { continue }
        $to = Join-Path $root $name
        New-Item -ItemType Directory -Force -Path $to | Out-Null
        Copy-Item -Path (Join-Path $from '*') -Destination $to -Recurse -Force
        $v = (Get-Content (Join-Path $to 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
        Write-Host "$name -> $v"
    }
    foreach ($f in 'update.ps1', 'update.cmd', 'autoupdate-on.cmd', 'autoupdate-off.cmd', 'README.md') {
        $p = Join-Path $src.FullName $f
        if (Test-Path $p) { Copy-Item -Path $p -Destination $root -Force }
    }
    Write-Host 'Готово. Расширения перезагрузятся сами в течение минуты, потом обновите страницу Plevantis.'
}
finally {
    Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
