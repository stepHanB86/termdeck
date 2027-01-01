# TARVI - Umgebung fuer die Terminals: UTF-8, aktueller Ordner fuer TARVI sichtbar, Startbefehle aus Dateien
param([string]$Ordner)
$global:TarviStart = $Ordner
$u = New-Object System.Text.UTF8Encoding $false
try { [Console]::InputEncoding = $u; [Console]::OutputEncoding = $u } catch {}
$global:OutputEncoding = $u
function global:tarvi([string]$n) { & (Join-Path $global:TarviStart "$n.ps1") }
function global:prompt {
  $p = (Get-Location -PSProvider FileSystem).ProviderPath
  try { [Environment]::CurrentDirectory = $p } catch {}
  "$($p.Replace($env:USERPROFILE, '~'))> "
}
# Startbefehle von TARVI gehoeren nicht in den Verlauf
try { Set-PSReadLineOption -AddToHistoryHandler { param($z) -not ($z -match '^\s') } -ErrorAction Stop } catch {}
# Schalter wie --version sind sonst auf dunklem Grund kaum zu lesen
try { $e = [char]27; Set-PSReadLineOption -Colors @{ Parameter = "$e[38;2;150;160;178m"; Operator = "$e[38;2;150;160;178m" } -ErrorAction Stop } catch {}
