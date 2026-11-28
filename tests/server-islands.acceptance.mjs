import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
// Run from the repository root after a production build. No outbound requests.
const root=process.cwd();
fs.mkdirSync('/tmp/site-120', {recursive:true});
let mode='fast';const events=[];
const xml='<feed>'+[1,2,3].map(i=>`<entry><yt:videoId>fixture${i}</yt:videoId><title>Video fixture ${i}</title><published>2026-11-28T00:00:00Z</published></entry>`).join('')+'</feed>';
const rss='<rss><channel><item><title>Essay fixture</title><link>https://example.com/essay</link><pubDate>Sat, 28 Nov 2026 00:00:00 GMT</pubDate></item></channel></rss>';
globalThis.fetch=async(input,opts={})=>{
 const url=String(input);const kind=url.includes('/feeds/videos.xml')?'rss':url.includes('/oembed?')?'oembed':url.includes('/shorts/')?'classification':url.endsWith('/feed')?'substack':null;
 assert(kind,'unexpected outbound '+url);const start=performance.now();const log=outcome=>events.push({kind,outcome,start:+start.toFixed(1),ms:+(performance.now()-start).toFixed(1)});
 log('start');
 if((mode==='yt-slow'&&kind!=='substack')||(mode==='sub-slow'&&kind==='substack')) await new Promise((resolve,reject)=>{
 let timer;const abort=()=>{clearTimeout(timer);log('abort');reject(opts.signal.reason)};opts.signal.addEventListener('abort',abort,{once:true});
 if(kind==='rss')timer=setTimeout(()=>{opts.signal.removeEventListener('abort',abort);resolve()},9900);
 });
 if((mode==='yt-fail'&&kind==='rss')||(mode==='sub-fail'&&kind==='substack')) {log('failure');return new Response('',{status:503})}
 log('response');return new Response(kind==='rss'?xml:kind==='substack'?rss:'{}',{status:kind==='classification'?303:200});
};
const {default:app}=await import(root+'/.vercel/output/functions/_render.func/dist/server/entry.mjs');
const server=http.createServer(async(req,res)=>{try{const r=await app.fetch(new Request('http://localhost'+req.url));res.writeHead(r.status,Object.fromEntries(r.headers));for await(const c of r.body??[])res.write(c);res.end()}catch(e){res.writeHead(500);res.end(String(e))}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const get=path=>new Promise((resolve,reject)=>{const t=performance.now();let first,body='';http.get({host:'127.0.0.1',port:server.address().port,path},r=>{r.on('data',b=>{first??=performance.now();body+=b});r.on('end',()=>resolve({body,status:r.statusCode,cache:r.headers['cache-control'],first:+(first-t).toFixed(2),total:+(performance.now()-t).toFixed(2)}))}).on('error',reject)});
const success='public, max-age=0, s-maxage=900, stale-while-revalidate=86400', degraded='public, max-age=0, s-maxage=60, stale-while-revalidate=60';
try{
 const shell=await get('/');assert.equal(shell.status,200);assert(shell.first<200);assert(shell.body.includes('href="https://www.youtube.com/@HummusOnRails"'));assert(shell.body.includes('/subscribe"'));assert.equal(events.length,0);
 fs.writeFileSync('/tmp/site-120/shell-A.html',shell.body);
 const paths=[...new Set([...shell.body.matchAll(/\/_server-islands\/[^"'\s<]+/g)].map(m=>m[0].replaceAll('&amp;','&')))];assert.equal(paths.length,2);fs.writeFileSync('/tmp/site-120/paths-A.json',JSON.stringify(paths));
 const sub=paths.find(p=>p.includes('Substack')),yt=paths.find(p=>p.includes('YouTube'));assert(sub&&yt);for(const p of paths){assert.equal(new URL(p,'http://localhost').searchParams.get('p'),'')}
 console.log('shell',JSON.stringify({status:shell.status,firstChunkMs:shell.first,bytes:shell.body.length,cache:shell.cache,links:true,noFeedFetches:true}));
 if(process.argv[2]==='cross') {const old=JSON.parse(fs.readFileSync('/tmp/site-120/saved-paths-A.json'));for(const p of old){const r=await get(p);console.log('cross-build',JSON.stringify({path:p.split('?')[0],status:r.status}));assert(r.status>=400)};process.exitCode=0;}
 else for(mode of ['fast','yt-slow','sub-slow','yt-fail','sub-fail','fast']){
 events.length=0;
 const currentShell=await get('/');assert(currentShell.first<200);assert(currentShell.body.includes('href="https://www.youtube.com/@HummusOnRails"'));assert(currentShell.body.includes('/subscribe"'));assert.equal(events.length,0);
 console.log('scenario-shell', mode, currentShell.first);
 let ydone=false,sdone=false;const order=[];
 const yp=get(yt).then(r=>{ydone=true;order.push('youtube');return r}),sp=get(sub).then(r=>{sdone=true;order.push('substack');return r});
 if(mode==='yt-slow'){await sp;assert(!ydone)} if(mode==='sub-slow'){await yp;assert(!sdone)}
 const [y,s]=await Promise.all([yp,sp]);assert.equal(y.status,200);assert.equal(s.status,200);
 assert(y.body.includes('href="https://www.youtube.com/@HummusOnRails"'));assert(s.body.includes('/subscribe"'));
 assert.equal(y.cache,['yt-slow','yt-fail'].includes(mode)?degraded:success);assert.equal(s.cache,['sub-slow','sub-fail'].includes(mode)?degraded:success);
 assert.equal(y.body.includes('Video fixture'),mode!=='yt-fail');assert.equal(s.body.includes('Essay fixture'),!['sub-fail','sub-slow'].includes(mode));
 if(mode==='yt-slow'){assert.equal(events.filter(e=>e.kind==='oembed'&&e.outcome==='abort').length,3);assert.equal(events.filter(e=>e.kind==='classification'&&e.outcome==='abort').length,3);assert(events.some(e=>e.kind==='rss'&&e.outcome==='response'&&e.ms>=9800));}
 console.log(JSON.stringify({mode,order,y:{ms:y.total,cache:y.cache},s:{ms:s.total,cache:s.cache},events}));
 }
}finally{server.close()}
