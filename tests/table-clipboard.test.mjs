import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const source=(await Promise.all(['assets/js/catalog.js','pages/admin/table.js'].map(read))).join('\n');
const ctx={};vm.runInNewContext(source,ctx);const {editorTable:table,learningCatalog:catalog}=ctx;
const plain=x=>JSON.parse(JSON.stringify(x));
const fixture=()=>({headers:['Kode','Judul','Catatan'],rows:[['A','Pertama','Simpan ini'],['B','Kedua','Tetap utuh']],layout:{columnWidths:[50,220,180],columnAlignments:['center','left','right']}});
test('insertion supports the beginning, middle, and end while preserving cell contents and column settings',()=>{
 const block=fixture();table.insertColumn(block,1);assert.deepEqual(block.headers,['Kode','Kolom 2','Judul','Catatan']);assert.deepEqual(block.rows[0],['A','','Pertama','Simpan ini']);assert.deepEqual(plain(block.layout.columnWidths),[50,160,220,180]);assert.deepEqual(plain(block.layout.columnAlignments),['center','left','left','right']);
 table.insertRow(block,1);assert.deepEqual(plain(block.rows[1]),['','','','']);assert.deepEqual(block.rows[2],['B','','Kedua','Tetap utuh']);
 table.insertColumn(block,0);table.insertColumn(block);table.insertRow(block,0);table.insertRow(block);
 assert.deepEqual(plain(block.rows[0]),Array(6).fill(''));assert.equal(block.rows.at(-1).length,6);assert.equal(block.rows[1][1],'A');assert.equal(block.rows[3][2],'');assert.equal(block.rows[3][3],'Kedua');
});
test('50px columns are valid and survive layout normalization',()=>{
 const block=fixture();assert.equal(catalog.validTableLayout(block.layout,3),true);assert.deepEqual(plain(catalog.tableLayout(block).columnWidths),[50,220,180]);
 for(const width of [10,11,40,50,75,600])assert.equal(catalog.validTableLayout({columnWidths:[width]},1),true);
 for(const width of [0,9,601,50.5])assert.equal(catalog.validTableLayout({columnWidths:[width]},1),false);
});
test('Sheets TSV preserves blank cells, escaped quotes, tabs and line breaks inside cells',()=>{
 assert.deepEqual(plain(table.parseTSV('A\tB\t\r\n1\t"dua\nbaris"\t"Ia berkata ""ya"""\r\n')), [['A','B',''],['1','dua\nbaris','Ia berkata "ya"']]);
 assert.deepEqual(plain(table.parseTSV('"tab\tdalam sel"\tX\n\t\n')), [['tab\tdalam sel','X'],['','']]);
 assert.throws(()=>table.parseTSV('A\t"belum ditutup'),/kutip/);
});
test('pasting into a body cell expands the table and preserves values outside the pasted rectangle',()=>{
 const block=fixture();table.pasteRange(block,[['Baru',''],['=SUM(A1:A2)','<script>teks</script>'],['Terakhir','D']],{row:1,column:1});
 assert.deepEqual(block.rows[0],['A','Pertama','Simpan ini']);assert.deepEqual(block.rows[1],['B','Baru','']);assert.deepEqual(plain(block.rows[2]),['','=SUM(A1:A2)','<script>teks</script>']);assert.deepEqual(plain(block.rows[3]),['','Terakhir','D']);assert.equal(block.layout.columnWidths[0],50);
 table.pasteRange(block,[['Kolom tambahan']],{row:0,column:3});assert.equal(block.headers.length,4);assert.equal(block.rows[0][3],'Kolom tambahan');assert.equal(block.layout.columnWidths[3],160);
});
test('pasting into a header uses the first row as column titles and leaves other columns intact',()=>{
 const block=fixture();table.pasteRange(block,[['Topik','Info'],['Isi baru','Catatan baru']],{row:-1,column:1});
 assert.deepEqual(block.headers,['Kode','Topik','Info']);assert.deepEqual(block.rows[0],['A','Isi baru','Catatan baru']);assert.deepEqual(block.rows[1],['B','Kedua','Tetap utuh']);
 table.pasteRange(block,[['X','Y','Z','W'],['1','2','3','4'],['5','6','7','8']],{row:-1,column:0});assert.equal(block.headers.length,4);assert.deepEqual(plain(block.rows),[['1','2','3','4'],['5','6','7','8']]);assert.equal(block.layout.columnWidths.length,4);
});

test('short rows clear blank cells within the pasted rectangle while keeping neighboring cells',()=>{
 const block=fixture();table.pasteRange(block,[['X','Y'],['Z']],{row:0,column:0});assert.deepEqual(block.rows,[['X','Y','Simpan ini'],['Z','','Tetap utuh']]);
});

test('moving columns carries headers, every row, widths and alignments together',()=>{
 const block=fixture(),before=structuredClone(block);assert.equal(table.moveColumn(block,1,-1),0);assert.deepEqual(block.headers,['Judul','Kode','Catatan']);assert.deepEqual(block.rows,[['Pertama','A','Simpan ini'],['Kedua','B','Tetap utuh']]);assert.deepEqual(plain(block.layout.columnWidths),[220,50,180]);assert.deepEqual(plain(block.layout.columnAlignments),['left','center','right']);table.moveColumn(block,0,1);assert.deepEqual(plain(block),before);
 const edge=structuredClone(block);assert.equal(table.moveColumn(block,0,-1),0);assert.equal(table.moveColumn(block,2,1),2);assert.deepEqual(plain(block),edge);
});
test('moving rows changes only their order and boundary moves are harmless',()=>{
 const block=fixture(),before=structuredClone(block);assert.equal(table.moveRow(block,0,1),1);assert.deepEqual(block.rows,[['B','Kedua','Tetap utuh'],['A','Pertama','Simpan ini']]);assert.deepEqual(block.headers,before.headers);assert.deepEqual(block.layout,before.layout);table.moveRow(block,1,-1);assert.deepEqual(block,before);table.moveRow(block,0,-1);table.moveRow(block,1,1);assert.deepEqual(block,before);
});
test('spreadsheet column letters keep working after Z',()=>{assert.deepEqual([0,25,26,27,51,52].map(table.columnLabel),['A','Z','AA','AB','AZ','BA']);});

test('rich cells travel with columns and rows, including insertion, deletion, and headers',()=>{
 const block=fixture(),payload=source=>({version:1,source,doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:source,marks:[{type:'subscript'}]}]}]}});
 table.setCellRich(block,-1,1,payload('Judul'));table.setCellRich(block,0,1,payload('Pertama'));table.setCellRich(block,1,2,payload('Tetap utuh'));
 table.moveColumn(block,1,-1);assert.equal(block.richCells['-1:0'].source,'Judul');assert.equal(block.richCells['0:0'].source,'Pertama');
 table.moveRow(block,0,1);assert.equal(block.richCells['1:0'].source,'Pertama');assert.equal(block.richCells['0:2'].source,'Tetap utuh');
 table.insertRow(block,0);table.insertColumn(block,1);assert.equal(block.richCells['2:0'].source,'Pertama');assert.equal(block.richCells['1:3'].source,'Tetap utuh');assert.equal(block.richCells['-1:0'].source,'Judul');
 table.removeRow(block,0);table.removeColumn(block,1);assert.equal(block.richCells['1:0'].source,'Pertama');assert.equal(block.richCells['0:2'].source,'Tetap utuh');
 table.removeColumn(block,0);assert.equal(block.richCells['-1:0'],undefined);assert.equal(block.richCells['1:0'],undefined);assert.equal(block.richCells['0:1'].source,'Tetap utuh');
 table.removeRow(block,0);assert.equal(block.richCells,undefined);
});
test('range paste clears rich metadata only inside the replaced rectangle, even for blank cells',()=>{
 const block=fixture();block.richCells={'-1:0':{source:'Kode'},'0:0':{source:'A'},'0:1':{source:'Pertama'},'1:2':{source:'Tetap utuh'}};
 table.pasteRange(block,[['X','']],{row:0,column:1});assert.equal(block.richCells['0:1'],undefined);assert.equal(block.richCells['0:0'].source,'A');assert.equal(block.richCells['1:2'].source,'Tetap utuh');
 table.pasteRange(block,[['Judul baru']],{row:-1,column:0});assert.equal(block.richCells['-1:0'],undefined);assert.equal(block.richCells['0:0'].source,'A');
});
