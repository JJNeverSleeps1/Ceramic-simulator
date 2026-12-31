import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createStudioAudio } from '../dist/audio.js';

function parameter() {
  return {
    value: 1,
    events: [],
    setTargetAtTime(value, at, time) {
      assert.ok(value >= 0 && Number.isFinite(value));
      assert.ok(time > 0 && at >= 0);
      this.events.push({ value, at, time });
    },
    get target() {
      return this.events.at(-1)?.value ?? this.value;
    },
  };
}

function recordingContext(t) {
  t.mock.method(globalThis, 'fetch', async (url) => ({
    ok: true,
    arrayBuffer: () => readFile(url),
  }));
  const played = [];
  return {
    played,
    currentTime: 0,
    state: 'suspended',
    async resume() {
      this.state = 'running';
    },
    async suspend() {
      this.state = 'suspended';
    },
    async decodeAudioData(bytes) {
      assert.ok(bytes.length > 2000);
      return bytes;
    },
    createGain() {
      return { gain: parameter(), connect() {}, disconnect() {} };
    },
    createBufferSource() {
      return {
        playbackRate: parameter(),
        connect(node) {
          this.gain = node.gain;
        },
        disconnect() {},
        start(at) {
          this.startTime = at;
          played.push(this);
        },
        stop(at) {
          this.stopTime = at;
          this.onended();
        },
      };
    },
  };
}

test('audio stays off until enabled, reuses loops and never resumes a muted impact', async (t) => {
  const context = recordingContext(t);
  const { played } = context;
  const audio = createStudioAudio(context);
  audio.update(0.1, 60, 'shape', true, 1);
  audio.collapse(1);
  assert.equal(played.length, 0);
  assert.equal(await audio.toggle(), true);
  assert.equal(played.length, 3);
  assert.ok(played.every((source) => source.loop && source.gain.value === 0));
  audio.update(0.1, 60, 'shape', true, 1);
  audio.collapse(1);
  const first = played[3];
  assert.equal(first.loop, false);
  assert.notEqual(first.buffer.length, played[0].buffer.length);
  context.currentTime = 1;
  assert.equal(await audio.toggle(), false);
  assert.equal(context.state, 'suspended');
  assert.ok(first.stopTime >= context.currentTime);
  audio.update(0.1, 60, 'shape', true, 1);
  audio.collapse(2);
  assert.ok(played.every((source) => source.gain.target === 0));
  await audio.toggle();
  assert.equal(played.length, 4);
  audio.collapse(3);
  assert.equal(played.length, 5);
  assert.ok(played[4].playbackRate.value < first.playbackRate.value);
  assert.ok(played[4].gain.value > first.gain.value);
});

test('motor follows RPM on the live clock and settles without redundant automation', async (t) => {
  const context = recordingContext(t);
  const audio = createStudioAudio(context);
  await audio.toggle();
  const [room, motor, slip] = context.played;
  context.currentTime = 2;
  audio.update(0.1, 32, 'open', false, 1);
  const initial = motor.gain.target;
  const rate = motor.playbackRate.target;
  assert.ok(initial > 0 && room.gain.target > 0 && room.gain.target < 0.54);
  assert.equal(motor.gain.events.at(-1).at, 2);
  assert.equal(slip.gain.target, 0);
  const count = motor.gain.events.length;
  audio.update(0.1, 32, 'open', false, 1);
  assert.equal(motor.gain.events.length, count);
  audio.update(0.1, 90, 'open', false, 0);
  assert.ok(motor.gain.target > initial);
  assert.ok(motor.playbackRate.target > rate);
  audio.update(0.1, 0, 'open', true, 1);
  assert.equal(motor.gain.target, 0);
  assert.equal(slip.gain.target, 0);
  assert.ok(room.gain.target > 0);
});

test('only wet contact introduces slip, with pressure response and a gentle release', async (t) => {
  const context = recordingContext(t);
  const audio = createStudioAudio(context);
  await audio.toggle();
  const slip = context.played[2];
  for (const tool of ['center', 'open', 'pull', 'shape', 'pinch', 'smooth']) {
    audio.update(0.1, 55, tool, true, 0.2);
    const light = slip.gain.target;
    const rate = slip.playbackRate.target;
    assert.ok(light > 0);
    audio.update(0.1, 55, tool, true, 1);
    assert.ok(slip.gain.target > light && slip.playbackRate.target > rate);
    const attack = slip.gain.events.at(-1).time;
    audio.update(0.1, 55, tool, false, 1);
    assert.equal(slip.gain.target, 0);
    assert.ok(slip.gain.events.at(-1).time > attack);
  }
  for (const tool of ['trim', 'carve', 'paint', 'glaze']) {
    audio.update(0.1, 55, tool, true, 1);
    assert.equal(slip.gain.target, 0);
  }
  assert.equal(context.played.length, 3);
});

test('offline scheduling uses frame durations, including muted frames, without resuming', async (t) => {
  const context = recordingContext(t);
  delete context.resume;
  delete context.suspend;
  const audio = createStudioAudio(context);
  await audio.startOffline();
  const [, motor, slip] = context.played;
  audio.update(0.25, 30, 'center', false, 0);
  audio.update(0.5, 60, 'center', true, 0.5);
  assert.equal(motor.gain.events[0].at, 0);
  assert.equal(slip.gain.events[0].at, 0.25);
  audio.collapse(1);
  assert.equal(context.played[3].startTime, 0.75);
  await audio.toggle();
  audio.update(1, 60, 'center', true, 1);
  await audio.toggle();
  audio.update(0.1, 60, 'center', true, 1);
  assert.equal(slip.gain.events.at(-1).at, 1.75);
  assert.equal(context.state, 'suspended');
});

test('maximum wheel, touch and impact gains leave headroom even if the peaks coincide', async (t) => {
  const context = recordingContext(t);
  const audio = createStudioAudio(context);
  await audio.startOffline();
  audio.update(0.1, 90, 'shape', true, 1);
  audio.collapse(4);
  // Measured true peaks in dBFS for studio, motor, slip and collapse.
  const peaks = [-14.7, -12.3, -8.9, -3.1];
  const bound = context.played.reduce(
    (sum, source, index) => sum + source.gain.target * 10 ** (peaks[index] / 20), 0,
  );
  assert.ok(bound < 0.95);
});
