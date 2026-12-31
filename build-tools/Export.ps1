param([string]$Editor = 'C:\Program Files\Unity 6000.7.1f1\Editor')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot
$src = Join-Path $projectRoot 'Lighthouse'
$web = Join-Path $projectRoot 'unity'
$bin = Join-Path $projectRoot 'compiler'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
$sdk = Join-Path $Editor 'Data\DotNetSdk'
$dotnet = Join-Path $sdk 'dotnet.exe'
$csc = Get-ChildItem "$sdk\sdk\*\Roslyn\bincore\csc.dll" | Select-Object -First 1
$managed = Join-Path $Editor 'Data\Managed\UnityEngine'
$net = Get-ChildItem "$sdk\shared\Microsoft.NETCore.App" -Directory | Sort-Object Name -Descending | Select-Object -First 1
$libs = Get-ChildItem $net.FullName -Filter '*.dll' | Where-Object { $_.Name -like 'System.*' -and $_.Name -notlike '*.Native.dll' -or $_.Name -eq 'netstandard.dll' }
$refs = $libs | ForEach-Object { '/reference:"' + $_.FullName + '"' }
$refs += '/reference:"' + $managed + '\UnityEngine.CoreModule.dll"'
$refs += '/reference:"' + $managed + '\UnityEngine.ManagedKernelModule.dll"'
$refs | Set-Content "$bin\refs.rsp" -Encoding utf8
& $dotnet $csc.FullName /nologo /target:exe "/out:$bin\Export.dll" "@$bin\refs.rsp" "$src\Assets\BeaconArt.cs" "$PSScriptRoot\Export.cs"
if ($LASTEXITCODE -ne 0) { throw 'Geometry compiler failed.' }
Copy-Item -LiteralPath "$managed\UnityEngine.CoreModule.dll" -Destination $bin -Force
Copy-Item -LiteralPath "$managed\UnityEngine.ManagedKernelModule.dll" -Destination $bin -Force
@{ runtimeOptions = @{framework=@{name="Microsoft.NETCore.App";version=$net.Name};tfm="net10.0"} } | ConvertTo-Json -Depth 4 | Set-Content "$bin\Export.runtimeconfig.json" -Encoding utf8
& $dotnet "$bin\Export.dll" $web
if ($LASTEXITCODE -ne 0) {throw 'Geometry export failed.'}
Get-ChildItem -Path "$web\*.bin" | Select-Object Name,Length

