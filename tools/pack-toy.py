"""Build the Bilibili Toy upload without changing the standalone or Android builds."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
output = root / 'LUMA-Bilibili-Toy.zip'
page = (root / 'index.html').read_text(encoding='utf-8')
manifest = '<link rel="manifest" href="./manifest.webmanifest">'
sdk = '<script id="toy-sdk" async src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>'
if page.count(manifest) != 1:
    raise ValueError('Expected one web manifest link to replace with the Toy SDK')

# Keep the app, icons, texture and music local. No PWA cache, APK or editor files.
assets = [
    'style.css', 'digits.js', 'sound.js', 'lights.js', 'island.js',
    'layout.js', 'calendar.js', 'countdown.js', 'app.js',
    'assets/icon.svg', 'assets/apple-touch.png', 'assets/paper.png', 'assets/blue-hour.mp3',
]
with ZipFile(output, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
    archive.writestr('index.html', page.replace(manifest, sdk))
    for name in assets:
        archive.write(root / name, name)
print(f'{output.name}: {output.stat().st_size:,} bytes, {1 + len(assets)} files')
