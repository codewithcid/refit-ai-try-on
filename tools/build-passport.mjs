import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {writeFile, mkdir} from 'node:fs/promises'
import {template} from '../aws/stack.mjs'

const {outputFiles} = await build({
  entryPoints:[fileURLToPath(new URL('../aws/lambda.mjs',import.meta.url))],
  bundle:true,write:false,format:'cjs',platform:'node',target:'node22',external:['@aws-sdk/*'],
  legalComments:'none',minify:true
})
const folder = new URL('../local-results/',import.meta.url)
await mkdir(folder,{recursive:true})
const json = JSON.stringify(template(outputFiles[0].text),null,2)
if (Buffer.byteLength(json)>51200) throw Error('CloudFormation inline template is too large.')
await writeFile(new URL('refit-cloud.json',folder),json)
console.log('Generated local-results/refit-cloud.json')
