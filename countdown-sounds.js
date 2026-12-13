/* Race-start cue, adapted to one-second intervals from the CC0 reference
   https://mildlyuseless.com/res/game-countdown-beep */
(() => {
  function cue(rate, go = false) {
    const duration = go ? 1.39 : .15;
    // End the sustained tone on a zero crossing, with no release or click.
    const frequency = go ? Math.round(2 * 1046.5 * duration) / (2 * duration) : 523.25;
    const samples = new Float32Array(Math.round(rate * duration));
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const phase = 2 * Math.PI * frequency * t;
      const envelope = Math.min(1, t / .004, go ? 1 : (duration - t) / .025);
      samples[i] = (go ? .066 : .105) * envelope * (Math.sin(phase) + .085 * Math.sin(3 * phase));
    }
    return samples;
  }
  if (typeof module !== 'undefined') module.exports = {cue};
  if (typeof window === 'undefined' || !window.AudioContext) return;
  let deadline = null, context = null;

  function stop() {
    if (context) context.close();
    context = null;
  }

  function schedule() {
    if (document.hidden || context || deadline === null || deadline < Date.now() - 150) return;
    try {
      context = new AudioContext();
    } catch {
      // A device without an available audio output must still count down.
      return;
    }
    const audio = context;
    const buffer = go => {
      const samples = cue(audio.sampleRate, go);
      const result = audio.createBuffer(1, samples.length, audio.sampleRate);
      result.copyToChannel(samples, 0);
      return result;
    };
    // Schedule on the audio clock, independent of frame rate. A late unlock
    // or resumed tab must never play a backlog of missed ticks.
    audio.resume().then(() => {
      if (context !== audio || document.hidden) return;
      const tick = buffer(false), start = buffer(true);
      const now = audio.currentTime;
      const zero = now + (deadline - Date.now()) / 1000;
      for (let i = 10; i >= 0; i--) {
        if (zero - i < now - .15) continue;
        const source = audio.createBufferSource();
        source.buffer = i ? tick : start;
        source.connect(audio.destination);
        source.start(Math.max(now, zero - i));
      }
    }).catch(() => { if (context === audio) stop(); });
  }

  function sync(target) {
    if (deadline === target) return;
    stop();
    deadline = target;
    schedule();
  }
  function unlock() {
    if (context?.state === 'suspended') context.resume().catch(stop);
  }
  document.addEventListener('click', unlock);
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : schedule());
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', schedule);
  window.countdownSounds = {sync};
})();
