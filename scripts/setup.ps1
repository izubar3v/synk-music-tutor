$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot/..
python -m venv .synk-env
$index = if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { 'cu128' } else { 'cpu' }
.synk-env\Scripts\python.exe -m pip install --no-cache-dir torch==2.8.0 torchaudio==2.8.0 --index-url "https://download.pytorch.org/whl/$index" --extra-index-url https://pypi.org/simple
.synk-env\Scripts\python.exe -m pip install numpy
New-Item .synk-models -ItemType Directory -Force | Out-Null
$weight = '.synk-models/hdemucs_high_trained.pt'
if (!(Test-Path $weight)) {curl.exe -fLsS https://download.pytorch.org/torchaudio/models/hdemucs_high_trained.pt -o $weight}
if ((Get-FileHash $weight).Hash -ne 'A004B2790D73FFEAA535DB458A1A79B539DFDBAFBCCC31F275D07E632EBD7816') {throw 'Model checksum mismatch'}
Get-Command ffmpeg

