# TARVI - lokale Spracherkennung unter Windows einrichten (faster-whisper, laeuft danach ohne Internet). Ohne Administrator, alles in einem eigenen Ordner.
param([Parameter(Mandatory)][string]$Ziel, [string]$Modell = 'small')
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
function Lauf([string]$p, [string[]]$a) { $ErrorActionPreference = 'Continue'; & $p @a 2>&1 | ForEach-Object { "$_" }; $c = $LASTEXITCODE; $ErrorActionPreference = 'Stop'; if ($c) { throw "Fehler $c bei $(Split-Path $p -Leaf)" } }
New-Item -ItemType Directory -Force $Ziel | Out-Null
# Frische Windows-Rechner haben die Laufzeit von Visual C++ nicht. pip legt sie in den Ordner Scripts, dort sucht die Spracherkennung nicht: also daneben legen
function Laufzeit([string]$v) { $c = Join-Path $v 'Lib\site-packages\ctranslate2'; Get-ChildItem (Join-Path $v 'Scripts\*'), (Join-Path $v '*') -Include 'msvcp140*.dll', 'vcruntime140*.dll', 'vcomp140.dll', 'concrt140.dll' | Copy-Item -Destination $c -Force }
$uv = Join-Path $Ziel 'uv\uv.exe'
if (-not (Test-Path $uv)) {
  'Lade den Einrichter'
  $z = Join-Path $Ziel 'uv.zip'; $a = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'aarch64' } else { 'x86_64' }; $u = "https://github.com/astral-sh/uv/releases/latest/download/uv-$a-pc-windows-msvc.zip"
  Invoke-WebRequest -UseBasicParsing $u -OutFile $z
  $soll = (Invoke-WebRequest -UseBasicParsing "$u.sha256").Content; if ($soll -is [byte[]]) { $soll = [Text.Encoding]::ASCII.GetString($soll) }
  if ((Get-FileHash $z -Algorithm SHA256).Hash -ne $soll.Trim().Split(' ')[0]) { Remove-Item $z; throw 'Die geladene Datei ist beschaedigt.' }
  Expand-Archive $z (Join-Path $Ziel 'uv') -Force; Remove-Item $z
}
$env:UV_PYTHON_INSTALL_DIR = Join-Path $Ziel 'python'; $env:UV_CACHE_DIR = Join-Path $Ziel 'cache'; $env:UV_NO_PROGRESS = '1'; $env:UV_LINK_MODE = 'copy'
$py = Join-Path $Ziel 'neu\Scripts\python.exe'
'Lade Python'; Lauf $uv @('venv', '--quiet', '--clear', '--python', '3.12', '--python-preference', 'only-managed', (Join-Path $Ziel 'neu'))
'Lade die Spracherkennung'; Lauf $uv @('pip', 'install', '--quiet', '--python', $py, 'faster-whisper>=1.1', 'msvc-runtime')
Laufzeit (Join-Path $Ziel 'neu')
'Lade das Sprachmodell'; $env:HF_HUB_DISABLE_SYMLINKS_WARNING = '1'; $env:HF_HUB_DISABLE_PROGRESS_BARS = '1'
Lauf $py @('-c', "from faster_whisper import WhisperModel; WhisperModel('$Modell', device='cpu', compute_type='int8'); print('Modell bereit')")
# Erst jetzt gilt es als eingerichtet: ein halber Stand wird nie benutzt
Lauf $uv @('venv', '--quiet', '--clear', '--python', '3.12', '--python-preference', 'only-managed', (Join-Path $Ziel 'venv'))
Lauf $uv @('pip', 'install', '--quiet', '--python', (Join-Path $Ziel 'venv\Scripts\python.exe'), 'faster-whisper>=1.1', 'msvc-runtime')
Laufzeit (Join-Path $Ziel 'venv')
Remove-Item (Join-Path $Ziel 'neu'), (Join-Path $Ziel 'cache') -Recurse -Force -ErrorAction SilentlyContinue
'Spracheingabe eingerichtet.'
