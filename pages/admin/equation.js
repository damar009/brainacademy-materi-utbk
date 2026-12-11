import katex from 'katex';

// Accept pasted LaTeX with or without the usual math delimiters.
export function readEquation(input){
  const source=String(input??'').trim();
  for(const [open,close,display] of [['$$','$$',true],['\\[','\\]',true],['\\(','\\)',false],['$','$',false]]){
    if(source.startsWith(open)&&source.endsWith(close)&&source.length>=open.length+close.length)return {tex:source.slice(open.length,-close.length).trim(),display};
  }
  return {tex:source,display:false};
}

// A formula block already supplies display delimiters on the reader. Strip a
// completed pasted wrapper, while preserving unfinished input and caret spaces.
export function formulaSource(input){
  const source=String(input??''),{tex}=readEquation(source);
  return tex&&tex!==source.trim()?tex:source;
}

export function prepareEquation(input,display=false){
  const {tex}=readEquation(input);
  if(!tex)throw Error('Tulis rumus LaTeX terlebih dahulu.');
  if(tex.length>19000)throw Error('Rumus terlalu panjang. Maksimal 19.000 karakter.');
  const html=katex.renderToString(tex,{displayMode:display,throwOnError:true,trust:false,maxExpand:1000});
  const delimiter=display?'$$':'$';
  return {tex,display,raw:delimiter+tex+delimiter,html};
}
