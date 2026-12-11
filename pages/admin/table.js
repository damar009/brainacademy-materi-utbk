/* Table operations preserve cells outside the edited range and never interpret formulas. */
(function () {
  const layoutFor=block=>globalThis.learningCatalog.tableLayout(block);
  function remapRichCells(block,map){
    if(!block.richCells||typeof block.richCells!=='object')return;
    const next={};
    for(const [key,value] of Object.entries(block.richCells)){
      const match=/^(-1|\d+):(\d+)$/.exec(key);if(!match)continue;
      const target=map(Number(match[1]),Number(match[2]));if(target)next[target.join(':')]=value;
    }
    if(Object.keys(next).length)block.richCells=next;else delete block.richCells;
  }
  function setCellRich(block,row,column,payload){
    const key=row+':'+column;
    if(payload){if(!block.richCells||typeof block.richCells!=='object'||Array.isArray(block.richCells))block.richCells={};block.richCells[key]=payload;}
    else if(block.richCells){delete block.richCells[key];if(!Object.keys(block.richCells).length)delete block.richCells;}
  }
  function insertRow(block,index=block.rows.length){
    const at=Math.max(0,Math.min(block.rows.length,index));
    block.rows.splice(at,0,block.headers.map(()=>''));
    remapRichCells(block,(r,c)=>[r>=at?r+1:r,c]);
  }
  function insertColumn(block,index=block.headers.length){
    const layout=layoutFor(block),at=Math.max(0,Math.min(block.headers.length,index));
    block.headers.splice(at,0,'Kolom '+(at+1));block.rows.forEach(row=>row.splice(at,0,''));
    layout.columnWidths.splice(at,0,160);layout.columnAlignments.splice(at,0,'left');block.layout=layout;
    remapRichCells(block,(r,c)=>[r,c>=at?c+1:c]);
  }
  function removeRow(block,index){
    if(index<0||index>=block.rows.length)return;
    block.rows.splice(index,1);remapRichCells(block,(r,c)=>r===index?null:[r>index?r-1:r,c]);
  }
  function removeColumn(block,index){
    if(block.headers.length<=1||index<0||index>=block.headers.length)return;
    const layout=layoutFor(block);block.headers.splice(index,1);block.rows.forEach(row=>row.splice(index,1));
    layout.columnWidths.splice(index,1);layout.columnAlignments.splice(index,1);block.layout=layout;
    remapRichCells(block,(r,c)=>c===index?null:[r,c>index?c-1:c]);
  }
  function columnLabel(index){
    let label='',n=index+1;while(n>0){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26);}return label;
  }
  function moveRow(block,index,direction){
    const target=index+direction;if(![-1,1].includes(direction)||index<0||index>=block.rows.length||target<0||target>=block.rows.length)return index;
    [block.rows[index],block.rows[target]]=[block.rows[target],block.rows[index]];remapRichCells(block,(r,c)=>[r===index?target:r===target?index:r,c]);return target;
  }
  function moveColumn(block,index,direction){
    const target=index+direction;if(![-1,1].includes(direction)||index<0||index>=block.headers.length||target<0||target>=block.headers.length)return index;
    const layout=layoutFor(block),swap=list=>{[list[index],list[target]]=[list[target],list[index]]};
    swap(block.headers);block.rows.forEach(swap);swap(layout.columnWidths);swap(layout.columnAlignments);if(block.layout?.columnWidths)block.layout.columnWidths=layout.columnWidths;if(block.layout?.columnAlignments)block.layout.columnAlignments=layout.columnAlignments;remapRichCells(block,(r,c)=>[r,c===index?target:c===target?index:c]);return target;
  }
  function resizeCells(root){
    if(!root)return;
    const rows=root.matches?.('[data-sheet-row]')?[root]:root.querySelectorAll('[data-sheet-row]');
    for(const row of rows){
      const fields=[...row.querySelectorAll('textarea:not([hidden]),[data-rich-cell]')];fields.forEach(field=>{field.style.height='auto'});
      const height=Math.max(38,...fields.map(field=>field.scrollHeight));fields.forEach(field=>{field.style.height=height+'px'});
    }
  }
  function applyEditorWidths(root,widths){
    const grid=root.querySelector('.table-editor-grid');
    grid.querySelectorAll('[data-editor-column]').forEach((column,i)=>{column.style.width=widths[i]+'px'});
    grid.style.width=(44+widths.reduce((sum,width)=>sum+width,0))+'px';
    root.querySelectorAll('[data-table-resize-column]').forEach((handle,i)=>handle.setAttribute('aria-valuenow',String(widths[i])));
    resizeCells(root);
  }
  const widthsKey=(page,path)=>'brainacademy.editor-columns.v1:'+page+':'+path;
  function readEditorWidths(page,path){
    try{const widths=JSON.parse(globalThis.localStorage.getItem(widthsKey(page,path)));return Array.isArray(widths)&&widths.length<=2000&&widths.every(width=>Number.isInteger(width)&&width>=40&&width<=1200)?widths:[];}catch{return [];}
  }
  function saveEditorWidths(page,path,widths){
    try{globalThis.localStorage.setItem(widthsKey(page,path),JSON.stringify(widths));}catch{/* Editing also works when browser storage is unavailable. */}
  }
  function bindColumnResize(container,widthsFor,remember=()=>{}){
    let drag=null;
    const handleFor=event=>event.target.closest('[data-table-resize-column]');
    const setWidth=(root,widths,index,width)=>{widths[index]=Math.max(40,Math.min(1200,Math.round(width)));applyEditorWidths(root,widths)};
    const finish=(event,cancel=false)=>{
      if(!drag||event.pointerId!==drag.pointerId)return;
      const current=drag;drag=null;
      if(cancel)setWidth(current.root,current.widths,current.index,current.startWidth);
      else remember(current.root,current.widths);
      current.root.classList.remove('is-resizing-column');
      if(current.handle.hasPointerCapture(current.pointerId))current.handle.releasePointerCapture(current.pointerId);
    };
    container.addEventListener('pointerdown',event=>{
      const handle=handleFor(event);if(!handle||event.button!==0||drag)return;
      event.preventDefault();const root=handle.closest('.table-editor'),widths=widthsFor(root),index=Number(handle.dataset.tableResizeColumn);
      drag={handle,root,widths,index,startX:event.clientX,startWidth:widths[index],pointerId:event.pointerId};
      handle.focus({preventScroll:true});handle.setPointerCapture(event.pointerId);root.classList.add('is-resizing-column');
    });
    container.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.pointerId)return;setWidth(drag.root,drag.widths,drag.index,drag.startWidth+event.clientX-drag.startX)});
    container.addEventListener('pointerup',event=>finish(event));
    container.addEventListener('pointercancel',event=>finish(event,true));
    container.addEventListener('lostpointercapture',event=>finish(event));
    container.addEventListener('dblclick',event=>{const handle=handleFor(event);if(!handle)return;event.preventDefault();const root=handle.closest('.table-editor'),widths=widthsFor(root);setWidth(root,widths,Number(handle.dataset.tableResizeColumn),190);remember(root,widths)});
    container.addEventListener('keydown',event=>{
      const handle=handleFor(event);if(!handle||!['ArrowLeft','ArrowRight','Home','Escape'].includes(event.key))return;
      if(event.key==='Escape'){if(drag)finish({pointerId:drag.pointerId},true);return;}
      event.preventDefault();const root=handle.closest('.table-editor'),widths=widthsFor(root),index=Number(handle.dataset.tableResizeColumn);
      setWidth(root,widths,index,event.key==='Home'?190:widths[index]+(event.key==='ArrowLeft'?-1:1)*(event.shiftKey?1:10));
      remember(root,widths);
    });
  }
  function parseTSV(input){
    const text=String(input).replace(/\r\n?/g,'\n'),rows=[];
    let row=[],cell='',quoted=false,atStart=true;
    for(let i=0;i<text.length;i++){
      const char=text[i];
      if(quoted){
        if(char==='"'&&text[i+1]==='"'){cell+='"';i++;}
        else if(char==='"')quoted=false;
        else cell+=char;
      }else if(char==='"'&&atStart){quoted=true;atStart=false;}
      else if(char==='\t'){row.push(cell);cell='';atStart=true;}
      else if(char==='\n'){row.push(cell);rows.push(row);row=[];cell='';atStart=true;}
      else {cell+=char;atStart=false;}
    }
    if(quoted)throw Error('Tanda kutip pada data salinan belum lengkap. Salin ulang rentang dari Google Sheets.');
    if(cell!==''||row.length||!rows.length){row.push(cell);rows.push(row);}
    return rows;
  }
  function parseClipboard(text,html=''){
    if(html&&typeof DOMParser==='function'){
      const table=new DOMParser().parseFromString(html,'text/html').querySelector('table');
      if(table){
        const rows=[];
        Array.from(table.rows).forEach((row,r)=>{
          rows[r]??=[];let c=0;
          Array.from(row.cells).forEach(cell=>{
            while(rows[r][c]!==undefined)c++;
            const copy=cell.cloneNode(true);copy.querySelectorAll('br').forEach(br=>br.replaceWith('\n'));
            const spanRows=Math.min(cell.rowSpan||table.rows.length-r,table.rows.length-r);
            if((r+spanRows)*(c+cell.colSpan)>20000)throw Error('Rentang terlalu besar. Tempel maksimal 20.000 sel sekaligus.');
            for(let dr=0;dr<spanRows;dr++)for(let dc=0;dc<cell.colSpan;dc++){
              rows[r+dr]??=[];rows[r+dr][c+dc]=dr===0&&dc===0?copy.textContent:'';
            }
            c+=cell.colSpan;
          });
        });
        if(rows.length)return rows.map(row=>Array.from({length:row.length},(_,i)=>row[i]??''));
      }
    }
    return parseTSV(text);
  }
  function pasteRange(block,rows,{row=0,column=0}={}){
    if(!Array.isArray(rows)||!rows.length||rows.some(cells=>!Array.isArray(cells)||cells.some(cell=>typeof cell!=='string')))throw Error('Rentang tabel tidak valid.');
    if(!Number.isInteger(row)||row< -1||!Number.isInteger(column)||column<0)throw Error('Posisi tempel tidak valid.');
    const width=Math.max(...rows.map(cells=>cells.length));
    if(!width)throw Error('Rentang tabel kosong.');
    if((Math.max(0,row)+rows.length)*Math.max(block.headers.length,column+width)>20000)throw Error('Rentang terlalu besar. Tempel maksimal 20.000 sel sekaligus.');
    while(block.headers.length<column+width)insertColumn(block);
    const bodyStart=Math.max(0,row),bodyRows=rows.length-(row===-1?1:0);
    while(block.rows.length<bodyStart+bodyRows)insertRow(block);
    rows.forEach((cells,r)=>Array.from({length:width},(_,c)=>cells[c]??'').forEach((value,c)=>{
      const targetRow=row===-1&&r===0?-1:bodyStart+r-(row===-1?1:0);
      if(targetRow===-1)block.headers[column+c]=value;
      else block.rows[targetRow][column+c]=value;
    }));
    remapRichCells(block,(r,c)=>r>=row&&r<row+rows.length&&c>=column&&c<column+width?null:[r,c]);
    return {rows:rows.length,columns:width};
  }
  globalThis.editorTable={insertRow,insertColumn,removeRow,removeColumn,setCellRich,columnLabel,moveRow,moveColumn,resizeCells,applyEditorWidths,readEditorWidths,saveEditorWidths,bindColumnResize,parseTSV,parseClipboard,pasteRange};
})();
