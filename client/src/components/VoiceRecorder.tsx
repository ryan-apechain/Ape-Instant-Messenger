import { useState, useRef, useEffect } from "react";
import { Mic, Square, Send, X, Loader2 } from "lucide-react";
import { RetroButton } from "@/components/retro/RetroButton";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

interface VoiceRecorderProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (audioBlob: Blob, duration: number) => void;
  isSending?: boolean;
}

export function VoiceRecorder({ isOpen, onClose, onSend, isSending }: VoiceRecorderProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    if (!isOpen) {
      stopRecording();
      setAudioBlob(null);
      setAudioUrl(null);
      setRecordingTime(0);
      setError(null);
    }
  }, [isOpen]);

  const startRecording = async () => {
    try {
      setError(null);
      chunksRef.current = [];
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
        }
      };
      
      mediaRecorder.start(1000);
      setIsRecording(true);
      setRecordingTime(0);
      
      timerRef.current = setInterval(() => {
        setRecordingTime(t => t + 1);
      }, 1000);
      
    } catch (err) {
      console.error("Failed to start recording:", err);
      setError("Could not access microphone. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const handleSend = () => {
    if (audioBlob) {
      onSend(audioBlob, recordingTime);
    }
  };

  const handleDiscard = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingTime(0);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  return (
    <div className={cn(
      "absolute bottom-full left-0 right-0 mb-2 p-3 rounded-md border-2 shadow-lg z-50",
      isDark 
        ? "bg-[#1a1a1a] border-[#404040]" 
        : "bg-[#ececec] border-[#c0c0c0]"
    )}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Mic className={cn(
            "w-4 h-4",
            isRecording && "text-red-500 animate-pulse"
          )} />
          <span className="text-sm font-bold">
            {audioBlob ? "Voice Message Ready" : isRecording ? "Recording..." : "Record Voice Message"}
          </span>
        </div>
        <RetroButton
          size="sm"
          variant="ghost"
          onClick={onClose}
          data-testid="button-close-voice-recorder"
        >
          <X className="w-4 h-4" />
        </RetroButton>
      </div>

      {error && (
        <div className="text-sm text-red-500 mb-2">{error}</div>
      )}

      <div className="flex items-center gap-3">
        <div className={cn(
          "flex-1 h-10 rounded flex items-center justify-center text-lg font-mono",
          isDark ? "bg-[#2a2a2a]" : "bg-white"
        )}>
          {isRecording && (
            <span className="text-red-500 mr-2 animate-pulse">REC</span>
          )}
          {formatTime(recordingTime)}
        </div>

        {!audioBlob ? (
          <RetroButton
            onClick={isRecording ? stopRecording : startRecording}
            variant={isRecording ? "default" : "primary"}
            className={isRecording ? "bg-red-500 text-white" : ""}
            data-testid={isRecording ? "button-stop-recording" : "button-start-recording"}
          >
            {isRecording ? (
              <>
                <Square className="w-4 h-4 mr-1" />
                Stop
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 mr-1" />
                Record
              </>
            )}
          </RetroButton>
        ) : (
          <div className="flex gap-2">
            <RetroButton
              variant="ghost"
              onClick={handleDiscard}
              data-testid="button-discard-recording"
            >
              Discard
            </RetroButton>
            <RetroButton
              variant="primary"
              onClick={handleSend}
              disabled={isSending}
              data-testid="button-send-voice"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Send className="w-4 h-4 mr-1" />
                  Send
                </>
              )}
            </RetroButton>
          </div>
        )}
      </div>

      {audioUrl && (
        <div className="mt-3">
          <audio 
            src={audioUrl} 
            controls 
            className="w-full h-8"
            data-testid="audio-preview"
          />
        </div>
      )}
    </div>
  );
}
