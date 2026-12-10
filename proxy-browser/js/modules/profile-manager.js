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
