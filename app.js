import {analyze,example,sampleRate} from './model.js';
const el=id=>document.getElementById(id);
const palette=['#c6e797','#e9af82','#8cbcc6','#d4a7d2','#f1da81','#a8a4dd'];
let samples=example(), name='Studio textures · original example', result, player, playing, job=0;
const clock=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');
const range=row=>clock(row.start)+' – '+clock(row.end);
function stop(){ if(playing){playing.onended=null;playing.stop();playing=null;} }
async function audition(i) {
  try {
    stop();
    player ||=new AudioContext();
    await player.resume();
    stop();
    const row=result.rows[i];
    const slice=samples.subarray(Math.round(row.start*sampleRate),Math.round(row.end*sampleRate));
    const buffer=player.createBuffer(1,slice.length,sampleRate);
    buffer.copyToChannel(slice,0);
    const current=player.createBufferSource();
    current.buffer=buffer;current.connect(player.destination);
    current.onended=()=>{if(playing===current){playing=null;el('notice').textContent='Playback finished.';}};
    playing=current;current.start();el('notice').textContent='Playing '+range(row)+' of '+name+'.';
  } catch(err){el('notice').textContent='Playback unavailable: '+err.message;}
}
function make(tag,value,cls){const item=document.createElement(tag);if(value!==undefined)item.textContent=value;if(cls)item.className=cls;return item;}
function render(){
  stop();result=analyze(samples,Number(el('count').value));
  el('source').textContent=name;el('duration').textContent=clock(samples.length/sampleRate);
  const timeline=el('timeline'),groups=el('groups');timeline.replaceChildren();groups.replaceChildren();
  const means=[];
  result.rows.forEach((row,index)=>{
    const button=make('button');button.style.setProperty('--c',palette[result.labels[index]]);
    button.style.flexGrow=String(row.end-row.start);
    button.title='Play '+range(row)+', group '+(result.labels[index]+1);button.setAttribute('aria-label',button.title);
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 34 60');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
    let path='';
    for(let n=0;n<16;n++){
      const start=Math.floor((row.start+(row.end-row.start)*n/16)*sampleRate);
      const end=Math.min(samples.length,Math.ceil((row.start+(row.end-row.start)*(n+1)/16)*sampleRate));
      let energy=0;
      for(let j=start;j<end;j++)energy+=samples[j]**2;
      const h=Math.max(0.7,Math.min(27,90*Math.sqrt(energy/Math.max(end-start,1))));
      path+='M'+(n*2+1)+' '+(30-h)+'v'+h*2+' ';
    }
    const line=document.createElementNS(ns,'path');line.setAttribute('d',path);line.setAttribute('stroke','#28352c');line.setAttribute('stroke-width','1.1');svg.append(line);button.append(svg);button.onclick=()=>audition(index);timeline.append(button);
  });
  result.groups.forEach((group,i)=>{
    const row=result.rows[group.center],duration=group.members.reduce((sum,j)=>sum+result.rows[j].end-result.rows[j].start,0);
    const card=make('article',undefined,'group');card.style.setProperty('--c',palette[i]);
    const mark=make('i'),info=make('div'),measure=make('div',undefined,'measure');
    info.append(make('strong','Group '+(i+1)),make('small',group.members.length+' windows · '+Math.round(duration*10)/10+' s total'));
    measure.append(make('strong',range(row)),make('small',Math.round(row.features[0])+' dBFS average level · '+Math.round(row.features[4]*10)/10+'× peak / RMS'));
    const play=make('button','Play excerpt');play.onclick=()=>audition(group.center);
    card.append(mark,info,measure,play);groups.append(card);means.push(row.end-row.start);
  });
  el('coverage').textContent=result.rows.length+' windows across the recording · '+means.reduce((a,b)=>a+b,0).toFixed(1)+' s to audition the representatives';
}
el('example').onclick=()=>{job++;samples=example();name='Studio textures · original example';el('file').value='';el('notice').textContent='Loaded an original synthesized recording.';render();};
el('count').onchange=render;
el('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  const id=++job;
  try{
    if(file.size>12*1024*1024)throw Error('Use a file of 12 MiB or less.');
    el('notice').textContent='Decoding audio locally…';
    const offline=new OfflineAudioContext(1,1,sampleRate);
    const decoded=await offline.decodeAudioData(await file.arrayBuffer());
    if(decoded.duration>480)throw Error('Use a recording of eight minutes or less.');
    if(id!==job)return;
    const mono=new Float32Array(decoded.length);
    for(let c=0;c<decoded.numberOfChannels;c++){const data=decoded.getChannelData(c);for(let i=0;i<mono.length;i++)mono[i]+=data[i]/decoded.numberOfChannels;}
    const next=analyze(mono,Number(el('count').value));if(!next.rows.length)throw Error('No samples were decoded.');
    name=file.name;samples=mono;render();el('notice').textContent='Decoded on this device.';
  }catch(err){if(id===job)el('notice').textContent=err.message||'Unable to decode this file.';}
};
el('export').onclick=()=>{
  const cue={schema:'listen-fold/v1',source:name,duration_seconds:samples.length/sampleRate,sample_rate:sampleRate,feature_columns:['rms_dbfs','log_difference_energy','highpass_energy_ratio','envelope_variation','crest_factor'],windows:result.rows.map((row,i)=>({...row,group:result.labels[i]+1})),representatives:result.groups.map((g,i)=>({group:i+1,window:g.center,start:result.rows[g.center].start,end:result.rows[g.center].end}))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(cue,null,2)],{type:'application/json'}));const a=make('a');a.href=url;a.download='listen-fold-cues.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};render();
