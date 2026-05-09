let voices: SpeechSynthesisVoice[] = [];

function getVoices() {
  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const existingVoices = window.speechSynthesis.getVoices();
    if (existingVoices.length) {
      resolve(existingVoices);
      return;
    }
    window.speechSynthesis.onvoiceschanged = () => {
      const updatedVoices = window.speechSynthesis.getVoices();
      resolve(updatedVoices);
    };
  });
}

getVoices().then((loadedVoices) => {
  voices = loadedVoices;
});

export function speakText(text: string, rate: number = 0.9): Promise<void> {
  return new Promise(async (resolve, reject) => {
    if ("speechSynthesis" in window) {
      if (voices.length === 0) {
        try {
          voices = await getVoices();
        } catch (error) {
          reject(new Error("Could not load speech synthesis voices."));
          return;
        }
      }

      if (voices.length === 0) {
        reject(
          new Error("No speech synthesis voices available in this browser."),
        );
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      // Prefer a default or English voice if available
      utterance.voice =
        voices.find((v) => v.default) ||
        voices.find((v) => v.lang.startsWith("en")) ||
        voices[0];
      utterance.rate = rate;
      utterance.pitch = 1;
      utterance.volume = 1;

      utterance.onend = () => resolve();
      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        const errorMessage = `Speech synthesis error: ${event.error}`;
        reject(new Error(errorMessage));
      };

      window.speechSynthesis.cancel(); // Cancel any ongoing speech
      window.speechSynthesis.speak(utterance);
    } else {
      reject(new Error("Speech synthesis not supported in this browser."));
    }
  });
}

export function cancelSpeech() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
