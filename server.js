const http=require('http'),fs=require('fs'),zlib=require('zlib'),path=require('path'),{WebSocketServer}=require('ws');
const parts=fs.readdirSync(__dirname).filter(f=>/^game\d+\.bin$/.test(f)).sort();
const gz=Buffer.concat(parts.map(f=>fs.readFileSync(path.join(__dirname,f)))),page=zlib.gunzipSync(gz);
const srv=http.createServer((q,r)=>{const z=/gzip/.test(q.headers['accept-encoding']||'');
 r.writeHead(200,Object.assign({'Content-Type':'text/html; charset=utf-8'},z?{'Content-Encoding':'gzip'}:{}));r.end(z?gz:page)});
const wss=new WebSocketServer({server:srv,maxPayload:256*1024}),rooms=new Map(),CH=['delta','kai','behi','noamy'];
const send=(w,m)=>{if(w.readyState===1&&w.bufferedAmount<300000)w.send(typeof m=='string'?m:JSON.stringify(m))};
const info=R=>R.list.forEach(w=>send(w,{t:'room',code:R.code,you:w.id,host:R.list[0].id,players:R.list.map(x=>({id:x.id,name:x.nick,ch:x.ch}))}));
let nid=1;
function leave(w){const R=w.room;if(!R)return;w.room=null;const host=R.list[0]===w;R.list=R.list.filter(x=>x!==w);
 if(host){R.list.forEach(x=>{x.room=null;send(x,{t:'closed'})});rooms.delete(R.code)}else{info(R);send(R.list[0],{t:'gone',id:w.id})}}
wss.on('connection',w=>{w.id=nid++;w.alive=true;w.on('pong',()=>w.alive=true);w.on('close',()=>leave(w));w.on('error',()=>{});
 w.on('message',d=>{let m;try{m=JSON.parse(d)}catch(e){return}if(!m)return;const R=w.room,nick=String(m.name||'PLAYER').slice(0,12);
  if(m.t=='list')send(w,{t:'list',rooms:[...rooms.values()].filter(r=>!r.playing&&r.list.length<4).slice(0,20).map(r=>({code:r.code,name:r.list[0].nick,n:r.list.length}))});
  else if(m.t=='create'&&!R){if(rooms.size>=50)return send(w,{t:'err',e:'full'});let c;do c=String(1000+Math.floor(Math.random()*9000));while(rooms.has(c));w.nick=nick;w.ch='delta';w.room={code:c,list:[w],playing:false};rooms.set(c,w.room);info(w.room)}
  else if(m.t=='join'&&!R){const r=rooms.get(String(m.code));if(!r||r.playing||r.list.length>=4)return send(w,{t:'err',e:'noroom'});w.nick=nick;w.ch=CH.find(c=>!r.list.some(x=>x.ch==c));w.room=r;r.list.push(w);info(r)}
  else if(!R)return;
  else if(m.t=='leave')leave(w);
  else if(m.t=='pick'&&CH.includes(m.ch)&&!R.list.some(x=>x!==w&&x.ch==m.ch)){w.ch=m.ch;info(R)}
  else if(m.t=='in'&&R.list[0]!==w)send(R.list[0],{t:'in',id:w.id,k:m.k});
  else if(R.list[0]===w&&(m.t=='start'||m.t=='snap'||m.t=='back')){if(m.t!='snap'){R.playing=m.t=='start';if(m.t=='back')info(R)}const s=String(d);R.list.slice(1).forEach(x=>send(x,s))}})});
setInterval(()=>wss.clients.forEach(w=>{if(!w.alive)return w.terminate();w.alive=false;w.ping()}),30000);
srv.listen(process.env.PORT||3000,()=>console.log('server ready'));
