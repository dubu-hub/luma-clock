// The Android and offline web builds use one document with a runtime style picker.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const text = file => fs.readFileSync(path.join(root,file),'utf8');
const data = (file,mime) => `data:${mime};base64,${fs.readFileSync(path.join(root,file)).toString('base64')}`;
const style = text('style.css').replace('./assets/paper.png',() => data('assets/paper.png','image/png'));
const scripts = [];
const page = text('index.html').replace(/<link rel="manifest"[^>]*>/,'')
  .replace('./assets/icon.svg',data('assets/icon.svg','image/svg+xml'))
  .replace('./assets/apple-touch.png',data('assets/apple-touch.png','image/png'))
  .replace('<link rel="stylesheet" href="./style.css">',() => `<style>${style}</style>`)
  .replace(/<script src="\.\/([\w.]+)" defer><\/script>/g,(_,name) => {
    const code = text(name)
      .replace('./assets/blue-hour.mp3',() => data('assets/blue-hour.mp3','audio/mpeg'))
      .replace(/  if \('serviceWorker' in navigator[\s\S]+?\n  }/,'');
    scripts.push(`<script>\n${code}\n</script>`);
    return '';
  }).replace('</body>',() => scripts.join('\n')+'\n</body>');
fs.writeFileSync(path.join(root,'流光时钟.html'),page);
