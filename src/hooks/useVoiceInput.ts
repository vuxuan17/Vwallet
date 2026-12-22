import { useCallback, useEffect, useRef, useState } from 'react';
import { GeminiApiError, transcribeAudio } from '../lib/gemini';
import { loadApiKey } from '../lib/storage';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly [index: number]: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Không đọc được file ghi âm.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

interface UseVoiceInputOptions {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
}

export function useVoiceInput({ onInterim, onFinal }: UseVoiceInputOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'speech' | 'recorder'>('speech');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const transcriptRef = useRef('');
  const cancelledRef = useRef(false);
  const onInterimRef = useRef(onInterim);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onInterimRef.current = onInterim;
  }, [onInterim]);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  const stopMediaStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    cancelledRef.current = true;
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    stopMediaStream();
    chunksRef.current = [];
  }, [stopMediaStream]);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  const startRecorder = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Trình duyệt này chưa hỗ trợ micro để ghi âm.');
      return;
    }

    setMode('recorder');
    cancelledRef.current = false;
    chunksRef.current = [];

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Không có quyền truy cập micro. Hãy cấp quyền micro trong trình duyệt.');
      return;
    }

    streamRef.current = stream;
    const preferredMime = pickSupportedAudioMime();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      stopMediaStream();
      setIsListening(false);

      if (cancelledRef.current) {
        chunksRef.current = [];
        return;
      }

      const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: mimeType });
      chunksRef.current = [];

      if (blob.size < 800) {
        setError('Âm thanh quá ngắn. Hãy giữ nói rõ hơn (VD: "ăn phở 50k").');
        return;
      }

      setIsTranscribing(true);
      try {
        const base64 = await blobToBase64(blob);
        const text = await transcribeAudio(base64, mimeType, loadApiKey());
        if (!text) {
          setError('Không nghe rõ câu bạn nói. Hãy thử nói lại gần micro hơn.');
        } else {
          onFinalRef.current(text);
        }
      } catch (err) {
        const msg =
          err instanceof GeminiApiError
            ? err.detail || 'Không chuyển được giọng nói thành chữ.'
            : 'Lỗi khi xử lý giọng nói.';
        setError(msg);
      } finally {
        setIsTranscribing(false);
      }
    };

    recorder.start();
    setIsListening(true);
  }, [stopMediaStream]);

  const start = useCallback(() => {
    setError(null);
    transcriptRef.current = '';
    cancelledRef.current = false;

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setError('Trình duyệt chưa hỗ trợ giọng nói, hãy dùng Chrome');
      return;
    }

    setMode('speech');
    let finalText = '';
    let fellBack = false;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'vi-VN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;
      recognitionRef.current = recognition;

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        const combined = (finalText + interim).trim();
        transcriptRef.current = combined;
        if (combined) {
          onInterimRef.current?.(combined);
        }
      };

      recognition.onerror = (event) => {
        if (cancelledRef.current) return;
        const code = event.error;
        if (code === 'not-allowed') {
          setError('Bạn chưa cấp quyền micro. Hãy cho phép micro trong cài đặt trình duyệt.');
          setIsListening(false);
          return;
        }
        if (code === 'service-not-allowed' || code === 'language-not-supported') {
          fellBack = true;
          try {
            recognition.abort();
          } catch {
            // ignore
          }
          recognitionRef.current = null;
          void startRecorder();
          return;
        }
        if (code === 'no-speech') {
          setError('Không nghe thấy giọng nói. Hãy thử nói gần micro hơn.');
        } else if (code === 'audio-capture') {
          setError('Không tìm thấy micro trên thiết bị.');
        } else if (code === 'network') {
          fellBack = true;
          try {
            recognition.abort();
          } catch {
            // ignore
          }
          recognitionRef.current = null;
          void startRecorder();
          return;
        } else if (code !== 'aborted') {
          setError('Không nhận diện được giọng nói. Hãy thử lại.');
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (fellBack || cancelledRef.current) return;
        setIsListening(false);
        const text = transcriptRef.current.trim();
        if (text) {
          onFinalRef.current(text);
        }
      };

      recognition.start();
      setIsListening(true);
    } catch {
      void startRecorder();
    }
  }, [startRecorder]);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        setIsListening(false);
      }
      return;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  const cancel = useCallback(() => {
    cleanup();
    setIsListening(false);
    setIsTranscribing(false);
    transcriptRef.current = '';
  }, [cleanup]);

  const toggle = useCallback(() => {
    if (isTranscribing) return;
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, isTranscribing, start, stop]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isListening,
    isTranscribing,
    error,
    mode,
    start,
    stop,
    cancel,
    toggle,
    clearError,
  };
}
