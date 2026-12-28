# Nusantara Live

Festival Nusantara adalah game kooperatif untuk satu host. Penonton mengumpulkan energi bersama di Pulau Jawa atau Bali. Panel host dan tampilan OBS mengikuti satu ronde melalui WebSocket.

## Menjalankan aplikasi

Gunakan Node.js 24.12 atau lebih baru dari direktori yang berisi `package.json`.

```sh
npm ci
npm run build
npm start
```

Buka [panel host](http://127.0.0.1:4173/) dan [overlay vertikal](http://127.0.0.1:4173/overlay) pada komputer yang sama. Untuk pengembangan, jalankan `npm run dev` setelah menghentikan server produksi. Perubahan pada kode server memerlukan restart. Jalankan `npm test` untuk menguji aturan permainan dan adapter.

## Mencoba satu ronde

1. Saat pertama dibuka, **Mode Simulasi** menampilkan 16 peserta fiktif dan tiga event gift. Tombol reset mengosongkan arena. Untuk selalu mulai kosong, salin `.env.example` ke `.env` dan atur `SEED_DEMO=false`.
2. Pilih **Atur Ronde** untuk mengubah tema, durasi, kapasitas arena, format komentar, dan efek gift. Pengaturan awal memakai Pulau Jawa, 5 menit, 7 karakter dan `!join nama`.
3. Klik **Mulai Ronde**. Di **Simulasi Event**, masukkan nama lalu klik **Gabung**. Gunakan nama yang sama untuk mengirim gift atau pilih **Acak**. Simulasi tidak mengirim transaksi ke TikTok.
4. Setiap akun menambah 40 energi satu kali per ronde. Tiap karakter aktif menyumbang 1 energi setiap 5 detik. Bila ada antrean, satu karakter berganti setiap 6 detik. Ronde berakhir saat energi mencapai 1.000, waktu habis, atau host memilih **Akhiri**.
5. Gift memprioritaskan pengirim dan memberi sorotan 8 detik. Gift berurutan diproses sesuai urutan penerimaan server. Gift yang masih mengantre dari satu akun dapat digabungkan. Peserta baru tetap mendapat energi masuk yang sama. Gift tidak menggandakan skor atau memberi hadiah uang.
6. Selama jeda, waktu, rotasi, dan energi berhenti. Event yang diterima menunggu pemrosesan di arena sampai host melanjutkan ronde.
7. Klik karakter, aktivitas, atau baris pada **Peserta** untuk menahan, mengizinkan, memblokir, atau menghapus akun. Tinjau nama yang ditahan sebelum mengizinkannya. Blokir berlaku sampai ronde direset atau diganti. Hapus memungkinkan akun masuk kembali.
8. Buka **Riwayat** untuk melihat ringkasan ronde yang telah berakhir. Reset membuang ronde tanpa membuat ringkasan.

## OBS Studio

Di panel host, pilih **Overlay OBS** lalu **Salin URL**. Dalam OBS tambahkan *Browser Source* dengan URL tersebut, lebar **1080** dan tinggi **1920**. Pilih kanvas 9:16 dan periksa zona aman di pratinjau TikTok sebelum siaran. Gunakan hanya tampilan `/overlay` untuk siaran karena panel host memuat data moderasi. Efek bunyi pendek dapat diaktifkan di panel host. Overlay tidak memutar suara.

## Menghubungkan sumber LIVE

Aplikasi menyediakan **adapter lokal**. Koneksi ke akun TikTok asli membutuhkan penyedia yang memiliki izin membaca komentar dan gift LIVE. Proyek ini tidak menyertakan akses penyedia. [Daftar webhook publik TikTok](https://developers.tiktok.com/docs/en/webhooks-events) tidak mencantumkan kedua event ini. Jangan memasukkan cookie atau kata sandi TikTok ke aplikasi.

1. Buat `.env` dari `.env.example` dan isi `LIVE_EVENT_TOKEN` dengan rahasia acak khusus adapter. Simpan di server dan proses penghubung lokal. Jalankan ulang server.
2. Jalankan penghubung yang memverifikasi asal event sesuai kontrak penyedia. Penghubung perlu memetakan payload resmi ke JSON di bawah ini. Untuk gift beruntun, kirim hanya pertambahan jumlah yang telah dikonfirmasi atau satu jumlah final. Jangan mengirim setiap nilai kumulatif.
3. Klik **Mode Simulasi** lalu **Gunakan TikTok LIVE**. Pergantian sumber mengosongkan arena. Mode LIVE menolak input simulator. Server tidak memilih mode LIVE secara otomatis.
4. Kirim `POST /api/heartbeat` setiap 10 detik selama penyedia terhubung. Kirim satu event per `POST /api/events`. Kedua rute memakai header `Authorization: Bearer <LIVE_EVENT_TOKEN>`. Gunakan `Content-Type: application/json` untuk event. Alamat dasar lokal adalah `http://127.0.0.1:4173`. Tanpa sinyal atau event valid selama 30 detik, status berganti ke terputus. Sinyal berikutnya mengembalikan status tanpa mereset ronde.
5. Periksa status dan uji dengan penyedia sebelum menampilkan siaran. Server hanya mendengarkan alamat loopback. Panel tidak memakai autentikasi pengguna dan disiapkan untuk satu komputer host tepercaya. Jangan teruskan port ini langsung ke internet.

### Format event

Contoh TypeScript berikut menunjukkan bentuk payload yang harus dihasilkan penghubung. Gunakan ID event dan akun asli dari penyedia. `receivedAt` memakai milidetik Unix dan waktu penerimaan penghubung. Gift tanpa nama ditampilkan sebagai “Gift”.

```ts
const komentar = {
  type: 'comment_join',
  eventId: 'evt-001',
  userId: 'user-01',
  displayName: 'Dewi',
  comment: '!join Dewi',
  receivedAt: Date.now()
}

const gift = {
  type: 'gift',
  eventId: 'evt-002',
  userId: 'user-01',
  displayName: 'Dewi',
  giftId: 'gift-01',
  giftName: 'Mawar',
  giftCount: 1,
  receivedAt: Date.now()
}
```

Nama simulasi mengidentifikasi akun fiktif. Mode LIVE memakai `userId` sebagai kunci walaupun nama tampilan sama. ID wajib terdiri dari 1–128 karakter alfanumerik ASCII atau `_ . : @ -`. Gunakan ID unik untuk setiap event dan pertahankan ID saat mencoba ulang. Toleransi waktu 5 menit, deduplikasi 10 menit dan batas payload 8 KiB. Satu akun dibatasi 10 event yang lolos pemeriksaan awal per 5 detik. Nama publik dibatasi 18 grafem. Filter lokal bersifat dasar dan tetap memerlukan pengawasan host.

| HTTP | Makna |
| --- | --- |
| 200 | Diterima |
| 400, 415 | JSON atau tipe konten salah |
| 403 | Token, host, atau asal permintaan tidak valid |
| 409 | Mode LIVE belum aktif |
| 422 | Format event, duplikasi, batas laju, moderasi, atau status ronde menolak event. Periksa kolom `error` |

## Narasi

Template lokal berbahasa Indonesia selalu tersedia. Opsional, isi `MC_URL` dengan endpoint tepercaya untuk narasi AI saat mode LIVE. Server mengirim POST JSON `{"kind":"join","locale":"id"}` atau `{"kind":"gift","locale":"id"}`. Layanan mengembalikan `{"template":"Selamat datang, {nama}!"}`. Gunakan satu penanda `{nama}` dan maksimum 58 karakter. Nama disisipkan lokal. Jika respons terlambat lebih dari 1,6 detik atau gagal validasi, template lokal tetap dipakai. Urutan antrean, skor, dan gift tidak bergantung pada layanan ini.

## Batas sesi dan aset

State berada di memori, termasuk hingga 1.000 akun per ronde, 100 aktivitas terakhir dan 50 ringkasan. Restart server menghapus sesi. Sambungan ulang browser mengambil state terbaru. WebSocket `/ws/overlay` hanya mengirim data publik, sedangkan `/ws/host` juga mengirim status moderasi.

Ilustrasi dan lembar karakter berada di [public/art](public/art). [Catatan pembuatan aset](docs/art.md) memuat prompt lengkap. Font Plus Jakarta Sans dan Outfit dibundel lokal bersama ikon Lucide.
