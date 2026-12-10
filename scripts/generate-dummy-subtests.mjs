import '../assets/js/catalog.js';
import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname, join, resolve} from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const labels = {materi:'Materi', 'contoh-soal':'Contoh Soal', 'latihan-soal':'Latihan Soal'};
const options = ['Pilihan jawaban A', 'Pilihan jawaban B', 'Pilihan jawaban C', 'Pilihan jawaban D'];

function contentFor(subtest, category, number) {
  const label = labels[category];
  const topic=['Konsep Dasar','Strategi','Penerapan','Pendalaman','Evaluasi'][number-1];
  const title = `${label} Dummy ${topic}`;
  const description = `Halaman dummy ${label.toLowerCase()} ${topic} untuk subtes ${subtest.title}. Ganti konten ini melalui editor.`;
  const common = {title, eyebrow:label.toUpperCase(), description, category};
  if (category === 'materi') return {...common, sections:[
    {heading:'Pengenalan Topik', content:[{type:'paragraph', text:`Ini adalah materi sementara untuk subtes ${subtest.title}. Ganti paragraf ini dengan penjelasan topik yang sebenarnya.`}]},
    {heading:'Poin Penting', content:[{type:'paragraph', text:'Tambahkan konsep, strategi, rumus, atau ilustrasi yang perlu dipelajari siswa.'}]},
    {heading:'Ringkasan', content:[{type:'paragraph', text:'Tuliskan rangkuman materi di sini sebelum halaman digunakan untuk belajar.'}]},
  ]};
  if (category === 'contoh-soal') return {...common, questions:[{
    prompt:`Ini adalah contoh soal dummy ${topic} untuk subtes ${subtest.title}. Ganti pertanyaan dan pilihan jawaban ini melalui editor.`,
    options:[...options], answer:'A',
    explanation:'Ini adalah pembahasan dummy. Ganti dengan langkah penyelesaian dan alasan jawaban yang benar.',
  }]};
  return {...common, settings:{showAnswerReview:false}, questions:[{
    topic:`Latihan Dummy ${topic}`,
    prompt:`Ini adalah latihan soal dummy ${topic} untuk subtes ${subtest.title}. Ganti pertanyaan dan pilihan jawaban ini melalui editor.`,
    options:[...options], answer:null, explanation:null,
  }]};
}

export function buildDummyPages() {
  return globalThis.learningCatalog.subtests.filter(item => item.id !== 'pu').flatMap(subtest =>
    globalThis.learningCatalog.categories.flatMap(category =>
      Array.from({length:5}, (_,index) => {
        const number = index + 1;
        const content=contentFor(subtest,category,number);
        return {id:globalThis.learningCatalog.titleId(subtest.id,category,content.title),content};
      })
    )
  );
}

async function main() {
  const pages = buildDummyPages();
  let created = 0;
  for (const {id, content} of pages) {
    const dir = join(root, 'pages', id);
    await mkdir(dir, {recursive:true});
    try {
      await writeFile(join(dir, 'file.json'), JSON.stringify(content, null, 2) + '\n', {flag:'wx'});
      created++;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  console.log(`${pages.length} halaman dummy disiapkan; ${created} file lokal baru, ${pages.length-created} file yang sudah ada dipertahankan.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
