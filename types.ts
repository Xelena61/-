export interface AccessorySuggestion {
  id: string;
  name: string;
  description: string;
  visualPrompt: string; // Used for image generation
  generatedImage?: string; // Base64 of the generated accessory
  isLoading?: boolean;
}

export interface OutfitAnalysis {
  style: string;
  suggestions: AccessorySuggestion[];
}

export enum AppState {
  IDLE,
  ANALYZING,
  GENERATING_ITEMS,
  COMPLETE,
  ERROR
}