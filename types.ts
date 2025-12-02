
import { type Chat } from "@google/genai";
import { type Operation } from "@google/genai/server";

export type Tab = 'chat' | 'image' | 'video' | 'live';

export interface ChatPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface ChatMessage {
  role: 'user' | 'model';
  parts: ChatPart[];
  isGenerating?: boolean;
}

export interface ChatSession {
  chat: Chat;
  history: ChatMessage[];
}

export type VeoOperation = Operation;
