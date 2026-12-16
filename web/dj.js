// Beatwerk DJ – zwei Decks, Mixer, Effekte, Bibliothek und Mix-Aufnahme.
// Nutzt aus dem Studio (window.BW): AudioContext, Sample-Bibliothek, Analyse-Worker (BPM/Tonart), Export.
(() => {
  const BW = window.BW, q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
  const STK = 'beatwerk.dj.v1';
  let ST = { tracks: {}, quant: true, xcurve: 'weich', zoom: 8 };
  try { Object.assign(ST, JSON.parse(localStorage.getItem(STK)) || {}) } catch (e) { }
  let stT = 0; const saveST = () => { clearTimeout(stT); stT = setTimeout(() => { try { localStorage.setItem(STK, JSON.stringify(ST)) } catch (e) { } }, 300) };
  const COL = ['#3fb6ff', '#ff9d3f'], LET = ['A', 'B'];
  const HC = ['#ff4d4d', '#ff9d3f', '#ffd23f', '#5fdc6a', '#3fd0ff', '#5b7bff', '#b45bff', '#ff5bc8'];
  const NOTE = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
  const CAM_MAJ = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1], CAM_MIN = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];
  const cam = m => m && m.key != null ? (m.scale === 'minor' ? CAM_MIN[m.key] + 'A' : CAM_MAJ[m.key] + 'B') : '';
  const keyName = m => m && m.key != null ? NOTE[m.key] + (m.scale === 'minor' ? '-Moll' : '-Dur') : '';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (s, tenth) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (tenth ? r.toFixed(1).padStart(4, '0') : String(Math.floor(r)).padStart(2, '0')) };
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  const toast = m => BW.toast(m);

  /* ---------------- Stil ---------------- */
  const css = `
#dj[hidden]{display:none!important}
#dj{position:fixed;inset:0;z-index:9000;background:#0e1113;color:#dfe6e9;font-family:var(--f);display:flex;flex-direction:column;user-select:none;-webkit-user-select:none}
#dj button{font:inherit;color:#dfe6e9;background:#262d31;border:1px solid #0a0c0d;border-radius:5px;padding:4px 9px;cursor:pointer}
#dj button:hover{background:#2f383d}#dj button.on{background:var(--dc,#ff9d3f);color:#111;border-color:#000}
#dj .top{display:flex;align-items:center;gap:10px;padding:6px 12px;background:#171b1e;border-bottom:1px solid #000}
#dj .logo{font-weight:700;font-size:19px;display:flex;align-items:center;gap:6px}#dj .logo i{display:inline-block;width:5px;border-radius:2px;background:#ff9d3f}
#dj .logo b{color:#3fb6ff}#dj .sp{flex:1}#dj .lbl{color:#8d999f;font-size:13px}
#dj .rec.on{background:#ec5a52!important;color:#fff!important;animation:djbl 1s infinite}@keyframes djbl{50%{opacity:.65}}
#dj .waves{display:flex;flex-direction:column;gap:2px;background:#000;position:relative}
#dj .waves canvas{width:100%;height:66px;display:block;cursor:grab}
#dj .zoombtn{position:absolute;right:6px;top:4px;display:flex;gap:3px;z-index:2}#dj .zoombtn button{padding:0 7px;font-size:13px;opacity:.75}
#dj .main{display:grid;grid-template-columns:1fr 270px 1fr;gap:6px;padding:6px;min-height:0}
#dj .deck{background:#1a1f22;border:1px solid #000;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px;overflow:auto;min-width:0;border-top:3px solid var(--dc);position:relative}
#dj .deck.drop{outline:2px dashed var(--dc);outline-offset:-4px}
#dj .dh{display:flex;gap:8px;align-items:center;min-width:0}
#dj .dl{font-weight:700;font-size:22px;color:var(--dc);width:22px}
#dj .dt{flex:1;min-width:0}#dj .dt b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:16px}
#dj .dt span{font-size:13px;color:#8d999f;margin-right:10px}
#dj .bpm{font-family:var(--m);font-size:22px;color:#fff;cursor:pointer;text-align:right;line-height:1}#dj .bpm small{display:block;font-size:11px;color:#8d999f}
#dj .key{font-family:var(--m);font-size:13px;padding:2px 6px;border-radius:4px;background:#2b3236}
#dj .ov{width:100%;height:46px;display:block;background:#0b0d0e;border-radius:4px;cursor:pointer}
#dj .times{display:flex;justify-content:space-between;font-family:var(--m);font-size:14px;color:#c5cfd3}
#dj .body{display:grid;grid-template-columns:minmax(150px,210px) 1fr 54px;gap:8px;align-items:start}
#dj .deck.b .body{grid-template-columns:54px 1fr minmax(150px,210px)}#dj .deck.b .pads{order:3}#dj .deck.b .tempo{order:1}#dj .deck.b .jogw{order:2}
#dj .pads{display:flex;flex-direction:column;gap:5px}
#dj .grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
#dj .hc{height:30px;padding:0!important;font-weight:700;border-left:4px solid #333!important}#dj .hc.set{color:#111!important}
#dj .row{display:flex;gap:4px;align-items:center}#dj .row button{flex:1;padding:3px 2px;font-size:13px}
#dj .sec{font-size:11px;color:#6f7b81;text-transform:uppercase;letter-spacing:.06em;margin-top:2px}
#dj .lp.on{background:#5fdc6a!important}
#dj .jogw{display:flex;justify-content:center}#dj .jog{width:100%;max-width:230px;aspect-ratio:1;display:block;cursor:grab;touch-action:none}
#dj .tempo{display:flex;flex-direction:column;align-items:center;gap:4px}
#dj .tempo input{writing-mode:vertical-lr;height:170px;width:28px;accent-color:var(--dc)}
#dj .tempo .tv{font-family:var(--m);font-size:12px}#dj .tempo button{padding:2px 4px;font-size:11px;width:100%}
#dj .trans{display:flex;gap:6px}#dj .trans button{height:42px;font-size:16px;font-weight:700}
#dj .trans .cue{flex:1;color:#ff9d3f}#dj .trans .play{flex:1.4;color:#5fdc6a}#dj .trans .play.on{background:#5fdc6a;color:#111}
#dj .trans .sync{flex:1}#dj .trans .sm{flex:.8;font-size:12px;font-weight:500}
#dj .fxr{display:flex;gap:6px;align-items:center}#dj .fxr select{flex:1;font:inherit;background:#262d31;color:#dfe6e9;border:1px solid #0a0c0d;border-radius:5px;padding:3px}
#dj .mixer{background:#1a1f22;border:1px solid #000;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:8px}
#dj .chs{display:grid;grid-template-columns:1fr 22px 22px 1fr;gap:4px;flex:1}
#dj .ch{display:flex;flex-direction:column;align-items:center;gap:6px}
#dj .vu{width:14px;height:150px;align-self:end}
#dj .fader{writing-mode:vertical-lr;direction:rtl;height:110px;width:28px}
#dj .ch.a .fader{accent-color:#3fb6ff}#dj .ch.b .fader{accent-color:#ff9d3f}
#dj .xf{display:flex;align-items:center;gap:6px}#dj .xf input{flex:1;accent-color:#dfe6e9}
#dj .djk{display:flex;flex-direction:column;align-items:center;font-size:11px;color:#8d999f;gap:1px}
#dj .djk-r{width:36px;height:36px;border-radius:50%;background:conic-gradient(from 225deg,var(--kc,#ff9d3f) calc(var(--f)*270deg),#333b40 0 270deg,transparent 0);padding:3px;box-sizing:border-box;cursor:ns-resize}
#dj .djk-d{width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 40% 35%,#46505a,#1b2023);position:relative;transform:rotate(var(--a))}
#dj .djk-d i{position:absolute;left:50%;top:2px;width:3px;height:10px;margin-left:-1.5px;background:#fff;border-radius:2px}
#dj .lib{flex:1;min-height:150px;display:flex;flex-direction:column;background:#151a1d;border-top:1px solid #000}
#dj .libbar{display:flex;gap:8px;align-items:center;padding:6px 10px;background:#1a1f22}
#dj .libbar input[type=search]{flex:0 1 300px;font:inherit;background:#0e1113;color:#fff;border:1px solid #333;border-radius:5px;padding:4px 8px}
#dj .tbl{flex:1;overflow:auto}#dj table{width:100%;border-collapse:collapse;font-size:14px}
#dj th{position:sticky;top:0;background:#20262a;text-align:left;font-weight:600;color:#9aa6ac;padding:4px 8px;cursor:pointer;white-space:nowrap}
#dj td{padding:3px 8px;border-bottom:1px solid #1f2528;white-space:nowrap}#dj tr:hover td{background:#1d2427}
#dj td.nm{max-width:520px;overflow:hidden;text-overflow:ellipsis}#dj td.nm small{color:#7c888e}
#dj td .ld{padding:1px 7px;font-size:12px;font-weight:700}#dj td .ld.a{color:#3fb6ff}#dj td .ld.b{color:#ff9d3f}
#dj .match{display:inline-block;width:8px;height:8px;border-radius:50%;background:#5fdc6a;margin-left:4px}
#dj tr.playing td{color:#ffd23f}
#dj .bt{display:flex;align-items:center;gap:3px}#dj .bt i{width:9px;height:9px;border-radius:2px;background:#2b3236}#dj .bt i.on{background:var(--dc)}#dj .bt i.one.on{background:#fff}#dj .bt b{font-family:var(--m);font-size:13px;font-weight:400;margin-left:5px;color:#c5cfd3;min-width:60px}
#dj .play.pend{animation:djbl .5s infinite}
#dj .stems{flex:none;display:flex;gap:6px;align-items:stretch;background:#12171a;border-radius:6px;padding:5px}
#dj .stems .st{flex:1;display:flex;flex-direction:column;gap:3px;min-width:0}
#dj .stems .stb{flex:none;min-height:26px;padding:4px 2px!important;font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:3px solid var(--sc)!important}
#dj .stems .stb.off{opacity:.35;text-decoration:line-through}
#dj .stems input{flex:none;width:100%;accent-color:var(--sc);height:14px}
#dj .stems .pre{display:flex;flex-direction:column;gap:3px;width:92px}#dj .stems .pre button{padding:2px 4px;font-size:12px}
#dj .stbadge{font-size:10px;font-weight:700;background:#5b7bff;color:#fff;border-radius:3px;padding:1px 4px;margin-left:6px;vertical-align:1px}
#dj .tg,#dj .tg0{display:inline-block;width:18px;color:#9aa6ac;cursor:pointer}#dj .tg:hover{color:#fff}
#dj tr.par td.nm,#dj tr.fold td.nm{font-weight:600}#dj tr.fold{cursor:pointer}#dj tr.kid td{background:#12171a}#dj tr.kid td.nm{padding-left:30px;color:#c5cfd3}
#dj .ind{color:#4a555b;margin-right:6px}#dj .cnt{color:#7c888e;font-weight:400;margin-left:6px}
#dj .empty{padding:20px;color:#8d999f;text-align:center}
`;

  /* ---------------- Oberfläche ---------------- */
  function deckHTML(i) {
    return `<div class="deck ${i ? 'b' : 'a'}" style="--dc:${COL[i]}" data-i="${i}">
  <div class="dh"><div class="dl">${LET[i]}</div><div class="dt"><b class="ttl">Leer – zieh einen Titel aus der Liste hierher</b><span class="kn"></span><span class="ana"></span></div>
   <div class="bpm" title="Klick: BPM korrigieren (×2, ÷2, eintippen)">—<small>BPM</small></div></div>
  <canvas class="ov" title="Klick springt an diese Stelle"></canvas>
  <div class="times"><span class="el">0:00.0</span><span class="tp"></span><span class="bt" title="Takt und Schlag (1–4). Mit ⊞ Raster startet ein Deck immer auf der „1“ des anderen."><i></i><i></i><i></i><i></i><b></b></span><span class="rm">-0:00</span></div>
  <div class="stems" hidden></div>
  <div class="body">
   <div class="pads">
    <div class="sec">Hot Cues <span style="text-transform:none;letter-spacing:0">(Rechtsklick löscht)</span></div>
    <div class="grid4">${[0, 1, 2, 3, 4, 5, 6, 7].map(k => `<button class="hc" data-k="${k}" style="border-left-color:${HC[k]}!important">${k + 1}</button>`).join('')}</div>
    <div class="sec">Loop (Schläge)</div>
    <div class="row">${['1/2', '1', '2', '4', '8', '16'].map(b => `<button class="lp" data-b="${b === '1/2' ? .5 : b}">${b}</button>`).join('')}</div>
    <div class="row"><button class="lin" title="Loop-Anfang setzen">IN</button><button class="lout" title="Loop-Ende setzen">OUT</button><button class="lhalf" title="Loop halbieren">½</button><button class="ldbl" title="Loop verdoppeln">×2</button><button class="loff" title="Loop beenden">aus</button></div>
    <div class="sec">Springen</div>
    <div class="row"><button class="bj" data-n="-16">◀16</button><button class="bj" data-n="-4">◀4</button><button class="bj" data-n="4">4▶</button><button class="bj" data-n="16">16▶</button></div>
    <div class="sec">Effekt</div>
    <div class="fxr"><select class="fxs"><option value="echo">Echo</option><option value="hall">Hall</option><option value="flanger">Flanger</option><option value="gate">Stotter-Gate</option></select><span class="fxk"></span><button class="fxon">AN</button></div>
   </div>
   <div class="jogw"><canvas class="jog" title="Innen ziehen = scratchen · Außenring = Tempo kurz anschieben"></canvas></div>
   <div class="tempo"><span class="tv">0.0%</span><input type="range" class="tmp" min="-1" max="1" step="0.0005" value="0" title="Tempo (oben langsamer, unten schneller) – Doppelklick: zurück auf 0"><button class="rng" title="Tempo-Bereich">±8%</button><button class="t0">0</button></div>
  </div>
  <div class="trans"><button class="cue" title="CUE: im Stopp setzen · gedrückt halten = anhören · beim Spielen zurück zum Cue">CUE</button><button class="play">▶ ❚❚</button><button class="sync" title="Tempo und Takt an das andere Deck angleichen">SYNC</button><button class="sm brake" title="Bremst ab wie ein Plattenspieler">Bremse</button><button class="sm spin" title="Rückwärts-Dreher">Backspin</button></div>
 </div>`;
  }
  function buildUI() {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const root = document.createElement('div'); root.id = 'dj'; root.hidden = true;
    root.innerHTML = `<div class="top"><span class="logo"><i style="height:10px"></i><i style="height:16px;background:#ffc07a"></i><i style="height:12px"></i><i style="height:19px;background:#93dd5e"></i>&nbsp;Beatwerk <b>DJ</b></span>
  <button class="toStudio">🎹 Zum Studio</button><button class="toMenu" title="Startmenü">☰ Start</button>
  <span class="sp"></span>
  <button class="qnt" title="Quantisieren: Cues und Loops rasten auf Schläge ein">⊞ Raster</button>
  <span class="lbl">Master</span><span class="mk"></span><canvas class="vum" width="60" height="14" style="width:60px;height:14px"></canvas>
  <button class="rec" title="Den ganzen Mix aufnehmen">● Mix aufnehmen</button><span class="lbl rect"></span>
  <button class="help">? Hilfe</button></div>
 <div class="waves"><canvas class="w0"></canvas><canvas class="w1"></canvas><div class="zoombtn"><button class="zo">−</button><button class="zi">+</button></div></div>
 <div class="main">${deckHTML(0)}<div class="mixer"><div class="chs">
   <div class="ch a"><span class="k-gain"></span><span class="k-hi"></span><span class="k-mid"></span><span class="k-lo"></span><span class="k-flt"></span><input type="range" class="fader" min="0" max="1" step="0.001" value="0.9"></div>
   <canvas class="vu v0" width="14" height="150"></canvas><canvas class="vu v1" width="14" height="150"></canvas>
   <div class="ch b"><span class="k-gain"></span><span class="k-hi"></span><span class="k-mid"></span><span class="k-lo"></span><span class="k-flt"></span><input type="range" class="fader" min="0" max="1" step="0.001" value="0.9"></div></div>
   <div class="xf"><b style="color:#3fb6ff">A</b><input type="range" class="xfd" min="0" max="1" step="0.001" value="0.5" title="Crossfader – Doppelklick: Mitte"><b style="color:#ff9d3f">B</b></div>
   <div class="row"><button class="xcv" title="Crossfader-Kurve">Kurve: weich</button><button class="automix" title="Blendet in 8 Takten zum anderen Deck über">Überblenden ⇄</button></div>
  </div>${deckHTML(1)}</div>
 <div class="lib"><div class="libbar"><b>Bibliothek</b><input type="search" class="srch" placeholder="Suchen …"><button class="addf">+ Musik laden</button><button class="fromStudio" title="Den aktuellen Song aus dem Studio als Titel übernehmen">Studio-Song übernehmen</button><button class="anaAll">BPM & Tonart für alle</button><button class="foldAll" title="Alle Songs auf- oder zuklappen">▸ Alle auf/zu</button><span class="sp"></span><span class="lbl">Tipp: Doppelklick lädt auf ein freies Deck · Ziehen auf ein Deck</span></div><div class="tbl"></div></div>`;
    document.body.append(root);
    return root;
  }

  /* ---------------- Knöpfe ---------------- */
  function knob(parent, o) {
    const w = document.createElement('div'); w.className = 'djk'; w.innerHTML = `<div class="djk-r"><div class="djk-d"><i></i></div></div><span>${o.label}</span>`;
    const r = w.firstChild, d = r.firstChild; if (o.col) r.style.setProperty('--kc', o.col); let v = o.val;
    const set = (nv, fire = true) => { v = clamp(nv, o.min, o.max); const f = (v - o.min) / (o.max - o.min); d.style.setProperty('--a', (-135 + 270 * f) + 'deg'); r.style.setProperty('--f', f); w.title = o.label + ': ' + (o.fmt ? o.fmt(v) : v.toFixed(2)) + ' (Doppelklick = zurücksetzen)'; if (fire) o.on(v) };
    r.onpointerdown = e => { e.preventDefault(); r.setPointerCapture(e.pointerId); const y0 = e.clientY, v0 = v; r.onpointermove = ev => set(v0 + (y0 - ev.clientY) / 160 * (o.max - o.min) * (ev.shiftKey ? .2 : 1)); r.onpointerup = () => { r.onpointermove = null } };
    r.ondblclick = () => set(o.def); r.onwheel = e => { e.preventDefault(); set(v - Math.sign(e.deltaY) * (o.max - o.min) / 50) };
    parent.replaceWith(w); set(v, false); return { set, get: () => v };
  }

  /* ---------------- Audio ---------------- */
  let ac = null, E = null, root = null;
  const D = [0, 1].map(i => ({ i, tr: null, m: null, pos: 0, r: 0, ct: 0, playing: false, rate: 1, range: 8, sync: false, loop: null, lin: null, fx: 'echo', fxOn: false, fxAmt: .5 }));
  function bq(type, f, Q) { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (Q) b.Q.value = Q; return b }
  function impulse(sec) { const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); for (let i = 0; i < n; i++)x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) } return b }
  function chain(i) {
    const node = new AudioWorkletNode(ac, 'bw-deck', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    const C = { node, trim: ac.createGain(), gain: ac.createGain(), lo: bq('lowshelf', 220), mid: bq('peaking', 1000, .7), hi: bq('highshelf', 3200), lp: bq('lowpass', 22000, .8), hp: bq('highpass', 10, .8), dry: ac.createGain(), wet: ac.createGain(), out: ac.createGain(), fader: ac.createGain(), xf: ac.createGain(), an: ac.createAnalyser() };
    C.an.fftSize = 1024;
    node.connect(C.trim); C.trim.connect(C.gain); C.gain.connect(C.lo); C.lo.connect(C.mid); C.mid.connect(C.hi); C.hi.connect(C.lp); C.lp.connect(C.hp);
    C.hp.connect(C.dry); C.dry.connect(C.out);
    // Effekte
    const sel = {}, mk = k => { const g = ac.createGain(); g.gain.value = 0; sel[k] = g; C.hp.connect(g); return g };
    const ed = ac.createDelay(4), efb = ac.createGain(); efb.gain.value = .45; mk('echo').connect(ed); ed.connect(efb); efb.connect(ed); ed.connect(C.wet); C.echo = ed;
    const cv = ac.createConvolver(); cv.buffer = impulse(2.6); mk('hall').connect(cv); cv.connect(C.wet);
    const fd = ac.createDelay(.05), fl = ac.createOscillator(), flg = ac.createGain(), ffb = ac.createGain(); fd.delayTime.value = .004; fl.frequency.value = .25; flg.gain.value = .003; ffb.gain.value = .6; fl.connect(flg); flg.connect(fd.delayTime); fl.start();
    mk('flanger').connect(fd); fd.connect(ffb); ffb.connect(fd); fd.connect(C.wet);
    const gt = ac.createGain(), gosc = ac.createOscillator(), gsh = ac.createWaveShaper(); gosc.type = 'square'; gsh.curve = new Float32Array([0, 0, 1]); gt.gain.value = 0; gosc.connect(gsh); gsh.connect(gt.gain); gosc.start(); C.gate = gosc; mk('gate').connect(gt); gt.connect(C.wet);
    C.sel = sel; C.wet.gain.value = 0; C.wet.connect(C.out);
    C.out.connect(C.fader); C.fader.connect(C.xf); C.xf.connect(E.master); C.fader.connect(C.an);
    node.port.onmessage = e => { const m = e.data, d = D[i]; if (m.t === 'pos') { d.pos = m.p; d.r = m.r; d.ct = m.ct } else if (m.t === 'started') { d.pend = false; uiDeck(i) } else if (m.t === 'end' || m.t === 'stopped') { d.playing = false; uiDeck(i) } };
    return C;
  }
  async function engine() {
    if (E) return E; ac = BW.ensureAudio();
    await ac.audioWorklet.addModule(new URL('dj-worklet.js', location.href).href);
    const master = ac.createGain(), lim = ac.createDynamicsCompressor(), an = ac.createAnalyser();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .15; an.fftSize = 1024;
    master.connect(lim); lim.connect(ac.destination); lim.connect(an);
    const rec = new AudioWorkletNode(ac, 'bw-rec', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }), z = ac.createGain(); z.gain.value = 0; lim.connect(rec); rec.connect(z); z.connect(ac.destination);
    E = { master, lim, an, rec }; E.C = [chain(0), chain(1)];
    rec.port.onmessage = e => { if (REC.on || REC.fin) { REC.l.push(e.data.l); REC.r.push(e.data.r); REC.len += e.data.l.length } };
    applyXf(); return E;
  }
  const send = (i, m) => E && E.C[i].node.port.postMessage(m);
  const sr = () => ac ? ac.sampleRate : 44100;
  function tNow(d) { if (!d.tr) return 0; let p = d.pos + (d.r ? (ac.currentTime - d.ct) * d.r * sr() : 0); return clamp(p, 0, d.tr.buf.length - 1) / sr() }

  /* ---------------- Wellenform ---------------- */
  const WAVES = new Map();
  function waveOf(id, buf) {
    if (WAVES.has(id)) return WAVES.get(id);
    const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, s = buf.sampleRate, pps = 150, hop = Math.floor(s / pps), n = Math.ceil(L.length / hop);
    const amp = new Float32Array(n), lo = new Float32Array(n), mi = new Float32Array(n), hi = new Float32Array(n);
    const a1 = Math.exp(-2 * Math.PI * 250 / s), a2 = Math.exp(-2 * Math.PI * 2500 / s); let y1 = 0, y2 = 0;
    for (let b = 0; b < n; b++) {
      let A = 0, l = 0, m = 0, h = 0; const e = Math.min(L.length, (b + 1) * hop);
      for (let j = b * hop; j < e; j++) { const x = (L[j] + R[j]) * .5; y1 = x + (y1 - x) * a1; y2 = x + (y2 - x) * a2; const ax = Math.abs(x); if (ax > A) A = ax; const vl = Math.abs(y1), vm = Math.abs(y2 - y1), vh = Math.abs(x - y2); if (vl > l) l = vl; if (vm > m) m = vm; if (vh > h) h = vh }
      amp[b] = A; lo[b] = l; mi[b] = m; hi[b] = h;
    }
    const norm = a => { let mx = 1e-6; for (const v of a) if (v > mx) mx = v; for (let i = 0; i < a.length; i++)a[i] /= mx };
    let rms = 0; for (let j = 0; j < L.length; j += 7) rms += L[j] * L[j]; rms = Math.sqrt(rms / (L.length / 7)) || .1;
    norm(amp); norm(lo); norm(mi); norm(hi);
    const w = { pps, n, amp, lo, mi, hi, rms }; WAVES.set(id, w); return w;
  }
  function gridOff(onsets, bpm, s) {
    if (!bpm || !onsets || !onsets.length) return 0; const bl = 60 / bpm * s, on = onsets.filter(x => x < 60 * s); let best = 0, bs = -1;
    for (let k = 0; k < 200; k++) { const c = k / 200 * bl; let sc = 0; for (const o of on) { let dd = ((o - c) % bl + bl) % bl; if (dd > bl / 2) dd = bl - dd; sc += Math.exp(-Math.pow(dd / (.018 * s), 2)) } if (sc > bs) { bs = sc; best = c } }
    return best / s;
  }
  let AQ = Promise.resolve();
  function analyze(id, buf, name) {
    return AQ = AQ.then(async () => {
      const old = ST.tracks[id]; if (old && old.bpm) return old;
      const r = await BW.dsp('analyze', buf); const m = ST.tracks[id] = Object.assign(old || { cues: [] }, { bpm: r.bpm, key: r.key, scale: r.scale, off: gridOff(r.onsets, r.bpm, buf.sampleRate), dur: buf.duration, name });
      saveST(); return m;
    }).catch(e => { console.error(e); return ST.tracks[id] || null });
  }

  /* ---------------- Stems ---------------- */
  const STEMC = { Gesang: '#ff5bc8', Beat: '#ffd23f', Bass: '#5b7bff', Instrumente: '#5fdc6a' };
  function stemsOf(id) {
    const S = BW.SIDX, pn = S[id] ? S[id].name : '', out = [];
    for (const k in S) if (S[k].parent === id && !S[k].virtual && !S[k].del) {
      let nm = S[k].name; if (nm.startsWith(pn) && nm.length > pn.length) nm = nm.slice(pn.length).replace(/^[\s–\-:›(]+/, '').replace(/\)$/, '') || nm;
      const lo = nm.toLowerCase(), kind = /gesang|vocal|stimme/.test(lo) ? 'Gesang' : /bass/.test(lo) ? 'Bass' : /beat|drum|schlag/.test(lo) ? 'Beat' : /instr|other|rest/.test(lo) ? 'Instrumente' : null;
      if (!kind) continue; out.push({ id: k, label: kind, ord: ['Gesang', 'Beat', 'Bass', 'Instrumente'].indexOf(kind) * 1000 + nm.length });
    }
    const seen = new Set(); return out.sort((a, b) => a.ord - b.ord).filter(x => !seen.has(x.label) && seen.add(x.label));
  }
  async function toRate(b, rate) {
    if (b.sampleRate === rate) return b;
    const oc = new OfflineAudioContext(2, Math.ceil(b.duration * rate), rate), s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start(); return oc.startRendering();
  }
  function stemGain(i, k) { const d = D[i], st = d.stems[k]; send(i, { t: 'sg', k, v: st.mute ? 0 : st.vol }) }
  function renderStems(i) {
    const d = D[i], box = q('.stems', deckEl(i));
    if (!(d.stems && d.stems.length)) { const can = d.tr && !d.stemLoading && BW.SIDX[d.tr.id] && !BW.SIDX[d.tr.id].parent; box.hidden = !can; box.innerHTML = can ? `<span class="lbl" style="flex:1;align-self:center;padding-left:4px">Keine Stems für diesen Song – trenne ihn, dann kannst du Gesang, Beat, Bass und Instrumente hier einzeln regeln.</span><button class="mkst">✂ In Stems trennen …</button>` : ''; return }
    box.hidden = false;
    box.innerHTML = d.stems.map((st, k) => `<div class="st" style="--sc:${STEMC[st.label]}"><button class="stb${st.mute ? ' off' : ''}" data-k="${k}" title="Klick: ${st.label} an/aus">${st.label}</button><input type="range" class="stv" data-k="${k}" min="0" max="1.25" step="0.01" value="${st.vol}" title="${st.label}: Lautstärke (Doppelklick = normal)"></div>`).join('') +
      `<div class="pre"><button data-p="aca" title="Nur Gesang">Acapella</button><button data-p="ins" title="Alles außer Gesang">Instrumental</button><button data-p="all" title="Alle Stems an, normal laut">Alle</button></div>`;
  }
  function stemPreset(i, p) { const d = D[i]; d.stems.forEach((st, k) => { st.vol = 1; st.mute = p === 'aca' ? st.label !== 'Gesang' : p === 'ins' ? st.label === 'Gesang' : false; stemGain(i, k) }); renderStems(i) }

  /* ---------------- Decks ---------------- */
  async function loadTrack(i, id) {
    await engine(); const d = D[i];
    if (d.playing) { toast('Deck ' + LET[i] + ' spielt gerade – erst stoppen'); return }
    const sm = await BW.ensureSample(id); if (!sm) { toast('Titel nicht gefunden'); return }
    const buf = sm.buffer; d.tr = { id, name: sm.name, buf, wave: waveOf(id, buf) }; d.m = ST.tracks[id] || null; d.loop = null; d.lin = null; d.ovKey = '';
    const chOf = b => { const L = b.getChannelData(0).slice(), R = (b.numberOfChannels > 1 ? b.getChannelData(1) : b.getChannelData(0)).slice(); return { L, R } };
    d.stems = null; d.stemLoading = true; renderStems(i); let parts = null; const so = stemsOf(id);
    if (so.length >= 2) {
      q('.ana', deckEl(i)).textContent = 'Lade Stems …'; const bufs = [];
      for (const st of so) { const x = await BW.ensureSample(st.id); if (x && Math.abs(x.buffer.duration - buf.duration) < 3) { try { bufs.push([st, await toRate(x.buffer, buf.sampleRate)]) } catch (e) { console.error(e) } } }
      q('.ana', deckEl(i)).textContent = '';
      if (bufs.length >= 2 && d.tr && d.tr.id === id) { parts = bufs.map(([, b]) => chOf(b)); d.stems = bufs.map(([st]) => ({ label: st.label, vol: 1, mute: false })) }
    }
    d.stemLoading = false; if (!d.tr || d.tr.id !== id) return;
    const S = parts || [chOf(buf)]; const tr = []; S.forEach(x => tr.push(x.L.buffer, x.R.buffer));
    E.C[i].node.port.postMessage({ t: 'load', S }, tr); d.pos = 0; d.r = 0; d.ct = ac.currentTime; renderStems(i);
    E.C[i].trim.gain.value = clamp(.16 / d.tr.wave.rms, .3, 3);
    send(i, { t: 'loop', v: null }); setRate(i, 1, true); d.sync = false;
    uiDeck(i); renderLib();
    if (!d.m || !d.m.bpm) { q('.ana', deckEl(i)).textContent = 'Analysiere BPM & Tonart …'; d.m = await analyze(id, buf, sm.name); if (d.tr && d.tr.id === id) { q('.ana', deckEl(i)).textContent = ''; afterMeta(i) } }
    else afterMeta(i);
  }
  // Welcher Schlag ist die "1"? – der mit dem meisten Bass über den ganzen Titel
  function findDownbeat(d) {
    const m = d.m, wv = d.tr.wave, bl = 60 / m.bpm, sc = [0, 0, 0, 0], dur = d.tr.buf.duration;
    for (let k = 0, t = m.off || 0; t < dur; k++, t += bl) { const b = Math.round(t * wv.pps); let e = 0; for (let j = b - 2; j <= b + 3; j++) if (j >= 0 && j < wv.n) e += wv.lo[j]; sc[k % 4] += e }
    const best = sc.indexOf(Math.max(...sc)); m.off = (m.off || 0) + best * bl; while (m.off - 4 * bl >= 0) m.off -= 4 * bl; m.db = true; saveST();
  }
  function afterMeta(i) { const d = D[i]; if (!d.m) return; if (d.m.bpm && !d.m.db) findDownbeat(d); if (!d.m.cues) d.m.cues = []; if (d.m.cue == null) d.m.cue = d.m.off || 0; if (d.pos === 0) seek(i, d.m.cue); uiDeck(i); renderLib(); setEcho(i) }
  const deckEl = i => qa('.deck', root)[i];
  const beatLen = d => d.m && d.m.bpm ? 60 / d.m.bpm : 0;
  function snap(d, t, mode) { const bl = beatLen(d); if (!ST.quant || !bl) return t; const k = (t - (d.m.off || 0)) / bl; return (d.m.off || 0) + (mode === 'floor' ? Math.floor(k + 1e-6) : Math.round(k)) * bl }
  function seek(i, t) { const d = D[i]; if (!d.tr) return; t = clamp(t, 0, d.tr.buf.duration - .01); send(i, { t: 'seek', v: t * sr() }); d.pos = t * sr(); d.ct = ac.currentTime }
  function play(i, v) {
    const d = D[i]; if (!d.tr) return; if (v === undefined) v = !d.playing;
    const o = D[1 - i];
    if (v) {
      ac.resume();
      if (ST.quant && o.playing && !o.pend && beatLen(o) && beatLen(d)) {
        // Takt-Start: auf die nächste "1" des laufenden Decks warten und selbst auf einer "1" beginnen
        const barO = 4 * beatLen(o), barD = 4 * beatLen(d), ph = (((tNow(o) - (o.m.off || 0)) / barO) % 1 + 1) % 1;
        let wait = (1 - ph) * barO / (o.rate || 1); if (wait < .06) wait += barO / (o.rate || 1);
        let t = (d.m.off || 0) + Math.round((tNow(d) - (d.m.off || 0)) / barD) * barD; if (t < 0) t += barD; seek(i, t);
        d.playing = true; d.pend = true; send(i, { t: 'play', v: true, at: ac.currentTime + wait }); uiDeck(i); return;
      }
      if (d.sync && o.playing && o.m && d.m) alignPhase(i);
    }
    d.pend = false; d.playing = v; send(i, { t: 'play', v }); uiDeck(i);
  }
  function setRate(i, r, silent) {
    const d = D[i]; d.rate = r; send(i, { t: 'rate', v: r }); const pct = (r - 1) * 100;
    if (Math.abs(pct) > d.range) d.range = Math.abs(pct) > 16 ? 50 : 16;
    const el = deckEl(i); q('.tmp', el).value = pct / d.range; q('.rng', el).textContent = '±' + d.range + '%'; q('.tv', el).textContent = (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%';
    setEcho(i); uiBpm(i);
    if (!silent) { const o = D[1 - i]; if (o.sync && o.m && d.m) syncTempo(1 - i) }
  }
  function syncTempo(i) { const d = D[i], o = D[1 - i]; let r = (o.m.bpm * o.rate) / d.m.bpm; if (r > 1.45) r /= 2; else if (r < .69) r *= 2; setRate(i, r, true) }
  function alignPhase(i) {
    const d = D[i], o = D[1 - i], bd = beatLen(d), bo = beatLen(o); if (!bd || !bo) return;
    const ph = (t, m, b) => { const x = ((t - (m.off || 0)) / b) % 1; return x < 0 ? x + 1 : x };
    let diff = ph(tNow(o), o.m, bo) - ph(tNow(d), d.m, bd); if (diff > .5) diff -= 1; if (diff < -.5) diff += 1;
    seek(i, tNow(d) + diff * bd);
  }
  function doSync(i) {
    const d = D[i], o = D[1 - i]; if (d.sync) { d.sync = false; uiDeck(i); return }
    if (!d.m || !o.m || !d.m.bpm || !o.m.bpm) { toast('Zum Synchronisieren brauchen beide Decks einen analysierten Titel'); return }
    syncTempo(i); if (o.playing && d.playing) alignPhase(i); d.sync = true; uiDeck(i);
  }
  function setEcho(i) { if (!E) return; const d = D[i], b = d.m && d.m.bpm ? 60 / (d.m.bpm * d.rate) : .5; E.C[i].echo.delayTime.setTargetAtTime(clamp(b * .75, .05, 3.9), ac.currentTime, .05); E.C[i].gate.frequency.setTargetAtTime(1 / (b / 2), ac.currentTime, .01) }
  function setFx(i) { if (!E) return; const d = D[i], C = E.C[i]; for (const k in C.sel) C.sel[k].gain.setTargetAtTime(k === d.fx ? 1 : 0, ac.currentTime, .02); C.wet.gain.setTargetAtTime(d.fxOn ? d.fxAmt * (d.fx === 'gate' ? 1 : 1) : 0, ac.currentTime, .03); C.dry.gain.setTargetAtTime(d.fxOn && d.fx === 'gate' ? 1 - d.fxAmt : 1, ac.currentTime, .03) }

  /* Cue & Hot Cues */
  let cuePrev = false;
  function cueDown(i) {
    const d = D[i]; if (!d.tr || !d.m) return; const t = tNow(d);
    if (d.playing) { play(i, false); seek(i, d.m.cue); return }
    if (Math.abs(t - d.m.cue) < .02) { cuePrev = true; play(i, true) } else { d.m.cue = snap(d, t); seek(i, d.m.cue); saveST() }
  }
  function cueUp(i) { if (cuePrev) { cuePrev = false; play(i, false); seek(i, D[i].m.cue) } }
  function hotCue(i, k, del) {
    const d = D[i]; if (!d.tr || !d.m) return;
    if (del) { d.m.cues[k] = null; saveST(); uiDeck(i); return }
    if (d.m.cues[k] == null) { d.m.cues[k] = snap(d, tNow(d)); saveST(); uiDeck(i); return }
    const o = D[1 - i]; let t = d.m.cues[k];
    if (d.playing && ST.quant && beatLen(d)) { /* auf dem nächsten Schlag weiterspielen ist zu träge – direkt springen */ }
    seek(i, t); if (!d.playing) play(i, true);
    if (d.sync && o.playing) setTimeout(() => alignPhase(i), 30);
  }
  /* Loops */
  function setLoop(i, s, e, jump) { const d = D[i]; d.loop = s == null ? null : { s, e }; send(i, { t: 'loop', v: d.loop ? { s: s * sr(), e: e * sr() } : null, jump }); uiDeck(i) }
  function autoLoop(i, beats) {
    const d = D[i]; if (!d.tr) return; const bl = beatLen(d) || .5;
    if (d.loop && d.loopB === beats) { setLoop(i, null); d.loopB = null; return }
    const s = d.loop ? d.loop.s : snap(d, tNow(d), 'floor'); d.loopB = beats; setLoop(i, s, s + beats * bl, true);
  }
  function beatJump(i, n) { const d = D[i]; if (!d.tr) return; const bl = beatLen(d) || .5, dt = n * bl; seek(i, tNow(d) + dt); if (d.loop) setLoop(i, d.loop.s + dt, d.loop.e + dt) }

  /* ---------------- Mixer ---------------- */
  let XF = .5;
  function applyXf() {
    if (!E) return; let a, b;
    if (ST.xcurve === 'hart') { a = clamp((1 - XF) * 10, 0, 1); b = clamp(XF * 10, 0, 1) } else { a = Math.cos(XF * Math.PI / 2); b = Math.sin(XF * Math.PI / 2) }
    E.C[0].xf.gain.setTargetAtTime(a, ac.currentTime, .01); E.C[1].xf.gain.setTargetAtTime(b, ac.currentTime, .01);
  }
  const eqDb = v => v <= -.97 ? -60 : v < 0 ? v * 26 : v * 6;
  function setFilter(i, v) { const C = E.C[i], t = ac.currentTime; if (v < -.02) { C.lp.frequency.setTargetAtTime(20000 * Math.pow(2, v * 10), t, .02); C.hp.frequency.setTargetAtTime(10, t, .02) } else if (v > .02) { C.hp.frequency.setTargetAtTime(20 * Math.pow(2, v * 9.5), t, .02); C.lp.frequency.setTargetAtTime(22000, t, .02) } else { C.lp.frequency.setTargetAtTime(22000, t, .02); C.hp.frequency.setTargetAtTime(10, t, .02) } }
  let autoT = null;
  function autoMix() {
    if (autoT) { cancelAnimationFrame(autoT); autoT = null; uiTop(); return }
    const to = XF < .5 ? 1 : 0, from = XF, o = to ? 1 : 0, d = D[o];
    if (!d.tr) { toast('Lade zuerst einen Titel auf Deck ' + LET[o]); return }
    if (!d.playing) { if (D[1 - o].m && d.m) { d.sync = true; syncTempo(o) } play(o, true) }
    const bl = beatLen(D[1 - o]) || .5, dur = 16 * 4 * bl / (D[1 - o].rate || 1) * 1000 / 2, t0 = performance.now();
    const step = () => { const f = clamp((performance.now() - t0) / dur, 0, 1); XF = from + (to - from) * f; q('.xfd', root).value = XF; applyXf(); if (f < 1) autoT = requestAnimationFrame(step); else { autoT = null; uiTop() } };
    autoT = requestAnimationFrame(step); uiTop();
  }

  /* ---------------- Aufnahme ---------------- */
  const REC = { on: false, l: [], r: [], len: 0, t0: 0 };
  async function recToggle() {
    await engine();
    if (!REC.on) { Object.assign(REC, { on: true, fin: false, l: [], r: [], len: 0, t0: performance.now() }); E.rec.port.postMessage({ on: true }); uiTop(); toast('Aufnahme läuft – dein Mix wird mitgeschnitten'); return }
    REC.on = false; REC.fin = true; E.rec.port.postMessage({ on: false }); uiTop(); await new Promise(r => setTimeout(r, 250)); REC.fin = false;
    if (!REC.len) { toast('Nichts aufgenommen'); return }
    const buf = new AudioBuffer({ length: REC.len, numberOfChannels: 2, sampleRate: sr() }), L = buf.getChannelData(0), R = buf.getChannelData(1); let o = 0;
    for (let k = 0; k < REC.l.length; k++) { L.set(REC.l[k], o); R.set(REC.r[k], o); o += REC.l[k].length } REC.l = []; REC.r = [];
    const name = 'DJ-Mix ' + new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }).replace(',', '').replace(/[/:]/g, '-'), base = name.replace(/[^\wäöüÄÖÜß\- ]+/g, '');
    const p = document.createElement('p'); p.textContent = 'Länge: ' + fmt(buf.duration) + '. Wie möchtest du den Mix speichern?';
    BW.modal('Mix aufgenommen ✓', p, [
      { l: 'Als MP3 speichern', primary: 1, f: async () => { toast('Kodiere MP3 …'); const m = await BW.encodeMp3(buf, () => { }); await BW.saveFile(base + '.mp3', m) } },
      { l: 'Als WAV', f: async () => { const w = BW.encodeWav(buf); await BW.saveFile(BW.dl ? base + '.zip' : base + '.wav', BW.dl ? BW.zipOne(base + '.wav', w) : w) } },
      { l: 'In die Bibliothek', f: () => { BW.newSample(buf, name); renderLib(); toast('Mix liegt jetzt in der Bibliothek') } },
      { l: 'Verwerfen' }]);
  }

  /* ---------------- Bibliothek ---------------- */
  let SORT = { k: 't', dir: -1 }; const OPEN = new Set(ST.open || []);
  // Bibliothek als Baum: Songs oben, ihre Stems (Gesang, Bass, Beat …) zum Aufklappen darunter
  function libTree() {
    const S = BW.SIDX, f = (q('.srch', root).value || '').toLowerCase(), kids = {}, tops = [];
    for (const id in S) { const s = S[id]; if (s.del) continue; if (s.parent && S[s.parent]) (kids[s.parent] = kids[s.parent] || []).push(id); else if (!s.virtual) tops.push(id) }
    for (const id in S) if (S[id].virtual && kids[id]) tops.push(id);
    const item = id => ({ id, name: S[id].name, m: ST.tracks[id] || null, t: S[id].t || 0, virt: !!S[id].virtual });
    const out = [];
    for (const id of tops) {
      const it = item(id), ch = (kids[id] || []).map(item).map(c => { const pn = it.name; if (c.name.startsWith(pn) && c.name.length > pn.length) c.name = c.name.slice(pn.length).replace(/^[\s–\-:›(]+/, '').replace(/\)$/, '') || c.name; return c }).sort((x, y) => x.name.localeCompare(y.name, 'de'));
      const selfHit = !f || it.name.toLowerCase().includes(f), kidHits = f ? ch.filter(c => c.name.toLowerCase().includes(f)) : ch;
      if (!selfHit && !kidHits.length) continue;
      it.kids = selfHit ? ch : kidHits; it.forceOpen = !!f && !selfHit; out.push(it);
    }
    const k = SORT.k, dir = SORT.dir, val = r => k === 'n' ? r.name.toLowerCase() : k === 'b' ? (r.m && r.m.bpm || 0) : k === 'k' ? cam(r.m) : k === 'd' ? (r.m && r.m.dur || 0) : r.t;
    out.sort((a, b) => { const va = val(a), vb = val(b); return (va > vb ? 1 : va < vb ? -1 : 0) * dir });
    return out;
  }
  function libRows() { const out = []; for (const r of libTree()) { if (!r.virt) out.push(r); out.push(...r.kids) } return out }
  function compatible(m) {
    if (!m || m.key == null) return false; const c = cam(m), n = parseInt(c), l = c.slice(-1);
    return D.some(d => { if (!d.tr || !d.m || d.m.key == null) return false; const c2 = cam(d.m), n2 = parseInt(c2), l2 = c2.slice(-1); return (n === n2) || (l === l2 && ((n - n2 + 12) % 12 === 1 || (n2 - n + 12) % 12 === 1)) });
  }
  function renderLib() {
    if (!root) return; const T = q('.tbl', root), tree = libTree();
    if (!tree.length) { T.innerHTML = `<div class="empty">${q('.srch', root).value ? 'Nichts gefunden.' : 'Noch keine Musik da. Klick auf <b>+ Musik laden</b> (MP3, WAV …) oder zieh Dateien hierher.<br>Alles, was du im Studio geladen oder getrennt hast, erscheint hier automatisch.'}</div>`; return }
    const ar = k => SORT.k === k ? (SORT.dir > 0 ? ' ▲' : ' ▼') : '';
    const loaded = new Set(D.filter(d => d.tr).map(d => d.tr.id));
    const cells = r => `<td>${r.m && r.m.bpm ? r.m.bpm.toFixed(1) : '—'}</td><td>${r.m && r.m.key != null ? cam(r.m) + ' <small style="color:#7c888e">' + keyName(r.m) + '</small>' + (compatible(r.m) && !loaded.has(r.id) ? '<span class="match" title="passt harmonisch"></span>' : '') : '—'}</td><td>${r.m && r.m.dur ? fmt(r.m.dur) : '—'}</td>`;
    const ldb = `<button class="ld a" data-d="0">A</button> <button class="ld b" data-d="1">B</button>`;
    let h = '';
    for (const r of tree) {
      const has = r.kids.length > 0, open = has && (OPEN.has(r.id) || r.forceOpen);
      const tg = has ? `<span class="tg" data-t="${r.id}">${open ? '▾' : '▸'}</span>` : '<span class="tg0"></span>';
      const cnt = has ? ` <small class="cnt">${r.kids.length} Spur${r.kids.length === 1 ? '' : 'en'}</small>` : '';
      if (r.virt) h += `<tr class="fold" data-t="${r.id}"><td></td><td class="nm">${tg}📁 ${esc(r.name)}${cnt}</td><td></td><td></td><td></td><td></td></tr>`;
      else h += `<tr draggable="true" data-id="${r.id}" class="${loaded.has(r.id) ? 'playing' : ''}${has ? ' par' : ''}"><td>${ldb}</td><td class="nm">${tg}${has ? '🎵 ' : ''}${esc(r.name)}${cnt}${has && stemsOf(r.id).length >= 2 ? '<span class="stbadge" title="Hat Stems – im Deck einzeln regelbar">STEMS</span>' : ''}</td>${cells(r)}<td style="color:#7c888e">${r.t ? new Date(r.t).toLocaleDateString('de-DE') : ''}</td></tr>`;
      if (open) for (const c of r.kids) h += `<tr draggable="true" data-id="${c.id}" class="kid${loaded.has(c.id) ? ' playing' : ''}"><td>${ldb}</td><td class="nm"><span class="ind">└</span>${esc(c.name)}</td>${cells(c)}<td></td></tr>`;
    }
    T.innerHTML = `<table><thead><tr><th style="width:70px">Laden</th><th data-k="n">Titel${ar('n')}</th><th data-k="b">BPM${ar('b')}</th><th data-k="k" title="Tonart (Camelot-Rad) – grüner Punkt: passt harmonisch zu einem Deck">Tonart${ar('k')}</th><th data-k="d">Länge${ar('d')}</th><th data-k="t">Neu${ar('t')}</th></tr></thead><tbody>${h}</tbody></table>`;
  }
  function toggleOpen(id) { OPEN.has(id) ? OPEN.delete(id) : OPEN.add(id); ST.open = [...OPEN]; saveST(); renderLib() }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function addFiles(files) {
    let last = null; for (const f of files) { if (!/^audio\//.test(f.type) && !/\.(wav|mp3|ogg|flac|m4a|aac|webm|aif|aiff)$/i.test(f.name)) continue; try { last = await BW.loadAudioFile(f) } catch (e) { toast('Konnte ' + f.name + ' nicht lesen') } }
    renderLib(); return last;
  }
  async function analyzeAll() {
    const rows = libRows().filter(r => !r.m || !r.m.bpm); if (!rows.length) { toast('Alle Titel sind schon analysiert'); return }
    let n = 0; for (const r of rows) { toast('Analysiere ' + (++n) + '/' + rows.length + ': ' + r.short); const sm = await BW.ensureSample(r.id); if (sm) await analyze(r.id, sm.buffer, sm.name); renderLib() }
    toast('Fertig – ' + rows.length + ' Titel analysiert');
  }

  /* ---------------- Anzeige ---------------- */
  function uiBpm(i) { const d = D[i], el = q('.bpm', deckEl(i)); el.innerHTML = (d.m && d.m.bpm ? (d.m.bpm * d.rate).toFixed(1) : '—') + `<small>${d.m && d.m.bpm && Math.abs(d.rate - 1) > .0005 ? 'Original ' + d.m.bpm.toFixed(1) : 'BPM'}</small>` }
  function uiDeck(i) {
    const d = D[i], el = deckEl(i); if (!el) return;
    q('.ttl', el).textContent = d.tr ? d.tr.name : 'Leer – zieh einen Titel aus der Liste hierher';
    q('.kn', el).innerHTML = d.m && d.m.key != null ? `<span class="key">${cam(d.m)}</span> ${keyName(d.m)}` : '';
    uiBpm(i);
    q('.play', el).classList.toggle('on', d.playing); q('.play', el).classList.toggle('pend', !!d.pend); q('.sync', el).classList.toggle('on', d.sync);
    qa('.hc', el).forEach(b => { const k = +b.dataset.k, set = d.m && d.m.cues && d.m.cues[k] != null; b.classList.toggle('set', !!set); b.style.background = set ? HC[k] : '' });
    qa('.lp', el).forEach(b => b.classList.toggle('on', !!d.loop && d.loopB === +b.dataset.b));
    q('.loff', el).classList.toggle('on', !!d.loop); q('.fxon', el).classList.toggle('on', d.fxOn);
  }
  function uiTop() {
    q('.rec', root).classList.toggle('on', REC.on); q('.qnt', root).classList.toggle('on', ST.quant);
    q('.xcv', root).textContent = 'Kurve: ' + ST.xcurve; q('.automix', root).classList.toggle('on', !!autoT);
  }
  function fit(cv, scale = dpr()) { const w = Math.round(cv.clientWidth * scale), h = Math.round(cv.clientHeight * scale); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; return true } return false }
  function drawZoom(i) {
    const cv = q('.w' + i, root), s = Math.min(1.5, dpr()); fit(cv, s); const c = cv.getContext('2d'), W = cv.width, H = cv.height, d = D[i];
    c.fillStyle = '#0b0d0e'; c.fillRect(0, 0, W, H); c.fillStyle = COL[i]; c.fillRect(0, 0, 3 * s, H);
    if (!d.tr) { c.fillStyle = '#4a555b'; c.font = 13 * s + 'px sans-serif'; c.fillText('Deck ' + LET[i] + ' – leer', 12 * s, H / 2 + 4 * s); return }
    const wv = d.tr.wave, sec = ST.zoom * (d.rate || 1), t = tNow(d), t0 = t - sec / 2, spx = sec / W, mid = H / 2, pps = wv.pps;
    if (d.loop) { c.fillStyle = 'rgba(95,220,106,.16)'; const x0 = (d.loop.s - t0) / spx, x1 = (d.loop.e - t0) / spx; c.fillRect(x0, 0, x1 - x0, H) }
    const pl = new Path2D(), pm = new Path2D(), ph = new Path2D();
    for (let x = 0; x < W; x++) {
      const ta = t0 + x * spx; let b0 = Math.floor(ta * pps), b1 = Math.max(b0 + 1, Math.floor((ta + spx) * pps)); if (b1 <= 0 || b0 >= wv.n) continue; b0 = Math.max(0, b0); b1 = Math.min(wv.n, b1);
      let a = 0, lo = 0, mi = 0, hi = 0; for (let b = b0; b < b1; b++) { if (wv.amp[b] > a) a = wv.amp[b]; if (wv.lo[b] > lo) lo = wv.lo[b]; if (wv.mi[b] > mi) mi = wv.mi[b]; if (wv.hi[b] > hi) hi = wv.hi[b] }
      const hA = a * mid * .95, hl = Math.min(hA, lo * mid * .95), hm = Math.min(hA, mi * mid * .8), hh = Math.min(hA, hi * mid * .55);
      pl.rect(x, mid - hl, 1, hl * 2); pm.rect(x, mid - hm, 1, hm * 2); ph.rect(x, mid - hh, 1, hh * 2);
    }
    c.fillStyle = i ? '#a3491b' : '#1f5fd1'; c.fill(pl); c.fillStyle = COL[i]; c.fill(pm); c.fillStyle = '#f3f6f7'; c.fill(ph);
    if (d.m && d.m.bpm) { const bl = 60 / d.m.bpm, off = d.m.off || 0; let k = Math.ceil((t0 - off) / bl); for (let tt = off + k * bl; tt < t0 + sec; tt += bl, k++) { const x = (tt - t0) / spx, bar = ((k % 4) + 4) % 4 === 0; c.fillStyle = bar ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.18)'; c.fillRect(x, 0, bar ? 2 : 1, bar ? H : H * .18); if (!bar) c.fillRect(x, H * .82, 1, H * .18) } }
    if (d.m) {
      const mark = (tt, col, lab) => { const x = (tt - t0) / spx; if (x < -20 || x > W + 20) return; c.fillStyle = col; c.fillRect(x - 1, 0, 2, H); if (lab) { c.fillRect(x, 0, 14 * s, 14 * s); c.fillStyle = '#111'; c.font = 'bold ' + 11 * s + 'px sans-serif'; c.fillText(lab, x + 3 * s, 11 * s) } };
      (d.m.cues || []).forEach((tt, k) => tt != null && mark(tt, HC[k], String(k + 1)));
      if (d.m.cue != null) { const x = (d.m.cue - t0) / spx; c.fillStyle = '#ff9d3f'; c.beginPath(); c.moveTo(x - 6 * s, H); c.lineTo(x + 6 * s, H); c.lineTo(x, H - 9 * s); c.fill() }
    }
    c.fillStyle = '#fff'; c.fillRect(W / 2 - 1, 0, 2, H);
  }
  function drawOv(i) {
    const cv = q('.ov', deckEl(i)); fit(cv); const c = cv.getContext('2d'), W = cv.width, H = cv.height, d = D[i];
    if (!d.tr) { c.fillStyle = '#0b0d0e'; c.fillRect(0, 0, W, H); return }
    const key = d.tr.id + W + 'x' + H; if (d.ovKey !== key) {
      const o = d.ovC || (d.ovC = document.createElement('canvas')); o.width = W; o.height = H; const x2 = o.getContext('2d'), wv = d.tr.wave, mid = H / 2; x2.fillStyle = '#0b0d0e'; x2.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x++) { const b0 = Math.floor(x / W * wv.n), b1 = Math.max(b0 + 1, Math.floor((x + 1) / W * wv.n)); let a = 0, lo = 0, hi = 0; for (let b = b0; b < b1; b++) { a = Math.max(a, wv.amp[b]); lo = Math.max(lo, wv.lo[b]); hi = Math.max(hi, wv.hi[b]) } x2.fillStyle = i ? '#a3491b' : '#1f5fd1'; x2.fillRect(x, mid - Math.min(a, lo) * mid, 1, Math.min(a, lo) * H); x2.fillStyle = COL[i]; x2.fillRect(x, mid - a * mid * .75, 1, a * H * .75); x2.fillStyle = '#e8eef0'; x2.fillRect(x, mid - hi * a * mid * .4, 1, hi * a * H * .4) }
      d.ovKey = key;
    }
    c.drawImage(d.ovC, 0, 0); const dur = d.tr.buf.duration, t = tNow(d), px = t / dur * W;
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 0, px, H);
    if (d.loop) { c.fillStyle = 'rgba(95,220,106,.35)'; c.fillRect(d.loop.s / dur * W, 0, Math.max(2, (d.loop.e - d.loop.s) / dur * W), H) }
    if (d.m) { (d.m.cues || []).forEach((tt, k) => { if (tt != null) { c.fillStyle = HC[k]; c.fillRect(tt / dur * W - 1, 0, 2, H) } }); if (d.m.cue != null) { c.fillStyle = '#ff9d3f'; c.fillRect(d.m.cue / dur * W - 1, H - 6, 3, 6) } }
    c.fillStyle = '#fff'; c.fillRect(px - 1, 0, 2, H);
    const rem = (dur - t) / (d.rate || 1); if (d.playing && rem < 30) { c.strokeStyle = (performance.now() / 400 | 0) % 2 ? '#ec5a52' : 'transparent'; c.lineWidth = 3; c.strokeRect(1, 1, W - 2, H - 2) }
  }
  function drawJog(i) {
    const cv = q('.jog', deckEl(i)); fit(cv); const c = cv.getContext('2d'), W = cv.width, R = W / 2, d = D[i]; c.clearRect(0, 0, W, W);
    c.fillStyle = '#0c0f10'; c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.fill();
    const t = tNow(d), dur = d.tr ? d.tr.buf.duration : 1;
    c.strokeStyle = '#262d31'; c.lineWidth = R * .07; c.beginPath(); c.arc(R, R, R * .92, 0, 7); c.stroke();
    c.strokeStyle = COL[i]; c.beginPath(); c.arc(R, R, R * .92, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (t / dur)); c.stroke();
    const g = c.createRadialGradient(R, R, R * .1, R, R, R * .8); g.addColorStop(0, '#2a3236'); g.addColorStop(1, JOG[i] ? '#38444a' : '#171c1f'); c.fillStyle = g; c.beginPath(); c.arc(R, R, R * .8, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1; for (let k = 1; k < 8; k++) { c.beginPath(); c.arc(R, R, R * (.25 + k * .07), 0, 7); c.stroke() }
    const a = t * Math.PI * 2 * (33.333 / 60) - Math.PI / 2; c.strokeStyle = '#fff'; c.lineWidth = R * .04; c.lineCap = 'round'; c.beginPath(); c.moveTo(R + Math.cos(a) * R * .3, R + Math.sin(a) * R * .3); c.lineTo(R + Math.cos(a) * R * .76, R + Math.sin(a) * R * .76); c.stroke();
    c.fillStyle = '#111'; c.beginPath(); c.arc(R, R, R * .2, 0, 7); c.fill(); c.fillStyle = COL[i]; c.font = 'bold ' + R * .2 + 'px sans-serif'; c.textAlign = 'center'; c.fillText(LET[i], R, R + R * .07); c.textAlign = 'left';
  }
  const VUP = [0, 0, 0];
  function drawVu(cv, an, k) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height; let pk = 0;
    if (an) { const a = new Float32Array(an.fftSize); an.getFloatTimeDomainData(a); for (const v of a) { const x = Math.abs(v); if (x > pk) pk = x } }
    VUP[k] = Math.max(pk, VUP[k] * .93); const db = 20 * Math.log10(VUP[k] || 1e-6), f = clamp((db + 48) / 48, 0, 1), vert = H > W, n = vert ? 16 : 10;
    c.fillStyle = '#0b0d0e'; c.fillRect(0, 0, W, H);
    for (let s = 0; s < n; s++) { const on = s / n < f, col = s >= n - 2 ? '#ec5a52' : s >= n - 5 ? '#ffd23f' : '#5fdc6a'; c.fillStyle = on ? col : '#1d2326'; if (vert) c.fillRect(1, H - (s + 1) * H / n + 1, W - 2, H / n - 2); else c.fillRect(s * W / n + 1, 1, W / n - 2, H - 2) }
  }
  const JOG = [false, false];
  let raf = 0;
  function frame() {
    if (!BWDJ.on) { raf = 0; return } raf = requestAnimationFrame(frame);
    for (let i = 0; i < 2; i++) {
      const d = D[i], el = deckEl(i); drawZoom(i); drawOv(i); drawJog(i);
      const t = tNow(d), dur = d.tr ? d.tr.buf.duration : 0; q('.el', el).textContent = fmt(t, true); q('.rm', el).textContent = '-' + fmt((dur - t) / (d.rate || 1));
      const bt = q('.bt', el), bl = beatLen(d);
      if (bl) { const k = Math.floor((t - (d.m.off || 0)) / bl + 1e-4), bi = ((k % 4) + 4) % 4; qa('i', bt).forEach((x, j) => { x.classList.toggle('on', j === bi); x.classList.toggle('one', j === 0) }); q('b', bt).textContent = k < 0 ? 'Intro' : 'Takt ' + (Math.floor(k / 4) + 1) } else { qa('i', bt).forEach(x => x.classList.remove('on')); q('b', bt).textContent = '' }
      q('.tp', el).textContent = d.pend ? 'startet auf der 1 …' : d.loop ? 'LOOP ' + (d.loopB ? (d.loopB === .5 ? '1/2' : d.loopB) + ' Schläge' : '') : (d.sync ? 'SYNC' : '');
      drawVu(q('.v' + i, root), E && E.C[i].an, i);
    }
    drawVu(q('.vum', root), E && E.an, 2);
    if (REC.on) q('.rect', root).textContent = fmt((performance.now() - REC.t0) / 1000);
  }

  /* ---------------- Bedienung ---------------- */
  function wire() {
    q('.toStudio', root).onclick = () => close();
    q('.toMenu', root).onclick = () => { close(); BW.startMenu && BW.startMenu() };
    q('.help', root).onclick = help;
    q('.qnt', root).onclick = () => { ST.quant = !ST.quant; saveST(); uiTop() };
    q('.rec', root).onclick = recToggle;
    q('.zi', root).onclick = () => { ST.zoom = Math.max(2, ST.zoom / 1.4); saveST() }; q('.zo', root).onclick = () => { ST.zoom = Math.min(40, ST.zoom * 1.4); saveST() };
    q('.xfd', root).oninput = e => { XF = +e.target.value; applyXf() }; q('.xfd', root).ondblclick = e => { XF = .5; e.target.value = .5; applyXf() };
    q('.xcv', root).onclick = () => { ST.xcurve = ST.xcurve === 'weich' ? 'hart' : 'weich'; saveST(); applyXf(); uiTop() };
    q('.automix', root).onclick = () => engine().then(autoMix);
    knob(q('.mk', root), { label: '', min: 0, max: 1.2, val: .9, def: .9, fmt: v => Math.round(v * 100) + '%', on: v => E && E.master.gain.setTargetAtTime(v, ac.currentTime, .02) });
    // Zoom-Wellen: Ziehen = verschieben (wenn gestoppt) / Rad = Zoom
    [0, 1].forEach(i => {
      const cv = q('.w' + i, root);
      cv.onwheel = e => { e.preventDefault(); ST.zoom = clamp(ST.zoom * (e.deltaY > 0 ? 1.15 : 1 / 1.15), 2, 40); saveST() };
      cv.onpointerdown = e => { const d = D[i]; if (!d.tr) return; cv.setPointerCapture(e.pointerId); const x0 = e.clientX, t0 = tNow(d), was = d.playing; if (was) send(i, { t: 'scratch', v: 0 }); let lx = e.clientX, lt = performance.now(), tm = 0;
        cv.onpointermove = ev => { const dt = (performance.now() - lt) / 1000 || .016, dx = ev.clientX - lx; lx = ev.clientX; lt = performance.now(); const v = -dx / cv.clientWidth * ST.zoom / dt; send(i, { t: 'scratch', v: clamp(v, -6, 6) }); clearTimeout(tm); tm = setTimeout(() => send(i, { t: 'scratch', v: 0 }), 40) };
        cv.onpointerup = () => { cv.onpointermove = null; clearTimeout(tm); send(i, { t: 'scratch', v: null }) } };
    });
    // Mixer-Knöpfe
    qa('.ch', root).forEach((ch, i) => {
      const P = (sel, o) => knob(q(sel, ch), o);
      P('.k-gain', { label: 'GAIN', min: -12, max: 12, val: 0, def: 0, col: COL[i], fmt: v => v.toFixed(1) + ' dB', on: v => E && E.C[i].gain.gain.setTargetAtTime(Math.pow(10, v / 20), ac.currentTime, .02) });
      [['.k-hi', 'HÖHEN', 'hi'], ['.k-mid', 'MITTEN', 'mid'], ['.k-lo', 'BASS', 'lo']].forEach(([s, l, k]) => P(s, { label: l, min: -1, max: 1, val: 0, def: 0, col: COL[i], fmt: v => v <= -.97 ? 'aus' : eqDb(v).toFixed(1) + ' dB', on: v => E && E.C[i][k].gain.setTargetAtTime(eqDb(v), ac.currentTime, .02) }));
      P('.k-flt', { label: 'FILTER', min: -1, max: 1, val: 0, def: 0, col: '#dfe6e9', fmt: v => Math.abs(v) < .02 ? 'aus' : v < 0 ? 'Tiefpass' : 'Hochpass', on: v => E && setFilter(i, v) });
      const f = q('.fader', ch); f.oninput = () => E && E.C[i].fader.gain.setTargetAtTime(Math.pow(+f.value, 1.6), ac.currentTime, .01);
    });
    // Decks
    qa('.deck', root).forEach((el, i) => {
      const d = D[i];
      q('.play', el).onclick = () => engine().then(() => play(i));
      const cue = q('.cue', el); cue.onpointerdown = e => { e.preventDefault(); engine().then(() => cueDown(i)) }; cue.onpointerup = cue.onpointerleave = () => cueUp(i);
      q('.sync', el).onclick = () => doSync(i);
      q('.brake', el).onclick = () => { if (d.playing) { send(i, { t: 'brake', v: 1.2 }) } };
      q('.spin', el).onclick = () => { if (d.tr) { send(i, { t: 'spin' }); d.playing = false; setTimeout(() => uiDeck(i), 50) } };
      qa('.hc', el).forEach(b => { b.onclick = e => hotCue(i, +b.dataset.k, e.shiftKey); b.oncontextmenu = e => { e.preventDefault(); hotCue(i, +b.dataset.k, true) } });
      qa('.lp', el).forEach(b => b.onclick = () => autoLoop(i, +b.dataset.b));
      q('.lin', el).onclick = () => { if (d.tr) { d.lin = snap(d, tNow(d)); toast('Loop-Anfang gesetzt – jetzt OUT drücken') } };
      q('.lout', el).onclick = () => { if (d.tr && d.lin != null) { const e = snap(d, tNow(d)); if (e > d.lin + .05) { d.loopB = null; setLoop(i, d.lin, e, true) } } };
      q('.lhalf', el).onclick = () => { if (d.loop) { d.loopB = d.loopB ? d.loopB / 2 : null; setLoop(i, d.loop.s, d.loop.s + (d.loop.e - d.loop.s) / 2) } };
      q('.ldbl', el).onclick = () => { if (d.loop) { d.loopB = d.loopB ? d.loopB * 2 : null; setLoop(i, d.loop.s, d.loop.s + (d.loop.e - d.loop.s) * 2) } };
      q('.loff', el).onclick = () => { d.loopB = null; setLoop(i, null) };
      qa('.bj', el).forEach(b => b.onclick = () => beatJump(i, +b.dataset.n));
      const sb = q('.stems', el);
      sb.onclick = e => { if (e.target.closest('.mkst')) { if (d.playing) play(i, false); BW.stemDialog(d.tr.id); return } const b = e.target.closest('.stb'); if (b) { const st = d.stems[+b.dataset.k]; st.mute = !st.mute; stemGain(i, +b.dataset.k); b.classList.toggle('off', st.mute); return } const p = e.target.closest('[data-p]'); if (p) stemPreset(i, p.dataset.p) };
      sb.oninput = e => { const r = e.target.closest('.stv'); if (!r) return; const k = +r.dataset.k; d.stems[k].vol = +r.value; stemGain(i, k) };
      sb.ondblclick = e => { const r = e.target.closest('.stv'); if (!r) return; const k = +r.dataset.k; r.value = 1; d.stems[k].vol = 1; stemGain(i, k) };
      q('.fxs', el).onchange = e => { d.fx = e.target.value; setFx(i) };
      knob(q('.fxk', el), { label: '', min: 0, max: 1, val: .5, def: .5, col: COL[i], fmt: v => Math.round(v * 100) + '%', on: v => { d.fxAmt = v; setFx(i) } });
      q('.fxon', el).onclick = () => engine().then(() => { d.fxOn = !d.fxOn; setFx(i); uiDeck(i) });
      const tmp = q('.tmp', el); tmp.oninput = () => { d.sync = false; setRate(i, 1 + (+tmp.value) * d.range / 100); uiDeck(i) }; tmp.ondblclick = () => setRate(i, 1);
      q('.rng', el).onclick = () => { d.range = d.range === 8 ? 16 : d.range === 16 ? 50 : 8; setRate(i, d.rate) };
      q('.t0', el).onclick = () => { d.sync = false; setRate(i, 1); uiDeck(i) };
      q('.bpm', el).onclick = () => bpmDialog(i);
      q('.ov', el).onpointerdown = e => { if (!d.tr) return; const r = e.currentTarget.getBoundingClientRect(); seek(i, (e.clientX - r.left) / r.width * d.tr.buf.duration) };
      // Jog
      const jog = q('.jog', el); let la = 0, lt = 0, tm = 0, mode = '';
      const ang = e => { const r = jog.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) };
      jog.onpointerdown = e => { if (!d.tr) return; e.preventDefault(); engine(); jog.setPointerCapture(e.pointerId); const r = jog.getBoundingClientRect(), dist = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / (r.width / 2);
        mode = dist > .8 && d.playing ? 'bend' : 'scratch'; la = ang(e); lt = performance.now(); if (mode === 'scratch') send(i, { t: 'scratch', v: 0 }); JOG[i] = true };
      jog.onpointermove = e => { if (!JOG[i]) return; const a = ang(e); let da = a - la; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; const now = performance.now(), dt = Math.max(.004, (now - lt) / 1000); la = a; lt = now;
        const rev = da / (2 * Math.PI) / dt, v = rev / (33.333 / 60);
        if (mode === 'scratch') { send(i, { t: 'scratch', v: clamp(v, -8, 8) }); clearTimeout(tm); tm = setTimeout(() => send(i, { t: 'scratch', v: 0 }), 45) } else { send(i, { t: 'bend', v: clamp(v * .06, -.25, .25) }); clearTimeout(tm); tm = setTimeout(() => send(i, { t: 'bend', v: 0 }), 80) } };
      jog.onpointerup = jog.onpointercancel = () => { if (!JOG[i]) return; JOG[i] = false; clearTimeout(tm); send(i, mode === 'scratch' ? { t: 'scratch', v: null } : { t: 'bend', v: 0 }) };
      // Ziehen & Ablegen
      el.ondragover = e => { e.preventDefault(); e.stopPropagation(); el.classList.add('drop') }; el.ondragleave = () => el.classList.remove('drop');
      el.ondrop = async e => { e.preventDefault(); e.stopPropagation(); el.classList.remove('drop'); const id = e.dataTransfer.getData('text/bw-track'); if (id) return loadTrack(i, id); if (e.dataTransfer.files.length) { const nid = await addFiles(e.dataTransfer.files); if (nid) loadTrack(i, nid) } };
    });
    // Bibliothek
    const T = q('.tbl', root);
    T.onclick = e => { const th = e.target.closest('th[data-k]'); if (th) { const k = th.dataset.k; SORT = SORT.k === k ? { k, dir: -SORT.dir } : { k, dir: k === 'n' || k === 'k' ? 1 : -1 }; renderLib(); return } const b = e.target.closest('.ld'); if (b) { loadTrack(+b.dataset.d, b.closest('tr').dataset.id); return } const tg = e.target.closest('[data-t]'); if (tg) toggleOpen(tg.dataset.t) };
    T.ondblclick = e => { const tr = e.target.closest('tr[data-id]'); if (!tr || e.target.closest('button')) return; const i = !D[0].playing ? 0 : !D[1].playing ? 1 : -1; if (i < 0) toast('Beide Decks spielen – stoppe zuerst eins'); else loadTrack(i, tr.dataset.id) };
    T.oncontextmenu = e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; e.preventDefault(); libMenu(tr.dataset.id, e.clientX, e.clientY) };
    T.ondragstart = e => { const tr = e.target.closest('tr[data-id]'); if (tr) { e.dataTransfer.setData('text/bw-track', tr.dataset.id); e.dataTransfer.effectAllowed = 'copy' } };
    const lib = q('.lib', root); lib.ondragover = e => { e.preventDefault(); e.stopPropagation() }; lib.ondrop = e => { e.preventDefault(); e.stopPropagation(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files) };
    root.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation() }); root.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation() });
    q('.srch', root).oninput = renderLib;
    q('.foldAll', root).onclick = () => { const t = libTree().filter(r => r.kids.length); if (t.some(r => !OPEN.has(r.id))) t.forEach(r => OPEN.add(r.id)); else OPEN.clear(); ST.open = [...OPEN]; saveST(); renderLib() };
    q('.anaAll', root).onclick = analyzeAll;
    q('.addf', root).onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'audio/*,.mp3,.wav,.ogg,.flac,.m4a'; inp.onchange = () => addFiles(inp.files); inp.click() };
    q('.fromStudio', root).onclick = async () => { if (!BW.hasSong()) { toast('Im Studio ist der Song noch leer (Playlist hat keine Clips)'); return } toast('Rendere den Studio-Song …'); try { const buf = await BW.renderSong(); BW.newSample(buf, BW.songName() + ' (Studio)'); renderLib(); toast('Studio-Song liegt jetzt in der Bibliothek') } catch (e) { toast('Ging nicht: ' + (e && e.message || e)) } };
  }
  function libMenu(id, x, y) {
    const S = BW.SIDX, s = S[id]; if (!s) return; const kids = Object.keys(S).filter(k => S[k].parent === id && !S[k].del), hasSt = stemsOf(id).length >= 2;
    BW.menu(x, y, [{ h: s.name.slice(0, 60) },
      { l: 'Auf Deck A laden', f: () => loadTrack(0, id) }, { l: 'Auf Deck B laden', f: () => loadTrack(1, id) }, '-',
      { l: 'Umbenennen …', f: () => BW.ask('Titel umbenennen', s.name, v => { v = v.trim(); if (!v) return; s.name = v.slice(0, 80); if (BW.SAMPLES[id]) BW.SAMPLES[id].name = s.name; BW.sidxSave(); BW.renderBrowser(); D.forEach((d, i) => { if (d.tr && d.tr.id === id) { d.tr.name = s.name; uiDeck(i) } }); renderLib() }) },
      { l: 'BPM & Tonart neu erkennen', f: async () => { delete (ST.tracks[id] || {}).bpm; const sm = await BW.ensureSample(id); if (sm) { toast('Analysiere …'); await analyze(id, sm.buffer, sm.name); renderLib(); D.forEach((d, i) => { if (d.tr && d.tr.id === id) { d.m = ST.tracks[id]; afterMeta(i) } }); toast('Fertig') } } },
      ...(!s.parent && !hasSt ? [{ l: 'In Stems trennen …', f: () => BW.stemDialog(id) }] : []), '-',
      { l: kids.length ? `Aus der Bibliothek löschen (mit ${kids.length} Spur${kids.length === 1 ? '' : 'en'})` : 'Aus der Bibliothek löschen', f: () => delTrack(id) }]);
  }
  function delTrack(id) {
    const S = BW.SIDX, s = S[id], all = [id, ...Object.keys(S).filter(k => S[k].parent === id && !S[k].del)], p = document.createElement('p');
    p.innerHTML = `<b>${esc(s.name)}</b>${all.length > 1 ? ` und ${all.length - 1} Spur${all.length === 2 ? '' : 'en'} (Stems)` : ''} aus der Bibliothek löschen?<br><small style="color:#8d999f">Verschwindet auch im Studio unter „Meine Samples“. Studio-Songs, die den Titel schon benutzen, behalten ihren Ton.</small>`;
    BW.modal('Aus der Bibliothek löschen', p, [{ l: 'Abbrechen' }, { l: 'Löschen', primary: 1, f: () => {
      for (const k of all) { S[k].del = true; delete ST.tracks[k]; OPEN.delete(k) } ST.open = [...OPEN]; saveST(); BW.sidxSave(); BW.renderBrowser(); renderLib();
      toast(all.length > 1 ? 'Gelöscht (mit Stems)' : 'Gelöscht') } }]);
  }
  function bpmDialog(i) {
    const d = D[i]; if (!d.m || !d.m.bpm) return; const box = document.createElement('div'); box.innerHTML = `<p>Erkannt: <b>${d.m.bpm.toFixed(1)} BPM</b>. Wenn das doppelt oder halb so schnell ist wie gefühlt, korrigiere es hier.</p><input type="number" step="0.1" min="40" max="250" value="${d.m.bpm}" style="font-size:18px;width:120px">`;
    const inp = box.querySelector('input'), apply = v => { v = +v; if (!(v > 30 && v < 300)) return; d.m.bpm = v; saveST(); uiDeck(i); setEcho(i); renderLib(); const o = D[1 - i]; if (o.sync) syncTempo(1 - i); if (d.sync) syncTempo(i) };
    BW.modal('BPM korrigieren – Deck ' + LET[i], box, [{ l: '÷ 2', f: () => apply(d.m.bpm / 2) }, { l: '× 2', f: () => apply(d.m.bpm * 2) }, { l: 'Takt „1“ ist hier', f: () => { const bar = 4 * 60 / d.m.bpm; d.m.off = tNow(d) % bar; d.m.db = true; saveST() } }, { l: 'Übernehmen', primary: 1, f: () => apply(inp.value) }]);
  }
  function help() {
    const b = document.createElement('div'); b.style.maxWidth = '640px';
    b.innerHTML = `<p><b>So legst du auf:</b> Zieh einen Titel aus der Bibliothek auf Deck A und einen auf Deck B (oder klick auf <b>A</b>/<b>B</b>). Beatwerk erkennt automatisch BPM und Tonart. Drück ▶ auf Deck A, dann <b>SYNC</b> auf Deck B und ▶ – beide laufen im gleichen Takt. Mit dem <b>Crossfader</b> blendest du rüber, oder klick auf <b>Überblenden ⇄</b>.</p>
<p><b>Jog-Rad:</b> innen ziehen = scratchen, Außenring beim Spielen = kurz schneller/langsamer schieben. <b>Wellen oben</b>: ziehen = scratchen, Mausrad = Zoom.</p>
<p><b>CUE:</b> im Stopp setzt es den Cue-Punkt, gedrückt halten spielt ihn an, beim Spielen springt es zurück. <b>Hot Cues 1–8:</b> leer = Punkt setzen, gesetzt = dorthin springen, Rechtsklick = löschen.</p>
<p><b>Takte:</b> Neben der Zeit siehst du Takt und Schlag (●○○○ = die „1“). Ist <b>⊞ Raster</b> an und läuft das andere Deck schon, startet ▶ automatisch genau auf der nächsten „1“ – so laufen beide Songs im gleichen Takt. Liegt die „1“ mal falsch, stell das Deck auf die richtige Stelle, klick auf die BPM-Zahl und dann auf „Takt „1“ ist hier“.</p>
<p><b>Loops:</b> 1/2 bis 16 Schläge, nochmal klicken beendet. <b>Raster</b> sorgt dafür, dass alles auf Schläge einrastet.</p>
<p><b>Mixer:</b> GAIN, HÖHEN/MITTEN/BASS (ganz links = aus), FILTER (links Tiefpass, rechts Hochpass), Kanalfader. Doppelklick auf einen Knopf setzt ihn zurück.</p>
<p><b>Stems:</b> Hast du einen Song im Studio in Stems getrennt, spielt das Deck automatisch alle Teile gleichzeitig ab. Unter der Wellenform kannst du Gesang, Beat, Bass und Instrumente einzeln an/aus schalten und lauter/leiser machen – oder per Knopf <b>Acapella</b> bzw. <b>Instrumental</b>.</p>
<p><b>Tonart:</b> Ein grüner Punkt in der Liste heißt: passt harmonisch zu einem Deck (Camelot-Rad).</p>
<p><b>Tasten:</b> Deck A: <b>Q</b> Cue · <b>W</b> Play · <b>A</b> Sync · <b>1–4</b> Hot Cues — Deck B: <b>O</b> Cue · <b>P</b> Play · <b>L</b> Sync · <b>7–0</b> Hot Cues — <b>←/→</b> Crossfader.</p>
<p style="color:#8d999f">Hinweis: Vorhören über Kopfhörer (zweiter Ausgang) und Tonhöhe beim Tempo festhalten gibt es noch nicht – das Tempo verändert die Tonhöhe wie bei einer Schallplatte.</p>`;
    BW.modal('Beatwerk DJ – Hilfe', b, [{ l: 'Alles klar', primary: 1 }]);
  }
  function keys(e) {
    if (!BWDJ.on || !q('#modal').hidden) return; const t = e.target; if (t && (t.tagName === 'INPUT' && t.type !== 'range' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase(), up = e.type === 'keyup'; let hit = true;
    if (up) { if (k === 'q') cueUp(0); else if (k === 'o') cueUp(1); return }
    if (e.repeat || e.ctrlKey || e.metaKey) return;
    if (k === 'q') engine().then(() => cueDown(0)); else if (k === 'w') engine().then(() => play(0)); else if (k === 'a') doSync(0);
    else if (k === 'o') engine().then(() => cueDown(1)); else if (k === 'p') engine().then(() => play(1)); else if (k === 'l') doSync(1);
    else if ('1234'.includes(k) && k) hotCue(0, +k - 1, e.shiftKey); else if ('7890'.includes(k) && k) hotCue(1, k === '0' ? 3 : +k - 7, e.shiftKey);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { XF = clamp(XF + (e.key === 'ArrowLeft' ? -.05 : .05), 0, 1); q('.xfd', root).value = XF; applyXf() }
    else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation() }
  }

  /* ---------------- Öffnen / Schließen ---------------- */
  async function open() {
    if (!root) { root = buildUI(); wire(); D.forEach((d, i) => uiDeck(i)); addEventListener('keydown', keys, true); addEventListener('keyup', keys, true) }
    BW.stopStudio(); root.hidden = false; BWDJ.on = true; uiTop(); renderLib();
    try { await engine() } catch (e) { console.error(e); toast('Audio konnte nicht starten: ' + (e && e.message || e)) }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function close() { D.forEach((d, i) => { if (d.playing) play(i, false) }); if (REC.on) recToggle(); if (root) root.hidden = true; BWDJ.on = false }
  const BWDJ = window.BWDJ = { on: false, open, close, refresh: () => renderLib() };
})();
