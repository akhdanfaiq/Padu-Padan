import React from 'react';
import { AudioLines, RefreshCw, Shirt } from 'lucide-react';
import type { MixMatchResponse, Occasion, WardrobePhoto } from '../types';

interface OutfitResultsProps {
  isLoading: boolean;
  error: string | null;
  result: MixMatchResponse | null;
  photos: WardrobePhoto[];
  occasion: Occasion;
  onRetry: () => void;
  onOpenVoiceForOutfit: (outfitName?: string) => void;
}

export function OutfitResults({
  isLoading,
  error,
  result,
  photos,
  occasion,
  onRetry,
  onOpenVoiceForOutfit,
}: OutfitResultsProps) {
  const photoByIndex = new Map<number, WardrobePhoto>();
  photos.forEach((p) => photoByIndex.set(p.index, p));

  if (isLoading) {
    return (
      <section aria-live="polite" className="space-y-4">
        <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#151514]">
                Stylist sedang meracik outfit...
              </h2>
              <p className="text-sm text-[#5C5C57] mt-1">
                Mencocokkan harmoni warna, kontras, dan gaya untuk acara {occasion}.
              </p>
            </div>
            <RefreshCw className="w-5 h-5 text-[#1E40AF] animate-spin shrink-0" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((slot) => (
              <div key={slot} className="aspect-[3/4] rounded-xl bg-[#ECECE8] animate-pulse" />
            ))}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-black/8">
            <div className="h-4 w-3/4 rounded bg-[#ECECE8] animate-pulse" />
            <div className="h-4 w-1/2 rounded bg-[#ECECE8] animate-pulse" />
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-live="polite" className="bg-white border border-black/10 rounded-2xl p-6 space-y-4">
        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-semibold text-[#151514]">
            Belum bisa membuat padu padan
          </h2>
          <p className="text-sm text-[#5C5C57] leading-relaxed">{error}</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#151514] text-white text-sm font-medium hover:bg-black/85 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Coba lagi
        </button>
      </section>
    );
  }

  if (!result) {
    return (
      <section className="bg-white border border-black/10 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
        <div className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#151514]">
            Hasil Lookbook Kamu
          </h2>
          <p className="text-sm text-[#5C5C57] leading-relaxed max-w-md">
            Setelah mengunggah minimal 2–3 foto pakaian dan memilih acara, tiga kombinasi outfit terbaik dari lemarimu akan muncul di sini lengkap dengan alasan warna dan tips styling.
          </p>
        </div>

        <div className="pt-4 border-t border-black/8 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C5C57]">
          <span>3 kombinasi outfit · Alasan harmoni warna · Tips praktis pelajar</span>
          <button
            type="button"
            onClick={() => onOpenVoiceForOutfit()}
            className="min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold text-[#1E40AF] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AudioLines className="w-4 h-4" aria-hidden="true" />
            Atau tanya stylist via suara
          </button>
        </div>
      </section>
    );
  }

  if (!result.isValidClothing || result.outfits.length === 0) {
    return (
      <section aria-live="polite" className="bg-white border border-black/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#F2F2EF] flex items-center justify-center text-[#151514] shrink-0">
            <Shirt className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-[#151514]">
              Yuk cek foto bajunya lagi
            </h2>
            <p className="text-sm text-[#5C5C57] leading-relaxed">
              {result.friendlyMessage ||
                'Foto yang dikirim belum cukup menampilkan minimal 2 item pakaian. Coba unggah foto atasan dan bawahan yang jelas ya!'}
            </p>
          </div>
        </div>
      </section>
    );
  }

  const itemInfoByIndex = new Map(result.items.map((item) => [item.index, item]));

  return (
    <section id="hasil-outfit" aria-labelledby="results-heading" className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 id="results-heading" className="font-display text-xl sm:text-2xl font-semibold text-[#151514]">
            3 Rekomendasi Outfit — {occasion}
          </h2>
          <p className="text-sm text-[#5C5C57] mt-0.5">
            Disusun khusus dari {result.items.length} item yang terbaca di lemarimu.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenVoiceForOutfit()}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#1E40AF]/25 bg-[#1E40AF]/5 text-[#1E40AF] text-xs font-semibold hover:bg-[#1E40AF]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <AudioLines className="w-4 h-4" aria-hidden="true" />
          Diskusi via suara
        </button>
      </div>

      {/* Detected Wardrobe Items - Clean Unboxed Metadata */}
      {result.items.length > 0 && (
        <div className="text-xs text-[#5C5C57] leading-relaxed pb-2 border-b border-black/8">
          <span className="font-semibold text-[#151514] mr-2">Item terbaca:</span>
          {result.items.map((item, idx) => (
            <React.Fragment key={item.index}>
              {idx > 0 && <span className="mx-1.5" aria-hidden="true">·</span>}
              <span>
                <span className="font-mono tabular-nums text-[#151514]">#{item.index}</span>{' '}
                {item.jenis} ({item.warna}, {item.gaya})
              </span>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* 3 Outfit Cards */}
      <div className="space-y-5">
        {result.outfits.map((outfit, idx) => (
          <article
            key={`${outfit.nama}-${idx}`}
            className="bg-white border border-black/10 rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="font-mono text-xs font-medium tabular-nums text-[#1E40AF]">
                  0{idx + 1}. Pilihan Stylist
                </span>
                <h3 className="font-display text-lg sm:text-xl font-semibold text-[#151514]">
                  {outfit.nama}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => onOpenVoiceForOutfit(outfit.nama)}
                className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-[#151514] bg-[#F4F4F1] hover:bg-[#EAEAE5] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <AudioLines className="w-3.5 h-3.5 text-[#1E40AF]" aria-hidden="true" />
                Tanya look ini
              </button>
            </div>

            {/* Real Original Item Photos from User's Wardrobe */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {outfit.item_indexes.map((itemIndex) => {
                const photo = photoByIndex.get(itemIndex);
                const info = itemInfoByIndex.get(itemIndex);

                return (
                  <div key={itemIndex} className="space-y-1.5">
                    <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#ECECE8] border border-black/8 flex items-center justify-center">
                      {photo ? (
                        <img
                          src={photo.dataUrl}
                          alt={info ? `${info.jenis} nomor ${itemIndex}` : `Item nomor ${itemIndex}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center p-3 text-center text-[#5C5C57]">
                          <Shirt className="w-6 h-6 mb-1" aria-hidden="true" />
                          <span className="font-mono text-xs tabular-nums">#{itemIndex}</span>
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-black/50 to-transparent" />
                      <span className="absolute top-2 left-2 font-mono text-xs font-semibold tabular-nums text-white drop-shadow">
                        #{itemIndex}
                      </span>
                    </div>
                    {info && (
                      <p className="text-xs text-[#5C5C57] truncate">
                        <span className="font-medium text-[#151514]">{info.jenis}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{info.warna}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Alasan & Tips */}
            <div className="pt-4 border-t border-black/8 grid sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <h4 className="text-xs font-semibold text-[#151514]">Kenapa cocok</h4>
                <p className="text-sm text-[#454540] leading-relaxed">{outfit.alasan}</p>
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-semibold text-[#1E40AF]">Tips styling</h4>
                <p className="text-sm text-[#454540] leading-relaxed">{outfit.tips}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
