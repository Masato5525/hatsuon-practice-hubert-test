class PCMCapture extends AudioWorkletProcessor {
  constructor(){super();this.active=false;this.port.onmessage=e=>{if(e.data==='start')this.active=true;if(e.data==='stop'){this.active=false;this.port.postMessage({stopped:true});}};}
  process(inputs,outputs){for(const output of outputs)for(const channel of output)channel.fill(0);if(this.active&&inputs[0]?.[0]){const pcm=inputs[0][0].slice();this.port.postMessage({pcm},[pcm.buffer]);}return true;}
}
registerProcessor('pcm-capture',PCMCapture);
