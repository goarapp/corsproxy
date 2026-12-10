"use strict";

/* Camera/microphone sources stay on the device. Native capture always uses the
 * platform permission prompt; file replacement only starts after an explicit
 * user file selection. No server-side browser or silent permission bypass is used. */
window.PB = window.PB || {};
PB.MediaSources = {
  selected: null,
  stream: null,
  element: null,
  objectUrl: null,
  async getUserMedia(constraints){
    if(this.selected){
      if(!this.stream) await this.buildSelectedStream(constraints || {});
      return this.stream;
    }
    const md = navigator.mediaDevices;
    if(!md || typeof md.getUserMedia !== 'function') throw new DOMException('Camera or microphone is unavailable', 'NotAllowedError');
    return md.getUserMedia(constraints || {});
  },
  async buildSelectedStream(constraints){
    if(!this.selected) throw new DOMException('No replacement media selected', 'NotFoundError');
    if(this.stream) this.stream.getTracks().forEach(t => t.stop());
    if(this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    let captured;
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    this.objectUrl = URL.createObjectURL(this.selected);
    if(/^image\//i.test(this.selected.type)){
      const image = new Image();
      image.src = this.objectUrl;
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('The selected image could not be decoded')); });
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || 640; canvas.height = image.naturalHeight || 480;
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      if(typeof canvas.captureStream !== 'function') throw new DOMException('This device cannot expose selected media as a camera stream', 'NotSupportedError');
      captured = canvas.captureStream(30);
      this.element = canvas;
    }else{
      video.src = this.objectUrl;
      await video.play();
      if(typeof video.captureStream !== 'function') throw new DOMException('This device cannot expose selected media as a camera stream', 'NotSupportedError');
      captured = video.captureStream();
      this.element = video;
    }
    const wantsAudio = !!(constraints && constraints.audio);
    if(!wantsAudio) captured.getAudioTracks().forEach(t => t.stop());
    this.stream = captured;
    return captured;
  },
  async selectFile(file){
    if(!file || !/^((video|image)\/)/i.test(file.type)) throw new Error('Choose a photo or video file');
    this.selected = file;
    this.stream = null;
    await this.buildSelectedStream({ video: true });
    this.updateStatus();
  },
  clear(){
    if(this.stream) this.stream.getTracks().forEach(t => t.stop());
    if(this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.selected = null; this.stream = null; this.element = null; this.objectUrl = null;
    this.updateStatus();
  },
  async requestNative(){
    this.clear();
    return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  },
  updateStatus(){
    const el = document.getElementById('media-source-status');
    if(el) el.textContent = this.selected ? `Replacement source: ${this.selected.name}` : 'Native camera and microphone permissions are active';
  },
  init(){
    const input = document.getElementById('media-source-file');
    const choose = document.getElementById('media-source-choose');
    const native = document.getElementById('media-source-native');
    const clear = document.getElementById('media-source-clear');
    if(choose && input) choose.onclick = () => input.click();
    if(input) input.onchange = async () => { try { await this.selectFile(input.files && input.files[0]); } catch(err) { showError('Media source unavailable', String(err.message || err)); } input.value = ''; };
    if(native) native.onclick = async () => { try { await this.requestNative(); this.updateStatus(); } catch(err) { showError('Camera permission required', String(err.message || err)); } };
    if(clear) clear.onclick = () => this.clear();
    this.updateStatus();
  }
};

PB.MediaSources.init();
