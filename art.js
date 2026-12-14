import { get, esc } from './common.js'

// The backdrop uses a window of the ASR matrix and two short musical examples.
async function matrix(node) {
  const db = (await get('data/asr/1.csv')).trim().split(/\r?\n/)
  const values = [6,5,4,3].flatMap(i => db[i].split(',').slice(13,20).map(Number))
  node.innerHTML = values.map(v => '<span' + (v > -45 ? ' class="loud"' : '') + '>' + v + '</span>').join('')
}

async function roll(svg) {
  const { gt } = await get('data/music_transcription/2.json')
  const notes = gt.notes
  const pitches = notes.map(n => n.pitch_midi)
  const high = Math.max(...pitches) + 2
  const count = high - Math.min(...pitches) + 3
  const step = 96 / count
  const scale = 256 / Math.max(...notes.map(n => n.end_s))
  const grid = Array.from({length:count + 1}, (_,i) => '<path d="M0 '+i*step+'h264"/>')
  const bars = notes.map(n => {
    const x = 4 + n.start_s * scale
    const w = Math.max(2, (n.end_s - n.start_s) * scale - 1)
    return '<rect x="'+x+'" y="'+(high-n.pitch_midi)*step+'" width="'+w+'" height="'+(step-1)+'" rx="1.6"/>'
  })
  svg.innerHTML = '<g stroke="currentColor" opacity=".14">'+grid.join('')+'</g><g fill="currentColor">'+bars.join('')+'</g>'
}

async function staff(svg) {
  const { notes } = await get('data/singing/2/case.json')
  const phrase = notes.slice(0,9)
  const start = phrase[0].onset
  const duration = phrase[phrase.length-1].offset - start
  const lines = [0,1,2,3,4].map(i => '<path d="M2 '+(29+9*i)+'H298"/>')
  const steps = [0,0,1,1,2,3,3,4,4,5,5,6]
  let lastLabel = -50
  const symbols = phrase.map(({pitch, onset, lyric},i) => {
    const x = 22 + (onset-start) * 250 / duration
    const y = 65 - ((Math.floor(pitch/12)-5)*7 + steps[pitch%12] - 2) * 4.5
    const dir = y > 47 ? 1 : -1
    let mark = '<ellipse cx="'+x+'" cy="'+y+'" rx="5.5" ry="3.8" transform="rotate(-18 '+x+' '+y+')"/>'
    mark += '<path stroke="currentColor" stroke-width="1.5" d="M'+(x+dir*5)+' '+y+'v'+(-dir*26)+'"/>'
    if (lyric && phrase[i-1]?.lyric !== lyric && x-lastLabel>30) {
      mark += '<text x="'+x+'" y="96" text-anchor="middle" font-size="11">'+esc(lyric)+'</text>'
      lastLabel = x
    }
    return mark
  })
  svg.innerHTML = '<g stroke="currentColor" opacity=".52">'+lines.join('')+'</g><g fill="currentColor">'+symbols.join('')+'</g>'
}

export function paintHero(art) {
  // A failed decorative asset should not interrupt the rest of the homepage.
  return Promise.allSettled([
    matrix(art.querySelector('.art-matrix')),
    staff(art.querySelector('.art-staff')),
    roll(art.querySelector('.art-roll')),
  ])
}
