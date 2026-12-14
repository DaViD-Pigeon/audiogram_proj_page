import { model, writing, reading } from './common.js'
import { writeCase, readCase, loadCases, caseNavigation, chooseCase, bindPlayers } from './cases.js'
import { mountPianoRolls } from './reading.js'

const renderers = [writing[0],writing[2],writing[3]]
const alternate = [57.86,66.94,69.94]
const image = [5.60,61.76,84.17,59.49,63.77,80.25]
const audio = [98.31,100.00,93.00,67.43,95.45,8.80]
function chart(tasks,legend,series) {
  return `<div class="chart">
    <div class="legend">${legend.map((name,i)=>`<span class="series-${i}">${name}</span>`).join('')}</div>
    <div class="chartgroups">${tasks.map(([,abbr,title],i)=>`<div class="chartgroup" title="${title}">
      <div class="bars">${series.map((scores,j)=>`<div class="bar series-${j}" style="height:${scores[i]}%" title="${legend[j]} · ${scores[i].toFixed(2)}"><span>${scores[i].toFixed(2)}</span></div>`).join('')}</div>
      <b>${abbr}</b></div>`).join('')}</div></div>`
}
function renderCharts(container,scores){
  container.innerHTML=`<section class="experiment">
    <h2>Writing with different renderers</h2>
    <p>GPT 6.3 Astra scores 8.70 points higher on music generation with MIDI. Speech follows the opposite pattern. English word error rate rises from 4.7% to 32.5% with Csound.</p>
    ${chart(renderers,['Spectrogram','Csound (TTS, TTA) / MIDI (TTM)'],[[scores[0],scores[2],scores[3]],alternate])}
    <div id="altcompare" class="comparison writing"></div></section>
    <section class="experiment">
    <h2>Reading across input formats</h2>
    <p>Native audio raises speech recognition from 34.87 to 98.31. On music transcription, the numerical spectrogram leads with 84.17, compared with 8.80 for native audio.</p>
    ${chart(reading,['Numerical CSV','Grayscale PNG','Native audio'],[scores.slice(6),image,audio])}
    <div id="inputcompare" class="comparison reading"></div></section>`
}

function inputComparison(info){
  // Keep the three interfaces separate from the multi-model Reading leaderboard.
  const answers={
    'Numerical CSV':info.answers[model],
    'Grayscale PNG':info.answers.image,
    'Native audio':info.answers.audio
  }
  return {...info,answers}
}

function rendererComparison(task,info,n){
  const spectrogram=info.items.find(item=>item.name===model)
  const pair=[{...spectrogram,name:'Spectrogram'},info.other]
  return writeCase(task,info,n,{pair,prefix:task+'-'})
}

async function compare(scope,tasks,requested,isCurrent){
  const task=requested||scope.dataset.task||tasks[0][0]
  if(scope.dataset.task===task)return
  const data=await loadCases(task)
  if(!isCurrent())return
  const write=tasks===renderers
  const cases=write?data:data.map(inputComparison)
  scope.innerHTML=caseNavigation('analysis',tasks,task)+cases.map((info,i)=>write?
    rendererComparison(task,info,i+1):readCase(task,info,i+1,{prefix:task+'-'})).join('')
  if(!write)mountPianoRolls(scope,cases)
  bindPlayers(scope)
  chooseCase(scope)
  scope.dataset.task=task
}

export async function analysis(container,models,id,number,isCurrent){
  if(!container.children.length)renderCharts(container,models.find(row=>row.name===model).scores)
  const groups=[
    [container.querySelector('#altcompare'),renderers],
    [container.querySelector('#inputcompare'),reading]
  ]
  const target=groups.find(([,tasks])=>tasks.some(([key])=>key===id))
  await Promise.all(groups.map(([scope,tasks])=>compare(scope,tasks,scope===target?.[0]?id:null,isCurrent)))
  if(!isCurrent())return
  if(!target){window.scrollTo(0,0);return}
  const [scope]=target
  chooseCase(scope,number)
  if(!number)scope.scrollIntoView()
}

