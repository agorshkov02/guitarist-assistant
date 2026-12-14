import {createRequire} from 'node:module'
import {join} from 'node:path'
import {parentPort} from 'node:worker_threads'
const sherpa=createRequire(import.meta.url)('sherpa-onnx-node')
const dir=process.env.GA_MODEL
if(!dir)throw Error('MODEL_REQUIRED')
const recognizer=new sherpa.OfflineRecognizer({
 featConfig:{sampleRate:16000,featureDim:80},
 modelConfig:{nemoCtc:{model:join(dir,'model.onnx')},tokens:join(dir,'tokens.txt'),numThreads:2,provider:'cpu',debug:0}
})
parentPort!.on('message',({id,samples})=>{
 const stream=recognizer.createStream()
 stream.acceptWaveform({samples,sampleRate:16000})
 recognizer.decode(stream)
 parentPort!.postMessage({id,text:recognizer.getResult(stream).text})
})