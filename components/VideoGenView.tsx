


import React, { useState, useEffect, useCallback } from 'react';
import { generateVideo, checkVideoStatus } from '../services/gemini';
import { type VeoOperation } from '../types';

const LOADING_MESSAGES = [
    "Calentando las cámaras virtuales...",
    "Dirigiendo a los actores digitales...",
    "Renderizando los primeros cuadros...",
    "Aplicando efectos especiales...",
    "Esto puede tardar unos minutos, ¡espera!",
    "Finalizando la edición del video...",
    "Casi listo, solo puliendo el lente...",
];

export const VideoGenView: React.FC = () => {
    const [prompt, setPrompt] = useState('');
    const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
    const [videoUrl, setVideoUrl] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [isKeySelected, setIsKeySelected] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState(LOADING_MESSAGES[0]);

    const checkApiKey = useCallback(async () => {
      if(window.aistudio && await window.aistudio.hasSelectedApiKey()){
        setIsKeySelected(true);
      }
    }, []);
    
    useEffect(() => {
        checkApiKey();
    }, [checkApiKey]);

    useEffect(() => {
        let interval: any;
        if (isLoading) {
            interval = setInterval(() => {
                setLoadingMessage(prev => {
                    const currentIndex = LOADING_MESSAGES.indexOf(prev);
                    const nextIndex = (currentIndex + 1) % LOADING_MESSAGES.length;
                    return LOADING_MESSAGES[nextIndex];
                });
            }, 3000);
        }
        return () => clearInterval(interval);
    }, [isLoading]);

    const handleSelectKey = async () => {
        if(window.aistudio){
            await window.aistudio.openSelectKey();
            // Assume success and update UI immediately to avoid race conditions
            setIsKeySelected(true);
        }
    };

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            setError('Por favor, ingresa una descripción.');
            return;
        }
        setIsLoading(true);
        setError('');
        setVideoUrl('');
        setLoadingMessage(LOADING_MESSAGES[0]);

        try {
            let operation: VeoOperation = await generateVideo(prompt, aspectRatio);
            
            while (!operation.done) {
                await new Promise(resolve => setTimeout(resolve, 10000)); // Poll every 10 seconds
                try {
                    operation = await checkVideoStatus(operation);
                } catch(pollError: any){
                    // If polling fails due to invalid API key, prompt user to select again.
                    if (pollError.message?.includes("Requested entity was not found")) {
                        setError("La Clave de API no es válida o ha expirado. Por favor, selecciona una nueva.");
                        setIsKeySelected(false);
                        setIsLoading(false);
                        return;
                    }
                    throw pollError; // re-throw other errors
                }
            }

            const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
            if (downloadLink && process.env.API_KEY) {
                // Fetch the video blob to create a playable URL
                const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
                if (!response.ok) {
                  throw new Error(`Failed to fetch video: ${response.statusText}`);
                }
                const videoBlob = await response.blob();
                const url = URL.createObjectURL(videoBlob);
                setVideoUrl(url);
            } else {
                throw new Error('Video generation finished, but no URI was found.');
            }

        } catch (err: any) {
            console.error(err);
            // Don't prefix with generic error if it is our specific validation message
            if (err.message && err.message.includes("JeynaaBot")) {
                setError(err.message);
            } else {
                setError(`Error al generar el video: ${err.message}. Por favor, intenta de nuevo.`);
            }
            
            if (err.message?.includes("API Key is invalid")) {
              setIsKeySelected(false);
            }
        } finally {
            setIsLoading(false);
        }
    };
    
    if (!isKeySelected) {
        return (
             <div className="h-full w-full overflow-y-auto bg-white dark:bg-gray-800 rounded-lg">
                <div className="min-h-full flex flex-col items-center justify-center p-6 text-center">
                     <h2 className="text-3xl font-bold mb-4 text-gray-900 dark:text-white">Generación de Video con Veo</h2>
                     <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-md">Para generar videos, necesitas seleccionar una clave de API de Google AI Studio. Esto habilita el acceso al potente modelo Veo.</p>
                     {error && <p className="text-red-500 dark:text-red-400 my-4">{error}</p>}
                     <button onClick={handleSelectKey} className="bg-green-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-green-500 transition-colors">
                         Seleccionar Clave de API
                     </button>
                     <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-sm text-gray-500 mt-4 hover:underline">
                         Aprende más sobre la facturación
                     </a>
                </div>
            </div>
        )
    }

    return (
        <div className="h-full w-full overflow-y-auto bg-white dark:bg-gray-800 rounded-lg">
            <div className="min-h-full flex flex-col items-center justify-center p-6">
                <div className="w-full max-w-2xl text-center">
                    <h2 className="text-3xl font-bold mb-4 text-gray-900 dark:text-white">Generación de Video</h2>
                    <p className="text-gray-600 dark:text-gray-400 mb-8">Describe el video educativo que deseas crear (Ej. Reacción química efervescente, movimiento planetario).</p>
                    
                    <div className="space-y-4">
                         <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="Ej: Una demostración de la caída libre en el vacío."
                            className="w-full bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
                            rows={3}
                            disabled={isLoading}
                        />
                        <div className="flex justify-center items-center gap-4 flex-wrap">
                            <label className="text-gray-700 dark:text-gray-300">Relación de Aspecto:</label>
                            <div className="flex gap-4">
                                <button onClick={() => setAspectRatio('16:9')} className={`px-4 py-2 rounded-lg ${aspectRatio === '16:9' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-300'}`}>Horizontal (16:9)</button>
                                <button onClick={() => setAspectRatio('9:16')} className={`px-4 py-2 rounded-lg ${aspectRatio === '9:16' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-300'}`}>Vertical (9:16)</button>
                            </div>
                        </div>
                        <button
                            onClick={handleGenerate}
                            disabled={isLoading}
                            className="w-full bg-blue-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-blue-500 transition-colors disabled:bg-gray-500 disabled:cursor-not-allowed"
                        >
                            {isLoading ? 'Generando Video...' : 'Generar Video'}
                        </button>
                    </div>

                    {error && <p className="text-red-500 dark:text-red-400 mt-4 font-medium">{error}</p>}
                    
                    <div className="mt-8 w-full aspect-video bg-gray-200 dark:bg-gray-900/50 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300 dark:border-gray-600">
                        {isLoading && (
                            <div className="text-center p-4">
                                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 dark:border-blue-400 mx-auto"></div>
                                <p className="mt-4 text-gray-700 dark:text-gray-300 font-semibold">{loadingMessage}</p>
                            </div>
                        )}
                        {!isLoading && videoUrl && (
                            <video src={videoUrl} controls autoPlay loop className="rounded-lg max-w-full max-h-full" />
                        )}
                        {!isLoading && !videoUrl && (
                            <p className="text-gray-500">Tu video generado aparecerá aquí</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};