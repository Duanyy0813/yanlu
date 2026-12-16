
const http=require('http'), fs=require('fs'), path=require('path');
const root=path.join(__dirname,'..','src','renderer');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
http.createServer((req,res)=>{ let u=decodeURIComponent(req.url.split('?')[0]); if(u==='/') u='/index.html'; const p=path.join(root,u); if(!p.startsWith(root)){res.writeHead(403);return res.end();} fs.readFile(p,(e,b)=>{ if(e){res.writeHead(404);return res.end('not found');} res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'}); res.end(b); }); }).listen(4321,'127.0.0.1',()=>console.log('yanlu preview http://127.0.0.1:4310/'));
