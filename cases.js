import { readingInputs, bindReading, secondsLabel } from './case-cards.js'
export { writeCase } from './case-cards.js'
import { esc, label, get, popup, loadCase, reading } from './common.js'

export const loadCases=task=>Promise.all([1,2,3].map(n=>loadCase(task,n)))

export function caseNavigation(page,tasks,task){
  const title=page==='writing'&&task==='instruct_tts'?'InstructTTS':tasks.find(([key])=>key===task)[2]
  const analysis=page==='analysis'
  const label=analysis?(tasks===reading?'Input comparison':'Renderer comparison'):page==='writing'?'Writing':'Reading'
  const heading=analysis?`<h3>${title}</h3>`:`<h2>${title} <span>leaderboard</span></h2>`
  return `<nav class="taskbar" aria-label="${label} tasks">${tasks.map(([key,tag,name])=>
    `<a href="#${page}/${key}" title="${name}" ${key===task?'aria-current="page"':''}>${tag}</a>`).join('')}</nav>
    <div class="casehead">${heading}<div class="switch">${[1,2,3].map(n=>
      `<a href="#${page}/${task}/${n}" data-case="${n}" aria-controls="${analysis?task+'-':''}case-${n}">Case ${n}</a>`).join('')}</div></div>`
}

export function chooseCase(scope,number){
  const links=scope.querySelectorAll('[data-case]')
  const active=links[Number(number)-1]||links[0]
  links.forEach(link=>{
    if(link===active)link.setAttribute('aria-current','true')
    else link.removeAttribute('aria-current')
  })
  if(number)requestAnimationFrame(()=>{
    if(active.isConnected&&active.hasAttribute('aria-current'))document.getElementById(active.getAttribute('aria-controls'))?.scrollIntoView()
  })
}


const caseLabel=(n,id)=>`<div class="caselabel"><strong>Case ${n}</strong><code>${esc(id)}</code></div>`
const pct=(t,seconds)=>Math.max(0,Math.min(100,100*t/seconds))
function timeline(rows,field,duration){
  const music=field==='notes'
  const pitches=music?rows.flatMap(([,a])=>(a.notes||[]).map(n=>n.pitch_midi)):[]
  const low=Math.min(...pitches)-1, high=Math.max(...pitches)+1
  const marks=Array.from({length:6},(_,i)=>`<span>${+(duration*i/5).toFixed(2)}s</span>`).join('')
  const tracks=rows.map(([name,answer],i)=>{
    const events=answer[field] || []
    const occupied=[]
    const bars=events.map(e=>{
      const from=Number(e.start_s), end=Number(e.end_s)
      if(!Number.isFinite(from+end))return ''
      const text=music?'MIDI '+Number(e.pitch_midi)+(e.voice!=null?' · Voice '+esc(e.voice):''):label(e.class)
      let lane=occupied.findIndex(t=>t<=from)
      if(lane<0)lane=occupied.length
      occupied[lane]=end
      const top=music?6+47*(high-e.pitch_midi)/Math.max(1,high-low):6+lane*24
      const width=Math.max(.18,pct(end,duration)-pct(from,duration))
      const detail=`${music && e.lyric ? esc(e.lyric)+' · ' : ''}${text} · ${from.toFixed(2)}–${end.toFixed(2)} s`
      return `<span class="block" style="left:${pct(from,duration)}%;width:${width}%;top:${top}px" title="${detail}" aria-label="${detail}">${music?'':text}</span>`
    }).join('')
    const h=music?66:Math.max(36,occupied.length*24+12)
    return `<div class="track ${i===0?'truth':''}"><strong>${esc(name)}</strong>
      <div class="roll" style="height:${h}px">${bars||`<span class="empty">${esc(answer.error||(music?'No notes':'No events'))}</span>`}</div></div>`
  }).join('')
  return `<div class="timeline ${music?'music':''}"><div class="track times"><b>${music?'MIDI pitch':'Time'}</b><div>${marks}</div></div>${tracks}</div>`
}
function choices(info,rows) {
  const options=info.field==='class'?info.options.map((v,i)=>[String.fromCharCode(i+65),v]):
    info.field==='choice'?Object.entries(info.options):[['A','yes'],['B','no']]
  const groups=new Map(options.map(([k,v])=>[k,[]]))
  const other=[]
  const key=answer=>options.find(([k,v])=>String(info.field==='choice'?k:v).toLowerCase()===String(answer[info.field]).trim().toLowerCase())?.[0]
  for(const [name,a] of rows){
    const group=groups.get(key(a))
    const tag=`<span>${esc(name)}</span>`
    if(group)group.push(tag)
    else other.push(`<span>${esc(name)} · ${esc(a.error||a[info.field]||'Empty')}</span>`)
  }
  return `<div class="choices ${options.length>2?'many':''}">${options.map(([k,v])=>{
    const correct=key(info.gt)===k
    const names=groups.get(k)
    return `<div class="choice ${correct?'correct':''}"><div><b>${k}</b>${label(v)} ${correct?'<small>✓ Reference</small>':''}</div>
      <div class="tags">${names.join('')||'—'}</div></div>`
  }).join('')}</div>${other.length?`<div class="tags other">${other.join('')}</div>`:''}`
}
function transcript(answer,field,task){
  const value=answer.error||answer[field]
  if(task==='asr'){
    if(/^(?:request\s+)?failed[.!]?$/i.test(String(value||'').trim()))
      return '<em class="asr-failed">Request failed</em>'
    if(!String(value||'').trim())return '—'
  }
  return esc(value||'Empty response')
}
function answers(info, rows, task) {
  const type=info.field
  if(type==='choice'||type==='class'||info.stratum==='yes_no')return choices(info,rows)
  if(type==='notes'||type==='events')return timeline([['Ground truth',info.gt],...rows],type,info.duration_s)
  return `<div class="responses">${[['Ground truth',info.gt],...rows].map(([name,a])=>
    `<div><strong>${esc(name)}</strong><span${/[㐀-鿿]/u.test(a[type]||'')?' lang="zh-Hans"':''}>${transcript(a,type,task)}</span></div>`).join('')}</div>`
}
export function readCase(task,info,n,{prefix=''}={}){
  const rows=Object.entries(info.answers).filter(([k])=>!['audio','image'].includes(k))
  return `<section class="case" id="${prefix}case-${n}">
    ${caseLabel(n,info.id)}
    <p class="prompt">${esc(info.question||({text:'Transcribe the speech.',class:'Which sound do you hear?',events:'Identify each event and its start and end times.'}[info.field]))}</p>
    ${readingInputs(task,n)}
    ${task==='music_transcription'?'<div class="piano-wrap"></div>':answers(info,rows,task)}
  </section>`
}
function playerControls(bar){
  const audio=bar.querySelector('audio')
  if(!audio)return
  const play=bar.querySelector('button')
  const range=bar.querySelector('input')
  const track=bar.previousElementSibling
  const overlay=track.querySelector('.playhit')
  const time=bar.querySelector('time')
  const length=time.textContent.split(' / ')[1]
  const name=play.getAttribute('aria-label').slice(5)
  const cursor=track.querySelector('i')
  let frame
  const update=()=>{
    const progress=audio.currentTime/(audio.duration||1)
    range.value=progress
    time.textContent=secondsLabel(audio.currentTime)+' / '+length
    range.style.setProperty('--pos',progress*100+'%')
    cursor.style.left=progress*100+'%'
  }
  const animate=()=>{
    update()
    if(!audio.paused && bar.isConnected)frame=requestAnimationFrame(animate)
  }
  const state=()=>{
    play.classList.toggle('playing',!audio.paused)
    bar.parentElement.classList.toggle('active',!audio.paused)
    const label=(audio.paused?'Play ':'Pause ')+name
    play.setAttribute('aria-label',label)
    overlay?.setAttribute('aria-label',label)
    cancelAnimationFrame(frame)
    animate()
  }
  const start=()=>audio.play().catch(err=>{if(err.name!=='AbortError')time.textContent='Playback error'})
  play.onclick=()=>audio.paused?start():audio.pause()
  audio.onplay=state
  audio.onpause=state
  audio.onseeked=update
  audio.onended=()=>{audio.currentTime=0;update()}
  const seek=p=>{
    if(!audio.duration){
      audio.onloadedmetadata=()=>{audio.onloadedmetadata=null;seek(p)}
      if(audio.networkState!==audio.NETWORK_LOADING)audio.load()
    }else{audio.currentTime=audio.duration*p;update()}
  }
  range.oninput=()=>seek(Number(range.value))
  overlay.onclick=play.onclick
}
export function bindPlayers(scope) {
  scope.querySelectorAll('.player').forEach(playerControls)
  for(const input of scope.querySelectorAll('.reading-inputs')){
    const timeline=input.parentElement.querySelector('.timeline')
    bindReading(input)
    const sound=input.querySelector('audio')
    let frame
    const draw=()=>{
      cancelAnimationFrame(frame)
      const pos=sound.duration && sound.currentTime && !sound.ended ? pct(sound.currentTime,sound.duration)+'%' : ''
      input.style.setProperty('--playhead',pos)
      timeline?.style.setProperty('--playhead',pos)
      if(!sound.paused && input.isConnected)frame=requestAnimationFrame(draw)
    }
    sound.onplay=sound.onpause=sound.onseeked=sound.onended=draw
  }
  for(const button of scope.querySelectorAll('[data-open]')){
    button.onclick=async ()=>{
      const url=button.dataset.open
      if(url.endsWith('.png')){
        const img=new Image()
        img.src=url;img.alt='Grayscale spectrogram'
        popup('Grayscale spectrogram · 513 frequency bins',img)
      }else{
        const pre=document.createElement('pre')
        pre.textContent=await get(url)
        popup('Numerical CSV · 64 frequency bands · 40 ms per column',pre)
      }
    }
  }
}
