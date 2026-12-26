// Focus music: soft held notes and a little sea, wind or room sound, made in the browser. Each scene has its own tone,
// and the tone also sets how loud it is. No melody and no beat, so nothing pulls the reader from the words.
// In the reader's own books the tone of the book is held, and the mood of the paragraph only makes it a little louder or softer.
// Uses: AR.settings, AR.save, AR.tone, AR.reader, AR.pageHooks, AR.root, AR.$.
// Adds: AR.music = { TONES, layer(ctx, scene) -> GainNode, state() }.
window.AR = window.AR || {};
(() => {
  // notes in Hz; bright = the highest sound let through (Hz); loud = 0..1; air = [middle Hz, loudness, seconds from swell to swell]
  const TONES = {
    seafront: { notes: [146.8, 220, 293.7, 370], bright: 900, loud: 0.8, air: [420, 0.5, 9] },     // calm, open
    memory: { notes: [123.5, 185, 220, 293.7], bright: 600, loud: 0.6, air: [300, 0.35, 13] },      // far away
    wind: { notes: [110, 164.8, 246.9], bright: 700, loud: 0.9, air: [650, 0.7, 6] },               // restless
    twilight: { notes: [98, 146.8, 220, 246.9], bright: 600, loud: 0.6, air: [260, 0.2, 11] },      // quiet, warm
    room: { notes: [146.8, 220, 329.6], bright: 500, loud: 0.4, air: [200, 0.15, 14] },             // nearly silent
    dark: { notes: [73.4, 110, 146.8, 174.6], bright: 380, loud: 0.5, air: [150, 0.3, 12] },        // low, tense
    idea: { notes: [146.8, 220, 329.6, 440], bright: 1300, loud: 0.6, air: [500, 0.08, 10] },       // clear, bright
    release: { notes: [98, 196, 246.9, 293.7, 440], bright: 1100, loud: 0.8, air: [350, 0.12, 10] },// warm, relieved
  };
  const FOR_BOOK = { calm: "seafront", warm: "release", funny: "release", adventure: "wind", mystery: "dark", sad: "twilight", serious: "room", devotional: "memory" };
  const FOR_MOOD = { calm: 1, tense: 0.85, sad: 0.85, happy: 1.1, excited: 1.15 };
  const VOLUME = 0.16;         // the whole music, quiet enough to forget
  const FADE = 5;              // seconds from one tone to the next
  const AT_BEDTIME = 0.6;
  const UNDER_VOICE = 0.15;    // while Listen is on, also between two paragraphs
  const OPEN = 8000, BELOW_VOICE = 200;   // the highest sound let through (Hz): normally, and while Listen is on, so words stay clear
  const toggle = AR.$("musicToggle"), listenBtn = AR.$("listenBtn");
  let ctx = null, master = null, clear = null, now = null;   // now = { scene, out } that plays

  function hiss(ctx) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // A slow wave that moves `param` up and down by `depth`.
  function sway(ctx, param, seconds, depth) {
    const wave = ctx.createOscillator(), size = ctx.createGain();
    wave.frequency.value = 1 / seconds;
    size.gain.value = depth;
    wave.connect(size).connect(param);
    wave.start();
    return wave;
  }

  // All the sound of one scene. out.stopAll() ends it.
  function layer(ctx, scene) {
    const tone = TONES[scene], out = ctx.createGain(), soft = ctx.createBiquadFilter(), running = [];
    soft.type = "lowpass";
    soft.frequency.value = tone.bright;
    soft.connect(out);
    tone.notes.forEach((hz, k) => {
      const level = ctx.createGain(), each = tone.loud / tone.notes.length;
      level.gain.value = each * 0.6;
      running.push(sway(ctx, level.gain, 11 + k * 4.3, each * 0.4));   // every note breathes at its own pace
      [-3, 3].forEach((cents) => {
        const note = ctx.createOscillator();
        note.type = "triangle";
        note.frequency.value = hz;
        note.detune.value = cents;
        note.connect(level);
        note.start();
        running.push(note);
      });
      level.connect(soft);
    });
    const [middle, airLoud, seconds] = tone.air;
    const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), airLevel = ctx.createGain();
    air.buffer = hiss(ctx);
    air.loop = true;
    band.type = "bandpass";
    band.frequency.value = middle;
    band.Q.value = 0.6;
    airLevel.gain.value = airLoud * tone.loud * 0.6;
    running.push(air, sway(ctx, airLevel.gain, seconds, airLoud * tone.loud * 0.4));
    air.connect(band).connect(airLevel).connect(out);
    air.start();
    out.stopAll = (at) => running.forEach((x) => x.stop(at));
    return out;
  }

  const fade = (param, to, seconds) => {
    param.cancelScheduledValues(ctx.currentTime);
    param.setValueAtTime(param.value, ctx.currentTime);
    param.linearRampToValueAtTime(to, ctx.currentTime + seconds);
  };

  function play(scene) {
    if (now && now.scene === scene) return;
    if (now) { fade(now.out.gain, 0, FADE); now.out.stopAll(ctx.currentTime + FADE + 0.1); }
    const out = layer(ctx, scene);
    out.gain.value = 0;
    out.connect(master);
    now = { scene, out };
    fade(out.gain, 1, FADE);
  }

  // Set everything to how it should be now: called when the page, the voice, bedtime or the view changes.
  let quiet = null, sleepTimer = null;
  function update() {
    const page = AR.reader.pages[AR.reader.index];
    const on = AR.settings.music && page && document.body.dataset.view === "read" && !document.hidden;
    const listening = listenBtn.getAttribute("aria-pressed") === "true";
    if (!ctx) return;
    clearTimeout(sleepTimer);
    let volume = 0;
    if (on) {
      ctx.resume();
      const tone = AR.tone.now();   // null: the story of the app, or not known yet
      play(tone ? FOR_BOOK[tone.book] : page.scene.scene);
      volume = VOLUME * (tone ? FOR_MOOD[tone.mood] : 1) * (listening ? UNDER_VOICE : 1) * (AR.root.dataset.bedtime === "on" ? AT_BEDTIME : 1);
    } else sleepTimer = setTimeout(() => ctx.suspend(), 1200);
    if (volume !== quiet) {
      const seconds = volume < quiet ? 0.4 : 2;   // out of the way quickly, back slowly
      fade(master.gain, volume, seconds);
      fade(clear.frequency, listening ? BELOW_VOICE : OPEN, seconds);
    }
    quiet = volume;
  }

  // Browsers let sound start only after a tap or a key.
  function wake() {
    if (!AR.settings.music) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0;
      clear = ctx.createBiquadFilter();
      clear.type = "lowpass";
      clear.frequency.value = OPEN;
      master.connect(clear).connect(ctx.destination);
    }
    update();
  }
  ["pointerup", "keydown"].forEach((name) => addEventListener(name, () => { if (!ctx) wake(); }));

  toggle.checked = AR.settings.music;
  toggle.addEventListener("change", () => { AR.settings.music = toggle.checked; AR.save(); if (ctx) update(); else wake(); });
  AR.pageHooks.push(update);
  new MutationObserver(update).observe(listenBtn, { attributeFilter: ["aria-pressed"] });
  document.addEventListener("visibilitychange", update);
  new MutationObserver(update).observe(document.body, { attributeFilter: ["data-view"] });
  new MutationObserver(update).observe(AR.root, { attributeFilter: ["data-bedtime"] });

  AR.music = { TONES, layer, state: () => ({ running: Boolean(ctx) && ctx.state === "running", scene: now && now.scene, volume: quiet, highest: clear && clear.frequency.value }) };
})();
