// Serve a build from out/ through the same Worker handler as the deployment.
// node scripts/serve.mjs [--build build|test|capture|edge] [--port 4173] [--board]
// --board adds a leaderboard and play counts kept in memory until the server stops.
import {once} from 'node:events'
import {createServer} from 'node:http'
import {access,readFile,stat} from 'node:fs/promises'
import {extname} from 'node:path'
import {parseArgs} from 'node:util'
import {fileURLToPath} from 'node:url'
import worker from '../worker/index.js'

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.woff2':'font/woff2','.woff':'font/woff','.mp3':'audio/mpeg','.ico':'image/x-icon','.png':'image/png',
  '.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json'}

export async function serve(build,port,host='127.0.0.1',bindings={}){
  const home=new URL('../out/'+build+'/',import.meta.url)
  await access(new URL('index.html',home))
  const ASSETS={
    async fetch(input){
      const {pathname}=new URL(input.url||input)
      // Like the asset host, serve page.html for /page.
      const name=pathname==='/'?'index.html':'.'+pathname+(/^\/[\w-]+$/.test(pathname)?'.html':'')
      const file=new URL(name,home)
      if(!file.href.startsWith(home.href))return new Response(null,{status:404})
      try{
        const data=await readFile(file)
        const type=types[extname(file.pathname)]||'application/octet-stream'
        return new Response(data,{headers:{'Content-Type':type}})
      }catch{return new Response(null,{status:404})}
    }
  }

  const extra={'.br':'text/javascript','.wasm':'application/wasm','.svg':'image/svg+xml','.mp3':'audio/mpeg','.bin':'application/octet-stream'}
  // Static fast path: send precompressed brotli/gzip files when the browser
  // accepts them. Falls through to the worker for everything else.
  async function staticFile(req){
    if(req.method!=='GET'&&req.method!=='HEAD')return null
    const u=new URL(req.url,'http://x'), name=u.pathname==='/'?'index.html':u.pathname.slice(1)
    if(name.includes('..'))return null
    const file=new URL(name,home)
    if(!file.href.startsWith(home.href))return null
    const base=fileURLToPath(file)
    const enc=String(req.headers['accept-encoding']||'')
    const tries=[]
    if(/\bbr\b/.test(enc))tries.push([base+'.br','br'])
    if(/\bgzip\b/.test(enc))tries.push([base+'.gz','gzip'])
    tries.push([base,null])
    for(const [p,ce] of tries){
      try{
        const st=await stat(p)
        if(!st.isFile())continue
        const ext=extname(p.replace(/\.(br|gz)$/,''))
        const type=types[ext]||extra[ext]||'application/octet-stream'
        const h={'Content-Type':type,'Cache-Control':/\/assets\//.test(name)?'public, max-age=31536000, immutable':'public, max-age=3600'}
        if(ce){h['Content-Encoding']=ce;h['Vary']='Accept-Encoding'}
        return {p,h}
      }catch{}
    }
    return null
  }

  const server=createServer(async(req,res)=>{
    try{
      const host=req.headers.host
      const file=await staticFile(req)
      if(file){
        res.writeHead(200,{...file.h,'Content-Length':(await stat(file.p)).size})
        res.end(req.method==='HEAD'?undefined:await readFile(file.p))
        return
      }
      const protocol=/^(localhost|127\.0\.0\.1)(:|$)/.test(host)?'http':'https'
      const headers={}
      for(const key of ['origin','content-length','content-type'])if(req.headers[key])headers[key]=req.headers[key]
      const init={method:req.method,headers}
      if(req.method==='POST'&&Number(headers['content-length'])<=4096){
        const chunks=[]
        for await(const part of req)chunks.push(part)
        init.body=Buffer.concat(chunks)
      }
      const request=new Request(protocol+'://'+host+req.url,init)
      const result=await worker.fetch(request,{ASSETS,...bindings})
      res.writeHead(result.status,Object.fromEntries(result.headers))
      res.end(req.method==='HEAD'?undefined:Buffer.from(await result.arrayBuffer()))
    }catch{
      if(!res.headersSent)res.writeHead(400)
      res.end()
    }
  })
  server.listen(port,host)
  await once(server,'listening')
  return server
}

if(import.meta.main){
  const {values:{build,port,board}}=parseArgs({options:{build:{type:'string',default:'build'},port:{type:'string'},
    board:{type:'boolean'}}})
  const host=process.env.HOST||'127.0.0.1'
  const bindings=board?{PLAY:(await import('../test/d1.mjs')).database().db}:{}
  const server=await serve(build,Number(port||process.env.PORT||4173),host,bindings)
  // The board's scheduled recount, as the Worker config runs it when deployed.
  if(board){
    const recount=()=>worker.scheduled({},bindings,{waitUntil:work=>work.catch(()=>{})})
    recount()
    setInterval(recount,600000).unref()
  }
  console.log('Serving out/'+build+' on http://'+host+':'+server.address().port+'/')
}
