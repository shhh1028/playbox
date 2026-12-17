(() => {
  'use strict';

  const hz = note => 440 * 2 ** ((note - 69) / 12);
  // Eight bars. Each row holds the bass, two sustained notes and a celesta phrase.
  const score = [
    [38, 53, 60, [74, 0, 81, 0, 0, 79, 0, 77]],
    [34, 53, 62, [0, 72, 0, 0, 77, 0, 0, 0]],
    [41, 57, 60, [69, 0, 72, 0, 0, 76, 77, 0]],
    [36, 55, 62, [79, 0, 0, 0, 72, 0, 0, 0]],
    [38, 53, 60, [74, 0, 81, 0, 0, 84, 0, 81]],
    [34, 53, 62, [0, 77, 0, 0, 74, 0, 72, 0]],
    [31, 53, 58, [70, 0, 74, 0, 0, 77, 0, 79]],
    [33, 52, 62, [76, 0, 0, 0, 69, 0, 0, 0]],
  ];
  // Keep the same eight-bar clock as the ambient score. A boss can enter
  // or fall between beats without resetting the pulse or starting a new loop.
  const siege = [
    [38, 53, 57, [74, 0, 0, 69, 0, 0, 72, 74]],
    [36, 52, 55, [76, 0, 0, 72, 0, 67, 0, 0]],
    [34, 50, 53, [70, 0, 0, 65, 0, 0, 69, 70]],
    [33, 52, 61, [69, 0, 0, 0, 73, 0, 76, 0]],
    [31, 50, 58, [79, 0, 0, 74, 0, 0, 77, 79]],
    [41, 50, 57, [81, 0, 77, 0, 0, 74, 0, 0]],
    [34, 53, 62, [77, 0, 0, 74, 0, 70, 0, 0]],
    [33, 52, 61, [76, 0, 73, 0, 69, 0, 0, 73]],
  ];
  const bossEighth = [0, .264, .236, .208];
  // Space repeated sounds out in wall time, including during accelerated waves.
  const gaps = {
    click: .05, select: .07, arrow: .118, fire: .21, ice: .22, bolt: .19,
    hit: .12, kill: .14, leak: .25, error: .25, boss: 1,
    combo: 1.2, shatter: .32, phase: .5, rush: .5, perk: .36, bossFall: 1.4,
  };

  class Soundscape {
    constructor() {
      this.enabled = true;
      this.battle = false;
      this.intensity = 0;
      this.paused = false;
      this.last = Object.create(null);
      this.lastTier = Object.create(null);
      this.step = 0;
    }

    unlock() {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio || !this.enabled) return;
      if (!this.ctx) {
        try {
          this.ctx = new Audio();
        } catch {
          return;
        }
        this.connect();
        document.addEventListener('visibilitychange', () => this.sync());
        this.sync();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    }

    connect() {
      const ctx = this.ctx;
      const bus = (dest, level) => {
        const gain = ctx.createGain();
        gain.gain.value = level;
        gain.connect(dest);
        return gain;
      };
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.ratio.value = 5;
      limiter.knee.value = 12;
      limiter.connect(ctx.destination);
      this.master = bus(limiter, 0);
      this.fx = bus(this.master, .66);
      this.music = bus(this.master, 0);

      // Share the stereo buses between projectiles, including quick paired shots.
      this.sides = [-1, 1].map(side => {
        if (!ctx.createStereoPanner) return this.fx;
        const panner = ctx.createStereoPanner();
        panner.pan.value = .56 * side;
        panner.connect(this.fx);
        return panner;
      });

      // A pair of dark echoes gives the bell notes space. Impact sounds stay dry.
      for (const side of [-1, 1]) {
        const delay = ctx.createDelay();
        delay.delayTime.value = side < 0 ? .375 : .55;
        const lowpass = ctx.createBiquadFilter();
        lowpass.frequency.value = 1800;
        this.music.connect(delay);
        delay.connect(lowpass);
        const wet = bus(delay, .18);
        lowpass.connect(wet);
        if (ctx.createStereoPanner) {
          const stereo = ctx.createStereoPanner();
          stereo.pan.value = side * .83;
          wet.connect(stereo);
          stereo.connect(this.master);
        } else {
          wet.connect(this.master);
        }
      }

      const wave = coefficients => ctx.createPeriodicWave(
        new Float32Array(coefficients.length), new Float32Array(coefficients)
      );
      this.pad = wave([0, 1, .24, .12, .04]);
      this.bell = wave([0, 1, .18, .025, .13, 0, .045, 0, .024]);
      this.horn = wave([0, .72, 1, .45, .21, .14, .08, .025]);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
    }

    setEnabled(value) {
      this.enabled = !!value;
      if (this.enabled) this.unlock();
      this.sync();
    }

    setBattle(value) {
      this.battle = !!value;
      if (!this.battle) this.setIntensity(0);
    }

    setIntensity(value) {
      this.intensity = Math.min(3, Math.max(0, Math.trunc(value) || 0));
    }

    setPaused(value) {
      this.paused = !!value;
      if (this.music) this.music.gain.setTargetAtTime(this.paused ? .12 : .52, this.ctx.currentTime, .12);
    }

    sync() {
      if (!this.ctx) return;
      const live = this.enabled && !document.hidden;
      this.master.gain.setTargetAtTime(live ? .84 : 0, this.ctx.currentTime, .012);
      if (live && !this.timer) {
        this.setPaused(this.paused);
        this.next = this.ctx.currentTime + .06;
        this.timer = setInterval(() => this.schedule(), 75);
        this.schedule();
      } else if (!live) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }

    envelope(t, length, volume, attack, dest) {
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + attack);
      gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      gain.connect(dest);
      return gain;
    }

    tone(t, freq, length, volume, end = freq, wave = 'sine', attack = .004, dest = this.fx) {
      const osc = this.ctx.createOscillator();
      if (typeof wave === 'string') osc.type = wave;
      else osc.setPeriodicWave(wave);
      osc.frequency.setValueAtTime(freq, t);
      if (freq !== end) osc.frequency.exponentialRampToValueAtTime(end, t + length);
      osc.connect(this.envelope(t, length, volume, attack, dest));
      osc.start(t);
      osc.stop(t + length);
    }

    rush(t, from, to, length, volume, attack = .004, dest = this.fx) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + length);
      noise.connect(filter);
      filter.connect(this.envelope(t, length, volume, attack, dest));
      noise.start(t, Math.random() * (1 - length), length);
    }

    schedule() {
      const now = this.ctx.currentTime;
      if (this.next < now) this.next = now;
      while (this.next < now + .16) {
        const t = this.next;
        const active = this.battle && !this.paused;
        const stage = active ? this.intensity : 0;
        const eighth = bossEighth[stage] || (active ? .28 : .37);
        const [bass, low, high, phrase] = (stage ? siege : score)[Math.floor(this.step / 8)];
        const beat = this.step % 8;
        if (!beat) {
          for (const note of [bass, low, high]) {
            const freq = hz(note);
            this.tone(t, freq, eighth * 12, note === bass ? .095 : .054,
              freq * 1.002, this.pad, eighth * 2, this.music);
          }
        }
        if (stage && phrase[beat]) {
          const freq = hz(phrase[beat] - 12);
          this.tone(t, freq * .99, eighth * 4, beat ? .06 : .085, freq, this.horn, .046, this.music);
          if (!beat) this.tone(t, freq * 2, .87, .036, freq * 2, this.bell, .012, this.music);
        } else if (phrase[beat]) {
          const freq = hz(phrase[beat]);
          this.tone(t, freq, 1.75, beat ? .042 : .06, freq, this.bell, .012, this.music);
          this.tone(t, freq * 2.008, .43, .011, freq * 2, 'sine', .004, this.music);
        }
        if (active) {
          if (beat % 2 === 0 || beat === 3) {
            const freq = hz(bass + (beat === 3 || beat === 6 ? 7 : 0));
            this.tone(t, freq * 1.05, .52, .085, freq, this.pad, .014, this.music);
          }
          if (!beat || beat === 4) this.tone(t, 130, .26, .13, 41, 'sine', .002, this.music);
          else if (beat % 2) this.rush(t, 4800, 2400, .09, .028, .008, this.music);
          if (stage) {
            // A second drum answers the downbeat. The faster phases fill the
            // gaps in the melody rather than doubling every note in the mix.
            if (beat === 1 || beat === 6 || (stage === 3 && beat === 7)) {
              this.tone(t, 162, .28, .089, 68, 'triangle', .003, this.music);
            }
            if (stage >= 2 && !phrase[beat]) {
              const freq = hz(beat % 2 ? high : low);
              this.tone(t, freq, eighth * 1.8, .05, freq, this.horn, .012, this.music);
            }
            if (stage === 3 && (beat === 3 || beat === 7)) {
              this.rush(t + eighth / 2, 2100, 610, .12, .061, .01, this.music);
            }
          }
        }
        this.step = (this.step + 1) % (score.length * 8);
        this.next += eighth;
      }
    }

    play(name, level = 1) {
      if (!this.enabled || !this.ctx || document.hidden) return;
      const t = this.ctx.currentTime;
      // A higher-tier attack may cut through a simultaneous lower-tier volley.
      // The longer limits keep overlapping echoes bounded at triple speed.
      const gap = (gaps[name] ?? .04) * (level === 3 ? 1.4 : 1);
      if (t - this.last[name] < gap && level <= this.lastTier[name]) return;
      this.last[name] = t;
      this.lastTier[name] = level;
      const [left, right] = this.sides;
      const chime = (notes, space = .08, length = .58, volume = .1, spread = false) => {
        notes.forEach((n, i) => this.tone(t + space * i, hz(n), length, volume, hz(n), this.bell,
          .004, spread ? this.sides[i % 2] : this.fx));
      };
      const pitch = .94 + .12 * Math.random();
      switch (name) {
        case 'click': this.tone(t, 690, .085, .083, 490); break;
        case 'select': chime([74, 81], .043, .28, .074); break;
        case 'build':
          this.tone(t, 205, .24, .22, 62, 'triangle');
          this.rush(t, 1100, 260, .21, .21);
          chime([62, 69, 74]);
          break;
        case 'upgrade':
          this.rush(t, 320, 3300, .61, .16, .18);
          if (level === 3) {
            chime([62, 69, 74, 77, 81, 86], .072, 1.06, .1, true);
            this.tone(t + .35, 112, .74, .16, 55, 'triangle');
            for (const n of [62, 69, 76]) this.tone(t + .35, hz(n), 1.8, .068, hz(n), this.pad, .12);
          } else chime([62, 69, 74, 81], .07, .83, .1, true);
          break;
        case 'sell': chime([88, 81, 76], .06, .39, .085); break;
        case 'start':
          this.rush(t, 390, 2100, .66, .11, .18);
          chime([50, 57, 62, 69], .105, .9, .14);
          break;
        case 'rush':
          this.rush(t, 420, 2500, .29, .135, .075, left);
          this.tone(t, hz(50), .38, .14, hz(57), this.horn, .023);
          chime([69, 74, 81], .065, .53, .088, true);
          break;
        case 'perk':
          this.rush(t, 820, 4200, .54, .107, .14);
          chime([65, 72, 77, 81, 84], .076, 1.13, .084, true);
          this.tone(t + .12, hz(53), 1.4, .121, hz(53), this.pad, .095);
          break;
        case 'combo': {
          const count = level >= 100 ? 6 : level >= 50 ? 5 : level >= 30 ? 4 : 3;
          chime([69, 74, 77, 81, 84, 86].slice(0, count), .058, .64, .075, true);
          if (level >= 50) this.tone(t, 110, .48, .13, 46, 'triangle');
          if (level >= 100) {
            this.rush(t, 630, 4100, .64, .12, .26);
            this.tone(t + .27, hz(62), 1.18, .092, hz(62), this.horn, .055);
          }
          break;
        }
        case 'shatter':
          this.rush(t, 3900, 950, .25, .16);
          this.tone(t, 1490 * pitch, .27, .048, 1170, this.bell, .002, left);
          this.tone(t + .035, 2160 * pitch, .29, .036, 1540, this.bell, .002, right);
          break;
        case 'arrow':
          // One crisp snap, twin strings, then a fan of sweeping feathers.
          this.tone(t, 640 * pitch, .105, .068, 220, 'triangle');
          if (level === 1) this.rush(t, 3200 * pitch, 690, .155, .159);
          else {
            this.rush(t, 3400 * pitch, 710, .17, .15, .003, left);
            this.rush(t + .049, 2700 * pitch, 580, .18, .16, .003, right);
            if (level === 3) {
              this.rush(t + .074, 1140, 3800, .26, .095, .036);
              this.tone(t + .082, 881 * pitch, .25, .028, 440, this.bell);
            }
          }
          break;
        case 'fire':
          if (level === 3) {
            // Layer the breath and the low growl so both survive small speakers.
            this.rush(t, 640, 1850, .49, .19, .06, left);
            this.rush(t + .065, 1300, 145, .82, .28, .12, right);
            this.tone(t, 179 * pitch, .71, .136, 56, this.pad, .055);
            this.tone(t + .098, 119 * pitch, .54, .083, 41, 'triangle');
          } else {
            this.rush(t, 840, 140, .43, .25, .025, level === 2 ? left : this.fx);
            this.tone(t, 145 * pitch, .31, .135, 42, 'triangle');
            if (level === 2) {
              this.rush(t + .105, 1100, 180, .38, .225, .019, right);
              this.tone(t + .105, 184 * pitch, .36, .11, 65, this.pad);
            }
          }
          break;
        case 'ice':
          this.rush(t, 1700, 4300, .36, .07, .055);
          if (level === 1) chime([86, 93], .028, .44, .042);
          else if (level === 2) chime([81, 88, 93], .045, .53, .047, true);
          else {
            chime([86, 81, 76, 74], .045, .73, .043, true);
            this.tone(t, 294, .85, .071, 293, this.pad, .08);
            this.rush(t + .045, 2200, 610, .59, .12, .12);
          }
          break;
        case 'bolt':
          this.rush(t, 4800, 510, .21, .14, .003, level === 1 ? this.fx : left);
          this.rush(t + .048, 2100, 250, .17, .15, .003, level === 1 ? this.fx : right);
          this.tone(t, 420 * pitch, .19, .052, 74, 'sawtooth');
          if (level === 2) {
            this.tone(t + .068, 560 * pitch, .215, .068, 115, 'sawtooth', .003, right);
          } else if (level === 3) {
            this.rush(t + .039, 1800, 110, .58, .247, .016);
            this.tone(t + .049, 138, .62, .16, 38, this.pad);
            this.rush(t + .175, 615, 120, .53, .154, .061);
          }
          break;
        case 'hit': this.rush(t, 1250 * pitch, 380, .095, .115); break;
        case 'kill': chime([74, 86], .038, .26, .045); break;
        case 'leak':
          this.tone(t, 330, .41, .14, 110, this.pad);
          this.tone(t + .13, 220, .44, .14, 82, this.pad);
          break;
        case 'meteor':
          this.rush(t, 2400, 110, .91, .35, .27, right);
          this.rush(t + .14, 3000, 270, .67, .21, .19, left);
          this.tone(t, 480, .42, .13, 41, this.pad, .19);
          this.tone(t + .29, 126, .95, .34, 29, 'triangle');
          this.rush(t + .29, 950, 70, .98, .48);
          this.tone(t + .46, 73, 1.14, .175, 36, this.pad, .064);
          break;
        case 'freeze':
          this.rush(t, 580, 5100, .95, .24, .24);
          chime([69, 76, 81, 86, 88, 93], .055, 1.32, .086, true);
          this.tone(t, 147, 1.66, .075, 146, this.pad, .12);
          this.tone(t + .2, 587, 1.82, .039, 588, this.bell, .19);
          break;
        case 'boss':
          for (const f of [73, 110, 147]) this.tone(t, f, 2.4, .15, f * .93, this.pad, .31);
          this.rush(t, 1450, 170, .94, .26, .32);
          for (const delay of [0, .31, .88]) {
            this.tone(t + delay, 117, .71, .235, 44, 'triangle', .008);
            this.rush(t + delay, 490, 110, .52, .21);
          }
          this.tone(t + .85, 110, 2.24, .121, 73, this.pad, .17);
          break;
        case 'phase': {
          const root = hz(level >= 3 ? 50 : 45);
          this.rush(t, 270, 2450, .55, .22, .18);
          this.tone(t, root * .75, .84, .145, root, this.horn, .092);
          this.tone(t + .13, root * 1.48, .86, .108, root * 1.5, this.horn, .055);
          this.tone(t + .21, 147, .68, .238, 42, 'triangle');
          if (level >= 3) this.rush(t + .25, 1850, 110, .75, .28, .02);
          break;
        }
        case 'bossFall':
          // Start with a collapsing roar, then let the fragments ring out
          // before the victory cadence arrives at the end of the slow-motion shot.
          this.tone(t, 205, 1.14, .205, 37, this.horn, .036);
          this.rush(t, 2100, 90, .97, .32, .091, left);
          this.rush(t + .08, 1150, 130, .9, .29, .055, right);
          this.tone(t + .13, 114, .94, .29, 34, 'triangle');
          [81, 86, 89, 93].forEach((note, i) => {
            this.tone(t + .31 + i * .152, hz(note), .98, .067, hz(note), this.bell, .008, this.sides[i % 2]);
          });
          break;
        case 'clear': chime([69, 74, 77, 81], .115, .96); break;
        case 'victory':
          chime([62, 69, 74, 77, 81, 86], .14, 1.65, .12);
          for (const n of [50, 57, 65]) this.tone(t + .68, hz(n), 2.7, .1, hz(n), this.pad, .08);
          break;
        case 'defeat': chime([62, 60, 57, 53, 50], .235, 1.48, .14); break;
        case 'error': this.tone(t, 214, .215, .11, 145, 'triangle'); break;
      }
    }
  }

  globalThis.Soundscape = Soundscape;
})();
