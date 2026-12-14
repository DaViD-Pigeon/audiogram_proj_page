import { esc, reading, writing } from './common.js'

// Use the same full-test score as Home.
function leaderboard(abbr,models){
  const task=writing.length+reading.findIndex(([,tag])=>tag===abbr)
  const rows=models.map(m=>({name:m.name,score:m.scores[task]})).sort((a,b)=>b.score-a.score)
  const scores=[...new Set(rows.map(r=>r.score))]
  const body=rows.map(({name,score})=>{
    const rank=rows.findIndex(row=>row.score===score)+1
    const highlight=score===scores[0]?'best':score===scores[1]?'second':''
    return `<tr><td class="rank" data-rank="${rank}"><span>${rank}</span></td>
      <th scope="row">${esc(name)}</th>
      <td class="final-score ${highlight}">${score.toFixed(2)}</td></tr>`
  }).join('')
  return `<div class="reading-results">
    <table class="board reading-board" aria-label="${abbr} leaderboard">
      <thead><tr><th scope="col">Rank</th><th scope="col">Model</th>
      <th scope="col" aria-sort="descending" title="${abbr} score on the full test set">Score</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
    <button class="more-models" type="button" aria-expanded="false">Show all ${rows.length} models</button>
  </div>`
}

const noteNames=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const noteName=p=>noteNames[p%12]+(Math.floor(p/12)-1)
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const percent=x=>(x*100).toFixed(4)+'%'
const seconds=x=>x.toFixed(2)+' s'
const pitchText=n=>`${noteName(n.pitch_midi)} · MIDI ${n.pitch_midi} · ${n.start_s.toFixed(3)}–${n.end_s.toFixed(3)} s`+
  (n.voice!=null?' · '+n.voice:'')+(n.instrument?' · '+n.instrument:'')

function pianoRoll(box,info){
  const audio=box.parentElement.querySelector('audio')
  const duration=info.duration_s
  const rows=[['Ground truth',info.gt],...Object.entries(info.answers).filter(([key])=>key!=='image'&&key!=='audio')]
  const reference=info.gt.notes.map(n=>n.pitch_midi)
  const pitches=rows.flatMap(([,a])=>(a.notes||[]).map(n=>n.pitch_midi))
  // Always use the same scale for every row, with a choice of two zoom levels.
  const low=Math.max(0,Math.min(...reference)-5)
  const high=Math.min(127,Math.max(...reference)+5)
  const outliers=pitches.some(p=>p<low||p>high)
  const ticks=Array.from({length:5},(_,i)=>`<span style="left:${25*i}%">${(duration*i/4).toFixed(2)}</span>`).join('')
  box.innerHTML=`<div class="piano-tools">
    <h3>Piano roll</h3>
    <div class="piano-key"><span>Ground truth</span><span>Prediction</span>${outliers?'<span class="outside-key">Outside range</span>':''}</div>
    ${outliers?`<div class="pitch-switch" role="group" aria-label="Pitch range">
      <button type="button" aria-pressed="true">Reference range</button>
      <button type="button" aria-pressed="false">Full range</button>
    </div>`:''}
  </div>
  <div class="timeline piano" role="region" aria-label="Piano roll for ${esc(info.id)}" tabindex="0">
    <div class="piano-head">
      <div class="piano-row piano-ruler">
        <div class="piano-transport"><button type="button" aria-label="Play recording" class="piano-play"></button><time>0.00 s</time></div>
        <div class="piano-ticks">${ticks}</div>
      </div>
      <div class="reference-roll"></div>
    </div>
    <div class="predicted-rolls"></div>
  </div>`
  const panel=box.querySelector('.piano')
  const play=panel.querySelector('.piano-play'), clock=panel.querySelector('time')
  const controls=box.querySelectorAll('.pitch-switch button')
  function draw(full){
    clearGuide()
    const lo=full?Math.max(0,Math.min(low,Math.min(...pitches)-1)):low
    const hi=full?Math.min(127,Math.max(high,Math.max(...pitches)+1)):high
    const steps=hi-lo+1
    const y=p=>percent((hi-p+.5)/steps)
    const height=clamp(steps*7,88,168)
    panel.style.setProperty('--plot-height',height+'px')
    panel.style.setProperty('--note-height',Math.max(2.5,Math.min(7,height/steps-.55))+'px')
    controls.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===Number(full))))
    const outside=box.querySelector('.outside-key')
    if(outside)outside.hidden=full
    let grid='',axis=''
    for(let p=lo;p<=hi;p++){
      const octave=p%12===0
      if([1,3,6,8,10].includes(p%12))grid+=`<i class="black-key" style="top:${percent((hi-p)/steps)};height:${percent(1/steps)}"></i>`
      if(octave)grid+=`<i class="octave-line" style="top:${y(p)}"></i>`
      if(octave||(!full&&[4,7].includes(p%12)))axis+=`<span style="top:${y(p)}">${noteName(p)}</span>`
    }
    const tracks=rows.map(([name,answer])=>{
      const notes=answer.notes||[]
      const bars=notes.map(n=>{
        const pitch=n.pitch_midi
        const x=clamp(n.start_s/duration,0,1)
        const width=clamp(n.end_s/duration,0,1)-x
        if(width<=0)return ''
        const clipped=pitch<lo||pitch>hi
        const hint=esc(pitchText(n))
        return `<span class="piano-note${clipped?' outside':''}" data-note="${hint}" style="left:${percent(x)};width:${percent(width)};top:${y(clamp(pitch,lo,hi))}"></span>`
      }).join('')
      const empty=answer.error?'Request failed':'No notes reported'
      const description=notes.length?notes.map(pitchText).join(', '):empty
      return `<div class="piano-row${bars?'':' no-notes'}">
        <strong>${esc(name)}</strong>
        <div class="pitch-axis" aria-hidden="true">${bars?axis:''}</div>
        <div class="piano-plot" role="img" aria-label="${esc(name+': '+description)}">
          ${bars?grid+bars:`<em>${empty}</em>`}
        </div>
      </div>`
    })
    const scrollFraction=panel.scrollTop/Math.max(1,panel.scrollHeight-panel.clientHeight)
    panel.querySelector('.reference-roll').innerHTML=tracks[0]
    panel.querySelector('.predicted-rolls').innerHTML=tracks.slice(1).join('')
    panel.scrollTop=scrollFraction*(panel.scrollHeight-panel.clientHeight)
  }
  controls.forEach((btn,i)=>btn.onclick=()=>draw(i===1))
  function update(){
    clock.textContent=seconds(audio.currentTime)
    play.setAttribute('aria-label',audio.paused?'Play recording':'Pause recording')
    play.classList.toggle('playing',!audio.paused)
  }
  for(const event of ['play','pause','timeupdate','seeked','ended'])audio.addEventListener(event,update)
  function toggle(){
    if(audio.paused)audio.play().catch(update)
    else audio.pause()
  }
  function seek(t){
    const setTime=()=>{audio.currentTime=clamp(t,0,Math.min(duration,audio.duration))}
    if(audio.readyState>=1)setTime()
    else audio.addEventListener('loadedmetadata',setTime,{once:true})
  }
  play.onclick=toggle
  // The guide tracks the same moment in every row independently of playback.
  const tip=document.createElement('span')
  tip.className='note-tip'
  tip.setAttribute('aria-hidden','true')
  function clearGuide(){
    panel.style.removeProperty('--guide')
    tip.remove()
  }
  function inspect(e){
    const plot=e.target.closest('.piano-plot,.piano-ticks')
    if(!plot){clearGuide();return}
    const rect=plot.getBoundingClientRect()
    const fraction=clamp((e.clientX-rect.left)/rect.width,0,1)
    panel.style.setProperty('--guide',percent(fraction))
    const note=e.target.closest('.piano-note')
    if(!note){tip.remove();return}
    if(tip.parentElement!==plot)plot.append(tip)
    tip.textContent=note.dataset.note
    tip.classList.toggle('below',e.clientY<rect.top+rect.height/2)
  }
  draw(false)
  panel.onpointermove=inspect
  panel.onpointerdown=inspect
  panel.onpointerleave=clearGuide
  panel.onscroll=clearGuide
  panel.onclick=e=>{
    const plot=e.target.closest('.piano-plot,.piano-ticks')
    if(!plot)return
    const rect=plot.getBoundingClientRect()
    seek(duration*(e.clientX-rect.left)/rect.width)
  }
  panel.onkeydown=e=>{
    if(e.target!==panel)return
    if(e.code==='Space')toggle()
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')seek(audio.currentTime+(e.key==='ArrowLeft'?-.05:.05))
    else return
    e.preventDefault()
  }
}

export function mountReading(main,abbr,cases,models){
  const board=models?leaderboard(abbr,models):'<p>Leaderboard unavailable.</p>'
  main.querySelectorAll('.case').forEach(section=>{
    section.insertAdjacentHTML('afterbegin',board)
    const button=section.querySelector('.more-models')
    if(button){
      const result=button.parentElement, label=button.textContent
      button.onclick=()=>{
        const open=result.classList.toggle('expanded')
        button.setAttribute('aria-expanded',String(open))
        button.textContent=open?'Show top 5':label
        if(!open&&result.getBoundingClientRect().top<130)result.scrollIntoView({block:'start'})
      }
    }
  })
  mountPianoRolls(main,cases)
}

export function mountPianoRolls(main,cases){
  main.querySelectorAll('.case').forEach((section,i)=>{
    const roll=section.querySelector('.piano-wrap')
    if(roll)pianoRoll(roll,cases[i])
  })
}
