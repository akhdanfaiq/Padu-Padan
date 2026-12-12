import React, { useMemo, useState } from 'react';
import { AudioLines, Layers } from 'lucide-react';
import { LiveStylistDrawer } from './components/LiveStylistDrawer';
import { OutfitResults } from './components/OutfitResults';
import { WardrobeUploader } from './components/WardrobeUploader';
import type { MixMatchResponse, Occasion, StylistContext, WardrobePhoto } from './types';
import { resizeImageTo1024 } from './utils/imageResize';

const OCCASIONS: Occasion[] = ['Kuliah/Sekolah', 'Nongkrong', 'Formal', 'Santai'];
const MAX_PHOTOS = 10;

export default function App() {
  const [photos, setPhotos] = useState<WardrobePhoto[]>([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const [occasion, setOccasion] = useState<Occasion>('Kuliah/Sekolah');
  const [preference, setPreference] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MixMatchResponse | null>(null);

  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false);
  const [voiceTopic, setVoiceTopic] = useState<string | undefined>(undefined);

  const handleAddFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
    if (incoming.length === 0) {
      setUploadNotice('Pilih file gambar (JPG, PNG, atau WebP) ya.');
      return;
    }

    const remainingSlots = MAX_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setUploadNotice('Maksimal 10 foto dalam satu sesi.');
      return;
    }

    const filesToProcess = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      setUploadNotice(`Hanya ${remainingSlots} foto pertama yang ditambahkan agar total maksimal 10 foto.`);
    } else {
      setUploadNotice(null);
    }

    setIsProcessingImages(true);
    try {
      const processed = await Promise.all(
        filesToProcess.map(async (file) => {
          const resized = await resizeImageTo1024(file);
          return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            dataUrl: resized.dataUrl,
            base64: resized.base64,
            mimeType: resized.mimeType,
            name: file.name,
          };
        })
      );

      setPhotos((prev) => {
        const combined = [...prev, ...processed].slice(0, MAX_PHOTOS);
        return combined.map((item, idx) => ({
          ...item,
          index: idx + 1,
        }));
      });
      setError(null);
    } catch {
      setUploadNotice('Ada foto yang gagal diproses. Coba pilih file gambar lain ya.');
    } finally {
      setIsProcessingImages(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) =>
      prev
        .filter((item) => item.id !== id)
        .map((item, idx) => ({
          ...item,
          index: idx + 1,
        }))
    );
    setUploadNotice(null);
  };

  const handleClearAll = () => {
    setPhotos([]);
    setResult(null);
    setError(null);
    setUploadNotice(null);
  };

  const handleGenerateOutfits = async () => {
    if (photos.length < 2) {
      setError(null);
      setResult({
        isValidClothing: false,
        friendlyMessage:
          'Minimal unggah 2 foto baju dulu ya (disarankan 3–10 foto) supaya stylist bisa memadupadankan outfit untukmu!',
        items: [],
        outfits: [],
      });
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const response = await fetch('/api/mix-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acara: occasion,
          preferensi: preference,
          photos: photos.map((p) => ({
            index: p.index,
            base64: p.base64,
            mimeType: p.mimeType,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        if (typeof data?.friendlyMessage === 'string') {
          setResult(data as MixMatchResponse);
        } else {
          setError(data?.error || 'Terjadi kendala saat membuat outfit. Coba ulangi lagi ya.');
        }
        return;
      }

      setResult(data as MixMatchResponse);

      // Smoothly scroll to results on mobile screens
      if (window.innerWidth < 1024) {
        setTimeout(() => {
          document.getElementById('hasil-outfit')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    } catch {
      setError('Koneksi ke server sedang terganggu. Pastikan internet aktif lalu coba lagi ya.');
    } finally {
      setIsGenerating(false);
    }
  };

  const stylistContext: StylistContext = useMemo(
    () => ({
      acara: occasion,
      preferensi: preference,
      items: result?.items ?? [],
      outfits: result?.outfits ?? [],
    }),
    [occasion, preference, result]
  );

  const openVoiceStylist = (outfitName?: string) => {
    setVoiceTopic(outfitName);
    setVoiceDrawerOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#151514]">
      {/* Sticky Top Navigation Bar (56px height, 3-zone contract) */}
      <header className="sticky top-0 z-30 h-14 bg-white/90 backdrop-blur-md border-b border-black/8">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#151514] whitespace-nowrap shrink-0"
          >
            Padu Padan
          </a>

          {/* Zone 2: Clean Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C5C57]">
            <a href="#lemari" className="hover:text-[#151514] transition-colors whitespace-nowrap shrink-0">
              Lemari Foto
            </a>
            <a href="#acara" className="hover:text-[#151514] transition-colors whitespace-nowrap shrink-0">
              Pilih Acara
            </a>
            <a href="#hasil-outfit" className="hover:text-[#151514] transition-colors whitespace-nowrap shrink-0">
              Hasil Outfit
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={() => openVoiceStylist()}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#151514] text-white text-xs font-semibold hover:bg-black/85 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tanya Suara</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* Compact Editorial Hero Intro */}
        <div className="max-w-2xl mb-8 sm:mb-10 space-y-2">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#151514] text-balance">
            Mix & match outfit langsung dari lemarimu
          </h1>
          <p className="text-sm sm:text-base text-[#5C5C57] leading-relaxed">
            Unggah foto baju yang kamu punya, pilih acaranya, lalu dapatkan 3 kombinasi outfit yang pas secara warna dan gaya.
          </p>
        </div>

        {/* Responsive 2-Column Studio Workspace on Desktop, Single-Column Thumb-Friendly on Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Upload & Occasion Controls */}
          <div className="lg:col-span-5 space-y-7 bg-white border border-black/10 rounded-2xl p-5 sm:p-6">
            <div id="lemari">
              <WardrobeUploader
                photos={photos}
                isProcessingImages={isProcessingImages}
                onAddFiles={handleAddFiles}
                onRemovePhoto={handleRemovePhoto}
                onClearAll={handleClearAll}
                maxPhotos={MAX_PHOTOS}
              />
              {uploadNotice && (
                <p role="status" className="mt-2 text-xs font-medium text-[#1E40AF]">
                  {uploadNotice}
                </p>
              )}
            </div>

            <div id="acara" className="pt-6 border-t border-black/8 space-y-4">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[#151514]">
                  2. Pilih Acara
                </h2>
                <p className="text-sm text-[#5C5C57] mt-0.5">
                  Sesuaikan rekomendasi dengan kegiatanmu hari ini.
                </p>
              </div>

              {/* Occasion Selector Chips (Interactive <button> controls >= 44px) */}
              <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Pilihan acara">
                {OCCASIONS.map((item) => {
                  const isActive = occasion === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setOccasion(item)}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                        isActive
                          ? 'bg-[#1E40AF] text-white'
                          : 'bg-[#F4F4F1] text-[#151514] hover:bg-[#EAEAE5]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>

              {/* Optional Short Preference Text */}
              <div className="space-y-1.5 pt-1">
                <label htmlFor="preferensi-input" className="block text-xs font-semibold text-[#151514]">
                  Preferensi tambahan (opsional)
                </label>
                <input
                  id="preferensi-input"
                  type="text"
                  maxLength={120}
                  value={preference}
                  onChange={(e) => setPreference(e.target.value)}
                  placeholder='Misal: "cuaca panas", "ingin layering", atau "hijab friendly"'
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-black/12 bg-[#F7F7F5] text-sm text-[#151514] placeholder:text-[#5C5C57]/75 focus:outline-2 focus:outline-[#1E40AF]"
                />
              </div>
            </div>

            {/* Primary CTA: Buatkan outfit */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleGenerateOutfits}
                disabled={isGenerating || isProcessingImages}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#151514] text-white text-sm font-semibold hover:bg-black/85 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>{isGenerating ? 'Sedang menyusun outfit...' : 'Buatkan outfit'}</span>
              </button>
              <p className="text-xs text-[#5C5C57] text-center mt-2.5">
                {photos.length < 2
                  ? 'Unggah minimal 2 foto (ideal 3–10 foto) untuk mulai.'
                  : `${photos.length} foto siap dipadupadankan · Privasi terjaga di memori`}
              </p>
            </div>
          </div>

          {/* Right Column: Lookbook Results */}
          <div id="hasil-outfit" className="lg:col-span-7">
            <OutfitResults
              isLoading={isGenerating}
              error={error}
              result={result}
              photos={photos}
              occasion={occasion}
              onRetry={handleGenerateOutfits}
              onOpenVoiceForOutfit={openVoiceStylist}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-black/8 bg-white/60 py-5 px-4 sm:px-6 text-center text-xs text-[#5C5C57]">
        Padu Padan · Foto diproses sementara di memori dan tidak pernah disimpan di server.
      </footer>

      <LiveStylistDrawer
        isOpen={voiceDrawerOpen}
        initialTopic={voiceTopic}
        context={stylistContext}
        onClose={() => setVoiceDrawerOpen(false)}
      />
    </div>
  );
}
