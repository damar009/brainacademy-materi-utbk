/* Paginate real DOM, then print those exact sheets. No screenshots or clipped canvases. */
const HEADING='h1,h2,h3,h4,h5,h6,.a4-question-label,.material-section__heading,.a4-review-title,.a4-question>.a4-meta,.a4-option>strong';
const ATOMIC='img,svg,math,.katex,.katex-display,figure,.material-formula';
const significant=node=>node.nodeType===1||node.nodeType===3&&node.textContent.trim();
const children=node=>[...node.childNodes].filter(significant);
const nonempty=node=>!!node&&(!!node.textContent.trim()||!!node.querySelector?.('img,svg,math'));
const hasBody=node=>children(node).some(child=>!child.matches?.(HEADING+',.a4-continuation')&&nonempty(child));

function tableGrid(table){
  const rows=[...table.tBodies].flatMap(body=>[...body.rows]),cells=[],occupied=[];
  rows.forEach((row,r)=>{
    let col=0;
    for(const cell of row.cells){
      while((occupied[col]||0)>r)col++;
      const span=cell.rowSpan===0?rows.length-r:Math.max(1,cell.rowSpan);
      const end=Math.min(rows.length,r+span),cols=Math.max(1,cell.colSpan);
      cells.push({cell,row:r,end,col,cols});
      for(let c=col;c<col+cols;c++)occupied[c]=end;
      col+=cols;
    }
  });
  return {rows,cells};
}

function tableSlice(table,grid,start,end){
  const clone=table.cloneNode(false);
  for(const child of table.children)if(!['TBODY','TFOOT'].includes(child.tagName))clone.append(child.cloneNode(true));
  const body=document.createElement('tbody');clone.append(body);
  for(let r=start;r<end;r++){
    const row=grid.rows[r].cloneNode(false);
    grid.cells.filter(c=>c.row===r||r===start&&c.row<start&&c.end>start).sort((a,b)=>a.col-b.col).forEach(c=>{
      const cell=c.cell.cloneNode(true);cell.rowSpan=Math.min(end,c.end)-Math.max(start,c.row);
      if(c.row<start)cell.dataset.continued='true';
      row.append(cell);
    });
    body.append(row);
  }
  if(end===grid.rows.length&&table.tFoot)clone.append(table.tFoot.cloneNode(true));
  return clone;
}

export function paginateA4(units,mount){
  const measure=document.createElement('div');measure.className='a4-measure a4-document';
  const ruler=document.createElement('div');ruler.className='a4-page-content';measure.append(ruler);document.body.append(measure);
  const reference=document.createElement('div');reference.className='a4-page-content';reference.style.cssText='position:absolute;height:267mm';measure.append(reference);
  const pageHeight=reference.getBoundingClientRect().height,pageWidth=reference.getBoundingClientRect().width;
  reference.remove();
  // Reserve a small rounding allowance so browser print conversion cannot add a page.
  const capacity=pageHeight-1;
  const height=(node,width=pageWidth)=>{
    ruler.style.width=width+'px';ruler.replaceChildren(node);
    const result=ruler.getBoundingClientRect().height;
    node.remove();return result;
  };
  const contentWidth=(node,width)=>{
    ruler.style.width=width+'px';ruler.replaceChildren(node);
    const style=getComputedStyle(node),result=node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    node.remove();return result;
  };
  const childWidth=(parent,child,width,fallback)=>{
    if(child.nodeType!==1)return fallback;
    ruler.style.width=width+'px';ruler.replaceChildren(parent);
    const result=child.getBoundingClientRect().width;parent.remove();return result||fallback;
  };
  function textPart(node,point,tail=false){
    const range=document.createRange();range.selectNodeContents(node);
    if(tail)range.setStart(point.node,point.offset);else range.setEnd(point.node,point.offset);
    const result=node.cloneNode(false);result.append(range.cloneContents());return result;
  }
  function splitText(node,limit,width){
    const points=[];
    function visit(parent){
      for(const child of parent.childNodes){
        if(child.nodeType===3){
          for(const word of child.textContent.matchAll(/\S+\s*/gu))points.push({node:child,offset:word.index+word[0].length});
        }else if(child.nodeType===1){
          if(child.matches(ATOMIC))points.push({node:parent,offset:[...parent.childNodes].indexOf(child)+1});
          else visit(child);
        }
      }
    }
    visit(node);
    let low=0,high=points.length-1,best=-1;
    while(low<=high){
      const mid=(low+high)>>1,part=textPart(node,points[mid]);
      if(height(part,width)<=limit){best=mid;low=mid+1}else high=mid-1;
    }
    if(best<0)return null;
    // Do not leave just one line at either end of a paragraph when it can be avoided.
    let head=textPart(node,points[best]),tail=textPart(node,points[best],true);
    const line=18; // conservative minimum, independent of hidden measurement styles
    if(nonempty(tail)&&height(head,width)<line*2)return null;
    while(best>0&&nonempty(tail)&&height(tail,width)<line*2){best--;head=textPart(node,points[best]);tail=textPart(node,points[best],true)}
    return nonempty(head)?[head,nonempty(tail)?tail:null]:null;
  }
  function wrapTable(original,table,continued=false){
    if(original.tagName==='TABLE')return table;
    const wrap=original.cloneNode(false);
    if(continued||original.querySelector(':scope>.a4-continuation')){const label=document.createElement('p');label.className='a4-continuation';label.textContent='Tabel — lanjutan';wrap.append(label)}
    wrap.append(table);return wrap;
  }
  function splitTable(node,limit,width){
    const table=node.tagName==='TABLE'?node:node.querySelector('table'),grid=tableGrid(table);
    if(!grid.rows.length)return null;
    const slice=(start,end,continued=false)=>wrapTable(node,tableSlice(table,grid,start,end),continued);
    // A rowspan-connected group stays together whenever it fits on an empty sheet.
    const groups=[];
    for(let start=0;start<grid.rows.length;){
      let end=start+1;
      for(let r=start;r<end;r++)for(const cell of grid.cells)if(cell.row===r)end=Math.max(end,cell.end);
      groups.push([start,end]);start=end;
    }
    let boundary=0;
    for(const [start,end] of groups){
      if(height(slice(0,end),width)<=limit){boundary=end;continue}
      if(height(slice(start,end),width)>capacity){
        for(let row=start+1;row<=end;row++){
          if(height(slice(0,row),width)<=limit)boundary=row;else break;
        }
      }
      break;
    }
    if(boundary)return [slice(0,boundary),boundary<grid.rows.length?slice(boundary,grid.rows.length,true):null];
    // One row can itself exceed A4. Split its cells at safe text/block boundaries.
    const first=slice(0,1),firstTable=first.tagName==='TABLE'?first:first.querySelector('table');
    const firstRow=firstTable.tBodies[0].rows[0];
    const originalCells=[...firstRow.cells];
    if(height(first,width)<=capacity)return null;
    ruler.style.width=width+'px';ruler.replaceChildren(first);
    const cellWidths=originalCells.map(cell=>cell.getBoundingClientRect().width-18);
    const headerHeight=firstTable.tHead?.getBoundingClientRect().height||0;first.remove();
    let allowance=limit-headerHeight-35;
    for(let attempt=0;attempt<5&&allowance>40;attempt++,allowance-=12){
      const head=first.cloneNode(true),headTable=head.tagName==='TABLE'?head:head.querySelector('table');
      const tail=slice(0,grid.rows.length,true),tailTable=tail.tagName==='TABLE'?tail:tail.querySelector('table');
      const headCells=[...headTable.tBodies[0].rows[0].cells],tailCells=[...tailTable.tBodies[0].rows[0].cells];
      let progress=false;
      for(let i=0;i<originalCells.length;i++){
        const copy=document.createElement('div');copy.className='a4-cell-content';copy.style.cssText='font-size:9pt;line-height:1.5';copy.append(...[...originalCells[i].childNodes].map(n=>n.cloneNode(true)));
        const result=take(copy,allowance,Math.max(24,cellWidths[i]),true);
        headCells[i].replaceChildren(...(result?.[0]?[...result[0].childNodes]:[]));
        tailCells[i].replaceChildren(...(result?.[1]?[...result[1].childNodes]:result?[]:[...copy.childNodes]));
        if(result?.[0])progress=true;
      }
      if(progress&&height(head,width)<=limit)return [head,tail];
    }
    return null;
  }
  function take(node,limit,width,force=false){
    if(limit<25)return null;
    if(height(node,width)<=limit)return [node,null];
    if(node.nodeType===3){const p=document.createElement('span');p.append(node.cloneNode(true));return splitText(p,limit,width)}
    if(node.matches('table,.material-table-wrap,.a4-table-wrap'))return splitTable(node,limit,width);
    if(node.matches(ATOMIC))return null;
    const list=children(node).filter(child=>!child.matches?.('.a4-continuation'));
    // Inline-rich text uses ranges to preserve bold, links and complete KaTeX expressions.
    if(!list.some(child=>child.nodeType===1&&/^(P|DIV|UL|OL|LI|TABLE|FIGURE|SECTION|ARTICLE|ASIDE|H[1-6])$/.test(child.tagName)))return splitText(node,limit,width);
    const head=node.cloneNode(false),tail=node.cloneNode(false),innerWidth=contentWidth(node,width);
    const continued=node.querySelector(':scope>.a4-continuation');
    if(continued)head.append(continued.cloneNode(true));
    let stop=0;
    for(;stop<list.length;stop++){
      const child=list[stop].cloneNode(true);head.append(child);
      if(height(head,width)<=limit)continue;
      const availableWidth=childWidth(head,child,width,innerWidth);
      child.remove();
      const remaining=limit-height(head,width);
      // Heading/padding/continuation labels also consume space. If this fragment has
      // no body yet, descend into its child even when that child fits A4 on its own.
      // Otherwise a near-page-size body can never fit inside its enclosing card.
      if(force||!hasBody(head)||height(child,availableWidth)>capacity-35){
        const result=take(child,remaining,availableWidth,force);
        if(result?.[0]){head.append(result[0]);if(result[1])tail.append(result[1]);stop++}
      }
      break;
    }
    for(let i=stop;i<list.length;i++)tail.append(list[i].cloneNode(true));
    // A section heading or question number must accompany actual content.
    while(head.lastElementChild?.matches(HEADING)&&nonempty(tail))tail.prepend(head.lastElementChild);
    if(!hasBody(head)||height(head,width)>limit)return null;
    if(node.tagName==='OL')tail.start=(node.start||1)+head.children.length;
    if(node.matches('.a4-option')&&nonempty(tail)&&!tail.querySelector(':scope>strong')){
      const letter=node.querySelector(':scope>strong');if(letter)tail.prepend(letter.cloneNode(true));
    }
    if(node.dataset.continuation&&nonempty(tail)){
      const label=document.createElement('p');label.className='a4-continuation';label.textContent=node.dataset.continuation+' — lanjutan';tail.prepend(label);
    }
    return [head,nonempty(tail)?tail:null];
  }
  const pages=[];
  function newPage(){
    const slot=document.createElement('section');slot.className='a4-page-slot';
    const page=document.createElement('div');page.className='a4-page';
    const content=document.createElement('div');content.className='a4-page-content a4-document';
    const number=document.createElement('footer');number.className='a4-page-number';
    page.append(content,number);slot.append(page);mount.append(slot);pages.push({slot,page,content,number});return content;
  }
  let current;
  try{
    mount.replaceChildren();current=newPage();
    for(const unit of units){
      let node=unit.cloneNode(true);
      if(node.dataset.newPage==='true'&&current.childNodes.length)current=newPage();
      let iterations=0;
      while(node){
        if(++iterations>1000)throw Error('Konten terlalu panjang untuk dipaginasi.');
        const fullHeight=height(node);
        current.append(node);
        if(current.scrollHeight<=pageHeight&&node.getBoundingClientRect().bottom<=current.getBoundingClientRect().top+capacity)break;
        node.remove();
        if(current.childNodes.length&&fullHeight<=capacity){current=newPage();continue}
        const used=current.childNodes.length?current.lastElementChild.getBoundingClientRect().bottom-current.getBoundingClientRect().top:0;
        const result=take(node,capacity-used-4,pageWidth);
        if(!result){
          if(current.childNodes.length){current=newPage();continue}
          const label=(unit.dataset.continuation||unit.querySelector('h1,h2,h3')?.textContent||'konten').trim().slice(0,120);
          throw Error(`Pembagian halaman A4 berhenti pada bagian “${label}”. Ada blok yang belum dapat ditata secara aman; konten tetap tersimpan.`);
        }
        current.append(result[0]);node=result[1];if(node)current=newPage();
      }
    }
    pages.forEach(({slot,number},i)=>{slot.setAttribute('aria-label',`Halaman ${i+1} dari ${pages.length}`);number.textContent=`${i+1} / ${pages.length}`});
    return pages;
  }finally{measure.remove()}
}
