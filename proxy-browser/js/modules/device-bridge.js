"use strict";

/* The installed PWA is the browser runtime. This module never creates a remote browser. */
PB.register('DeviceBridge', {
  socket: null, reconnectTimer: null, attempts: 0, authorized: true, status: 'offline', stopping: false,
  authKey(){ try { return `pb.device-bridge.authorized.${sessionStorage.getItem('pb.profile.active') || 'default'}`; } catch(_) { return 'pb.device-bridge.authorized.default'; } },
  profile(){ try { return sessionStorage.getItem('pb.profile.active') || 'default'; } catch(_) { return 'default'; } },
  baseUrl(){ return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/browser-bridge`; },
  loadAuthorization(){ try { return sessionStorage.getItem(this.authKey()) !== '0'; } catch(_) { return true; } },
  saveAuthorization(value){ this.authorized=!!value; try { sessionStorage.setItem(this.authKey(), this.authorized ? '1' : '0'); } catch(_) {} this.updateUI(); },
  setStatus(value){ this.status=value; this.updateUI(); window.dispatchEvent(new CustomEvent('device-bridge-status',{detail:{status:value,authorized:this.authorized}})); },
  updateUI(){
    const sub=document.getElementById('device-bridge-status-sub');
    const toggle=document.getElementById('device-bridge-toggle');
    const button=document.getElementById('device-bridge-reconnect');
    if(sub) sub.textContent=this.authorized ? ({connected:'Connected · the agent can control this browser',connecting:'Connecting · waiting for the bridge',offline:'Disconnected · the agent cannot control this browser'}[this.status] || this.status) : 'Paused · MCP device control is disabled';
    if(toggle){ toggle.classList.toggle('on',this.authorized); toggle.setAttribute('aria-checked',String(this.authorized)); }
    if(button) button.disabled=!this.authorized;
  },
  async connect(){
    this.authorized=this.loadAuthorization(); this.stopping=false; this.updateUI();
    if(!this.authorized){ this.close(false); this.setStatus('offline'); return; }
    if(this.socket && (this.socket.readyState===WebSocket.OPEN || this.socket.readyState===WebSocket.CONNECTING)) return;
    let key='';
    try { key=await PB.S3Sessions.ensureApiKey(); } catch(_) { this.setStatus('offline'); this.scheduleReconnect(); return; }
    if(!this.authorized) return;
    const url=`${this.baseUrl()}?apikey=${encodeURIComponent(key)}&profile=${encodeURIComponent(this.profile())}`;
    this.setStatus('connecting');
    const socket=this.socket=new WebSocket(url);
    socket.onopen=()=>{ this.attempts=0; this.setStatus('connected'); };
    socket.onmessage=event=>this.handle(event.data);
    socket.onerror=()=>this.setStatus('offline');
    socket.onclose=()=>{ if(this.socket===socket) this.socket=null; this.setStatus('offline'); if(!this.stopping&&this.authorized) this.scheduleReconnect(); };
  },
  close(reconnect=true){ this.stopping=!reconnect; if(this.reconnectTimer){clearTimeout(this.reconnectTimer);this.reconnectTimer=null;} if(this.socket){const socket=this.socket;this.socket=null;socket.close(1000,'Bridge disabled');} },
  disable(){ this.saveAuthorization(false); this.close(false); this.setStatus('offline'); },
  enable(){ this.saveAuthorization(true); this.connect(); },
  scheduleReconnect(){
    if(this.reconnectTimer||!this.authorized||this.stopping) return;
    const delay=Math.min(30000,1000*Math.pow(2,Math.min(this.attempts++,5)));
    this.reconnectTimer=setTimeout(()=>{this.reconnectTimer=null;this.connect();},delay);
  },
  send(message){ if(this.socket&&this.socket.readyState===WebSocket.OPEN) this.socket.send(JSON.stringify(message)); },
  async handle(raw){
    let message; try{message=JSON.parse(raw);}catch(_){return;}
    if(message.type!=='command'||!message.requestId) return;
    try{const result=await this.execute(message.tool,message.arguments||{});this.send({type:'result',requestId:message.requestId,result});}
    catch(error){this.send({type:'error',requestId:message.requestId,error:String(error&&error.message||error)});}
  },
  tab(args){ const id=args&&args.pageId; if(id&&state.tabs.has(Number(id))) return state.tabs.get(Number(id)); return getActiveTab(); },
  async execute(tool,args){
    const tab=this.tab(args);
    if(tool==='browser_list_tabs') return Array.from(state.tabs.values()).map(t=>({pageId:String(t.id),url:t.url,title:t.title,active:t.id===state.activeTabId,loading:!!t.loading}));
    if(!tab) throw new Error('No active browser tab');
    if(tool==='browser_navigate'){if(!args.url)throw new Error('url is required');await tab.navigate(String(args.url));return {pageId:String(tab.id),url:tab.url,title:tab.title};}
    if(tool==='browser_back'){if(typeof goBack==='function')goBack();return {pageId:String(tab.id),url:tab.url};}
    const doc=tab.iframe&&tab.iframe.contentDocument;
    if(!doc) throw new Error('The active tab is not readable from the PWA context');
    if(tool==='browser_read_page') return {pageId:String(tab.id),url:tab.url,title:doc.title||tab.title,text:(doc.body&&doc.body.innerText||'').slice(0,200000)};
    if(tool==='browser_click'){const el=doc.querySelector(String(args.selector||''));if(!el)throw new Error('Selector not found');el.click();return {clicked:true,selector:String(args.selector),pageId:String(tab.id)};}
    if(tool==='browser_type'){const el=doc.querySelector(String(args.selector||''));if(!el)throw new Error('Selector not found');el.focus();if('value' in el)el.value=String(args.text||'');else el.textContent=String(args.text||'');el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return {typed:true,selector:String(args.selector),pageId:String(tab.id)};}
    if(tool==='browser_screenshot') return this.snapshot(tab,doc);
    throw new Error(`Unsupported device browser command: ${tool}`);
  },
  snapshot(tab,doc){
    const width=Math.max(320,Math.min(1600,tab.iframe.clientWidth||window.innerWidth||1200));
    const height=Math.max(240,Math.min(1200,tab.iframe.clientHeight||window.innerHeight||800));
    const canvas=document.createElement('canvas');canvas.width=width*devicePixelRatio;canvas.height=height*devicePixelRatio;
    const ctx=canvas.getContext('2d');ctx.scale(devicePixelRatio,devicePixelRatio);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#111';ctx.font='14px system-ui,sans-serif';
    const lines=(doc.body&&doc.body.innerText||tab.url||'').slice(0,16000).split(/\r?\n/);let y=24;for(const line of lines){if(y>height-16)break;ctx.fillText(line.slice(0,Math.floor(width/7)),16,y);y+=20;}
    return {pageId:String(tab.id),url:tab.url,mimeType:'image/png',viewport:{width,height},data:canvas.toDataURL('image/png').split(',')[1]};
  },
  bindUI(){
    this.updateUI();
    const toggle=document.getElementById('device-bridge-toggle');
    const reconnect=document.getElementById('device-bridge-reconnect');
    const toggleAction=()=>this.authorized?this.disable():this.enable();
    if(toggle){toggle.onclick=toggleAction;toggle.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleAction();}};}
    if(reconnect) reconnect.onclick=()=>{this.close(true);this.connect();};
    window.addEventListener('device-bridge-status',()=>this.updateUI());
  },
  init(){this.authorized=this.loadAuthorization();this.bindUI();this.connect();window.addEventListener('online',()=>this.connect());window.addEventListener('pagehide',()=>this.close(false));}
});
setTimeout(()=>{try{PB.DeviceBridge.init();}catch(_){}},0);
