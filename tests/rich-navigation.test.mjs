import test from 'node:test';
import assert from 'node:assert/strict';
import {getSchema} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {EditorState,TextSelection} from '@tiptap/pm/state';
import {atDocumentTextEdge} from '../pages/admin/rich-navigation.js';

const schema=getSchema([StarterKit]);
const p=text=>({type:'paragraph',content:[{type:'text',text}]});
const item=(...content)=>({type:'listItem',content});
const list=(...content)=>({type:'orderedList',content});
const stateAt=(doc,from,to=from)=>EditorState.create({doc,selection:TextSelection.create(doc,from,to)});

test('list item boundaries do not count as the boundary of the whole editor',()=>{
 const doc=schema.nodeFromJSON({type:'doc',content:[list(item(p('First')),item(p('Second')))]});
 const positions=[];doc.descendants((node,pos)=>{if(node.isTextblock)positions.push(pos+1);});
 assert.equal(atDocumentTextEdge(stateAt(doc,positions[1]),'up'),false);
 assert.equal(atDocumentTextEdge(stateAt(doc,positions[0]),'down'),false);
 assert.equal(atDocumentTextEdge(stateAt(doc,positions[0]),'up'),true);
 assert.equal(atDocumentTextEdge(stateAt(doc,positions[1]),'down'),true);
 assert.equal(atDocumentTextEdge(stateAt(doc,positions[0],positions[1]),'up'),false);
});

test('paragraphs and nested list items only allow crossing a field at its outer textblocks',()=>{
 const doc=schema.nodeFromJSON({type:'doc',content:[p('Before'),list(item(p('Parent'),list(item(p('Child'))))),p('After')]});
 const positions=[];doc.descendants((node,pos)=>{if(node.isTextblock)positions.push(pos+1);});
 for(const pos of positions.slice(1,-1)){
  assert.equal(atDocumentTextEdge(stateAt(doc,pos),'up'),false);
  assert.equal(atDocumentTextEdge(stateAt(doc,pos),'down'),false);
 }
 assert.equal(atDocumentTextEdge(stateAt(doc,positions[0]),'up'),true);
 assert.equal(atDocumentTextEdge(stateAt(doc,positions.at(-1)),'down'),true);
});
