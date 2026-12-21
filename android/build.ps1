# Windows, JDK 17 and the Android 34 SDK. No Gradle downloads or system-wide changes.
param(
    [string]$Jdk = $env:JAVA_HOME,
    [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }),
    [string]$BuildTools = '34.0.0'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $Jdk) {
    $javac = Get-Command javac.exe -ErrorAction SilentlyContinue
    if ($javac) { $Jdk = Split-Path (Split-Path $javac.Source) } else { throw 'Supply -Jdk with a JDK 17 directory.' }
}
$bt = Join-Path $Sdk "build-tools\$BuildTools"
$platform = Join-Path $Sdk 'platforms\android-34\android.jar'
$java = Join-Path $Jdk 'bin\java.exe'
$build = Join-Path $env:TEMP ('luma-apk-' + [guid]::NewGuid().ToString('N'))
$assets = Join-Path $build 'assets'
$classes = Join-Path $build 'classes'
$dex = Join-Path $build 'dex'
$version = ([xml][IO.File]::ReadAllText("$PSScriptRoot\AndroidManifest.xml")).manifest.versionName
$dest = Join-Path $root "LUMA-$version.apk"
$webFile = '流光时钟.html'
$signer = Join-Path $bt 'lib\apksigner.jar'
$signDir = Join-Path $env:USERPROFILE '.android\luma-clock'
$store = Join-Path $signDir 'release.p12'
$protectedPass = Join-Path $signDir 'release.dpapi'
New-Item -ItemType Directory -Force -Path $assets,$classes,$dex,$signDir | Out-Null
function Invoke-ClockTool([string]$File, [string[]]$Arguments) {
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$File failed, exit code $LASTEXITCODE" }
}

# Keep the paths passed to aapt2 free of non-ASCII characters on Windows.
Copy-Item -LiteralPath "$PSScriptRoot\res" -Destination $build -Recurse
Copy-Item -LiteralPath "$PSScriptRoot\AndroidManifest.xml" -Destination $build
Invoke-ClockTool 'node' @((Join-Path $root 'tools\portable.cjs'))
$html = [IO.File]::ReadAllText((Join-Path $root $webFile))
$policy = '<meta http-equiv="Content-Security-Policy" content="default-src ''none''; img-src data:; media-src data: blob:; style-src ''unsafe-inline''; script-src ''unsafe-inline''; base-uri ''none''; form-action ''none''">'
$html = $html.Replace('<head>', '<head>' + $policy)
$bands = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PSScriptRoot\blue-hour.bands"))
$html = $html.Replace("/*demoBands*/''", "'$bands'")
# Native background playback needs a seekable, uncompressed file descriptor.
Copy-Item -LiteralPath "$root\assets\blue-hour.mp3" -Destination $assets
Copy-Item -LiteralPath "$root\assets\icon-192.png" -Destination "$assets\cover.png"
[IO.File]::WriteAllText((Join-Path $assets 'clock.html'),$html,[Text.UTF8Encoding]::new($false))
Invoke-ClockTool "$bt\aapt2.exe" @('compile','--dir',"$build\res",'-o',"$build\res.zip")
Invoke-ClockTool "$bt\aapt2.exe" @('link','--java',"$build\gen",'-0','mp3','-o',"$build\unsigned.apk",'-I',$platform,'--manifest',"$build\AndroidManifest.xml",'-A',$assets,"$build\res.zip")
$source = @(Get-ChildItem -LiteralPath "$PSScriptRoot\src","$build\gen" -Filter '*.java' -Recurse -File | ForEach-Object FullName)
Invoke-ClockTool "$Jdk\bin\javac.exe" (@('--release','8','-encoding','UTF-8','-classpath',$platform,'-d',$classes) + $source)
$compiled = @(Get-ChildItem -LiteralPath $classes -Filter '*.class' -Recurse -File | ForEach-Object FullName)
Invoke-ClockTool $java (@('-cp',"$bt\lib\d8.jar",'com.android.tools.r8.D8','--release','--min-api','26','--lib',$platform,'--output',$dex) + $compiled)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open("$build\unsigned.apk",[IO.Compression.ZipArchiveMode]::Update)
try { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,"$dex\classes.dex",'classes.dex') | Out-Null } finally { $zip.Dispose() }
Invoke-ClockTool "$bt\zipalign.exe" @('-f','-p','4',"$build\unsigned.apk","$build\aligned.apk")

# Reuse this app's signing identity for future installs. The password stays protected by Windows DPAPI.
if ((Test-Path -LiteralPath $store) -and !(Test-Path -LiteralPath $protectedPass)) { throw 'The protected password for the existing LUMA signing key is missing.' }
if (!(Test-Path -LiteralPath $protectedPass)) {
    $random = [byte[]]::new(32)
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($random) } finally { $rng.Dispose() }
    $password = ConvertTo-SecureString -String ([Convert]::ToBase64String($random)) -AsPlainText -Force
    ConvertFrom-SecureString $password | Set-Content -LiteralPath $protectedPass -Encoding Ascii
} else {
    $password = ConvertTo-SecureString (Get-Content -LiteralPath $protectedPass -Raw).Trim()
}
try {
    $env:LUMA_APK_STORE_PASS = [Net.NetworkCredential]::new('', $password).Password
    if (!(Test-Path -LiteralPath $store)) {
        Invoke-ClockTool "$Jdk\bin\keytool.exe" @('-genkeypair','-keystore',$store,'-storetype','PKCS12','-alias','luma','-storepass:env','LUMA_APK_STORE_PASS','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=LUMA Clock, O=LUMA')
    }
    Invoke-ClockTool $java @('-jar',$signer,'sign','--ks',$store,'--ks-key-alias','luma','--ks-pass','env:LUMA_APK_STORE_PASS','--v4-signing-enabled','false','--out',"$build\signed.apk","$build\aligned.apk")
} finally {
    $env:LUMA_APK_STORE_PASS = $null
    $password.Dispose()
}
Invoke-ClockTool $java @('-jar',$signer,'verify','--verbose','--print-certs',"$build\signed.apk")
Invoke-ClockTool "$bt\zipalign.exe" @('-c','-p','4',"$build\signed.apk")
Copy-Item -LiteralPath "$build\signed.apk" -Destination $dest -Force
Get-Item -LiteralPath $dest | Select-Object FullName,Length
Get-FileHash -LiteralPath $dest -Algorithm SHA256
