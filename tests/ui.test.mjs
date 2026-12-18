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
