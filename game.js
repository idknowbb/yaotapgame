(()=>{"use strict";
// 瑶韵·击拍（YaoTap）—— 原生 Canvas + 原生 JS

// ============== 工具 ==============
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const DPR=()=>Math.max(1,Math.min(2,window.devicePixelRatio||1));

function rr(ctx,x,y,w,h,r){
  r=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}

function txt(ctx,s,x,y,o={}){
  const {sz=16,w=900,al="left",bl="alphabetic",c="#f4efe4",sh=true,mw}=o;
  ctx.save();
  ctx.font=`${w} ${sz}px system-ui,-apple-system,Segoe UI,Arial,PingFang SC,Microsoft YaHei,sans-serif`;
  ctx.fillStyle=c;
  ctx.textAlign=al;
  ctx.textBaseline=bl;
  if(sh){ctx.shadowColor="rgba(0,0,0,.35)";ctx.shadowBlur=6;ctx.shadowOffsetY=2;}
  if(typeof mw==="number") ctx.fillText(s,x,y,mw); else ctx.fillText(s,x,y);
  ctx.restore();
}

// ============== 音频：合成瑶族乐器音色（长鼓/芦笙/独弦琴） ==============
class AudioEngine{
  constructor(){
    this.ctx=null;
    this.master=null;
    this.enabled=false;
    this.bgm=null;
    this.bgmSource=null;
    this.bgmGain=null;
    this.bgmPlaying=false;
    this.fail=null;
    this.win=null;
  }
  ensure(){
    if(this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.75;
    this.master.connect(this.ctx.destination);
    this.enabled = true;
  }
  async loadBGM(url = "1.mp3"){
    this.ensure();
    try{
      const response = await fetch(url);
      if(!response.ok) throw new Error("BGM file not found");
      const arrayBuffer = await response.arrayBuffer();
      this.bgm = await this.ctx.decodeAudioData(arrayBuffer);
      return true;
    }catch(e){
      console.warn("BGM加载失败:", e);
      return false;
    }
  }
  async loadFail(url = "fail.mp3"){
    this.ensure();
    try{
      const response = await fetch(url);
      if(!response.ok) throw new Error("fail sound not found");
      const arrayBuffer = await response.arrayBuffer();
      this.fail = await this.ctx.decodeAudioData(arrayBuffer);
      return true;
    }catch(e){
      console.warn("失败音效加载失败:", e);
      this.fail = null;
      return false;
    }
  }
  playFail(){
    if(!this.enabled || !this.fail) return;
    const ctx=this.ctx,t=ctx.currentTime;
    const src=ctx.createBufferSource();
    src.buffer=this.fail;
    const g=ctx.createGain();
    g.gain.value = 0.88;
    src.connect(g);
    g.connect(this.master);
    src.start(t);
  }
  async loadWin(url = "win.mp3"){
    this.ensure();
    try{
      const response = await fetch(url);
      if(!response.ok) throw new Error("win sound not found");
      const arrayBuffer = await response.arrayBuffer();
      this.win = await this.ctx.decodeAudioData(arrayBuffer);
      return true;
    }catch(e){
      console.warn("胜利音效加载失败:", e);
      this.win = null;
      return false;
    }
  }
  playWin(){
    if(!this.enabled || !this.win) return;
    const ctx=this.ctx,t=ctx.currentTime;
    const src=ctx.createBufferSource();
    src.buffer=this.win;
    const g=ctx.createGain();
    g.gain.value = 0.88;
    src.connect(g);
    g.connect(this.master);
    src.start(t);
  }
  playBGM(){
    if(!this.bgm || this.bgmPlaying) return;
    this.bgmSource = this.ctx.createBufferSource();
    this.bgmSource.buffer = this.bgm;
    this.bgmSource.loop = true;
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.85;
    this.bgmSource.connect(this.bgmGain);
    this.bgmGain.connect(this.master);
    this.bgmSource.start(0);
    this.bgmPlaying = true;
  }
  pauseBGM(){
    if(!this.bgmPlaying) return;
    this.bgmSource?.stop();
    this.bgmPlaying = false;
  }
  resumeBGM(){
    this.playBGM();
  }
  resume(){
    this.ensure();
    if(this.ctx.state !== "running") this.ctx.resume();
  }
  noise(seconds){
    const ctx=this.ctx;
    const sr=ctx.sampleRate;
    const len=Math.max(1,Math.floor(sr*seconds));
    const buf=ctx.createBuffer(1,len,sr);
    const ch=buf.getChannelData(0);
    for(let i=0;i<len;i++) ch[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.2);
    return buf;
  }

  // 长鼓：低频鼓 + 噪声冲击
  drum(vel=1){
    if(!this.enabled) return;
    const ctx=this.ctx,t=ctx.currentTime;

    const osc=ctx.createOscillator();
    osc.type="sine";
    osc.frequency.setValueAtTime(120,t);
    osc.frequency.exponentialRampToValueAtTime(55,t+0.11);

    const g=ctx.createGain();
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.9*vel,t+0.004);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.18);

    const n=ctx.createBufferSource();
    n.buffer=this.noise(0.18);
    const bp=ctx.createBiquadFilter();
    bp.type="bandpass";
    bp.frequency.setValueAtTime(650,t);
    bp.Q.setValueAtTime(1.2,t);

    const ng=ctx.createGain();
    ng.gain.setValueAtTime(0.0001,t);
    ng.gain.exponentialRampToValueAtTime(0.22*vel,t+0.002);
    ng.gain.exponentialRampToValueAtTime(0.0001,t+0.08);

    osc.connect(g);
    n.connect(bp); bp.connect(ng);
    g.connect(this.master);
    ng.connect(this.master);

    osc.start(t); osc.stop(t+0.22);
    n.start(t); n.stop(t+0.12);
  }

  // 芦笙：簧片感（锯齿 + 带通 + 颤音）
  lusheng(freq, vel=1){
    if(!this.enabled) return;
    const ctx=this.ctx,t=ctx.currentTime;

    const osc=ctx.createOscillator();
    osc.type="sawtooth";
    osc.frequency.setValueAtTime(freq,t);

    const vib=ctx.createOscillator();
    vib.type="sine";
    vib.frequency.setValueAtTime(6.2,t);
    const vg=ctx.createGain();
    vg.gain.setValueAtTime(freq*0.008,t);
    vib.connect(vg);
    vg.connect(osc.frequency);

    const bp=ctx.createBiquadFilter();
    bp.type="bandpass";
    bp.frequency.setValueAtTime(freq*1.9,t);
    bp.Q.setValueAtTime(7.5,t);

    const lp=ctx.createBiquadFilter();
    lp.type="lowpass";
    lp.frequency.setValueAtTime(2400,t);

    const g=ctx.createGain();
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.38*vel,t+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.20);

    osc.connect(bp); bp.connect(lp); lp.connect(g); g.connect(this.master);

    vib.start(t); vib.stop(t+0.22);
    osc.start(t); osc.stop(t+0.22);
  }

  // 独弦琴：拨弦（短促衰减 + 轻回声）
  duxianqin(freq, vel=1){
    if(!this.enabled) return;
    const ctx=this.ctx,t=ctx.currentTime;

    const osc=ctx.createOscillator();
    osc.type="triangle";
    osc.frequency.setValueAtTime(freq,t);

    const hp=ctx.createBiquadFilter();
    hp.type="highpass";
    hp.frequency.setValueAtTime(180,t);

    const g=ctx.createGain();
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.33*vel,t+0.004);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.28);

    const d=ctx.createDelay(0.25);
    d.delayTime.setValueAtTime(0.09,t);
    const fb=ctx.createGain();
    fb.gain.setValueAtTime(0.18,t);
    d.connect(fb); fb.connect(d);

    const mix=ctx.createGain();
    mix.gain.value=1;

    osc.connect(hp); hp.connect(g);
    g.connect(mix);
    g.connect(d); d.connect(mix);
    mix.connect(this.master);

    osc.start(t); osc.stop(t+0.32);
  }
}


// ============== 文化提示与音符类型 ==============
const CULTURE_TIP = {
  lusheng: "芦笙：瑶族重要吹奏乐器，常用于节庆与对歌。",
  changgu: "长鼓：瑶族代表性打击乐器，节奏明快。",
  duxianqin: "独弦琴：以一弦表现丰富音色，讲究泛音变化。",
  lanyincao: "蓝靛草：靛蓝染色的文化意象，常见于服饰色彩。",
  yinshi: "银饰：瑶族服饰重要装饰，寓意祝福与美好。",
  bazao: "八角纹样：常见几何纹样之一，具传统装饰美感。",
};

const NOTE_TYPES = ["lanyincao","yinshi","bazao","changgu","lusheng","duxianqin"];

const NOTE_COLORS = {
  lanyincao: "#4a9c8e",
  yinshi: "#c9c9bd",
  bazao: "#d4a84f",
  changgu: "#7a5c3d",
  lusheng: "#c88a4e",
  duxianqin: "#7a8eb3"
};

// ============== 谱面生成（16分音符粒度） ==============
function makeBeatmap({ bpm=118, seconds=70, lanes=4 }){
  const beatMs = 60000 / bpm;
  const stepMs = beatMs / 4;

  const patterns = [
    [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,1,0],
    [0,0,1,0, 0,1,0,0, 1,0,0,1, 0,0,1,0],
    [1,0,1,0, 0,1,0,1, 1,0,1,0, 0,1,0,1],
    [0,1,0,1, 0,0,1,0, 0,1,0,0, 1,0,0,1],
  ];

  const events = [];
  let t = 0;
  let bar = 0;

  while (t < seconds * 1000){
    const pat = patterns[bar % patterns.length];
    for (let i = 0; i < 16; i++){
      if (!pat[i]) continue;
      const phase = (bar + i) % 8;
      const lane = phase === 0 ? 0 : phase === 2 ? 1 : phase === 4 ? 2 : phase === 6 ? 3 : (bar + i) % lanes;
      const type = NOTE_TYPES[(bar * 16 + i) % NOTE_TYPES.length];
      events.push({ timeMs: t + i * stepMs, lane, type, hit:false, missed:false });
    }
    t += 16 * stepMs;
    bar++;
  }

  return { bpm, stepMs, events, durationMs: t + 1500 };
}


// ============== 视觉：背景 / 刺绣边框 / 按钮 / 音符图标 ==============
function bg(ctx,w,h,t){
  const ink = ctx.createLinearGradient(0,0,0,h);
  ink.addColorStop(0,"#1a1a2e");
  ink.addColorStop(0.4,"#252540");
  ink.addColorStop(0.7,"#1f1f35");
  ink.addColorStop(1,"#0f0f1a");
  ctx.fillStyle = ink;
  ctx.fillRect(0,0,w,h);

  // 瑶族几何条纹背景（左右两侧）
  ctx.save();
  ctx.globalAlpha = 0.08;
  const stripeW = Math.min(120, w * 0.12);
  const stripeGap = 28;
  
  // 左侧条纹带
  for(let y = -50; y < h + 50; y += stripeGap){
    const offset = (t * 0.02) % stripeGap;
    const yy = y + offset;
    
    // 主条纹
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(0, yy, stripeW, 12);
    
    // 细节条纹
    ctx.fillStyle = "#8b7355";
    ctx.fillRect(0, yy + 3, stripeW, 3);
    
    // 菱形点缀
    for(let x = 15; x < stripeW; x += 35){
      ctx.fillStyle = "#c97b7b";
      ctx.beginPath();
      ctx.moveTo(x, yy + 6);
      ctx.lineTo(x + 4, yy + 9);
      ctx.lineTo(x, yy + 12);
      ctx.lineTo(x - 4, yy + 9);
      ctx.closePath();
      ctx.fill();
    }
  }
  
  // 右侧条纹带（镜像）
  for(let y = -50; y < h + 50; y += stripeGap){
    const offset = (t * 0.02) % stripeGap;
    const yy = y + offset;
    
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(w - stripeW, yy, stripeW, 12);
    
    ctx.fillStyle = "#8b7355";
    ctx.fillRect(w - stripeW, yy + 3, stripeW, 3);
    
    for(let x = w - stripeW + 15; x < w - 10; x += 35){
      ctx.fillStyle = "#c97b7b";
      ctx.beginPath();
      ctx.moveTo(x, yy + 6);
      ctx.lineTo(x + 4, yy + 9);
      ctx.lineTo(x, yy + 12);
      ctx.lineTo(x - 4, yy + 9);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // 瑶族回纹装饰（顶部和底部）
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 2;
  const huiwenSize = 18;
  const huiwenGap = 32;
  
  // 顶部回纹
  for(let x = stripeW + 40; x < w - stripeW - 40; x += huiwenGap){
    drawHuiwen(ctx, x, 25, huiwenSize);
  }
  
  // 底部回纹
  for(let x = stripeW + 40; x < w - stripeW - 40; x += huiwenGap){
    drawHuiwen(ctx, x, h - 25, huiwenSize);
  }
  ctx.restore();

  // 水墨山峦
  ctx.save();
  for (let i = 0; i < 3; i++){
    const yBase = h * (0.35 + i * 0.2);
    const alpha = 0.08 - i * 0.02;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 2 ? "#1e1e32" : "#151525";
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    ctx.bezierCurveTo(w * 0.3, yBase - 30 - i * 20, w * 0.6, yBase + 20 + i * 10, w, yBase - 15);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 淡雅云雾
  ctx.save();
  const drift = (t * 0.015) % (w * 0.8);
  for (let i = 0; i < 4; i++){
    ctx.globalAlpha = 0.06 - i * 0.01;
    ctx.fillStyle = "#d4c4a8";
    ctx.beginPath();
    ctx.ellipse((-drift + i * 80) + w * 0.5, h * (0.15 + i * 0.12), w * 0.35, h * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 金色流光
  ctx.save();
  const flowX = (t * 0.03) % (w + 200) - 100;
  const grad = ctx.createLinearGradient(flowX, 0, flowX + 300, 0);
  grad.addColorStop(0, "rgba(212,175,55,0)");
  grad.addColorStop(0.5, "rgba(212,175,55,0.08)");
  grad.addColorStop(1, "rgba(212,175,55,0)");
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = grad;
  ctx.fillRect(flowX - 150, h * 0.3, 300, h * 0.4);
  ctx.restore();
}

// 瑶族回纹图案
function drawHuiwen(ctx, x, y, size){
  const s = size / 2;
  ctx.beginPath();
  ctx.moveTo(x - s, y - s);
  ctx.lineTo(x + s, y - s);
  ctx.lineTo(x + s, y);
  ctx.lineTo(x, y);
  ctx.lineTo(x, y + s);
  ctx.lineTo(x - s, y + s);
  ctx.stroke();
}

function embroidery(ctx,x,y,w,h){
  ctx.save();
  const goldGrad = ctx.createLinearGradient(x,y,x,y+h);
  goldGrad.addColorStop(0, "rgba(212,175,55,0.3)");
  goldGrad.addColorStop(0.5, "rgba(212,175,55,0.6)");
  goldGrad.addColorStop(1, "rgba(212,175,55,0.3)");
  ctx.fillStyle = goldGrad;
  rr(ctx,x,y,w,h,24);
  ctx.fill();

  const innerGrad = ctx.createLinearGradient(x,y,x+w,y+h);
  innerGrad.addColorStop(0, "rgba(20,20,35,0.85)");
  innerGrad.addColorStop(0.5, "rgba(25,25,45,0.9)");
  innerGrad.addColorStop(1, "rgba(15,15,28,0.85)");
  ctx.fillStyle = innerGrad;
  rr(ctx,x+8,y+8,w-16,h-16,20);
  ctx.fill();

  ctx.strokeStyle = "rgba(212,175,55,0.7)";
  ctx.lineWidth = 1.5;
  ctx.shadowColor = "rgba(212,175,55,0.4)";
  ctx.shadowBlur = 8;
  rr(ctx,x+4,y+4,w-8,h-8,22);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = "rgba(212,175,55,0.5)";
  ctx.lineWidth = 1;
  const step = 20;
  for (let px = x + 20; px < x + w - 20; px += step){ cloudOrnament(ctx, px, y + 12, 0); cloudOrnament(ctx, px, y + h - 12, Math.PI); }
  for (let py = y + 20; py < y + h - 20; py += step){ cloudOrnament(ctx, x + 12, py, -Math.PI/2); cloudOrnament(ctx, x + w - 12, py, Math.PI/2); }
  ctx.restore();
}

function cloudOrnament(ctx,x,y,r){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(r);
  ctx.beginPath();
  ctx.moveTo(-6,0);
  ctx.bezierCurveTo(-6,-6, 6,-6, 6,0);
  ctx.bezierCurveTo(6,6, -6,6, -6,0);
  ctx.stroke();
  ctx.restore();
}

function button(ctx,x,y,w,h,label,hot){
  ctx.save();
  const goldGrad = ctx.createLinearGradient(x,y,x+w,y+h);
  goldGrad.addColorStop(0, hot ? "rgba(212,175,55,0.7)" : "rgba(212,175,55,0.5)");
  goldGrad.addColorStop(1, hot ? "rgba(168,140,40,0.7)" : "rgba(168,140,40,0.5)");
  ctx.fillStyle = goldGrad;
  rr(ctx,x,y,w,h,20);
  ctx.fill();

  ctx.strokeStyle = "rgba(212,175,55,0.8)";
  ctx.lineWidth = 2;
  ctx.shadowColor = "rgba(212,175,55,0.3)";
  ctx.shadowBlur = hot ? 12 : 6;
  rr(ctx,x+2,y+2,w-4,h-4,18);
  ctx.stroke();
  ctx.shadowBlur = 0;

  txt(ctx,label, x+w/2, y+h/2+1, {sz:18,w:950,al:"center",bl:"middle",c:"rgba(240,230,200,0.95)",sh:false});
  ctx.restore();
}

function noteIcon(ctx,type,x,y,s,glow){
  ctx.save();
  ctx.translate(x,y);
  const color = NOTE_COLORS[type] || "#d6b24c";

  if(glow){
    ctx.shadowColor = color;
    ctx.shadowBlur = 15;
  }

  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(240,230,200,0.7)";
  ctx.lineWidth = 2.5;

  const r = s * 0.5;

  if(type === "lanyincao"){
    ctx.beginPath();
    ctx.moveTo(0,-r);
    ctx.quadraticCurveTo(r,0,0,r);
    ctx.quadraticCurveTo(-r,0,0,-r);
    ctx.fill();
    ctx.stroke();
  }else if(type === "yinshi"){
    ctx.beginPath();
    ctx.arc(0,0,r*0.85,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0,0,r*0.4,0,Math.PI*2);
    ctx.fillStyle = "rgba(240,230,200,0.8)";
    ctx.fill();
  }else if(type === "bazao"){
    ctx.beginPath();
    for(let i=0;i<8;i++){
      const a = (Math.PI*2*i/8) - Math.PI/2;
      const r2 = i%2 ? r*0.6 : r;
      const px = Math.cos(a)*r2;
      const py = Math.sin(a)*r2;
      if(i===0) ctx.moveTo(px,py);
      else ctx.lineTo(px,py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }else if(type === "changgu"){
    ctx.beginPath();
    ctx.rect(-r*0.7,-r*0.5,r*1.4,r);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(240,230,200,0.6)";
    ctx.fillRect(-r*0.5,-r*0.35,r,5);
    ctx.fillRect(-r*0.5,0,r,5);
  }else if(type === "lusheng"){
    for(let i=0;i<3;i++){
      const px = (i-1)*r*0.35;
      ctx.beginPath();
      ctx.rect(px-r*0.12,-r,r*0.24,r*1.5);
      ctx.fill();
      ctx.stroke();
    }
  }else{
    ctx.beginPath();
    ctx.moveTo(-r*0.6,-r*0.3);
    ctx.lineTo(r*0.6,-r*0.3);
    ctx.lineTo(0,r*0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}


// ============== 游戏主体（开始/结束界面、分数、连击、判定） ==============
class Game{
  constructor(canvas){
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.audio = new AudioEngine();

    this.state = "menu"; // menu | play | over
    this.w = 0;
    this.h = 0;
    this.dpr = 1;

    this.map = makeBeatmap({ bpm: 104, seconds: 72, lanes: 4 });
    this.notes = this.map.events;
    this.noteIdx = 0;
    this.active = [];

    this.spawnLeadMs = 1750;

    this.lanes = 4;
    this.tx = 0;
    this.tw = 0;
    this.lw = 0;
    this.hitY = 0;

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hp = 100;

    this.startT = 0;
    this.time = 0;
    this.done = false;

    this.flash = [0,0,0,0];
    this.tip = "";
    this.tipLife = 0;

    this.showGrade = "";
    this.gradeLife = 0;
    this.comboScale = 1;
    this.showCombo = 0;

    this.hitFlash = 0;
    this.particles = [];
    this.shake = { x: 0, y: 0, intensity: 0 };

    this.hotStart = false;
    this.hotBack = false;
    this.keyDown = new Set();

    this._lt = 0;

    this.resize();
    this.bind();
    this.audio.loadBGM();
    this.audio.loadFail();
    this.audio.loadWin();
  }

  /** 把屏幕坐标换算成与绘制一致的逻辑坐标 (0…w / 0…h)，键盘与鼠标共用同一套判定与轨道。 */
  clientToGame(clientX, clientY){
    const r = this.canvas.getBoundingClientRect();
    const rw = Math.max(1, r.width);
    const rh = Math.max(1, r.height);
    return {
      x: ((clientX - r.left) / rw) * this.w,
      y: ((clientY - r.top) / rh) * this.h
    };
  }

  resize(){
    this.dpr = DPR();
    this.w = window.innerWidth | 0;
    this.h = window.innerHeight | 0;
    this.canvas.width = (this.w * this.dpr) | 0;
    this.canvas.height = (this.h * this.dpr) | 0;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.tw = Math.min(520, this.w * 0.72);
    this.tx = (this.w - this.tw) / 2;
    this.lw = this.tw / this.lanes;
    this.hitY = this.h * 0.70;
  }

  bind(){
    window.addEventListener("resize", () => this.resize());

    const LANE_BY_CODE = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
    const laneFromEvent = (e) => {
      if (LANE_BY_CODE[e.code] !== undefined) return LANE_BY_CODE[e.code];
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
      return k === "d" ? 0 : k === "f" ? 1 : k === "j" ? 2 : k === "k" ? 3 : null;
    };

    window.addEventListener("keydown", (e) => {
      const code = e.code;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
      if (["KeyD","KeyF","KeyJ","KeyK","Space","Enter"].includes(code) || ["d","f","j","k"," ","enter"].includes(k)) e.preventDefault();

      if (this.state === "menu" && (code === "Space" || code === "Enter" || k === " " || k === "enter")){
        if (this.keyDown.has(code)) return;
        this.keyDown.add(code);
        return this.start();
      }
      if (this.state === "over" && (code === "Space" || code === "Enter" || k === " " || k === "enter")){
        if (this.keyDown.has(code)) return;
        this.keyDown.add(code);
        return this.backToMenu();
      }

      if (this.state !== "play") return;
      const lane = laneFromEvent(e);
      if (lane === null) return;
      if (e.repeat) return;
      this.hitLane(lane);
    }, { passive: false });

    window.addEventListener("keyup", (e) => {
      const code = e.code;
      if (code === "Space" || code === "Enter") this.keyDown.delete(code);
    });

    window.addEventListener("blur", () => this.keyDown.clear());

    const onPointer = (clientX, clientY) => {
      const { x, y } = this.clientToGame(clientX, clientY);
      this.audio.resume();

      if (this.state === "menu"){ if (this.inStart(x, y)) this.start(); return; }
      if (this.state === "over"){ if (this.inBack(x, y)) this.backToMenu(); return; }
      if (this.state !== "play") return;

      if (x < this.tx || x > this.tx + this.tw) return;
      const lane = clamp(((x - this.tx) / this.lw) | 0, 0, this.lanes - 1);
      this.hitLane(lane);
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      onPointer(e.clientX, e.clientY);
    }, { passive: false });

    this.canvas.addEventListener("pointermove", (e) => {
      const { x, y } = this.clientToGame(e.clientX, e.clientY);
      this.hotStart = this.state === "menu" && this.inStart(x, y);
      this.hotBack  = this.state === "over" && this.inBack(x, y);
    });
  }

  start(){
    this.keyDown.clear();
    this.audio.resume();
    this.audio.playBGM();
    this.state = "play";
    this.startT = performance.now();
    this.time = 0;
    this.done = false;

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hp = 100;

    this.noteIdx = 0;
    this.active = [];
    for (const n of this.notes){ n.hit = false; n.missed = false; }

    this.tip = "";
    this.tipLife = 0;

    this.showGrade = "";
    this.gradeLife = 0;
    this.comboScale = 1;
    this.showCombo = 0;

    this.hitFlash = 0;
    this.particles = [];
    this.shake = { x: 0, y: 0, intensity: 0 };
  }

  backToMenu(){
    this.keyDown.clear();
    this.audio.pauseBGM();
    this.state = "menu";
    this.hotBack = false;
  }

  setTip(s){
    this.tip = s;
    this.tipLife = 1;
  }

  onMiss(){
    this.combo = 0;
    this.hp = Math.max(0, this.hp - 7);
    this.score = Math.max(0, this.score - 6);
    this.showGrade = "MISS";
    this.gradeLife = 1;
    this.shake.intensity = 3;
    this.setTip("失误：听鼓点落在判定区。");
  }

  hitLane(lane){
    if (this.state !== "play") return;
    this.audio.resume();

    const hitT = performance.now() - this.startT;

    let best = null;
    let bestAbs = Infinity;
    for (const n of this.active){
      if (n.hit || n.missed || n.lane !== lane) continue;
      const ad = Math.abs(hitT - n.timeMs);
      if (ad < bestAbs){ bestAbs = ad; best = n; }
    }

    const PERFECT = 125;
    const GOOD = 230;
    const OK = 360;

    if (!best || bestAbs > OK){
      this.flash[lane] = 0.45;
      this.score = Math.max(0, this.score - 2);
      this.combo = 0;
      this.hp = Math.max(0, this.hp - 1);
      this.setTip("空击：稳住节奏，听瑶韵入拍。");
      return;
    }

    best.hit = true;
    this.flash[lane] = 1;
    this.hitFlash = 1;

    let grade, add;
    if (bestAbs <= PERFECT){ grade = "PERFECT"; add = 30; }
    else if (bestAbs <= GOOD){ grade = "GOOD"; add = 18; }
    else { grade = "OK"; add = 10; }

    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const comboBonus = ((this.combo / 10) | 0) * 4;

    this.score += add + comboBonus;
    this.hp = Math.min(100, this.hp + (grade === "PERFECT" ? 1.5 : 0.6));

    this.showGrade = grade;
    this.gradeLife = 1;
    this.comboScale = 1.5;
    this.showCombo = this.combo;

    const cx = this.tx + (lane + 0.5) * this.lw;
    const cy = this.hitY;
    const color = NOTE_COLORS[best.type] || "#d6b24c";

    for (let i = 0; i < 12; i++){
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 5;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        life: 1,
        decay: 0.015 + Math.random() * 0.01,
        size: 3 + Math.random() * 4,
        color: color
      });
    }

    this.shake.intensity = grade === "PERFECT" ? 6 : grade === "GOOD" ? 4 : 2;

    this.playSound(best);

    const suffix = grade === "PERFECT" ? "（入拍极准）" : grade === "GOOD" ? "（节奏稳）" : "（继续跟拍）";
    this.setTip((CULTURE_TIP[best.type] || "瑶韵提示") + suffix);
  }

  playSound(n){
    if (!this.audio.enabled) return;
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00];
    const f = scale[(n.lane + ((n.timeMs / this.map.stepMs) | 0)) % scale.length];

    if (n.type === "changgu") this.audio.drum(1);
    else if (n.type === "lusheng") this.audio.lusheng(f, 1);
    else if (n.type === "duxianqin") this.audio.duxianqin(f * 1.5, 1);
    else if (n.type === "yinshi") this.audio.duxianqin(f * 2, 0.8);
    else if (n.type === "lanyincao") this.audio.lusheng(f * 1.25, 0.85);
    else this.audio.drum(0.8);
  }

  startRect(){
    const w = Math.min(320, this.w * 0.62);
    const h = 56;
    const x = (this.w - w) / 2;
    const y = this.h * 0.62;
    return { x, y, w, h };
  }

  backRect(){
    const w = Math.min(320, this.w * 0.62);
    const h = 56;
    const x = (this.w - w) / 2;
    const y = this.h * 0.70;
    return { x, y, w, h };
  }

  inStart(x,y){ const r = this.startRect(); return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  inBack(x,y){ const r = this.backRect();  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  update(t){
    const dt = this._lt ? (t - this._lt) / 1000 : 0;
    this._lt = t;

    for (let i = 0; i < 4; i++) this.flash[i] = Math.max(0, this.flash[i] - dt * 3);
    if (this.tipLife > 0) this.tipLife = Math.max(0, this.tipLife - dt * 0.9);
    if (this.gradeLife > 0) this.gradeLife = Math.max(0, this.gradeLife - dt * 2);
    this.comboScale = lerp(this.comboScale, 1, dt * 4);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 5);

    for (let i = this.particles.length - 1; i >= 0; i--){
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 8 * dt;
      p.life -= p.decay;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    if (this.shake.intensity > 0){
      this.shake.x = (Math.random() - 0.5) * this.shake.intensity;
      this.shake.y = (Math.random() - 0.5) * this.shake.intensity;
      this.shake.intensity *= 0.85;
      if (this.shake.intensity < 0.3){
        this.shake.intensity = 0;
        this.shake.x = 0;
        this.shake.y = 0;
      }
    }

    if (this.state !== "play") return;

    this.time = t - this.startT;

    while (this.noteIdx < this.notes.length){
      const n = this.notes[this.noteIdx];
      if (n.timeMs - this.time <= this.spawnLeadMs){
        this.active.push(n);
        this.noteIdx++;
      } else break;
    }

    const missWindow = 360;
    for (const n of this.active){
      if (n.hit || n.missed) continue;
      if (this.time - n.timeMs > missWindow){
        n.missed = true;
        this.onMiss();
      }
    }

    this.active = this.active.filter(n => !(n.hit) && !(n.missed && (this.time - n.timeMs > 600)));

    if (!this.done && this.time > this.map.durationMs && this.active.length === 0){
      this.done = true;
      this.state = "over";
      this.audio.pauseBGM();
      this.audio.resume();
      this.audio.playWin();
    }

    if (this.hp <= 0 && this.state === "play"){
      this.state = "over";
      this.audio.pauseBGM();
      this.audio.resume();
      this.audio.playFail();
    }
  }

  draw(t){
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    bg(ctx, w, h, t);

    ctx.save();
    ctx.translate(this.shake.x, this.shake.y);

    // 顶部 HUD
    const pad = 18;
    const pw = Math.min(720, w - pad * 2);
    const ph = 64;
    const x = (w - pw) / 2;
    const y = 18;
    embroidery(ctx, x, y, pw, ph);

    txt(ctx, "瑶韵·击拍", x + 26, y + 28, { sz: 18, w: 950, c: "rgba(240,230,200,0.9)" });

    const rx = x + pw - 26;
    txt(ctx, `${this.score}`, rx, y + 44, { sz: 42, w: 950, al: "right", c: "rgba(240,230,200,0.95)" });
    txt(ctx, `最高 ${this.maxCombo}`, rx - 8, y + 58, { sz: 11, w: 850, al: "right", c: "rgba(212,175,55,.85)", sh: false });

    // HP
    const bw = 140, bh = 8, bx = rx - bw, by = y + 60;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "rgba(10,10,20,.8)";
    rr(ctx, bx, by, bw, bh, 4);
    ctx.fill();
    const hpw = (bw - 4) * (this.hp / 100);
    const gg = ctx.createLinearGradient(bx, by, bx + bw, by);
    gg.addColorStop(0, "rgba(212,175,55,.85)");
    gg.addColorStop(0.5, "rgba(240,210,180,.9)");
    gg.addColorStop(1, "rgba(212,175,55,.85)");
    ctx.fillStyle = gg;
    rr(ctx, bx + 2, by + 2, hpw, bh - 4, 3);
    ctx.fill();
    ctx.restore();

    // 轨道
    const ty = h * 0.14;
    const th = h * 0.72;
    embroidery(ctx, this.tx - 26, ty - 26, this.tw + 52, th + 52);

    ctx.save();
    const trackGrad = ctx.createLinearGradient(0, ty, 0, ty + th);
    trackGrad.addColorStop(0, "rgba(15,15,25,0.6)");
    trackGrad.addColorStop(0.5, "rgba(20,20,35,0.7)");
    trackGrad.addColorStop(1, "rgba(15,15,25,0.6)");
    ctx.fillStyle = trackGrad;
    rr(ctx, this.tx, ty, this.tw, th, 16);
    ctx.fill();

    // 分轨线
    for (let i = 1; i < 4; i++){
      const lx = this.tx + i * this.lw;
      ctx.strokeStyle = "rgba(212,175,55,0.15)";
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(lx, ty + 15);
      ctx.lineTo(lx, ty + th - 15);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 判定线
    const hitY = this.hitY;
    const zoneH = 80;
    const zy = hitY - zoneH / 2;
    const grad = ctx.createLinearGradient(0, zy, 0, zy + zoneH);
    grad.addColorStop(0, "rgba(212,175,55,0)");
    grad.addColorStop(0.5, "rgba(212,175,55,.25)");
    grad.addColorStop(1, "rgba(212,175,55,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(this.tx, zy, this.tw, zoneH);

    ctx.save();
    ctx.shadowColor = "rgba(212,175,55,0.6)";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "rgba(212,175,55,.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(this.tx + 10, hitY);
    ctx.lineTo(this.tx + this.tw - 10, hitY);
    ctx.stroke();
    ctx.restore();

    // 键位按钮
    const keys = ["D","F","J","K"];
    const pulse = Math.sin(t * 0.003) * 0.15 + 0.85;
    for (let i = 0; i < 4; i++){
      const cx = this.tx + (i + 0.5) * this.lw;
      const cy = hitY + 50;
      const flashA = 0.22 + 0.36 * this.flash[i];
      const baseA = 0.45 + flashA * 0.55;
      const pulseA = baseA * pulse;

      // 按钮底座
      ctx.save();
      ctx.globalAlpha = pulseA * 0.5;
      ctx.shadowColor = "rgba(212,175,55,0.8)";
      ctx.shadowBlur = 15 + flashA * 20;
      const btnGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
      btnGrad.addColorStop(0, "rgba(212,175,55,0.3)");
      btnGrad.addColorStop(1, "rgba(212,175,55,0.1)");
      ctx.fillStyle = btnGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 按钮边框
      ctx.save();
      ctx.globalAlpha = pulseA;
      ctx.strokeStyle = "rgba(212,175,55,.7)";
      ctx.lineWidth = 2 + flashA * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 按钮内发光
      if (flashA > 0.4){
        ctx.save();
        ctx.globalAlpha = flashA * 0.4;
        ctx.shadowColor = "rgba(240,230,200,0.8)";
        ctx.shadowBlur = 10;
        ctx.fillStyle = "rgba(240,230,200,0.6)";
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 键位文字
      ctx.save();
      ctx.globalAlpha = 0.85 + flashA * 0.15;
      txt(ctx, keys[i], cx, cy + 2, { sz: 26, w: 950, al: "center", bl: "middle", c: "rgba(240,230,200,0.95)", sh: true });
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 下落音符
    if (this.state === "play"){
      for (const n of this.active){
        const cx = this.tx + (n.lane + 0.5) * this.lw;
        const p = (this.time - (n.timeMs - this.spawnLeadMs)) / this.spawnLeadMs;
        const yy = lerp(ty + 20, hitY, p);
        if (yy < ty - 80 || yy > ty + th + 80) continue;
        const dist = Math.abs(this.time - n.timeMs);
        const glow = dist < 150;
        const s = clamp(this.lw * 0.48, 50, 80);

        // 轨道高亮（有音符的轨道）
        ctx.save();
        ctx.globalAlpha = 0.05;
        const laneColor = NOTE_COLORS[n.type] || "#d6b24c";
        ctx.fillStyle = laneColor;
        ctx.fillRect(this.tx + n.lane * this.lw, ty, this.lw, th);
        ctx.restore();

        // 发光拖尾
        if (glow){
          const glowIntensity = 1 - dist / 150;
          ctx.save();
          ctx.globalAlpha = glowIntensity * 0.3;
          ctx.fillStyle = laneColor;
          for (let i = 0; i < 3; i++){
            const trailY = yy - (i + 1) * 8 * glowIntensity;
            const trailSize = s * (0.7 - i * 0.15);
            ctx.beginPath();
            ctx.arc(cx, trailY, trailSize / 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        noteIcon(ctx, n.type, cx, yy, s, glow);
        ctx.save();
        ctx.globalAlpha = 0.08;
        noteIcon(ctx, n.type, cx, yy - 24, s * 0.92, false);
        ctx.restore();
      }
    }

    // 轨道闪光
    for (let i = 0; i < 4; i++){
      const a = this.flash[i];
      if (a <= 0) continue;
      ctx.save();
      ctx.globalAlpha = 0.06 + 0.14 * a;
      const flashGrad = ctx.createLinearGradient(0, ty, 0, ty + th);
      flashGrad.addColorStop(0, "rgba(212,175,55,0)");
      flashGrad.addColorStop(0.5, "rgba(212,175,55,0.4)");
      flashGrad.addColorStop(1, "rgba(212,175,55,0)");
      ctx.fillStyle = flashGrad;
      ctx.fillRect(this.tx + i * this.lw, ty, this.lw, th);
      ctx.restore();
    }

    // 判定线爆光
    if (this.hitFlash > 0){
      ctx.save();
      ctx.globalAlpha = this.hitFlash * 0.5;
      ctx.shadowColor = "rgba(240,210,180,0.9)";
      ctx.shadowBlur = 30 * this.hitFlash;
      const flashHeight = 70 * this.hitFlash;
      const grad = ctx.createLinearGradient(0, hitY - flashHeight/2, 0, hitY + flashHeight/2);
      grad.addColorStop(0, "rgba(240,210,180,0)");
      grad.addColorStop(0.5, "rgba(240,210,180,0.5)");
      grad.addColorStop(1, "rgba(240,210,180,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(this.tx - 10, hitY - flashHeight/2, this.tw + 20, flashHeight);
      ctx.restore();
    }

    ctx.restore();

    // 判定等级显示
    if (this.gradeLife > 0 && this.showGrade){
      ctx.save();
      ctx.globalAlpha = this.gradeLife;
      const gradeColors = {
        PERFECT: { c: "#e6c86e", s: 52 },
        GOOD: { c: "#8bc9a8", s: 44 },
        OK: { c: "#7ab8d8", s: 36 },
        MISS: { c: "#c97b7b", s: 40 }
      };
      const gc = gradeColors[this.showGrade] || { c: "#fff", s: 32 };
      ctx.shadowColor = gc.c;
      ctx.shadowBlur = 20 * this.gradeLife;
      ctx.fillStyle = gc.c;
      ctx.font = `900 ${gc.s}px system-ui,-apple-system,Segoe UI,Arial,PingFang SC,Microsoft YaHei,sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.showGrade, w / 2, hitY - 100);
      ctx.restore();
    }

    // 连击动态显示
    if (this.combo > 0 && this.state === "play"){
      ctx.save();
      const scale = this.comboScale;
      const cy = h * 0.42;
      ctx.translate(w / 2, cy);
      ctx.scale(scale, scale);
      ctx.globalAlpha = 0.9;
      ctx.shadowColor = "rgba(212,175,55,0.8)";
      ctx.shadowBlur = 25;
      ctx.fillStyle = "rgba(240,230,200,0.95)";
      ctx.font = `700 ${Math.min(120, 60 + this.combo * 0.8)}px system-ui,-apple-system,Segoe UI,Arial,PingFang SC,Microsoft YaHei,sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${this.combo}`, 0, 0);
      ctx.font = `500 24px system-ui,-apple-system,Segoe UI,Arial,PingFang SC,Microsoft YaHei,sans-serif`;
      ctx.fillStyle = "rgba(212,175,55,.85)";
      ctx.shadowBlur = 8;
      ctx.fillText("连击", 0, 35);
      ctx.restore();
    }

    // 粒子效果
    for (const p of this.particles){
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10 * p.life;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 文化提示条
    if (this.tipLife > 0){
      ctx.save();
      ctx.globalAlpha = 0.15 + 0.75 * this.tipLife;
      const bw2 = Math.min(w * 0.78, 560);
      const bx2 = w / 2 - bw2 / 2;
      const by2 = 112;
      ctx.fillStyle = "rgba(12,12,20,.88)";
      ctx.strokeStyle = "rgba(212,175,55,.7)";
      ctx.lineWidth = 1.5;
      ctx.shadowColor = "rgba(212,175,55,0.3)";
      ctx.shadowBlur = 8;
      rr(ctx, bx2, by2, bw2, 44, 12);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      txt(ctx, this.tip, w / 2, by2 + 22, { sz: 14, w: 900, al: "center", bl: "middle", c: "rgba(240,230,200,.92)", sh: false, mw: bw2 - 32 });
      ctx.restore();
    }

    if (this.state === "menu") this.drawMenu();
    if (this.state === "over") this.drawOver();
  }

  drawMenu(){
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(0,0,w,h);
    ctx.restore();

    const pw = Math.min(780, w * 0.88);
    const ph = Math.min(520, h * 0.70);
    const x = (w - pw) / 2;
    const y = (h - ph) / 2;
    embroidery(ctx, x, y, pw, ph);

    txt(ctx, "瑶族音乐文化 · 节奏点击", w/2, y + 76, { sz: 24, w: 950, al: "center", c: "rgba(240,230,200,0.95)" });
    txt(ctx, "水墨金线 · 听长鼓与芦笙入拍", w/2, y + 110, { sz: 14, w: 850, al: "center", c: "rgba(212,175,55,.88)", sh: false });

    const lines = [
      "玩法：音符自上而落，在判定线处按下对应轨道。",
      "操作：键盘 D / F / J / K 或鼠标/触控点击轨道。",
      "命中：得分 + 乐器音效；连击：额外加分；失误：扣分并掉血。",
      "提示：首次点击/按键会自动启用音频（浏览器要求）。",
    ];
    let yy = y + 170;
    for (const s of lines){
      txt(ctx, s, w/2, yy, { sz: 14, w: 800, al: "center", c: "rgba(200,195,180,.88)", sh: false });
      yy += 26;
    }

    const icons = ["changgu","lusheng","duxianqin","yinshi","lanyincao","bazao"];
    const gap = 92;
    const iy = y + ph - 180;
    for (let i = 0; i < icons.length; i++){
      noteIcon(ctx, icons[i], w/2 + (i - (icons.length-1)/2) * gap, iy, 48, false);
    }
    txt(ctx, "音符以文化意象呈现：长鼓 / 芦笙 / 独弦琴 / 银饰 / 蓝靛草 / 八角纹", w/2, iy + 60, { sz: 12, w: 850, al: "center", c: "rgba(212,175,55,.85)", sh: false });

    const b = this.startRect();
    button(ctx, b.x, b.y, b.w, b.h, "开始（空格 / Enter）", this.hotStart);
    txt(ctx, "建议全屏体验（F11）", w/2, b.y + b.h + 34, { sz: 12, w: 800, al: "center", c: "rgba(200,195,180,.70)", sh: false });
  }

  drawOver(){
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.40)";
    ctx.fillRect(0,0,w,h);
    ctx.restore();

    const pw = Math.min(760, w * 0.86);
    const ph = Math.min(420, h * 0.62);
    const x = (w - pw) / 2;
    const y = (h - ph) / 2;
    embroidery(ctx, x, y, pw, ph);

    const title = this.hp <= 0 ? "鼓点未稳 · 再来一段瑶韵" : "一曲终了 · 瑶韵入心";
    txt(ctx, title, w/2, y + 76, { sz: 24, w: 950, al: "center", c: "rgba(240,230,200,0.95)" });
    txt(ctx, `最终分数：${this.score}`, w/2, y + 140, { sz: 18, w: 950, al: "center", c: "rgba(212,175,55,.92)", sh: false });
    txt(ctx, `最高连击：${this.maxCombo}`, w/2, y + 170, { sz: 14, w: 850, al: "center", c: "rgba(200,195,180,.88)", sh: false });
    txt(ctx, "听山雾间的芦笙，跟水墨中的鼓点 —— 节奏是文化的呼吸。", w/2, y + 220, { sz: 13, w: 850, al: "center", c: "rgba(200,195,180,.82)", sh: false, mw: pw - 90 });

    const b = this.backRect();
    button(ctx, b.x, b.y, b.w, b.h, "返回开始（空格 / Enter）", this.hotBack);
  }
}

// ============== 启动 ==============
const canvas = document.getElementById("game");
const game = new Game(canvas);

function loop(t){
  game.update(t);
  game.draw(t);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

})();
