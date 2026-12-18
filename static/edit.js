import {esc,pad,japanNow} from './ui.js'

// Treat a time interval and its all-day flag as one field. Combining only
// one endpoint of two edits can create a meeting neither person intended.
export const eventGroups = {
  title:['title'], range:['start','end','allday'], location:['location'],
  description:['description'], busy:['busy'], color:['color']
}
export function mergeEdit(base, draft, current, groups=eventGroups) {
  const normalized=(obj,key)=>['busy','allday'].includes(key)?!!obj[key]:obj[key]
  const merged={...draft,rev:current.rev}, conflicts=[], adopted=[]
  for(const [name,keys] of Object.entries(groups)){
    const same=(a,b)=>keys.every(k=>normalized(a,k)===normalized(b,k))
    if(!same(base,current)&&!same(current,draft)){
      if(same(base,draft)){
        for(const key of keys)merged[key]=normalized(current,key)
        adopted.push(name)
      }else conflicts.push(name)
    }
  }
  return {merged,conflicts,adopted}
}

export const monthDays=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate()
const labels={year:'年',month:'月',day:'日',hour:'時',minute:'分'}
const bounds={year:[1900,2200],month:[1,12],day:[1,31],hour:[0,23],minute:[0,59]}
const row=40
export function openWheels(input,dialog) {
  const isDate=input.type!=='time', isTime=input.type!=='date'
  const parts=input.value||japanNow()
  const [year,month,day]=(isDate?parts:japanNow()).slice(0,10).split('-').map(Number)
  const [hour,minute]=(isTime?parts.slice(-5):'00:00').split(':').map(Number)
  const values={year,month,day,hour,minute}
  const keys=Object.keys(labels).filter(k=>['hour','minute'].includes(k)?isTime:isDate)
  const title=input.closest('.chrono').querySelector('label').firstChild.textContent
  dialog.innerHTML=`<header><h2 id="roll-title">${esc(title)}を選択</h2><button type="button" class="ghost">戻る</button></header>
    <div class="content"><div class="rollers">${keys.map(k=>`<div class="reel part-${k}">
      <b>${labels[k]}</b><div tabindex="0" role="spinbutton" aria-label="${labels[k]}" data-part="${k}"></div></div>`).join('')}</div>
      <small>上下にスクロール、タップ、または矢印キーで選択</small>
      <button type="button" class="primary">決定</button></div>`
  dialog.querySelector('.ghost').onclick=()=>dialog.close()
  dialog.showModal()
  const columns={}
  function paint(k) {
    const el=columns[k]
    el.setAttribute('aria-valuenow',values[k])
    const pick=el.children[values[k]-Number(el.getAttribute('aria-valuemin'))]
    el.querySelector('.focus')?.classList.remove('focus')
    pick.classList.add('focus')
  }
  function select(k,n,jump=true) {
    const el=columns[k],min=Number(el.getAttribute('aria-valuemin')),max=Number(el.getAttribute('aria-valuemax'))
    const next=Math.min(max,Math.max(min,n))
    if(jump)el.scrollTop=(next-min)*row
    if(values[k]===next)return
    values[k]=next
    paint(k)
    if((k==='month'||k==='year') && columns.day)populate('day')
  }
  function populate(k){
    const el=columns[k]
    let [min,max]=bounds[k]
    if(k==='year'){
      if(input.min)min=Number(input.min.slice(0,4))
      if(input.max)max=Number(input.max.slice(0,4))
    }
    if(k==='day')max=monthDays(values.year,values.month)
    values[k]=Math.min(max,Math.max(min,values[k]))
    el.setAttribute('aria-valuemin',min)
    el.setAttribute('aria-valuemax',max)
    el.innerHTML=Array.from({length:max-min+1},(_,i)=>`<div aria-hidden="true" data-number="${min+i}">${pad(min+i)}</div>`).join('')
    el.scrollTop=(values[k]-min)*row
    paint(k)
    el.onscroll=()=>select(k,min+Math.round(el.scrollTop/row),false)
    el.onclick=e=>{if(e.target.dataset.number)select(k,+e.target.dataset.number)}
    el.onkeydown=e=>{
      const jump={ArrowDown:1,ArrowUp:-1,PageDown:5,PageUp:-5,Home:min-values[k],End:max-values[k]}[e.key]
      if(jump!==undefined){e.preventDefault();select(k,values[k]+jump)}
      if(e.key==='Enter'){e.preventDefault();dialog.querySelector('.primary').click()}
    }
  }
  for(const key of keys){
    columns[key]=dialog.querySelector('[data-part="'+key+'"]')
    populate(key)
  }
  dialog.querySelector('.primary').onclick=()=>{
    for(const k of keys)columns[k].onscroll()
    const {year:y,month:m,day:d,hour:h,minute:i}=values
    const date=y+'-'+pad(m)+'-'+pad(d),time=pad(h)+':'+pad(i)
    dialog.close()
    input.value=!isDate?time:!isTime?date:date+'T'+time
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
  }
  columns[keys[0]].focus({preventScroll:true})
}
