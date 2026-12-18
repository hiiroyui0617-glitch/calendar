// Only literal paths used by this application are rendered in the icon set.
const paths = {
  plus:'M12 5v14M5 12h14', x:'M6 6l12 12M6 18L18 6', down:'m6 9 6 6 6-6',
  left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', menu:'M3 6h18M3 12h18M3 18h18',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2.2 5.3L21 21',
  cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5h3',
  grid:'M3 4h18v16H3zM3 10h18M3 15h18M9 4v16M15 4v16',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3.5 2',
  memo:'M5 3h14q2 0 2 2v10l-6 6H5q-2 0-2-2V5q0-2 2-2Zm10 18v-6h6M8 8h8M8 12h4',
  users:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-2q0-5 8-5t8 5v2m-1-17q6 4 0 8m2 3q3 1 3 5',
  org:'M4 21V5l11-2v18M2 21h20M15 9h5v12M8 8h3m-3 4h3m-3 4h3',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2q0-5 8-5t8 5v2',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  bell:'M18 9a6 6 0 0 0-12 0q0 5-3 8h18q-3-3-3-8ZM10 20q2 3 4 0',
  check:'m4 12 5 5L20 6', poll:'M4 20V9M12 20V4m8 16v-6',
  job:'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM8 7V4h8v3M2 11q10 5 20 0m-10 1v3',
  copy:'M9 9h12v12H9zM15 6V3H3v12h3',exit:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  edit:'m4 16 12-12 4 4L8 20H4Zm10-10 4 4',pin:'M20 10q0 4-8 12-8-8-8-12a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  sliders:'M3 7h5m4 0h9M3 17h10m4 0h4M12 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  list:'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  refresh:'M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6M4 14a8 8 0 0 0 14 3l3-3m0 6v-6h-6',
  link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  eye:'M2 12Q12-3 22 12 12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
}
export const icon=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
export const brand=`<div class="brand"><img src="/static/mark.svg" width="34" height="34" alt="">Yoteliq</div>`
export const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
export const btn=(action,label,cls='',value='',title='')=>`<button type="button" class="${cls}" data-act="${action}" data-v="${esc(value)}" ${title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':''}>${label}</button>`
export const ib=(a,i,title,v='',cls='')=>btn(a,icon(i),'icon '+cls,v,title)
export const days=['日','月','火','水','木','金','土']
export const pad=n=>String(n).padStart(2,'0')
export const japanNow=()=>new Date(Date.now()+32400000).toISOString().slice(0,16)
export const dateOf=s=>new Date(s.slice(0,10)+'T00:00:00Z')
export const iso=d=>d.toISOString().slice(0,10)
export const add=(s,n)=>iso(new Date(+dateOf(s)+n*86400000))
export const dow=s=>dateOf(s).getUTCDay()
export const first=s=>s.slice(0,7)+'-01'
export function shift(s,n) {
  const d=dateOf(first(s))
  d.setUTCMonth(d.getUTCMonth()+n)
  const next=new Date(+d)
  next.setUTCMonth(next.getUTCMonth()+1,0)
  return add(iso(d),Math.min(dateOf(s).getUTCDate(),next.getUTCDate())-1)
}
export const gridStart=s=>add(first(s),-dow(first(s)))
export const pretty=(s,year=false)=>`${year?s.slice(0,4)+'年':''}${+s.slice(5,7)}月${+s.slice(8,10)}日（${days[dow(s)]}）`
export const dates=(s,n)=>Array.from({length:n},(_,i)=>add(s,i))
export const overlaps=(e,a,b)=>e.start<b && e.end>a
export const timeText=(e,d)=>e.allday?'終日':(e.start.slice(0,10)<d?'前日〜':e.start.slice(11))+(e.end.slice(0,10)>d?' 〜24:00':' – '+e.end.slice(11))
export const fmt=s=>s.replace('T',' ').replaceAll('-','/')
export const stamp=ts=>fmt(new Date(ts*1000+32400000).toISOString().slice(0,16))
export const roles={owner:'所有者',admin:'管理者',member:'メンバー'}
export const types={personal:'個人予定',company:'組織の予定',assignment:'仕事の依頼',google:'Google',block:'予定あり'}
export const stateText={pending:'回答待ち',accepted:'承諾済み',declined:'辞退',cancelled:'取消済み'}
export const pollTypes={event:'日程調整',job:'担当者募集',survey:'アンケート'}
export const options=(obj,v)=>Object.entries(obj).map(([k,t])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(t)}</option>`).join('')
export const empty=(i,t,extra='')=>`<div class="empty">${icon(i,30)}<strong>${t}</strong>${extra}</div>`
export const input=(title,name,type='text',value='',attrs='',req=true)=>{
  const field=`<label>${title}<input name="${name}" type="${type}" value="${esc(value)}" ${req?'required':''} ${attrs}></label>`
  if(!['time','date','datetime-local'].includes(type))return field
  return `<div class="chrono">${field}${btn('wheels','選択'+icon('down',13),'roller-link','',title+'をスクロールで選択')}</div>`
}
export const save=label=>`<button type="submit" class="primary">${label}</button>`
export const box=(name,label,checked=false,v='yes',type='checkbox')=>`<label class="choice"><input name="${name}" type="${type}" value="${esc(v)}" ${checked?'checked':''}>${label}</label>`
export const badge=(txt,cls='')=>`<span class="pill ${cls}">${esc(txt)}</span>`
export const profile=(p,sub='')=>`<span class="avatar">${esc(Array.from(p.name)[0])}</span><span class="byline"><b>${esc(p.name)}</b><small>${esc(sub||p.position)}</small></span>`
