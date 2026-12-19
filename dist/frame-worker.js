import {analyseFrame,isolateFrame} from './frame-matte.js'

// Only product pixels cross this boundary. Keep the browser's original
// decoding, canvas colour conversion and final portrait rendering shared.
self.onmessage=({data:pixels})=>{
 try{
   const a=analyseFrame(pixels)
   const bounds=isolateFrame(pixels,a)
   self.postMessage({pixels,bounds,rectified:!!a.rectified,rimDepth:a.lenses[0].typical},[pixels.data.buffer])
 }catch{
   // Let the ordinary path return the same rejection as a single upload.
   self.postMessage(null)
 }
}
