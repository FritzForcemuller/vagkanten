let tracking = false;

export function isSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function prepareVoices() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.getVoices?.();
  } catch {
    // ignorera
  }
}

function pickSwedishVoice() {
  let voices = [];
  try {
    voices = window.speechSynthesis.getVoices?.() || [];
  } catch {
    voices = [];
  }
  return (
    voices.find((v) => /^sv[-_]SE$/i.test(v.lang || '')) ||
    voices.find((v) => /^sv/i.test(v.lang || '')) ||
    voices.find((v) => /swedish|svensk/i.test(v.name || '')) ||
    null
  );
}

/**
 * Läser upp text på svenska. Returnerar false om webbläsaren saknar stöd.
 * Fallback i UI: knappen "Läs upp" visas inte alls om stöd saknas.
 */
export function speak(text, { onStart, onEnd, onError } = {}) {
  if (!isSpeechSupported() || !text) {
    onError?.(new Error('Uppläsning stöds inte'));
    return false;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignorera
  }
  const utterance = new window.SpeechSynthesisUtterance(text);
  utterance.lang = 'sv-SE';
  const voice = pickSwedishVoice();
  if (voice) utterance.voice = voice;
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.onstart = () => {
    tracking = true;
    onStart?.();
  };
  utterance.onend = () => {
    tracking = false;
    onEnd?.();
  };
  utterance.onerror = (event) => {
    tracking = false;
    onError?.(event);
    onEnd?.();
  };
  try {
    window.speechSynthesis.speak(utterance);
  } catch (err) {
    tracking = false;
    onError?.(err);
    return false;
  }
  tracking = true;
  return true;
}

export function stopSpeech() {
  tracking = false;
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignorera
  }
}

export function isSpeaking() {
  if (!isSpeechSupported()) return false;
  try {
    if (window.speechSynthesis.speaking) return true;
  } catch {
    // ignorera
  }
  return tracking;
}
