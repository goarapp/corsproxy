"use strict";

/* ===================== MODULE: PB.Sync (Full Cross-Window Browser Sync Mode via BroadcastChannel + Web Share) ===================== */
PB.register('Sync', {
  enabled: store.get('s.syncmode', true),
  channel: null,
  clientId: 'pb_' + Math.random().toString(36).slice(2, 10),
  lastSyncAt: 0,
  profileId: (() => { try { return sessionStorage.getItem('pb.profile.active') || 'default'; } catch(_) { return 'default'; } })(),

  init(){
    if(this.channel) return;
    try{
      if(typeof BroadcastChannel !== 'undefined'){
        this.channel = new BroadcastChannel(`proxy-browser-sync-v1:${this.profileId}`);
        this.channel.onmessage = (ev) => {
          const d = ev && ev.data;
          if(!this.enabled || !d || d.sender === this.clientId || d.profileId !== this.profileId) return;
          this.applyRemotePatch(d);
        };
      }
      window.addEventListener('storage', (ev) => {
        if(!this.enabled || !ev.key || !ev.newValue) return;
        try{
          const scoped = (key) => typeof store.key === 'function' ? store.key(key) : key;
          if(ev.key === scoped('b')){ state.bookmarks = JSON.parse(ev.newValue) || []; renderBookmarksBar(); renderBookmarks(); }
          else if(ev.key === scoped('h')){ state.history = JSON.parse(ev.newValue) || []; renderHistory(); }
          else if(ev.key === scoped('cj')){ state.cookieJar = JSON.parse(ev.newValue) || []; if(state.worker) state.worker.postMessage({t:'set-cookies', cookies:state.cookieJar}); renderCookies(); }
          else if(ev.key === scoped('s.theme')){ state.settings.theme = JSON.parse(ev.newValue); applyTheme(); }
          else if(ev.key === scoped('s.activeproxy')){ state.activeProxy = JSON.parse(ev.newValue) || ''; updateProxyDropdown(); }
          else if(ev.key === scoped('pb.userscripts')){ PB.UserScripts.list = JSON.parse(ev.newValue) || []; PB.UserScripts.syncAllTabs(); }
        }catch(_){}
      });
    }catch(_){}
    this.updateStatusUI();
  },

  broadcast(kind, payload){
    if(!this.enabled || !this.channel) return;
    this.lastSyncAt = Date.now();
    try{ this.channel.postMessage({ sender: this.clientId, profileId: this.profileId, kind, payload, ts: this.lastSyncAt }); }catch(_){}
    this.updateStatusUI();
  },

  applyRemotePatch(msg){
    if(msg.profileId && msg.profileId !== this.profileId) return;
    this.lastSyncAt = Date.now();
    if(msg.kind === 'bookmarks' && Array.isArray(msg.payload)){
      state.bookmarks = msg.payload;
      renderBookmarksBar(); renderBookmarks();
    }else if(msg.kind === 'cookies' && Array.isArray(msg.payload)){
      state.cookieJar = msg.payload;
      if(typeof WorkerPoolEngine !== 'undefined' && WorkerPoolEngine.broadcastToPool){
    WorkerPoolEngine.broadcastToPool({t:'set-cookies', cookies:state.cookieJar});
  } else if(state.worker){
    state.worker.postMessage({t:'set-cookies', cookies:state.cookieJar});
  }
      renderCookies();
    }else if(msg.kind === 'theme' && msg.payload){
      state.settings.theme = msg.payload;
      applyTheme();
    }else if(msg.kind === 'activeProxy' && typeof msg.payload === 'string'){
      if(typeof setActiveProxy === 'function') setActiveProxy(msg.payload, { remote: true });
    }else if(msg.kind === 'profileSync' && msg.payload && typeof msg.payload === 'object'){
      const p = msg.payload;
      if(typeof p.proxy === 'string'){
        state.activeProxy = p.proxy;
        store.set('s.activeproxy', p.proxy);
        if(typeof updateProxyDropdown === 'function') updateProxyDropdown();
      }
      if(p.location && typeof p.location === 'object'){
        state.customLocation = p.location;
        store.set('s.customlocation', p.location);
        if(typeof LocationStudio !== 'undefined' && LocationStudio.updateStatusText) LocationStudio.updateStatusText();
      }
      if(p.fingerprint && typeof p.fingerprint === 'object'){
        if(PB.Fingerprint) PB.Fingerprint.current = Object.assign({}, p.fingerprint);
        store.set('pb.fingerprint', p.fingerprint);
      }
      if(typeof p.ua === 'string'){
        state.settings.ua = p.ua;
        store.set('s.ua', p.ua);
      }
      if(typeof p.uaPreset === 'string'){
        state.settings.uaPreset = p.uaPreset;
        store.set('s.uapreset', p.uaPreset);
      }
    }else if(msg.kind === 'userscripts' && Array.isArray(msg.payload)){
      PB.UserScripts.list = msg.payload;
      PB.UserScripts.syncAllTabs();
    }
    this.updateStatusUI();
  },

  async shareSyncSnapshot(){
    const bundle = typeof SessionHarVault !== 'undefined' ? SessionHarVault.buildCurrentSessionBundle() : { bookmarks: state.bookmarks, history: state.history, cookieJar: state.cookieJar };
    const filename = `proxy-browser-sync-${new Date().toISOString().slice(0,10)}.json`;
    const jsonStr = JSON.stringify(bundle, null, 2);
    const file = new File([jsonStr], filename, { type: 'application/json' });
    try{
      if(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })){
        await navigator.share({ title: 'Proxy Browser Sync Snapshot', files: [file] });
        return true;
      }
    }catch(_){}
    downloadFile(filename, jsonStr, 'application/json');
    return true;
  },

  updateStatusUI(){
    const sub = document.getElementById('sync-status-sub');
    if(!sub) return;
    if(!this.enabled){ sub.textContent = 'Sync paused'; return; }
    const timeTxt = this.lastSyncAt ? (' · Last sync ' + new Date(this.lastSyncAt).toLocaleTimeString()) : '';
    sub.textContent = `Live cross-window sync active (BroadcastChannel + Web Share)${timeTxt}`;
  }
});
