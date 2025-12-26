let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioContext;
}

function resumeAudioContext() {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
}

export function playNotificationSound(soundType: string): void {
  if (soundType === 'silent') return;
  
  try {
    resumeAudioContext();
    const ctx = getAudioContext();
    
    switch (soundType) {
      case 'aim-classic':
        playAimClassic(ctx);
        break;
      case 'door-open':
        playDoorOpen(ctx);
        break;
      case 'ding':
        playDing(ctx);
        break;
      case 'bubble':
        playBubble(ctx);
        break;
      case 'chime':
        playChime(ctx);
        break;
      default:
        playDing(ctx);
    }
  } catch (error) {
    console.warn('Failed to play notification sound:', error);
  }
}

function playAimClassic(ctx: AudioContext): void {
  const now = ctx.currentTime;
  
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc1.type = 'square';
  osc2.type = 'square';
  
  osc1.frequency.setValueAtTime(880, now);
  osc1.frequency.setValueAtTime(1046.5, now + 0.08);
  osc1.frequency.setValueAtTime(1318.5, now + 0.16);
  
  osc2.frequency.setValueAtTime(440, now);
  osc2.frequency.setValueAtTime(523.25, now + 0.08);
  osc2.frequency.setValueAtTime(659.25, now + 0.16);
  
  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
  
  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);
  
  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.35);
  osc2.stop(now + 0.35);
}

function playDoorOpen(ctx: AudioContext): void {
  const now = ctx.currentTime;
  
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(400, now);
  osc.frequency.linearRampToValueAtTime(600, now + 0.15);
  osc.frequency.linearRampToValueAtTime(800, now + 0.25);
  
  gain.gain.setValueAtTime(0.2, now);
  gain.gain.linearRampToValueAtTime(0.3, now + 0.1);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  osc.start(now);
  osc.stop(now + 0.45);
}

function playDing(ctx: AudioContext): void {
  const now = ctx.currentTime;
  
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, now);
  
  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  osc.start(now);
  osc.stop(now + 0.55);
}

function playBubble(ctx: AudioContext): void {
  const now = ctx.currentTime;
  
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(600, now);
  osc.frequency.exponentialRampToValueAtTime(200, now + 0.15);
  osc.frequency.exponentialRampToValueAtTime(400, now + 0.2);
  
  gain.gain.setValueAtTime(0.25, now);
  gain.gain.linearRampToValueAtTime(0.01, now + 0.25);
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  osc.start(now);
  osc.stop(now + 0.3);
}

function playChime(ctx: AudioContext): void {
  const now = ctx.currentTime;
  const frequencies = [523.25, 659.25, 783.99];
  
  frequencies.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    
    const startTime = now + (i * 0.1);
    gain.gain.setValueAtTime(0, now);
    gain.gain.setValueAtTime(0.2, startTime);
    gain.gain.linearRampToValueAtTime(0.01, startTime + 0.4);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start(startTime);
    osc.stop(startTime + 0.45);
  });
}

export function initializeAudioOnUserInteraction(): void {
  const handler = () => {
    resumeAudioContext();
    document.removeEventListener('click', handler);
    document.removeEventListener('touchstart', handler);
    document.removeEventListener('keydown', handler);
  };
  
  document.addEventListener('click', handler);
  document.addEventListener('touchstart', handler);
  document.addEventListener('keydown', handler);
}
