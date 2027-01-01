# TARVI - Sprachausgabe mit der Stimme, die Windows mitbringt. Eine Zeile Base64(JSON) hinein, eine Zeile JSON heraus.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$v = @($s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'de*' })
if ($v.Count) { $s.SelectVoice($v[0].VoiceInfo.Name) }
$s.Rate = 1
$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo 22050, ([System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen), ([System.Speech.AudioFormat.AudioChannel]::Mono)
while ($null -ne ($z = [Console]::In.ReadLine())) {
  try {
    $a = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($z)) | ConvertFrom-Json
    $s.SetOutputToWaveFile($a.datei, $f); $s.Speak([string]$a.text); $s.SetOutputToNull()
    [Console]::Out.WriteLine('{"ok":true}')
  } catch { try { $s.SetOutputToNull() } catch {}; [Console]::Out.WriteLine('{"ok":false}') }
}
