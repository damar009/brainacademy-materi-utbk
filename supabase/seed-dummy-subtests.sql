-- Lima halaman per kategori untuk enam subtes selain Penalaran Umum.
-- ID yang sudah ada dibiarkan utuh agar suntingan editor tidak tertimpa.
begin;

with subtests(code, title) as (
  values
    ('ppu', 'Pengetahuan dan Pemahaman Umum'),
    ('pbm', 'Pemahaman Bacaan dan Menulis'),
    ('pk',  'Pengetahuan Kuantitatif'),
    ('lbi', 'Literasi dalam Bahasa Indonesia'),
    ('lbe', 'Literasi dalam Bahasa Inggris'),
    ('pm',  'Penalaran Matematika')
), categories(code, label) as (
  values ('materi', 'Materi'), ('contoh-soal', 'Contoh Soal'), ('latihan-soal', 'Latihan Soal')
), slots(topic,slug) as (
  values ('Konsep Dasar','konsep-dasar'),('Strategi','strategi'),('Penerapan','penerapan'),('Pendalaman','pendalaman'),('Evaluasi','evaluasi')
), pages as (
  select
    s.code || '/' || c.code || '/' || c.code || '-dummy-' || n.slug as id,
    jsonb_build_object(
      'title', c.label || ' Dummy ' || n.topic,
      'eyebrow', upper(c.label),
      'description', 'Halaman dummy ' || lower(c.label) || ' ' || n.topic || ' untuk subtes ' || s.title || '. Ganti konten ini melalui editor.',
      'category', c.code
    ) || case c.code
      when 'materi' then jsonb_build_object('sections', jsonb_build_array(
        jsonb_build_object('heading', 'Pengenalan Topik', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'text', 'Ini adalah materi sementara untuk subtes ' || s.title || '. Ganti paragraf ini dengan penjelasan topik yang sebenarnya.'))),
        jsonb_build_object('heading', 'Poin Penting', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'text', 'Tambahkan konsep, strategi, rumus, atau ilustrasi yang perlu dipelajari siswa.'))),
        jsonb_build_object('heading', 'Ringkasan', 'content', jsonb_build_array(
          jsonb_build_object('type', 'paragraph', 'text', 'Tuliskan rangkuman materi di sini sebelum halaman digunakan untuk belajar.')))
      ))
      when 'contoh-soal' then jsonb_build_object('questions', jsonb_build_array(
        jsonb_build_object(
          'prompt', 'Ini adalah contoh soal dummy ' || n.topic || ' untuk subtes ' || s.title || '. Ganti pertanyaan dan pilihan jawaban ini melalui editor.',
          'options', jsonb_build_array('Pilihan jawaban A', 'Pilihan jawaban B', 'Pilihan jawaban C', 'Pilihan jawaban D'),
          'answer', 'A',
          'explanation', 'Ini adalah pembahasan dummy. Ganti dengan langkah penyelesaian dan alasan jawaban yang benar.'
        )
      ))
      else jsonb_build_object(
        'settings', jsonb_build_object('showAnswerReview', false),
        'questions', jsonb_build_array(jsonb_build_object(
          'topic', 'Latihan Dummy ' || n.topic,
          'prompt', 'Ini adalah latihan soal dummy ' || n.topic || ' untuk subtes ' || s.title || '. Ganti pertanyaan dan pilihan jawaban ini melalui editor.',
          'options', jsonb_build_array('Pilihan jawaban A', 'Pilihan jawaban B', 'Pilihan jawaban C', 'Pilihan jawaban D'),
          'answer', null,
          'explanation', null
        ))
      )
    end as content
  from subtests s cross join categories c cross join slots n
)
insert into public.pages (id, content)
select id, content from pages
on conflict (id) do nothing;

commit;

select split_part(id, '/', 1) as subtes,
       split_part(id, '/', 2) as kategori,
       count(*) as jumlah
from public.pages
where id ~ '^(ppu|pbm|pk|lbi|lbe|pm)/(materi|contoh-soal|latihan-soal)/page-[1-5]$'
group by 1, 2
order by 1, 2;
