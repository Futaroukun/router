import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const loader=readFileSync(new URL('../public/load-fonts.js',import.meta.url),'utf8');
function runLoader(fonts){
 const classes=new Set();const timers=[];
 vm.runInNewContext(loader,{document:{documentElement:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)}},fonts},setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout(){}});
 return {classes,timers};
}
test('failed icon download never reveals raw ligature words, even after safety timeout',async()=>{
 const {classes,timers}=runLoader({load:()=>Promise.reject(new Error('offline')),forEach:()=>{}});
 await new Promise(r=>setImmediate(r));
 for(const fn of timers.slice())fn();
 await new Promise(r=>setImmediate(r));
 assert.equal(classes.has('fonts-loaded'),false);
 assert.equal(classes.has('icons-unavailable'),true);
});
test('browsers without Font Loading API receive a non-text icon fallback',()=>{
 const {classes}=runLoader(undefined);
 assert.equal(classes.has('fonts-loaded'),false);
 assert.equal(classes.has('icons-unavailable'),true);
});
test('successful local icon font is revealed without fallback',async()=>{
 const {classes}=runLoader({load:()=>Promise.resolve(),forEach:fn=>fn({family:'Material Symbols Outlined',status:'loaded'})});
 await new Promise(r=>setImmediate(r));
 assert.equal(classes.has('fonts-loaded'),true);
 assert.equal(classes.has('icons-unavailable'),false);
});
