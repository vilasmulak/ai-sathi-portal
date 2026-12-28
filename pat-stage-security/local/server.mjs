import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const root=new URL('./',import.meta.url);
const result=await build({entryPoints:[fileURLToPath(new URL('app.mjs',root))],bundle:true,write:false,format:'esm',platform:'browser',target:'es2020'});
const app=result.outputFiles[0].contents;
const html=await readFile(new URL('index.html',root));
const host='127.0.0.1',port=4173;
const server=createServer((req,res)=>{
 if(req.headers.host!==host+':'+port||req.method!=='GET'){res.writeHead(403);res.end();return;}
 const path=new URL(req.url,'http://'+host+':'+port).pathname;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src http://127.0.0.1:9099 http://127.0.0.1:8080; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; img-src data:; font-src 'none'");
 if(path==='/app.mjs'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(app);}
 else if(path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);}
 else{res.writeHead(404);res.end();}
});
server.listen(port,host,()=>console.log('Local synthetic test: http://127.0.0.1:4173/'));
