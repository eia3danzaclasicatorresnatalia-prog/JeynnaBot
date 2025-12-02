


import React, { useState } from 'react';
import { generateImage } from '../services/gemini';
import { DownloadIcon } from './icons';

export const ImageGenView: React.FC = () => {
    const [prompt, setPrompt] = useState('');
    const [imageUrl, setImageUrl] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            setError('Por favor, ingresa una descripción.');
            return;
        }
        setIsLoading(true);
        setError('');
        setImageUrl('');
        try {
            const url = await generateImage(prompt);
            setImageUrl(url);
        } catch (err: any) {
            console.error(err);
            // Display the specific validation error if available
            setError(err.message || 'Error al generar la imagen. Por favor, intenta de nuevo.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveImage = () => {
        if (!imageUrl) return;
        const link = document.createElement('a');
        link.href = imageUrl;
        const filename = prompt.trim().toLowerCase().replace(/\s+/g, '_').slice(0, 50) || 'imagen-generada';
        link.download = `${filename}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="h-full w-full overflow-y-auto bg-white dark:bg-gray-800 rounded-lg">
            <div className="min-h-full flex flex-col items-center justify-center p-6">
                <div className="w-full max-w-2xl text-center">
                    <h2 className="text-3xl font-bold mb-4 text-gray-900 dark:text-white">Generación de Imágenes</h2>
                    <p className="text-gray-600 dark:text-gray-400 mb-8">Describe la imagen educativa que necesitas. (Ej. Estructura del ADN, Mapa de México, Circuito eléctrico)</p>
                    
                    <div className="space-y-4">
                         <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="Ej: Un diagrama del ciclo del agua, estilo libro de texto."
                            className="w-full bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg px-4 py-3 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none resize-none"
                            rows={3}
                            disabled={isLoading}
                        />
                        <button
                            onClick={handleGenerate}
                            disabled={isLoading}
                            className="w-full bg-blue-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-blue-500 transition-colors disabled:bg-gray-500 disabled:cursor-not-allowed"
                        >
                            {isLoading ? 'Generando...' : 'Generar Imagen'}
                        </button>
                    </div>

                    {error && <p className="text-red-500 dark:text-red-400 mt-4 font-medium">{error}</p>}
                    
                    <div className="mt-8 w-full aspect-square bg-gray-200 dark:bg-gray-900/50 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300 dark:border-gray-600">
                        {isLoading && (
                            <div className="text-center p-4">
                                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 dark:border-blue-400 mx-auto"></div>
                                <p className="mt-4 text-gray-600 dark:text-gray-300 font-semibold">Creando material visual...</p>
                            </div>
                        )}
                        {!isLoading && imageUrl && (
                            <img src={imageUrl} alt={prompt} className="rounded-lg max-w-full max-h-full" />
                        )}
                        {!isLoading && !imageUrl && (
                            <p className="text-gray-500 dark:text-gray-400">Tu imagen aparecerá aquí</p>
                        )}
                    </div>

                    {!isLoading && imageUrl && (
                        <div className="mt-4">
                            <button
                                onClick={handleSaveImage}
                                className="inline-flex items-center gap-2 bg-green-600 text-white font-semibold px-6 py-3 rounded-lg hover:bg-green-500 transition-colors"
                            >
                                <DownloadIcon className="w-5 h-5" />
                                Guardar Imagen
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};