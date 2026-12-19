// Restore a private working copy of the event gallery without adding it to
// the submission history. Run from the project root with Node 22 or newer.
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {join,dirname} from 'node:path'
import {gallery} from '../dist/collection.js'
const destination=fileURLToPath(new URL('../source-data/gallery.zip',import.meta.url))
const name='ar-tryon-synthetic-main.zip'
const find=async paths=>{
 for(const path of paths){
   if((await stat(path).catch(()=>null))?.isFile())return path
 }
}
const options=process.argv.slice(2)
const custom=options.find(x=>!x.startsWith('--'))
const input=await find(custom?[custom]:[destination,join(homedir(),'Downloads',name),'D:/Downloads/'+name])
let bytes
if(input){
 if((await stat(input)).size>100*1024**2)throw Error('Choose the thumbnail gallery ZIP.')
 bytes=await readFile(input)
}else{
 throw Error('Pass the path to your authorised local gallery ZIP.')
}
const {faces,frames}=await gallery(new Blob([bytes]))
if(faces.length!==321||frames.length!==448)throw Error('Unexpected gallery version. Check the ZIP before installing it.')
if(input!==destination){
 await mkdir(dirname(destination),{recursive:true})
 await writeFile(destination,bytes,{flag:'wx'})
}
console.log('Verified '+faces.length+' portraits and '+frames.length+' product previews in source-data/gallery.zip.')
console.log('Run npm run practice, then open http://127.0.0.1:4173/#picks and choose Load event samples.')
