// One recorder per utterance. Only the local worker receives audio.
export const canDictate=()=>!!(isSecureContext&&navigator.mediaDevices?.getUserMedia&&
  window.AudioContext&&window.AudioWorkletNode&&window.Worker&&window.WebAssembly&&window.DecompressionStream);

export function localSpeech(){
  let worker,language,active;
  function dispose(){
    active?.abort();
    worker?.terminate();
    worker=null;
  }
  function record({mode,started,processing,done,failed}){
    if(active)throw Error('busy');
    const lang=document.documentElement.lang.split('-')[0];
    const context=new AudioContext();
    const rate=context.sampleRate;
    const seconds=mode==='dictate'?60:30;
    let stream,node,timer,frames=[],count=0,voiced=0,silence=0,finishing=false;
    function close(){
      clearTimeout(timer);
      if(node){node.port.onmessage=null;node.disconnect();node=null}
      stream?.getTracks().forEach(track=>track.stop());
      stream=null;
      if(context.state!=='closed')context.close().catch(()=>{});
    }
    function abort(){
      if(active!==recorder)return;
      active=null;
      close();frames=[];
      if(finishing){worker?.terminate();worker=null}
    }
    function fail(model=false){
      if(active!==recorder)return;
      abort();failed(model);
    }
    function complete(text){
      if(active!==recorder)return;
      clearTimeout(timer);
      if(worker)worker.onmessage=worker.onerror=null;
      active=null;done(text);
    }
    function stop(){
      if(active!==recorder||finishing)return;
      finishing=true;
      close();
      if(!count){complete('');return}
      processing();
      try{
        if(language!==lang){worker?.terminate();worker=null;language=lang}
        worker??=new Worker(new URL('./transcribe.js',import.meta.url));
        worker.onerror=()=>fail(true);
        worker.onmessage=({data})=>data.error?fail(true):complete(data.text);
        const audio=new Float32Array(count);
        let offset=0;
        for(const frame of frames){audio.set(frame,offset);offset+=frame.length}
        frames=[];
        timer=setTimeout(()=>fail(true),120000);
        worker.postMessage({language,audio,rate},[audio.buffer]);
      }catch{fail(true)}
    }
    const recorder=active={abort,stop};
    function collect({data}){
      if(active!==recorder||finishing)return;
      frames.push(data);count+=data.length;
      if(count>=seconds*rate){stop();return}
      if(mode!=='auto')return;
      // Endpoint only. TinyASR uses Silero to filter speech during transcription.
      let power=0;
      for(const sample of data)power+=sample*sample;
      if(power/data.length>0.000144){voiced+=data.length;silence=0}
      else silence+=data.length;
      if(voiced>=rate*0.12&&silence>=rate*1.1)stop();
    }
    async function start(){
      if(active!==recorder||finishing)return;
      try{
        const open=context.resume();
        const module=context.audioWorklet.addModule(new URL('./microphone.js',import.meta.url));
        const mic=navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false}).then(value=>{
          if(active!==recorder||finishing)value.getTracks().forEach(track=>track.stop());
          else{
            stream=value;
            // Bound capture even if the AudioWorklet never finishes loading.
            timer=setTimeout(()=>node?stop():fail(),seconds*1000);
          }
        });
        await Promise.all([open,module,mic]);
        if(active!==recorder||finishing)return;
        const track=stream.getAudioTracks()[0];
        if(!track||track.readyState!=='live')throw Error('input');
        track.onended=()=>{if(!finishing)fail()};
        node=new AudioWorkletNode(context,'taltho-microphone');
        node.port.onmessage=collect;
        context.createMediaStreamSource(stream).connect(node).connect(context.destination);
        node.onprocessorerror=()=>{if(!finishing)fail()};
        started();
      }catch{fail()}
    }
    queueMicrotask(start);
    return recorder;
  }
  return {record,dispose};
}
