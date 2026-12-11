/* Restricted inline formatting shared by the editor preview and reader. */
(function () {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const delimiters = [['$$','$$'], ['\\[','\\]'], ['\\(','\\)'], ['$','$']];
  function mathAt(text, offset) {
    for (const [open, close] of delimiters) {
      if (!text.startsWith(open, offset)) continue;
      let end = offset + open.length;
      while ((end = text.indexOf(close, end)) !== -1) {
        let slashes = 0;
        for (let i=end-1; i>=0 && text[i]==='\\'; i--) slashes++;
        // The backslash in a closing \\) or \\] is itself part of the delimiter.
        if (slashes % 2 === 0) return text.slice(offset, end + close.length);
        end += close.length;
      }
    }
    return null;
  }
  function parse(value) {
    const text=String(value ?? '');
    const root={children:[]}, stack=[root];
    const add=node=>stack.at(-1).children.push(node);
    for(let i=0; i<text.length;) {
      const math=mathAt(text,i);
      if(math){add({raw:math,math:true});i+=math.length;continue;}
      if(text[i]==='\\' && /[*~_$\\]/.test(text[i+1]||'')){
        add({raw:text.slice(i,i+2),literal:text[i+1]});i+=2;continue;
      }
      if(text[i]!=='*' && !text.startsWith('~~',i)){add({raw:text[i++]});continue;}
      const char=text[i];let end=i;
      while(text[end]===char)end++;
      let count=end-i;
      // A lone tilde is ordinary punctuation.
      if(char==='~' && count<2){add({raw:text[i++]});continue;}
      const canClose=i>0 && !/\s/.test(text[i-1]);
      const canOpen=end<text.length && !/\s/.test(text[end]);
      while(canClose && stack.length>1 && stack.at(-1).marker[0]===char && stack.at(-1).marker.length<=count){
        const node=stack.pop();node.closed=true;count-=node.marker.length;
      }
      while(canOpen && count>0 && stack.length<64){
        const size=char==='~'?2:count>=2?2:1;
        if(count<size)break;
        const marker=char.repeat(size),node={marker,tag:char==='~'?'del':size===2?'strong':'em',children:[]};
        add(node);stack.push(node);count-=size;
      }
      if(count)add({raw:char.repeat(count)});
      i=end;
    }
    return root;
  }
  function output(node, plain=false, options={}) {
    if(node.raw!==undefined){
      if(plain)return node.raw;
      if(node.math)return options.math?options.math(node.raw):escape(node.raw);
      if(node.literal==='$')return '<span class="format-literal">$</span>';
      return escape(node.literal??node.raw).replace(/\r\n|\r|\n/g,'<br>');
    }
    const body=node.children.map(child=>output(child,plain,options)).join('');
    if(!node.marker)return body;
    if(!node.closed)return (plain?node.marker:escape(node.marker))+body;
    return plain?body:`<${node.tag}>${body}</${node.tag}>`;
  }
  const inline=(value,options)=>output(parse(value),false,options);
  const clear=value=>output(parse(value),true);
  const plain=value=>clear(value).replace(/\\([*~_$\\])/g,'$1');
  // Paragraph lists use text markers, keeping the existing paragraph JSON schema.
  function listLine(line){
    const match=/^([ \t]*)([-+*]|\d{1,7}[.)]|[a-zA-Z][.)])(?:[ \t]+(.*)|$)/.exec(line);
    if(!match)return null;
    const marker=match[2],style=/^\d/.test(marker)?'number':/^[a-zA-Z]/.test(marker)?'letter':'bullet';
    return {indent:Math.min(32,match[1].replace(/\t/g,'  ').length),space:match[1],marker,style,text:match[3]||''};
  }
  function blocks(value,options){
    const text=String(value??'').replace(/\r\n?/g,'\n'),lines=text.split('\n'),mathLines=new Set();
    // A displayed formula is a single token: its internal lines are never lists.
    for(let i=0,line=0;i<text.length;){
      const math=mathAt(text,i);
      if(math){const count=(math.match(/\n/g)||[]).length;if(count)for(let n=line;n<=line+count;n++)mathLines.add(n);line+=count;i+=math.length;}
      else {if(text[i]==='\n')line++;i+=text[i]==='\\'?2:1;}
    }
    const tokens=[];
    for(let i=0;i<lines.length;i++){
      if(mathLines.has(i)){let raw=lines[i];while(mathLines.has(i+1))raw+='\n'+lines[++i];tokens.push({raw,list:null});}
      else tokens.push({raw:lines[i],list:listLine(lines[i])});
    }
    function group(start){
      const first=tokens[start].list,{indent,style}=first,tag=style==='bullet'?'ul':'ol';
      const type=style==='letter'?(/[A-Z]/.test(first.marker)?'A':'a'):null;
      const initial=style==='number'?Math.max(1,Math.min(1000000,parseInt(first.marker))):style==='letter'?first.marker.toLowerCase().charCodeAt(0)-96:1;
      let html=`<${tag} class="material-list"${type?` type="${type}"`:''}${initial!==1?` start="${initial}"`:''}>`,i=start;
      while(i<tokens.length){
        const token=tokens[i];if(!token.list||token.list.indent!==indent||token.list.style!==style)break;
        html+='<li>'+inline(token.list.text,options);i++;
        while(i<tokens.length){
          const next=tokens[i],spaces=next.raw.match(/^[ \t]*/)[0].replace(/\t/g,'  ').length;
          if(next.list&&next.list.indent>indent){const child=group(i);html+=child.html;i=child.next;}
          else if(!next.list&&next.raw.trim()&&spaces>indent){html+='<br>'+inline(next.raw.trimStart(),options);i++;}
          else break;
        }
        html+='</li>';
      }
      return {html:html+`</${tag}>`,next:i};
    }
    let html='',paragraph=[];
    const flush=()=>{if(paragraph.length){html+='<p>'+inline(paragraph.join('\n'),options)+'</p>';paragraph=[];}};
    for(let i=0;i<tokens.length;){
      if(tokens[i].list){flush();const list=group(i);html+=list.html;i=list.next;}
      else {if(!tokens[i].raw.trim())flush();else paragraph.push(tokens[i].raw);i++;}
    }
    flush();return html;
  }
  function editLines(value,start,end,action){
    const text=String(value),from=start===0?0:text.lastIndexOf('\n',start-1)+1;
    let to=text.indexOf('\n',Math.max(start,end>start&&text[end-1]==='\n'?end-1:end));if(to<0)to=text.length;
    for(let i=0;i<text.length;){const math=mathAt(text,i);if(math){if(math.includes('\n')&&i<to&&i+math.length>from)return {value:text,start,end,error:'Pilih teks di luar rumus terpisah untuk mengatur daftar.'};i+=math.length;}else i++;}
    const counters=new Map();
    const changed=text.slice(from,to).split('\n').map(line=>{
      const item=listLine(line),space=item?.space||line.match(/^[ \t]*/)[0],body=item?item.text:line.trimStart();
      if(action==='paragraph')return body;
      if(action==='indent'||action==='outdent'){
        if(!item)return line;
        return (action==='indent'?'  '+space:space.replace(/^(?:\t| {1,2})/,''))+item.marker+' '+body;
      }
      if(!body&&from!==to)return line;
      const n=(counters.get(space)||0)+1;counters.set(space,n);
      for(const key of counters.keys())if(key.length>space.length)counters.delete(key);
      const marker=action==='number'?n+'.':action==='letter'?String.fromCharCode(97+(n-1)%26)+'.':'-';
      return space+marker+' '+body;
    }).join('\n');
    const result=text.slice(0,from)+changed+text.slice(to),caret=start===end;
    return {value:result,start:caret?Math.max(from,Math.min(from+changed.length,start+changed.length-(to-from))):from,end:caret?Math.max(from,Math.min(from+changed.length,start+changed.length-(to-from))):from+changed.length};
  }
  function listText(block){
    const label=value=>String(value||'').replace(/[\\*~]/g,'\\$&');
    const line=item=>(item.label?'**'+label(item.label)+'** ':'')+(item.text||'');
    return (block.items||[]).map((item,i)=>{
      const marker=block.style==='number'?(i+1)+'.':block.style==='letter'?String.fromCharCode(65+i%26)+'.':'-';
      return marker+' '+line(item).replace(/\n/g,'\n  ')+(item.details||[]).map(detail=>'\n  - '+line(detail).replace(/\n/g,'\n    ')).join('');
    }).join('\n');
  }
  function continueList(value,start,end){
    const text=String(value),from=start===0?0:text.lastIndexOf('\n',start-1)+1,to=text.indexOf('\n',start),line=text.slice(from,to<0?text.length:to),item=listLine(line);
    if(!item||start<from+item.space.length+item.marker.length)return null;
    const guarded=editLines(text,start,end,'indent');if(guarded.error)return guarded;
    if(!item.text.trim()){
      const replacement=item.space.length?item.space.replace(/^(?:\t| {1,2})/,'')+item.marker+' ':'';
      return {value:text.slice(0,from)+replacement+text.slice(to<0?text.length:to),start:from+replacement.length,end:from+replacement.length};
    }
    const marker=item.style==='number'?(parseInt(item.marker)+1)+'.':item.style==='letter'?String.fromCharCode(item.marker.charCodeAt(0)+(/[zZ]/.test(item.marker)?-25:1))+'.':item.marker;
    const addition='\n'+item.space+marker+' ',caret=start+addition.length;
    return {value:text.slice(0,start)+addition+text.slice(end),start:caret,end:caret};
  }
  function edit(value,start,end,action) {
    const text=String(value), marker=({bold:'**',italic:'*',strike:'~~'})[action];
    // Formatting a partial formula would alter its operators or LaTeX commands.
    const mathRanges=[];
    for(let i=0;i<text.length;){
      const math=mathAt(text,i);
      if(math){
        const last=i+math.length;mathRanges.push([i,last]);
        if(start!==end&&((start>i&&start<last)||(end>i&&end<last)) || start===end&&action!=='clear'&&start>i&&start<last)
          return {value:text,start,end,error:'Pilih teks di luar rumus untuk memakai toolbar format.'};
        i=last;
      }else i+=text[i]==='\\'?2:1;
    }
    if(action==='clear') {
      const all=start===end;let from=all?0:start,to=all?text.length:end;
      if(!all){for(const marker of ['**','~~','*']){while(from>=marker.length&&text.slice(from-marker.length,from)===marker&&text.slice(to,to+marker.length)===marker){from-=marker.length;to+=marker.length;}}}
      const replacement=clear(text.slice(from,to));
      return {value:text.slice(0,from)+replacement+text.slice(to),start:from,end:from+replacement.length};
    }
    if(!marker)return {value:text,start,end};
    const size=marker.length, selected=text.slice(start,end);
    const oddStars=(before,after)=>(before.match(/\*+$/)?.[0].length||0)%2===1&&(after.match(/^\*+/)?.[0].length||0)%2===1;
    const aroundItalic=action!=='italic'||oddStars(text.slice(0,start),text.slice(end));
    const selectedItalic=action!=='italic'||oddStars(selected.match(/^\*+/)?.[0]||'',selected.match(/\*+$/)?.[0]||'');
    // Format each option/line independently, so toggling a multiline selection stays balanced.
    const hasMultilineMath=mathRanges.some(([a,b])=>a>=start&&b<=end&&/\r|\n/.test(text.slice(a,b)));
    if(/[\r\n]/.test(selected)&&!hasMultilineMath){
      const lines=selected.split(/(\r\n|\r|\n)/);
      const wrapped=line=>{const value=line.trim();return value.length>2*size&&value.startsWith(marker)&&value.endsWith(marker)&&(action!=='italic'||oddStars(value.match(/^\*+/)?.[0]||'',value.match(/\*+$/)?.[0]||''));};
      const remove=lines.filter(line=>/\S/.test(line)).every(wrapped);
      const replacement=lines.map(line=>! /\S/.test(line)?line:line.replace(/^(\s*)(.*?)(\s*)$/,(_,leading,body,trailing)=>leading+(remove?body.slice(size,-size):wrapped(body)?body:marker+body+marker)+trailing)).join('');
      return {value:text.slice(0,start)+replacement+text.slice(end),start,end:start+replacement.length};
    }
    // Toggle off an existing wrapper, including when only its inner text is selected.
    if(aroundItalic && start>=size && text.slice(start-size,start)===marker && text.slice(end,end+size)===marker) {
      return {value:text.slice(0,start-size)+selected+text.slice(end+size),start:start-size,end:end-size};
    }
    if(selectedItalic && selected.length>2*size && selected.startsWith(marker)&&selected.endsWith(marker)){
      const inner=selected.slice(size,-size);return {value:text.slice(0,start)+inner+text.slice(end),start,end:start+inner.length};
    }
    // Leave surrounding whitespace and line boundaries outside the emphasis markers.
    if(start!==end){
      const leading=selected.match(/^\s*/)[0],trailing=selected.match(/\s*$/)[0];
      if(leading.length===selected.length)return {value:text,start,end};
      const inner=marker+selected.slice(leading.length,selected.length-trailing.length)+marker;
      return {value:text.slice(0,start)+leading+inner+trailing+text.slice(end),start:start+leading.length,end:start+leading.length+inner.length};
    }
    return {value:text.slice(0,start)+marker+marker+text.slice(end),start:start+size,end:start+size};
  }
  const textColors={black:{label:'Hitam',value:'#000000'},red:{label:'Merah',value:'#b91c1c'},blue:{label:'Biru',value:'#1d4ed8'},green:{label:'Hijau',value:'#166534'},orange:{label:'Oranye',value:'#9a3412'},purple:{label:'Ungu',value:'#7e22ce'}};
  const highlightColors={yellow:{label:'Kuning',value:'#fef08a'},green:{label:'Hijau',value:'#bbf7d0'},blue:{label:'Biru',value:'#bfdbfe'},pink:{label:'Merah muda',value:'#fbcfe8'},orange:{label:'Oranye',value:'#fed7aa'},purple:{label:'Ungu',value:'#e9d5ff'}};
  const richMarks={bold:'strong',italic:'em',strike:'del',subscript:'sub',superscript:'sup',textColor:'span',highlight:'mark'};
  const validMark=mark=>mark&&Object.hasOwn(richMarks,mark.type)&&
    (['textColor','highlight'].includes(mark.type)?typeof mark.attrs?.color==='string'&&Object.hasOwn(mark.type==='textColor'?textColors:highlightColors,mark.attrs.color):true);
  function validRich(doc){
    if(!doc||doc.type!=='doc')return false;
    let count=0;const children={doc:['paragraph','heading','bulletList','orderedList'],heading:['text','hardBreak','math'],paragraph:['text','hardBreak','math'],listItem:['paragraph','heading','bulletList','orderedList'],bulletList:['listItem'],orderedList:['listItem']};
    const visit=(node,depth=0)=>{
      if(!node||typeof node!=='object'||depth>32||++count>20000)return false;
      if(node.marks&&(!Array.isArray(node.marks)||node.marks.length>7||!node.marks.every(validMark)))return false;
      if(node.type==='text')return typeof node.text==='string';
      if(node.type==='heading'&&node.attrs?.level!==3)return false;
      if(node.type==='hardBreak')return !node.content?.length;
      if(node.type==='math')return typeof node.attrs?.raw==='string'&&node.attrs.raw.length<20000&&!node.content?.length;
      if(!Object.hasOwn(children,node.type)||!Array.isArray(node.content)&&node.content!==undefined)return false;
      return (node.content||[]).every(child=>child&&children[node.type].includes(child.type)&&visit(child,depth+1));
    };
    return visit(doc);
  }
  function rich(doc,{math}={}){
    if(!validRich(doc))return '';
    const marked=(html,node)=>(node.marks||[]).reduce((html,mark)=>mark.type==='textColor'?`<span class="rich-text-color" data-rich-color="${mark.attrs.color}">${html}</span>`:mark.type==='highlight'?`<mark class="rich-highlight" data-rich-highlight="${mark.attrs.color}">${html}</mark>`:`<${richMarks[mark.type]}>${html}</${richMarks[mark.type]}>`,html);
    const render=node=>{
      if(node.type==='text')return marked(escape(node.text),node);
      if(node.type==='hardBreak')return '<br>';
      if(node.type==='math')return marked(math?math(node.attrs.raw):escape(node.attrs.raw),node);
      const body=(node.content||[]).map(render).join('');
      if(node.type==='doc')return body;
      if(node.type==='paragraph')return '<p>'+body+'</p>';
      if(node.type==='heading')return '<h3 class="material-subheading">'+body+'</h3>';
      if(node.type==='listItem')return '<li>'+body+'</li>';
      const tag=node.type==='bulletList'?'ul':'ol',type=['1','a','A','i','I'].includes(node.attrs?.type)?node.attrs.type:null;
      const start=Number.isInteger(node.attrs?.start)&&node.attrs.start>0&&node.attrs.start<=1000000?node.attrs.start:1;
      return `<${tag} class="material-list"${type?` type="${type}"`:''}${tag==='ol'&&start!==1?` start="${start}"`:''}>${body}</${tag}>`;
    };
    return render(doc);
  }
  function listMarker(value,type){
    if(type==='a'||type==='A'){
      let result='';for(let n=value;n>0;n=Math.floor((n-1)/26))result=String.fromCharCode((type==='A'?65:97)+(n-1)%26)+result;return result;
    }
    if((type==='i'||type==='I')&&value>0&&value<4000){
      let result='',n=value;for(const [amount,symbol] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=amount){result+=symbol;n-=amount;}return type==='i'?result.toLowerCase():result;
    }
    return String(value);
  }
  function richSource(doc){
    const literal=text=>text.replace(/[\\*~$]/g,'\\$&');
    const marked=(text,node)=>(node.marks||[]).reduce((text,mark)=>{const pair=({bold:['**','**'],italic:['*','*'],strike:['~~','~~'],subscript:['<sub>','</sub>'],superscript:['<sup>','</sup>']})[mark.type];return pair?pair[0]+text+pair[1]:text;},text);
    const line=node=>{
      if(node.type==='text')return marked(literal(node.text),node);
      if(node.type==='math')return marked(node.attrs.raw,node);
      if(node.type==='hardBreak')return '\n';
      return (node.content||[]).map(line).join('');
    };
    const block=(node,depth=0)=>{
      if(node.type==='paragraph'||node.type==='heading')return line(node);
      if(node.type==='bulletList'||node.type==='orderedList')return (node.content||[]).map((item,i)=>{
        const marker=node.type==='bulletList'?'-':listMarker(i+(node.attrs?.start||1),node.attrs?.type)+'.';
        return (item.content||[]).map((child,j)=>child.type==='paragraph'?(j===0?'  '.repeat(depth)+marker+' ':'  '.repeat(depth+1))+line(child).replace(/\n/g,'\n'+'  '.repeat(depth+1)):block(child,depth+1)).join('\n');
      }).join('\n');
      return (node.content||[]).map(child=>block(child,depth)).join('\n\n');
    };
    return block(doc);
  }
  function paragraph(block){
    const saved=block.richText;
    return saved?.version===1&&saved.source===block.text&&validRich(saved.doc)?rich(saved.doc):blocks(block.text);
  }

  function tableCell(block,row,column,options){
    const source=(row===-1?block.headers:block.rows[row])[column],saved=block.richCells?.[row+':'+column];
    return saved?.version===1&&saved.source===source&&validRich(saved.doc)?rich(saved.doc,options):inline(source,options);
  }

  let mathReady;
  function loadMath(){
    if(globalThis.renderMathInElement)return Promise.resolve();
    if(mathReady)return mathReady;
    if(!document.querySelector('[data-format-math-css]')){
      const css=document.createElement('link');css.rel='stylesheet';css.href='assets/vendor/katex/katex.min.css';css.dataset.formatMathCss='true';document.head.appendChild(css);
    }
    const script=src=>new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=reject;document.head.appendChild(el)});
    mathReady=script('assets/vendor/katex/katex.min.js').then(()=>script('assets/vendor/katex/auto-render.min.js')).catch(error=>{mathReady=null;throw error});
    return mathReady;
  }
  async function renderMath(root){
    if(!root || !/\$|\\[([]/.test(root.textContent||''))return;
    await loadMath();
    if(!root.isConnected)return;
    globalThis.renderMathInElement(root,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'\\(',right:'\\)',display:false},{left:'$',right:'$',display:false}],throwOnError:false,trust:false,ignoredClasses:['format-literal']});
  }
  globalThis.contentFormat={textColors,highlightColors,escape,inline,clear,plain,edit,blocks,listLine,editLines,listText,continueList,mathAt,validRich,rich,richSource,paragraph,tableCell,renderMath};
})();
