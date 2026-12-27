const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createReadStream} = require('node:fs');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpeg':'image/jpeg','.jpg':'image/jpeg','.otf':'font/otf','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.mp4':'video/mp4'};
Object.assign(types, {'.woff2':'font/woff2','.wav':'audio/wav','.mp3':'audio/mpeg'});
function createServer(directory = '.') {
  const root = path.resolve(__dirname, '..', directory);
  return http.createServer(async (req,res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep) && file !== root) {res.writeHead(403).end(); return;}
      let stat = await fs.stat(file);
      if (stat.isDirectory()) {
        if (!url.pathname.endsWith('/')) {res.writeHead(301,{Location:url.pathname + '/' + url.search}).end(); return;}
        file = path.join(file, 'index.html');
        stat = await fs.stat(file);
      }
      if (!stat.isFile()) return res.writeHead(404).end();
      const type = types[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const headers = {'Content-Type':type,'Content-Length':stat.size,'Cache-Control':'no-cache'};
      let slice;
      // Browsers request byte ranges when seeking or looping the countdown films.
      if (type === 'video/mp4') {
        headers['Accept-Ranges'] = 'bytes';
        const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (req.method === 'GET' && range && (range[1] || range[2])) {
          const start = range[1] ? Number(range[1]) : Math.max(0,stat.size-Number(range[2]));
          const end = range[1] && range[2] ? Math.min(Number(range[2]),stat.size-1) : stat.size-1;
          if (start > end) return res.writeHead(416,{'Content-Range':'bytes */'+stat.size}).end();
          headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
          headers['Content-Length'] = end-start+1;
          slice = {start,end};
        }
      }
      res.writeHead(slice ? 206 : 200,headers);
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file,slice);
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy()).pipe(res);
    } catch {res.writeHead(404).end('Not found');}
  });
}
if (require.main === module) createServer(process.argv.includes('--built') ? '_site' : '.').listen(4173,'127.0.0.1', () => console.log('Site available at http://127.0.0.1:4173'));
module.exports = {createServer};
