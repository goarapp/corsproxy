"use strict";

/* ===================== MODULE: PB.Profile (isolated browser profiles) ===================== */
PB.register('Profile', {
  pendingKey: 'pb.profile.pending',
  profileId(){
    try { return sessionStorage.getItem('pb.profile.active') || 'default'; } catch(_) { return 'default'; }
  },
  profileStorageKey(){ return `pb.profile.${this.profileId()}.`; },
  randomId(){
    const bytes = crypto.getRandomValues(new Uint8Array(9));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  },
  chooseDifferent(items, current){
    const pool = (items || []).filter(x => x && x !== current);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : (items || [])[0] || '';
  },
  applyPending(){
    let pending = null;
    try { pending = JSON.parse(sessionStorage.getItem(this.pendingKey) || 'null'); } catch(_) {}
    if(!pending) return null;
    try { sessionStorage.removeItem(this.pendingKey); } catch(_) {}
    if(pending.proxy){ state.activeProxy = pending.proxy; store.set('s.activeproxy', pending.proxy); }
    if(pending.location){
      state.customLocation = pending.location;
      store.set('s.customlocation', pending.location);
    }
    if(pending.fingerprint){
      const fp = pending.fingerprint;
      if(PB.Fingerprint){ PB.Fingerprint.current = Object.assign({}, fp); }
      store.set('pb.fingerprint', fp);
      state.settings.ua = fp.ua || '';
      store.set('s.ua', state.settings.ua);
      const fpConfig = {
        uaPreset: 'native',
        cores: Number(fp.cores) || 0,
        memory: Number(fp.mem) || 0,
        screen: fp.w && fp.h ? `${fp.w}x${fp.h}` : 'native',
        webrtc: 'proxy-only',
        fontProfile: fp.fontProfile || 'system'
      };
      store.set('s.fpconfig', fpConfig);
    }
    if(typeof updateProxyDropdown === 'function') updateProxyDropdown();
    if(typeof LocationStudio !== 'undefined') LocationStudio.updateStatusText();
    return pending;
  },
  applyCookieImport(bundle){
    const input = bundle && typeof bundle === 'object' && !Array.isArray(bundle) ? bundle : { cookies: bundle };
    if(!Array.isArray(input.cookies)) throw new Error('Import must contain a cookies array');
    const snapshot = {
      cookieJar: state.cookieJar,
      activeProxy: state.activeProxy,
      customLocation: state.customLocation,
      ua: state.settings.ua,
      uaPreset: state.settings.uaPreset,
      fpConfig: store.get('s.fpconfig', null),
      fingerprint: store.get('pb.fingerprint', null),
      persistedUa: store.get('s.ua', ''),
      persistedUaPreset: store.get('s.uapreset', 'chrome-android')
    };
    try{
      const cookies = input.cookies.map(c => Object.assign({}, c));
      const sync = input.profile || input.profileSync || input.metadata || {};
      const proxy = typeof sync.proxy === 'string' ? sync.proxy.trim() : '';
      const location = sync.location && typeof sync.location === 'object' ? Object.assign({}, sync.location, { enabled: sync.location.enabled !== false }) : null;
      const fp = sync.fingerprint && typeof sync.fingerprint === 'object' ? Object.assign({}, sync.fingerprint) : null;
      const keys = new Set(cookies.map(c => `${c.domain || ''}|${c.name}|${c.path || '/'}`));
      state.cookieJar = state.cookieJar.filter(c => !keys.has(`${c.domain || ''}|${c.name}|${c.path || '/'}`)).concat(cookies);
      if(proxy){ state.activeProxy = proxy; store.set('s.activeproxy', proxy); }
      if(location){ state.customLocation = location; store.set('s.customlocation', location); }
      if(fp){
        if(PB.Fingerprint) PB.Fingerprint.current = Object.assign({}, fp);
        store.set('pb.fingerprint', fp);
        const fpConfig = Object.assign({}, snapshot.fpConfig || {}, {
          uaPreset: fp.uaPreset || 'native',
          cores: Number(fp.cores) || 0,
          memory: Number(fp.mem || fp.memory) || 0,
          screen: fp.w && fp.h ? `${fp.w}x${fp.h}` : (fp.screen || 'native'),
          webrtc: fp.webrtc || 'proxy-only',
          fontProfile: fp.fontProfile || 'system'
        });
        store.set('s.fpconfig', fpConfig);
        state.settings.uaPreset = fpConfig.uaPreset;
        state.settings.ua = fp.ua || (fpConfig.uaPreset !== 'native' && typeof UA_PRESETS !== 'undefined' ? (UA_PRESETS[fpConfig.uaPreset] || '') : '');
        store.set('s.uapreset', state.settings.uaPreset);
        store.set('s.ua', state.settings.ua);
      }
      persistCookieJar();
      if(typeof updateProxyDropdown === 'function') updateProxyDropdown();
      if(typeof LocationStudio !== 'undefined') LocationStudio.updateStatusText();
      if(PB.Sync){
        PB.Sync.broadcast('cookies', state.cookieJar);
        PB.Sync.broadcast('profileSync', {
          proxy: state.activeProxy,
          location: state.customLocation,
          fingerprint: fp || snapshot.fingerprint,
          ua: state.settings.ua,
          uaPreset: state.settings.uaPreset
        });
      }
      const tab = getActiveTab();
      if(tab && tab.url !== 'about:blank') tab.navigate(tab.url, 'GET', null, false);
      return { imported: cookies.length, synchronized: Boolean(proxy || location || fp) };
    }catch(err){
      state.cookieJar = snapshot.cookieJar;
      state.activeProxy = snapshot.activeProxy;
      state.customLocation = snapshot.customLocation;
      state.settings.ua = snapshot.ua;
      state.settings.uaPreset = snapshot.uaPreset;
      if(snapshot.fpConfig) store.set('s.fpconfig', snapshot.fpConfig); else store.del('s.fpconfig');
      if(snapshot.fingerprint) store.set('pb.fingerprint', snapshot.fingerprint); else store.del('pb.fingerprint');
      if(PB.Fingerprint) PB.Fingerprint.current = snapshot.fingerprint ? Object.assign({}, snapshot.fingerprint) : null;
      store.set('s.ua', snapshot.persistedUa || '');
      store.set('s.uapreset', snapshot.persistedUaPreset || 'chrome-android');
      store.set('s.activeproxy', snapshot.activeProxy || '');
      if(snapshot.customLocation) store.set('s.customlocation', snapshot.customLocation); else store.del('s.customlocation');
      persistCookieJar();
      throw err;
    }
  },
  async newProfile(){
    const oldKey = PB.S3Sessions && PB.S3Sessions.getApiKey ? PB.S3Sessions.getApiKey() : '';
    try { if(PB.S3Sessions && oldKey) await PB.S3Sessions.saveToS3(); } catch(_) {}
    if(typeof loadProxyList === 'function') await loadProxyList().catch(() => {});
    const currentProxy = state.activeProxy || '';
    const proxy = this.chooseDifferent((state.proxyList || []).filter(x => !String(x).startsWith('loc:')), currentProxy);
    const geo = (typeof GEO_LOCATION_PROFILES !== 'undefined' ? GEO_LOCATION_PROFILES : []).filter(x => x && x.cc);
    const profileLocation = geo.length ? Object.assign({}, geo[Math.floor(Math.random() * geo.length)], { enabled: true }) : null;
    const fp = PB.Fingerprint ? PB.Fingerprint.randomize(false) : null;
    if(fp){
      fp.fontProfile = ['system', 'classic', 'modern'][Math.floor(Math.random() * 3)];
      fp.createdAt = Date.now();
    }
    const profile = this.randomId();
    try {
      sessionStorage.setItem(this.pendingKey, JSON.stringify({ proxy, location: profileLocation, fingerprint: fp }));
      sessionStorage.setItem('pb.profile.active', profile);
      sessionStorage.removeItem(`pb.corsproxy.session_api_key.${profile}`);
      const url = new URL(location.href);
      url.search = `?profile=${encodeURIComponent(profile)}`;
      location.href = url.href;
    } catch(_) { location.reload(); }
  }
});
