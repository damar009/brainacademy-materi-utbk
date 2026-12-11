/* A textblock edge is not necessarily an editor edge (lists contain many). */
export function atDocumentTextEdge(state,direction){
  const {selection,doc}=state;
  if(!selection.empty||!selection.$head.parent.isTextblock)return false;
  let edge=null;
  doc.descendants((node,pos)=>{
    if(node.isTextblock){if(direction==='down'||edge===null)edge=pos;return false;}
  });
  return selection.$head.before()===edge;
}
