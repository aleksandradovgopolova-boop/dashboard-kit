// Pure calculation regression: no DOM/browser and no elapsed-time assertions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const dashboard=read('js/dk-dashboard.js'),metrics=read('js/dk-metrics.js'),screen=read('js/dk-screen.js');
const pure=screen.match(/    function filteredRows\(view\) \{[\s\S]*?(?=    function format\()/g);
assert.equal(pure?.length,1,'Extract the actual private calculation/partition functions only');
const base=JSON.parse(read('examples/spec/plan-fact-source.json')),registry=JSON.parse(read('tools/fixtures/named-metrics/registry.json')),bindings=JSON.parse(read('examples/spec/plan-fact.json')).bindings;
const clone=x=>structuredClone(x),plain=x=>JSON.parse(JSON.stringify(x));
function setup(input=base,options={grain:{time:'day',dimensions:['region']},coverage:{expectedRows:input.rows.length}},counter=false){
 const c=vm.createContext({window:{__work:{calls:0,rows:0}},input:clone(input),definitions:clone(registry),options:clone(options),bindingDefinitions:clone(bindings)});
 const code=counter?dashboard.replace('function validate(input) {','function validate(input) { window.__work.calls++; window.__work.rows+=input.rows.length;'):dashboard;
 vm.runInContext(code,c);vm.runInContext(metrics,c);vm.runInContext('var data=window.dkDashboard.validate(input), registry=window.dkMetrics.validate(definitions,data), bindings=new Map(bindingDefinitions.map(b=>[b.id,b]));window.dkMetrics.select(data,registry,{},options);var query={filters:{},period:null,page:1,pageSize:100};'+pure[0],c);
 return c;
}
function expected(c,request){
 const view=c.window.dkDashboard.select(c.data,request),named=c.window.dkMetrics.select(c.data,c.registry,request,c.options),values={};
 for(const b of c.bindingDefinitions){
  if(b.kind==='named')values[b.id]=named.totals[b.field];
  else{const m=view.totals[b.field],code=c.options.coverage.expectedRows!==c.data.rows.length?'incomplete-source':m.partial?'partial-input':m.total===0?'empty':'ready';values[b.id]={value:code==='ready'?m.value:null,code,observed:m.observed,total:m.total,partial:m.partial}}
 }
 return plain({view,values});
}
function compare(c,filters={},period=null){
 c.query={filters,period,page:1,pageSize:100};const result=c.calculate(c.query),grouped=c.groupRows(result,r=>r.dimensions.region),names=[...new Set(c.filteredRows(result.view).map(r=>r.dimensions.region))];
 assert.deepEqual(plain({view:result.view,values:result.values}),expected(c,c.query));
 for(const name of names){const q={...c.query,filters:{...filters,region:[name]}},got=c.calculate(q,grouped?grouped.get(name):undefined);assert.deepEqual(plain({view:got.view,values:got.values}),expected(c,q),name)}
 if(grouped)grouped.clear();return result;
}
test('partitioned groups preserve exact values, coverage, query, series, pagination and source metadata',()=>{
 const c=setup();const r=compare(c);assert.equal(r.partitionable,true);assert.equal(r.values.execution.value,50);assert.equal(r.values['weighted-rate'].value,6.6);
 compare(c,{region:['Север']});compare(c,{channel:['Онлайн']});compare(c,{region:['Юг'],channel:['Отделение']});compare(c,{region:[]},{from:'2026-10-02',to:'2026-10-02'});compare(c);
});
test('null/zero/weighted overflow and source means remain exact per group',()=>{
 const mutations=[d=>d.rows[0].values.issued=null,d=>d.rows[0].values.plan=null,d=>d.rows[0].values.volume=null,d=>d.rows[0].values.rate=null,d=>d.rows[0].values.approved=null,d=>d.rows.forEach(r=>r.values.plan=0),d=>d.rows.forEach(r=>r.values.issued=0),d=>d.rows.forEach(r=>r.values.volume=0),d=>d.rows.forEach(r=>r.values.rate=0),d=>d.rows[0].values.rate=Number.MAX_VALUE,d=>d.rows.forEach((r,i)=>{r.values.issued=[.1,.2,.3,.7][i];r.values.plan=[.3,.6,.7,.9][i];r.values.rate=[1.1,2.2,3.3,4.4][i]})];
 for(const mutate of mutations){const d=clone(base);mutate(d);const c=setup(d);compare(c);compare(c,{channel:['Онлайн']});compare(c,{}, {from:'2026-10-02',to:'2026-10-02'})}
});
test('incomplete and globally ambiguous sources use original selection, even outside the damaged group',()=>{
 const incomplete=setup(base,{grain:{time:'day',dimensions:['region']},coverage:{expectedRows:5}});assert.equal(compare(incomplete).partitionable,false);compare(incomplete,{region:['Юг']});
 const missing=clone(base);missing.rows.pop();assert.equal(compare(setup(missing,{grain:{time:'day',dimensions:['region']},coverage:{expectedRows:4}})).partitionable,false);
 const duplicate=clone(base);duplicate.rows[1].date=duplicate.rows[0].date;const c=setup(duplicate);assert.equal(compare(c).partitionable,false);assert.equal(compare(c,{region:['Юг']}).values.execution.code,'ambiguous-grain');
 for(const grain of [{time:'month',dimensions:['region']},{time:'day',dimensions:[]}])assert.equal(compare(setup(base,{grain,coverage:{expectedRows:4}})).partitionable,false);
 const noGrain=setup(base,{coverage:{expectedRows:4}});assert.equal(compare(noGrain).partitionable,false);
});
test('eligibility is recalculated for every selection; no cached global verdict survives changed options',()=>{
 const c=setup();assert.equal(compare(c).partitionable,true);c.options.coverage.expectedRows=5;assert.equal(compare(c).partitionable,false);assert.equal(compare(c,{region:['Север']}).values.execution.code,'incomplete-source');c.options.coverage.expectedRows=4;assert.equal(compare(c).partitionable,true);c.options.grain.time='month';assert.equal(compare(c).partitionable,false);c.options.grain.time='day';assert.equal(compare(c).partitionable,true);
});
test('daily detail partitions preserve exact full-source results and missing dates',()=>{
 for(const mutate of [()=>{},d=>d.rows[0].values.issued=null,d=>d.rows[0].values.volume=0]){const d=clone(base);mutate(d);const c=setup(d);c.query={filters:{channel:['Онлайн']},period:null,page:1,pageSize:100};const q={...c.query,filters:{...c.query.filters,region:['Север']}},r=c.calculate(q),days=c.groupRows(r,row=>row.date);for(const day of new Set(c.filteredRows(r.view).map(row=>row.date))){const request={...q,period:{from:day,to:day}},got=c.calculate(request,days?days.get(day):undefined);assert.deepEqual(plain({view:got.view,values:got.values}),expected(c,request))}if(days)days.clear()}
});
test('empty datasets and invalid data/query boundaries remain unchanged',()=>{
 const empty=clone(base);empty.rows=[];const c=setup(empty);assert.equal(compare(c).values.execution.code,'empty');assert.throws(()=>c.calculate({filters:{unknown:['x']}}),e=>e.code==='INVALID_QUERY');
 const negative=clone(base);negative.rows[0].values.volume=-1;assert.throws(()=>setup(negative),e=>e.code==='INVALID_METRIC');
 const invalid=clone(base);invalid.rows[0].values.issued=Infinity;assert.throws(()=>setup(invalid),e=>e.code==='INVALID_DATA');
});
test('grouping uses the full filtered population, not the 100-row view page',()=>{
 const d=clone(base);d.period={from:'2026-10-01',to:'2026-10-12'};d.rows=Array.from({length:1000},(_,i)=>({id:'page-row-'+i,label:'Row '+i,date:'2026-10-'+String(Math.floor(i/89)+1).padStart(2,'0'),dimensions:{region:'Region '+String(i%89).padStart(4,'0'),channel:i%2?'Отделение':'Онлайн'},values:{...base.rows[0].values,issued:i%17+1,plan:i%17+11,volume:(i%11+1)*10,rate:i%7+4}}));const c=setup(d),r=c.calculate(c.query),parts=c.groupRows(r,row=>row.dimensions.channel);assert.equal(r.view.rows.length,100);assert.equal(r.view.rowCount,1000);assert.equal(parts.size,2);
 for(const[channel,rows]of parts){assert.equal(rows.length,500);const q={...c.query,filters:{channel:[channel]}},got=c.calculate(q,rows);assert.equal(got.view.rowCount,500);assert.equal(got.view.rows.length,100);assert.deepEqual(plain({view:got.view,values:got.values}),expected(c,q))}parts.clear();
});
test('1000 observations in 89/1000 groups keep validation row work linear within one selection',()=>{
 for(const groups of[89,1000]){const d=clone(base);d.period={from:'2026-10-01',to:'2026-10-12'};d.rows=Array.from({length:1000},(_,i)=>({id:'row-'+i,label:'Row '+i,date:'2026-10-'+String(Math.floor(i/groups)+1).padStart(2,'0'),dimensions:{region:'Region '+String(i%groups).padStart(4,'0'),channel:i%2?'Отделение':'Онлайн'},values:{issued:i%17+1,plan:i%17+11,volume:(i%11+1)*10,rate:i%7+4,applied:i%17+4,approved:i%17+1}}));const c=setup(d,undefined,true);const r=c.calculate(c.query),parts=c.groupRows(r,row=>row.dimensions.region);assert(parts);assert.equal(parts.size,groups);for(const[name,rows]of parts){const q={...c.query,filters:{region:[name]}},got=c.calculate(q,rows);assert.equal(got.values.execution.code,'ready');assert.equal(got.view.rowCount,rows.length)}assert.equal(c.window.__work.rows,10000);assert.equal(c.window.__work.calls,3*groups+7);parts.clear()}
});
