import { esc, get, writing } from './common.js'

// Columns follow the evaluation protocol. Error rates are minimized, other metrics maximized.
const rate=(label,description,lower=false)=>({label,description,lower,format:v=>v.toFixed(1)+'%'})
const raw=(label,description)=>({label,description,format:v=>v.toFixed(3)})
const points=(label,max,description)=>({label,max,description,format:v=>v.toFixed(2)})
const bak='DNSMOS background quality', nisqa='NISQA mean opinion score'
const pq='Audiobox production quality', ce='Audiobox content enjoyment'
const breakdowns={
  TTS:[
    [rate('CER','Mandarin character error rate',true),rate('WER','English word error rate',true)],
    [raw('BAK',bak),raw('NISQA',nisqa),raw('UTMOSv2','UTMOSv2 speech quality')]
  ],
  ITTS:[
    [points('Text',30,'Text accuracy'),points('APS',20,'Attribute control')],
    [points('BAK',10,bak),points('NISQA',10,nisqa),points('UTMOSv2',15,'UTMOSv2 speech quality'),points('DeEAR',15,'DeEAR expressiveness')]
  ],
  TTA:[
    [points('CLAP',15,'Audio–text similarity'),points('Checklist',35,'Event checklist')],
    [points('PQ',30,pq),points('PAM',20,'Perceptual audio metric')]
  ],
  TTM:[
    [points('MuQ',20,'MuQ-MuLan similarity'),points('No vocals',5,'Absence of vocals'),points('Instruments',15,'Instrument match'),points('Style',10,'Style match')],
    [points('PQ',30,pq),points('CE',20,ce)]
  ],
  S2I:[
    [rate('Strict F1','Strict note F1'),rate('P+O F1','Pitch and onset F1'),rate('Recall','Target instrument recall')],
    [raw('PQ',pq),raw('CE',ce)]
  ],
  SVS:[
    [rate('ZH-CER','Mandarin lyric character error rate',true),rate('EN-CER','English lyric character error rate',true),rate('Pitch','Pitch accuracy'),rate('Voice','Vocal attribute accuracy')],
    [raw('CE',ce),raw('SingMOS-Pro','SingMOS-Pro singing quality')]
  ]
}

let components
export function loadComponents(){
  return components??=get('data/writing-components.json').catch(error=>{
    components=null
    throw error
  })
}

export function mountWritingBoard(container,abbr,models,data){
  const taskIndex=writing.findIndex(([,tag])=>tag===abbr)
  const [adherence,quality]=breakdowns[abbr]
  const rows=models.map(m=>({name:m.name,score:m.scores[taskIndex],estimated:abbr==='TTM'&&m.ttmFromMeans}))
  for(const row of rows)row.rank=1+rows.filter(other=>other.score>row.score).length
  const reference={name:'Ground truth',score:data.reference[taskIndex]}
  function renderTable(box,entries,values){
    const metrics=[...adherence,...quality]
    const columns=[
      {label:'Rank',description:abbr+' overall rank',lower:true},
      {label:'Model',description:'Model name',lower:true},
      points('Overall',100,abbr+' score on the full test set'),
      ...metrics
    ]
    const value=(row,i)=>i===0?row.rank:i===1?row.name:i===2?row.score:values[row.name]?.[i-3]
    const compare=(a,b,dir)=>a==null||b==null?Number(a==null)-Number(b==null):
      dir*(typeof a==='string'?a.localeCompare(b):a-b)
    const order=columns.map((col,i)=>[...new Set(entries.map(r=>value(r,i)).filter(v=>v!=null))]
      .sort((a,b)=>compare(a,b,col.lower?1:-1)))
    let sort=0,direction=1
    function header(col,i){
      const state=sort!==i?'none':direction===1?'ascending':'descending'
      const hint=col.description+(col.max?' (out of '+col.max+')':col.lower&&i>=3?' (lower is better)':'')
      const group=i<3?'':i<3+adherence.length?'adherence':'quality'
      return `<th scope="col" class="${group}" ${i<3?'rowspan="2"':''} aria-sort="${state}">
        <button data-column="${i}" title="${esc(hint)}">${col.label}${col.lower&&i>=3?' ↓':''}${col.max&&i>=3?`<small>/${col.max}</small>`:''}</button></th>`
    }
    function cell(row,i){
      const v=value(row,i)
      const col=columns[i]
      const side=i<3?'overall':i<3+adherence.length?'adherence':'quality'
      if(v==null)return `<td class="${side} missing-value" title="Not reported">—</td>`
      const place=order[i].indexOf(v)
      const highlight=!row.rank?'':place===0?'best':place===1?'second':''
      const rank=i===2?row.rank:1+entries.filter(other=>compare(value(other,i),v,col.lower?1:-1)<0).length
      const note=row.estimated?' · Estimated from valid-clip means. MuQ is clipped after averaging.':''
      const title=row.rank?`title="${esc(col.label)} · Rank ${rank}${note}"`:''
      const display=row.estimated?(i===2?'≈'+col.format(v):v.toFixed(3)):col.format(v)
      return `<td class="${side} ${highlight}" ${title}>${display}</td>`
    }
    function rowHTML(row){
      const combined=abbr==='SVS'?data.combinedLyricCER?.[row.name]:null
      const cells=metrics.map((col,i)=>{
          if(combined==null||i>=2)return cell(row,i+3)
          // A single bilingual CER must not enter either language-specific ranking.
          if(i===1)return ''
          return `<td class="adherence" colspan="2" style="text-align:center" title="Mean lyric CER over valid clips in both languages">${col.format(combined)} (ZH + EN)</td>`
        }).join('')
      return `<tr>
        <td class="rank" data-rank="${row.rank||''}"><span>${row.rank||'–'}</span></td>
        <th scope="row">${esc(row.name)}</th>${cell(row,2)}${cells}</tr>`
    }
    function render(){
      const sorted=[...entries].sort((a,b)=>compare(value(a,sort),value(b,sort),direction)||a.rank-b.rank)
      box.innerHTML=`<table class="board task-board" aria-label="${abbr} leaderboard">
        <thead><tr>${columns.slice(0,3).map(header).join('')}
          <th scope="colgroup" colspan="${adherence.length}" class="adherence"><span>Instruction adherence</span></th>
          <th scope="colgroup" colspan="${quality.length}" class="quality"><span>Perceptual quality</span></th>
        </tr><tr>${metrics.map((col,i)=>header(col,i+3)).join('')}</tr></thead>
        <tbody>${sorted.map(rowHTML).join('')}</tbody>
        <tfoot>${rowHTML(reference)}</tfoot></table>`
    }
    box.onclick=event=>{
      const button=event.target.closest('button')
      if(!button)return
      const i=Number(button.dataset.column)
      direction=sort===i?-direction:columns[i].lower?1:-1
      sort=i
      render()
      box.scrollTop=0
      box.querySelector(`[data-column="${i}"]`).focus({preventScroll:true})
    }
    render()
  }
  renderTable(container,rows,data.metrics[abbr])
}
