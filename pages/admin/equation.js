import katex from 'katex';

// These snippets are shared by the editor dialog and its rendering tests.
export const equationTemplates=[
  {group:'Dasar',items:[
    ['Pecahan','a/b',String.raw`\frac{a}{b}`],['Pangkat','xⁿ',String.raw`x^{n}`],
    ['Indeks bawah','xₙ',String.raw`x_{n}`],['Akar kuadrat','√',String.raw`\sqrt{x}`],
    ['Akar pangkat n','ⁿ√',String.raw`\sqrt[n]{x}`],['Kurung menyesuaikan ukuran','( )',String.raw`\left(  \right)`],
    ['Bilangan real','ℝ',String.raw`\mathbb{R}`],['Diferensial tegak','dx',String.raw`\mathrm{d}x`],
  ]},
  {group:'Operator dan relasi',items:[
    ['Limit','lim',String.raw`\lim_{x \to a} {f(x)} = L`],
    ['Penjumlahan','∑',String.raw`\sum_{n=1}^{n} n = 1+2+\ldots+n`],
    ['Integral','∫',String.raw`\int_{a}^{b} f(x)\,\mathrm{d}x`],
    ['Implikasi','→',String.raw`\to`],['Negasi','¬',String.raw`\neg`],
    ['Kurang dari atau sama dengan','≤',String.raw`\leq`],['Lebih dari atau sama dengan','≥',String.raw`\geq`],
    ['Tak hingga','∞',String.raw`\infty`],
  ]},
  {group:'Huruf Yunani',items:[
    ['Alfa','α',String.raw`\alpha`],['Beta','β',String.raw`\beta`],['Gamma','γ',String.raw`\gamma`],
    ['Theta','θ',String.raw`\theta`],['Pi','π',String.raw`\pi`],
  ]},
  {group:'Susunan',items:[
    ['Matriks','[ ]',String.raw`\begin{pmatrix}
a & b \\
c & d
\end{pmatrix}`],
    ['Penarikan simpulan','P ∴',String.raw`\begin{array}{rl}
P_1:\, & P \to Q \\
P_2:\, & \neg Q \\
\hline
\text{Simpulan}:\, & \neg P
\end{array}`],
    ['Persamaan sejajar','x =',String.raw`\begin{aligned}
x &= y \\
  &= y \\
  &= y
\end{aligned}`],
    ['Array rcl','rcl',String.raw`\begin{array}{rcl}
A &=& B \\
  &=& C \\
  &=& D
\end{array}`],
  ]},
];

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
