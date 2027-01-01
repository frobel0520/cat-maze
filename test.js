const A=require('assert'),E=require('./engine.js');
const at=(x,y)=>y*7+x;
function lv(ms,o={}){const m=Array(63).fill('.');(o.pit||[]).forEach(p=>m[p]='o');(o.wall||[]).forEach(p=>m[p]='#');
 return{map:m.join(''),start:at(3,4),exit:at(0,0),key:at(6,8),gems:[at(0,8),at(1,8),at(2,8)],items:o.items||[],ms};}
const go=(l,as)=>as.reduce((s,a)=>{A(E.legal(l,s,a));return E.step(l,s,a).s},E.start(l));
let s;
s=go(lv([{t:'slime',p:at(4,4)}],{pit:[at(5,4)]}),[1]);A(!s.ms[0].alive,'pit kills');A.equal(s.p,at(3,4));
s=go(lv([{t:'slime',p:at(4,4)}],{wall:[at(5,4)]}),[1]);A.equal(s.ms[0].p,at(4,4));A.equal(s.ms[0].stun,1);
s=go(lv([{t:'slime',p:at(4,4)}]),[4,4]);A.equal(s.hp,2,'melee hits');
s=go(lv([{t:'slime',p:at(4,4)}]),[4,3]);A.equal(s.hp,3,'dodge');
s=go(lv([{t:'archer',p:at(3,0)}]),[4,4]);A.equal(s.hp,2,'arrow');
s=go(lv([{t:'archer',p:at(3,0)}]),[4,1]);A.equal(s.hp,3,'arrow dodge');
s=go(lv([{t:'archer',p:at(3,0)},{t:'golem',p:at(3,2)}]),[4,4]);A(!s.ms[1].alive,'friendly fire');A.equal(s.hp,3);
s=go(lv([],{pit:[at(4,4)],items:[{k:'dash',p:at(3,3)}]}),[0,2,6]);A.equal(s.p,at(5,4));A.equal(s.dash,0);
s=go(lv([{t:'slime',p:at(5,4)}],{items:[{k:'freeze',p:at(3,3)}]}),[0,9]);A(s.ms[0].prep<0&&s.ms[0].stun);
s=go(lv([{t:'slime',p:at(4,4)}]),[4,4,4,4,4,4]);A.equal(s.over,-1,'death');
console.log('規則測試全部通過');
