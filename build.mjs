import {build} from 'esbuild';
import {readFileSync, writeFileSync} from 'node:fs';
const bundle = await build({entryPoints:['src/main.js'], bundle:true, minify:true, write:false, legalComments:'none', target:'es2020'});
const read = file => readFileSync(file, 'utf8');
writeFileSync('index.html', read('src/shell.html').replace('/* APP */', () =>
  '/* Three.js\n'+read('node_modules/three/LICENSE')+'*/\n'+bundle.outputFiles[0].text));
