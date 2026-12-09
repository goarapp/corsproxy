"use strict";

/* ===================== MODULE: PB.S3Sessions (corsproxy MEGA-backed encrypted sessions) ===================== */
PB.register('S3Sessions', {
  vercelVaultReady: false,
  vercelVaultChecked: false,

  getApiHeaders(){
    try{
      const queryKey = new URLSearchParams(location.search).get('apikey');
      if(queryKey) store.set('pb.corsproxy.api_key', queryKey.trim());
    }catch(_){ }
    const key = String(store.get('pb.corsproxy.api_key', '') || '').trim();
    return key ? { 'x-api-key': key } : {};
  },

  getSessionIdentity(){
    let id = store.get('pb.s3.session_id', '');
    let secret = store.get('pb.s3.session_secret', '');
    if(!id || id.length < 20){
      id = PB.Crypto.randomToken(18); // 144-bit unguessable Session ID
      store.set('pb.s3.session_id', id);
    }
    if(!secret || secret.length < 24){
      secret = PB.Crypto.randomToken(24); // 192-bit client-side AES-256-GCM key
      store.set('pb.s3.session_secret', secret);
    }
    return { id, secret };
  },

  setSessionIdentity(id, secret){
    if(id) store.set('pb.s3.session_id', String(id).trim());
    if(secret) store.set('pb.s3.session_secret', String(secret).trim());
    this.updateStatusUI();
  },

  getConfig(){
    return { prefix: 'proxy-browser/sessions', autoSync: true };
  },

  async detectVercelVault(){
    if(this.vercelVaultChecked) return this.vercelVaultReady;
    this.vercelVaultChecked = true;
    try{
      const res = await fetch('/api/session?health=1', { headers: this.getApiHeaders(), cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      this.vercelVaultReady = Boolean(res.ok && body && body.ok && body.configured);
    }catch(_){
      this.vercelVaultReady = false;
    }
    this.updateStatusUI();
    return this.vercelVaultReady;
  },

  saveConfig(){
    // Deliberately a no-op: storage credentials belong to the corsproxy server.
    this.updateStatusUI();
  },

  async _hmac(keyBytes, msg){
    const rawKey = keyBytes instanceof Uint8Array ? keyBytes : new TextEncoder().encode(keyBytes);
    const k = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)));
  },

  async _sha256Hex(strOrBytes){
    const data = strOrBytes instanceof Uint8Array ? strOrBytes : new TextEncoder().encode(String(strOrBytes));
    const buf = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return Array.from(buf, b => b.toString(16).padStart(2, '0')).join('');
  },

  async _signedS3Fetch(method, _objectKey, bodyStr = '', sessionId = ''){
    await this.detectVercelVault();
    if(!this.vercelVaultReady) throw new Error('corsproxy MEGA session vault is unavailable. Check the API key and server storage configuration.');
    return fetch(`/api/session?id=${encodeURIComponent(sessionId)}`, {
      method,
      headers: { ...this.getApiHeaders(), ...(bodyStr ? { 'Content-Type': 'application/json' } : {}) },
      body: method === 'PUT' ? bodyStr : undefined
    });
  },

  buildFullSessionState(){
    const bundle = typeof SessionHarVault !== 'undefined' ? SessionHarVault.buildBundle() : {};
    return {
      v: 1,
      savedAt: Date.now(),
      tabs: Array.from(state.tabs.values()).map(t => ({ url: t.url, title: t.title })),
      activeUrl: (getActiveTab() && getActiveTab().url) || '',
      cookies: state.cookieJar || [],
      bookmarks: state.bookmarks || [],
      history: (state.history || []).slice(0, 200),
      fingerprint: PB.Fingerprint ? PB.Fingerprint.getActive() : null,
      harBundle: bundle
    };
  },

  async saveToS3(){
    const { id, secret } = this.getSessionIdentity();
    const objectKey = `proxy-browser/sessions/${id}.json`;
    const payload = JSON.stringify(this.buildFullSessionState());
    const encrypted = await PB.Crypto.encryptString(payload, secret);
    const body = JSON.stringify({ id, v: 1, encrypted });
    const res = await this._signedS3Fetch('PUT', objectKey, body, id);
    if(!res.ok) throw new Error(`S3 PUT failed: HTTP ${res.status}`);
    this.updateStatusUI(`Saved encrypted session (${id.slice(0,8)}…) at ${new Date().toLocaleTimeString()}`);
    return { id, secret, objectKey };
  },

  async resumeFromS3(targetId, targetSecret){
    const id = String(targetId || '').trim();
    const secret = String(targetSecret || '').trim();
    if(!id || !secret) throw new Error('Both Session ID and Session Key are required to resume.');
    const objectKey = `proxy-browser/sessions/${id}.json`;
    const res = await this._signedS3Fetch('GET', objectKey, '', id);
    if(!res.ok) throw new Error(`S3 GET failed: HTTP ${res.status}`);
    const wrapper = await res.json();
    const plainJson = await PB.Crypto.decryptString(wrapper.encrypted, secret);
    const data = JSON.parse(plainJson);

    this.setSessionIdentity(id, secret);
    if(Array.isArray(data.cookies)){
      state.cookieJar = data.cookies;
      persistCookieJar();
    }
    if(Array.isArray(data.bookmarks)){
      state.bookmarks = data.bookmarks;
      store.set('b', state.bookmarks);
      renderBookmarksBar();
    }
    if(Array.isArray(data.history)){
      state.history = data.history;
      store.set('h', state.history);
    }
    if(data.fingerprint && PB.Fingerprint){
      PB.Fingerprint.current = data.fingerprint;
      store.set('pb.fingerprint', data.fingerprint);
    }
    if(Array.isArray(data.tabs) && data.tabs.length){
      data.tabs.forEach(t => { if(t && t.url && t.url !== 'about:blank') newTab(t.url); });
    }
    this.updateStatusUI(`Resumed encrypted session ${id.slice(0,8)}…`);
    return data;
  },

  updateStatusUI(msg){
    const el = document.getElementById('s3-status-sub');
    if(!el) return;
    const { id } = this.getSessionIdentity();
    const modeLabel = this.vercelVaultReady ? 'corsproxy MEGA session vault' : 'corsproxy MEGA vault unavailable';
    el.textContent = msg || `${modeLabel} • Isolated ID: ${id.slice(0, 12)}… (AES-256-GCM)`;
  },

  async init(){
    this.getSessionIdentity();
    await this.detectVercelVault();
    try{
      const q = new URLSearchParams(location.search);
      const sId = q.get('session');
      const sKey = q.get('key');
      if(sId && sKey) this.resumeFromS3(sId, sKey).catch(()=>{});
    }catch(_){}
    window.addEventListener('pagehide', () => {
      if(this.vercelVaultReady) this.saveToS3().catch(()=>{});
    });
    this.updateStatusUI();
  }
});
