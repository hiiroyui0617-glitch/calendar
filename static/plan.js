import {add,dow,overlaps,pad} from './ui.js'
export const standard={days:'12345',from:'09:00',until:'18:00',off:'',rev:0}
export function working(shift=standard,start,end){
 const d=start.slice(0,10)
 return start<end&&end.slice(0,10)===d&&shift.days.includes(String(dow(d)))&&
   !shift.off.split(',').includes(d)&&start.slice(11)>=shift.from&&end.slice(11)<=shift.until
}
export const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3,5))
export const clock=n=>pad(Math.floor(n/60))+':'+pad(n%60)
export function available(data,id,a,b,includePending=true){
 return !!data.blocks[id]&&!data.unknown.includes(id)&&working(data.shifts[id],a,b)&&
 !data.blocks[id].some(e=>overlaps(e,a,b))&&
 !data.events.some(e=>!e.deleted&&overlaps(e,a,b)&&(
  e.kind==='company'?e.busy:e.assignee===id&&(e.state==='accepted'||includePending&&e.state==='pending')))
}
export function findSlots(data,{ids,from,to,begin,finish,duration,all,now}){
 const result=[]
 const n=Number(duration)
 if(!ids.length||from>to||to>add(from,30)||!(n>0&&minutes(finish)-minutes(begin)>=n))throw Error('参加者と検索条件を確認してください。期間は最大31日です。')
 for(let d=from;d<=to;d=add(d,1)){
  let last
  for(let m=minutes(begin);m+n<=minutes(finish);m+=15){
   const start=d+'T'+clock(m),end=d+'T'+clock(m+n)
   if(start<=now)continue
   const free=ids.filter(id=>available(data,id,start,end))
   if(!free.length||all&&free.length!==ids.length)continue
   if(last&&last.end>start&&JSON.stringify(last.free)===JSON.stringify(free))continue
   last={start,end,free}
   result.push(last)
  }
 }
 return result.sort((a,b)=>b.free.length-a.free.length||a.start.localeCompare(b.start))
}

export const monday=d=>add(d,-((dow(d)+6)%7))
export const terms=s=>[...new Set(String(s||'').normalize('NFKC').toLowerCase().split(/[,、\s]+/).filter(Boolean))]
export function workload(data,id,day,pending=false){
 const first=monday(day),last=add(first,7),work=data.shifts[id]||standard
 let total=0,capacity=0,until=first+'T00:00'
 const jobs=data.events.filter(e=>e.kind==='assignment'&&e.assignee===id&&!e.deleted&&
  (e.state==='accepted'||pending&&e.state==='pending')&&overlaps(e,first+'T00:00',last+'T00:00')).sort((a,b)=>a.start.localeCompare(b.start))
 for(const e of jobs){
  const start=e.start>until?e.start:until,end=e.end<last+'T00:00'?e.end:last+'T00:00'
  if(end<=start)continue
  total+=(Date.parse(end+'Z')-Date.parse(start+'Z'))/60000
  until=end
 }
 for(let i=0;i<7;i++){
  const d=add(first,i)+'T'
  if(working(work,d+work.from,d+work.until))capacity+=minutes(work.until)-minutes(work.from)
 }
 return {total,capacity,count:jobs.length}
}
export function rank(data,ids,need,day){
 const skills=terms(need)
 return ids.filter(id=>skills.every(t=>terms(data.skills?.[id]?.tags).includes(t))).map(id=>{
  const {total,capacity}=workload(data,id,day,true)
  return {id,total,capacity,ratio:capacity?total/capacity:Infinity}
 }).sort((a,b)=>a.ratio-b.ratio||a.total-b.total||a.id.localeCompare(b.id))
}

// Each bit is an occurrence. For each member try every subset they can cover.
// Keep the least expensive way to cover each set, including the unassigned set.
export function rotations(data,{first,begin,finish,step,count,ids,skills,now}){
 if(!Number.isInteger(count)||count<2||count>6||![1,7,14,28].includes(step)||!ids.length||begin>=finish||first+'T'+begin<=now)
  throw Error('開始日時、回数、担当候補を確認してください。')
 const rows=Array.from({length:count},(_,i)=>{
  const day=add(first,i*step),start=day+'T'+begin,end=day+'T'+finish
  const choices=rank(data,ids.filter(id=>available(data,id,start,end)),skills,day)
  return {start,end,choices,selected:''}
 })
 const full=(1<<count)-1
 let best=new Map([[0,{cost:0,picks:[]}]])
 for(const id of new Set(ids)){
  const fits=rows.map(r=>r.choices.find(x=>x.id===id))
  const allowed=fits.reduce((m,x,i)=>x?m|(1<<i):m,0)
  const next=new Map(best)
  for(const [mask,old] of best){
   const free=allowed&~mask
   for(let set=free;set;set=(set-1)&free){
    const chosen=fits.filter((x,i)=>set&(1<<i))
    const cost=old.cost+chosen.length**2+chosen.reduce((s,x)=>s+x.ratio,0)
    if(cost<(next.get(mask|set)?.cost??Infinity))next.set(mask|set,{cost,picks:[...old.picks,{id,set}]})
   }
  }
  best=next
 }
 const possible=rows.reduce((mask,r,i)=>r.choices.length?mask|(1<<i):mask,0)
 for(const {id,set} of best.get(possible&full).picks)rows.forEach((r,i)=>{if(set&(1<<i))r.selected=id})
 return rows
}
