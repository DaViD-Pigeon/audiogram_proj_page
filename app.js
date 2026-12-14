import { mountReading } from './reading.js'
import { loadComponents, mountWritingBoard } from './writing-board.js'
import { $, esc, reading, writing, get, registerDialog } from './common.js'
import { paintHero } from './art.js'
import { writeCase, readCase, bindPlayers, loadCases, caseNavigation, chooseCase } from './cases.js'
import { analysis } from './analysis.js'

paintHero($('#art'))
registerDialog()
const copyCitation = $('#copy-citation')
let copyTimer
copyCitation.onclick = async () => {
  const entry = $('#bib-entry')
  try {
    await navigator.clipboard.writeText(entry.textContent)
    copyCitation.textContent = 'Copied!'
  } catch {
    window.getSelection().selectAllChildren(entry)
    copyCitation.textContent = 'Text selected'
  }
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => { copyCitation.textContent = 'Copy' }, 2000)
}

$('#toplink').onclick=()=>window.scrollTo({top:0,behavior:'smooth'})
const overviewPath=$('.figure img').getAttribute('src')
$('#figures').onclick=e=>{
  const key=e.target.dataset.fig
  if(!key)return
  for(const b of $('#figures').children)b.setAttribute('aria-pressed',String(b===e.target))
  const path=key==='overview'?overviewPath:'assets/teaser.png'
  $('.figure').href=path
  $('.figure img').src=path
  $('.figure img').alt=key==='overview'?'Acoustic interfaces and task distribution':'Sample results and frontier model comparison'
}

const mean=scores=>scores.reduce((s,v)=>s+v,0)/scores.length
function leaderboard(rows) {
  const reference=[79.07,71.75,74.61,68,68.23,75.70]
  function metrics(scores){
    return [mean(scores.slice(0,6)),...scores.slice(0,6),mean(scores.slice(6)),...scores.slice(6)]
  }
  rows.forEach(r=>{
    r.total=mean(r.scores)
    r.metrics=metrics(r.scores)
    // Prefer the reported mean when the six individual results were rounded separately.
    if(r.reportedReadingMean!=null)r.metrics[7]=r.reportedReadingMean
    r.rank=rows.filter(other=>mean(other.scores)>r.total).length+1
  })
  const columns=[['Rank','Overall rank by the mean of all 12 task scores'],'Model',...[[writing,'Writing'],[reading,'Reading']].flatMap(([tasks,side])=>[
    ['Avg.',side+' mean across six equally weighted tasks'],...tasks.map(([,short,title])=>[short,title])
  ])]
  const best=rows[0].metrics.map((_,i)=>[...new Set(rows.map(r=>r.metrics[i]))].sort((a,b)=>b-a))
  let by=0,dir=1
  function render(){
    const value=r=>by===0?r.rank:by===1?r.name:r.metrics[by-2]
    rows.sort((a,b)=>dir*(by===1?value(a).localeCompare(value(b)):value(a)-value(b))||a.rank-b.rank)
    const heading=(col,i)=>{
      const [title,desc]=Array.isArray(col)?col:[col,col]
      const sort=by===i?(dir===1?'ascending':'descending'):'none'
      return `<th scope="col" ${i<2?'rowspan="2"':''} aria-sort="${sort}">
        <button data-sort="${i}" title="${desc}">${title}</button></th>`
    }
    const rowHTML=rows.map(r=>`<tr><td class="rank" data-rank="${r.rank}"><span>${r.rank}</span></td><th scope="row">${esc(r.name)}</th>
      ${r.metrics.map((v,i)=>{
        const style=best[i][0]===v?'best':best[i][1]===v?'second':''
        const rank=rows.filter(o=>o.metrics[i]>v).length+1
        const estimate=i===4&&r.ttmFromMeans
        const note=estimate?' · Estimated from valid-clip means. MuQ is clipped after averaging.':''
        return `<td title="Rank ${rank}${note}" class="${style}">${estimate?'≈':''}${v.toFixed(2)}</td>`
      }).join('')}</tr>`).join('')
    $('#leader').innerHTML=`<table class="board"><thead><tr>
      ${columns.slice(0,2).map(heading).join('')}
      <th colspan="7" scope="colgroup"><a href="#writing"><span>Writing · Generation</span></a></th>
      <th colspan="7" scope="colgroup"><a href="#reading"><span>Reading · Understanding</span></a></th></tr>
      <tr>${columns.slice(2).map((c,i)=>heading(c,i+2)).join('')}</tr>
      </thead><tbody>${rowHTML}</tbody>
      <tfoot><tr><td>–</td><th scope="row">Ground truth</th>
      ${[mean(reference),...reference].map(v=>`<td>${v.toFixed(2)}</td>`).join('')}
      ${'<td>–</td>'.repeat(7)}</tr></tfoot></table>`
  }
  $('#leader').onclick=e=>{
    const btn=e.target.closest('[data-sort]')
    if(!btn)return
    const i=Number(btn.dataset.sort)
    dir=i===by?-dir:i<2?1:-1
    by=i
    render()
    $('#leader').querySelector('[data-sort="'+i+'"]').focus({preventScroll:true})
  }
  render()
}
const mainData=get('data/main.json')
mainData.then(rows=>leaderboard([...rows])).catch(e=>$('#leader').textContent=e.message)

const homeTitle=document.title
let version=0
async function route() {
  const token=++version
  const [slug,id,number]=location.hash.slice(1).split('/')
  const page=['reading','writing','analysis'].includes(slug)?slug:'home'
  const title=page[0].toUpperCase()+page.slice(1)
  document.title=page==='home'?homeTitle:title+' · AudioGram'
  $('#viewer').close()
  document.querySelectorAll('.top nav a').forEach(a=>{
    if(a.hash==='#'+page)a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  $('#home').hidden=page!=='home'
  const main=$('#explorer')
  main.hidden=page==='home'
  main.className=page
  main.querySelectorAll('audio').forEach(sound=>sound.pause())
  const comparisons=page==='analysis'&&main.querySelector('#comparisons')
  if(!comparisons){
    main.replaceChildren()
    window.scrollTo(0,0)
  }
  if(page==='home')return
  const write=page==='writing'
  const tasks=write?writing:reading
  const [task,abbr]=tasks.find(([key])=>id===key)||tasks[0]
  try {
    if(page==='analysis'){
      if(!comparisons)main.innerHTML=`<div class="pagehead"><h1>Analysis</h1><p>How does the interface change GPT 6.3 Astra’s performance?</p></div><div id="comparisons"></div>`
      const models=await mainData
      if(token!==version)return
      await analysis($('#comparisons'),models,id,number,()=>token===version)
    }else{
      const [cases,boardData]=await Promise.all([
        loadCases(task),
        (write?Promise.all([mainData,loadComponents()]):mainData).catch(()=>null)
      ])
      if(token!==version)return
      main.innerHTML=`<div class="pagehead"><h1>${title} <em>sound</em></h1><p>${write?
        'Models write Python programs that draw spectrograms. Griffin–Lim converts each spectrogram into audio.':
        'Models receive a numerical spectrogram as CSV text. Listen to the recording and inspect the corresponding inputs.'}</p></div>
        ${caseNavigation(page,tasks,task)}
        ${write?'<div class="tablebox" id="writing-board" tabindex="0" role="region" aria-label="'+abbr+' leaderboard"></div>':''}
        ${cases.map((info,i)=>(write?writeCase:readCase)(task,info,i+1)).join('')}`
      if(write){
        const board=main.querySelector('#writing-board')
        if(boardData)mountWritingBoard(board,abbr,...boardData)
        else board.textContent='Leaderboard unavailable.'
      }else mountReading(main,abbr,cases,boardData)
      chooseCase(main,number)
      bindPlayers(main)
    }
  } catch(err) {
    if(token===version)main.textContent='Unable to load this page. '+err.message
    console.error(err)
  }
}
window.addEventListener('hashchange',route)
document.addEventListener('click',event=>{
  const link=event.target.closest('a')
  if(!link||!link.hash||link.hash!==location.hash)return
  if(link.dataset.case)document.getElementById(link.getAttribute('aria-controls'))?.scrollIntoView()
  else if(link.closest('.comparison'))link.closest('.comparison').scrollIntoView()
  else window.scrollTo(0,0)
})
route()
