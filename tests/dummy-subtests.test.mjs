import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDummyPages} from '../scripts/generate-dummy-subtests.mjs';

test('six other subtests have five complete dummy pages in each content category', () => {
  const pages = buildDummyPages();
  assert.equal(pages.length, 90);
  assert.equal(new Set(pages.map(page => page.id)).size, 90);
  for (const {id, content} of pages) {
    assert.match(id, /^(ppu|pbm|pk|lbi|lbe|pm)\/(materi|contoh-soal|latihan-soal)\/[a-z-]+$/);
    assert.match(content.title, /Dummy (Konsep Dasar|Strategi|Penerapan|Pendalaman|Evaluasi)$/);
    assert.equal(Object.hasOwn(content,'number'),false);
    assert.equal(content.category, id.split('/')[1]);
    if (content.category === 'materi') assert.ok(content.sections.length >= 1 && content.sections.every(section => section.content.length));
    else assert.ok(content.questions.length >= 1 && content.questions.every(question => question.options.length >= 2));
    if (content.category === 'latihan-soal') assert.equal(content.settings.showAnswerReview, false);
  }
});
