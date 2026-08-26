export type NarratorMode = 'rotation' | 'host' | 'fixed' | 'winner';
export type RoundStatus = 'playing' | 'revealed' | 'paused' | 'exhausted';

export interface Player { id: string; name: string; initials: string; online: boolean; isHost?: boolean }
export interface MysteryCard { id: string; number: number; title: string; prompt: string; solution: string }
export interface Edition { id: string; title: string; description: string; category: string; ageRating: number; total: number }
export interface ChatMessage { id: string; userId: string; name: string; text: string; createdAt: string }

