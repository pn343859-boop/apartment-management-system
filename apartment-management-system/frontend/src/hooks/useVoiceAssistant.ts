import { useState, useRef, useEffect, useCallback } from 'react';
import { SUPPORTED_LANGUAGES } from '../i18n';

// Extend window interface for SpeechRecognition
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

/**
 * Detect script / language of a text string based on Unicode blocks
 */
export function detectTextScript(text: string): string {
  // Kannada: \u0C80-\u0CFF
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  // Tamil: \u0B80-\u0BFF
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  // Telugu: \u0C00-\u0C7F
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  // Malayalam: \u0D00-\u0D7F
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  // Bengali: \u0980-\u09FF
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  // Gujarati: \u0A80-\u0AFF
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  // Devanagari (Hindi / Marathi): \u0900-\u097F
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  // Default to Indian English
  return 'en-IN';
}

/**
 * Clean markdown symbols for natural Text-To-Speech reading
 */
export function cleanTextForSpeech(rawText: string): string {
  return rawText
    // Remove markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove markdown bold/italics
    .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1')
    // Remove markdown headings
    .replace(/^#{1,6}\s+/gm, '')
    // Remove blockquotes
    .replace(/^>\s+/gm, '')
    // Remove markdown tables (| col | col |)
    .replace(/\|[^\n]+\|/g, '')
    // Remove separator lines (---, ===)
    .replace(/^[-=]{3,}\s*$/gm, '')
    // Remove inline code ticks
    .replace(/`([^`]+)`/g, '$1')
    // Remove multiple newlines/spaces
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface UseVoiceAssistantProps {
  currentLanguageCode?: string;
  onTranscriptChange?: (text: string) => void;
}

export function useVoiceAssistant({
  currentLanguageCode = 'en',
  onTranscriptChange,
}: UseVoiceAssistantProps = {}) {
  // Speech Recognition (STT) State
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sttSupported, setSttSupported] = useState(true);
  const [sttError, setSttError] = useState<string | null>(null);

  // Text-To-Speech (TTS) State
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentlySpeakingId, setCurrentlySpeakingId] = useState<string | null>(null);
  const [ttsSupported, setTtsSupported] = useState(true);

  const recognitionRef = useRef<any>(null);

  // Check browser support
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSttSupported(false);
    }
    if (!('speechSynthesis' in window)) {
      setTtsSupported(false);
    }
  }, []);

  // Resolve BCP-47 speech locale code
  const getSpeechLocale = useCallback(
    (code: string) => {
      const match = SUPPORTED_LANGUAGES.find((l) => l.code === code);
      return match?.speechLocale || 'en-IN';
    },
    []
  );

  // Start Voice Recognition
  const startListening = useCallback(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSttError('Voice recognition is not supported in this browser.');
      return;
    }

    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      const targetLocale = getSpeechLocale(currentLanguageCode);
      recognition.lang = targetLocale;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      setSttError(null);
      setIsListening(true);
      setInterimTranscript('');

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += transcript;
          } else {
            interim += transcript;
          }
        }

        if (interim) {
          setInterimTranscript(interim);
        }

        if (final) {
          setInterimTranscript('');
          if (onTranscriptChange) {
            onTranscriptChange(final);
          }
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition event error:', event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setSttError('Microphone permission was denied. Please allow microphone access in your browser settings.');
        } else if (event.error === 'no-speech') {
          setSttError('No speech was detected. Please try speaking again.');
        } else if (event.error !== 'aborted') {
          setSttError(`Speech recognition notice: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (err: any) {
      console.error('Failed to initiate speech recognition:', err);
      setIsListening(false);
      setSttError(err.message || 'Could not start voice recognition.');
    }
  }, [currentLanguageCode, getSpeechLocale, onTranscriptChange]);

  // Stop Voice Recognition
  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // Safe silence
      }
    }
    setIsListening(false);
  }, []);

  // Text-To-Speech: Speak text
  const speakText = useCallback(
    (text: string, messageId?: string) => {
      if (!('speechSynthesis' in window)) {
        console.warn('Speech synthesis not supported in this browser.');
        return;
      }

      // Stop any ongoing speech
      window.speechSynthesis.cancel();

      // If user clicked the same message currently playing, treat as toggle STOP
      if (isSpeaking && currentlySpeakingId === messageId) {
        setIsSpeaking(false);
        setCurrentlySpeakingId(null);
        return;
      }

      const cleaned = cleanTextForSpeech(text);
      if (!cleaned) return;

      const utterance = new SpeechSynthesisUtterance(cleaned);

      // Auto-detect script or fall back to current language
      const targetLang = detectTextScript(text) || getSpeechLocale(currentLanguageCode);
      utterance.lang = targetLang;
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      // Select matching voice if available on user device
      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        const langPrefix = targetLang.split('-')[0];
        const matchedVoice =
          voices.find((v) => v.lang === targetLang) ||
          voices.find((v) => v.lang.startsWith(langPrefix)) ||
          voices.find((v) => v.lang.includes('IN'));
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }
      }

      utterance.onstart = () => {
        setIsSpeaking(true);
        if (messageId) setCurrentlySpeakingId(messageId);
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        setCurrentlySpeakingId(null);
      };

      utterance.onerror = (e) => {
        console.warn('TTS utterance playback error:', e);
        setIsSpeaking(false);
        setCurrentlySpeakingId(null);
      };

      window.speechSynthesis.speak(utterance);
    },
    [currentLanguageCode, currentlySpeakingId, getSpeechLocale, isSpeaking]
  );

  // Stop Speaking
  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setCurrentlySpeakingId(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    // STT
    isListening,
    interimTranscript,
    sttSupported,
    sttError,
    startListening,
    stopListening,
    clearSttError: () => setSttError(null),

    // TTS
    isSpeaking,
    currentlySpeakingId,
    ttsSupported,
    speakText,
    stopSpeaking,
  };
}
export default useVoiceAssistant;
