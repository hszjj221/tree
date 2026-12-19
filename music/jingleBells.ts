// Jingle Bells, James Lord Pierpont. The refrain comes first, then the verse.
export const SONG_TITLE = '铃儿响叮当';
const beatsPerMinute = 100;
const eighth = 60 / beatsPerMinute / 2;
export const PHRASE_SECONDS = 4 * eighth;

// Bass and three notes of a broken chord, in MIDI pitches.
const C = [48, 55, 60, 64], Am7 = [45, 52, 55, 60], COnE = [52, 55, 60, 64];
const C7 = [48, 55, 58, 64], F = [41, 53, 57, 60], Dm7 = [50, 57, 60, 65], G7 = [43, 53, 59, 62];

// Each line spans two beats. Zero lets a note ring. A pair shares one eighth.
type Note = number | [number, number];
type Phrase = [number[], Note, Note, Note, Note];
const refrain: Phrase[] = [
  [C,    76, 76, 76, 0],
  [Am7,  76, 76, 76, 0],
  [COnE, 76, 79, 72, 74],
  [C,    76, 0, 0, 0],
  [F,    77, 77, 77, [0, 77]],
  [COnE, 77, 76, 76, [76, 76]],
];
const score: Phrase[] = [
  ...refrain,
  [Dm7,  76, 74, 74, 76],
  [G7,   74, 0, 79, 0],
  ...refrain,
  [G7,   79, 79, 77, 74],
  [C,    72, 0, 0, 0],

  [C,    67, 76, 74, 72],
  [C,    67, 0, 0, 67],
  [C7,   67, 76, 74, 72],
  [F,    69, 0, 0, 69],
  [Dm7,  69, 77, 76, 74],
  [G7,   71, 0, 0, 0],
  [G7,   79, 79, 77, 74],
  [C,    76, 0, 0, 0],
  [C,    67, 76, 74, 72],
  [Am7,  67, 0, 0, 67],
  [C7,   67, 76, 74, 72],
  [F,    69, 0, 0, 69],
  [Dm7,  69, 77, 76, 74],
  [G7,   79, 79, 79, 79],
  [G7,   81, 79, 77, 74],
  [C,    72, 0, 0, 0],
];

// Synthesize three reusable samples on the first tap.
function sample(ctx: BaseAudioContext, seconds: number, value: (t: number) => number) {
  const buffer = ctx.createBuffer(1, Math.ceil(seconds * 24000), 24000);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / buffer.sampleRate;
    data[i] = value(t) * Math.min(1, (seconds - t) * 50);
  }
  return buffer;
}

// A short stereo room response lets the last note of each phrase trail off.
function addRoom(ctx: BaseAudioContext, output: AudioNode) {
  const mix = ctx.createGain();
  mix.connect(output);
  const room = ctx.createConvolver();
  const response = ctx.createBuffer(2, Math.round(ctx.sampleRate * 1.3), ctx.sampleRate);
  const level = 0.006 * Math.sqrt(48000 / ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = response.getChannelData(channel);
    for (let i = Math.round(ctx.sampleRate * 0.021); i < data.length; i++) {
      data[i] = (2 * Math.random() - 1) * level * Math.exp(-4.8 * i / ctx.sampleRate);
    }
  }
  room.normalize = false;
  room.buffer = response;
  mix.connect(room).connect(output);
  return mix;
}

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export function createJingleBells(ctx: BaseAudioContext, output: AudioNode) {
  const mix = addRoom(ctx, output);
  const leadHz = frequency(76), keysHz = frequency(57);
  // The upper partials of the music-box tines fade faster than the fundamental.
  const chime = sample(ctx, 2.6, t => {
    const p = t * 2 * Math.PI * leadHz;
    return Math.min(1, t / 0.004) * (
      Math.sin(p) * Math.exp(-t * 3.2) +
      0.29 * Math.sin(p * 2.003) * Math.exp(-t * 5.6) +
      0.13 * Math.sin(p * 3.011) * Math.exp(-t * 9) +
      0.09 * Math.sin(p * 5.43) * Math.exp(-t * 20)
    );
  });
  const keys = sample(ctx, 3.1, t => {
    const p = t * 2 * Math.PI * keysHz;
    return Math.min(1, t / 0.015) * (
      Math.sin(p) * Math.exp(-t * 2.7) +
      0.37 * Math.sin(2 * p) * Math.exp(-t * 4.6) +
      0.14 * Math.sin(3 * p) * Math.exp(-t * 7.8)
    );
  });
  // A sleigh bell rattles twice, with several slightly different resonances.
  const bells = sample(ctx, 0.28, t => {
    const p = 2 * Math.PI * t;
    const ring = Math.sin(2760 * p) + Math.sin(3427 * p) + Math.sin(4839 * p) + Math.sin(5913 * p)
      + 0.7 * Math.sin(3476 * p) + 0.55 * Math.sin(5542 * p);
    const shake = Math.exp(-t * 40) + 0.66 * Math.exp(-Math.abs(t - 0.033) * 72);
    return Math.min(1, t / 0.002) * ring * shake;
  });

  function play(sound: AudioBuffer, speed: number, at: number, volume: number) {
    const source = ctx.createBufferSource();
    source.buffer = sound;
    source.playbackRate.value = speed;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(mix);
    source.start(at);
  }

  return (index: number, start: number) => {
    const [chord, ...notes] = score[index % score.length];
    const lead = (pitch: number, at: number, strength: number) => {
      if (!pitch) return;
      play(chime, frequency(pitch) / leadHz, at, strength);
    };
    notes.forEach((note, i) => {
      const at = start + i * eighth + (i % 2 ? 0.008 : 0);
      if (typeof note === 'number') lead(note, at, [0.72, 0.57, 0.67, 0.55][i]);
      else {
        lead(note[0], at, 0.54);
        lead(note[1], at + eighth / 2, 0.43);
      }
    });
    const [bass, low, middle, high] = chord;
    const arpeggio = index % 2 ? [bass, middle, high, low] : [bass, low, middle, high];
    arpeggio.forEach((pitch, i) => {
      play(keys, frequency(pitch) / keysHz, start + i * eighth + 0.01, [0.44, 0.19, 0.24, 0.16][i]);
    });
    play(bells, 0.96, start, 0.019);
    if (index % 8 !== 7) play(bells, 1.04, start + 2 * eighth, 0.028);
  };
}
