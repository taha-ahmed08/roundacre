import {build} from 'esbuild';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
const desktop = process.argv.includes('--wallpaper');
const web = !desktop && process.argv.includes('--web');
const bundle = await build({loader:{'.webp':'dataurl'}, entryPoints:[web ? 'src/web.js' : 'src/main.js'], define:{WALLPAPER:String(desktop)}, bundle:true, minify:true, write:false, legalComments:'none', target:'es2020'});
const read = file => readFileSync(file, 'utf8');
const version = JSON.parse(read('package.json')).version;
if (desktop && !read('macos/Info.plist').includes('<key>CFBundleShortVersionString</key><string>'+version+'</string>'))
  throw Error('Mac and web versions differ');
if (web) mkdirSync('dist/web',{recursive:true});
writeFileSync(desktop ? 'build/wallpaper.html' : web ? 'dist/web/index.html' : 'index.html', read('src/shell.html').replace('<title>RoundAcre</title>', '<title>RoundAcre '+version+'</title>').replace('/* APP */', () =>
  '/* Three.js\n'+read('node_modules/three/LICENSE')+'*/\n'+bundle.outputFiles[0].text));
