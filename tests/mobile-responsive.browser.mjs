// Rendered component fixtures, NOT authenticated end-to-end tests.
// Run: node tests/mobile-responsive.browser.mjs (requires Playwright Chromium).
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { chromium } from 'playwright-core';
const root = resolve(import.meta.dirname, '..');
const out = resolve(process.env.TMPDIR || tmpdir(), 'routermod-mobile-fixtures');
await mkdir(out, { recursive: true });
await build({ stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
import Header from './src/shared/components/Header';
import {useHeaderSearchStore} from './src/store/headerSearchStore';
useHeaderSearchStore.setState({visible:true,placeholder:'Search providers'});
import Sidebar from './src/shared/components/Sidebar';
import AntaresModal from './src/shared/components/AntaresModal';
import Button from './src/shared/components/Button';
import LoginForm from './src/app/login/LoginForm';
import LoginKey from './src/app/login-key/page';
import BuyKey from './src/app/buy-key/page';
createRoot(document.getElementById('root')).render(location.pathname==='/login-key' ? <LoginKey/> : location.pathname==='/login' ? <LoginForm/> : location.pathname==='/buy-key' ? <BuyKey/> : location.pathname==='/modal' ? <AntaresModal isOpen title="Pengaturan koneksi provider dengan judul panjang" onClose={()=>{}} footer={<><Button>Batalkan perubahan</Button><Button>Simpan konfigurasi sekarang</Button></>}><div style={{height:1000}}>Modal fixture</div></AntaresModal> : location.pathname==='/sidebar' ? <div className="rm-mobile-drawer h-dvh w-[280px] max-w-[calc(100vw-24px)]"><Sidebar onClose={()=>{}}/></div> : location.pathname==='/panels' ? <main className="an-scope p-3"><section className="an-panel"><div className="an-panel-head"><div className="min-w-0 flex-1"><h2 className="an-panel-title">Pengaturan dan pemakaian provider</h2></div><div className="an-panel-actions"><Button>Tambahkan koneksi provider</Button><Button>Segarkan</Button></div></div><div className="an-panel-pad"><input className="an-input mono" placeholder="Nama koneksi"/><div className="an-table-wrap"><table className="an-table"><tbody><tr><td>provider/model-with-a-long-identifier</td><td>123456789 tokens</td><td>Success</td></tr></tbody></table></div><div className="topup-packs"><div className="topup-pack"><strong className="topup-pack-tokens">1000000000</strong><span className="topup-pack-price">Rp 1.000.000</span></div><div className="topup-pack"><strong className="topup-pack-tokens">1000000000</strong></div></div></div></section></main> : <Header onMenuClick={()=>{}}/>);`, resolveDir: root, loader:'jsx' }, bundle:true, jsx:'automatic', define:{'process.env':'{}'}, outfile:resolve(out,'fixture.js'), loader:{'.js':'jsx'}, alias:{'@':resolve(root,'src')}, plugins:[{name:'next-fixture',setup(b){
b.onResolve({filter:/^os$/},()=>({path:'os',namespace:'fixture-os'}));
b.onLoad({filter:/.*/,namespace:'fixture-os'},()=>({contents:`export const platform=()=> 'linux';export const arch=()=> 'x64';`}));
b.onResolve({filter:/^next\/(link|image|navigation)$/},a=>({path:a.path,namespace:'fixture'}));
b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path.endsWith('navigation') ? `export const useSearchParams=()=>new URLSearchParams();export const usePathname=()=>'/dashboard/providers';export const useRouter=()=>({push(){},replace(){},prefetch(){}});` : `import React from 'react';export default function Link({children,href,priority,fill,...props}){return React.createElement('${a.path.endsWith('image')?'img':'a'}',{...props,href},children)}`,loader:'jsx',resolveDir:root}));
}}] });
const css = await postcss([tailwind()]).process(await readFile(resolve(root,'src/app/globals.css'),'utf8'),{from:resolve(root,'src/app/globals.css')});
const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
try {
const page=await browser.newPage();
page.on('pageerror',e=>console.error('fixture error',e));
await page.route('http://fixture.local/**',async route=>{
const path=new URL(route.request().url()).pathname;
if(path==='/fixture.js')return route.fulfill({contentType:'text/javascript',body:await readFile(resolve(out,'fixture.js'))});
if(path==='/style.css')return route.fulfill({contentType:'text/css',body:css.css});
if(path.startsWith('/fonts/'))return route.fulfill({body:await readFile(resolve(root,'public'+path))});
if(path.startsWith('/api/'))return route.fulfill({contentType:'application/json',body:'{}'});
return route.fulfill({contentType:'text/html',body:'<!doctype html><html class="dark fonts-loaded"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="root"></div><script src="/fixture.js"></script></html>'});
});
for(const width of [320,360,390,768,1280]){
await page.setViewportSize({width,height:740});await page.goto('http://fixture.local/');await page.locator('header').waitFor();await page.evaluate(()=>document.fonts.ready);
const result=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('header button')].map(e=>({label:e.getAttribute('aria-label'),w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height})),search:document.querySelector('header input').getBoundingClientRect().toJSON()}));
console.log(width,result);
assert.ok(result.scroll<=width,`header overflows at ${width}: ${result.scroll}`);
const fonts=await page.evaluate(()=>({icons:document.fonts.check('24px "Material Symbols Outlined"'),family:getComputedStyle(document.querySelector('header')).fontFamily,iconWidth:document.querySelector('header .material-symbols-outlined').getBoundingClientRect().width}));
assert.ok(fonts.icons,'self-hosted icon font must load');assert.ok(fonts.iconWidth<30,'menu ligature must render as one glyph');assert.match(fonts.family,/Inter/,'body typography should use the local Inter face');
if(width<640)assert.ok(result.buttons.every(b=>b.w>=44&&b.h>=44),'mobile header touch targets must be at least 44px');
await page.screenshot({path:resolve(out,`header-${width}.png`)});
}
for (const width of [320,360,390]) {
 await page.setViewportSize({width,height:568});
for(const path of ['/login','/login-key','/buy-key']) {
 await page.goto('http://fixture.local'+path);await page.locator('.lf-shell').waitFor();await page.waitForTimeout(100);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' root overflow');
 await page.screenshot({path:resolve(out,`${path.slice(1)}-${width}.png`),fullPage:true});
}
 await page.goto('http://fixture.local/panels');await page.locator('table').waitFor();
 const panel=await page.evaluate(()=>({actions:document.querySelector('.an-panel-actions').getBoundingClientRect().toJSON(),input:getComputedStyle(document.querySelector('input')).fontSize,table:document.querySelector('.an-table-wrap').scrollWidth>document.querySelector('.an-table-wrap').clientWidth,pack:document.querySelector('.topup-pack').scrollWidth<=document.querySelector('.topup-pack').clientWidth}));
 assert.ok(panel.actions.right<=width,'panel actions must stay inside viewport');
 assert.equal(panel.input,'16px','editable fields must not trigger iOS zoom');assert.ok(panel.table,'table scroll stays local');assert.ok(panel.pack,'package amount must fit');
 await page.screenshot({path:resolve(out,`panels-${width}.png`)});
 await page.goto('http://fixture.local/sidebar');await page.locator('aside').waitFor();
 assert.ok(await page.locator('aside a').first().evaluate(e=>e.getBoundingClientRect().height>=44),'drawer links must be touch sized');
 await page.screenshot({path:resolve(out,`sidebar-${width}.png`)});
 await page.goto('http://fixture.local/modal');await page.locator('[role=dialog]').waitFor();
 const modal=await page.locator('[role=dialog]').boundingBox();assert.ok(modal.x>=0&&modal.x+modal.width<=width&&modal.y>=0&&modal.y+modal.height<=568,'dialog must fit narrow/short viewport');
 assert.ok(await page.locator('[aria-label=Close]').evaluate(e=>e.getBoundingClientRect().height>=44),'modal close must be touch sized');
 await page.screenshot({path:resolve(out,`modal-${width}.png`)});
}
console.log('Mobile header/panel/drawer/modal checks passed; screenshots:',out);
}finally{await browser.close()}
