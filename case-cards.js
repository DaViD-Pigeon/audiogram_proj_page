import { esc, get, writing } from './common.js'

const monoField=(label,content)=>`<div class="input-field"><div class="field-label">${label}</div>${content}</div>`
const colors=['#6154d5','#007e9d','#ad6800','#be407d','#137c59']

function targetRoll(info){
  const {notes,lyrics,instruments,duration_s:duration}=info
  const low=Math.min(...notes.map(v=>v.pitch))-1
  const high=Math.max(...notes.map(v=>v.pitch))+1
  const partColor=instrument=>colors[Math.max(0,instruments?.indexOf(instrument)??0)%colors.length]
  const bars=notes.map(note=>{
    const left=100*note.onset/duration
    const width=Math.max(.5,100*(note.offset-note.onset)/duration)
    const top=100*(high-note.pitch)/(high-low)
    const label=esc(note.lyric||note.instrument||'')
    const title=`${label} · MIDI ${note.pitch} · ${note.onset.toFixed(2)}–${note.offset.toFixed(2)} s`
    return `<span class="block" title="${title}" aria-label="${title}" style="left:${left}%;width:${width}%;top:${top}%;background:${partColor(note.instrument)}">${esc(note.lyric||'')}</span>`
  }).join('')
  const octaves=[]
  for(let midi=Math.ceil(low/12)*12;midi<=high;midi+=12){
    octaves.push(`<span class="octave" style="top:${100*(high-midi)/(high-low)}%">C${midi/12-1}</span>`)
  }
  return monoField(lyrics?'Target melody':'Target notes',`<div class="target-score">
    <div class="note-grid">${octaves.join('')}${bars}</div>
    <div class="note-axis"><span>0 s</span><span>${lyrics?'One bar per syllable':'Color by instrument'}</span><span>${duration} s</span></div>
    </div>${instruments?`<div class="part-key">${instruments.map(ins=>`<span style="--part:${partColor(ins)}">${esc(ins)}</span>`).join('')}</div>`:''}`)
}

function inputPanel(task,info,n){
  const title=writing.find(([id])=>id===task)[2]
  const fields=[]
  const text=info.text||info.lyrics||info.description
  if(text){
    const zh=/[\u3400-\u9fff]/u.test(text)
    const language=`<span>${zh?'Chinese':'English'}</span>`
    const label=info.description?'Prompt':(info.lyrics?'Lyrics ':'Text ')+language
    const quote=text.endsWith('"')&&!text.startsWith('"')?text.slice(0,-1):text
    fields.push(monoField(label,`<p class="prompt" lang="${zh?'zh-Hans':'en'}">“${esc(quote)}”</p>`))
  }
  if(info.instruction)fields.push(monoField('Voice instruction',`<div class="instruction">${esc(info.instruction)}</div>`))
  if(info.instruments?.length)fields.push(monoField('Instruments',info.instruments.map(ins=>`<span class="instrument">${esc(ins)}</span>`).join('')))
  if(info.notes){
    const count=new Set(info.notes.map(v=>v.part)).size
    const meta=info.lyrics?info.duration_s+' s':count+' part'+(count===1?'':'s')
    fields.push(monoField(info.lyrics?'Melody':'Score',`${info.notes.length} notes · ${meta}`))
  }
  if(info.duration_s&&!info.lyrics)fields.push(monoField('Target duration',info.duration_s+' s'))
  return `<div class="case-input">
    <div class="input-heading"><h3>${esc(title)} · Input</h3><span class="caselabel">Case ${n} <code>${esc(info.id)}</code></span></div>
    <div class="input-content${info.notes?' with-score':''}"><div>${fields.join('')}</div>${info.notes?targetRoll(info):''}</div>
  </div>`
}

export const secondsLabel=value=>Number(value).toFixed(1)+'s'
function outputCard(item,path){
  const name=esc(item.name), stem=path+'/'+esc(item.key)
  const disabled=item.ok?'':'disabled'
  const score=`<span class="score" title="Case score">${item.score.toFixed(2)}</span>`
  return `<article class="sample" aria-label="${name}">
    <div class="samplename"><strong>${name}</strong></div>
    ${item.ok?`<div class="spectra">
      <img src="${stem}.webp" alt="${name} output spectrogram" loading="lazy" decoding="async">
      ${score}<i></i><button class="playhit" aria-label="Play ${name}"><span></span></button>
    </div>`:`<div class="failure">${score}<div><b>Generation failed</b>No audio was produced</div></div>`}
    <div class="player">
      ${item.ok?`<audio preload="none" src="${stem}.wav"></audio>`:''}
      <button class="play" aria-label="Play ${name}" ${disabled}></button>
      <input type="range" aria-label="Seek ${name}" min="0" max="1" value="0" step="0.001" ${disabled}>
      <time>${item.ok?'0.0s / '+secondsLabel(item.seconds):'—'}</time>
    </div>
    ${item.code?`<button class="codebtn" data-title="${name} · Python" data-source="${stem}.txt">
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="m9 7-5 5 5 5m6-10 5 5-5 5"/></svg>Show code</button>`:''}
  </article>`
}

export function writeCase(task,info,n,{pair,prefix=''}={}){
  const outputs=pair??[...info.items].sort((a,b)=>b.score-a.score)
  const path='data/'+task+'/'+n
  return `<section class="case" id="${prefix}case-${n}">
    ${inputPanel(task,info,n)}
    <div class="samples${pair?' pair':''}">${outputs.map(item=>outputCard(item,path)).join('')}</div>
  </section>`
}

const icons={
  wave:'<path d="M3 11v2m3-6v10m3-14v18m3-12v6m3-10v14m3-11v8m3-5v2"/>',
  image:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 15 5-4 4 4 3-3 6 5"/><circle cx="9" cy="9" r="1"/>',
  grid:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 14.5h18M9 4v16m6-16v16"/>'
}
function inputCard(icon,title,action,body){
  return `<div class="input-card"><div class="format-name">
    <svg viewBox="0 0 24 24" aria-hidden="true">${icons[icon]}</svg>${title}${action}</div>
    <div class="format-body">${body}</div></div>`
}
export function readingInputs(task,n){
  const base='data/'+task+'/'+n
  return `<div class="reading-inputs">
    ${inputCard('wave','Original audio',`<a href="${base}.wav" download>WAV</a>`,`
      <div class="format-preview waveform"><canvas aria-label="Recording waveform" width="960" height="864"></canvas></div>
      <audio controls preload="metadata" src="${base}.wav" aria-label="Input audio ${n}"></audio>`)}
    ${inputCard('image','Grayscale spectrogram',`<button data-open="${base}.png" aria-label="Enlarge spectrogram">PNG</button>`,`
      <button class="format-preview" data-open="${base}.png" aria-label="Enlarge spectrogram">
        <img loading="lazy" alt="Full-resolution grayscale STFT" src="${base}.png">
      </button><div class="format-caption">Full resolution · 513 frequency bins</div>`)}
    ${inputCard('grid','Numerical CSV',`<a href="${base}.csv" download>CSV</a>`,`
      <button class="format-preview matrix" data-open="${base}.csv" aria-label="View complete numerical CSV">
        <canvas aria-label="64-band spectrogram"></canvas><span class="matrix-peek" aria-hidden="true"></span>
      </button><div class="db-scale">−80 <i></i> 0 dB <span>64 bands × 40 ms</span></div>`)}
  </div>`
}

// Low to high dB. Keep one canvas pixel per matrix value so resizing never drops source columns.
const ramp=[[8,14,17],[10,38,45],[12,72,82],[15,116,124],[38,158,156],[110,199,184],[206,236,222],[248,252,245]]
function drawMatrix(box,csv){
  const rows=csv.trim().split(/\r?\n/).map(row=>row.split(',').map(Number))
  const canvas=box.querySelector('canvas'), peek=box.querySelector('.matrix-peek')
  const width=canvas.width=rows[0].length, height=canvas.height=rows.length
  const ctx=canvas.getContext('2d')
  const pixels=ctx.createImageData(width,height)
  rows.forEach((row,band)=>row.forEach((value,col)=>{
    const t=Math.max(0,Math.min(1,1+value/80))*(ramp.length-1)
    const i=Math.min(ramp.length-2,Math.floor(t))
    const offset=4*((height-1-band)*width+col)
    for(let k=0;k<3;k++)pixels.data[offset+k]=ramp[i][k]+(ramp[i+1][k]-ramp[i][k])*(t-i)
    pixels.data[offset+3]=255
  }))
  ctx.putImageData(pixels,0,0)
  canvas.onpointermove=e=>{
    const rect=canvas.getBoundingClientRect()
    const col=Math.min(width-1,Math.max(0,Math.floor(width*(e.clientX-rect.left)/rect.width)))
    const band=height-1-Math.min(height-1,Math.max(0,Math.floor(height*(e.clientY-rect.top)/rect.height)))
    peek.textContent=`band ${band+1} · ${(col*.04).toFixed(2)} s · ${rows[band][col]} dB`
  }
  canvas.onpointerleave=()=>{peek.textContent=''}
}

async function drawWaveform(canvas,url){
  const response=await fetch(url)
  if(!response.ok)throw Error('Cannot load audio')
  const buffer=await response.arrayBuffer()
  if(!canvas.isConnected)return
  const decoder=new OfflineAudioContext(1,1,16000)
  const audio=await decoder.decodeAudioData(buffer)
  const samples=audio.getChannelData(0)
  const count=480, step=samples.length/count
  const peaks=[]
  let max=.00001
  for(let n=0;n<count;n++){
    const block=samples.subarray(Math.floor(n*step),Math.floor((n+1)*step))
    const lo=Math.min(0,...block),hi=Math.max(0,...block)
    max=Math.max(max,-lo,hi)
    peaks.push([lo,hi])
  }
  const ctx=canvas.getContext('2d'), h=canvas.height
  ctx.fillStyle='#17a3bf'
  peaks.forEach(([lo,hi],i)=>ctx.fillRect(i*2,h*(.5-.44*hi/max),2,Math.max(1,h*.44*(hi-lo)/max)))
}

export function bindReading(input){
  const audio=input.querySelector('audio')
  const matrix=input.querySelector('.matrix')
  get(matrix.dataset.open).then(csv=>drawMatrix(matrix,csv)).catch(()=>{
    matrix.querySelector('.matrix-peek').textContent='CSV preview unavailable'
  })
  const waveform=input.querySelector('.waveform')
  drawWaveform(waveform.querySelector('canvas'),audio.src).catch(()=>{waveform.textContent='Waveform unavailable'})
  waveform.onclick=e=>{
    const box=waveform.getBoundingClientRect()
    if(!audio.duration)return
    audio.currentTime=audio.duration*Math.max(0,Math.min(1,(e.clientX-box.left)/box.width))
    if(audio.paused)audio.play().catch(()=>{})
  }
}
