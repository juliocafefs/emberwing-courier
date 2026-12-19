// Procedural sound: engine hum, wind, ring chimes and landing thuds.
// Everything is synthesised; the game ships no audio files.

export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    // Looping filtered noise stands in for slipstream wind.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = buffer; wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass"; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);
    wind.start();
    return true;
  }

  function tone(freq, when, dur, type = "sine", gain = 0.16) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + when); osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    update(plane, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const target = muted || !flying ? 0 : 0.018 + plane.throttle * 0.05;
      engineGain.gain.setTargetAtTime(target, t, 0.12);
      engine.frequency.setTargetAtTime(52 + plane.throttle * 74 + plane.speed * 0.08, t, 0.12);
      windGain.gain.setTargetAtTime(muted || !flying ? 0 : Math.min(0.05, plane.speed / 4200), t, 0.2);
    },
    ring(combo) { tone(660 + combo * 60, 0, 0.34); tone(990 + combo * 60, 0.09, 0.42); },
    cargo() { tone(440, 0, 0.2, "triangle", 0.18); tone(587, 0.14, 0.34, "triangle", 0.18); },
    thud(hard) { tone(hard ? 58 : 82, 0, 0.4, "sine", hard ? 0.4 : 0.24); },
    warning() { tone(880, 0, 0.14, "square", 0.05); tone(880, 0.2, 0.14, "square", 0.05); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.5, "triangle", 0.16)); },
  };
}
