# Padu Padan

Aplikasi web berbasis AI yang menyusun kombinasi outfit dari baju yang kamu
miliki. Unggah foto pakaian, pilih acara, dan dapatkan 3 rekomendasi outfit
lengkap dengan alasan harmoni warna dan tips styling.

**Demo:** [URL]

## Masalah yang diselesaikan
Bingung memadukan baju setiap pagi, dan membeli baju baru padahal lemari
sebenarnya sudah cukup.

## Fitur
- Unggah 3-10 foto pakaian sekaligus (dikompres ke maks. 1024px di browser)
- Pilihan acara: Kuliah/Sekolah, Nongkrong, Formal, Santai
- 3 rekomendasi outfit dengan foto asli pakaian pengguna
- Alasan kecocokan warna/gaya dan tips praktis dalam Bahasa Indonesia
- Foto tidak disimpan di server

## Teknologi
- Google AI Studio + Gemini (multimodal, system instructions, structured output)
- Google Cloud Run (deployment)

## Menjalankan lokal
1. Clone repo ini
2. Salin `.env.example` menjadi `.env`, lalu isi `GEMINI_API_KEY`
3. `npm install`
4. `npm run dev`

## Catatan
Dibuat untuk hackathon "Everyday Problem Solver with AI".
