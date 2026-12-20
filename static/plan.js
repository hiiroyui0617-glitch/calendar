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
