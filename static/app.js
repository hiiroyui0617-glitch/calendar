import {invoke} from '../../secure/client.mjs'
import {eventGroups,mergeEdit,openWheels} from './edit.js'
import {icon,brand,esc,btn,ib,days,pad,japanNow,iso,dateOf,add,dow,first,shift,gridStart,pretty,
  dates,overlaps,timeText,fmt,stamp,roles,types,stateText,pollTypes,options,empty,input,save,box,badge,profile} from './ui.js'

import {standard,working,findSlots,rank,workload,monday,rotations} from './plan.js'
const canGoogle=typeof YOTELIQ_GOOGLE_ID==='string'&&YOTELIQ_GOOGLE_ID
const $=selector=>document.querySelector(selector)
const root=$('#app'), sheet=$('#sheet')
const roller=$('#roller'), review=$('#review')
const today=()=>japanNow().slice(0,10)
const tabNames={calendar:'カレンダー',time:'空き時間',jobs:'仕事の依頼',polls:'投票',team:'メンバー'}
const tabIcons={calendar:'cal',time:'clock',jobs:'job',polls:'poll',team:'users'}
const colors={blue:'ブルー',teal:'グリーン',orange:'オレンジ',plum:'パープル',pink:'ピンク',slate:'グレー'}
const fragment=location.hash
let joinToken=fragment.match(/^#join=([A-Za-z0-9_-]{43})$/)?.[1]
if(joinToken)sessionStorage.setItem('yqJoin',joinToken)
else joinToken=sessionStorage.getItem('yqJoin')
if(fragment) history.replaceState(null,'','/')
let S, org='', tab='calendar', view='month', day=today(), mini=day, query='', category='', filter='all'
let start='09:00', end='10:00', personQuery='', serial=0, locked=false
let rotaDraft,planData,proposal
let slotCache,slotRequest=0
let lastReminder='', toastTimer, eventDraft, lastAction=Date.now()
const active=()=>S.orgs.find(o=>o.id===org)
const member=id=>(S.members||[]).find(m=>m.id===id) || (S.me.id===id?S.me:null)
const orgName=id=>S.orgs.find(o=>o.id===id)?.name || ''
const manager=()=>S.permissions?.manager
const noticeCount=()=>Number(!!S.sync?.issue)+S.polls.filter(p=>!p.closed&&!p.mine.length).length+S.reminders.length+S.invites.filter(v=>!v.pending).length+S.jobs.filter(j=>j.state==='pending'&&j.assignee===S.me.id).length+(S.pending||[]).filter(i=>i.request).length
const getEvent=id=>[...S.events,...S.jobs].find(e=>e.id===id)
const searchMatch=e=>(!category||e.kind===category||(category==='google'&&e.google)) && (!query||[e.title,e.location,e.description,member(e.assignee||e.uid)?.name].join(' ').toLowerCase().includes(query.toLowerCase()))
const onDay=(d,all=false)=>S.events.filter(e=>overlaps(e,d+'T00:00',add(d,1)+'T00:00') &&
   (all||searchMatch(e)))
const titleOf=e=>esc(e.title)
function toast(msg) {
  clearTimeout(toastTimer)
  if(sheet.open){const target=$('#sheet .error');if(target){target.textContent=msg;return}}
  $('#toast').textContent=msg
  $('#toast').classList.add('show')
  toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),4400)
}
function error(msg) {
  const target=review.open?$('#review .error'):sheet.open?$('#sheet .error'):$('#app .error')
  if(target){target.textContent=msg;target.scrollIntoView({block:'nearest'})}
  else toast(msg)
}
async function api(path,body){
 const [op,args]=path.split('?')
 const p=body||Object.fromEntries(new URLSearchParams(args))
 if(op.startsWith('poll/'))p.org=org
 if(op.startsWith('event/')&&p.id)p.org=getEvent(p.id)?.org??p.org??org
 try{return await invoke(op,p,S?.me.id)}catch(e){
  if(e.status===401&&S)signout()
  throw e
 }
}

function signout() {
  rotaDraft=planData=proposal=null;slotRequest++;slotCache=null;serial++; S=null;org='';tab='calendar';view='month';day=mini=today()
  query=category=personQuery='';filter='all';start='09:00';end='10:00';eventDraft=null
  hide();auth(false)
}
async function load(auto=false) {
  const current=++serial
  const begin=gridStart(day)
  let data
  try{
    data=await api('view?'+new URLSearchParams({org,start:begin,end:add(begin,42),active:!auto}))
  }catch(e){
    if(current!==serial||auto&&(locked||sheet.open||roller.open))return
    if(e.status===403&&!org){signout();toast(e.message);return}
    if(e.status===403 && org){org='';tab='calendar';hide();toast(e.message);return load()}
    if(e.status===401){if(!S)auth(false);return}
    if(auto){toast('更新できません。通信状態を確認してください。');return}
    throw e
  }
  if(current!==serial || auto&&(roller.open||sheet.open||locked||document.activeElement.matches('input,select,textarea')))return
  if(S&&data.me.id!==S.me.id){signout();return load()}
  S=data
  if(openInbox&&!sheet.open){openInbox=false;history.replaceState(null,'','/');inbox().catch(()=>toast('通知を再確認してください。'))}
  const next=S.reminders.map(e=>e.id+e.start).join()
  if(next&&lastReminder!==next&&!sheet.open)toast('15分以内に始まる予定があります。通知を確認してください。')
  lastReminder=next
  document.title=(org?active().name:'マイカレンダー')+' ｜ Yoteliq'
  render(auto)
}
function hide(){
  for(const d of [review,roller,sheet]){d.close();d.innerHTML=''}
  resolution=eventDraft=null
}
function modal(title,body,form='',cls='') {
  sheet.className=cls
  sheet.innerHTML=`<header><h2 id="sheet-title">${title}</h2>${ib('close','x','閉じる')}</header>
  <div class="content">${form?`<form id="${form}">`:''}${body}<div class="error" role="alert"></div>${form?'</form>':''}</div>`
  if(!sheet.open)sheet.showModal()
  sheet.scrollTop=0
  sheet.querySelector('[autofocus]')?.focus()
}
async function change(path,data,msg,after) {
  const res=await api(path,data)
  hide()
  if(after)after(res)
  await load()
  if(msg)toast(typeof msg==='function'?msg(res):msg)
  return res
}
function confirmAction(title,description,action,v,label='実行する',danger=false) {
  modal(title,`<p>${description}</p><div class="actions">${btn('close','キャンセル','ghost')}${btn(action,label,danger?'danger':'primary',v)}</div>`)
}
const passwordInput=(label='パスワード',name='password',newPass=true)=>`<div class="secret">${input(label,name,'password','','maxlength="128" autocomplete="'+(newPass?'new-password':'current-password')+'" '+(newPass?'minlength="8"':''))}${ib('reveal','eye','パスワードを表示・非表示',name)}</div>`
function auth(register) {
  lastAction=Date.now()
  document.title='Yoteliq ｜ '+(register?'アカウント作成':'ログイン')
  root.innerHTML=`<main class="gate"><section class="entrance">
    ${brand}
    <div class="gate-form"><h1>${register?'アカウントを作成':'ログイン'}</h1>
      <p class="sub">${register?'会社のメールアドレスをお使いください。登録後に確認メールが届きます。':'社内のメールアドレスでログインしてください。'}</p>
      <form id="${register?'register':'login'}">
        ${input('メールアドレス','email','email','','maxlength="254" autocomplete="username" placeholder="name@example.com"')}

        ${passwordInput('パスワード','password',register)}
        ${register?'<small>8〜12文字推奨（最大128文字）。使い回しは避けてください。</small>'+passwordInput('パスワード（確認）','confirm'):''}
        <div class="error" role="alert"></div>
        ${save(register?'アカウントを作成':'ログイン')}
      </form>
      ${!register&&canGoogle?btn('googleLogin','Google でログイン','outline'):''}
      <div class="gate-link">${register?'登録済みの方は':'初めての方は'}${btn(register?'login':'register',register?'ログイン':'アカウントを作成','link')}</div><div class="gate-link">${register?'':btn('resetPassword','パスワードを忘れた方','link')}</div>
    </div>
    <small class="gate-foot">${icon('lock',14)} 社内専用　日本標準時（JST）</small>
  </section>
  <section class="art" aria-hidden="true"><div class="preview">
    <div class="sun"></div><div class="paper">
      <div class="mock-head"><strong>${+today().slice(5,7)}月</strong>${icon('left',15)} ${icon('right',15)}</div>
      <div class="mock-grid">${days.map(d=>`<b>${d}</b>`).join('')}${dates(gridStart(today()),35).map(d=>`<div class="${d===today()?'marked':''}"><span>${+d.slice(8)}</span></div>`).join('')}
      <div class="mock-event blue">定例ミーティング</div><div class="mock-event teal">チームランチ</div><div class="mock-event plum">企画レビュー</div></div>
    </div><div class="paper-card">${icon('check',24)}<span>14:00 – 15:00<b>打ち合わせ</b></span></div>
  </div><h2>ひとりの予定も、チームの時間も。</h2><p>予定をまとめて、みんなの空き時間をひと目で。</p></section></main>`
}
function miniCalendar() {
  return `<section class="mini"><header>${mini.slice(0,4)}年${+mini.slice(5,7)}月 <span class="push"></span>${ib('mini','left','前の月',-1)}${ib('mini','right','次の月',1)}</header>
    <div>${days.map((x,i)=>`<span class="dow${i}">${x}</span>`).join('')}
    ${dates(gridStart(mini),42).map(d=>btn('jump',+d.slice(8),
      `dow${dow(d)} ${first(d)!==first(mini)?'muted':''} ${d===today()?'today':''} ${d===day?'picked':''}`,d,pretty(d,true))).join('')}</div></section>`
}
function sidebar() {
  return `<aside><header>${brand}${ib('menu','x','メニューを閉じる','','mobile')}</header>
    ${btn('new',icon('plus',21)+'予定を作成','primary add')}
    ${miniCalendar()}
    <nav class="spaces">${btn('switch',icon('user')+'マイカレンダー',!org?'chosen':'')}
    <header>組織${ib('createOrg','plus','組織を作成')}</header>
    ${S.orgs.map(o=>btn('switch',icon('org')+'<span>'+esc(o.name)+'</span>',o.id===org?'chosen':'',o.id,o.name)).join('')}
    ${S.orgs.length?'':btn('createOrg',icon('plus')+'組織を作成','dashed')}
    ${btn('join',icon('link',16)+'招待リンクで参加','join')}</nav>
    <footer>${btn('account',profile(S.me)+icon('sliders'),'profile')}</footer></aside>${btn('menu','','veil','','メニューを閉じる')}`
}
function render(auto=false){
  const oldScroll=$('.scroll')?.scrollTop||0, left=$('.lane-wrap')?.scrollLeft
  const n=noticeCount()
  const tabs=org?Object.keys(tabNames):['calendar','jobs']
  const top=tabs.map(t=>btn('tab',icon(tabIcons[t])+tabNames[t],t===tab?'active':'',t)).join('')
  root.innerHTML=`<div class="shell">${sidebar()}<main class="work">
    <div class="top">${ib('menu','menu','メニュー','','mobile')}<div class="mobile space-title">${esc(active()?.name||'マイカレンダー')}</div>
      <nav class="tabs">${top}</nav><div class="tools">
      ${ib('reload','refresh','最新の情報に更新') }${ib('inbox','bell','通知','',n?'notify':'')}
      ${btn('account',esc(Array.from(S.me.name)[0]),'avatar mobile','','アカウント設定')}</div></div>
    <div class="scroll">${!org&&S.sync?.enabled&&(S.sync.issue||Date.now()-S.sync.checked>25*60000)?btn('syncSettings',icon('refresh')+esc(S.sync.issue||'Google 同期を確認してください'),'sync-warning'):''}${content()}</div>
    ${tab==='calendar'?btn('new',icon('plus',25),'fab mobile','','予定を作成'):''}
  </main></div>`
  if(auto)$('.scroll').scrollTop=oldScroll
  if(tab==='time')requestSlots(auto?left:undefined)
}
function content(){
  return ({calendar:calendarView,time:timeline,jobs:jobList,polls:pollView,team:teamView})[tab]()
}
function dateHeading(timeline=false){
  return `<div class="period"><h1>${btn('pickDay',(timeline?pretty(day,true):day.slice(0,4)+'年'+(+day.slice(5,7))+'月')+icon('down',15),'date-title','','日付に移動')}</h1>
     <div class="arrows">${ib('move','left','前へ',-1)}${ib('move','right','次へ',1)}</div>${btn('today','今日','outline')}</div>`
}
function calendarView(){
  return `<div class="toolbar">${dateHeading()}
    <div class="right">${ib('search','search','予定の検索・絞り込み','',query||category?'selected':'')}
    <div class="switch">${Object.entries({month:'月',week:'週',list:'リスト'}).map(([k,v])=>btn('view',v,view===k?'on':'',k)).join('')}</div></div></div>
    ${query||category?`<div class="criteria">絞り込み中　${esc([types[category],query].filter(Boolean).join(' ／ '))} ${btn('reset','解除','link')}</div>`:''}
    ${view==='month'?monthView():view==='week'?weekView():agenda()}
    <div class="hint">${icon('memo',15)} ${org?'組織の予定と確定した仕事だけを表示します。日付から空き時間を確認できます。':'日付を選ぶと、予定の追加や自分用のメモができます。'}</div>`
}
function chip(e,d) {
  const label=(e.google?'G · ':'')+titleOf(e)
  const time=e.allday?'':e.start.slice(0,10)===d?e.start.slice(11):'継続'
  const who=org&&e.kind!=='company'?esc(member(e.assignee||e.uid)?.name)+'　':''
  return btn('detail',`<span>${time?'<time>'+time+'</time>':''}${who}${label}</span>`,
    'chip '+e.color,e.id,time+' '+(e.title||''))
}
function monthView() {
  const begin=gridStart(day)
  const count=Math.ceil((+dateOf(shift(first(day),1)) - dateOf(begin))/604800000)*7
  return `<div class="month rows${count/7}"><div class="weekday">${days.map((d,i)=>`<span class="dow${i}">${d}</span>`).join('')}</div>
    <div class="days">${dates(begin,count).map(d=>{
      const events=onDay(d), note=S.notes[d]
      return `<div class="cell dow${dow(d)} ${first(d)!==first(day)?'faint':''} ${d===today()?'current':''}" data-act="day" data-v="${d}">
        <div class="number">${btn('day',+d.slice(8),d===today()?'today':'',d,pretty(d,true))}${note?icon('memo',14):''}</div>
        <div class="chips">${events.slice(0,3).map(e=>chip(e,d)).join('')}${events.length>3?btn('day','ほか '+(events.length-3)+' 件','more',d):''}</div>
        <span class="dots">${events.slice(0,3).map(e=>`<i class="${e.color}"></i>`).join('')}${events.length>3?'+':''}</span>
      </div>`
    }).join('')}</div></div>`
}
function row(e,d){
  const label=org&&e.kind!=='company'?member(e.assignee||e.uid)?.name:orgName(e.org)||types[e.kind]
  return btn('detail',`<i class="${e.color}"></i><time>${timeText(e,d)}</time><span><b>${titleOf(e)}</b><small>${esc([label,e.location].filter(Boolean).join('　'))}</small></span>${icon('right',15)}`,'event-row',e.id)
}
function dayRecord(d,week=false){
  const events=onDay(d)
  const note=S.notes[d]?.text
  if(!week&&!events.length&&(!note||query||category))return ''
  return `<section class="record">${btn('day',pretty(d)+(d===today()?badge('今日','hot'):'')+icon('plus'),'record-date dow'+dow(d),d)}
    <div>${events.map(e=>row(e,d)).join('')}${!events.length&&week?btn('day','予定なし','nothing',d):''}
    ${note&&!query&&!category?btn('day',icon('memo',15)+esc(note),'note',d):''}</div></section>`
}
function weekView(){
  const from=add(day,-dow(day))
  return `<div class="agenda">${dates(from,7).map(d=>dayRecord(d,true)).join('')}</div>`
}
function agenda(){
  const content=dates(first(day),31).filter(d=>first(d)===first(day)).map(d=>dayRecord(d)).join('')
  return content?`<div class="agenda">${content}</div>`:empty('cal','今月の該当する予定はありません',btn('new','予定を追加','outline'))
}

function minute(t){
  return t==='24:00'?1440:+t.slice(0,2)*60 + +t.slice(3)
}
function affected(e,id){
  return e.kind==='company'||(e.assignee||e.uid)===id
}
function timeline(){
  return `<div class="toolbar">${dateHeading(true)}${btn('day','この日の予定','outline',day)}</div>
    <div class="planning">${btn('findTime',icon('cal')+'日程調整','primary')}${btn('hours','勤務時間','outline')}${manager()?btn('findPerson','担当者を探す','outline'):''}</div>
    <div class="filters">
      <div class="range">${input('開始','start','time',start)}<span>–</span>${input('終了','end','time',end)}</div>
      <label>空き状況<select name="filter">${options({all:'全員',free:'予定なし',busy:'予定あり',unknown:'未確認',off:'勤務外'},filter)}</select></label>
      ${input('メンバー','who','search',personQuery,'placeholder="名前・役職で検索" maxlength="40"',false)}
      ${btn('clearTime','リセット','link')}</div><div id="lanes" aria-live="polite"></div>
      <div class="hint">${icon('lock',14)} 個人予定と Google 予定は「予定あり」の時間だけを表示します。未確認のメンバーは空き時間に含めません。</div>`
}
function lanes() {
  if(!start||!end||end<=start)return empty('clock','開始時刻より後の終了時刻を選んでください。')
  if(!slotCache||slotCache.key!==slotKey())return '<p class="hint">空き時間を確認中です…</p>'
  const events=onDay(day,true).filter(e=>e.busy)
  const list=S.members.filter(m=>(m.name+' '+m.position).toLowerCase().includes(personQuery.toLowerCase()))
  const a=day+'T'+start
  const rows=list.map(m=>{
    const privateItems=(slotCache.blocks[m.id]||[]).map(e=>({...e,title:'予定あり',color:'slate'}))
    const items=[...events.filter(e=>affected(e,m.id)),...privateItems].sort((a,b)=>a.start.localeCompare(b.start))
    const busy=items.some(e=>overlaps(e,a,day+'T'+end))
    const status=busy?'busy':slotCache.unknown.has(m.id)||!Object.hasOwn(slotCache.blocks,m.id)?'unknown':working(slotCache.shifts[m.id],a,day+'T'+end)?'free':'off'
    return {m,items,status}
  })
  const filtered=rows.filter(r=>filter==='all'||r.status===filter)
  const percent=v=>v/14.4
  const bars=filtered.map(({m,items,status})=>{
    const layers=[]
    const blocks=items.map(e=>{
      const l=e.start<a.slice(0,10)+'T00:00'?0:minute(e.start.slice(11))
      const r=e.end.slice(0,10)>day?1440:minute(e.end.slice(11))
      let layer=layers.findIndex(until=>until<=l)
      if(layer<0)layer=layers.length
      layers[layer]=r
      const style=`left:${percent(l)}%;width:${percent(r-l)}%;top:${layer*32+12}px`
      if(!e.id)return `<div class="block slate private-block" style="${style}" title="${esc(timeText(e,day))} 予定あり">予定あり</div>`
      return `<button type="button" data-act="detail" data-v="${esc(e.id)}" class="block ${e.color||'slate'}" style="${style}" title="${esc(timeText(e,day))} ${titleOf(e)}">${titleOf(e)}</button>`
    }).join('')
    return `<div class="lane"><div class="lane-label">${profile(m)}${status==='free'&&manager()?btn('assign','依頼','small outline',m.id):badge({free:'空き',busy:'予定あり',unknown:'未確認',off:'勤務外'}[status],status==='free'?'green':'')}</div>
      <div class="track" style="min-height:${Math.max(60,layers.length*32+20)}px">
        <div class="window" style="left:${percent(minute(start))}%;width:${percent(minute(end)-minute(start))}%"></div>${blocks}
      </div></div>`
  }).join('')
  return `<div class="summary">${start} – ${end} に勤務中で空き <b>${rows.filter(r=>r.status==='free').length}人</b> ／ ${rows.length}人　／ 未確認 ${rows.filter(r=>r.status==='unknown').length}人<span>${filtered.length}人を表示</span></div>
    <div class="lane-wrap"><div class="lane"><div class="lane-label">メンバー</div><div class="scale">${Array.from({length:24},(_,i)=>'<span>'+pad(i)+':00</span>').join('')}</div></div>${bars}</div>
    ${!bars?empty('users','条件に合うメンバーがいません'):''}`
}
function head(title,side=''){
  return `<div class="toolbar"><h1>${title}</h1>${side}</div>`
}
function jobList(){
  const jobs=S.jobs.filter(j=>org?j.org===org:j.assignee===S.me.id)
  return head('仕事の依頼',manager()?btn('rotation',icon('cal')+'定期業務の割り振り','primary'):'')+
    (manager()?'<div class="planning">'+btn('findPerson','担当者を探す','outline')+btn('tab','空き時間から依頼','outline','time')+'</div>':'')+
    `<p class="sub">${org?'この組織の':'自分宛ての'}依頼を終了時刻まで表示します。本人が承諾すると予定に入ります。</p>`+
    (jobs.length?`<div class="cards">${jobs.map(j=>`<article>
      <header>${badge(stateText[j.state],j.state==='accepted'?'green':j.state==='pending'?'hot':'')}<small>${esc(orgName(j.org))}</small></header>
      <h3>${esc(j.title)}</h3><p>${fmt(j.start)} 〜 ${fmt(j.end)}</p>
      <small>担当　${esc(member(j.assignee)?.name||'元メンバー')}</small>
      <div class="actions">${btn('detail',j.state==='pending'&&j.assignee===S.me.id?'内容を確認して回答':'詳細を見る','outline',j.id)}</div>
      </article>`).join('')}</div>`:empty('job','該当する依頼はありません'))
}
function pollView(){
  const sorted=[...S.polls].sort((a,b)=>a.closed-b.closed)
  return head('投票',btn('newPoll',icon('plus')+'投票を作成','primary'))+
    (sorted.length?`<div class="cards">${sorted.map(p=>`<article>
      <header>${badge(pollTypes[p.kind])}${badge(p.closed?'締切済み':p.mine.length?'回答済み':'受付中',p.closed?'':p.mine.length?'green':'hot')}</header>
      <h3>${esc(p.title)}</h3><small>回答期限　${fmt(p.deadline)}</small><p>${p.total} / ${S.members.length} 人が回答</p>
      <div class="progress"><i style="width:${100*p.total/S.members.length}%"></i></div>
      <div class="actions">${btn('poll',p.closed?'結果を見る':p.mine.length?'回答を変更・結果を見る':'投票する','outline',p.id)}</div>
      </article>`).join('')}</div>`:empty('poll','投票はまだありません','<p>日程調整、担当者募集、アンケートを作成できます。</p>'))
}
function teamView(){
  const own=S.permissions.owner
  return head('メンバー',manager()?btn('invite',icon('plus')+'招待する','primary'):'')+
    `<div class="toolbar teamname"><h2>${esc(active().name)}　${S.members.length}人</h2>
    ${own?btn('orgSettings','組織設定','outline'):btn('leave','組織を退出','ghost')}</div>
    <div class="planning">${btn('capacity','週間の業務量','outline')}${btn('skillEdit','自分のスキル','outline')}</div>
    <div class="roster">${S.members.map(m=>`<div class="person">${profile(m,m.position+'　'+m.id)}${badge(roles[m.role])}
      ${m.id!==S.me.id&&m.manageable?btn('member','管理','outline small',m.id):''}</div>`).join('')}</div>
    ${manager()?btn('admin','組織の管理・履歴','outline')+pendingList():''}
    `
}
function pendingList(){
  return `<h3 class="gap">参加申請・招待中</h3>${S.pending.map(i=>`<div class="person"><span class="byline">
    <b>${esc(i.request?i.name+' ／ '+i.target:i.target||'参加リンク　'+i.id.slice(-6))}</b>
    <small>期限　${stamp(i.expires)}</small></span>
    ${i.request?btn('approve','承認','primary small',i.id):''}${btn('revoke',i.request?'却下':'取消','outline small',i.id)}</div>`).join('')||'<p class="sub">申請・招待はありません。</p>'}`
}
function showDay(d) {
  const note=S.notes[d]
  const list=onDay(d).map(e=>row(e,d)).join('')
  if(org)return modal(pretty(d,true),`<div class="line">${btn('new',icon('plus')+'予定を追加','primary',d)}${btn('toTime',icon('clock')+'空き時間','outline',d)}</div>
    <div class="daily">${list||'<p class="sub">組織の予定はありません。</p>'}</div>`)
  modal(pretty(d,true),`<div class="line">${btn('new',icon('plus')+'予定を追加','primary',d)}</div>
    <div class="daily">${list||'<p class="sub">表示する予定はありません。</p>'}</div>
    <input type="hidden" name="day" value="${d}">
    <label>${icon('lock',15)} 自分だけのメモ<textarea name="text" placeholder="この日のメモを書く" rows="4" maxlength="2000">${esc(note?.text)}</textarea></label>
    <div class="actions">${note?btn('clearNote','メモを削除','ghost red',d):''}${save('メモを保存')}</div>`,'memo')
}
function details(id){
  const e=getEvent(id)
  if(!e)return toast('最新の情報に更新してください。')
  const task=e.kind==='assignment'
  const person=member(e.assignee||e.uid)
  const answer=e.canRespond
  const cancel=e.canCancel
  const date=e.allday?pretty(e.start,true)+(add(e.end,-1)!==e.start.slice(0,10)?' 〜 '+pretty(add(e.end,-1),true):'')+'　終日':fmt(e.start)+' 〜 '+fmt(e.end)
  modal('予定の詳細',`<div class="line">${badge(e.google?'Google':types[e.kind],e.color)}${task?badge(stateText[e.state]):''}${esc(orgName(e.org))}</div>
    <h2>${esc(e.title)}</h2>
    <p class="info">${icon('clock')}${date}</p>
    ${person?`<p class="info">${icon('user')}${task?'担当　':'登録　'}${esc(person.name)}</p>`:''}
    ${e.location?`<p class="info">${icon('pin')}${esc(e.location)}</p>`:''}
    <p class="pre">${esc(e.description)}</p>
    ${e.kind==='personal'?'<small>詳細は自分だけに表示されます。「予定あり」の時間帯だけ組織に反映されます。</small>':''}
    
    ${e.google&&!e.editable?'<p>同期の停止中、競合中、または読み取り専用の予定です。</p>':''}
    ${!e.busy?'<small>空き時間に含める予定です。</small>':''}
    ${answer?'<p class="sub">承諾すると組織に担当者と内容が共有され、予定に追加されます。</p>':''}
    <div class="actions">${cancel?btn('cancelJob','依頼を取り消す','ghost red',id):''}
      ${answer?btn('declineJob','辞退','outline',id)+btn('acceptJob','承諾する','primary',id):''}
      ${e.editable?btn('remove','削除','ghost red',id)+btn('edit',icon('edit')+'編集','primary',id):''}
    </div>`)
}
function editEvent(d,old,assignee=''){
  let h=d===today()?Math.min(22,+japanNow().slice(11,13)+1):9
  const kind=old?.kind||(assignee?'assignment':org?'company':'personal')
  const a=old?.start||d+'T'+(assignee?start:pad(h)+':00')
  const b=old?.end||d+'T'+(assignee?end:pad(h+1)+':00')
  const whole=!!old?.allday
  eventDraft={old,kind,assignee,org:old?.org||org,requestId:randomId()}
  modal(old?'予定を編集':assignee?'仕事を依頼':'予定を作成',`
    ${assignee?`<div class="person">${profile(member(assignee))}${badge('承諾後に確定')}</div>`:
      `<small>${esc(orgName(old?.org||org)||'マイカレンダー')} ／ ${types[kind]}</small>`}
    ${input(assignee?'仕事内容':'タイトル','title','text',old?.title,'maxlength="100" placeholder="タイトルを入力" autofocus')}
    ${box('allday','終日',whole)}
    <div class="date-pair">${input('開始日','day','date',a.slice(0,10))}${input('開始時刻','start','time',a.slice(11))}</div>
    <div class="date-pair">${input('終了日','last','date',whole?add(b,-1):b.slice(0,10))}${input('終了時刻','end','time',b.slice(11))}</div>
    ${!old&&!assignee?`<div class="date-pair"><label>繰り返し<select name="repeat">${options({none:'繰り返さない',daily:'毎日',weekly:'毎週',monthly:'毎月',yearly:'毎年'},'none')}</select></label>${input('回数','count','number',4,'min="2" max="52"')}</div><small class="repeat-note" hidden>各回を独立した予定として作ります。月末に日付がない場合は末日に登録します。</small>`:''}
    ${input('場所（任意）','location','text',old?.location,'maxlength="160" placeholder="会議室・訪問先など"',false)}
    <label>詳細（任意）<textarea name="description" rows="2" maxlength="2000">${esc(old?.description)}</textarea></label>
    <fieldset class="color-list"><legend>色</legend>${Object.entries(colors).map(([c,name])=>`<label class="swatch ${c}" title="${name}"><input type="radio" value="${c}" name="color" aria-label="${name}" ${(old?.color||(assignee?'orange':org?'teal':'blue'))===c?'checked':''}>${icon('check',16)}</label>`).join('')}</fieldset>
    <div id="personal-options"><small>組織には「予定あり」の時間帯だけ共有します。${old?.google||(!old&&S.sync?.enabled&&S.sync.target)?' この予定は Google にも反映されます。':''}</small></div>
    <div id="org-options"><small>${assignee?'承諾後、組織内に内容と担当者を表示します。':'この組織のメンバー全員に詳細が表示されます。'}</small></div>
    ${assignee?'':box('busy','<span id="busy-label"></span>',old?!!old.busy:true)}
    <div class="actions">${btn('close','キャンセル','ghost')}${save(assignee?'依頼を送る':old?'変更を保存':'作成する')}</div>`,'event')
  eventOptions()
}
function eventOptions(){
  const f=$('#event').elements
  const k=f.kind?.value||eventDraft.kind
  for(const t of [f.start,f.end]){t.closest('.chrono').hidden=t.disabled=f.allday.checked}
  $('#personal-options').hidden=k!=='personal'
  $('#org-options').hidden=k==='personal'
  if(f.busy)$('#busy-label').textContent=k==='company'?'全員を「予定あり」にする':'組織の空き時間に予定ありとして反映する'
  if(f.repeat){
    f.count.closest('label').hidden=f.count.disabled=f.repeat.value==='none'
    $('.repeat-note').hidden=f.repeat.value==='none'
  }
}

function pollEditor() {
  const tomorrow=add(today(),1)+'T17:00'
  modal('投票を作成',`<label>種類<select name="kind">${options(pollTypes,'event')}</select></label>
    ${input('タイトル','title','text','','maxlength="100" autofocus')}
    <label>説明（任意）<textarea name="description" rows="2" maxlength="1000"></textarea></label>
    ${input('回答期限','deadline','datetime-local',tomorrow)}
    <div id="choices"></div>
    ${btn('addOption',icon('plus')+'選択肢を追加','outline')}
    ${box('multiple','複数回答を許可',true)}
    <small id="poll-hint"></small><div class="actions">${save('投票を開始')}</div>`,'pollCreate')
  resetOptions()
}
function resetOptions() {
  const k=$('#pollCreate').elements.kind.value
  $('#choices').innerHTML=''
  for(let i=0;i<(k==='job'?3:2);i++)newOption(k==='job'?['対応できます','時間次第で可能','対応できません'][i]:'')
  $('#pollCreate').elements.multiple.checked=k==='event'
  $('#poll-hint').textContent='すべて記名式です。選択肢ごとに回答者名が組織内に表示されます。'
}
function newOption(value='') {
  const count=$('#choices').childElementCount
  if(count>=20)return toast('20件まで登録できます。')
  const date=$('#pollCreate').elements.kind.value==='event'
  $('#choices').insertAdjacentHTML('beforeend',`<div class="line">${input(date?'候補日時':'選択肢','option',date?'datetime-local':'text',value,'maxlength="100"')}${ib('removeOption','x','選択肢を削除')}</div>`)
}
function pollDetail(id){
  const p=S.polls.find(x=>x.id===id)
  const lines=p.options.map((opt,i)=>{
    const name=esc(p.kind==='event'?fmt(opt):opt)
    const people=p.voters?.[i].map(member).filter(Boolean).map(m=>m.name).join('、')
    return `<div class="option"><div class="line">${p.closed?'<b>'+name+'</b>':box('choices',name,p.mine.includes(i),i,p.multiple?'checkbox':'radio')}<b>${p.counts[i]}票</b></div>
      <div class="progress"><i style="width:${100*p.counts[i]/(p.total||1)}%"></i></div>
      ${people?'<small>'+esc(people)+'</small>':''}</div>`
  }).join('')
  modal(pollTypes[p.kind],`<h2>${esc(p.title)}</h2><small>${p.closed?'締切済み':'回答期限　'+fmt(p.deadline)}　${p.multiple?'複数回答':'単一回答'}</small>
    <p class="pre">${esc(p.description)}</p>
    <small>${p.voters?'回答者の名前がメンバーに表示されます。':'他のメンバーには集計数だけが表示されます。'} 回答 ${p.total}人</small>
    <input type="hidden" name="id" value="${p.id}">${lines}
    <div class="actions">${p.canClose&&!p.closed?btn('closePoll','締め切る','ghost red',id):''}
      ${!p.closed?save(p.mine.length?'回答を変更':'投票する'):''}</div>`,'vote')
}
const noticeNames={role:'権限・組織設定の変更',company:'組織予定の登録・変更',poll:'新しい投票',job:'依頼・回答・取り消し',invite:'組織への招待'}
async function inbox() {
  const notes=await api('notices',{org})
  const pending=S.jobs.filter(j=>j.assignee===S.me.id&&j.state==='pending')
  const requests=(S.pending||[]).filter(r=>r.request)
  modal('通知',`<div class="planning">${btn('pushSettings','通知の設定','outline')}</div>
    ${S.sync?.issue?btn('syncSettings',esc(S.sync.issue),'outline'):''}
    <h3>最近の更新</h3><small>自分宛てと、表示中の組織の共有情報</small>
    ${notes.map(x=>`<p class="plan-card">${esc(noticeNames[x.kind])}　${esc(orgName(x.org))}<small>${fmt(x.time)}</small></p>`).join('')||'<p>新しい更新はありません。</p>'}
    ${S.polls.filter(p=>!p.closed&&!p.mine.length).map(p=>btn('poll','未回答　'+esc(p.title)+' ／ '+fmt(p.deadline),'note',p.id)).join('')}
    <h3>まもなく開始</h3>
    ${S.reminders.map(e=>btn('reminder',icon('clock')+fmt(e.start)+'　'+esc(e.title),'note',e.start.slice(0,10))).join('')||'<p class="sub">15分以内に始まる予定はありません。</p>'}
    <h3>組織への招待</h3>${S.invites.map(i=>`<article><b>${esc(i.name)}</b>
    ${i.pending?badge('承認待ち')+btn('withdraw','申請を取り下げる','ghost',i.id):`<small>参加すると組織内の予定を共有します。個人予定の詳細は掲載されませんが、予定ありの時間帯は共有します。</small>
      <div class="actions">${btn('declineInvite','辞退','ghost',i.id)}${btn('acceptInvite','参加する','primary',i.id)}</div>`}</article>`).join('')||'<p class="sub">招待はありません。</p>'}
    <h3>未回答の依頼</h3>${pending.map(j=>row(j,j.start.slice(0,10))).join('')||'<p class="sub">未回答の依頼はありません。</p>'}
    ${requests.length?btn('tab','参加申請を確認（'+requests.length+'件）','outline','team'):''}`)
}
const syncURL=typeof YOTELIQ_SYNC_URL==='string'?YOTELIQ_SYNC_URL:''
function syncLink(label){
 return syncURL?`<a class="sync-link" href="${esc(syncURL)}" target="_blank" rel="noopener noreferrer">${icon('link',16)}${esc(label)}</a>`:'<p>管理者による接続先の設定が必要です。</p>'
}
function googleSettings(){
 const x=S.sync,enabled=x?.enabled
 const state=enabled?(x.issue||(!x.checked||Date.now()-x.checked>25*60000?'同期を確認してください':'連携中')):x?'停止中':'未接続'
 const target=x?.selected.find(c=>c.id===x.target)
 modal('Google カレンダー',`<div class="line">${badge(state,enabled&&!x.issue?'green':'')}${x?.checked>0?'最終反映 '+stamp(x.checked/1000):''}</div>
 <p>過去30日から1年先まで。Google の予定と、同期開始後に作った個人予定を同期します。組織の予定・仕事・個人メモは送信しません。</p>
 ${enabled?`<p>同期先　${esc(x.selected.map(c=>c.name).join('、')||'選択待ち')}<br>新規予定の書き込み先　${esc(target?.name||'未選択')}<br>未反映　${x.pending}件</p>
 ${syncLink('カレンダー選択・今すぐ同期')}
 <p class="sub">別のタブで同期した後、この画面の「更新」を押してください。</p>
 ${x.conflicts.map(c=>btn('syncConflict',icon('edit')+esc(c.local.title||'削除した予定')+' の競合を確認','outline sync-conflict',c.id)).join('')}
 <div class="actions">${btn('stopSync','連携解除','ghost red')}${btn('syncRefresh','更新','outline')}</div>`:
 `<p class="sub">同じ会社メールで接続します。確認番号は本人の画面でだけ使用してください。</p>
 ${syncURL?btn('syncPair','接続コードを発行','primary'):syncLink('接続')}`}`)
}
function showSyncConflict(id){
 const c=S.sync.conflicts.find(c=>c.id===id)
 if(!c)return toast('更新後にご確認ください。')
 const show=(x,k)=>x.deleted?'削除':k==='deletion'?esc([x.title,x.start,x.end,x.location,x.description].join(' ／ ')):displayChange(x,k)
 modal('変更内容を選択',`<p>選んだ内容を次回の同期で反映します。削除を選ぶと両方から消えます。</p>
 <input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="rev" value="${c.rev}">
 ${c.conflicts.map(k=>`<fieldset><legend>${esc(groupLabels[k]||'予定全体')}</legend>
 ${[['google','Google',c.remote],['yoteliq','Yoteliq',c.local]].filter(([value])=>!c.googleOnly||value==='google').map(([value,label,x])=>`<label class="version"><input required type="radio" name="${esc(k)}" value="${value}"><span><b>${label}</b><span class="pre">${show(x,k)}</span></span></label>`).join('')}</fieldset>`).join('')}
 <div class="actions">${save('選択を確定')}</div>`,'syncResolve')
}
function account(){

  modal('アカウント設定',`<small>Yoteliq v9</small><div class="idbox">個人ID <b>${S.me.id}</b>${ib('copy','copy','個人IDをコピー',S.me.id)}</div>
    <form id="profile">${input('名前','name','text',S.me.name,'maxlength="40"')}${input('役職','position','text',S.me.position,'maxlength="40"')}
    <div class="actions">${btn('password','パスワード変更','ghost')}${save('保存')}</div></form>

    <hr>${btn('syncSettings',icon('cal')+'Google カレンダー '+badge(S.sync?.conflicts.length?S.sync.conflicts.length+' 件の競合':S.sync?.enabled?'連携中':'連携する')+icon('right'),'sync-option')}
    ${canGoogle?'<hr><p>Google ログインの変更にはパスワードでログインしてください。カレンダー同期の設定は別です。</p><div class="planning">'+btn('googleLink','Google ログインを有効化','outline')+btn('googleUnlink','解除','ghost')+'</div>':''}
    <hr>${btn('pushSettings',icon('bell')+'通知・ホーム画面','outline')}<hr>${btn('logout',icon('exit')+'ログアウト','ghost red')}`)
}
function join(link=''){
  modal('招待リンクで参加',`<p class="sub">管理者の承認後に参加します。参加すると組織内の予定と個人予定の空き状況を共有します。送信元をご確認ください。</p>
    ${input('参加リンク','url','url',link,'placeholder="受け取ったリンクを貼り付け"')}
    <div class="actions">${save('参加先を確認')}</div>`,'join')
}
function welcome(id){
  modal('アカウントを作成しました',`<p>招待に使用する個人IDです。ログインにはメールアドレスを使います。</p>
   <div class="idbox"><b>${id}</b>${btn('copy',icon('copy')+'コピー','outline small',id)}</div>
   <div class="actions">${btn('begin',joinToken?'参加申請へ':'カレンダーを開く','primary')}</div>`)
}
function readFragment(){
  if(joinToken){sessionStorage.removeItem('yqJoin');join(location.origin+'/#join='+joinToken);joinToken=''}

}
function switchSpace(id) {
  org=id;tab='calendar';view='month';mini=day
  query=category=personQuery='';filter='all';slotCache=null;slotRequest++
}
function setDay(d) {day=mini=d<'1901-01-01'?'1901-01-01':d>'2199-12-31'?'2199-12-31':d}
function randomId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
}

const groupLabels={title:'タイトル',range:'日時',location:'場所',description:'詳細',color:'色',busy:'空き状況',text:'メモ'}
let resolution
function displayChange(item,key){
  const raw=key==='range'?(item.allday?item.start.slice(0,10)+' 〜 '+add(item.end,-1)+'（終日）':fmt(item.start)+' 〜 '+fmt(item.end)):
    key==='color'?colors[item.color]:key==='busy'?(item.busy?'予定あり':'空き'):item[key]
  return esc(raw||'（空欄）')
}
function compareChanges(result,draft,current,groups,path){
  const {conflicts,adopted,merged}=result
  resolution={draft,current,groups,path,merged,conflicts}
  const changeList=adopted.map(k=>`<p class="pre">${groupLabels[k]}　${displayChange(current,k)}</p>`).join('')
  review.innerHTML=`<header><h2 id="review-title">同じ項目が変更されています</h2></header>
    <form id="resolve" class="content">
      <p>入力内容は残っています。保存する内容を項目ごとに選んでください。</p>
      ${conflicts.map(k=>`<fieldset><legend>${groupLabels[k]}</legend>${[['current','保存済み',current],['mine','自分の入力',draft]].map(([value,label,obj])=>
        `<label class="version"><input type="radio" required name="${k}" value="${value}"><span><b>${label}</b><span class="pre">${displayChange(obj,k)}</span></span></label>`).join('')}</fieldset>`).join('')}
      ${changeList?`<details><summary>ほかの人の変更も反映します</summary>${changeList}</details>`:''}
      <div class="error" role="alert"></div>
      <div class="actions">${btn('backToEdit','入力に戻る','ghost')}${save('選択して保存')}</div></form>`
  if(!review.open)review.showModal()
  review.scrollTop=0
}
async function saveEdit(path,base,draft,attempt=0){
  const memo=path==='event/memo'
  const groups=memo?{text:['text']}:eventGroups
  try{
    await api(path,draft)
  }catch(e){
    if(e.status===404&&!memo&&sheet.open&&$('#event')){
      const actions=$('#event .actions')
      actions.innerHTML=btn('close','閉じる','ghost')+btn('asNew','別の予定として登録','outline')
      return error('この予定は削除されました。入力した内容は下に残っています。新たに登録する場合だけ「別の予定として登録」を選んでください。')
    }
    if(e.status!==409||!e.current)throw e
    const current=e.current
    const result=mergeEdit(base,draft,current,groups)
    if(result.conflicts.length)return compareChanges(result,draft,current,groups,path)
    if(attempt>=3)return error('更新が続いています。入力は残っています。少し待ってからもう一度保存してください。')
    return saveEdit(path,current,result.merged,attempt+1)
  }
  hide()
  if(!memo)setDay(draft.start.slice(0,10))
  const msg=memo?(draft.text?'メモを保存しました。':'メモを削除しました。'):
    attempt?'ほかの変更を反映して予定を保存しました。':'予定を保存しました。'
  await load()
  toast(msg)
}
function saveMemo(d,text){
  const base={text:S.notes[d]?.text||'',rev:S.noteRevs[d]||0}
  return saveEdit('event/memo',base,{day:d,text:text.trim(),rev:base.rev})
}
function chooseChanges(data) {
  const {merged,conflicts,current,groups,path}=resolution
  const selected={...merged}
  for(const k of conflicts){
    if(data.get(k)==='current')for(const field of groups[k]){
      selected[field]=['busy','allday'].includes(field)?!!current[field]:current[field]
    }
  }
  // Preserve the selected values in the editor as well, including on a network failure.
  review.close()
  if(path==='event/update'){
    editEvent(day,{...current,...selected})
    eventDraft.old=current
  }else{
    S.noteRevs[selected.day]=current.rev
    if(current.text)S.notes[selected.day]=current
    else delete S.notes[selected.day]
    showDay(selected.day)
    $('#memo textarea').value=selected.text
  }
  return saveEdit(path,current,selected)
}

async function submit(form){
  const data=new FormData(form)
  const p=Object.fromEntries(data)
  switch(form.getAttribute('id')){
    case 'linkGoogle':await api('google/link',p);hide();return toast('Google ログインを有効にしました。')
    case 'rotation':return previewRotation(p,data)
    case 'reviewRotation':return submitRotation(data)
    case 'skillEdit':return change('skill',{org,tags:p.tags,rev:+p.rev},'スキルを保存しました。')
    case 'hours':{
      const off=p.off.trim().split(/[、,\s]+/).filter(Boolean)
      if(!data.getAll('weekday').length||p.from>=p.until||off.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(+dateOf(d))||add(d,0)!==d))throw Error('勤務曜日、時間、休業日を確認してください。')
      return change('shift',{org,rev:+p.rev,from:p.from,until:p.until,days:data.getAll('weekday').join(''),off:[...new Set(off)].join(',')},'勤務時間を保存しました。')
    }
    case 'searchPlan':return searchPlan(p,data)
    case 'syncEnable':await change('sync/enable',p);return googleSettings()
    case 'syncResolve':return change('sync/resolve',{id:p.id,rev:Number(p.rev),choices:p},'次回の同期で反映します。')
    case 'resolve':return chooseChanges(data)
    case 'resetPassword':
      await api('reset',p);hide();return toast('登録済みのアドレスに再設定の案内を送信します。')
    case 'enroll':{
      const r=await api('enroll',p);await load();return welcome(r.id)
    }
    case 'register':
    case 'login': {
      if(form.id==='register'&&p.password!==p.confirm)return error('パスワードが一致しません。')
      const r=await api(form.id,p)
      if(r.verify){auth(false);return error('確認メールのリンクを開いてからログインしてください。')}
      if(!r.enrolled)return enroll()
      await load();readFragment();return
    }

    case 'pickDay':hide();setDay(p.date);return load()
    case 'orgCreate':
      return change('org/create',p,'組織を作成しました。',r=>switchSpace(r.org))
    case 'orgSettings':
      return change('org/settings',{...p,org,version:active().version},'組織名を更新しました。')
    case 'join': {
      const u=new URL(p.url)
      const raw=u.hash.match(/^#join=([A-Za-z0-9_-]{43})$/)?.[1]
      if(u.origin!==location.origin||!raw)return error('このサーバーの招待リンクを指定してください。')
      const target=await api('org/preview',{token:raw})
      return confirmAction('参加先を確認','「'+esc(target.name)+'」に参加を申請します。承認後に組織内の予定を共有します。','sendJoin',raw,'申請する')
    }
    case 'idInvite':
      return change('org/invite',{org,...p},'指定した個人IDに招待を送りました。')
    case 'search':
      query=p.query.trim();category=p.category;hide();render();return
    case 'memo':
      return saveMemo(p.day,p.text)
    case 'event':{
      const {old,kind,org:oid,assignee}=eventDraft
      const payload={...p,kind:p.kind||kind,org:oid,assignee,allday:!!p.allday,busy:!!p.busy,
        start:p.day+'T'+(p.allday?'00:00':p.start),end:p.allday?add(p.last,1)+'T00:00':p.last+'T'+p.end,
        count:+(p.count||1),id:old?.id,rev:old?.rev}
      for(const field of ['title','location','description'])payload[field]=payload[field].trim()
      if(old)return saveEdit('event/update',old,payload)
      payload.requestId=eventDraft.requestId
      return change('event/create',payload,
        r=>assignee?'依頼を送りました。承諾後に確定します。':r.count>1?r.count+'件の予定を作成しました。':'予定を保存しました。',
        ()=>{setDay(p.day);if(assignee)tab='jobs'})
    }
    case 'pollCreate':
      return change('poll/create',{...p,org,options:data.getAll('option'),multiple:!!p.multiple},'投票を開始しました。')
    case 'vote':
      return change('poll/vote',{id:p.id,version:S.polls.find(x=>x.id===p.id).version,choices:data.getAll('choices').map(Number)},'回答を保存しました。')
    case 'profile':
      return change('account/profile',{...p,version:S.me.version},'プロフィールを保存しました。')
    case 'password':
      if(p.password!==p.confirm)return error('新しいパスワードが一致しません。')
      return change('account/password',{old:p.old,password:p.password},'パスワードを変更しました。')
  }
}
async function action(a,v,el){
  switch(a){
    case 'hours':return hours()
    case 'findTime':case 'findPerson':return planEditor(a==='findPerson')
    case 'takeSlot':return takeSlot(+v)
    case 'slotPoll':pollEditor();$('#choices').innerHTML='';proposal.slots.slice(0,5).forEach(x=>newOption(x.start));return
    case 'backToEdit':review.close();return
    case 'wheels':return openWheels(el.closest('.chrono').querySelector('input'),roller)
    case 'asNew':
      eventDraft.old=null
      $('#event .error').textContent='入力した内容を新しい予定として登録します。内容を確認してから「作成する」を押してください。'
      $('#sheet-title').textContent='新しい予定を作成'
      $('#event .actions').innerHTML=btn('close','キャンセル','ghost')+save('作成する')
      return
    case 'googleLogin':await api('google/login');await load();return readFragment()
    case 'googleLink':return modal('Google ログインを有効にする',`<p>登録済みの本人の会社アカウントを選びます。確認のため Yoteliq のパスワードを入力してください。</p>${passwordInput('Yoteliq のパスワード','password',false)}${save('本人確認と Google 連携')}`,'linkGoogle')
    case 'googleUnlink':return confirmAction('Google ログインを解除','メールとパスワードでのログインは引き続き利用できます。','doGoogleUnlink','','解除')
    case 'doGoogleUnlink':await api('google/unlink');hide();return toast('Google ログインを解除しました。')
    case 'capacity':return capacityPanel(v||day)
    case 'skillEdit':{
      const x=(await api('capacity',{org})).skills[S.me.id]
      return modal('自分のスキル',`<p>本人とこの組織の管理者・所有者が閲覧できます。スペースやカンマで区切ってください。</p><input type="hidden" name="rev" value="${x.rev}">${input('スキル','tags','text',x.tags,'maxlength="400" placeholder="例　CAD、配線、接客"',false)}<div class="actions">${save('保存')}</div>`,'skillEdit')
    }
    case 'rotation':return editRotation()
    case 'redoRotation':return editRotation(rotaDraft)
    case 'admin':return adminPanel()
    case 'login':case 'register':return auth(a==='register')
    case 'reveal':{
      const inp=el.closest('form').elements[v]
      inp.type=inp.type==='password'?'text':'password';return
    }
    case 'logout':await api('logout',{});signout();return
    case 'begin':hide();readFragment();return
    case 'copy':{
      try{await navigator.clipboard.writeText(v);el.textContent='コピー済み';el.classList.remove('icon')}
      catch{modal('コピーする内容',`<input aria-label="コピーする内容" readonly value="${esc(v)}">`);sheet.querySelector('input').select()}
      return
    }
    case 'account':return account()
    case 'syncSettings':return googleSettings()
    case 'syncRefresh':await load();return googleSettings()
    case 'syncPair':{
     const {code}=await api('sync/pair')
     return modal('会社アカウントを接続',`<p>1. 接続コードをコピーしてください。有効時間は9分です。</p>
     <input aria-label="接続コード" readonly value="${esc(code)}">${btn('syncCopy','コピー','outline',code)}
     <p>2. 次のリンクを開き、コードを貼り付けて確認番号を発行してください。</p>${syncLink('会社の Google で接続')}
     <p>3. この画面で承認後、Google 側のタブでカレンダーを選び、同期を開始します。</p>
     <input type="hidden" name="code" value="${esc(code)}">${input('確認番号','pin','text','','maxlength="10" autocomplete="off"')}
     <div class="actions">${save('接続を承認')}</div>`,'syncEnable')
    }
    case 'syncCopy':try{await navigator.clipboard.writeText(v);el.textContent='コピー済み'}catch{sheet.querySelector('input[readonly]').select()}return
    case 'syncConflict':return showSyncConflict(v)
    case 'stopSync':return confirmAction('Google 連携を解除しますか？','同期権限を取り消します。取り込んだ予定は閲覧用に残ります。Google 側の予定は削除されません。','doStopSync','','解除する',true)
    case 'doStopSync':return change('sync/stop',{},'連携を解除しました。')
    case 'password':
      return modal('パスワード変更',passwordInput('現在のパスワード','old',false)+passwordInput('新しいパスワード')+
       '<small>8〜12文字推奨（最大128文字）。</small>'+passwordInput('新しいパスワード（確認）','confirm')+save('変更する'),'password')
    case 'resetPassword':return modal('パスワードを再設定',input('メールアドレス','email','email')+save('再設定メールを送る'),'resetPassword')

    case 'pushSettings':return modal('通知・ホーム画面',`<p>仕事の依頼・回答、組織予定、投票開始、個人ID招待をお知らせします。内容は通知画面には表示されません。</p><p>通知先は最後に登録した1端末です。ログアウト後も届きます。共有端末では利用せず、端末を替える前に解除してください。</p><div class="planning">${btn('enablePush','この端末で許可','primary')}${btn('disablePush','通知を解除','outline')}</div><h3>ホーム画面に追加</h3><p>iPhoneはSafariの共有メニューから「ホーム画面に追加」し、追加したアイコンで開いてください。PCやAndroidではブラウザーの「インストール」を選びます。</p>${installPrompt?btn('install','インストール','outline'):''}`)
    case 'install':if(installPrompt){await installPrompt.prompt();installPrompt=null}return
    case 'enablePush':
      if(!('Notification'in window)||!navigator.serviceWorker)throw Error('通知対応の環境で開いてください。')
      if(typeof YOTELIQ_VAPID==='undefined'||!YOTELIQ_VAPID)throw Error('管理者によるプッシュ通知の設定が必要です。')
      if(await Notification.requestPermission()!=='granted')throw Error('ブラウザーで通知を許可してください。')
      await api('push/on');hide();return toast('通知を登録しました。')
    case 'disablePush':await api('push/off');hide();return toast('通知を解除しました。')
    case 'inbox':return inbox()
    case 'reminder':hide();switchSpace('');setDay(v);await load();showDay(v);return
    case 'pickDay':return modal('日付に移動',input('日付','date','date',day,'min="1901-01-01" max="2199-12-31"')+save('移動する'),'pickDay')
    case 'close':hide();return
    case 'menu':$('.shell').classList.toggle('open');return
    case 'switch':switchSpace(v);break
    case 'tab':tab=v;hide();break
    case 'view':view=v;render();return
    case 'move':setDay(tab==='time'?add(day,+v):view==='week'?add(day,7*v):shift(day,+v));break
    case 'today':setDay(today());break
    case 'mini':mini=shift(mini,+v);$('.mini').outerHTML=miniCalendar();return
    case 'jump':setDay(v);if(tab!=='time')tab='calendar';break
    case 'day':return showDay(v)
    case 'clearNote':return confirmAction('メモを削除しますか？',pretty(v,true)+'の自分用メモを削除します。','deleteNote',v,'削除',true)
    case 'deleteNote':return saveMemo(v,'')
    case 'search':return modal('予定の絞り込み',input('キーワード','query','search',query,'placeholder="タイトル・場所・詳細など" autofocus',false)+
      `<label>種類<select name="category">${options({'':'すべて',company:'組織の予定',assignment:'担当の仕事',...(!org?{personal:'個人予定',google:'Google カレンダー'}:{})},category)}</select></label>
      <small>表示中の期間を検索します。</small><div class="actions">${btn('reset','解除','ghost')}${save('絞り込む')}</div>`,'search')
    case 'reset':query=category='';hide();render();return
    case 'toTime':hide();setDay(v);tab='time';break
    case 'clearTime':start='09:00';end='10:00';filter='all';personQuery='';render();return
    case 'assign':return editEvent(day,null,v)
    case 'new':return editEvent(v||day)
    case 'detail':return details(v)
    case 'edit':return editEvent(day,getEvent(v))
    case 'remove':return confirmAction('予定を削除しますか？',esc(getEvent(v).title)+(getEvent(v).google?' ／ Google 側からも削除します。':''),'delete',v,'削除する',true)
    case 'delete':{
      try{return await change('event/delete',{id:v,rev:getEvent(v).rev},'予定を削除しました。')}
      catch(e){
        if(e.status!==409&&e.status!==404)throw e
        hide();await load()
        return toast(e.status===404?'すでに削除されています。':'内容が変わったため削除を中止しました。最新の予定を確認してください。')
      }
    }
    case 'acceptJob':case 'declineJob':
      return change('event/respond',{id:v,rev:getEvent(v).rev,state:a==='acceptJob'?'accepted':'declined'},
                    a==='acceptJob'?'承諾して予定を確定しました。':'依頼を辞退しました。')
    case 'cancelJob':return confirmAction('依頼を取り消しますか？','確定済みの場合、予定表からも削除されます。','cancelNow',v,'依頼を取り消す',true)
    case 'cancelNow':return change('event/cancel',{id:v,rev:getEvent(v).rev},'依頼を取り消しました。')
    case 'createOrg':return modal('組織を作成',input('組織名','name','text','','maxlength="60" autofocus placeholder="会社名・部署名など"')+
      '<small>作成した人が所有者になります。参加者同士で空き状況を共有します。</small>'+save('組織を作成'),'orgCreate')
    case 'orgSettings':return modal('組織設定',input('組織名','name','text',active().name,'maxlength="60"')+save('変更を保存'),'orgSettings')
    case 'member':{
      const m=member(v)
      return modal('メンバー管理',`<div class="person">${profile(m)}${badge(roles[m.role])}</div>
        ${S.permissions.owner?btn('role',m.role==='member'?'管理者に任命':'管理者を解除','outline',v)+btn('transfer','所有権を移譲','ghost',v):''}
        ${btn('kick','組織から除名','ghost red',v)}`)
    }
    case 'role':return confirmAction('権限を変更しますか？',esc(member(v).name)+' さんの管理者権限を変更します。','setRole',v,'変更')
    case 'setRole':return change('org/role',{org,target:v,role:member(v).role==='member'?'admin':'member'},'権限を変更しました。')
    case 'transfer':return confirmAction('所有権を移譲しますか？',esc(member(v).name)+' さんが新しい所有者となり、あなたは管理者になります。','doTransfer',v,'移譲する',true)
    case 'doTransfer':return change('org/transfer',{org,target:v},'所有権を移譲しました。')
    case 'kick':case 'leave':return confirmAction(a==='kick'?'メンバーを除名しますか？':'組織を退出しますか？',
      esc(a==='kick'?member(v).name:active().name)+' ／ 退出後、組織の予定は見られません。過去の回答や依頼は保存され、再参加時に再表示されます。',a==='kick'?'removeMember':'leaveNow',v,a==='kick'?'除名':'退出',true)
    case 'removeMember':return change('org/remove',{org,target:v},'メンバーを除名しました。')
    case 'leaveNow':return change('org/leave',{org},'退出しました。',()=>switchSpace(''))
    case 'join':return join()
    case 'sendJoin':return change('org/join',{token:v},'参加を申請しました。管理者の承認をお待ちください。')
    case 'withdraw':return change('org/withdraw',{id:v},'申請を取り下げました。')
    case 'invite':
      return modal('メンバーを招待',`<form id="idInvite">${input('個人IDで招待','target','text','','placeholder="相手の個人IDを貼り付け" maxlength="128"')}
        <small>相手が招待を承諾すると参加します。登録済みの相手の個人IDを正確に入力してください。</small>${save('招待を送る')}</form>
        <hr><h3>リンクで招待</h3><p class="sub">最長48時間以内に1人が申請できます。管理者の承認後に参加します。</p>${btn('makeLink',icon('link')+'参加リンクを発行','outline')}`)
    case 'makeLink':{
      const r=await change('org/link',{org})
      const link=location.origin+'/#join='+r.token
      modal('参加リンク',`<p>社内の相手に個別に送ってください。再表示はできません。</p>
      <input aria-label="参加リンク" readonly value="${esc(link)}">${btn('copy',icon('copy')+'リンクをコピー','primary',link)}`);return
    }
    case 'approve':case 'revoke':return change('org/'+a,{org,id:v},a==='approve'?'参加を承認しました。':'申請・招待を取り消しました。')
    case 'acceptInvite':case 'declineInvite':
      return change(a==='acceptInvite'?'org/accept':'org/decline',{id:v},a==='acceptInvite'?'組織に参加しました。':'招待を辞退しました。',r=>{if(r.org)switchSpace(r.org)})
    case 'newPoll':return pollEditor()
    case 'poll':return pollDetail(v)
    case 'addOption':return newOption()
    case 'removeOption':if($('#choices').childElementCount>2)el.parentElement.remove();else toast('選択肢は2つ以上必要です。');return
    case 'closePoll':return confirmAction('投票を締め切りますか？','締め切ると回答を変更できません。','doClose',v,'締め切る')
    case 'doClose':return change('poll/close',{id:v},'投票を締め切りました。')
    case 'reload':break
    default:return
  }
  await load()
}
async function perform(fn){
  if(locked)return
  locked=true
  try{await fn()}catch(e){error(e instanceof TypeError?'操作に失敗しました。通信状態を確認してください。':e.message)}
  finally{locked=false}
}
sheet.addEventListener('cancel',e=>{
  if(locked)e.preventDefault()
  else {e.preventDefault();hide()}
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target
  perform(async()=>{
    form.inert=true
    try{await submit(form)}finally{form.inert=false}
  })
})
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]')
  if(el)perform(()=>action(el.dataset.act,el.dataset.v,el))
})
document.addEventListener('change',e=>{
  const t=e.target
  if(t.form?.id==='event'){
    const f=t.form.elements
    if(t.name==='day'&&f.last.value<f.day.value)f.last.value=f.day.value
    if(t.name==='start'&&f.day.value===f.last.value&&f.end.value<=f.start.value&&f.start.value){
      const h=+t.value.slice(0,2)+1
      f.end.value=pad(h%24)+t.value.slice(2)
      if(h===24)f.last.value=add(f.day.value,1)
    }
    eventOptions()
  }
  if(t.form?.id==='pollCreate'&&t.name==='kind')resetOptions()
  if(t.closest('.filters')&&t.name!=='who')refreshLanes(t.name==='start')
})
function slotKey(){return [org,day,start,end].join('/')}
function drawLanes(left){
  $('#lanes').innerHTML=lanes()
  if($('.lane-wrap'))$('.lane-wrap').scrollLeft=left??Math.max(0,(+start.slice(0,2)-1)*70)
}
async function requestSlots(left){
  const epoch=++slotRequest,key=slotKey(),snapshot=S
  const valid=()=>epoch===slotRequest&&snapshot===S&&tab==='time'&&key===slotKey()&&$('#lanes')
  slotCache=null
  drawLanes(left)
  if(!start||!end||end<=start)return
  try{
    const r=await api('availability?'+new URLSearchParams({org,start:day+'T'+start,end:day+'T'+end}))
    if(!valid())return
    slotCache={key,shifts:r.shifts,blocks:r.blocks,unknown:new Set(r.unknown)}
    drawLanes(left)
  }catch(e){
    if(valid())$('#lanes').innerHTML=`<p class="error">${esc(e.message)} ${btn('reload','再試行','link')}</p>`
  }
}
function refreshLanes(move){
  start=$('.filters [name=start]').value;end=$('.filters [name=end]').value
  filter=$('.filters select').value;personQuery=$('.filters [name=who]').value
  const left=move?undefined:$('.lane-wrap')?.scrollLeft
  if(slotCache?.key!==slotKey())return requestSlots(left)
  drawLanes(left)
}
document.addEventListener('input',e=>{if(e.target.name==='who')refreshLanes(false)})
for(const ev of ['keydown','pointerdown','input'])document.addEventListener(ev,()=>{lastAction=Date.now()})
setInterval(()=>{
  if(!S)return
  if(Date.now()-lastAction>3600000){api('logout',{}).catch(()=>{});signout();return}
  if(!document.hidden&&!locked&&!sheet.open&&!roller.open&&!$('.shell.open')&&!document.activeElement.matches('input,select,textarea'))
    load(true).catch(()=>{})
},300000)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
function enroll(){
 root.innerHTML=`<main class="gate"><section class="entrance">${brand}
 <div class="gate-form"><h1>プロフィールの登録</h1><p class="sub">この名前と役職は参加した組織のメンバーに表示されます。</p>
 <form id="enroll">${input('名前','name','text','','maxlength="40"')}${input('役職','position','text','','maxlength="40"')}
 <div class="error" role="alert"></div>${save('カレンダーを始める')}</form>${btn('logout','ログアウト','link')}</div></section>
 <section class="art"><h2>自分の予定とチームの予定を、一つの場所で。</h2></section></main>`
}
async function boot(){
 try{
   const r=await api('bootstrap')
   if(!r.enrolled)return enroll()
   await load();if(S)readFragment()
 }catch(e){auth(false);if(e.status!==401)error(e.message)}
}
let installPrompt,openInbox=new URLSearchParams(location.search).has('inbox')
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e})
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('/sw.js').catch(()=>{})
 navigator.serviceWorker.addEventListener('message',e=>{
  if(e.data==='yq-open')openInbox=true
  if(S&&!locked&&!sheet.open&&!roller.open&&!document.activeElement.matches('input,textarea,select'))load(true).catch(()=>{})
 })
}
boot()


async function hours(){
 const x=(await api('plan',{org})).shifts[S.me.id]||standard
 modal('勤務時間',`<p>この組織の空き時間検索に使用します。勤務曜日と休業日はメンバーにも反映されます。</p>
 <input type="hidden" name="rev" value="${x.rev}"><div class="plan-days">${days.map((d,i)=>box('weekday',d,x.days.includes(String(i)),i)).join('')}</div>
 <div class="date-pair">${input('始業','from','time',x.from)}${input('終業','until','time',x.until)}</div>
 ${input('休業日（任意・カンマ区切り）','off','text',x.off,'placeholder="2027-01-01,2027-01-04" maxlength="1200"',false)}
 <div class="actions">${save('保存する')}</div>`,'hours')
}
function planEditor(job){
 const from=day<today()?today():day
 modal(job?'担当者を探す':'日程調整',`<input type="hidden" name="mode" value="${job?'job':'team'}">
 <div class="date-pair">${input('開始日','from','date',from)}${input('終了日','to','date',add(from,6))}</div>
 <div class="date-pair">${input('開始時刻','begin','time','09:00')}${input('終了時刻','finish','time','18:00')}</div>
 ${input('必要時間（分）','duration','number',60,'min="5" max="720" step="5"')}
 <fieldset><legend>${job?'担当候補':'参加者'}</legend><div class="plan-list">${S.members.map(m=>box('person',esc(m.name),true,m.id)).join('')}</div></fieldset>
 ${job?input('必須スキル（すべて一致）','requiredSkills','text','','placeholder="例　CAD 配線"',false):box('all','全員が参加できる日時に絞る',true)}
 <small>勤務設定がない人は月〜金の9〜18時と仮定します。未確認は除外します。検索期間は最大31日です。</small>
 <div class="actions">${save('候補を検索')}</div>`,'searchPlan')
}
async function searchPlan(p,data){
 const job=p.mode==='job'
 const opts={...p,ids:data.getAll('person'),now:japanNow()}
 planData=await api(job?'capacity':'plan',{org})
 if(job)opts.ids=rank(planData,opts.ids,p.requiredSkills,p.from).map(r=>r.id)
 if(!opts.ids.length)throw Error('参加者を選択し、必須スキルの条件を確認してください。')
 const slots=findSlots(planData,opts)
 if(!slots.length)throw Error('該当する時間がありません。勤務時間や条件を見直してください。')
 if(job)for(const s of slots){
  s.ranked=rank(planData,s.free,p.requiredSkills,s.start)
  s.free=s.ranked.map(r=>r.id)
 }
 proposal={job,slots,opts}
 showPlan()
}
function showPlan(){
 const {slots,opts,job}=proposal
 modal('日時の候補',`<p>${slots.length}件中、参加可能人数の多い順に最大20件を表示します。開始は15分刻み、同じ顔ぶれの重なる枠はまとめています。</p>
 ${job?'<small>必須スキルを満たし、回答待ちを含む週の依頼時間が勤務枠に占める割合の低い順です。</small>':''}
 <div class="planning">${btn(job?'findPerson':'findTime','条件を変更','outline')}${!job&&slots.length>1?btn('slotPoll','上位候補で組織投票','primary'):''}</div>
 ${slots.slice(0,20).map((s,i)=>`<article class="plan-card"><strong>${pretty(s.start)}　${s.start.slice(11)} – ${s.end.slice(11)}</strong>
 <small>${s.free.length} / ${opts.ids.length}人　${s.free.map(id=>esc(member(id)?.name)).join('、')}</small>
 ${job?s.free.map((id,j)=>btn('takeSlot','依頼する ／ '+esc(member(id)?.name)+' ・ '+Math.round(s.ranked[j].ratio*100)+'%','outline',i*10000+s.free.indexOf(id))).join(''):btn('takeSlot','組織予定の下書き','outline',i)}</article>`).join('')}
 ${job?'':'<small>参加者の選択は検索用です。組織予定と投票は組織全体に公開されます。</small>'}`)
}
async function takeSlot(index){
 const {job,slots,opts}=proposal,s=slots[job?Math.floor(index/10000):index]
 const id=job?s.free[index%10000]:''
 const latest=await api('plan',{org})
 const check=findSlots(latest,{...opts,ids:id?[id]:s.free,from:s.start.slice(0,10),to:s.start.slice(0,10),begin:s.start.slice(11),finish:s.end.slice(11),all:true,now:japanNow()})
 if(!check.length)throw Error('空き状況が変わりました。もう一度検索してください。')
 editEvent(s.start.slice(0,10),null,id)
 const f=$('#event').elements
 f.start.value=s.start.slice(11);f.end.value=s.end.slice(11);f.last.value=s.end.slice(0,10)
 if(!job&&s.free.length!==S.members.length)f.busy.checked=false
}

async function adminPanel(){
 const {health,unknown,history}=await api('admin',{org})
 const name=id=>esc(member(id)?.name||'元メンバー・招待先')
 modal('組織の管理',`<div class="planning">${btn('invite','招待する','primary')}${S.permissions.owner?btn('orgSettings','組織設定','outline'):''}</div>
 <h3>空き状況　${S.members.length}人中 ${unknown.length}人が未確認</h3>
 <small>同期した時刻は時間帯データの最終反映です。エラーの詳細は本人だけが確認できます。</small>
 ${S.members.map(m=>`<div class="person">${profile(m,roles[m.role])}<small>${unknown.includes(m.id)?'要確認':health[m.id]?'同期 '+fmt(new Date(health[m.id]+32400000).toISOString().slice(0,16)):'手入力'}</small>${m.id!==S.me.id&&m.manageable?btn('member','管理','outline small',m.id):''}</div>`).join('')}
 <h3>利用状況</h3><p>メンバー ${S.members.length} / 100人　招待・申請 ${S.pending.length}件　投票 ${S.polls.length}件</p>
 <small>プロジェクト全体の無料枠は <a href="https://console.firebase.google.com/project/yoteliq/firestore/usage" target="_blank" rel="noopener noreferrer">Firebase の使用量</a> で確認できます。閲覧にはプロジェクト権限が必要です。</small>
 <h3>操作履歴</h3><small>新版で記録した組織の主な操作を最新60件まで表示。連続作成は先頭の1件を記録します。</small>
 ${history.map(h=>`<div class="plan-card"><small>${fmt(h.time)}　${name(h.actor)}</small>${esc(noticeNames[h.kind])}${h.target?' → '+name(h.target):''}</div>`).join('')||'<p>まだ履歴がありません。</p>'}`)
}

async function capacityPanel(d){
 const data=await api('capacity',{org})
 const first=monday(d),last=add(first,6)
 const h=n=>+(n/60).toFixed(1)
 modal('週間の業務量',`<div class="planning">${btn('capacity','前週','outline',add(first,-7))}<b>${pretty(first,true)} 〜 ${pretty(last)}</b>${btn('capacity','翌週','outline',add(first,7))}</div>
 <p>この組織で承諾済みの依頼時間 ／ 週の勤務枠です。重複は一度だけ計上します。個人予定と全体予定は集計に含めません。</p>
 ${Object.keys(data.skills).map(id=>{
   const w=workload(data,id,d)
   return `<article class="plan-card"><strong>${esc(member(id)?.name)}　${w.count}件</strong><span>${h(w.total)}時間 ／ ${h(w.capacity)}時間　${w.capacity?Math.round(100*w.total/w.capacity)+'%':'勤務枠なし'}</span><progress max="${w.capacity||1}" value="${w.total}"></progress><small>${esc(data.skills[id].tags||'スキル未登録')}${data.shifts[id]?'':'　勤務時間は標準設定'}</small></article>`
 }).join('')}${btn('skillEdit','自分のスキルを編集','outline')}`)
}

function editRotation(prev){
 const o=prev?.opts||{}
 modal('定期業務の割り振り',`${input('仕事内容','title','text',prev?.title,'maxlength="100" autofocus')}
 <div class="date-pair">${input('初回','first','date',o.first||(day>today()?day:add(today(),1)))}${input('回数','count','number',o.count||4,'min="2" max="6"')}</div>
 <label>間隔<select name="step">${options({1:'毎日',7:'毎週',14:'隔週',28:'4週ごと'},String(o.step||7))}</select></label>
 <div class="date-pair">${input('開始','begin','time',o.begin||'10:00')}${input('終了','finish','time',o.finish||'11:00')}</div>
 ${input('必須スキル（すべて一致）','skills','text',o.skills,'placeholder="例　配線 CAD" maxlength="400"',false)}
 <fieldset><legend>担当候補</legend><div class="plan-list">${S.members.map(m=>box('person',esc(m.name),!o.ids||o.ids.includes(m.id),m.id)).join('')}</div></fieldset>
 <small>1回につき1人を提案します。この段階では依頼は送信されません。</small>
 <div class="actions">${save('担当案を作成')}</div>`,'rotation')
}
async function previewRotation(p,data){
 const opts={first:p.first,begin:p.begin,finish:p.finish,count:+p.count,step:+p.step,ids:data.getAll('person'),skills:p.skills,now:japanNow()}
 if(!p.title.trim())throw Error('仕事内容を入力してください。')
 const current=await api('capacity',{org})
 const rows=rotations(current,opts)
 rotaDraft={org,title:p.title.trim(),opts,requestId:randomId()}
 modal('担当案の確認',`<h3>${esc(p.title)}</h3><p>空き時間と必須スキルに合う人から、今回の担当回数の偏りと各週の依頼割合が小さくなるように選びました。回答待ちの依頼も考慮します。</p>
 ${rows.map((r,i)=>`<div class="plan-card"><label>${pretty(r.start,true)}　${r.start.slice(11)} – ${r.end.slice(11)}
 <select name="slot${i}"><option value="">${r.choices.length?'この回は送らない':'候補なし・送信対象外'}</option>${r.choices.map(c=>`<option value="${esc(c.id)}" ${r.selected===c.id?'selected':''}>${esc(member(c.id)?.name)} ／ 週 ${Math.round(c.ratio*100)}%</option>`).join('')}</select></label></div>`).join('')}
 ${box('reviewed','選択した担当者に依頼します。本人の承諾後に確定します。')}
 <small>勤務未設定は平日9〜18時を使用します。送信後も、承諾前に「仕事の依頼」から個別に取り消せます。</small>
 <div class="actions">${btn('redoRotation','条件を変更','outline')}${save('まとめて依頼')}</div>`,'reviewRotation')
}
async function submitRotation(data){
 if(!data.has('reviewed'))throw Error('送信先を確認し、下の確認欄にチェックを入れてください。')
 if(!rotaDraft||rotaDraft.org!==org)throw Error('組織を選び直してください。')
 const items=Array.from({length:rotaDraft.opts.count},(_,index)=>({index,id:data.get('slot'+index)})).filter(x=>x.id)
 if(!items.length)throw Error('1人以上選んでください。')
 await change('rotation',{...rotaDraft,items},r=>r.count+'件の依頼を送りました。')
 rotaDraft=null
}
