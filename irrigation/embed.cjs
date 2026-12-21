// Run from project root. No remote model downloads.
const tf=require('../static/vision/tf.min.js'),fs=require('fs');
(async()=>{
const data=JSON.parse(fs.readFileSync('static/vision/model.json')),bytes=fs.readFileSync('static/vision/weights.bin');
const net=await tf.loadLayersModel(tf.io.fromMemory({modelTopology:data.modelTopology,weightSpecs:data.weightsManifest[0].weights,weightData:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)}));
const encoder=tf.model({inputs:net.inputs,outputs:net.getLayer('global_average_pooling2d_1').output});
const samples=fs.readFileSync(process.argv[2]),out=[],size=224*224*3;
for(let i=0;i<samples.length;i+=size*4){
 const batch=new Uint8Array(samples.subarray(i,i+size*4));
 out.push(...tf.tidy(()=>encoder.predict(tf.tensor4d(batch,[batch.length/size,224,224,3]).div(127.5).sub(1)).arraySync()));
 if(out.length%100===0)console.log(out.length)
}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
})().catch(e=>{console.error(e.message);process.exitCode=1});
