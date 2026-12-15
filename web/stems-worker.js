// Stem-Trennung im Hintergrund (Web Worker).
// KI-Modus: Meta HTDemucs (ONNX, via demucs-web, MIT) auf onnxruntime-web (WebGPU oder WASM).
// Schnell-Modus: Harmonisch/Perkussiv-Trennung (Median-Filter auf dem Spektrogramm) ohne KI.
import * as ort from './ort/ort.min.mjs';
import { DemucsProcessor } from './demucs/processor.js';
import { stft, istft } from './demucs/fft.js';

ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

let proc = null, usedGpu = false;
const post = (m, t) => self.postMessage(m, t || []);

async function gpuAvailable() {
  try { return !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) { return false; }
}

self.onmessage = async (e) => {
  const d = e.data;
  try {
    if (d.cmd === 'demucs') {
      const t0 = performance.now();
      if (!proc) {
        if (!d.model) { post({ type: 'needModel' }); return; }
        usedGpu = d.gpu !== false && await gpuAvailable();
        post({ type: 'phase', msg: 'KI-Modell wird gestartet (' + (usedGpu ? 'Grafikkarte / WebGPU' : 'Prozessor / WASM') + ') …' });
        proc = new DemucsProcessor({ ort, sessionOptions: { executionProviders: usedGpu ? ['webgpu', 'wasm'] : ['wasm'] } });
        try { await proc.loadModel(d.model); }
        catch (err) {
          if (!usedGpu) throw err;
          usedGpu = false; post({ type: 'phase', msg: 'WebGPU nicht nutzbar – nehme den Prozessor (langsamer) …' });
          proc = new DemucsProcessor({ ort, sessionOptions: { executionProviders: ['wasm'] } });
          await proc.loadModel(d.modelCopy || d.model);
        }
      }
      const total = Math.max(1, Math.ceil(d.L.length / Math.floor(343980 * 0.75)));
      post({ type: 'phase', msg: 'Trenne Spuren (' + (usedGpu ? 'Grafikkarte' : 'Prozessor') + ') …' });
      proc.onProgress = (i) => post({ type: 'prog', v: Math.min(1, i.currentSegment / total), seg: Math.min(i.currentSegment, total), total, t: (performance.now() - t0) / 1000 });
      const r = await proc.separate(d.L, d.R);
      const stems = [['drums', r.drums], ['bass', r.bass], ['vocals', r.vocals], ['other', r.other]];
      post({ type: 'done', stems: stems.map(([k, s]) => ({ k, L: s.left, R: s.right })), gpu: usedGpu },
        stems.flatMap(([, s]) => [s.left.buffer, s.right.buffer]));
    } else if (d.cmd === 'fast') {
      const out = fastSplit(d.L, d.R, d.sr);
      post({ type: 'done', stems: out }, out.flatMap(s => [s.L.buffer, s.R.buffer]));
    }
  } catch (err) {
    post({ type: 'error', msg: String((err && err.message) || err) });
  }
};

// ---------- Schnell-Modus ----------
function median(buf, n) { // Insertion-Sort, n klein
  for (let i = 1; i < n; i++) { const v = buf[i]; let j = i - 1; while (j >= 0 && buf[j] > v) { buf[j + 1] = buf[j]; j--; } buf[j + 1] = v; }
  return buf[n >> 1];
}
function fastSplit(L, R, sr) {
  const N = 2048, H = 512, B = N / 2 + 1, K = 8, len = L.length;
  const seg = sr * 20, margin = sr;                      // 20-s-Blöcke mit 1 s Rand
  const names = ['drums', 'bass', 'melody'];
  const out = names.map(k => ({ k, L: new Float32Array(len), R: new Float32Array(len) }));
  const cut = 170 / (sr / N);                             // Bin der Bass-Trennfrequenz
  const lowW = new Float32Array(B);
  for (let k = 0; k < B; k++) lowW[k] = 1 / (1 + Math.pow(k / cut, 6));
  const win = new Float32Array(2 * K + 1);
  const blocks = Math.ceil(len / seg);
  for (let bi = 0; bi < blocks; bi++) {
    const s0 = bi * seg, a = Math.max(0, s0 - margin), b = Math.min(len, s0 + seg + margin);
    const n = b - a, padded = n + 2 * N;
    const pl = new Float32Array(padded), pr = new Float32Array(padded);
    pl.set(L.subarray(a, b), N); pr.set(R.subarray(a, b), N);
    const sl = stft(pl, N, H), sR = stft(pr, N, H), F = sl.numFrames;
    const mag = new Float32Array(F * B);
    for (let i = 0; i < F * B; i++) mag[i] = Math.hypot(sl.real[i], sl.imag[i]) + Math.hypot(sR.real[i], sR.imag[i]);
    const hm = new Float32Array(F * B), pm = new Float32Array(F * B);
    for (let f = 0; f < F; f++) for (let k = 0; k < B; k++) {
      let c = 0; for (let j = -K; j <= K; j++) { const ff = f + j; if (ff >= 0 && ff < F) win[c++] = mag[ff * B + k]; }
      hm[f * B + k] = median(win, c);
      c = 0; for (let j = -K; j <= K; j++) { const kk = k + j; if (kk >= 0 && kk < B) win[c++] = mag[f * B + kk]; }
      pm[f * B + k] = median(win, c);
    }
    const masks = [new Float32Array(F * B), new Float32Array(F * B), new Float32Array(F * B)];
    for (let f = 0; f < F; f++) for (let k = 0; k < B; k++) {
      const i = f * B + k, h2 = hm[i] * hm[i], p2 = pm[i] * pm[i], mh = h2 / (h2 + p2 + 1e-12);
      masks[0][i] = 1 - mh; masks[1][i] = mh * lowW[k]; masks[2][i] = mh * (1 - lowW[k]);
    }
    for (let m = 0; m < 3; m++) {
      const rl = new Float32Array(F * B), il = new Float32Array(F * B), rr = new Float32Array(F * B), ir = new Float32Array(F * B), mk = masks[m];
      for (let i = 0; i < F * B; i++) { rl[i] = sl.real[i] * mk[i]; il[i] = sl.imag[i] * mk[i]; rr[i] = sR.real[i] * mk[i]; ir[i] = sR.imag[i] * mk[i]; }
      const yl = istft(rl, il, F, B, N, H, padded), yr = istft(rr, ir, F, B, N, H, padded);
      const w0 = s0, w1 = Math.min(len, s0 + seg);
      for (let t = w0; t < w1; t++) { out[m].L[t] = yl[t - a + N]; out[m].R[t] = yr[t - a + N]; }
    }
    post({ type: 'prog', v: (bi + 1) / blocks, seg: bi + 1, total: blocks });
  }
  return out;
}
