# AniQuiz 🎮
**Quiz Tebak Karakter Anime — Multiplayer Real-time WebSocket**

Praktikum 7 Pemrograman Website | Naila Salsabila (247006111004)

---

## Cara Install & Jalankan

### 1. Install dependencies
```bash
npm install
```

### 2. Jalankan server
```bash
npm start
# atau mode dev (auto-restart):
npm run dev
```

### 3. Buka di browser
```
http://localhost:3000/client
```

Buka **2 tab atau lebih** dengan username berbeda.  
Satu tab pilih role **Host**, tab lain pilih **Player**.

---

## Struktur Project
```
aniquiz/
├── public/
│   └── index.html       ← Client (HTML + CSS + JS)
├── src/
│   └── index.js         ← Server WebSocket (Hono + Node.js)
├── package.json
└── README.md
```

## Alur Game
1. Host buka sesi → semua player dapat notifikasi
2. Soal muncul + timer 15 detik
3. Player klik jawaban tercepat → broadcast ke semua
4. Jawaban benar = +100 poin
5. 5 soal selesai → scoreboard final tampil
