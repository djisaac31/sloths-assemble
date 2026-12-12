const surfaces = {
  dirt: [210, 1050, .13],
  moss: [130, 580, .17],
  stone: [390, 2400, .095],
  water: [270, 1900, .22],
  bramble: [320, 1600, .15],
  ridge: [260, 1450, .12]
};

export function createForestAudio() {
  let context, output, noise;
  let muted = false;

  async function unlock() {
    if (muted) return false;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return false;
    try {
      if (!context) {
        context = new Audio();
        output = context.createGain();
        output.gain.value = .45;
        output.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (context.state !== 'running') await context.resume();
      return context.state === 'running';
    } catch {
      return false;
    }
  }

  function setMuted(value) {
    muted = value;
    if (!output) return;
    output.gain.cancelScheduledValues(context.currentTime);
    output.gain.setTargetAtTime(muted ? 0 : .45, context.currentTime, .02);
  }

  function ready() {
    return !muted && context?.state === 'running';
  }

  function phase(source, duration, volume, pan, filter, delay = 0) {
    const start = context.currentTime + delay;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), start + .017);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    const stereo = context.createStereoPanner?.();
    const audible = stereo || output;
    if (stereo) {
      stereo.pan.value = pan;
      stereo.connect(output);
    }
    source.connect(filter || envelope);
    filter?.connect(envelope);
    envelope.connect(audible);
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      stereo?.disconnect();
    };
    source.start(start);
    source.stop(start + duration);
  }

  function rustle(low, high, duration, volume, pan = 0) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = .85 + Math.random() * .25;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = high;
    filter.Q.value = .77;
    filter.frequency.exponentialRampToValueAtTime(low, context.currentTime + duration);
    phase(source, duration, volume, pan, filter);
  }

  function step(terrain, intensity) {
    if (!ready()) return;
    const [low, high, duration] = surfaces[terrain] ?? surfaces.dirt;
    rustle(low, high, duration, .30 * intensity);
  }

  function sloth(pan, distance, obscured) {
    if (!ready()) return;
    const volume = (1 - distance / 12) * (obscured ? .25 : .55);
    rustle(350, 2400, .21, volume * .60, pan);
    if (obscured) return;
    const source = context.createOscillator();
    source.type = 'sine';
    const start = context.currentTime + .13;
    const pitch = 360 + Math.random() * 110;
    source.frequency.setValueAtTime(pitch, start);
    source.frequency.exponentialRampToValueAtTime(pitch * 1.27, start + .075);
    source.frequency.exponentialRampToValueAtTime(pitch * .70, start + .23);
    phase(source, .25, volume * .16, pan, null, .13);
  }

  return { unlock, ready, setMuted, step, sloth };
}
