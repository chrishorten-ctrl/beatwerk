// Beatwerk DSP-Worker: Auto-Tune (YIN + TD-PSOLA), Time-Stretch (WSOLA), Pitch-Shift,
// BPM-, Tonart- und Transienten-Erkennung. Läuft im Hintergrund, damit die Oberfläche flüssig bleibt.
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
  pentmaj: [0, 2, 4, 7, 9], pentmin: [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10], chrom: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
};
const post = (m, tr) => self.postMessage(m, tr || []);
const prog = v => post({ type: 'prog', v });

function mono(L, R) { if (!R || R === L) return L; const m = new Float32Array(L.length); for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) * .5; return m }
function downsample(x, f) { const n = Math.floor(x.length / f), y = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < f; k++) s += x[i * f + k]; y[i] = s / f } return y }

// ---------- YIN-Tonhöhenerkennung ----------
// liefert f0 (Hz, 0 = stimmlos) pro Hop (in Samples der Originalrate)
function yinTrack(x, sr, hop) {
  const f = Math.max(1, Math.round(sr / 11025)), d = downsample(x, f), dsr = sr / f;
  const tMin = Math.floor(dsr / 1100), tMax = Math.ceil(dsr / 65), Wn = 420, dh = Math.max(1, Math.round(hop / f));
  const n = Math.max(0, Math.floor((d.length - Wn - tMax) / dh) + 1), f0 = new Float32Array(Math.ceil(x.length / hop) + 1);
  const df = new Float32Array(tMax + 2);
  let gRms = 0; for (let i = 0; i < d.length; i += 4) gRms += d[i] * d[i]; gRms = Math.sqrt(gRms / Math.max(1, d.length / 4));
  for (let fr = 0; fr < n; fr++) {
    const o = fr * dh; let e = 0; for (let j = 0; j < Wn; j++) e += d[o + j] * d[o + j];
    const rms = Math.sqrt(e / Wn); if (rms < Math.max(.004, gRms * .08)) continue;
    let run = 0; df[0] = 1;
    for (let t = 1; t <= tMax; t++) { let s = 0; for (let j = 0; j < Wn; j++) { const v = d[o + j] - d[o + j + t]; s += v * v } run += s; df[t] = run > 0 ? s * t / run : 1 }
    let tau = -1; for (let t = tMin; t < tMax; t++) { if (df[t] < .15) { while (t + 1 < tMax && df[t + 1] < df[t]) t++; tau = t; break } }
    if (tau < 0) { let b = tMin; for (let t = tMin; t < tMax; t++) if (df[t] < df[b]) b = t; if (df[b] < .3) tau = b; else continue }
    const a = df[tau - 1], b = df[tau], c = df[tau + 1], den = a - 2 * b + c, p = den ? (a - c) / (2 * den) : 0;
    const hz = dsr / (tau + Math.max(-.5, Math.min(.5, p)));
    const idx = Math.round((o + Wn / 2) * f / hop); if (idx < f0.length) f0[idx] = hz;
    if (fr % 200 === 0) prog(.05 + .45 * fr / n);
  }
  // Lücken von einzelnen Frames füllen, Ausreißer glätten (Median aus 3)
  const g = f0.slice(); for (let i = 1; i < f0.length - 1; i++) { if (!f0[i] && f0[i - 1] && f0[i + 1]) g[i] = (f0[i - 1] + f0[i + 1]) / 2; else if (f0[i] && f0[i - 1] && f0[i + 1]) { const s = [f0[i - 1], f0[i], f0[i + 1]].sort((p, q) => p - q); g[i] = s[1] } }
  return g;
}
const hz2m = h => 69 + 12 * Math.log2(h / 440);

function nearestInScale(m, key, scale) {
  const iv = SCALES[scale] || SCALES.chrom, base = Math.floor(m) - 12; let best = m, bd = 1e9;
  for (let o = base - 1; o <= base + 26; o++) { const pc = ((o - key) % 12 + 12) % 12; if (!iv.includes(pc)) continue; const dd = Math.abs(o - m); if (dd < bd) { bd = dd; best = o } }
  return best;
}

// ---------- TD-PSOLA (zeitvariable Tonhöhenverschiebung, gleiche Länge) ----------
function psola(chs, sr, f0, ratio, hop) {
  const N = chs[0].length, at = (arr, i) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(i / hop)))];
  const UNV = Math.round(sr / 180), marks = [];
  const x = chs.length > 1 ? mono(chs[0], chs[1]) : chs[0];
  // Analysemarken: im stimmhaften Bereich auf Periodenspitzen ausgerichtet
  let t = 0, prevV = false;
  while (t < N) {
    const f = at(f0, t), v = f > 0, T = v ? Math.max(16, Math.round(sr / f)) : UNV;
    if (v && !prevV) { let b = t, bv = -1e9; for (let k = t; k < Math.min(N, t + T); k++) if (x[k] > bv) { bv = x[k]; b = k } t = b }
    marks.push({ p: t, T, v }); prevV = v; t += T;
  }
  const outs = chs.map(() => new Float32Array(N)), w = new Float32Array(N);
  let ts = 0, k = 0;
  while (ts < N) {
    while (k + 1 < marks.length && Math.abs(marks[k + 1].p - ts) <= Math.abs(marks[k].p - ts)) k++;
    const m = marks[k], L = m.T, r = m.v ? Math.max(.5, Math.min(2, at(ratio, ts))) : 1;
    for (let j = -L; j < L; j++) {
      const si = m.p + j, di = ts + j; if (si < 0 || si >= N || di < 0 || di >= N) continue;
      const wv = .5 + .5 * Math.cos(Math.PI * j / L);
      for (let c = 0; c < chs.length; c++) outs[c][di] += chs[c][si] * wv;
      w[di] += wv;
    }
    ts += Math.max(8, Math.round(m.v ? L / r : L));
    if ((ts & 0xffff) < 600) prog(.5 + .5 * ts / N);
  }
  for (let i = 0; i < N; i++) { const d = Math.max(w[i], .3); for (const o of outs) o[i] /= d }
  return outs;
}

function autotune(chs, sr, o) {
  const hop = 256, x = chs.length > 1 ? mono(chs[0], chs[1]) : chs[0], f0 = yinTrack(x, sr, hop);
  const ratio = new Float32Array(f0.length).fill(1), corr = new Float32Array(f0.length);
  const hopT = hop / sr, tau = Math.max(0, o.speed) / 1000, alpha = tau <= 0 ? 1 : 1 - Math.exp(-hopT / tau);
  let s = 0, wasV = false;
  for (let i = 0; i < f0.length; i++) {
    if (!f0[i]) { wasV = false; continue }
    const m = hz2m(f0[i]), tg = nearestInScale(m, o.key, o.scale) + (o.shift || 0), want = (tg - m) * o.strength;
    s = wasV ? s + (want - s) * alpha : want; wasV = true;
    ratio[i] = Math.pow(2, s / 12); corr[i] = m + s;
  }
  const outs = psola(chs, sr, f0, ratio, hop);
  const det = new Float32Array(f0.length); for (let i = 0; i < f0.length; i++) det[i] = f0[i] ? hz2m(f0[i]) : 0;
  return { outs, det, corr, hop };
}

// ---------- WSOLA Time-Stretch ----------
function wsola(chs, sr, alpha) {
  const N = 2048, Hs = N / 2, Ha = Hs / alpha, tol = 384, x = chs.length > 1 ? mono(chs[0], chs[1]) : chs[0];
  const len = chs[0].length, M = Math.floor(len * alpha), outs = chs.map(() => new Float32Array(M + N)), w = new Float32Array(M + N);
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
  let prev = 0; const frames = Math.ceil(M / Hs) + 1;
  for (let k = 0; k < frames; k++) {
    const nom = Math.round(k * Ha); let pos = nom;
    if (k > 0) {
      const nat = prev + Hs; let best = -1e30, bp = nom;
      const lo = Math.max(0, nom - tol), hi = Math.min(len - N, nom + tol);
      const score = p => { let s = 0; for (let j = 0; j < N; j += 8) { const a = nat + j < len ? x[nat + j] : 0; s += a * x[p + j] } return s };
      for (let p = lo; p <= hi; p += 4) { const s = score(p); if (s > best) { best = s; bp = p } }
      for (let p = Math.max(lo, bp - 3); p <= Math.min(hi, bp + 3); p++) { const s = score(p); if (s > best) { best = s; bp = p } }
      pos = hi >= lo ? bp : Math.max(0, Math.min(len - 1, nom));
    }
    const o = k * Hs;
    for (let j = 0; j < N; j++) { const si = pos + j; if (si >= len || o + j >= M + N) break; const wv = win[j]; for (let c = 0; c < chs.length; c++) outs[c][o + j] += chs[c][si] * wv; w[o + j] += wv }
    prev = pos; if (k % 64 === 0) prog(k / frames);
  }
  return outs.map(o => { const y = new Float32Array(M); for (let i = 0; i < M; i++) y[i] = o[i] / Math.max(w[i], .1); return y });
}
function resample(x, ratio, outLen) { const y = new Float32Array(outLen); for (let i = 0; i < outLen; i++) { const p = i * ratio, a = Math.floor(p), f = p - a; y[i] = (x[a] || 0) * (1 - f) + (x[a + 1] || 0) * f } return y }
function pitchShift(chs, sr, semis) {
  const r = Math.pow(2, semis / 12), st = wsola(chs, sr, r), n = chs[0].length;
  return st.map(c => resample(c, r, n));
}

// ---------- Analyse: BPM, Tonart, Transienten ----------
function analyze(chs, sr) {
  const x = chs.length > 1 ? mono(chs[0], chs[1]) : chs[0], H = 512, n = Math.floor(x.length / H);
  const env = new Float32Array(n); let prevE = 0;
  for (let i = 0; i < n; i++) { let e = 0; for (let j = 0; j < H; j++) { const v = x[i * H + j]; e += v * v } e = Math.sqrt(e / H); env[i] = Math.max(0, e - prevE); prevE = e }
  // Onsets (Transienten) für den Slicer
  const onsets = []; let mean = 0; for (const v of env) mean += v; mean /= Math.max(1, n);
  for (let i = 2; i < n - 2; i++) { let loc = 0; for (let k = Math.max(0, i - 8); k < Math.min(n, i + 8); k++) loc += env[k]; loc /= 16; if (env[i] > env[i - 1] && env[i] >= env[i + 1] && env[i] > loc * 1.6 + mean * .4 && (!onsets.length || i * H - onsets[onsets.length - 1] > sr * .06)) onsets.push(i * H) }
  // BPM per Autokorrelation des Onset-Hüllkurve
  const fps = sr / H; let bpm = 0, best = -1;
  const ac = lag => { let s = 0; for (let i = 0; i + lag < n; i++) s += env[i] * env[i + lag]; return s };
  for (let b = 70; b <= 180; b += .5) { const lag = 60 * fps / b, l0 = Math.floor(lag), f = lag - l0; let s = ac(l0) * (1 - f) + ac(l0 + 1) * f; s += .5 * (ac(Math.round(lag * 2))); if (b >= 85 && b <= 160) s *= 1.08; if (s > best) { best = s; bpm = b } }
  prog(.4);
  // Tonart per Chroma aus Tonhöhenspur + Krumhansl-Profilen
  const hop = 1024, seg = x.length > sr * 90 ? x.subarray(0, sr * 90) : x, f0 = yinTrack(seg, sr, hop), chroma = new Float32Array(12);
  for (const h of f0) if (h > 0) chroma[((Math.round(hz2m(h)) % 12) + 12) % 12]++;
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (p, k) => { let mx = 0, my = 0; for (let i = 0; i < 12; i++) { mx += chroma[i]; my += p[i] } mx /= 12; my /= 12; let a = 0, b = 0, c = 0; for (let i = 0; i < 12; i++) { const u = chroma[(i + k) % 12] - mx, v = p[i] - my; a += u * v; b += u * u; c += v * v } return a / Math.sqrt(b * c || 1) };
  let key = 0, scale = 'major', kb = -2; for (let k = 0; k < 12; k++) { const a = corr(MAJ, k), b = corr(MIN, k); if (a > kb) { kb = a; key = k; scale = 'major' } if (b > kb) { kb = b; key = k; scale = 'minor' } }
  return { bpm: Math.round(bpm * 2) / 2, key, scale, onsets, voiced: f0.some(v => v > 0) };
}

self.onmessage = e => {
  const { op, chs, sr, o } = e.data;
  try {
    if (op === 'analyze') return post({ type: 'done', res: analyze(chs, sr) });
    if (op === 'autotune') { const r = autotune(chs, sr, o); return post({ type: 'done', res: { chs: r.outs, det: r.det, corr: r.corr, hop: r.hop } }, r.outs.map(c => c.buffer)) }
    if (op === 'stretch') { const out = wsola(chs, sr, o.factor); return post({ type: 'done', res: { chs: out } }, out.map(c => c.buffer)) }
    if (op === 'pitch') { const out = pitchShift(chs, sr, o.semis); return post({ type: 'done', res: { chs: out } }, out.map(c => c.buffer)) }
    post({ type: 'error', msg: 'unbekannte Operation ' + op });
  } catch (err) { post({ type: 'error', msg: String(err && err.message || err) }) }
};
