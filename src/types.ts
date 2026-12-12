export type Occasion = 'Kuliah/Sekolah' | 'Nongkrong' | 'Formal' | 'Santai';

export interface WardrobePhoto {
  id: string;
  index: number;
  dataUrl: string;
  base64: string;
  mimeType: string;
  name: string;
}

export interface DetectedItem {
  index: number;
  jenis: string;
  warna: string;
  gaya: string;
}

export interface OutfitRecommendation {
  nama: string;
  item_indexes: number[];
  alasan: string;
  tips: string;
}

export interface MixMatchResponse {
  isValidClothing: boolean;
  friendlyMessage?: string;
  items: DetectedItem[];
  outfits: OutfitRecommendation[];
}

export interface StylistContext {
  acara: Occasion;
  preferensi: string;
  items: DetectedItem[];
  outfits: OutfitRecommendation[];
}
