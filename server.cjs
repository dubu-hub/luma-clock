// Static preview only. Serve the app assets, never the surrounding workspace.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const port = Number(process.env.PORT || 5173);
const files = new Set(['index.html','style.css','app.js','digits.js','layout.js','island.js','calendar.js','countdown.js','sound.js','lights.js','sw.js','manifest.webmanifest',
  'assets/icon.svg','assets/paper.png','assets/icon-192.png','assets/icon-512.png','assets/apple-touch.png','assets/blue-hour.mp3']);
const types = {'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.mp3':'audio/mpeg','.webmanifest':'application/manifest+json'};
function serve(req,res) {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (!files.has(name) || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  const file = path.join(__dirname,name);
  fs.stat(file,(err,stat) => {
    if (err || !stat.isFile()) return res.writeHead(404).end();
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(stat.size-1,Number(range[2])) : stat.size-1;
    if (start>end) return res.writeHead(416,{'Content-Range':`bytes */${stat.size}`}).end();
    if (range) res.setHeader('Content-Range',`bytes ${start}-${end}/${stat.size}`);
    res.writeHead(range ? 206 : 200, {'Content-Type':types[path.extname(name)],'Cache-Control':'no-cache',
      'Content-Length':end-start+1,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'});
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file,{start,end}).on('error',() => res.destroy()).pipe(res);
  });
}
http.createServer(serve).listen(port,'127.0.0.1',() => console.log(`LUMA   http://127.0.0.1:${port}/`));
