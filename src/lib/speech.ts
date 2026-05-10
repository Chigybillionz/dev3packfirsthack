let currentAudio: HTMLAudioElement | null = null;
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

// Load voices proactively for the fallback
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  getVoices().then((loadedVoices) => {
    voices = loadedVoices;
  });
}

export async function speakText(text: string, rate: number = 0.9): Promise<void> {
  // Cancel any ongoing speech (both ElevenLabs and fallback)
  cancelSpeech();

  const apiKey = import.meta.env.VITE_ELEVENLABS_API_KEY;

  if (apiKey) {
    try {
      // Use Rachel's voice ID as default. You can change this to any other voice ID from ElevenLabs.
      const voiceId = "21m00Tcm4TlvDq8ikWAM"; 
      
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: "POST",
        headers: {
          "Accept": "audio/mpeg",
          "Content-Type": "application/json",
          "xi-api-key": apiKey,
        },
        body: JSON.stringify({
          text: text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`ElevenLabs API error: ${response.status} ${response.statusText}`);
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);
      currentAudio = new Audio(audioUrl);
      
      return new Promise((resolve, reject) => {
        if (!currentAudio) return reject(new Error("Audio playback failed setup."));
        
        currentAudio.onended = () => {
          URL.revokeObjectURL(audioUrl);
          currentAudio = null;
          resolve();
        };
        
        currentAudio.onerror = () => {
          URL.revokeObjectURL(audioUrl);
          currentAudio = null;
          reject(new Error("Audio playback failed."));
        };
        
        // You might need user interaction first on some browsers to autoplay audio,
        // but since this is triggered by a button click, it should work fine.
        currentAudio.play().catch(reject);
      });
    } catch (error) {
      console.error("ElevenLabs synthesis failed, falling back to browser API:", error);
      // Fallback to browser synthesis if API fails
      return fallbackSpeakText(text, rate);
    }
  } else {
    // Fallback to browser synthesis if no API key is provided
    return fallbackSpeakText(text, rate);
  }
}

function fallbackSpeakText(text: string, rate: number = 0.9): Promise<void> {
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

      window.speechSynthesis.speak(utterance);
    } else {
      reject(new Error("Speech synthesis not supported in this browser."));
    }
  });
}

export function cancelSpeech() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}
