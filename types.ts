
export interface HairstyleOption {
  id: string;
  name: string;
  category: 'Short' | 'Medium' | 'Long' | 'Creative';
  description: string;
  prompt: string;
}

export interface CustomStyle {
  id: string;
  name: string;
  prompt: string;
  timestamp: number;
}

export interface GeneratedResult {
  id: string;
  originalImage: string;
  transformedImage: string;
  styleName: string;
  timestamp: number;
}

export enum ModelType {
  STANDARD = 'gemini-2.5-flash-image',
  PRO = 'gemini-3-pro-image-preview'
}
