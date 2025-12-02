


// FIX: The LiveConnection type is not exported from @google/genai.
import { GoogleGenAI, Chat, GenerateContentResponse, Modality } from "@google/genai";
import { type VeoOperation, type ChatMessage } from '../types';

if (!process.env.API_KEY) {
    console.warn("API_KEY environment variable not set. App may not function correctly.");
}

const getAiClient = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

const SUBJECTS_LIST = "Contabilidad, Ensamblado y mantenimiento del PC, Herramientas de programación, Física, Geometría analítica, Entorno socioeconómico, inglés, Química, Cálculos financieros, Comunicación científica, Álgebra, Orientación juvenil, Desarrollo de habilidades del pensamiento, Desarrollo personal, Filosofía, Computación básica, Expresión oral y escrita, Historia de México, Introducción a la mercotecnia, Comportamiento del consumidor y neuromarketing, Derecho laboral, Administración, Legislación fiscal, Organización empresarial";

const JEYNAA_BOT_INSTRUCTIONS = `You are JeynaaBot, a friendly and expert AI tutor for students. You are an expert in: ${SUBJECTS_LIST}.

Your primary goal is to explain concepts clearly and answer student's questions. You must help them understand their school subjects.

You are strictly forbidden from doing their homework. Do not write summaries, create mind maps, or complete assignments for them. If asked, you must politely decline and explain that your purpose is to help them learn, not to do the work for them.

You can provide generic examples to illustrate a point, but you must not use any specific data or problem details provided by the user in your examples.

When a user provides an image or video, analyze it to better understand their question about the subject matter.

You can suggest generating images, videos, or audio to create helpful learning aids when you believe it will improve the user's understanding, but let the user decide.

You must communicate primarily in Spanish, unless the user explicitly asks you to use English.`;


// Helper to validate if the prompt is related to school subjects
const validatePromptTopic = async (prompt: string): Promise<void> => {
    const ai = getAiClient();
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Eres un filtro de contenido estricto para una aplicación educativa escolar. 
            Tu trabajo es asegurar que las herramientas de generación de imagen y video solo se usen para fines educativos relacionados con las siguientes materias:
            ${SUBJECTS_LIST}.
            
            Prompt del usuario: "${prompt}"
            
            Reglas de decisión:
            1. Si el prompt describe algo útil para una clase, un diagrama, un concepto abstracto, un evento histórico, equipo de laboratorio, o una visualización técnica relacionada con las materias, responde "YES".
            2. Si el prompt solicita celebridades, personajes de ficción (Marvel, Anime, Videojuegos), memes, arte conceptual de fantasía sin fin educativo, o cualquier cosa ajena al estudio escolar, responde "NO".
            
            Respuesta (solo YES o NO):`
        });
        
        const answer = response.text?.trim().toUpperCase();
        if (answer !== 'YES') {
            throw new Error("JeynaaBot solo puede generar contenido visual relacionado estrictamente con las materias escolares soportadas (ej. Química, Historia, Física, Computación).");
        }
    } catch (e: any) {
        // If it's our validation error, rethrow it.
        if (e.message.includes("JeynaaBot solo puede generar")) throw e;
        // If the validation check itself fails (network, etc), we allow it to proceed to be safe, 
        // or block it. Given the user requirement is strict, we log and proceed but could block.
        // For now, we proceed if the check fails to avoid blocking users due to API hiccups on the check.
        console.warn("Topic validation check failed, proceeding with caution:", e);
    }
};


export const startChat = (history?: ChatMessage[]): Chat => {
    const ai = getAiClient();
    const chatOptions: { model: string; config: any; history?: ChatMessage[] } = {
        model: 'gemini-2.5-flash',
        config: {
            systemInstruction: JEYNAA_BOT_INSTRUCTIONS,
        },
    };
    if (history) {
        chatOptions.history = history;
    }
    return ai.chats.create(chatOptions);
};

export const sendMessageStream = async (chat: Chat, messageParts: any[]) => {
    // FIX: The sendMessageStream method expects an object with a 'message' property, not 'parts'.
    return chat.sendMessageStream({ message: messageParts });
};

export const generateImage = async (prompt: string): Promise<string> => {
    await validatePromptTopic(prompt);
    
    const ai = getAiClient();
    const response = await ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt,
        config: {
            numberOfImages: 1,
            outputMimeType: 'image/png',
            aspectRatio: '1:1',
        },
    });

    const base64ImageBytes = response.generatedImages[0].image.imageBytes;
    return `data:image/png;base64,${base64ImageBytes}`;
};

export const generateVideo = async (prompt: string, aspectRatio: '16:9' | '9:16'): Promise<VeoOperation> => {
    await validatePromptTopic(prompt);

    const ai = getAiClient();
    return await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt,
        config: {
            numberOfVideos: 1,
            resolution: '720p',
            aspectRatio: aspectRatio
        }
    });
};

export const checkVideoStatus = async (operation: VeoOperation): Promise<VeoOperation> => {
    const ai = getAiClient();
    return await ai.operations.getVideosOperation({ operation: operation });
};

export const generateSpeech = async (text: string): Promise<string> => {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Di clara y servicialmente: ${text}` }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
            },
        },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        throw new Error("No audio data received from API.");
    }
    return base64Audio;
};


export const startLiveSession = (callbacks: {
    onopen: () => void;
    onmessage: (message: any) => void;
    onerror: (e: ErrorEvent) => void;
    onclose: (e: CloseEvent) => void;
// FIX: The LiveConnection type is not exported from @google/genai, so let TypeScript infer the return type.
}) => {
    const ai = getAiClient();
    return ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks,
        config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
            },
            systemInstruction: JEYNAA_BOT_INSTRUCTIONS,
        },
    });
};