// A temporary Wi-Fi link exposes just the clock releases, never the workspace.
const {networkInterfaces} = require('node:os');
const {createServer} = require('node:http');
const {randomBytes} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const qr = require('./qrcode-terminal/lib/main.js');
const qrImage = require('./qr-image.cjs');
const apk = process.argv.includes('--apk');
const root = join(__dirname,'..');
const version = readFileSync(join(root,'android','AndroidManifest.xml'),'utf8').match(/android:versionName="([\d.]+)"/)[1];
const route = '/'+randomBytes(12).toString('base64url')+'/';
const filename = apk ? 'LUMA-'+version+'.apk' : '流光时钟.html';
const endpoint = route + (apk ? filename : '');
const content = readFileSync(join(root,filename));
const wifi = Object.entries(networkInterfaces())
  .filter(([name]) => !/tun\d|vpn|virtual|vmware|loopback|vEthernet|wsl/i.test(name))
  .sort(([a],[b]) => Number(/wi-?fi|wlan|无线/i.test(b))-Number(/wi-?fi|wlan|无线/i.test(a)))
  .flatMap(([,ips]) => ips)
  .find(ip => !ip.internal && ip.family === 'IPv4' && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip.address));
if (!wifi) {
  console.error('暂未找到局域网。请连接 Wi-Fi 后重试。');
  process.exit(1);
}
const server = createServer((req,res) => {
  if (req.url !== endpoint || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  if (apk) res.setHeader('Content-Disposition',`attachment; filename="${filename}"`);
  res.writeHead(200, {'Content-Type':apk ? 'application/vnd.android.package-archive' : 'text/html; charset=utf-8','Content-Length':content.length,
    'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
  res.end(req.method === 'GET' ? content : undefined);
});
server.listen(0,wifi.address,() => {
  const url = `http://${wifi.address}:${server.address().port}${endpoint}`;
  console.log(`\n   LUMA  ·  流光时钟\n\n   手机与电脑连入同一 Wi-Fi 后扫码，${apk ? '下载合并版 APK' : '预览时钟'}。\n`);
  qr.generate(url,{small:true},code => console.log(code.split('\n').map(line=>'     '+line).join('\n')));
  try { qrImage(url,join(root,apk ? '安卓安装码.png' : '手机体验码.png')) }
  catch { console.warn('图片未保存，请扫描窗口内的二维码。') }
  console.log(`\n   ${url}\n\n   此入口 60 分钟后自动关闭。也可按 Ctrl+C 提前结束。\n   ${apk ? '下载后打开 APK 安装。安装完成后不需要电脑或网络。' : '打开时钟后，只要不刷新页面，就可以继续使用。'}\n`);
  setTimeout(() => server.close(),3600000).unref();
});
