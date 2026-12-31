const wetTools = new Set(['center', 'open', 'widen', 'pull', 'shape', 'pinch', 'smooth']);
const unit = (x) => Math.min(1, Math.max(0, x || 0));

export function createStudioAudio(context) {
  let room, motor, slip, fall, impact;
  let enabled = false;
  let offlineTime = null;
  const now = () => offlineTime ?? context?.currentTime;
  const audible = () => enabled && (offlineTime !== null || context.state === 'running');

  async function decode(name) {
    const response = await fetch(new URL('./assets/' + name + '.mp3', import.meta.url));
    if (!response.ok) throw new Error('Could not load ' + name);
    return context.decodeAudioData(await response.arrayBuffer());
  }

  // Keep the loops running through gestures so repeated touches pick up
  // different parts of the recording. They start silent to avoid a click.
  function play(buffer, at, loop = true, level = 0, rate = 1) {
    const gain = context.createGain();
    gain.gain.value = level;
    gain.connect(context.destination);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
    source.connect(gain);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (impact?.source === source) impact = null;
    };
    source.start(at);
    return { source, gain: gain.gain, level, rate };
  }

  // Schedule changes only. A wheel at steady speed needs no per-frame events.
  function fade(track, level, at, attack, release = attack) {
    if (level === track.level) return;
    track.gain.setTargetAtTime(level, at, level > track.level ? attack : release);
    track.level = level;
  }
  function tune(track, rate, at, time) {
    if (rate === track.rate) return;
    track.source.playbackRate.setTargetAtTime(rate, at, time);
    track.rate = rate;
  }

  async function toggle() {
    if (enabled) {
      enabled = false;
      const at = now();
      for (const track of [room, motor, slip]) fade(track, 0, at, 0.006);
      if (impact) {
        fade(impact, 0, at, 0.006);
        impact.source.stop(at + 0.04);
        impact = null;
      }
      if (offlineTime === null) {
        // Let the output decay before suspending the live device.
        await new Promise((resolve) => setTimeout(resolve, 45));
        await context.suspend();
      }
      return false;
    }
    if (offlineTime === null) {
      context ??= new AudioContext();
      await context.resume();
      if (context.state !== 'running') return false;
    }
    if (!room) {
      const clips = await Promise.all(['studio', 'motor', 'slip', 'collapse'].map(decode));
      const at = now();
      room = play(clips[0], at);
      motor = play(clips[1], at);
      slip = play(clips[2], at);
      fall = clips[3];
    }
    fade(room, 0.28, now(), 0.12);
    enabled = true;
    return true;
  }

  // OfflineAudioContext stays at time zero until startRendering(). Queue a
  // frame at its start time, then advance by dt, even through muted frames.
  async function startOffline() {
    if (!context) throw new Error('Pass an OfflineAudioContext to createStudioAudio');
    offlineTime ??= context.currentTime;
    return enabled || toggle();
  }

  function update(dt, rpm, tool, active, intensity) {
    const at = now();
    if (offlineTime !== null && Number.isFinite(dt)) offlineTime += Math.max(0, dt);
    if (!audible()) return;

    const speed = unit(rpm / 90);
    const turning = unit(rpm / 12);
    const pressure = unit(intensity);
    const wet = active && wetTools.has(tool);
    // Motor recording is at 32 rpm. Keep the pitch range narrow as the
    // wheel coasts down, fading the last few revolutions into room tone.
    tune(motor, 0.84 + 0.45 * speed, at, 0.075);
    fade(motor, turning * (0.17 + 0.17 * Math.sqrt(speed)), at, 0.055, 0.095);
    if (wet) tune(slip, 0.69 + 0.33 * speed + 0.08 * pressure, at, 0.04);
    fade(slip, wet ? turning * (0.14 + 0.39 * pressure) : 0, at, 0.024, 0.06);
  }

  function collapse(height) {
    if (!audible()) return;
    const at = now();
    impact?.source.stop(at);
    const high = unit((height - 1) / 2.5);
    impact = play(fall, at, false, 0.76 + 0.11 * high, 1.06 - 0.11 * high);
  }

  return { toggle, startOffline, update, collapse };
}
