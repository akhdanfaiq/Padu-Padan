import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import type { WardrobePhoto } from '../types';

interface WardrobeUploaderProps {
  photos: WardrobePhoto[];
  isProcessingImages: boolean;
  onAddFiles: (files: FileList | File[]) => void;
  onRemovePhoto: (id: string) => void;
  onClearAll: () => void;
  maxPhotos?: number;
}

export function WardrobeUploader({
  photos,
  isProcessingImages,
  onAddFiles,
  onRemovePhoto,
  onClearAll,
  maxPhotos = 10,
}: WardrobeUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const canAddMore = photos.length < maxPhotos;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!canAddMore) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <section aria-labelledby="upload-heading" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 id="upload-heading" className="font-display text-lg sm:text-xl font-semibold text-[#151514]">
            1. Foto Baju dari Lemari
          </h2>
          <p className="text-sm text-[#5C5C57] mt-0.5">
            Unggah 3–10 foto atasan, bawahan, luaran, atau sepatu sekaligus.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-xs tabular-nums text-[#5C5C57]">
            {photos.length}/{maxPhotos}
          </span>
          {photos.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[44px] px-2 text-xs font-medium text-[#5C5C57] hover:text-[#151514] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hapus semua
            </button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Pilih foto baju dari perangkat"
      />

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (canAddMore) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border border-dashed transition-colors ${
          isDragging
            ? 'border-[#1E40AF] bg-[#1E40AF]/5'
            : 'border-black/15 bg-white hover:border-black/30'
        } ${!canAddMore ? 'opacity-60' : ''}`}
      >
        <button
          type="button"
          onClick={() => canAddMore && inputRef.current?.click()}
          disabled={!canAddMore || isProcessingImages}
          className="w-full min-h-[112px] px-5 py-6 flex flex-col items-center justify-center text-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E40AF] rounded-2xl"
        >
          <span className="w-11 h-11 rounded-xl bg-[#F2F2EF] flex items-center justify-center text-[#151514]">
            {isProcessingImages ? (
              <Upload className="w-5 h-5 animate-bounce" aria-hidden="true" />
            ) : (
              <ImagePlus className="w-5 h-5" aria-hidden="true" />
            )}
          </span>
          <span className="text-sm font-semibold text-[#151514]">
            {isProcessingImages
              ? 'Memperkecil ukuran foto...'
              : canAddMore
                ? photos.length === 0
                  ? 'Pilih beberapa foto baju sekaligus'
                  : 'Tambah foto baju lagi'
                : 'Batas maksimal 10 foto tercapai'}
          </span>
          <span className="text-xs text-[#5C5C57]">
            Otomatis dikompres ke maks. 1024px · Tidak disimpan di server
          </span>
        </button>
      </div>

      <p className="text-xs text-[#5C5C57] leading-relaxed">
        Tidak punya foto baju? Unduh foto pakaian apa pun dari internet untuk mencoba.
      </p>

      {/* Numbered Thumbnail Grid */}
      {photos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-1">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[#ECECE8] border border-black/10"
            >
              <img
                src={photo.dataUrl}
                alt={`Foto pakaian nomor ${photo.index}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {/* Scrim for index & remove button contrast */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/55 to-transparent" />

              <span className="absolute top-2 left-2 font-mono text-xs font-semibold tabular-nums text-white drop-shadow">
                #{photo.index}
              </span>

              <button
                type="button"
                onClick={() => onRemovePhoto(photo.id)}
                aria-label={`Hapus foto nomor ${photo.index}`}
                className="absolute top-0 right-0 min-w-[44px] min-h-[44px] flex items-start justify-end p-1.5 text-white/90 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <span className="w-7 h-7 rounded-lg bg-black/55 backdrop-blur-sm flex items-center justify-center hover:bg-black/80 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
