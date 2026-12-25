import * as T from 'three'
import frag from './finish.frag?raw'
import dust from './dust.frag?raw'
import wet from './puddles.frag?raw'
import {gesture} from './gesture.js'
import {contactInk,wallShade} from './touch.js'
import {shadowCode} from './shadows.js'
import {scatter as streetLight} from './scatter.js'
import {edgeActor} from '../player/edge.js'

const quad=/* glsl */`
varying vec2 point;
void main(){
  point=uv;
  gl_Position=vec4(position.xy,0.,1.);
}
`
const filter=/* glsl */`
uniform sampler2D source;
uniform vec2 footprint;
uniform bool seed;
varying vec2 point;
vec3 fetchLight(vec2 p){
  vec4 lit=texture2D(source,p);
  vec3 x=min(vec3(3.75),lit.rgb);
  if(!seed)return x;
  // A shaft of light keeps its colour and throws half the halo of a lamp.
  float shaft=clamp(lit.a-1.,0.,1.);
  x*=(1.-.5*shaft)/max(1.,mix(1.,max(max(x.x,x.y),x.z)*.9,shaft));
  float br=dot(x,vec3(.27,.55,.18));
  float a=max(max(x.x,x.y),x.z);
  return x*(.39*smoothstep(.66,1.24,a)+.61*smoothstep(.60,1.18,br));
}
void main(){
  vec2 d=footprint;
  vec3 light=fetchLight(point)*.36;
  light+=.16*(fetchLight(point+d)+fetchLight(point-d)+fetchLight(point+vec2(d.x,-d.y))+fetchLight(point+vec2(-d.x,d.y)));
  light*=1.18;
  gl_FragColor=vec4(light,1.);
}
`
const value=value=>({value})

export function film(ctx){
  const {renderer:r,scene,camera,u,low}=ctx
  const half=r.extensions.has('EXT_color_buffer_float')
  const type=half?T.HalfFloatType:T.UnsignedByteType
  const test=typeof __CAPTURE__!=='undefined'&&__CAPTURE__&&new URLSearchParams(location.search)
  const samples=low||test&&test.has('single')?0:Math.min(test&&test.has('two')?2:4,r.capabilities.maxSamples)
  const zType=r.capabilities.reversedDepthBuffer?T.FloatType:T.UnsignedIntType
  const hdr=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,zType),samples})
  const pyramid=[2,4,8,16,32,64].map(()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}))
  const rays=new T.WebGLRenderTarget(1,1,{depthBuffer:false,count:2})
  // Optional motion blur (DashSwing Settings): a short temporal trail that
  // only mixes in when the camera moves fast, so still frames stay sharp.
  // Off by default; when on, the blur targets are LDR full-screen passes.
  let mbStrength=0, mbPrevValid=false, mbLastT=-1
  const mbOpts={type:T.UnsignedByteType,depthBuffer:false}
  const mbA=new T.WebGLRenderTarget(1,1,mbOpts), mbB=new T.WebGLRenderTarget(1,1,mbOpts)
  const mbMat=new T.ShaderMaterial({vertexShader:quad,depthTest:false,depthWrite:false,
    uniforms:{cur:value(null),prev:value(null),amount:value(0)},
    fragmentShader:`uniform sampler2D cur,prev;uniform float amount;varying vec2 point;
void main(){
  vec3 c=texture2D(cur,point).rgb;
  vec2 d=point-.5;
  float fall=clamp(amount,0.,1.);
  vec3 p1=texture2D(prev,point+d*fall*.018).rgb;
  vec3 p2=texture2D(prev,point+d*fall*.035).rgb;
  vec3 p3=texture2D(prev,point+d*fall*.058).rgb;
  vec3 trail=mix(p1,p2,.38)+p3*.12;
  gl_FragColor=vec4(mix(c,trail*c*.86+c*.14,fall*.72),1.);
}`})
  const mbPos=new T.Vector3(), mbQuat=new T.Quaternion()
  let mbHas=false
  ctx.setMotionBlur=v=>{mbStrength=Math.max(0,Math.min(1,+v||0));if(!mbStrength)mbPrevValid=false}
  const exposure=value(1.2)
  const lens={...u,depths:value(hdr.depthTexture),nearZ:value(camera.near),farZ:value(camera.far),
    invProj:value(camera.projectionMatrixInverse),world:value(camera.matrixWorld)}
  const scatter=new T.ShaderMaterial({vertexShader:quad,defines:{SOLAR_SHAFT_TAPS:low?7:14,LIGHT_SAMPLES:low?5:10,
    LIGHT_ORIGIN:'vec2(12.,84.)','PLAN(q)':'.5+(q)*(1./5600.)'},
    fragmentShader:dust.replace('/* shadows */',()=>shadowCode),
    depthTest:false,depthWrite:false,uniforms:{...lens,streetLight:streetLight()}})
  const blit=new T.ShaderMaterial({vertexShader:quad,fragmentShader:filter,depthTest:false,depthWrite:false,
    uniforms:{source:value(null),footprint:value(new T.Vector2()),seed:value(false)}})
  ctx.rain=value(null)
  // The light volume sits at a fixed centre unless a world moves it
  // (render/radiance.js): then its centre is read from this uniform.
  ctx.lightOrigin=origin=>{
    scatter.uniforms.lightOrigin=origin
    Object.assign(scatter.defines,{MOVING_LIGHT:1,LIGHT_ORIGIN:'lightOrigin'})
    scatter.needsUpdate=true
  }
  // A world can bring its own plan of coloured light over its streets
  // (render/scatter.js), a texture of size metres centred on centre.
  ctx.lightPlan=(texture,centre,size)=>{
    scatter.uniforms.streetLight={value:texture}
    scatter.uniforms.planCentre={value:new T.Vector2(centre[0],centre[1])}
    scatter.uniforms.planScale={value:new T.Vector2(1/size[0],1/size[1])}
    Object.assign(scatter.defines,{OWN_PLAN:1,'PLAN(q)':'.5+((q)-planCentre)*planScale'})
    scatter.needsUpdate=true
  }
  const gestureLayer=gesture(ctx,hdr,quad)
  const climbing=wallShade()
  const surface=frag.replace('/* actor */',()=>edgeActor).replace('/* water */',()=>wet)
    .replace('/* gesture */',()=>gestureLayer.pigment)
    .replace('/* contact */',()=>contactInk)
  const output=new T.ShaderMaterial({vertexShader:quad,fragmentShader:surface,depthTest:false,depthWrite:false,
    defines:low?{SHORT_TRACE:1}:{},
    uniforms:{...lens,...gestureLayer.uniforms,...climbing.uniforms,film:value(hdr.texture),stepSize:value(new T.Vector2()),exposure,
      rain:ctx.rain,rainy:value(false),
      shafts:value(rays.texture),reflected:value(rays.textures[1]),shaftPx:value(new T.Vector2()),
      aura1:value(pyramid[1].texture),aura2:value(pyramid[2].texture),aura3:value(pyramid[3].texture),aura4:value(pyramid[5].texture)}})
  ctx.setExposure=v=>{exposure.value=Math.max(.8,Math.min(1.6,+v||1.2))}
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),blit)
  plane.frustumCulled=false
  const frame=new T.OrthographicCamera(-1,1,1,-1,0,1)
  // Send each district's shader requests to the driver while the next
  // district is being drawn on the CPU. Include hidden and rear-facing
  // objects now so the first turn does not pay for a new batch of links.
  const batch=new T.Group()
  const seen=new WeakSet()
  let started=false
  // A builder's own shader that paints its distance with the shared air
  // takes the shared gain for it too, before the shader is first linked,
  // and reads the facing of its walls where the air is worked out per pixel.
  function adopt(o){
    const list=Array.isArray(o.material)?o.material:[o.material]
    for(const m of list){
      if(!m?.isShaderMaterial||m.uniforms.mist||m.onBeforeCompile===ctx.frame?.compile||
        !m.fragmentShader.includes('uniform vec2 mist'))continue
      m.uniforms.mist=u.mist
      if(!m.vertexShader.includes('uniform vec2 mist')){
        m.defines.FACETS=1
        m.needsUpdate=true
      }
    }
  }
  // The passes that finish each frame, once, compiled for the screen and
  // for an offscreen target: the target's own buffers play no part in
  // which program is chosen.
  function passes(into){
    if(started)return
    plane.material=output
    r.setRenderTarget(null)
    r.compile(plane,frame,scene)
    r.setRenderTarget(into)
    for(const material of [scatter,blit,gestureLayer.exposure]){
      plane.material=material
      r.compile(plane,frame,scene)
    }
    started=true
  }
  // The programs of all the scene holds so far, sent to the driver without
  // asking after any: it builds them while the rest of the city is made,
  // and the first frames, which wait for each, find them done. Each
  // material takes the shared air first, as prime gives it, so that no
  // program is built twice. They are compiled for a one-pixel stand-in, not
  // the scene buffer, so that buffer is made no sooner than it was. Where
  // the load looks for a lost context after each step (an iPhone or iPad,
  // render/fault.js), they are a step of their own, so that a loss in them
  // counts under the programs, and the city's build goes on after them.
  ctx.warm=async()=>{
    await ctx.step('programs')
    const target=r.getRenderTarget()
    const stand=new T.WebGLRenderTarget(1,1,{type})
    passes(stand)
    scene.traverse(adopt)
    r.setRenderTarget(stand)
    r.compile(scene,camera)
    r.getContext().flush()
    r.setRenderTarget(target)
    stand.dispose()
    await ctx.step('made')
  }
  ctx.prime=()=>{
    const target=r.getRenderTarget()
    passes(hdr)
    for(const o of scene.children)if(!seen.has(o)){
      o.traverse(adopt)
      batch.children.push(o)
      seen.add(o)
    }
    if(batch.children.length){
      r.setRenderTarget(hdr)
      r.compile(batch,camera,scene)
      batch.children.length=0
      r.getContext().flush()
    }
    r.setRenderTarget(target)
  }
  // Live quality: the scene buffer's sample count and the light-shaft
  // buffer's size can change during play. Both reallocate like a resize.
  let shaft=low?5:3,width=1,height=1
  function tune({samples:count=hdr.samples,shaftDivisor=shaft}){
    count=test&&(test.has('single')||test.has('two'))?samples:Math.min(count,r.capabilities.maxSamples)
    if(hdr.samples!==count){
      hdr.samples=count
      hdr.dispose()
    }
    if(shaft!==shaftDivisor){
      shaft=shaftDivisor
      resize(width,height)
    }
  }
  function resize(w,h){
    width=w;height=h
    gestureLayer.resize(w,h)
    hdr.setSize(w,h)
    pyramid.forEach((a,i)=>{a.setSize(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1)))})
    const scale=shaft
    rays.setSize(Math.ceil(w/scale),Math.ceil(h/scale))
    const blurSize=low ? 0.5 : 1
    mbA.setSize(Math.max(1,Math.ceil(w*blurSize)),Math.max(1,Math.ceil(h*blurSize)))
    mbB.setSize(Math.max(1,Math.ceil(w*blurSize)),Math.max(1,Math.ceil(h*blurSize)))
    output.uniforms.shaftPx.value.set(1/rays.width,1/rays.height)
    output.uniforms.stepSize.value.set(1/w,1/h)
  }
  function expose(actor){
    r.setRenderTarget(hdr)
    r.render(scene,camera)
    let read=hdr
    plane.material=blit
    for(const level of pyramid){
      blit.uniforms.source.value=read.texture
      const seed=blit.uniforms.seed.value=read===hdr
      const R=seed?.86:1.14
      blit.uniforms.footprint.value.set(R/read.width,R/read.height)
      r.setRenderTarget(level)
      r.render(plane,frame)
      read=level
    }
    lens.nearZ.value=camera.near
    lens.farZ.value=camera.far
    if(u.paint.value>.001){
      plane.material=scatter
      r.setRenderTarget(rays)
      r.render(plane,frame)
    }
    gestureLayer.draw(plane,frame)
    climbing.update(actor,camera)
    plane.material=output
    output.uniforms.rainy.value=!!ctx.rain.value&&Math.abs(camera.position.x-12)<66&&
      Math.abs(camera.position.z)<64&&camera.position.y> -2.51&&camera.position.y<29
    let amount=0
    if(mbStrength>0){
      const now=u.time.value, dt=mbLastT<0?0:Math.max(0,Math.min(.1,now-mbLastT))
      if(dt>0&&mbHas){
        const speed=camera.position.distanceTo(mbPos)/dt
        const spin=camera.quaternion.angleTo(mbQuat)/dt
        amount=mbStrength*Math.min(1,Math.max((speed-16)/55,(spin-.55)/2.6))
      }
      mbPos.copy(camera.position); mbQuat.copy(camera.quaternion); mbHas=true; mbLastT=now
    }
    if(amount>=.012)ctx.__mbPasses=(ctx.__mbPasses||0)+1
    if(amount<.012){
      // Still or slow frame, or blur off: draw straight to the screen.
      mbPrevValid=false
      r.setRenderTarget(null)
      r.render(plane,frame)
      return
    }
    // 1: draw the finished picture into mbA.
    r.setRenderTarget(mbA)
    r.render(plane,frame)
    // 2: mix it with the last blurred picture and show that on screen.
    plane.material=mbMat
    mbMat.uniforms.cur.value=mbA.texture
    mbMat.uniforms.prev.value=mbPrevValid?mbB.texture:mbA.texture
    mbMat.uniforms.amount.value=amount
    r.setRenderTarget(null)
    r.render(plane,frame)
    // 3: keep this frame's trail for the next one.
    mbMat.uniforms.cur.value=mbA.texture
    mbMat.uniforms.prev.value=mbA.texture
    mbMat.uniforms.amount.value=0
    r.setRenderTarget(mbB)
    r.render(plane,frame)
    r.setRenderTarget(null)
    plane.material=output
    mbPrevValid=true
  }
  return {expose,resize,tune}
}
