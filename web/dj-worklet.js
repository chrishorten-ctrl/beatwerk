// Beatwerk DJ – Audio-Worklets
// "bw-deck": spielt einen Titel mit beliebiger Geschwindigkeit ab (auch rückwärts fürs Scratchen),
//            mit Loop, Bremse (Brake) und Rückwärts-Dreher (Backspin). Meldet regelmäßig die Position.
// "bw-rec":  nimmt den Master-Ausgang auf und schickt die Daten blockweise an die Seite.
class BwDeck extends AudioWorkletProcessor {
  constructor() {
    super();
    this.S = null; this.g = []; this.gt = []; this.n = 0; this.pos = 0;
    this.rate = 1; this.playing = false; this.cur = 0;
    this.loop = null; this.scr = null; this.bend = 0;
    this.fx = null; this.fxT = 0; // brake / spin
    this.cnt = 0;
    this.port.onmessage = e => this.msg(e.data);
  }
  msg(m) {
    switch (m.t) {
      case 'load': this.S = m.S || [{ L: m.L, R: m.R || m.L }]; this.n = this.S[0].L.length; this.g = this.S.map(() => 1); this.gt = this.S.map(() => 1); this.pos = 0; this.playing = false; this.loop = null; this.cur = 0; this.fx = null; break;
      case 'sg': if (m.k < this.gt.length) this.gt[m.k] = m.v; break;
      case 'play': if (m.v && m.at) { this.startAt = m.at; this.fx = null; break } this.startAt = 0; this.playing = m.v; if (m.v) this.fx = null; break;
      case 'rate': this.rate = m.v; break;
      case 'seek': this.pos = Math.max(0, Math.min(this.n - 1, m.v)); break;
      case 'loop': this.loop = m.v; if (m.v && m.jump && (this.pos >= m.v.e || this.pos < m.v.s)) this.pos = m.v.s; break;
      case 'scratch': this.scr = m.v; break;
      case 'bend': this.bend = m.v; break;
      case 'brake': if (this.playing) { this.fx = 'brake'; this.fxT = m.v || 1; this.fxV = 1; } break;
      case 'spin': this.fx = 'spin'; this.fxV = -3.2; this.playing = true; break;
    }
  }
  process(_, outs) {
    const o = outs[0], l = o[0], r = o[1] || o[0], N = l.length;
    if (!this.S) return true;
    const S = this.S, K = S.length, g = this.g, gt = this.gt, n = this.n, sr = sampleRate;
    for (let i = 0; i < N; i++) {
      if (this.startAt && currentTime + i / sr >= this.startAt) { this.startAt = 0; this.playing = true; this.cur = this.rate; this.port.postMessage({ t: 'started' }) }
      let target;
      if (this.scr != null) target = this.scr;
      else if (this.fx === 'brake') { this.fxV -= 1 / (this.fxT * sr); if (this.fxV <= 0) { this.fx = null; this.playing = false; this.port.postMessage({ t: 'stopped' }); target = 0 } else target = this.rate * this.fxV }
      else if (this.fx === 'spin') { this.fxV += 3.2 / (1.1 * sr); if (this.fxV >= 0) { this.fx = null; this.playing = false; this.port.postMessage({ t: 'stopped' }); target = 0 } else target = this.fxV }
      else target = this.playing ? this.rate * (1 + this.bend) : 0;
      // Plattenteller-Trägheit: beim Scratchen weich, sonst fast sofort
      this.cur += (target - this.cur) * (this.scr != null ? 0.004 : (this.fx ? 1 : 0.02));
      if (Math.abs(this.cur) < 1e-5 && target === 0) this.cur = 0;
      const p = this.pos;
      if (p >= 0 && p < n - 1 && this.cur !== 0) {
        const k = p | 0, f = p - k; let sl = 0, sr2 = 0;
        for (let j = 0; j < K; j++) { const gj = g[j] += (gt[j] - g[j]) * .002; if (gj < 1e-4 && gt[j] === 0) continue; const L = S[j].L, R = S[j].R; if (k + 1 >= L.length) continue; sl += (L[k] + (L[k + 1] - L[k]) * f) * gj; sr2 += (R[k] + (R[k + 1] - R[k]) * f) * gj }
        l[i] = sl; r[i] = sr2;
      } else { l[i] = 0; r[i] = 0; for (let j = 0; j < K; j++) g[j] += (gt[j] - g[j]) * .002 }
      this.pos += this.cur;
      if (this.loop && this.cur > 0 && this.pos >= this.loop.e) this.pos -= (this.loop.e - this.loop.s);
      if (this.pos < 0) this.pos = 0;
      if (this.pos >= n - 1) { this.pos = n - 1; if (this.playing && this.scr == null) { this.playing = false; this.port.postMessage({ t: 'end' }) } }
    }
    if (++this.cnt % 4 === 0) this.port.postMessage({ t: 'pos', p: this.pos, r: this.cur, ct: currentTime });
    return true;
  }
}
registerProcessor('bw-deck', BwDeck);

class BwRec extends AudioWorkletProcessor {
  constructor() { super(); this.on = false; this.bl = []; this.br = []; this.len = 0; this.port.onmessage = e => { this.on = e.data.on; if (!this.on) this.flush() } }
  flush() { if (!this.len) return; const l = new Float32Array(this.len), r = new Float32Array(this.len); let o = 0; for (let i = 0; i < this.bl.length; i++) { l.set(this.bl[i], o); r.set(this.br[i], o); o += this.bl[i].length } this.bl = []; this.br = []; this.len = 0; this.port.postMessage({ l, r }, [l.buffer, r.buffer]) }
  process(ins, outs) {
    const i = ins[0];
    if (this.on && i && i[0]) { this.bl.push(i[0].slice()); this.br.push((i[1] || i[0]).slice()); this.len += i[0].length; if (this.len >= sampleRate / 2) this.flush() }
    return true;
  }
}
registerProcessor('bw-rec', BwRec);
