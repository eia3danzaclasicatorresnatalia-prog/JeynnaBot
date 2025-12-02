
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { startLiveSession } from '../services/gemini';
import { decode, decodeAudioData, encode } from '../utils/helpers';
// FIX: The LiveConnection type is not exported from @google/genai.
import { type LiveServerMessage, type Blob } from '@google/genai';

interface Transcript {
    id: number;
    user: string;
    model: string;
}

export const LiveView: React.FC = () => {
    const [isSessionActive, setIsSessionActive] = useState(false);
    const [transcripts, setTranscripts] = useState<Transcript[]>([]);
    const [currentInput, setCurrentInput] = useState('');
    const [currentOutput, setCurrentOutput] = useState('');
    const [error, setError] = useState('');
    
    // FIX: The LiveConnection type is not exported. Use ReturnType to infer the session promise type.
    const sessionPromiseRef = useRef<ReturnType<typeof startLiveSession> | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const inputAudioContextRef = useRef<AudioContext | null>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const nextStartTimeRef = useRef<number>(0);
    const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

    const stopSession = useCallback(() => {
        if(sessionPromiseRef.current){
            sessionPromiseRef.current.then(session => session.close());
            sessionPromiseRef.current = null;
        }
        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(track => track.stop());
            mediaStreamRef.current = null;
        }
        if (scriptProcessorRef.current) {
            scriptProcessorRef.current.disconnect();
            scriptProcessorRef.current = null;
        }
        if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
            inputAudioContextRef.current.close();
            inputAudioContextRef.current = null;
        }
        if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
             outputAudioContextRef.current.close();
            outputAudioContextRef.current = null;
        }
        audioSourcesRef.current.forEach(source => source.stop());
        audioSourcesRef.current.clear();
        setIsSessionActive(false);
    }, []);

    const startSession = async () => {
        setError('');
        if (isSessionActive) {
            stopSession();
            return;
        }
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaStreamRef.current = stream;
            
            setIsSessionActive(true);
            setTranscripts([]);
            setCurrentInput('');
            setCurrentOutput('');

            inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            nextStartTimeRef.current = 0;


            sessionPromiseRef.current = startLiveSession({
                onopen: () => {
                    const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
                    scriptProcessorRef.current = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
                    
                    scriptProcessorRef.current.onaudioprocess = (audioProcessingEvent) => {
                        const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                        const pcmBlob: Blob = {
                            data: encode(new Uint8Array(new Int16Array(inputData.map(x => x * 32768)).buffer)),
                            mimeType: 'audio/pcm;rate=16000',
                        };
                        sessionPromiseRef.current?.then((session) => {
                            session.sendRealtimeInput({ media: pcmBlob });
                        });
                    };
                    
                    source.connect(scriptProcessorRef.current);
                    scriptProcessorRef.current.connect(inputAudioContextRef.current!.destination);
                },
                onmessage: async (message: LiveServerMessage) => {
                    if (message.serverContent?.inputTranscription) {
                        setCurrentInput(prev => prev + message.serverContent.inputTranscription.text);
                    }
                    if (message.serverContent?.outputTranscription) {
                        setCurrentOutput(prev => prev + message.serverContent.outputTranscription.text);
                    }
                    
                    const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
                    if (base64Audio && outputAudioContextRef.current) {
                        const outputCtx = outputAudioContextRef.current;
                        nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
                        const audioBuffer = await decodeAudioData(decode(base64Audio), outputCtx, 24000, 1);
                        const source = outputCtx.createBufferSource();
                        source.buffer = audioBuffer;
                        source.connect(outputCtx.destination);
                        source.addEventListener('ended', () => audioSourcesRef.current.delete(source));
                        source.start(nextStartTimeRef.current);
                        nextStartTimeRef.current += audioBuffer.duration;
                        audioSourcesRef.current.add(source);
                    }
                    
                    if (message.serverContent?.turnComplete) {
                        setCurrentInput(prevInput => {
                            setCurrentOutput(prevOutput => {
                                setTranscripts(prevTranscripts => [...prevTranscripts, {id: Date.now(), user: prevInput, model: prevOutput}]);
                                return '';
                            });
                            return '';
                        });
                    }
                },
                onerror: (e: ErrorEvent) => {
                    console.error("Live session error:", e);
                    setError("Ocurrió un error durante la sesión.");
                    stopSession();
                },
                onclose: () => {
                    stopSession();
                },
            });

        } catch (err) {
            console.error("Failed to get user media", err);
            setError("No se pudo acceder al micrófono. Por favor, revisa los permisos.");
            setIsSessionActive(false);
        }
    };
    
    useEffect(() => {
        // Cleanup on component unmount
        return () => {
            stopSession();
        };
    }, [stopSession]);

    return (
        <div className="h-full w-full overflow-y-auto bg-white dark:bg-gray-800 rounded-lg">
            <div className="min-h-full flex flex-col items-center justify-center p-6 text-center">
                <div className="w-full max-w-3xl flex flex-col items-center">
                    <h2 className="text-3xl font-bold mb-4 text-gray-900 dark:text-white">Conversación en Vivo</h2>
                    <p className="text-gray-600 dark:text-gray-400 mb-8">Habla directamente con JeynaaBot y obtén respuestas de voz instantáneas. Presiona el botón para comenzar.</p>

                    <button
                        onClick={startSession}
                        className={`px-8 py-4 rounded-full text-lg font-semibold text-white transition-all duration-300 flex items-center justify-center mx-auto mb-8 ${
                            isSessionActive 
                            ? 'bg-red-600 hover:bg-red-500' 
                            : 'bg-green-600 hover:bg-green-500'
                        }`}
                    >
                        {isSessionActive ? 'Detener Conversación' : 'Iniciar Conversación'}
                    </button>
                    
                    {error && <p className="text-red-500 dark:text-red-400 mb-4">{error}</p>}
                    
                    <div className="w-full text-left bg-gray-100 dark:bg-gray-900/50 rounded-lg p-4 h-64 sm:h-96 overflow-y-auto border border-gray-200 dark:border-gray-700">
                        {!isSessionActive && transcripts.length === 0 && (
                            <div className="flex items-center justify-center h-full text-gray-500">
                                Tu conversación aparecerá aquí...
                            </div>
                        )}
                        {transcripts.map((t, i) => (
                            <div key={t.id}>
                                <p><strong className="text-blue-600 dark:text-blue-400">Tú:</strong> {t.user}</p>
                                <p className="mt-1 mb-4"><strong className="text-teal-600 dark:text-teal-300">JeynaaBot:</strong> {t.model}</p>
                            </div>
                        ))}
                        {isSessionActive && (
                            <div>
                                <p><strong className="text-blue-600 dark:text-blue-400">Tú:</strong> {currentInput}<span className="inline-block w-2 h-2 ml-1 bg-blue-400 rounded-full animate-pulse"></span></p>
                                 {currentOutput && <p className="mt-1"><strong className="text-teal-600 dark:text-teal-300">JeynaaBot:</strong> {currentOutput}<span className="inline-block w-2 h-2 ml-1 bg-teal-300 rounded-full animate-pulse"></span></p>}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
