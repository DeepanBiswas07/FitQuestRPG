// ===== WEB AUDIO SYNTHESIZER & NARRATOR =====
let audioCtx = null;
let ambientOsc = null;
let ambientGain = null;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(e => console.warn(e));
  }
}

function playSound(type) {
  if (state.muted) return;
  try {
    initAudio();
    if (!audioCtx) return;
    
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const masterGain = audioCtx.createGain();
    
    const vol = state.volume !== undefined ? state.volume : 1.0;
    masterGain.gain.setValueAtTime(vol, audioCtx.currentTime);
    
    osc.connect(gain);
    gain.connect(masterGain);
    masterGain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === "click") {
      // Medieval click: nice wooden block/shield tap
      osc.type = "triangle";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } 
    else if (type === "chime") {
      // Two soft harp plucks a fifth apart
      [[659.25, 0], [987.77, 0.07]].forEach(([freq, delay]) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(freq, now + delay);
        g.gain.setValueAtTime(0, now + delay);
        g.gain.linearRampToValueAtTime(0.09, now + delay + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.9);
        o.connect(g);
        g.connect(masterGain);
        o.start(now + delay);
        o.stop(now + delay + 0.95);
      });
    }
    else if (type === "levelup") {
      // Rising harp glissando over D major, crowned by a bell
      const notes = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66, 1479.98];
      notes.forEach((freq, idx) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = "triangle";
        const t = now + idx * 0.07;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.08, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
        o.connect(g);
        g.connect(masterGain);
        o.start(t);
        o.stop(t + 1.45);
      });
      const bellT = now + notes.length * 0.07;
      const bellO = audioCtx.createOscillator();
      const bellM = audioCtx.createOscillator();
      const bellIdx = audioCtx.createGain();
      const bellG = audioCtx.createGain();
      bellO.frequency.value = 1760;
      bellM.frequency.value = 1760 * 3.51;
      bellIdx.gain.setValueAtTime(1500, bellT);
      bellIdx.gain.exponentialRampToValueAtTime(1, bellT + 2);
      bellM.connect(bellIdx);
      bellIdx.connect(bellO.frequency);
      bellG.gain.setValueAtTime(0, bellT);
      bellG.gain.linearRampToValueAtTime(0.05, bellT + 0.005);
      bellG.gain.exponentialRampToValueAtTime(0.001, bellT + 2.5);
      bellO.connect(bellG);
      bellG.connect(masterGain);
      bellO.start(bellT); bellM.start(bellT);
      bellO.stop(bellT + 2.6); bellM.stop(bellT + 2.6);
    }
    else if (type === "alarm") {
      osc.type = "square";
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    }
    else if (type === "slash") {
      // Metallic sword draw slash sweep
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.28);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);

      const oscBlade = audioCtx.createOscillator();
      const gainBlade = audioCtx.createGain();
      oscBlade.type = "sine";
      oscBlade.frequency.setValueAtTime(2000, now);
      oscBlade.frequency.exponentialRampToValueAtTime(400, now + 0.22);
      gainBlade.gain.setValueAtTime(0.08, now);
      gainBlade.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      
      oscBlade.connect(gainBlade);
      gainBlade.connect(masterGain);
      oscBlade.start(now);
      oscBlade.stop(now + 0.22);
    }
  } catch (e) {
    console.warn("Audio Context blocked or not supported", e);
  }
}

// The old 110 Hz workout hum is replaced by the "trial" theme in src/music.js.
// These stay as no-ops so existing callers keep working.
function startAmbientWorkoutHum() {}
function stopAmbientWorkoutHum() {}

// ===== TEXT TO SPEECH NARRATOR =====
function speakText(text) {
  if (state.muted || state.voiceEnabled === false) return;
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel(); // Clear any running TTS queues
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 0.95;
    utterance.volume = state.volume !== undefined ? state.volume : 1.0;
    window.speechSynthesis.speak(utterance);
  }
}

// ===== AUDIO & VOICE SETTINGS DOM BINDINGS =====
function changeVolume(val) {
  state.volume = parseFloat(val) / 100;
  const volLbl = document.getElementById("volume-lbl");
  if (volLbl) volLbl.innerText = `${val}%`;
  
  playSound("click");
  saveState();
  if (typeof Music !== "undefined") Music.sync(0.3);
}

function toggleVoiceNarrator() {
  state.voiceEnabled = !state.voiceEnabled;
  playSound("click");
  saveState();
  if (typeof updateProfile === "function") updateProfile();
  
  if (state.voiceEnabled) {
    speakText("Voice narrator enabled.");
  }
}

// The soundtrack lives in src/music.js
