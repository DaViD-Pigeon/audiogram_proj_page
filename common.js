export const writing = [
  ['basic_tts','TTS','Text-to-speech'],
  ['instruct_tts','ITTS','Instructed speech synthesis'],
  ['tta','TTA','Text-to-audio'],
  ['text_to_music','TTM','Text-to-music'],
  ['score_to_instrument','S2I','Score-to-instrument'],
  ['singing','SVS','Singing voice synthesis']
]
export const reading = [
  ['asr','ASR','Speech recognition'],
  ['speech_qa','SQA','Spoken content QA'],
  ['event_classification','SEC','Sound event classification'],
  ['event_detection','SED','Sound event detection'],
  ['audio_qa','AQA','Acoustic scene QA'],
  ['music_transcription','MT','Music transcription']
]
export const $ = selector => document.querySelector(selector)
export const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const model = 'GPT 6.3 Astra'
export const label = value => esc(value).replaceAll('_',' ')
export async function get(path) {
  const res = await fetch(path)
  if(!res.ok) throw Error('Could not load ' + path)
  return path.endsWith('.json') ? res.json() : res.text()
}
export function loadCase(task, number) {
  const base = 'data/' + task + '/' + number
  return get(base + (writing.some(([id]) => id===task) ? '/case.json' : '.json'))
}
export function popup(title, body) {
  $('#viewer-title').textContent=title
  $('#dialogbody').replaceChildren(body)
  if (!$('#viewer').open) $('#viewer').showModal()
  $('#dialogbody').scrollTop=0
}
export function registerDialog() {
  const viewer=$('#viewer')
  viewer.onclick=e=>{if(e.target===viewer || e.target.closest('[data-close]'))viewer.close()}
  document.addEventListener('click',async e=>{
    const button=e.target.closest('[data-source]')
    if(!button)return
    const pre=document.createElement('pre')
    pre.textContent='Loading…'
    popup(button.dataset.title,pre)
    try{pre.textContent=await get(button.dataset.source)}
    catch(error){pre.textContent=error.message}
  })
  document.addEventListener('play', e=>{
    for(const sound of document.querySelectorAll('audio'))if(sound!==e.target)sound.pause()
  },true)
}

