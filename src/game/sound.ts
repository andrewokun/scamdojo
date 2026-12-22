// Gentle procedural dojo audio feedback using Web Audio API (no external sound files)

class DojoAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSelect() {
    this.playTone(520, 0.06, 'sine', 0.04);
  }

  public playCorrect() {
    this.playTone(440, 0.14, 'triangle', 0.06, 0);
    this.playTone(659.25, 0.22, 'triangle', 0.055, 0.08);
  }

  public playWrong() {
    this.playTone(196, 0.16, 'sine', 0.07, 0);
    this.playTone(164.81, 0.22, 'sine', 0.06, 0.09);
  }

  public playStamp() {
    // Low wooden stamp thud
    this.playTone(115, 0.09, 'triangle', 0.085, 0);
  }

  public playRoundComplete() {
    this.playTone(392, 0.18, 'triangle', 0.05, 0);
    this.playTone(493.88, 0.18, 'triangle', 0.05, 0.1);
    this.playTone(587.33, 0.34, 'triangle', 0.06, 0.2);
  }
}

export const dojoAudio = new DojoAudio();
