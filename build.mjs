import {build} from 'esbuild';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
const desktop = process.argv.includes('--wallpaper');
const bundle = await build({loader:{'.webp':'dataurl'}, entryPoints:['src/main.js'], define:{WALLPAPER:String(desktop)}, bundle:true, minify:true, write:false, legalComments:'none', target:'es2020'});
const read = file => readFileSync(file, 'utf8');
const web = process.argv.includes('--web');
if (web) mkdirSync('dist/web',{recursive:true});
writeFileSync(desktop ? 'build/wallpaper.html' : web ? 'dist/web/index.html' : 'index.html', read('src/shell.html').replace('/* APP */', () =>
  '/* Three.js\n'+read('node_modules/three/LICENSE')+'*/\n'+bundle.outputFiles[0].text));
