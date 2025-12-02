
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { type ChatMessage, type ChatPart, type ChatSession } from '../types';
import { startChat, sendMessageStream, generateSpeech } from '../services/gemini';
import { fileToBase64, decode, decodeAudioData } from '../utils/helpers';
import { PaperclipIcon, SendIcon, PlayIcon, StopIcon, SpeakerOnIcon, SpeakerOffIcon, CameraIcon, HistoryIcon, PlusIcon, TrashIcon } from './icons';

const CHAT_HISTORY_KEY = 'jeynaabot_chat_history'; // Legacy key for migration
const ALL_SESSIONS_KEY = 'jeynaabot_sessions';
const AUTO_SPEAK_KEY = 'jeynaabot_auto_speak';

interface SavedSession {
  id: string;
  timestamp: number;
  title: string;
  messages: ChatMessage[];
}

// Helper to convert data URL to File object
const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) {
      throw new Error('Invalid data URL');
    }
    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while(n--){
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, {type:mime});
}


// Helper hook to track the previous value of a prop or state
function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref.current;
}

const Message: React.FC<{ message: ChatMessage; isAutoSpeakEnabled: boolean; }> = ({ message, isAutoSpeakEnabled }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioData, setAudioData] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const wasGenerating = usePrevious(message.isGenerating);
  const fullText = message.parts.map(p => p.text || '').join('');

  const playAudio = useCallback(async (base64Audio: string) => {
    if (audioSourceRef.current) {
      try { audioSourceRef.current.stop(0); } catch (e) { /* ignore */ }
    }
    
    setIsPlaying(true);
    try {
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      const audioBuffer = await decodeAudioData(decode(base64Audio), audioContextRef.current, 24000, 1);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      audioSourceRef.current = source;
      source.onended = () => {
        setIsPlaying(false);
        audioSourceRef.current = null;
      };
      source.start(0);
    } catch (error) {
      console.error("Error playing audio:", error);
      setIsPlaying(false);
    }
  }, []);

  // Effect to pre-fetch audio when the message is complete, and auto-play if enabled.
  useEffect(() => {
    if (wasGenerating && !message.isGenerating && message.role === 'model' && fullText) {
      generateSpeech(fullText)
        .then(base64Audio => {
          setAudioData(base64Audio);
          if (isAutoSpeakEnabled) {
            playAudio(base64Audio);
          }
        })
        .catch(error => console.error("Failed to pre-fetch audio:", error));
    }
  }, [wasGenerating, message.isGenerating, message.role, fullText, isAutoSpeakEnabled, playAudio]);

  // Cleanup effect
  useEffect(() => {
    return () => {
      if (audioSourceRef.current) {
        audioSourceRef.current.onended = null;
        try { audioSourceRef.current.stop(0); } catch (e) { /* ignore */ }
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
    };
  }, []);

  const handlePlayStopClick = async () => {
    if (isPlaying && audioSourceRef.current) {
      try { audioSourceRef.current.stop(0); } catch (e) { /* ignore */ }
      return;
    }

    if (audioData) {
      await playAudio(audioData);
    } else if (fullText) {
      // Fallback for old messages or if pre-fetch failed
      setIsPlaying(true); // Immediate visual feedback
      try {
        const base64Audio = await generateSpeech(fullText);
        setAudioData(base64Audio);
        await playAudio(base64Audio);
      } catch (error) {
        console.error("Error generating/playing audio:", error);
        setIsPlaying(false);
      }
    }
  };

  const renderPart = (part: ChatPart, index: number) => {
    if (part.text) {
      const textSegments = part.text.split(/(\*+.*?\*+)/g).filter(Boolean);
      return (
        <p key={index} className="whitespace-pre-wrap break-words">
          {textSegments.map((segment, i) => {
            if (segment.startsWith('**') && segment.endsWith('**')) {
              return <strong key={i}>{segment.slice(2, -2)}</strong>;
            }
            if (segment.startsWith('*') && segment.endsWith('*')) {
              return <em key={i}>{segment.slice(1, -1)}</em>;
            }
            return <span key={i}>{segment}</span>;
          })}
        </p>
      );
    }
    if (part.inlineData) {
      const url = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      if (part.inlineData.mimeType.startsWith('image/')) {
        return <img key={index} src={url} alt="User upload" className="mt-2 rounded-lg max-w-xs" />;
      }
      if (part.inlineData.mimeType.startsWith('video/')) {
        return <video key={index} src={url} controls className="mt-2 rounded-lg max-w-xs" />;
      }
    }
    return null;
  };

  return (
    <div className={`flex my-4 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
      <div className={`p-3 sm:p-4 rounded-2xl max-w-[85%] sm:max-w-2xl overflow-hidden break-words ${message.role === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-gray-200 dark:bg-gray-700 rounded-bl-none'}`}>
        {message.parts.map(renderPart)}
        {message.role === 'model' && !message.isGenerating && fullText && (
          <button 
            onClick={handlePlayStopClick}
            className="mt-2 p-1.5 bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 dark:hover:bg-gray-500 rounded-full transition-colors"
            aria-label={isPlaying ? 'Detener audio' : 'Reproducir audio'}
          >
            {isPlaying ? <StopIcon className="w-4 h-4 text-gray-800 dark:text-white" /> : <PlayIcon className="w-4 h-4 text-gray-800 dark:text-white" />}
          </button>
        )}
         {message.isGenerating && <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse mt-2"></div>}
      </div>
    </div>
  );
};

export const ChatView: React.FC = () => {
    const [sessions, setSessions] = useState<SavedSession[]>([]);
    const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
    const [chatSession, setChatSession] = useState<ChatSession | null>(null);
    const [userInput, setUserInput] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isAutoSpeakEnabled, setIsAutoSpeakEnabled] = useState(() => localStorage.getItem(AUTO_SPEAK_KEY) === 'true');
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const [cameraError, setCameraError] = useState('');
    const [showHistory, setShowHistory] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const videoStreamRef = useRef<MediaStream | null>(null);


    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(scrollToBottom, [chatSession?.history]);

    // Initialization: Load sessions, handle migration, start chat
    useEffect(() => {
        try {
            const storedSessions = localStorage.getItem(ALL_SESSIONS_KEY);
            let loadedSessions: SavedSession[] = storedSessions ? JSON.parse(storedSessions) : [];

            // Legacy Migration: If no new sessions but old history exists, convert it
            const oldHistoryJSON = localStorage.getItem(CHAT_HISTORY_KEY);
            if (loadedSessions.length === 0 && oldHistoryJSON) {
                const oldHistory: ChatMessage[] = JSON.parse(oldHistoryJSON);
                if (oldHistory.length > 0) {
                     const migratedSession: SavedSession = {
                        id: Date.now().toString(),
                        timestamp: Date.now(),
                        title: 'Conversación guardada',
                        messages: oldHistory
                    };
                    loadedSessions.push(migratedSession);
                    // Clear old key to finish migration
                    localStorage.removeItem(CHAT_HISTORY_KEY);
                }
            }

            // Ensure at least one session exists
            if (loadedSessions.length === 0) {
                const newId = Date.now().toString();
                loadedSessions.push({
                    id: newId,
                    timestamp: Date.now(),
                    title: 'Nueva conversación',
                    messages: []
                });
            }

            setSessions(loadedSessions);
            
            // Activate the most recent session (last in array)
            const sessionToLoad = loadedSessions[loadedSessions.length - 1];
            setActiveSessionId(sessionToLoad.id);
            
            // Initialize Chat SDK
            const cleanHistory = sessionToLoad.messages
                .filter(m => !m.isGenerating)
                .map(m => ({
                    role: m.role,
                    parts: m.parts.map(p => ({ text: p.text, inlineData: p.inlineData }))
                })) as ChatMessage[];
            
            const chat = startChat(cleanHistory);
            setChatSession({ chat, history: sessionToLoad.messages });

        } catch (error) {
            console.error("Failed to initialize sessions:", error);
            // Fallback
            const newId = Date.now().toString();
            const initialSession = { id: newId, timestamp: Date.now(), title: 'Nueva conversación', messages: [] };
            setSessions([initialSession]);
            setActiveSessionId(newId);
            const chat = startChat([]);
            setChatSession({ chat, history: [] });
        }
    }, []);

    // Effect: Update the active session in 'sessions' state whenever chat history changes, and sync to localStorage
    useEffect(() => {
        if (!activeSessionId || !chatSession) return;

        setSessions(prevSessions => {
            const index = prevSessions.findIndex(s => s.id === activeSessionId);
            if (index === -1) return prevSessions;

            const currentSession = prevSessions[index];
            
            // Only update if history length changed or last message changed (optimization)
            if (currentSession.messages === chatSession.history) return prevSessions;

            const updatedSession = { 
                ...currentSession, 
                messages: chatSession.history,
                timestamp: Date.now()
            };

            // Auto-generate title from first user message if title is default
            if (updatedSession.title === 'Nueva conversación' || updatedSession.title === 'Conversación guardada') {
                const firstUserMsg = chatSession.history.find(m => m.role === 'user');
                if (firstUserMsg && firstUserMsg.parts[0].text) {
                    updatedSession.title = firstUserMsg.parts[0].text.slice(0, 40) + (firstUserMsg.parts[0].text.length > 40 ? '...' : '');
                }
            }

            const newSessions = [...prevSessions];
            newSessions[index] = updatedSession;
            
            // Save to localStorage
            localStorage.setItem(ALL_SESSIONS_KEY, JSON.stringify(newSessions));
            
            return newSessions;
        });
    }, [chatSession?.history, activeSessionId]);


    const handleCloseCamera = useCallback(() => {
        if (videoStreamRef.current) {
            videoStreamRef.current.getTracks().forEach(track => track.stop());
        }
        setIsCameraOpen(false);
        setCapturedImage(null);
        setCameraError('');
    }, []);

    useEffect(() => {
      return () => {
        if (videoStreamRef.current) {
            videoStreamRef.current.getTracks().forEach(track => track.stop());
        }
      }
    }, []);

    const handleOpenCamera = async () => {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: true });
                videoStreamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
                setIsCameraOpen(true);
            } catch (err) {
                console.error("Error accessing camera: ", err);
                setCameraError("No se pudo acceder a la cámara. Revisa los permisos en tu navegador.");
                setIsCameraOpen(true); 
            }
        } else {
            setCameraError("Tu navegador no soporta el acceso a la cámara.");
            setIsCameraOpen(true);
        }
    };

    const handleTakePicture = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const context = canvas.getContext('2d');
            context?.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
            const dataUrl = canvas.toDataURL('image/jpeg');
            setCapturedImage(dataUrl);
        }
    };
    
    const handleRetakePicture = () => {
        setCapturedImage(null);
    };

    const handleUsePicture = () => {
        if (capturedImage) {
            const imageFile = dataURLtoFile(capturedImage, `captura-${Date.now()}.jpg`);
            setFile(imageFile);
            handleCloseCamera();
        }
    };

    const toggleAutoSpeak = () => {
        setIsAutoSpeakEnabled(prev => {
            const newState = !prev;
            localStorage.setItem(AUTO_SPEAK_KEY, String(newState));
            return newState;
        });
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setFile(e.target.files[0]);
        }
    };

    const createNewSession = () => {
        // Create a new session object
        const newId = Date.now().toString();
        const newSession: SavedSession = {
            id: newId,
            timestamp: Date.now(),
            title: 'Nueva conversación',
            messages: []
        };

        // Add to state and save
        const newSessions = [...sessions, newSession];
        setSessions(newSessions);
        localStorage.setItem(ALL_SESSIONS_KEY, JSON.stringify(newSessions));
        
        // Activate it
        setActiveSessionId(newId);
        
        // Start fresh SDK chat
        const chat = startChat([]);
        setChatSession({ chat, history: [] });
    };

    const loadSession = (sessionId: string) => {
        const session = sessions.find(s => s.id === sessionId);
        if (!session) return;
        
        // Initialize SDK with saved messages
        const cleanHistory = session.messages
            .filter(m => !m.isGenerating)
            .map(m => ({
                role: m.role,
                parts: m.parts.map(p => ({ text: p.text, inlineData: p.inlineData }))
            })) as ChatMessage[];
            
        const chat = startChat(cleanHistory);
        setChatSession({ chat, history: session.messages });
        setActiveSessionId(sessionId);
        setShowHistory(false);
    };

    const deleteSession = (e: React.MouseEvent, sessionId: string) => {
        e.stopPropagation(); // Prevent loading the session when clicking delete
        
        // If deleting active session, create a new one first if it's the only one, or switch
        let newSessions = sessions.filter(s => s.id !== sessionId);
        
        if (newSessions.length === 0) {
             const newId = Date.now().toString();
             newSessions = [{
                id: newId,
                timestamp: Date.now(),
                title: 'Nueva conversación',
                messages: []
             }];
        }
        
        setSessions(newSessions);
        localStorage.setItem(ALL_SESSIONS_KEY, JSON.stringify(newSessions));

        if (activeSessionId === sessionId) {
            // We deleted the active session, switch to the last available
            const lastSession = newSessions[newSessions.length - 1];
            loadSession(lastSession.id);
        }
    };
    
    const handleSend = async () => {
        if (!userInput.trim() && !file) return;
        if (!chatSession) return;

        setIsLoading(true);

        const messageParts: ChatPart[] = [];
        if (userInput.trim()) {
            messageParts.push({ text: userInput });
        }
        if (file) {
            const base64Data = await fileToBase64(file);
            messageParts.push({
                inlineData: {
                    mimeType: file.type,
                    data: base64Data,
                }
            });
        }

        const userMessage: ChatMessage = { role: 'user', parts: messageParts };

        setChatSession(prev => prev ? {
            ...prev,
            history: [
                ...prev.history,
                userMessage,
                { role: 'model', parts: [{ text: '' }], isGenerating: true }
            ]
        } : null);

        setUserInput('');
        setFile(null);
        if(fileInputRef.current) fileInputRef.current.value = '';

        try {
            const stream = await sendMessageStream(chatSession.chat, messageParts);
            
            for await (const chunk of stream) {
                const chunkText = chunk.text;
                setChatSession(prev => {
                    if (!prev) return null;
                    const newHistory = [...prev.history];
                    const lastMessage = newHistory[newHistory.length - 1];
                    if (lastMessage && lastMessage.role === 'model') {
                        lastMessage.parts[0].text = (lastMessage.parts[0].text || '') + chunkText;
                    }
                    return { ...prev, history: newHistory };
                });
            }

        } catch (error) {
            console.error("Error sending message:", error);
            setChatSession(prev => prev ? {
                ...prev,
                history: [...prev.history, { role: 'model', parts: [{ text: 'Lo siento, he encontrado un error. Intenta iniciar un chat nuevo.' }] }]
            } : null);
        } finally {
            setIsLoading(false);
            setChatSession(prev => {
                if (!prev) return null;
                const newHistory = [...prev.history];
                const lastMessage = newHistory[newHistory.length - 1];
                if (lastMessage && lastMessage.role === 'model') {
                    lastMessage.isGenerating = false;
                }
                return { ...prev, history: newHistory };
            });
        }
    };

    return (
        <div className="flex flex-col h-full bg-white dark:bg-gray-800 rounded-lg overflow-hidden relative">
            {/* Header for Chat Controls */}
            <div className="flex justify-between items-center px-4 py-3 bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700 flex-shrink-0 z-10">
                <button 
                    onClick={() => setShowHistory(true)}
                    className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors font-medium text-sm"
                >
                    <HistoryIcon className="w-5 h-5" />
                    <span className="hidden sm:inline">Historial</span>
                </button>
                <button 
                    type="button"
                    onClick={createNewSession}
                    className="flex items-center gap-2 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors font-medium text-sm"
                >
                    <PlusIcon className="w-5 h-5" />
                    <span>Nuevo Chat</span>
                </button>
            </div>

            {/* History Modal */}
            {showHistory && (
                <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-start">
                    <div className="w-full sm:w-80 bg-white dark:bg-gray-800 h-full shadow-2xl flex flex-col animate-in slide-in-from-left duration-300">
                        <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                            <h3 className="font-bold text-lg dark:text-white">Mis Conversaciones</h3>
                            <button onClick={() => setShowHistory(false)} className="text-gray-500 hover:text-gray-900 dark:hover:text-white">
                                <span className="text-2xl">&times;</span>
                            </button>
                        </div>
                        <div className="flex-1 p-2 overflow-y-auto">
                            {sessions.slice().reverse().map((session) => (
                                <div key={session.id} className="mb-2 group relative">
                                    <button 
                                        onClick={() => loadSession(session.id)}
                                        className={`w-full text-left p-3 rounded-lg border transition-all ${
                                            activeSessionId === session.id 
                                            ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800' 
                                            : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                                        }`}
                                    >
                                        <div className={`font-medium truncate pr-6 ${activeSessionId === session.id ? 'text-blue-700 dark:text-blue-300' : 'text-gray-900 dark:text-white'}`}>
                                            {session.title || "Conversación sin título"}
                                        </div>
                                        <div className="text-xs text-gray-500 mt-1">
                                            {new Date(session.timestamp).toLocaleDateString()} &middot; {new Date(session.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                        </div>
                                    </button>
                                    <button 
                                        onClick={(e) => deleteSession(e, session.id)}
                                        className="absolute right-2 top-3 p-1 text-gray-400 hover:text-red-500 dark:hover:text-red-400 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Eliminar conversación"
                                    >
                                        <TrashIcon className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                         <div className="p-4 border-t border-gray-200 dark:border-gray-700 text-center">
                            <button 
                                onClick={createNewSession}
                                className="w-full py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
                            >
                                Iniciar Nueva Conversación
                            </button>
                        </div>
                    </div>
                    {/* Click outside to close */}
                    <div className="flex-1" onClick={() => setShowHistory(false)}></div>
                </div>
            )}

            {isCameraOpen && (
                <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-4 max-w-3xl w-full">
                        <h3 className="text-xl font-bold mb-4 text-center text-gray-900 dark:text-white">Tomar Foto</h3>
                        {cameraError ? (
                            <div className="text-center text-red-500 p-8">
                                <p>{cameraError}</p>
                                <button onClick={handleCloseCamera} className="mt-4 bg-gray-600 text-white font-semibold px-4 py-2 rounded-lg hover:bg-gray-500">Cerrar</button>
                            </div>
                        ) : (
                            <>
                                <div className="relative aspect-video bg-black rounded-md overflow-hidden">
                                    {capturedImage ? (
                                        <img src={capturedImage} alt="Captura" className="w-full h-full object-contain" />
                                    ) : (
                                        <video ref={videoRef} autoPlay playsInline className="w-full h-full"></video>
                                    )}
                                </div>
                                <canvas ref={canvasRef} className="hidden"></canvas>
                                <div className="mt-4 flex justify-center gap-4">
                                    {!capturedImage ? (
                                        <>
                                            <button onClick={handleTakePicture} className="bg-blue-600 text-white font-semibold px-4 py-2 rounded-lg hover:bg-blue-500">Tomar Foto</button>
                                            <button onClick={handleCloseCamera} className="bg-gray-600 text-white font-semibold px-4 py-2 rounded-lg hover:bg-gray-500">Cancelar</button>
                                        </>
                                    ) : (
                                        <>
                                            <button onClick={handleUsePicture} className="bg-green-600 text-white font-semibold px-4 py-2 rounded-lg hover:bg-green-500">Usar Foto</button>
                                            <button onClick={handleRetakePicture} className="bg-yellow-600 text-white font-semibold px-4 py-2 rounded-lg hover:bg-yellow-500">Volver a Tomar</button>
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
            <div className="flex-1 p-2 sm:p-6 overflow-y-auto">
                {chatSession?.history.map((msg, index) => (
                    <Message key={index} message={msg} isAutoSpeakEnabled={isAutoSpeakEnabled} />
                ))}
                 <div ref={messagesEndRef} className="h-4" />
            </div>
            <div className="p-2 sm:p-4 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 z-10">
                {file && (
                    <div className="mb-2 text-sm text-gray-500 dark:text-gray-400">
                        Adjunto: {file.name}
                        <button onClick={() => {
                            setFile(null);
                            if(fileInputRef.current) fileInputRef.current.value = '';
                        }} className="ml-2 text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300">[quitar]</button>
                    </div>
                )}
                <div className="flex items-center bg-gray-100 dark:bg-gray-700 rounded-lg p-2">
                    <button onClick={handleOpenCamera} className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white" aria-label="Tomar foto">
                        <CameraIcon />
                    </button>
                    <button onClick={() => fileInputRef.current?.click()} className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white" aria-label="Adjuntar archivo">
                        <PaperclipIcon />
                    </button>
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        className="hidden"
                        accept="image/*,video/*"
                    />
                    <textarea
                        value={userInput}
                        onChange={(e) => setUserInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                        placeholder="Pregúntale a JeynaaBot..."
                        className="flex-1 bg-transparent border-none focus:ring-0 resize-none text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 px-2"
                        rows={1}
                        disabled={isLoading}
                    />
                    <button 
                      onClick={toggleAutoSpeak} 
                      className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                      aria-label={isAutoSpeakEnabled ? 'Desactivar lectura automática' : 'Activar lectura automática'}>
                      {isAutoSpeakEnabled ? <SpeakerOnIcon /> : <SpeakerOffIcon />}
                    </button>
                    <button onClick={handleSend} disabled={isLoading || (!userInput.trim() && !file)} className="p-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white disabled:opacity-50 disabled:cursor-not-allowed" aria-label="Enviar mensaje">
                        <SendIcon />
                    </button>
                </div>
            </div>
        </div>
    );
};
