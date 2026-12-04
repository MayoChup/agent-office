# Agen Studio

Pekerja render video Kantor Virtual. Dipasang lewat halaman **Konten → Perangkat render** (perintah satu baris).

- Menghubungi server kantor tiap 5 detik untuk mengambil tugas render (tidak membuka port apa pun).
- Semua proses di komputer ini: suara (VoiceStudio `127.0.0.1:3900`, cadangan Piper), potong jeda (auto-editor, cadangan ffmpeg),
  subtitle per kata (whisper.cpp), efek suara (earshot, cadangan sintesis), render (Remotion), kerasnya suara (ffmpeg, −14 LUFS).
- Hasil MP4 dikirim ke kantor dan masuk ke konten dengan status "Siap tinjau". Tidak ada yang terbit tanpa tombol **Setujui**.
- Memperbarui diri otomatis bila kantor punya versi baru.

Perintah: `node agen.js cek` (lihat alat), `node agen.js sambung <server> <kode>`, `node agen.js jalan`.
Lisensi pihak ketiga: Remotion (lisensi Remotion — gratis untuk perorangan), whisper.cpp (MIT), auto-editor (Unlicense),
earshot (MIT), Piper (MIT; suara id_ID news_tts mengikuti lisensi datanya), VoiceStudio (AGPL-3.0; bobot OmniVoice bawaan CC-BY-NC — pilih mesin lain untuk konten komersial).
