// Bakes the CC-BY "Tesla Model Y 2025" GLB into a light model with one node per moving part.
// usage: node build-model.mjs in.glb out.glb
import {Document,NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify,meshopt,prune} from '@gltf-transform/functions';import {MeshoptDecoder,MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const src=await io.read(process.argv[2]);
const GROUND=.8183;
// part -> hinge position (car space: +x driver side, +y up, +z front). Door pivots are read from the source.
const pivots={Body:[0,0,0],Top:[0,0,0],Hood:[0,.30+GROUND,1.12]};
const doorName={'DOOR-L-F':'Door_LF','DOOR-R-F':'Door_RF','DOOR-L-B':'Door_LR','DOOR-R-B':'Door_RR','DOOR-B':'Liftgate'};
const MAT={carpaint:'paint',tire:'tire',material:'rim',wheel_metal:'chrome',d_glass:'glass',vd_glass:'glass',glass:'glass',mirror:'chrome',chrome2:'chrome',mattemetal:'chrome',brakedisc:'chrome',capiler:'dark',
 black_matt:'black',black_shiny:'gloss',mesh:'black',sound:'black',leather_Black:'dark',leather_White:'seat',door_fabric:'fabric',Plastic_white:'fabric',dash_leather:'trim',interior:'black',red_s:'tail',Plastic_red:'dark',
 lights1:'drl',lights2:'trim',lamp:'tail',light3:'tailbar',Display:'screen',Display2:'screen',button:'chrome'};
const groups={};
for(const n of src.getRoot().listNodes()){const mesh=n.getMesh();if(!mesh)continue;
 let part='Body';for(let q=n;q;q=q.getParentNode())if(doorName[q.getName()]){part=doorName[q.getName()];pivots[part]??=q.getWorldTranslation().map((v,i)=>v+(i===1?GROUND:0));}
 const M=n.getWorldMatrix(),nm=n.getName();
 for(const p of mesh.listPrimitives()){const m=p.getMaterial().getName();if(m==='plate')continue;
  const a=p.getAttribute('POSITION'),b=p.getAttribute('NORMAL'),ix=p.getIndices().getArray(),N=a.getCount();
  const P=new Float32Array(N*3),Q=new Float32Array(N*3),mn=[9,9,9],mx=[-9,-9,-9];
  // cofactor matrix handles the mirrored / scaled parents
  const c=[M[5]*M[10]-M[6]*M[9],M[6]*M[8]-M[4]*M[10],M[4]*M[9]-M[5]*M[8],M[2]*M[9]-M[1]*M[10],M[0]*M[10]-M[2]*M[8],M[1]*M[8]-M[0]*M[9],M[1]*M[6]-M[2]*M[5],M[2]*M[4]-M[0]*M[6],M[0]*M[5]-M[1]*M[4]];
  const det=M[0]*c[0]+M[1]*c[1]+M[2]*c[2];
  for(let i=0;i<N;i++){const e=a.getElement(i,[]),f=b.getElement(i,[]);let l=0;const q=[];
   for(let j=0;j<3;j++){const v=M[j]*e[0]+M[4+j]*e[1]+M[8+j]*e[2]+M[12+j]+(j===1?GROUND:0);P[i*3+j]=v;mn[j]=Math.min(mn[j],v);mx[j]=Math.max(mx[j],v);q[j]=(c[j]*f[0]+c[3+j]*f[1]+c[6+j]*f[2])*Math.sign(det);l+=q[j]*q[j]}
   l=Math.sqrt(l)||1;for(let j=0;j<3;j++)Q[i*3+j]=q[j]/l}
  let out=MAT[m]||'black',pt=part;const y0=mn[1]-GROUND,T=ix.length/3;
  if(part==='Body'){
   if(m==='carpaint'&&mn[2]>1&&mx[0]<.75)pt='Hood';
   if(m==='chrome2'&&mn[2]>2.2)pt='Hood'; // badge
   if((m==='d_glass'&&mx[1]-GROUND>.7)||m==='vd_glass'||/roof/.test(nm)||(m==='black_matt'&&y0>.6&&T<4000&&mn[2]<-1.3)||(y0>.59&&mx[1]-GROUND<.75&&mx[2]<.5&&mn[2]>.1))pt='Top';
   if(/surface68|rface10Tesla|surface24_|surface93_/i.test(nm))out='seat';
   if(m==='red_s'||m==='lamp')out='tail';
  }
  if(m==='carpaint'&&pt==='Body'&&T===5146)out='gloss'; // roof rear trim strip
  const key=pt+'|'+out;const g=groups[key]??={pt,out,P:[],Q:[],I:[],n:0};
  g.P.push(P);g.Q.push(Q);const flip=det<0,J=new Uint32Array(ix.length);
  for(let i=0;i<ix.length;i+=3){J[i]=ix[i]+g.n;J[i+1]=ix[i+(flip?2:1)]+g.n;J[i+2]=ix[i+(flip?1:2)]+g.n}g.I.push(J);g.n+=N}}
const d=new Document();d.getRoot().getAsset().extras=src.getRoot().getAsset().extras;const buf=d.createBuffer(),scene=d.createScene(),nodes={},mats={};
const cat=(L,C)=>{const o=new C(L.reduce((s,x)=>s+x.length,0));let k=0;for(const x of L){o.set(x,k);k+=x.length}return o};
for(const g of Object.values(groups)){const pv=pivots[g.pt];
 const parent=nodes[g.pt]??=(()=>{const n=d.createNode(g.pt).setTranslation(pv);scene.addChild(n);return n})();
 const P=cat(g.P,Float32Array);for(let i=0;i<P.length;i++)P[i]-=pv[i%3];
 const mat=mats[g.out]??=d.createMaterial(g.out);
 const pr=d.createPrimitive().setMaterial(mat).setAttribute('POSITION',d.createAccessor().setType('VEC3').setArray(P).setBuffer(buf)).setAttribute('NORMAL',d.createAccessor().setType('VEC3').setArray(cat(g.Q,Float32Array)).setBuffer(buf)).setIndices(d.createAccessor().setType('SCALAR').setArray(cat(g.I,Uint32Array)).setBuffer(buf));
 // paint and glass keep their silhouette; tyres and hidden interior bits get squeezed
 const [ratio,error]={paint:[.8,.0004],glass:[1,0],drl:[1,0],tail:[1,0],tailbar:[1,0],tire:[.1,.004],black:[.3,.0015],dark:[.4,.0015],seat:[.35,.0015],fabric:[.25,.002],rim:[.5,.001],chrome:[.3,.0015]}[g.out]||[.5,.001];
 const mesh=d.createMesh(g.pt+'_'+g.out).addPrimitive(pr);parent.addChild(d.createNode(g.pt+'_'+g.out).setMesh(mesh));
 pr.setExtras({ratio,error});}
const {weldPrimitive,simplifyPrimitive}=await import('@gltf-transform/functions');let tot=0;
for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives()){const {ratio,error}=p.getExtras();p.setExtras({});weldPrimitive(p);if(ratio<1)simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio,error,lockBorder:false});const t=p.getIndices().getCount()/3;tot+=t;console.log(m.getName(),t)}
console.log('total',tot,pivots);
await d.transform(prune({keepAttributes:true}),meshopt({encoder:MeshoptEncoder,level:'high'}));await io.write(process.argv[3],d);
