import {EditorView,keymap,lineNumbers,highlightActiveLine,highlightActiveLineGutter,drawSelection} from '@codemirror/view';
import {EditorState,Compartment} from '@codemirror/state';
import {history,historyKeymap,defaultKeymap,indentWithTab} from '@codemirror/commands';
import {indentUnit,bracketMatching,indentOnInput,syntaxHighlighting,HighlightStyle} from '@codemirror/language';
import {tags as t} from '@lezer/highlight';
import {closeBrackets,closeBracketsKeymap} from '@codemirror/autocomplete';
import {python} from '@codemirror/lang-python';
import {cpp} from '@codemirror/lang-cpp';
const hl=HighlightStyle.define([
 {tag:[t.keyword,t.modifier,t.controlKeyword,t.typeName],color:'var(--c-key)',fontWeight:'700'},
 {tag:[t.string,t.character],color:'var(--c-str)'},{tag:[t.number,t.bool],color:'var(--c-num)'},
 {tag:t.comment,color:'var(--c-com)'},{tag:[t.function(t.variableName),t.processingInstruction],color:'var(--c-fn)'}]);
globalThis.makeEditor=(parent,{onChange,onRun})=>{
 const lang=new Compartment();
 const ext=l=>l==='c'?cpp():python();
 const exts=l=>[lineNumbers(),history(),drawSelection(),indentOnInput(),bracketMatching(),closeBrackets(),highlightActiveLine(),highlightActiveLineGutter(),
  EditorState.tabSize.of(4),indentUnit.of('    '),syntaxHighlighting(hl),lang.of(ext(l)),
  EditorView.contentAttributes.of({'aria-label':'พื้นที่เขียนโค้ด',spellcheck:'false'}),
  keymap.of([{key:'Ctrl-Enter',mac:'Cmd-Enter',run:()=>(onRun(),true)},...closeBracketsKeymap,...defaultKeymap,...historyKeymap,indentWithTab]),
  EditorView.updateListener.of(u=>u.docChanged&&onChange(u.state.doc.toString()))];
 const v=new EditorView({parent});
 return {load:(doc,l)=>v.setState(EditorState.create({doc,extensions:exts(l)})),get:()=>v.state.doc.toString(),focus:()=>v.focus(),
  goto:n=>{const L=v.state.doc.line(Math.min(Math.max(n,1),v.state.doc.lines));v.dispatch({selection:{anchor:L.from},scrollIntoView:true});v.focus()}};
};
