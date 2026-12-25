// custom:tesla-3d-card — Tesla-app style card for the tesla_fleet integration.
import {CarStage} from './car.js';
const BAD=new Set(['unknown','unavailable','',undefined,null]);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=n=>`<ha-icon icon="mdi:${n}"></ha-icon>`;
const PAINT={silver:0xb4b9bf,white:0xf1f2f3,black:0x0d0e10,grey:0x4b4f55,blue:0x173a78,red:0x8f0f16};
const MENU=[['controls','car-outline','Controls'],['climate','fan','Climate'],['charging','lightning-bolt','Charging'],['location','navigation-variant-outline','Location'],['security','shield-outline','Security & Software']];
const RAIL={controls:'car-outline',climate:'thermometer',charging:'ev-station',location:'map-marker-outline',security:'shield-outline'};
const TITLE=Object.fromEntries(MENU.map(m=>[m[0],m[2]]));
const LV=['off','low','medium','high'];

class Tesla3DCard extends HTMLElement{
  static getStubConfig(){return{prefix:'garage_tesla',name:'Model Y'}}
  setConfig(c){this.c={prefix:'garage_tesla',name:'Model Y',color:'silver',model:'/local/tesla/model_y_2025.glb?v=1',...c};
    const col=this.c.color;this.paint=PAINT[col]??(/^#[0-9a-f]{6}$/i.test(col)?parseInt(col.slice(1),16):PAINT.silver);
    this.busy=new Set();if(!this.shadowRoot)this.attachShadow({mode:'open'});this._shell();if(this._hass)this._update(true)}
  getCardSize(){return 8}
  getGridOptions(){return{columns:12,min_columns:6}}
  set hass(h){const old=this._hass;this._hass=h;if(!this.c)return;if(this.map)this.map.hass=h;if(this.graph)this.graph.hass=h;
    if(!old||this._ids().some(e=>old.states[e]!==h.states[e]))this._update()}
  _ids(){if(!this._idl){const p=this.c.prefix;this._idl=Object.keys(this._hass.states).filter(e=>e.split('.')[1].startsWith(p+'_'));}return this._idl}
  // ---- state helpers
  id(d,n){return`${d}.${this.c.prefix}_${n}`}
  st(d,n){return this._hass?.states[this.id(d,n)]}
  s(d,n){return this.st(d,n)?.state}
  on(d,n){return this.s(d,n)==='on'}
  num(d,n){const v=parseFloat(this.s(d,n));return isNaN(v)?null:v}
  unit(d,n){return this.st(d,n)?.attributes.unit_of_measurement||''}
  miles(n){const v=this.num('sensor',n);return v==null?'—':Math.round(/^km/.test(this.unit('sensor',n))?v*.621371:v)}
  f(v,u){return v==null||isNaN(v)?null:Math.round(/C/.test(u)?v*9/5+32:v)}
  tempF(n){return this.f(this.num('sensor',n),this.unit('sensor',n))}
  get sysC(){return/C/.test(this._hass.config.unit_system.temperature)}
  get climate(){const c=this.st('climate','climate'),a=c?.attributes||{};return{on:c&&!BAD.has(c.state)&&c.state!=='off',set:this.f(a.temperature,this.sysC?'C':'F'),min:this.f(a.min_temp??15,this.sysC?'C':'F'),max:this.f(a.max_temp??28,this.sysC?'C':'F'),preset:a.preset_mode,ok:c&&!BAD.has(c.state)}}
  get charging(){return['charging','starting'].includes(this.s('sensor','charging'))}
  get cable(){return this.on('binary_sensor','charge_cable')}
  unk(d,n){return BAD.has(this.s(d,n))}
  get locked(){return this.s('lock','lock')==='locked'}
  get open(){return this.s('lock','lock')==='unlocked'}
  get lockTxt(){const s=this.s('lock','lock');return BAD.has(s)?'Lock unknown':s[0].toUpperCase()+s.slice(1)}
  get lockIcon(){return this.locked?'lock':this.open?'lock-open-variant':'lock-question'}
  opens(){const o=[];for(const[e,n]of[['front_driver_door','Driver door'],['front_passenger_door','Passenger door'],['rear_driver_door','Rear left door'],['rear_passenger_door','Rear right door']])if(this.on('binary_sensor',e))o.push(n);
    if(this.s('cover','frunk')==='open')o.push('Frunk');if(this.s('cover','trunk')==='open')o.push('Trunk');if(this.s('cover','windows')==='open')o.push('Windows');return o}
  statusLine(){const eta=this.s('sensor','time_to_arrival');if(!BAD.has(eta)){const m=Math.round((new Date(eta)-Date.now())/6e4);if(m>=0){const d=this.miles('distance_to_arrival');return`Arriving in ${m} min${d==='—'?'':` · ${d} mi`}`}}
    const l=this.s('device_tracker','location'),w=l==='home'?'Home':l==='not_home'?'Away':BAD.has(l)?'':l;const b=this.on('binary_sensor','user_present')?'In use':this.on('binary_sensor','status')?'Parked':'Asleep';return[b,w].filter(Boolean).join(' · ')}
  fullIn(){const t=this.s('sensor','time_to_full_charge');if(BAD.has(t))return'';const m=Math.max(0,Math.round((new Date(t)-Date.now())/6e4)),h=Math.floor(m/60);return h>=24?`${Math.floor(h/24)}d ${h%24}h`:h?`${h}h ${m%60}m`:`${m}m`}
  // ---- dom
  _shell(){this.stage?.dispose();this.stage=null;this.map=this.graph=null;this._idl=null;this._html={};
    let tab='home';if(!this.c.hologram)try{tab=sessionStorage.getItem('tesla3d-tab')||'home'}catch{}this.tab=tab==='home'||TITLE[tab]?tab:'home';
    this.shadowRoot.innerHTML=`<style>${CSS}${this.c.hologram?HCSS:''}</style><ha-card dir="ltr" class="swiper"><div class="top"></div>
      <div class="stage"><canvas></canvas><img class="fallback" src="/local/tesla/model_y.svg?v=3" alt=""><div class="spots"></div></div>
      <div class="panel"></div><div class="keep"></div><div class="toast" role="status"></div><div class="sheet"></div></ha-card>`;
    const q=s=>this.shadowRoot.querySelector(s);this.$={card:q('ha-card'),top:q('.top'),stage:q('.stage'),canvas:q('canvas'),spots:q('.spots'),panel:q('.panel'),keep:q('.keep'),toast:q('.toast'),sheet:q('.sheet')};
    // class "swiper" on ha-card is on hass-swipe-navigation's ignore list: dragging the car must not change tabs.
    // (It listens in the capture phase, so stopPropagation in here cannot block it.)
    this.$.card.addEventListener('click',e=>{const b=e.composedPath().find(n=>n.dataset?.a);if(b&&!b.disabled)this._act(b.dataset.a,b.dataset.v)});
    this.$.panel.addEventListener('input',e=>{if(e.target.dataset.sl){this.drag=true;this._fill(e.target);const o=this.shadowRoot.querySelector(`[data-out="${e.target.dataset.sl}"]`);if(o)o.textContent=e.target.value}});
    this.$.panel.addEventListener('change',e=>{const n=e.target.dataset.sl;if(n){this.drag=false;this._call('number','set_value',{value:+e.target.value},this.id('number',n))}});
    this.$.keep.addEventListener('input',e=>{if(e.target.matches('.nav input'))this._draft(e.target.value)});
    this.$.keep.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&e.target.matches('input'))this._act('nav')});
    this._ro?.disconnect();this._ro=new ResizeObserver(()=>{const r=this.$.stage;this.stage?.resize(r.clientWidth,r.clientHeight)});this._ro.observe(this.$.stage);
    this._io?.disconnect();this._io=new IntersectionObserver(e=>{this._seen=e[e.length-1].isIntersecting;this.stage?.setVisible(this._seen)});this._io.observe(this);
    if(this.isConnected)this._start()}
  connectedCallback(){clearTimeout(this._bye);if(this.c){this._ro?.observe(this.$.stage);this._io?.observe(this);if(!this.stage)this._start()}}
  disconnectedCallback(){this._ro?.disconnect();this._io?.disconnect();this.stage?.setVisible(false);this._bye=setTimeout(()=>{this.stage?.dispose();this.stage=null;const c=this.$.canvas,n=c.cloneNode();c.replaceWith(n);this.$.canvas=n;this.$.card.classList.remove('ready')},4000)}
  async _start(){let st;try{st=this.stage=new CarStage(this.$.canvas,{url:this.c.model,paint:this.paint,holo:this.c.hologram,rail:this.c.hologram?0:52,onFrame:()=>this._spots(),onTap:p=>this._tap(p)});
      st.setVisible(this._seen??true);st.resize(this.$.stage.clientWidth,this.$.stage.clientHeight);st.setView(this.tab,true);if(this._hass)st.apply(this._car(),true);await st.init();if(this.stage===st)this.$.card.classList.add('ready')}
    catch(e){console.error('tesla-3d-card: 3D unavailable, showing flat image',e);this.$.card.classList.add('no3d')}}
  _car(){const w=e=>this.on('binary_sensor',e);const all=this.s('cover','windows')==='open',any=['front_driver_window','front_passenger_window','rear_driver_window','rear_passenger_window'].some(w);const win=e=>w(e)||(all&&!any);
    return{frunk:this.s('cover','frunk')==='open',trunk:this.s('cover','trunk')==='open',doorLF:w('front_driver_door'),doorRF:w('front_passenger_door'),doorLR:w('rear_driver_door'),doorRR:w('rear_passenger_door'),
      winLF:win('front_driver_window'),winRF:win('front_passenger_window'),winLR:win('rear_driver_window'),winRR:win('rear_passenger_window'),
      cable:this.cable,charging:this.charging,port:this.s('cover','charge_port_door')==='open',unlocked:this.s('lock','lock')==='unlocked',awake:this.on('binary_sensor','status'),climate:this.climate.on}}
  _set(k,el,h){if(this._html[k]!==h){this._html[k]=h;el.innerHTML=h;return true}}
  _update(){if(!this._hass||!this.$)return;const car=this._car(),k=JSON.stringify(car);if(this.stage&&this._ck!==k){this._ck=k;this.stage.apply(car)}
    this.$.card.dataset.tab=this.tab;this._set('top',this.$.top,this._top());if(!this.drag&&this._set('panel',this.$.panel,this['p_'+this.tab]()))this.$.panel.querySelectorAll('input[type=range]').forEach(i=>this._fill(i));
    this._set('spots',this.$.spots,this._spotHtml());this._keep();this._spots()}
  _fill(i){i.style.setProperty('--p',(i.value-i.min)/(i.max-i.min)*100+'%')}
  _go(t){this.tab=t;this.drag=false;if(!this.c.hologram)try{sessionStorage.setItem('tesla3d-tab',t)}catch{}this.stage?.setView(t);this._update();this.$.panel.animate?.([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:320,easing:'ease-out'})}
  /** Free the GPU context right away (used by popups on close). */
  destroy(){clearTimeout(this._bye);this._ro?.disconnect();this._io?.disconnect();const s=this.stage;this.stage=null;s?.dispose();this.remove();clearTimeout(this._bye)}
  // ---- markup
  _batt(){const l=this.num('sensor','battery_level'),v=l==null?0:Math.round(l),lim=this.num('number','charge_limit')??100;const ok=this.c.hologram?'#9dffc4':'#2fd566',c=this.charging?ok:v<10?'#ff453a':v<20?'#ffb020':ok;
    return`<div class="batt"><span class="cell"><i style="width:${v}%;background:${c}"></i><u style="left:${lim}%"></u></span><b>${l==null?'—':v+'%'}</b><span class="rng">${this.miles('battery_range')} mi</span>${this.charging?ic('lightning-bolt'):''}</div>`}
  _top(){if(this.tab!=='home')return`<button class="back" data-a="go" data-v="home" aria-label="Back">${ic('chevron-left')}</button><button class="ttl" data-a="go" data-v="home">${TITLE[this.tab]}</button><div class="mini">${this._batt()}</div>`;
    return`<div class="hd"><div class="name">${esc(this.c.name)}</div>${this._batt()}<div class="sub">${esc(this.statusLine())}</div>${this.c.hologram?'':this.detail()}</div>${this.odo()}`}
  detail(){const o=this.opens();if(o.length)return`<div class="sub warn">${esc(o.join(', '))} open</div>`;const t=this.tempF('inside_temperature'),f=this.charging&&this.fullIn();
    return`<div class="sub">${[t!=null&&`Interior ${t}°F`,f&&`${f} to full`].filter(Boolean).join(' · ')||'&nbsp;'}</div>`}
  // topic icons on the left edge of the 3D view (wall-panel hologram keeps the list)
  rail(){const st={controls:this.opens().length||this.open?'warn':'',climate:this.climate.on?'act':'',charging:this.charging?'chg':'',security:this.on('update','update')?'dot':this.on('switch','sentry_mode')?'act':''};
    return`<nav class="rail">${MENU.map(([k,,n])=>`<button class="${st[k]||''}" data-a="go" data-v="${k}" aria-label="${n}" title="${n}">${ic(RAIL[k])}</button>`).join('')}</nav>`}
  odo(){const v=this.miles('odometer');return v==='—'?'':`<div class="odo" aria-label="Odometer"><b>${v.toLocaleString('en-US')}</b> mi<small>Odometer</small></div>`}
  _q(a,icon,label,on,v='',cls=''){const b=this.busy.has(a+v);return`<button class="q ${on?'on':''} ${cls} ${b?'busy':''}" data-a="${a}" data-v="${v}" ${b?'disabled':''} aria-label="${label}" aria-pressed="${!!on}">${ic(b?'loading':icon)}<span>${label}</span></button>`}
  p_home(){const c=this.climate,o=this.opens(),t=this.tempF('inside_temperature');
    const sub={controls:o.length?`${o.join(', ')} open`:this.lockTxt,climate:c.on?`On · ${c.set}°F`:`Interior ${t??'—'}°F`,charging:this.charging?`${this.num('sensor','charger_power')??0} kW · ${this.fullIn()} remaining`:this.s('sensor','charging')==='complete'?'Charge complete':this.cable?'Plugged in':this.unk('binary_sensor','charge_cable')?'Unknown':'Not plugged in',
      location:this.statusLine(),security:`Sentry ${this.on('switch','sentry_mode')?'on':this.unk('switch','sentry_mode')?'unknown':'off'}${this.on('update','update')?' · Update available':''}`};
    return`<div class="quick">${this._q('lock',this.lockIcon,this.lockTxt,this.open)}${this._q('climate','fan','Climate',c.on,'',c.on?'spin':'')}${this._q('charge','lightning-bolt',this.charging?'Charging':'Charge',this.charging)}${this._q('frunk','car-select','Frunk',this.s('cover','frunk')==='open')}</div>
      ${this.c.hologram?`<div class="menu">${MENU.map(([k,i,n])=>`<button data-a="go" data-v="${k}">${ic(i)}<span><b>${n}</b><small class="${k==='controls'&&(o.length||this.open)?'warn':''}">${esc(sub[k])}</small></span>${ic('chevron-right')}</button>`).join('')}</div>`:''}`}
  p_controls(){const w=this.s('cover','windows')==='open';return`<div class="quick five">${this._q('flash','car-light-high','Flash')}${this._q('honk','bullhorn','Honk')}${this._q('windows',w?'arrow-up-bold-box-outline':'car-door',w?'Close':'Vent',w)}${this._q('homelink','garage-variant','HomeLink')}${this._q('wake','power','Wake',this.on('binary_sensor','status'))}</div>`}
  p_climate(){const c=this.climate,def=this.on('switch','defrost'),t=this.tempF('inside_temperature'),o=this.tempF('outside_temperature'),pr=c.preset;const p=(v,i,l)=>this._q('preset',i,l,pr===v,v);
    return`<div class="info">Interior ${t??'—'}°F&ensp;·&ensp;Exterior ${o??'—'}°F</div>
      <div class="temp">${this._q('climate','power',c.on?'On':'Off',c.on)}<div class="dial"><button data-a="temp" data-v="-1" aria-label="Cooler">${ic('chevron-left')}</button><b>${this._pend??c.set??'—'}°</b><button data-a="temp" data-v="1" aria-label="Warmer">${ic('chevron-right')}</button></div>${this._q('windows','car-door',this.s('cover','windows')==='open'?'Close':'Vent',this.s('cover','windows')==='open')}</div>
      <div class="quick">${this._q('defrost','car-defrost-front','Defrost',def)}${p('keep','fan-auto','Keep')}${p('dog','dog-side','Dog')}${p('camp','tent','Camp')}</div>`}
  slider(n,label,unit){const e=this.st('number',n);if(!e||BAD.has(e.state))return'';const a=e.attributes;return`<label class="sl"><span>${label}<b><span data-out="${n}">${Math.round(e.state)}</span>${unit}</b></span><input type="range" data-sl="${n}" aria-label="${label}" min="${a.min}" max="${a.max}" step="${a.step||1}" value="${Math.round(e.state)}"></label>`}
  p_charging(){const ch=this.charging,s=this.s('sensor','charging'),l=this.num('sensor','battery_level');const v=(n,d=0)=>{const x=this.num('sensor',n);return x==null?'—':x.toFixed(d)};
    const head=ch?`${this.fullIn()} remaining`:s==='complete'?'Charge complete':this.cable?'Plugged in · not charging':this.unk('binary_sensor','charge_cable')?'Unknown':'Not plugged in';const po=this.s('cover','charge_port_door')==='open';
    return`<div class="big"><b>${l==null?'—':Math.round(l)}<small>%</small></b><span>${head}</span></div>
      ${ch?`<div class="nums"><div><b>${v('charger_power')}</b>kW</div><div><b>+${this.miles('charge_rate')}</b>mi/hr</div><div><b>${v('charger_current')}</b>A</div><div><b>${v('charger_voltage')}</b>V</div><div><b>+${v('charge_energy_added',1)}</b>kWh</div></div>`:''}
      ${this.slider('charge_limit','Charge limit','%')}${this.slider('charge_current','Charge current',' A')}
      <div class="btns"><button class="btn ${ch?'':'pri'}" data-a="charge" ${this.busy.has('charge')||(!ch&&!this.cable)?'disabled':''}>${ch?'Stop charging':'Start charging'}</button><button class="btn" data-a="port" ${this.busy.has('port')||(po&&this.cable)?'disabled':''}>${this.cable&&po?'Cable connected':po?'Close charge port':'Open charge port'}</button></div>`}
  p_location(){return`<div class="info">${esc(this.statusLine())}</div>`}
  p_security(){const u=this.st('update','update'),o=this.opens();const row=(i,t,s,a,on)=>`<button class="row" data-a="${a}" ${this.busy.has(a)?'disabled':''} role="switch" aria-checked="${on}">${ic(i)}<span><b>${t}</b><small>${s}</small></span><em class="${on?'on':''}"></em></button>`;
    return`<div class="menu">${row('lock','Car lock',this.lockTxt,'lock',this.locked)}${row('shield-car','Sentry Mode',this.on('switch','sentry_mode')?'Watching':this.unk('switch','sentry_mode')?'Unknown':'Off','sentry',this.on('switch','sentry_mode'))}
      <div class="row">${ic('car-door')}<span><b>Openings</b><small class="${o.length?'warn':''}">${o.length?esc(o.join(', '))+' open':this.unk('cover','trunk')||this.unk('binary_sensor','front_driver_door')?'Unknown':'Everything closed'}</small></span></div>
      <button class="row" data-a="more" data-v="${this.id('update','update')}">${ic('download-outline')}<span><b>Software</b><small>${u?.state==='on'?`Update available: ${esc(u.attributes.latest_version)}`:esc(u?.attributes.installed_version||'—')}</small></span>${ic('chevron-right')}</button></div>`}
  _spotHtml(){const b=(k,a,t,on,x='')=>`<button class="spot ${on?'on':''} ${x}" data-k="${k}" data-a="${a}" ${this.busy.has(a)?'disabled':''}>${this.busy.has(a)?ic('loading'):t}</button>`;
    if(this.tab==='controls'){const f=this.s('cover','frunk')==='open',t=this.s('cover','trunk')==='open',p=this.s('cover','charge_port_door')==='open';
      return b('frunk','frunk',f?'Frunk open':'Open<br>Frunk',f)+b('trunk','trunk',t?'Close<br>Trunk':'Open<br>Trunk',t)+b('lock','lock',ic(this.lockIcon),this.open,'round" aria-label="'+(this.locked?'Unlock':'Lock'))+b('port','port',ic('lightning-bolt'),p,'round sm" aria-label="Charge port')}
    if(this.tab==='climate'){const h=(k,e,i,l)=>{const v=this.s('select',e);if(BAD.has(v))return'';const n=LV.indexOf(v),o=this.st('select',e).attributes.options||LV,m=o.length-1,a=o.indexOf(v);return`<button class="spot heat ${n>0?'on':''}" data-k="${k}" data-a="heat" data-v="${e}" aria-label="${l}: ${v}" ${this.busy.has('heat'+e)?'disabled':''}>${ic(this.busy.has('heat'+e)?'loading':i)}<span class="lv">${Array.from({length:m},(_,j)=>`<i class="${j<a?'x':''}"></i>`).join('')}</span></button>`};
      return h('seatL','seat_heater_front_left','car-seat-heater','Driver seat heater')+h('seatR','seat_heater_front_right','car-seat-heater','Passenger seat heater')+h('wheel','steering_wheel_heater','steering','Steering wheel heater')}
    return(this.tab==='home'&&!this.c.hologram?this.rail():'')+(this.on('switch','sentry_mode')?'<div class="sentry"><i></i>Sentry</div>':'')}
  _spots(){if(!this.stage?.w)return;for(const e of this.$.spots.children){const k=e.dataset.k;if(!k)continue;const[x,y]=this.stage.project(k);e.style.transform=`translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`}}
  // the draft survives the dashboard's auto-reload card
  _draft(v){try{if(v===undefined)return sessionStorage.getItem('tesla3d-dest')||'';sessionStorage.setItem('tesla3d-dest',v)}catch{return''}}
  async _keep(){const want=this.tab==='location'?'map':this.tab==='charging'?'graph':'';if(this._kept===want)return;this._kept=want;this.map=this.graph=null;const k=this.$.keep;k.innerHTML='';if(!want)return;
    if(want==='map')k.innerHTML=`<div class="nav"><input type="text" maxlength="255" placeholder="Navigate to address or place" aria-label="Destination"><button data-a="nav" aria-label="Send to car">${ic('send')}</button></div><div class="btns"><button class="btn" data-a="navhome">${ic('home-outline')} Navigate home</button></div>`,k.querySelector('input').value=this._draft();
    try{const H=await window.loadCardHelpers();if(this._kept!==want)return;
      const el=H.createCardElement(want==='map'?{type:'map',entities:[{entity:this.id('device_tracker','location'),name:'Y'}],hours_to_show:24,default_zoom:14,aspect_ratio:'16:10',theme_mode:'dark'}
        :{type:'custom:mini-graph-card',name:'Battery · 24h',hours_to_show:24,points_per_hour:4,line_width:3,height:80,show:{fill:'fade',labels:false,icon:false,state:false},line_color:this.c.hologram?'#2ff0ff':'#2fd566',entities:[{entity:this.id('sensor','battery_level')}]});
      el.hass=this._hass;this[want]=el;if(want==='map')el.classList.add('mapc');want==='map'?k.prepend(el):k.append(el)}catch(e){console.warn('tesla-3d-card: helper card failed',e)}}
  // ---- actions
  _tap(p){if(this.tab==='home')return p&&this._go(p==='Port'?'charging':'controls');if(this.tab==='controls'){const a={Hood:'frunk',Liftgate:'trunk',Port:'port'}[p];if(a)this._act(a)}}
  _ask(text,yes,swap){return new Promise(res=>{const s=this.$.sheet;s.innerHTML=`<div class="box" role="alertdialog"><p>${text}</p>${(b=>swap?b.reverse():b)([`<button class="btn pri" data-y="1">${yes}</button>`,'<button class="btn" data-y="0">Cancel</button>']).join('')}</div>`;s.classList.add('show');s.onclick=e=>{e.stopPropagation();const y=e.target.closest('[data-y]');if(y||e.target===s){s.classList.remove('show');s.onclick=null;res(y?.dataset.y==='1')}}})}
  _say(t,err,ms=2600){const e=this.$.toast;e.textContent=t;e.className='toast show'+(err?' err':'');clearTimeout(this._tt);if(ms)this._tt=setTimeout(()=>e.classList.remove('show'),ms)}
  async _call(d,s,data,entity,key,ok){if(key){if(this.busy.has(key))return;this.busy.add(key);this._update()}
    this._say(this.on('binary_sensor','status')?'Sending…':'Waking car…',false,0);
    try{await this._hass.callService(d,s,data||{},entity?{entity_id:entity}:undefined);this._say(ok||'Done');return true}
    catch(e){this._say(e?.message||'Command failed',true,6000);return false}finally{if(key){this.busy.delete(key);this._update()}}}
  async _act(a,v){const C=this.id.bind(this);
    switch(a){
      case'go':return this._go(v);
      case'more':return this.dispatchEvent(new CustomEvent('hass-more-info',{bubbles:true,composed:true,detail:{entityId:v}}));
      case'lock':{const l=this.locked;if(!l&&!this.open)return this._say('Lock state unknown – try Wake first',true);if(l&&!await this._ask('Unlock the car?','Unlock'))return;return this._call('lock',l?'unlock':'lock',{},C('lock','lock'),a,l?'Unlocked':'Locked')}
      case'climate':return this.climate.on?this._call('script','tesla_climate_off',{},null,a,'Climate off'):this._call('script','tesla_precondition',{},null,a,'Climate on');
      case'temp':{const c=this.climate;if(c.set==null)return this._say('Climate is unavailable',true);this._pend=Math.min(c.max,Math.max(c.min,(this._pend??c.set)+ +v));this._update();clearTimeout(this._pt);
        this._pt=setTimeout(async()=>{const f=this._pend,t=this.sysC?Math.min(28,Math.max(15,+((f-32)*5/9).toFixed(1))):f;await this._call('climate','set_temperature',{temperature:t},C('climate','climate'),null,`Set to ${f}°F`);if(this._pend===f){this._pend=null;this._update()}},900);return}
      case'preset':{const on=this.climate.preset===v;return this._call('climate','set_preset_mode',{preset_mode:on?'off':v},C('climate','climate'),a+v)}
      case'defrost':case'sentry':{const e=C('switch',a==='sentry'?'sentry_mode':a);return this._call('switch',this._hass.states[e]?.state==='on'?'turn_off':'turn_on',{},e,a)}
      case'heat':{const e=this.st('select',v),o=e?.attributes.options||LV,i=o.indexOf(e?.state);return this._call('select','select_option',{option:o[i<=0?o.length-1:i-1]},C('select',v),a+v)}
      case'charge':if(!this.charging&&!this.cable)return this._say('Plug in the car first',true);return this._call('switch',this.charging?'turn_off':'turn_on',{},C('switch','charge'),a,this.charging?'Charging stopped':'Charging started');
      case'port':{const o=this.s('cover','charge_port_door')==='open';if(o&&this.cable)return this._say('Cable is connected');return this._call('cover',o?'close_cover':'open_cover',{},C('cover','charge_port_door'),a)}
      case'frunk':if(this.s('cover','frunk')==='open')return this._say('Close the frunk by hand');if(!await this._ask('Open the frunk?','Open')||!await this._ask('Are you sure?','Yes, open frunk',true))return;return this._call('cover','open_cover',{},C('cover','frunk'),a,'Frunk opened');
      case'trunk':{const o=this.s('cover','trunk')==='open';if(!await this._ask(o?'Close the trunk?':'Open the trunk?',o?'Close':'Open'))return;return this._call('cover',o?'close_cover':'open_cover',{},C('cover','trunk'),a)}
      case'windows':{const o=this.s('cover','windows')==='open';if(!await this._ask(o?'Close all windows?':'Vent all windows?',o?'Close':'Vent'))return;return this._call('cover',o?'close_cover':'open_cover',{},C('cover','windows'),a)}
      case'flash':if(await this._call('button','press',{},C('button','flash_lights'),a,'Lights flashed'))this.stage?.flash();return;
      case'honk':if(!await this._ask('Honk the horn?','Honk'))return;return this._call('button','press',{},C('button','honk_horn'),a);
      case'homelink':if(!await this._ask('Trigger HomeLink (garage door)?','Trigger'))return;return this._call('button','press',{},C('button','homelink'),a);
      case'wake':return this._call('button','press',{},C('button','wake'),a,'Awake');
      case'nav':{const i=this.$.keep.querySelector('.nav input'),d=i?.value.trim();if(!d)return this._say('Enter a destination',true);if(await this._call('script','tesla_navigate',{destination:d},null,a,'Sent to car')){i.value='';this._draft('')}return}
      case'navhome':return this._call('script','tesla_navigate_to',{target:'home'},null,a,'Sent to car');
    }}
}
const CSS=`
:host{display:block;--g:#2fd566}*{box-sizing:border-box}
ha-card{position:relative;overflow:hidden;color:#f4f5f6;background:#111214;border:0;border-radius:24px;padding:20px 20px 16px;font-family:"Gotham SSm","Montserrat",Inter,Roboto,system-ui,sans-serif;text-align:left;-webkit-tap-highlight-color:transparent}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}button:disabled{cursor:default;opacity:.45}button:focus-visible,input:focus-visible{outline:2px solid #6ea8ff;outline-offset:2px}
.top{position:relative;z-index:3;display:flex;align-items:center;min-height:36px}.name{font-size:24px;font-weight:600;letter-spacing:-.2px}.sub{color:#9a9da3;font-size:14px;margin-top:4px}
.odo{margin-left:auto;align-self:flex-start;text-align:right;font-size:14px;color:#9a9da3;padding-top:5px;white-space:nowrap}.odo b{color:#f4f5f6;font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}.odo small{display:block;font-size:12px;margin-top:2px}.batt{display:flex;align-items:center;gap:7px;font-size:14px;margin-top:6px}.batt b{font-weight:600}.rng{color:#9a9da3}.batt ha-icon{--mdc-icon-size:16px;color:var(--g)}
.cell{position:relative;width:34px;height:14px;border-radius:4px;background:#33363b;overflow:hidden}.cell i{position:absolute;inset:0 auto 0 0;border-radius:3px;transition:width .8s}.cell u{position:absolute;top:0;bottom:0;width:1.5px;background:#fff9}
.back{width:40px;height:40px;margin-left:-10px}.back ha-icon{--mdc-icon-size:30px}.ttl{font-size:18px;font-weight:600;flex:1;min-height:40px;text-align:left}.mini .batt{margin:0}.mini .rng{display:none}
.stage{position:relative;height:250px;margin:0 -20px;transition:height .5s cubic-bezier(.4,0,.2,1)}
[data-tab=controls] .stage{height:470px}[data-tab=climate] .stage{height:360px}[data-tab=location] .stage{height:150px}[data-tab=charging] .stage,[data-tab=security] .stage{height:220px}
canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .6s;touch-action:pan-y;cursor:grab;outline:0}canvas:active{cursor:grabbing}.ready canvas{opacity:1}
.fallback{display:none;position:absolute;inset:10% 6%;width:88%;height:80%;object-fit:contain}.no3d .fallback{display:block}.no3d canvas{display:none}.no3d .stage{height:200px!important}.no3d .spots{display:flex;gap:8px;align-items:end;justify-content:center}.no3d .spot{position:static!important}
[data-tab=home] .stage{height:270px}.sub.warn{color:#ffb020}.rail{position:absolute;left:12px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:4px;pointer-events:auto}.rail button{position:relative;width:46px;height:46px;border-radius:14px;color:#c9cbd0;display:grid;place-items:center}.rail button:active{background:#ffffff1a}.rail ha-icon{--mdc-icon-size:26px}.rail .act{color:#6ea8ff}.rail .chg{color:var(--g)}.rail .warn{color:#ffb020}.rail .warn:after,.rail .dot:after{content:"";position:absolute;right:8px;top:8px;width:8px;height:8px;border-radius:50%;background:#ffb020}
.spots{position:absolute;inset:0;pointer-events:none}.spot{position:absolute;left:0;top:0;pointer-events:auto;min-width:64px;min-height:44px;padding:6px 10px;font-size:14px;font-weight:600;line-height:1.2;text-align:center;border-radius:12px;color:#fff;background:#111214a6;backdrop-filter:blur(6px)}
.spot.on{color:#111;background:#fffffff0}.spot.round{min-width:56px;height:56px;padding:0;border-radius:50%}.spot.round ha-icon{--mdc-icon-size:28px}.spot.sm{min-width:44px;height:44px}.spot.sm ha-icon{--mdc-icon-size:20px}
.spot.heat{min-width:52px;padding:7px 8px 8px}.spot.heat ha-icon{display:block;--mdc-icon-size:26px}.spot.heat.on{color:#fff;background:#111214a6}.spot.heat.on ha-icon{color:#ff5a3c}.lv{display:flex;gap:3px;justify-content:center;margin-top:5px}.lv i{width:8px;height:3px;border-radius:2px;background:#fff4}.lv .x{background:#ff5a3c}
.sentry{position:absolute;right:20px;top:6px;display:flex;align-items:center;gap:7px;font-size:13px;color:#ff6961}[data-tab=home] .sentry{top:-22px}.sentry i{width:9px;height:9px;border-radius:50%;background:#ff3b30;animation:p 1.6s infinite}@keyframes p{50%{opacity:.25}}
.panel,.keep{position:relative;z-index:2}.quick{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:6px 0 14px}.quick.five{grid-template-columns:repeat(5,1fr)}
.q{display:flex;flex-direction:column;align-items:center;gap:7px;padding:10px 2px;border-radius:14px;color:#a5a8ae;min-width:0}.q ha-icon{--mdc-icon-size:27px}.q span{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.q.on{color:#fff}.q.on span{font-weight:600}.q:active,.menu button:active{background:#ffffff0d}
.busy ha-icon,.spot:disabled ha-icon[icon="mdi:loading"],.q.spin ha-icon{animation:r 1.4s linear infinite}@keyframes r{to{transform:rotate(360deg)}}
.menu>*{width:100%;display:flex;align-items:center;gap:18px;padding:12px 4px;text-align:left;border-radius:12px;min-height:60px}.menu ha-icon{--mdc-icon-size:24px;color:#c9cbd0;flex:none}.menu ha-icon:last-child:not(:first-child){--mdc-icon-size:20px;color:#5f6268}.menu span{flex:1;min-width:0}.menu b{display:block;font-size:16px;font-weight:500}.menu small{display:block;font-size:13px;color:#8d9096;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.menu small.warn{color:#ffb020}
em{width:46px;height:28px;border-radius:14px;background:#3a3d42;position:relative;flex:none;transition:.25s}em:after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:.25s}em.on{background:#3e6ae1}em.on:after{left:21px}
.info{text-align:center;color:#a5a8ae;font-size:14px;margin:8px 0}.temp{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;margin:4px 0 6px}.dial{display:flex;align-items:center;gap:8px}.dial b{font-size:44px;font-weight:500;min-width:92px;text-align:center;font-variant-numeric:tabular-nums}.dial button{width:44px;height:56px}.dial ha-icon{--mdc-icon-size:32px;color:#a5a8ae}
.big{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:4px 0 12px}.big b{font-size:44px;font-weight:600;line-height:1}.big small{font-size:22px}.big span{color:#a5a8ae;font-size:14px;text-align:right}
.nums{display:flex;justify-content:space-between;gap:6px;margin-bottom:16px;color:#8d9096;font-size:12px}.nums b{display:block;color:#fff;font-size:17px;font-weight:600}
.sl{display:block;margin:0 0 14px}.sl>span{display:flex;justify-content:space-between;font-size:14px;color:#a5a8ae}.sl b{color:#fff;font-weight:600}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:32px;margin:2px 0 0;background:none;cursor:pointer;touch-action:pan-y;--p:0%}input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:linear-gradient(90deg,var(--g) var(--p),#33363b var(--p))}input[type=range]::-moz-range-track{height:8px;border-radius:4px;background:linear-gradient(90deg,var(--g) var(--p),#33363b var(--p))}input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-8px;border-radius:50%;background:#fff;border:0}input[type=range]::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#fff;border:0}
.btns{display:flex;gap:10px;margin:10px 0}.btn{flex:1;min-height:46px;padding:0 14px;border-radius:10px;background:#2a2c30;font-size:15px;font-weight:500}.btn.pri{background:#3e6ae1}.btn ha-icon{--mdc-icon-size:19px;vertical-align:-4px;margin-right:4px}
.nav{display:flex;gap:10px;margin-top:12px}.nav input{flex:1;min-width:0;height:48px;border-radius:10px;border:0;background:#2a2c30;color:#fff;padding:0 14px;font:inherit;font-size:16px}.nav input::placeholder{color:#8d9096}.nav button{width:52px;border-radius:10px;background:#3e6ae1}.nav input,.nav button{height:48px}.keep{--primary-text-color:#f4f5f6;--secondary-text-color:#a5a8ae;--card-background-color:#1a1b1e;--ha-card-background:#1a1b1e;--ha-card-border-width:0;--ha-card-border-radius:16px}
.toast{position:absolute;z-index:6;left:50%;bottom:16px;max-width:88%;padding:11px 18px;border-radius:22px;background:#f4f5f6;color:#111;font-size:14px;font-weight:500;opacity:0;transform:translate(-50%,16px);transition:.25s;pointer-events:none}.toast.show{opacity:1;transform:translate(-50%,0)}.toast.err{background:#c8322b;color:#fff}
.sheet{position:absolute;z-index:5;inset:0;background:#0009;display:flex;align-items:flex-end;padding:14px;opacity:0;visibility:hidden;transition:.2s}.sheet.show{opacity:1;visibility:visible}.box{width:100%;background:#1e2023;border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:10px}.box p{margin:0 0 6px;text-align:center;font-size:17px;font-weight:600}.box .btn{flex:none}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`;
// hologram skin: palette and type of the JARVIS wall panel, stage left / controls right on wide screens
const HCSS=`
:host{--g:#9dffc4;height:100%}
ha-card{height:100%;border-radius:0;background:transparent;color:#eafcff;font-family:'Rajdhani','Share Tech Mono',sans-serif;padding:18px 22px;overflow:auto}
.name,.ttl{font-family:'Orbitron',sans-serif;font-weight:400;font-size:18px;letter-spacing:4px;text-transform:uppercase;text-shadow:0 0 14px rgba(47,240,255,.6)}
.sub,.rng,.odo,.info,.big span,.nums,.sl>span,.menu small,.dial ha-icon{color:#57c3da}.batt b,.odo b,.nums b,.sl b,.big b,.dial b{font-family:'Share Tech Mono',monospace;color:#eafcff}.menu b{color:#eafcff}.menu ha-icon,.q{color:#8fe3f4}.menu ha-icon:last-child:not(:first-child){color:#4fb8cf}.menu small.warn{color:#ffcc55}
.menu>*{border-radius:0;border-bottom:1px solid rgba(90,220,255,.12)}.q{border-radius:0;border:1px solid rgba(90,220,255,.18);background:rgba(6,26,34,.5)}.q.on{color:#2ff0ff;background:rgba(47,240,255,.12);border-color:rgba(90,220,255,.6)}.quick{gap:8px}.q:active,.menu button:active{background:rgba(47,240,255,.2)}
.cell,em{background:#0a2530}.cell{border-radius:0}.cell i{border-radius:0}.spot{border-radius:0;color:#eafcff;background:rgba(6,26,34,.7);border:1px solid rgba(90,220,255,.4);backdrop-filter:none}.spot.on{color:#ffcc55;background:rgba(6,26,34,.85);border-color:#ffcc55}
.spot.heat.on{background:rgba(6,26,34,.7);border-color:#ffcc55}.spot.heat.on ha-icon{color:#ffcc55}.lv i{background:rgba(90,220,255,.25)}.lv .x{background:#ffcc55}
em{border-radius:0}em:after{border-radius:0;background:#57c3da}em.on{background:rgba(47,240,255,.35)}em.on:after{background:#2ff0ff}
.btn,.nav input,.nav button{border-radius:0;background:rgba(6,26,34,.85);border:1px solid rgba(90,220,255,.3);color:#8fe3f4}.btn.pri,.nav button{background:rgba(47,240,255,.18);border-color:#2ff0ff;color:#eafcff}.nav input{color:#eafcff}.nav input::placeholder{color:#57c3da}
input[type=range]::-webkit-slider-runnable-track{border-radius:0;height:6px;background:linear-gradient(90deg,#2ff0ff var(--p),#0a2530 var(--p))}input[type=range]::-moz-range-track{border-radius:0;height:6px;background:linear-gradient(90deg,#2ff0ff var(--p),#0a2530 var(--p))}input[type=range]::-webkit-slider-thumb{border-radius:0;width:16px;margin-top:-9px;background:#eafcff}input[type=range]::-moz-range-thumb{border-radius:0;width:16px;background:#eafcff}
.keep{--ha-card-background:rgba(6,26,34,.6);--card-background-color:#050f14;--ha-card-border-radius:0;--primary-text-color:#eafcff;--secondary-text-color:#57c3da}
.toast{border-radius:0;background:#0a2530;color:#9dffc4;border:1px solid rgba(90,220,255,.6)}.toast.err{background:#0a2530;color:#ffcc55;border-color:#ffcc55}.sheet{position:fixed;background:rgba(1,8,12,.8);align-items:center;justify-content:center}.box{border-radius:0;max-width:400px;background:#050f14;border:1px solid rgba(90,220,255,.4);box-shadow:0 0 60px rgba(47,240,255,.25)}
button:focus-visible,input:focus-visible{outline-color:#2ff0ff}
@media (min-width:760px){ha-card{display:grid;grid-template:auto auto 1fr/minmax(0,1.35fr) minmax(300px,1fr);column-gap:24px;overflow:hidden}.top{grid-column:1/-1}
ha-card .stage,ha-card[data-tab] .stage{grid-area:2/1/4/2;height:auto;min-height:0;margin:0 0 0 -22px;transition:none}.panel{grid-area:2/2;min-width:0;padding-top:10px}.keep{grid-area:3/2;min-height:0;overflow-y:auto}.keep>.mapc{display:block;height:min(300px,38vh)!important;overflow:hidden}.menu>*{min-height:54px;padding:8px 4px}ha-card[data-tab=home] .sentry{top:6px}}
`;
if(!customElements.get('tesla-3d-card')){customElements.define('tesla-3d-card',Tesla3DCard);(window.customCards??=[]).push({type:'tesla-3d-card',name:'Tesla 3D Card',description:'Tesla-app style 3D car control'})}
