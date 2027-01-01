/** localStorage key for the theme choice. */
export const THEME_KEY = 'fuelup-theme';

/** Runs in <head> before the first paint, so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `(()=>{const m=matchMedia('(prefers-color-scheme: dark)');const set=()=>{let t='system';try{t=localStorage.getItem('${THEME_KEY}')||t}catch{}const d=t==='dark'||(t==='system'&&m.matches);document.documentElement.dataset.theme=d?'dark':'light';for(const e of document.querySelectorAll('meta[name=theme-color]'))e.content=d?'#14040b':'#efe9ec'};set();m.addEventListener('change',set);addEventListener('fuelup-theme',set)})()`;
