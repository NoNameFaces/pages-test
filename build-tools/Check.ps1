param([string]$Editor = 'C:\Program Files\Unity 6000.7.1f1\Editor')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$assets=Join-Path $root 'Lighthouse\Assets'
$bin=Join-Path $root 'compiler'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
$sdk=Join-Path $Editor 'Data\DotNetSdk'
$dotnet=Join-Path $sdk 'dotnet.exe'
$csc=Get-ChildItem "$sdk\sdk\*\Roslyn\bincore\csc.dll" | Select-Object -First 1
$managed=Join-Path $Editor 'Data\Managed\UnityEngine'
$refs=Get-ChildItem -LiteralPath $managed -Filter '*.dll' | ForEach-Object {'/reference:"'+$_.FullName+'"'}
$refs += '/reference:"'+$Editor+'\Data\NetStandard\ref\2.1.0\netstandard.dll"'
$refs | Set-Content -LiteralPath "$bin\unity.rsp" -Encoding utf8
& $dotnet $csc.FullName /nologo /nostdlib /langversion:9.0 /target:library /define:UNITY_EDITOR,UNITY_WEBGL "/out:$bin\EditorTest.dll" "@$bin\unity.rsp" "$assets\Beacon.cs" "$assets\BeaconArt.cs" "$assets\Editor\BeaconBuilder.cs"
if ($LASTEXITCODE -ne 0) {throw "Editor script compile failed"}
& $dotnet $csc.FullName /nologo /nostdlib /langversion:9.0 /target:library /define:UNITY_WEBGL "/out:$bin\WebScriptTest.dll" "@$bin\unity.rsp" "$assets\Beacon.cs" "$assets\BeaconArt.cs"
if ($LASTEXITCODE -ne 0) {throw "Runtime script compile failed"}
"Both editor and runtime C# compilation passed."
