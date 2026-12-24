import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Database,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/AuthContext";

const INITIAL_PROMPTS = [
  "How many vehicles are currently active?",
  "Show me delayed deliveries",
  "Which vehicles are available?",
  "What is the status of TN-09-CR-4821?",
];

const WAVE_BARS = [0.45, 0.9, 0.65, 1, 0.55, 0.85, 0.7, 0.95, 0.5];

function formatBoldSegments(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-[#251044]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export default function VoiceAssistant() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [voiceState, setVoiceState] = useState("idle"); // idle | listening | processing | speaking
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [micPermission, setMicPermission] = useState("prompt"); // prompt | granted | denied | unsupported
  const [micNotice, setMicNotice] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [inputText, setInputText] = useState("");

  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      text: `Hi ${(user?.full_name || "Operator").split(" ")[0]}! I'm your **FleetFlow AI Voice Assistant**. Tap the 3D microphone or type a question to query live fleet, shipment, driver, and maintenance records.`,
      speechText: "Hi! I am your FleetFlow AI Voice Assistant. Tap the microphone or type a question to check live fleet and delivery status.",
      dataSource: "live_database",
      suggestions: INITIAL_PROMPTS,
    },
  ]);

  const recognitionRef = useRef(null);
  const chatScrollRef = useRef(null);
  const inputRef = useRef(null);

  const SpeechRecognitionAPI =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const speechSynthesisSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (!SpeechRecognitionAPI) {
      setMicPermission("unsupported");
    } else if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: "microphone" })
        .then((status) => {
          setMicPermission(status.state);
          status.onchange = () => setMicPermission(status.state);
        })
        .catch(() => {});
    }
  }, [SpeechRecognitionAPI]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, voiceState, interimTranscript, isOpen]);

  const stopSpeaking = useCallback(() => {
    if (speechSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setVoiceState((prev) => (prev === "speaking" ? "idle" : prev));
  }, [speechSynthesisSupported]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setInterimTranscript("");
    setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (speechSynthesisSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSynthesisSupported]);

  const speakResponse = useCallback(
    (textToSpeak) => {
      if (!ttsEnabled || !speechSynthesisSupported || !textToSpeak) {
        setVoiceState("idle");
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        utterance.lang = "en-IN";
        utterance.rate = 1.02;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang.startsWith("en-IN")) ||
          voices.find((v) => v.lang.startsWith("en-GB")) ||
          voices.find((v) => v.lang.startsWith("en"));
        if (preferred) utterance.voice = preferred;

        utterance.onstart = () => setVoiceState("speaking");
        utterance.onend = () => setVoiceState("idle");
        utterance.onerror = () => setVoiceState("idle");

        setVoiceState("speaking");
        window.speechSynthesis.speak(utterance);
      } catch {
        setVoiceState("idle");
      }
    },
    [ttsEnabled, speechSynthesisSupported]
  );

  const sendQuery = useCallback(
    async (rawText) => {
      const cleaned = (rawText || "").trim();
      if (!cleaned) return;

      stopSpeaking();
      setMicNotice("");
      setInputText("");

      const userMsg = {
        id: `u-${Date.now()}`,
        role: "user",
        text: cleaned,
      };

      setMessages((prev) => [...prev, userMsg]);
      setVoiceState("processing");

      try {
        const historyPayload = messages.slice(-6).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        const res = await apiClient.post("/voice-assistant/query", {
          message: cleaned,
          history: historyPayload,
        });

        const data = res.data;
        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.reply_text,
          speechText: data.speech_text,
          dataSource: data.data_source,
          cards: data.cards || [],
          suggestions: data.suggestions || [],
          actionLink: data.action_link || null,
          intent: data.intent,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        speakResponse(data.speech_text || data.reply_text);
      } catch (err) {
        const errDetail =
          err.response?.data?.detail ||
          "Unable to reach FleetFlow data service right now. Please check your connection and try again.";
        const errMsg = {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: errDetail,
          speechText: errDetail,
          dataSource: "error",
          isError: true,
        };
        setMessages((prev) => [...prev, errMsg]);
        setVoiceState("idle");
      }
    },
    [messages, speakResponse, stopSpeaking]
  );

  const handleStartListening = async () => {
    setMicNotice("");

    if (voiceState === "listening") {
      stopListening();
      return;
    }
    if (voiceState === "speaking") {
      stopSpeaking();
    }

    if (!SpeechRecognitionAPI) {
      setMicPermission("unsupported");
      setMicNotice(
        "Voice recognition is not supported in this browser. Use Chrome/Edge for voice, or type your question below."
      );
      inputRef.current?.focus();
      return;
    }

    // Request explicit microphone permission before starting SpeechRecognition
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setMicPermission("granted");
      } catch (err) {
        const isDenied =
          err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
        setMicPermission(isDenied ? "denied" : "prompt");
        setMicNotice(
          isDenied
            ? "Microphone permission was denied. Allow mic access in browser site settings or use text input below."
            : "No microphone device was detected. Please connect a mic or type your question below."
        );
        inputRef.current?.focus();
        return;
      }
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let finalTranscript = "";

      recognition.onstart = () => {
        setVoiceState("listening");
        setInterimTranscript("");
      };

      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interim += transcript;
          }
        }
        setInterimTranscript((finalTranscript + " " + interim).trim());
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicPermission("denied");
          setMicNotice("Microphone access blocked. Allow microphone permission or type below.");
        } else if (event.error === "no-speech") {
          setMicNotice("No speech detected. Tap the microphone and speak clearly.");
        } else if (event.error !== "aborted") {
          setMicNotice(`Voice input error (${event.error}). You can type your question below.`);
        }
        setVoiceState("idle");
        setInterimTranscript("");
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        const spoken = finalTranscript.trim();
        setInterimTranscript("");
        if (spoken) {
          sendQuery(spoken);
        } else {
          setVoiceState((prev) => (prev === "listening" ? "idle" : prev));
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setMicNotice("Could not start speech recognition. Please type your question below.");
      setVoiceState("idle");
    }
  };

  const handleSubmitText = (e) => {
    e.preventDefault();
    if (!inputText.trim() || voiceState === "processing") return;
    sendQuery(inputText);
  };

  const handleClearChat = () => {
    stopSpeaking();
    stopListening();
    setMicNotice("");
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "assistant",
        text: "Conversation cleared. Ask me anything about your live FleetFlow vehicles, deliveries, drivers, or maintenance.",
        speechText: "Conversation cleared.",
        dataSource: "live_database",
        suggestions: INITIAL_PROMPTS,
      },
    ]);
  };

  return (
    <>
      {/* Floating AI Voice Assistant Launcher Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            whileHover={{ scale: 1.06, y: -2 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setIsOpen(true)}
            aria-label="Open FleetFlow AI Voice Assistant"
            data-testid="voice-assistant-launcher"
            className="fixed bottom-5 right-5 z-40 group flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full border border-[#D5BCFF]/80 shadow-[0_16px_40px_-8px_rgba(37,16,68,0.55)] backdrop-blur-xl text-white"
            style={{
              background: "linear-gradient(135deg, #251044 0%, #5424A8 55%, #8547E8 100%)",
            }}
          >
            <span className="relative flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-[#D5BCFF] via-[#A879F5] to-[#5424A8] shadow-[inset_0_2px_6px_rgba(255,255,255,0.65),0_4px_14px_rgba(133,71,232,0.5)]">
              <span className="absolute inset-0 rounded-full bg-[#A879F5] animate-ping opacity-30" />
              <Mic className="w-5 h-5 text-white relative z-10 drop-shadow" />
            </span>
            <span className="text-left leading-tight">
              <span className="block text-xs font-extrabold tracking-tight">FleetFlow AI</span>
              <span className="block text-[10px] text-[#E9DCFF] font-semibold">Voice Assistant</span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Expandable Glassmorphic AI Voice Assistant Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            initial={{ opacity: 0, y: 28, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-label="FleetFlow AI Voice Assistant"
            data-testid="voice-assistant-panel"
            className="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[420px] max-h-[86vh] sm:max-h-[640px] z-50 flex flex-col rounded-[28px] overflow-hidden border border-[#D5BCFF]/80 shadow-[0_28px_70px_-14px_rgba(37,16,68,0.48)] bg-[#F5F0FF]/92 backdrop-blur-2xl"
          >
            {/* Dark Purple & Light Lavender Gradient Header */}
            <div
              className="px-4 py-3.5 text-white flex items-center justify-between gap-3 shrink-0 border-b border-white/15"
              style={{
                background: "linear-gradient(135deg, #251044 0%, #5424A8 58%, #8547E8 100%)",
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#E9DCFF]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold tracking-tight truncate">
                    FleetFlow AI Voice Assistant
                  </h2>
                  <p className="text-[11px] text-[#E9DCFF]/90 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Connected to Live Fleet Database
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (ttsEnabled) stopSpeaking();
                    setTtsEnabled((v) => !v);
                  }}
                  title={ttsEnabled ? "Mute Voice Output" : "Enable Voice Output"}
                  aria-label={ttsEnabled ? "Mute voice responses" : "Enable voice responses"}
                  className="p-2 rounded-xl hover:bg-white/15 text-[#E9DCFF] transition"
                >
                  {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleClearChat}
                  title="Clear Conversation"
                  aria-label="Clear conversation"
                  className="p-2 rounded-xl hover:bg-white/15 text-[#E9DCFF] transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopListening();
                    stopSpeaking();
                    setIsOpen(false);
                  }}
                  title="Close Assistant"
                  aria-label="Close AI Voice Assistant"
                  className="p-2 rounded-xl hover:bg-white/15 text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 3D Interactive Microphone & Sound-Wave Stage */}
            <div className="px-4 py-3 bg-gradient-to-b from-[#E9DCFF]/65 to-white/40 border-b border-[#E9DCFF] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex items-center justify-center w-14 h-14 shrink-0">
                  {/* Animated Pulse Rings when Listening */}
                  {voiceState === "listening" && (
                    <>
                      <motion.span
                        animate={{ scale: [1, 1.55], opacity: [0.65, 0] }}
                        transition={{ repeat: Infinity, duration: 1.4, ease: "easeOut" }}
                        className="absolute inset-0 rounded-full bg-[#8547E8]"
                      />
                      <motion.span
                        animate={{ scale: [1, 1.35], opacity: [0.5, 0] }}
                        transition={{ repeat: Infinity, duration: 1.4, delay: 0.45, ease: "easeOut" }}
                        className="absolute inset-0 rounded-full bg-[#251044]"
                      />
                    </>
                  )}

                  {/* Orbiting Ring when Processing */}
                  {voiceState === "processing" && (
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
                      className="absolute -inset-1 rounded-full border-2 border-dashed border-[#8547E8]"
                    />
                  )}

                  {/* 3D Microphone Button */}
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={handleStartListening}
                    aria-label={voiceState === "listening" ? "Stop listening" : "Start voice command"}
                    data-testid="voice-mic-button"
                    className="relative z-10 w-12 h-12 rounded-full flex items-center justify-center text-white shadow-[inset_0_2px_6px_rgba(255,255,255,0.55),0_10px_22px_-6px_rgba(84,36,168,0.65)] transition"
                    style={{
                      background:
                        voiceState === "listening"
                          ? "linear-gradient(145deg, #F43F5E 0%, #8547E8 100%)"
                          : "linear-gradient(145deg, #A879F5 0%, #5424A8 55%, #251044 100%)",
                    }}
                  >
                    {voiceState === "listening" ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : micPermission === "denied" || micPermission === "unsupported" ? (
                      <MicOff className="w-5 h-5" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </motion.button>
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#251044]">
                    {voiceState === "listening"
                      ? "Listening to your voice..."
                      : voiceState === "processing"
                      ? "Analyzing FleetFlow data..."
                      : voiceState === "speaking"
                      ? "Speaking response..."
                      : "Tap mic or type below"}
                  </p>
                  <p className="text-[11px] text-[#5A467A] truncate">
                    {interimTranscript
                      ? `"${interimTranscript}"`
                      : voiceState === "listening"
                      ? "Ask about active vehicles, delays, or plates"
                      : micPermission === "unsupported"
                      ? "Text input active (Web Speech unavailable)"
                      : "English voice & text supported"}
                  </p>
                </div>
              </div>

              {/* Animated Sound Waves when Speaking / Listening */}
              <div className="flex items-center gap-1 h-9 px-2.5 rounded-2xl bg-white/75 border border-[#D5BCFF]/80 shrink-0">
                {WAVE_BARS.map((heightRatio, idx) => {
                  const isAnimating = voiceState === "speaking" || voiceState === "listening";
                  return (
                    <motion.span
                      key={idx}
                      animate={
                        isAnimating
                          ? {
                              scaleY: [0.28, heightRatio, 0.35, heightRatio * 0.85, 0.28],
                            }
                          : { scaleY: 0.24 }
                      }
                      transition={
                        isAnimating
                          ? {
                              repeat: Infinity,
                              duration: voiceState === "speaking" ? 0.75 : 1.05,
                              delay: idx * 0.08,
                              ease: "easeInOut",
                            }
                          : { duration: 0.2 }
                      }
                      className="w-1 h-6 rounded-full origin-center"
                      style={{
                        background:
                          voiceState === "speaking"
                            ? "linear-gradient(180deg, #8547E8, #251044)"
                            : voiceState === "listening"
                            ? "linear-gradient(180deg, #F43F5E, #8547E8)"
                            : "#C4B5FD",
                      }}
                    />
                  );
                })}
                {voiceState === "speaking" && (
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    title="Stop speaking"
                    className="ml-1 text-[10px] font-bold text-[#5424A8] hover:underline"
                  >
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Microphone Permission / Error Notice */}
            {micNotice && (
              <div className="mx-3 mt-2.5 px-3 py-2 rounded-2xl bg-amber-50/95 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2 shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span className="flex-1">{micNotice}</span>
              </div>
            )}

            {/* Chat Conversation History */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3"
            >
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                        isUser
                          ? "text-white rounded-br-md"
                          : msg.isError
                          ? "bg-rose-50 text-rose-800 border border-rose-200 rounded-bl-md"
                          : "bg-white/95 text-[#251044] border border-[#E9DCFF] rounded-bl-md"
                      }`}
                      style={
                        isUser
                          ? { background: "linear-gradient(135deg, #5424A8 0%, #8547E8 100%)" }
                          : undefined
                      }
                    >
                      {!isUser && (
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5424A8]">
                            <Bot className="w-3 h-3" /> FleetFlow AI
                          </span>
                          {msg.dataSource && msg.dataSource !== "error" && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#F5F0FF] text-[#5424A8] border border-[#E9DCFF]">
                              <Database className="w-2.5 h-2.5" />
                              {msg.dataSource === "live_database_not_found" ? "DB Checked (0 Match)" : "Live DB"}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="whitespace-pre-line">{formatBoldSegments(msg.text)}</div>

                      {/* Structured Live Data Cards */}
                      {msg.cards && msg.cards.length > 0 && (
                        <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                          {msg.cards.map((card, i) => (
                            <div
                              key={i}
                              className="p-2 rounded-xl bg-[#F5F0FF]/90 border border-[#E9DCFF]"
                            >
                              <p className="text-[10px] font-semibold text-[#8470A6] truncate">{card.label}</p>
                              <p className="text-[11px] font-extrabold text-[#251044] truncate">{card.value}</p>
                              {card.sub && (
                                <p className="text-[10px] text-[#5A467A] truncate">{card.sub}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Footer Actions (Replay TTS + Route Navigation) */}
                      {!isUser && (msg.speechText || msg.actionLink) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-1.5 border-t border-[#F5F0FF]">
                          {msg.speechText && speechSynthesisSupported && (
                            <button
                              type="button"
                              onClick={() => speakResponse(msg.speechText)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#8547E8] hover:text-[#5424A8]"
                            >
                              <Volume2 className="w-3 h-3" /> Read Aloud
                            </button>
                          )}
                          {msg.actionLink && (
                            <button
                              type="button"
                              onClick={() => {
                                navigate(msg.actionLink.to);
                              }}
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#5424A8] hover:underline ml-auto"
                            >
                              {msg.actionLink.label} <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Contextual Prompt Chips on Latest Assistant Message */}
                    {!isUser &&
                      msg.id === messages[messages.length - 1]?.id &&
                      msg.suggestions &&
                      msg.suggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {msg.suggestions.slice(0, 3).map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => sendQuery(sug)}
                              className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-[#E9DCFF] border border-[#D5BCFF] text-[10px] font-bold text-[#5424A8] transition"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      )}
                  </motion.div>
                );
              })}

              {voiceState === "processing" && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white/90 border border-[#E9DCFF] w-fit text-xs text-[#5A467A]">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#8547E8] animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#8547E8] animate-bounce [animation-delay:120ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5424A8] animate-bounce [animation-delay:240ms]" />
                  </span>
                  Checking live FleetFlow database...
                </div>
              )}
            </div>

            {/* Text Input Fallback Bar */}
            <form
              onSubmit={handleSubmitText}
              className="p-3 bg-white/85 border-t border-[#E9DCFF] flex items-center gap-2 shrink-0"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask FleetFlow (e.g. 'Show me delayed deliveries')"
                aria-label="Ask FleetFlow AI Voice Assistant"
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#F5F0FF] border border-[#E9DCFF] focus:bg-white focus:border-[#8547E8] outline-none text-xs font-medium text-[#251044] placeholder:text-[#8470A6]"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || voiceState === "processing"}
                aria-label="Send message"
                className="btn-violet p-2.5 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
