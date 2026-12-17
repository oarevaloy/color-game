class SoundEffects {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap() {
    this.playTone(540, 0.06, 'triangle', 0.05);
  }

  playPlaceMarker() {
    this.playTone(440, 0.08, 'sine', 0.07, 0);
    this.playTone(660, 0.12, 'triangle', 0.06, 0.055);
  }

  playYourTurn() {
    this.playTone(523.25, 0.12, 'sine', 0.06, 0);
    this.playTone(659.25, 0.16, 'sine', 0.06, 0.09);
  }

  playCueSubmitted() {
    this.playTone(587.33, 0.1, 'triangle', 0.06, 0);
    this.playTone(783.99, 0.18, 'sine', 0.06, 0.08);
  }

  playReveal() {
    this.playTone(523.25, 0.2, 'sine', 0.07, 0);
    this.playTone(659.25, 0.2, 'sine', 0.07, 0.09);
    this.playTone(783.99, 0.24, 'sine', 0.07, 0.18);
    this.playTone(1046.5, 0.36, 'triangle', 0.06, 0.27);
  }
}

export const soundFx = new SoundEffects();
