// Renders the FuelUp mark to the app icons. Run from the project root with Playwright available.
const {chromium}=require('playwright'),fs=require('fs');const R='./';
const glyph='<path d="M12 43a20 20 0 0 1 40 0" fill="none" stroke="#0c2326" stroke-width="6.5" stroke-linecap="round"/><path d="M30 44 44.5 26.5" stroke="#0c2326" stroke-width="6.5" stroke-linecap="round"/><circle cx="31" cy="44" r="6.5" fill="#0c2326"/>';
const svg=(r,s=1)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${r}" fill="#ffd21f"/><g transform="translate(32 34) scale(${s}) translate(-32 -35)">${glyph}</g></svg>\n`;
fs.writeFileSync(R+'public/favicon.svg',svg(15));fs.writeFileSync(R+'src/app/icon.svg',svg(15));
(async()=>{const b=await chromium.launch();const p=await b.newPage();for(const[f,n,r,s]of[['icon-192',192,15,1],['icon-512',512,15,1],['maskable-512',512,0,.78],['apple-touch-icon',180,0,.9]]){await p.setViewportSize({width:n,height:n});await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>`+svg(r,s));await p.screenshot({path:R+'public/icons/'+f+'.png',omitBackground:true})}await b.close()})()
