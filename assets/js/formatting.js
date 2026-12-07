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
  function output(node, plain=false) {
    if(node.raw!==undefined){
      if(plain)return node.raw;
      if(node.math)return escape(node.raw);
      if(node.literal==='$')return '<span class="format-literal">$</span>';
      return escape(node.literal??node.raw).replace(/\r\n|\r|\n/g,'<br>');
    }
    const body=node.children.map(child=>output(child,plain)).join('');
    if(!node.marker)return body;
    if(!node.closed)return (plain?node.marker:escape(node.marker))+body;
    return plain?body:`<${node.tag}>${body}</${node.tag}>`;
  }
  const inline=value=>output(parse(value));
  const clear=value=>output(parse(value),true);
  const plain=value=>clear(value).replace(/\\([*~_$\\])/g,'$1');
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
  globalThis.contentFormat={escape,inline,clear,plain,edit,renderMath};
})();
