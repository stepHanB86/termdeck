// Nachgebautes lokales Modell (OpenAI-kompatibel, mit Strom)
const http=require('http'),fs=require('fs');http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{if(q.url.endsWith('/models')){r.setHeader('content-type','application/json');return r.end(JSON.stringify({object:'list',data:[{id:'test-klein',object:'model'}]}))}
fs.appendFileSync(process.argv[3],q.url+' '+b+'\n');const j=JSON.parse(b||'{}'),last=j.messages?.at(-1),t=typeof last?.content==='string'?last.content:(last?.content||[]).map(c=>c.text||'').join(' ');
r.writeHead(200,{'content-type':'text/event-stream'});const s=(o)=>r.write('data: '+JSON.stringify({id:'c1',object:'chat.completion.chunk',created:1,model:'test-klein',choices:[o]})+'\n\n');
const run=/BEFEHL/.test(t)&&last.role==='user'&&j.tools?.length;
if(run){s({index:0,delta:{role:'assistant',tool_calls:[{index:0,id:'call_1',type:'function',function:{name:j.tools.map(x=>x.function.name).find(n=>/^(bash|shell)$/.test(n))||'bash',arguments:JSON.stringify({command:'echo hallo > neu.txt',description:'Datei anlegen'})}}]}});s({index:0,delta:{},finish_reason:'tool_calls'})}
else{s({index:0,delta:{role:'assistant',content:'Erledigt mit lokalem Modell.'}});s({index:0,delta:{},finish_reason:'stop'})}
r.write('data: '+JSON.stringify({id:'c1',object:'chat.completion.chunk',created:1,model:'test-klein',choices:[],usage:{prompt_tokens:900,completion_tokens:9,total_tokens:909}})+'\n\ndata: [DONE]\n\n');r.end()})}).listen(+process.argv[2],'127.0.0.1')
