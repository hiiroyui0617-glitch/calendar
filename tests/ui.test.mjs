import test from 'node:test'
import assert from 'node:assert/strict'
import {add, shift, gridStart, dow, pretty, dates, overlaps, esc, btn, timeText} from '../static/ui.js'

test('Leap days and month-end moves use civil dates',()=>{
  assert.equal(shift('2028-01-31',1),'2028-02-29')
  assert.equal(shift('2029-03-31',-1),'2029-02-28')
  assert.equal(add('2028-12-31',1),'2029-01-01')
  assert.equal(pretty('2026-12-19',true),'2026年12月19日（土）')
})
test('The month grid always begins Sunday and includes month end',()=>{
  for(let y=2000;y<=2100;y++)for(let m=1;m<=12;m++){
    const d=y+'-'+String(m).padStart(2,'0')+'-01'
    const start=gridStart(d)
    assert.equal(dow(start),0)
    assert.ok(dates(start,42).includes(add(shift(d,1),-1)))
  }
})
test('Time ranges do not conflict at a shared endpoint',()=>{
  const e={start:'2026-12-18T23:15',end:'2026-12-19T09:00'}
  assert.equal(overlaps(e,'2026-12-19T08:59','2026-12-19T10:00'),true)
  assert.equal(overlaps(e,'2026-12-19T09:00','2026-12-19T10:00'),false)
  assert.match(timeText(e,'2026-12-19'),/09:00/)
})
test('Text and control labels preserve punctuation as text',()=>{
  const label='A & B <test> "引用"'
  assert.equal(esc(label),'A &amp; B &lt;test&gt; &quot;引用&quot;')
  assert.equal(btn('day',esc(label),'',label,label).includes('<test>'),false)
})

import {mergeEdit,monthDays} from '../static/edit.js'
import {input} from '../static/ui.js'

const original={start:'2027-04-01T09:00',end:'2027-04-01T10:00',allday:0,title:'会議',color:'blue',
                description:'議題',location:'東京',busy:1,rev:1}
test('Independent edits keep both values and the latest revision',()=>{
  const draft={...original,location:'大阪',allday:false,busy:true}
  const current={...original,description:'共有事項',rev:2}
  const result=mergeEdit(original,draft,current)
  assert.deepEqual(result.conflicts,[])
  assert.deepEqual(result.adopted,['description'])
  assert.equal(result.merged.location,'大阪')
  assert.equal(result.merged.description,'共有事項')
  assert.equal(result.merged.rev,2)
})
test('Different values for one field need a choice, identical values do not',()=>{
  const draft={...original,title:'案A'}
  const current={...original,title:'案B',color:'teal',busy:0,rev:2}
  const result=mergeEdit(original,draft,current)
  assert.deepEqual(result.conflicts,['title'])
  assert.equal(result.merged.color,'teal')
  assert.equal(result.merged.busy,false)
  assert.deepEqual(mergeEdit(original,draft,{...current,title:'案A'}).conflicts,[])
})
test('Time, end and all-day values are an indivisible edit',()=>{
  const draft={...original,start:'2027-04-01T09:45'}
  const current={...original,end:'2027-04-01T09:30',rev:2}
  assert.deepEqual(mergeEdit(original,draft,current).conflicts,['range'])
  assert.deepEqual(mergeEdit(original,{...original,allday:true},current).conflicts,['range'])
})
test('Conflicting memo deletion retains the draft',()=>{
  const r=mergeEdit({text:'初版',rev:1},{text:'編集中',rev:1},{text:'',rev:2},{text:['text']})
  assert.deepEqual(r.conflicts,['text'])
  assert.equal(r.merged.text,'編集中')
})
test('Date, time and combined fields offer both direct and wheel selection',()=>{
  for(const type of ['date','time','datetime-local']){
    const control=input('開始','start',type)
    assert.ok(control.includes('type="'+type+'"'))
    assert.match(control,/data-act="wheels"/)
  }
  assert.doesNotMatch(input('名前','name'),/data-act="wheels"/)
  assert.equal(monthDays(2028,2),29)
  assert.equal(monthDays(2100,2),28)
  assert.equal(monthDays(2027,4),30)
})
