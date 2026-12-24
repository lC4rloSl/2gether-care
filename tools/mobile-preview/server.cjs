const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
const server = http.createServer(async (request, response) => {
 try {
  if (!['GET','HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
  const url = new URL(request.url, 'http://127.0.0.1');
  const pathname = decodeURIComponent(url.pathname);
  const parts = pathname.split('/').filter(Boolean);
  if (parts.some(part => part.startsWith('.') || ['node_modules','functions','tests','test','db'].includes(part))) { response.writeHead(404).end(); return; }
  const target = path.resolve(root, '.' + pathname);
  if (!target.startsWith(root + path.sep)) { response.writeHead(404).end(); return; }
  const resolved = await fs.promises.realpath(target);
  if (!resolved.startsWith(root + path.sep) || !types[path.extname(resolved).toLowerCase()]) { response.writeHead(404).end(); return; }
  const stat = await fs.promises.stat(resolved);
  if (!stat.isFile()) { response.writeHead(404).end(); return; }
  response.writeHead(200, {'Content-Type':types[path.extname(resolved).toLowerCase()],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-2gether-Preview':'sample'});
  if (request.method === 'HEAD') response.end(); else fs.createReadStream(resolved).pipe(response);
 } catch { if (!response.headersSent) response.writeHead(404); response.end(); }
});
server.listen(4173,'127.0.0.1',()=>console.log('Sample preview: http://127.0.0.1:4173/tools/mobile-preview/fixture.html'));
