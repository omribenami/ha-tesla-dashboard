// 3D stage: model, materials, camera, animated parts. Renders only when something changes.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const models=new Map();
const load=url=>{if(!models.has(url)){const p=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then(g=>g.scene);p.catch(()=>models.delete(url));models.set(url,p)}return models.get(url)};
const PI=Math.PI;
// th: azimuth from the nose (+ = driver side), phi: from straight above
export const VIEWS={
  home:{th:.82,phi:1.33,box:'car',ty:.72,pad:1.08,ins:1},
  controls:{th:PI,phi:.02,box:'car',ty:.7,pad:.86},
  climate:{th:PI,phi:.16,box:'cabin',ty:.8,z:-.12,pad:.95},
  charging:{th:2.45,phi:1.25,box:'car',ty:.72,pad:1.02},
  location:{th:.82,phi:1.33,box:'car',ty:.72,pad:1.02},
  security:{th:-.55,phi:1.36,box:'car',ty:.72,pad:1.06},
};
const BOX={car:[[-1.02,0,-2.4],[1.02,1.62,2.4]],cabin:[[-.95,.4,-1.45],[.95,1.3,1.25]]};
const OPEN={Hood:['x',-.8],Liftgate:['x',1.2],Door_LF:['y',-1.0],Door_LR:['y',-.95],Door_RF:['y',1.0],Door_RR:['y',.95]};
export const ANCHORS={frunk:[0,1.0,1.75],trunk:[0,1.2,-2.0],port:[.93,.98,-2.0],seatL:[.38,1.0,-.05],seatR:[-.38,1.0,-.05],wheel:[.38,1.02,.55],lock:[0,1.6,-.45]};
const HOLO=new THREE.Color(0x2ff0ff).convertLinearToSRGB(),AMBER=new THREE.Color(0xffcc55).convertLinearToSRGB();
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;

export class CarStage{
  constructor(canvas,{url,paint,holo,rail=0,onFrame,onTap}){this.rail=rail;this.holo=!!holo;
    this.canvas=canvas;this.url=url;this.onFrame=onFrame;this.onTap=onTap;
    const r=this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
    r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
    this.scene=new THREE.Scene();this.cam=new THREE.PerspectiveCamera(26,1,.1,60);
    this.scene.environment=this._studio();
    const key=new THREE.DirectionalLight(0xffffff,1.1);key.position.set(3,7,4);this.scene.add(key);
    this.paint=paint;this.parts={};this.state={};this.view='home';this.o={...VIEWS.home};this.w=this.h=0;this.zoom=1;
    this.holoT={value:0};this.holo?this._base():this._shadow();this._cable();this._lamps();this._pointer();
    this.visible=true;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault()});
    canvas.addEventListener('webglcontextrestored',()=>{this.scene.environment=this._studio();this.kick()});
  }
  async init(){const src=await load(this.url);if(this.dead)return;const car=this.car=src.clone(true);
    this.holo?this._holoMaterials(car):this._materials(car);
    for(const n of['Body','Top',...Object.keys(OPEN)]){const o=car.getObjectByName(n);if(o)this.parts[n]={o,cur:0,to:0}}
    this.glass={};
    for(const [d,k] of[['Door_LF','LF'],['Door_RF','RF'],['Door_LR','LR'],['Door_RR','RR']]){const g=car.getObjectByName(d+'_glass');if(g)this.glass[k]={o:g,y:g.position.y,cur:0,to:0}}
    // dark liner so an open hood does not show the ground
    const tub=new THREE.Mesh(new THREE.BoxGeometry(1.15,.02,.95),new THREE.MeshStandardMaterial({color:0x0b0c0e,roughness:.9}));tub.position.set(0,.8,1.6);if(!this.holo)car.add(tub);
    this.scene.add(car);this.apply(this.state,true);this.ready=true;this.kick()}
  // hologram: each moving part gets its own rim-lit scanline material so it can turn amber when open
  _holoMat(glass){return new THREE.ShaderMaterial({transparent:glass,depthWrite:!glass,blending:glass?THREE.AdditiveBlending:THREE.NoBlending,side:glass?THREE.FrontSide:THREE.DoubleSide,
    uniforms:{t:this.holoT,c:{value:HOLO.clone()},op:{value:1},g:{value:glass?1:0},k:{value:1}},
    vertexShader:'varying vec3 n,v,w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec4 e=viewMatrix*p;v=-e.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*e;}',
    fragmentShader:`varying vec3 n,v,w;uniform float t,op,g,k;uniform vec3 c;void main(){vec3 N=normalize(n);float f=1.-abs(dot(N,normalize(v)));
      float line=.8+.2*smoothstep(.25,.75,.5+.5*sin((w.y*210.)-t*3.));float sweep=exp(-pow((w.y-(mod(t*.45,2.6)-.4))*9.,2.));
      float lit=.5+.5*N.y;float i=(.10+.20*lit+1.15*pow(f,2.2))*line*k+sweep*.28;
      if(g>.5){gl_FragColor=vec4(c*(.05+.75*pow(f,2.5)+sweep*.12)*op,op);}
      else{float a=clamp(.42+i*.7,0.,1.);gl_FragColor=vec4(vec3(.008,.05,.07)*a+c*i,a);}}`})}
  _holoMaterials(car){this.m={};this.partMat={};const K={drl:3.2,tail:2.4,tailbar:2.4,rim:1.5,chrome:1.5,seat:1.5,tire:.55,black:.5,dark:.55,gloss:.7,fabric:.45};
    for(const n of['Body','Top',...Object.keys(OPEN)]){const g=car.getObjectByName(n);if(!g)continue;const own=this.partMat[n]=[];
      g.traverse(o=>{if(!o.isMesh)return;const kind=o.name.split('_').pop(),glass=kind==='glass',m=this._holoMat(glass);m.uniforms.k.value=K[kind]||1;o.material=m;if(glass)o.renderOrder=2;own.push(m);this.m[o.name]=m})}
    this.topGlass=car.getObjectByName('Top_glass').material;this.topSolid=[];car.getObjectByName('Top').traverse(o=>{if(o.isMesh&&o.material!==this.topGlass)this.topSolid.push(o)})}
  _base(){const g=new THREE.Group(),m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{t:this.holoT,c:{value:HOLO}},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 u;uniform float t;uniform vec3 c;float ring(float r,float a,float w){return smoothstep(w,0.,abs(r-a));}void main(){float r=length(u),a=atan(u.y,u.x);float i=.16*smoothstep(1.,.1,r)+.75*ring(r,.93,.012)+.35*ring(r,.86,.006)+.45*ring(r,.89,.02)*step(.55,fract(a*7.64-t*.12))+.3*ring(r,fract(t*.18),.03)*(1.-r);gl_FragColor=vec4(c*i*step(r,1.),i*step(r,1.));}'});
    const p=new THREE.Mesh(new THREE.PlaneGeometry(6.1,6.1),m);p.rotation.x=-PI/2;p.position.y=-.02;g.add(p);this.baseMat=m;this.scene.add(g)}
  _materials(car){const S=(c,m,r,x={})=>new THREE.MeshPhysicalMaterial({color:c,metalness:m,roughness:r,...x});
    const paint=S(this.paint,.72,.34,{clearcoat:1,clearcoatRoughness:.06});
    const glass=S(0x0a0d11,.1,.04,{transparent:true,opacity:.74,envMapIntensity:1.5,depthWrite:false});
    this.topGlass=glass.clone();this.topGlass.envMapIntensity=.35;
    this.m={paint,glass,drl:S(0xffffff,0,.3,{emissive:0xffffff,emissiveIntensity:.9}),tail:S(0x7a0a0a,0,.25,{emissive:0xff1a10,emissiveIntensity:.25}),tailbar:S(0xd8d8d8,.1,.3,{emissive:0xff2015,emissiveIntensity:.35}),
      rim:S(0x565b62,.85,.32),chrome:S(0x9a9ea5,.9,.25),tire:S(0x121314,0,.85),black:S(0x0c0d0f,.1,.55),gloss:S(0x08090b,.3,.12,{clearcoat:1}),dark:S(0x1a1b1e,0,.7),
      seat:S(0xeceae6,0,.6),fabric:S(0x55585c,0,.95),trim:S(0xcfccc6,0,.7),screen:S(0x0d1420,.2,.15,{emissive:0x2a5a9a,emissiveIntensity:.25})};
    car.traverse(o=>{if(!o.isMesh)return;const k=o.material.name;o.material=this.m[k]||this.m[o.name.split('_').pop()]||this.m.black;if(k==='glass'){o.renderOrder=2}});
    const top=car.getObjectByName('Top');top?.traverse(o=>{if(o.isMesh&&o.material===glass)o.material=this.topGlass});
    const hood=car.getObjectByName('Hood_paint');if(hood){this.m.hood=paint.clone();this.m.hood.side=THREE.DoubleSide;hood.material=this.m.hood}
    const liner=car.getObjectByName('Top_fabric');if(liner)liner.material=this.m.dark;
    this.topSolid=[];top?.traverse(o=>{if(o.isMesh&&o.material!==this.topGlass)this.topSolid.push(o)})}
  _studio(){const s=new THREE.Scene();const box=(c,i,w,h,p)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),side:2}));m.position.set(...p);m.lookAt(0,0,0);s.add(m)};
    const room=new THREE.Mesh(new THREE.SphereGeometry(20,32,16),new THREE.ShaderMaterial({side:1,vertexShader:'varying float y;void main(){y=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float y;void main(){float t=smoothstep(-.25,.9,y);gl_FragColor=vec4(mix(vec3(.07,.075,.085),vec3(.62,.66,.72),t),1.);}'}));s.add(room);
    box(0xffffff,4.8,5,14,[0,10,0]);box(0xffffff,3.2,14,2.4,[9,4.5,2]);box(0xf2f6ff,3.2,14,2.4,[-9,4.5,-2]);box(0xffffff,2,9,2,[0,4,11]);box(0xffffff,2,9,2,[0,4,-11]);
    const p=new THREE.PMREMGenerator(this.renderer),t=p.fromScene(s,.02).texture;p.dispose();s.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});return t}
  _shadow(){const c=document.createElement('canvas');c.width=128;c.height=256;const x=c.getContext('2d');x.filter='blur(14px)';x.fillStyle='#000';x.fillRect(30,34,68,188);if(x.filter!=='blur(14px)'){x.clearRect(0,0,128,256);x.save();x.scale(.5,1);const g=x.createRadialGradient(128,128,20,128,128,124);g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,256,256);x.restore()}
    const m=new THREE.Mesh(new THREE.PlaneGeometry(3.6,6.6),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,opacity:.85,depthWrite:false}));m.rotation.x=-PI/2;m.position.y=.004;this.scene.add(m)}
  _cable(){const v=(...a)=>new THREE.Vector3(...a);const curve=new THREE.CatmullRomCurve3([v(.93,.97,-2.0),v(1.12,.95,-2.05),v(1.3,.6,-2.2),v(1.42,.12,-2.5),v(1.75,.03,-3.1),v(2.3,.03,-3.8)]);
    this.cableMat=new THREE.ShaderMaterial({transparent:true,uniforms:{t:{value:0},on:{value:0},c:{value:new THREE.Color(this.holo?0x5dffa0:0x2fd566)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float t,on;uniform vec3 c;void main(){float p=pow(.5+.5*sin((u.x*3.+t)*6.2832),3.);gl_FragColor=vec4(mix(vec3(.13,.14,.16),mix(c*.35,c*1.25,p),on),1.-smoothstep(.45,.95,u.x));}'});
    const g=this.cable=new THREE.Group();g.add(new THREE.Mesh(new THREE.TubeGeometry(curve,60,.026,10),this.cableMat));
    const plug=new THREE.Mesh(new THREE.CapsuleGeometry(.045,.13,6,12),new THREE.MeshStandardMaterial({color:0x202226,roughness:.4}));plug.rotation.z=PI/2;plug.position.set(1.0,.97,-2.01);g.add(plug);g.visible=false;this.scene.add(g);
    this.port=new THREE.Mesh(new THREE.TorusGeometry(.06,.012,8,28),new THREE.MeshBasicMaterial({color:0x2fd566}));this.port.rotation.y=PI/2;this.port.position.set(.935,.97,-2.0);this.port.visible=false;this.scene.add(this.port)}
  _lamps(){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(230,240,255,.55)');g.addColorStop(1,'rgba(200,220,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);
    this.lamps=[.68,-.68].map(px=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));s.position.set(px,.66,2.3);s.scale.setScalar(1.3);this.scene.add(s);return s})}
  _pointer(){const c=this.canvas;let p=null;
    c.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;p={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now()};c.setPointerCapture(e.pointerId);this.vel=0});
    c.addEventListener('pointermove',e=>{if(!p||!e.isPrimary)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(Math.hypot(e.clientX-p.sx,e.clientY-p.sy)<5&&!p.moved)return;p.moved=true;this.tween=null;this.touched=true;
      this.vel=-dx*.0085;this.o.th+=this.vel;this.o.phi=Math.min(1.5,Math.max(.02,this.o.phi-dy*.006));this.kick()});
    const up=e=>{if(!p)return;const tap=!p.moved&&performance.now()-p.t<450;p=null;if(tap&&e.type==='pointerup'){this.vel=0;const h=this.pick(e);this.onTap?.(h)}else this.kick()};
    c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);c.addEventListener('dblclick',()=>this.setView(this.view))}
  pick(e){if(!this.car)return null;const b=this.canvas.getBoundingClientRect(),r=new THREE.Raycaster();r.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),this.cam);
    const h=r.intersectObject(this.car,true)[0];if(!h)return null;let o=h.object;while(o&&!this.parts[o.name])o=o.parent;if(o?.name==='Body'&&h.point.x>.7&&h.point.z<-1.75&&h.point.y>.75)return'Port';return o?.name||'Body'}
  resize(w,h){if(!w||!h||(w===this.w&&h===this.h))return;this.w=w;this.h=h;this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,this.holo?1.25:2));this.renderer.setSize(w,h,false);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();this.draw()}
  setView(v,instant){this.view=v;const to=VIEWS[v];this.touched=false;this.vel=0;const from={...this.o};let th=to.th;while(th-from.th>PI)th-=2*PI;while(th-from.th<-PI)th+=2*PI;
    const f={...from,z:from.z||0,ins:from.ins||0,d:this.dist||this._fit(from,from.box,from.pad)},g={...to,th,z:to.z||0,ins:to.ins||0};
    this.tween=instant?null:{t:0,f,g};if(instant)this.o=g;this.topTo=v==='climate'?0:1;if(instant)this.topCur=this.topTo;this.kick()}
  // o.ins (0..1) reserves `rail` px on the left for the menu icons and centres the car in the rest
  _place(o,d){const px=this.rail*(o.ins||0);if(px)this.cam.setViewOffset(this.w,this.h,-px/2,0,this.w,this.h);else if(this.cam.view?.enabled)this.cam.clearViewOffset();const t=this._t??=new THREE.Vector3();t.set(0,o.ty,o.z||0);const s=Math.sin(o.phi);this.cam.position.set(t.x+d*s*Math.sin(o.th),t.y+d*Math.cos(o.phi),t.z+d*s*Math.cos(o.th));this.cam.lookAt(t);this.cam.updateMatrixWorld()}
  _fit(o,box='car',pad=.94){if(this.holo&&pad>1)pad=.8;const [a,b]=BOX[box],v=new THREE.Vector3();const s=this.w?this.rail*(o.ins||0)/this.w:0;let lo=2,hi=40;for(let i=0;i<16;i++){const d=(lo+hi)/2;this._place(o,d);let m=0;for(let k=0;k<8;k++){v.set(k&1?a[0]:b[0],k&2?a[1]:b[1],k&4?a[2]:b[2]).project(this.cam);m=Math.max(m,Math.abs(v.x-s)/(1-s),Math.abs(v.y),v.z>1?9:0)}m>pad?lo=d:hi=d}return hi}
  apply(s,instant){this.state=s;const set=(n,on)=>{const p=this.parts[n];if(p){p.to=on?1:0;if(instant)p.cur=p.to}};
    set('Hood',s.frunk);set('Liftgate',s.trunk);for(const k of['LF','RF','LR','RR']){set('Door_'+k,s['door'+k]);const g=this.glass?.[k];if(g){g.to=s['win'+k]?1:0;if(instant)g.cur=g.to}}
    this.cable.visible=!!s.cable;this.port.visible=!!s.port&&!s.cable||!!s.charging;this.cableMat.uniforms.on.value=s.charging?1:0;
    if(this.m&&!this.holo){this.m.tail.emissiveIntensity=s.unlocked?1.1:.25;this.m.tailbar.emissiveIntensity=s.unlocked?1:.35;this.m.drl.emissiveIntensity=s.awake?1.1:.3;this.m.screen.emissiveIntensity=s.climate?.9:.25}
    this.kick()}
  flash(){this.flashT=0;this.kick()}
  setVisible(v){if(v===this.visible)return;this.visible=v;if(v)this.kick()}
  kick(){if(this.raf||this.dead||!this.visible)return;this.last=performance.now();this.raf=requestAnimationFrame(t=>this._tick(t))}
  _tick(now){this.raf=0;if(this.dead||!this.visible)return;const dt=Math.min(.2,Math.max(0,(now-this.last)/1000));this.last=now;let live=false;
    const step=(p,k)=>{if(p.cur===p.to)return;const d=p.to-p.cur;p.cur=Math.abs(d)<.002?p.to:p.cur+d*Math.min(1,dt*k);live=true};
    for(const n in this.parts){const p=this.parts[n];step(p,3.5);const a=OPEN[n];if(a){p.o.rotation[a[0]]=a[1]*p.cur;if(this.holo)for(const m of this.partMat[n])m.uniforms.c.value.lerpColors(HOLO,AMBER,p.cur)}}
    for(const k in this.glass||{}){const g=this.glass[k];step(g,3);g.o.position.y=g.y-.26*g.cur;}
    const T=this.topTo??1;this.topCur??=1;if(this.topCur!==T){const d=T-this.topCur;this.topCur=Math.abs(d)<.01?T:this.topCur+d*Math.min(1,dt*6);live=true}
    if(this.topGlass){this.topGlass.opacity=.05+.83*this.topCur;if(this.holo)this.topGlass.uniforms.op.value=this.topCur;for(const o of this.topSolid)o.visible=this.topCur>.6}
    if(this.tween){const w=this.tween;w.t=Math.min(1,w.t+dt/.95);const e=ease(w.t),o=this.o={...w.g};for(const k of['th','phi','ty','z','ins'])o[k]=w.f[k]+(w.g[k]-w.f[k])*e;const end=this._fit(w.g,w.g.box,w.g.pad);this.dist=w.f.d+(end-w.f.d)*e;if(w.t===1){this.tween=null;this.o={...w.g}}live=true}
    else{if(this.touched&&Math.abs(this.vel)>.0006){this.o.th+=this.vel*.4;this.vel*=.88;live=true}
      // keep the car filling the stage while it is being spun around
      this.dist=this._fit(this.o,this.o.box,this.o.pad)}
    if(this.flashT!=null){this.flashT+=dt;const on=Math.sin(this.flashT*11)>0&&this.flashT<2;for(const l of this.lamps)l.material.opacity=on?1:0;if(this.flashT>=2)this.flashT=null;live=true}
    if((this.state.charging||this.holo)&&this.ready&&!matchMedia('(prefers-reduced-motion: reduce)').matches){this.cableMat.uniforms.t.value-=dt*.55;this.holoT.value+=dt;if(!live){this._slow=setTimeout(()=>{const l=performance.now()-50;this.kick();this.last=l},50)}}
    this.draw(true);if(live)this.kick0()}
  kick0(){if(!this.raf)this.raf=requestAnimationFrame(t=>this._tick(t))}
  draw(placed){if(!this.w||this.dead)return;if(!placed)this.dist=this.tween?this.dist:this._fit(this.o,this.o.box,this.o.pad);this._place(this.o,this.dist);this.renderer.render(this.scene,this.cam);this.onFrame?.()}
  project(k){const v=new THREE.Vector3(...ANCHORS[k]).project(this.cam);return[(v.x+1)/2*this.w,(1-v.y)/2*this.h]}
  dispose(){this.dead=true;cancelAnimationFrame(this.raf);clearTimeout(this._slow);const mats=new Set(Object.values(this.m||{}));if(this.topGlass)mats.add(this.topGlass);mats.forEach(m=>m.dispose());this.baseMat?.dispose();this.scene.environment?.dispose();this.renderer.dispose();this.renderer.forceContextLoss()}
}
