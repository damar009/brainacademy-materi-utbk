// Use local JSON and local accounts without changing the published Supabase config.
process.env.NALAR_LOCAL_CONTENT = '1';
process.env.HOST = '127.0.0.1';
console.log('Mode uji lokal: konten dan akun memakai penyimpanan laptop, tanpa Supabase.');
console.log(`Halaman materi uji: http://127.0.0.1:${process.env.PORT || 3000}/pages/belajar/index.html?subtes=pu&kategori=materi&halaman=page-1`);
await import('../server.mjs');
