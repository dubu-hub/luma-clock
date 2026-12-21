// Export the same address printed by the console launcher, with a four-module margin.
const QRCode = require('./qrcode-terminal/vendor/QRCode');
const levels = require('./qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel');
const {crc32,deflateSync} = require('node:zlib');
const {writeFileSync} = require('node:fs');
module.exports = function qrImage(url,filename) {
  if (!crc32) return; // Older Node runtimes still show the terminal QR code.
  const qr = new QRCode(-1,levels.M);
  qr.addData(url);
  qr.make();
  const scale = 8, size = (qr.getModuleCount()+8)*scale;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size,0);
  header.writeUInt32BE(size,4);
  header[8] = 8;
  const pixels = Buffer.alloc((size+1)*size,255);
  for (let y=0;y<size;y++) {
    const row = (size+1)*y;
    pixels[row] = 0;
    for (let x=0;x<size;x++) {
      if (qr.modules[Math.floor(y/scale)-4]?.[Math.floor(x/scale)-4]) pixels[row+x+1] = 0;
    }
  }
  function chunk(type,bytes) {
    const data = Buffer.alloc(12+bytes.length);
    data.writeUInt32BE(bytes.length);
    data.write(type,4);
    bytes.copy(data,8);
    data.writeUInt32BE(crc32(data.subarray(4,8+bytes.length)),8+bytes.length);
    return data;
  }
  writeFileSync(filename,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]));
};
