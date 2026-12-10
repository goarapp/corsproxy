"use strict";

/* ===================== MODULE: PB.S3Sessions (corsproxy MEGA-backed API-key sessions) ===================== */
PB.register('S3Sessions', {
  vercelVaultReady: false,
  vercelVaultChecked: false,
  apiKeyPromise: null,

  apiKeyStorageKey(){
    try { return `pb.corsproxy.session_api_key.${sessionStorage.getItem('pb.profile.active') || 'default'}`; }
    catch(_) { return 'pb.corsproxy.session_api_key.default'; }
  },

  getApiKey(){
    try{
      const queryKey = new URLSearchParams(location.search).get('apikey');
      if(queryKey && /^cpx_[A-Za-z0-9_-]{20,}$/.test(queryKey.trim())){
        sessionStorage.setItem(this.apiKeyStorageKey(), queryKey.trim());
      }
    }catch(_){ }
    try{return String(sessionStorage.getItem(this.apiKeyStorageKey()) || '').trim();}catch(_){return '';}
  },

  getApiHeaders(){
    const key = this.getApiKey();
    return key ? { 'x-api-key': key } : {};
  },

  setApiKey(value){
    const key = String(value || '').trim();
    if(!/^cpx_[A-Za-z0-9_-]{20,}$/.test(key)) throw new Error('Enter a valid corsproxy browser-session API key.');
    sessionStorage.setItem(this.apiKeyStorageKey(), key);
    this.vercelVaultChecked = false;
    this.vercelVaultReady = false;
    this.updateStatusUI();
    return key;
  },

  async ensureApiKey(){
    const current = this.getApiKey();
    if(current) return current;
    if(this.apiKeyPromise) return this.apiKeyPromise;
    this.apiKeyPromise = (async () => {
      const res = await fetch('/api/trpc/apiKey.generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ json: { label: 'Proxy Browser session' } })
      });
      const payload = await res.json().catch(() => null);
      const result = payload && payload.result && payload.result.data;
      const value = result && result.json !== undefined ? result.json : result;
      const key = String((value && value.key) || value || '').trim();
      if(!res.ok || !/^cpx_[A-Za-z0-9_-]{20,}$/.test(key)) throw new Error('Unable to create a browser session API key.');
      sessionStorage.setItem(this.apiKeyStorageKey(), key);
      return key;
    })().finally(() => { this.apiKeyPromise = null; });
    return this.apiKeyPromise;
  },

  getConfig(){
    return { prefix: 'proxy-browser/sessions', autoSync: true };
  },

  async detectVercelVault(){
    await this.ensureApiKey();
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
    // Storage credentials belong to the corsproxy server. The API key is the only browser credential.
    this.updateStatusUI();
  },

  async _signedS3Fetch(method, bodyStr = ''){
    await this.detectVercelVault();
    if(!this.vercelVaultReady) throw new Error('corsproxy session sync is unavailable.');
    return fetch('/api/session', {
      method,
      headers: { ...this.getApiHeaders(), ...(bodyStr ? { 'Content-Type': 'application/json' } : {}) },
      body: method === 'PUT' ? bodyStr : undefined,
      cache: 'no-store'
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
      customLocation: state.customLocation || null,
      activeProxy: state.activeProxy || '',
      harBundle: bundle
    };
  },

  async saveToS3(){
    const apiKey = await this.ensureApiKey();
    const payload = JSON.stringify(this.buildFullSessionState());
    const encrypted = await PB.Crypto.encryptString(payload, apiKey);
    const res = await this._signedS3Fetch('PUT', JSON.stringify({ v: 1, encrypted }));
    if(!res.ok) throw new Error(`Session sync failed: HTTP ${res.status}`);
    this.updateStatusUI(`Browser session synced at ${new Date().toLocaleTimeString()}`);
    return { synced: true };
  },

  async resumeFromS3(apiKey){
    const key = String(apiKey || this.getApiKey()).trim();
    if(key && key !== this.getApiKey()) this.setApiKey(key);
    if(!this.getApiKey()) throw new Error('An API key is required to resume a browser session.');
    const res = await this._signedS3Fetch('GET');
    if(res.status === 404) {
      this.updateStatusUI('New browser session • ready to sync');
      return null;
    }
    if(!res.ok) throw new Error(`Session restore failed: HTTP ${res.status}`);
    const wrapper = await res.json();
    const plainJson = await PB.Crypto.decryptString(wrapper.encrypted, this.getApiKey());
    const data = JSON.parse(plainJson);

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
    if(data.customLocation){
      state.customLocation = data.customLocation;
      store.set('s.customlocation', data.customLocation);
    }
    if(typeof data.activeProxy === 'string'){
      state.activeProxy = data.activeProxy;
      store.set('s.activeproxy', data.activeProxy);
    }
    if(typeof updateProxyDropdown === 'function') updateProxyDropdown();
    if(typeof LocationStudio !== 'undefined' && LocationStudio.updateStatusText) LocationStudio.updateStatusText();
    if(Array.isArray(data.tabs) && data.tabs.length){
      data.tabs.forEach(t => { if(t && t.url && t.url !== 'about:blank') newTab(t.url); });
    }
    this.updateStatusUI(`Browser session restored at ${new Date().toLocaleTimeString()}`);
    return data;
  },

  updateStatusUI(msg){
    const el = document.getElementById('s3-status-sub');
    const devKey = document.getElementById('developer-api-key');
    const devSection = document.getElementById('developer-tools-section');
    if(devKey && devSection && devSection.style.display !== 'none') devKey.value = this.getApiKey();
    if(!el) return;
    el.textContent = msg || (this.vercelVaultReady
      ? 'Browser session sync is ready • API key is the only resume credential'
      : 'Browser session is local until sync is configured');
  },

  async init(){
    try{
      await this.ensureApiKey();
      await this.detectVercelVault();
    }catch(err){
      this.vercelVaultReady = false;
      this.updateStatusUI(`Browser session could not start: ${String(err && err.message || err)}`);
      return;
    }
    try{
      await this.resumeFromS3();
    }catch(err){
      this.updateStatusUI(`New browser session • restore unavailable`);
    }
    window.addEventListener('pagehide', () => {
      if(this.vercelVaultReady) this.saveToS3().catch(() => {});
    });
    this.updateStatusUI();
  }
});
