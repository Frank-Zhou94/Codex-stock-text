// The builder embeds this module, the exact solver and the seven local rules.
// This interactive page does not claim to run Knolo or verify receipts.
const $ = id => document.getElementById(id)
let zh = location.hash === '#zh', idx = 0, batch
const t = (en, cn) => zh ? cn : en
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;')
const set = (id, value) => { $(id).textContent = value }
const attr = (id, value) => { $(id).setAttribute('aria-label', value) }
const option = (value, current, caption) => '<option value="' + esc(value) + '"' +
  (value === current ? ' selected' : '') + '>' + esc(caption) + '</option>'
const num = n => String(n).padStart(2,'0')
const titles = [
  ['最后一卷 R10 给谁？','两台打印机都需要 R10。试试把最后一卷原装耗材先给 A，会发生什么。'],
  ['两种情况都有货，能直接配吗？','新旧两种卡槽需要不同配件。把卡扣一起发出去也无法解决安装要求的冲突。'],
  ['打印机上装了哪种托盘？','货架上的耗材只够纸质托盘使用。可以选一个答案试试。'],
  ['替代关系能连续推两次吗？','R30 能用于部分原配 R20 的设备，不能由此推断它能用于原配 R10 的设备。'],
  ['三台打印机，两套可用耗材','任意两台都能配齐，合在一起却缺货。找出怎样补一件就能解决问题。'],
  ['两个信息缺口，先问哪个？','A 看不到托盘标签，B 看不到序列号。只有一个答案会改变最终配货。'],
  ['把通用的那卷留下','A 的型号信息完整。B 需要一套对新旧卡槽都适用的组合。'],
  ['旧耗材能反向替代吗？','设备原配 R20。额外的卡扣无法让 R10 变成合规替代品。'],
  ['两个分配方案都可用','两台设备都能单独使用 R20。总成本相同时按工单编号和耗材代码排序。'],
  ['两处信息都影响可行性','A 需要原配 R10，B 需要原配 R20。只有较新序列号搭配纸质托盘才能配齐。'],
  ['两个薄膜托盘共用一块垫片','先找出最小缺货组合，再核对整批工单的补货示例。']
]
const captions = [
  ['Last roll','末卷分配'], ['Two kits','两套配法'], ['Tray label','托盘标签'],
  ['No chaining','连续替代'], ['Stock clash','三单冲突'], ['Ask once','只问一项'],
  ['Reserve','预留原配'], ['Reverse','反向替代'], ['Tie break','同分排序'],
  ['Two facts','两处未知'], ['One shim','共用垫片']
]
const names = {
  direct: ['Direct fit','原配规则'], serial:['Serial cutoff','序列号分界'],
  tray:['Tray type','托盘要求'], direction:['One-way rules','单向替代'],
  stock:['Shared stock','共享库存'], unknown:['Missing facts','信息缺失'],
  shortage:['Stock conflict','缺货证明']
}
const desc = {
  direct:'按打印机原配型号领用时无须加配件。每台打印机只能对应一张工单。',
  serial:'R10 可用 R20 替代。序列号 1000 至 2499 需要卡扣，2500 至 4999 必须单独使用 R20。',
  tray:'原配 R20 可换 R30。纸质托盘只需耗材本身，薄膜托盘另需一块垫片。',
  direction:'仅能从原配型号查一次替代表。禁止反向、连续推导、漏装或额外加装配件。',
  stock:'同一件库存只能用一次。先减少替代次数，再减少配件数，最后按工单编号和耗材代码排序。',
  unknown:'一份方案覆盖所有可能情况才可配货。所有情况都不行则暂停。其余情况问一个最能减少后续提问的问题。',
  shortage:'指出即使信息最有利也无法配齐的最小工单组。另给出保证整批配齐所需的最少补货件数。'
}
const ruleName = key => t(...names[key])
const statusName = key => zh ? ({PICK:'配货',HOLD:'缺货',ASK:'待确认',ERROR:'请检查'})[key] : key
function help() {
  set('lang',t('中文','English'))
  $('offline').innerHTML = '<span class="dot"></span>' + t('Offline demo · fictional data','离线演示 · 虚构数据')
  set('ticketTitle',t('Printer tickets','打印机工单'))
  set('add',t('＋ Add ticket','＋ 添加工单'))
  set('ticketHelp',t('A blank serial (1000–4999) or an unread tray stays unknown. Each ticket needs one complete kit.',
    '序列号范围为 1000 至 4999。留空代表未知。每张工单需要一套完整耗材。'))
  $('ticketLabel').innerHTML = [t('ID','单号'),t('Native roll','原配'),t('Serial','序列号'),t('Tray','托盘'),'']
    .map(s=>'<span>'+s+'</span>').join('')
  set('stockTitle',t('Available stock','可用库存'))
  set('reset',t('↺ Reset case','↺ 重置案例'))
  set('download',t('Save input JSON','保存输入 JSON'))
  set('rules',t('All 7 rules','全部 7 条规则'))
  set('traceTitle',t('What a receipt establishes','一份凭证能说明什么？'))
  set('traceText',t('A Knolo receipt links a search to the returned rule. This page computes the decision locally. Use the included CLI scripts to verify the records and reproduce the allocation.',
    'Knolo 凭证记录检索和返回的规则。页面在本地计算配货建议。核验记录和重算建议请使用随包脚本。'))
  set('example',t('Inspect a receipt ↗','查看示例凭证 ↗'))
  set('footer',t('Fictional printers only. No stock changes or orders.','仅用于虚构打印机。不会改动真实库存或下单。'))
  set('pin','files.v5  /  '+proofPin.sha256.slice(0,16)+'…')
  set('ruleTitle',t('Source record','来源记录'))
  attr('prev',t('Previous example','上一个案例'))
  attr('next',t('Next example','下一个案例'))
  attr('cases',t('Example','选择案例'))
  attr('ruleSelect',t('Source record','选择规则'))
  attr('close',t('Close','关闭'))
  document.documentElement.lang = t('en','zh-CN')
}
function heading(){
  const changed = JSON.stringify(batch) !== JSON.stringify(examples[idx].batch)
  set('index',num(idx+1))
  set('outof','/ '+num(examples.length))
  set('title',changed?t('Try your own batch','自定义工单'):t(examples[idx].title,titles[idx][0]))
  set('intro',changed?t('Stock, eligibility and missing facts are checked together. Reset to restore the original case.',
    '程序会同时检查库存、适配条件和缺失信息。点击重置可恢复初始案例。'):t(examples[idx].blurb,titles[idx][1]))
}
function ticket(tk) {
  const tray = tk.request === 'R20', serial = tk.request === 'R10'
  const sel = refills.map(v=>option(v,tk.request,v)).join('')
  const bins = [['',t('Unread','未知')],['paper',t('Paper','纸质')],['film',t('Film','薄膜')]]
  const media = tray ? bins.map(([v,s])=>option(v,tk.tray??'',s)).join('') : '<option>—</option>'
  const tag = (key, label)=>' data-id="'+tk.id+'" data-edit="'+key+'" aria-label="'+tk.id+' · '+label+'"'
  return '<div class="tgrid ticket"><b>'+tk.id+'</b>'+
    '<select'+tag('request',t('Requested roll','原配耗材'))+'>'+sel+'</select>'+
    '<input class="serial" placeholder="'+(serial?t('Unread','未知'):'—')+'" inputmode="numeric" maxlength="10" '+
    (serial?'':'readonly ')+tag('serial',t('Serial','序列号'))+' value="'+(serial?esc(tk.serial??''):'')+'">'+
    '<select'+tag('tray',t('Tray','托盘'))+(tray?'':' disabled')+'>'+media+'</select>'+
    '<button class="drop"'+(batch.tickets.length<=1?' disabled':'')+
    ' data-delete="'+tk.id+'" aria-label="'+t('Remove ','删除工单 ')+tk.id+'">×</button></div>'
}
function diagram(k) {
  const paint = {R10:'#82c5a2',R20:'#79afdc',R30:'#e5aa6b'}[k]
  const image = paint ?
    '<path d="M11 17v21c0 15 48 15 48 0V17" fill="'+paint+'"/>'+
    '<path d="M16 27v15M21 29v13" opacity=".47" stroke="#fff" stroke-width="2"/>'+
    '<ellipse cx="35" cy="17" rx="24" ry="11" fill="'+paint+'"/>'+
    '<ellipse cx="35" cy="17" rx="17" ry="7" fill="#fff" fill-opacity=".45" stroke-width=".8"/>'+
    '<ellipse cx="35" cy="17" rx="8" ry="3.5" fill="#f3f5ef"/>'+
    '<path d="M43 33h16v12H43z" fill="#ffffff" stroke-width="1.1"/><path d="M47 37h8m-8 4h4" stroke-width="1"/>':
    k==='CLIP'?
    '<path d="M11 18l29-12 19 9v26L43 49v-8l8-5V20l-11-5-21 9v11l10 5v8l-18-9z" fill="#a4beb6"/>'+
    '<path d="M11 18l20 10 28-13m-28 13v10M51 20l-7-3" fill="none"/><path d="M20 36l10 4 8-4-10-4z" fill="#d5e1df"/>':
    '<path fill="#bdb7dd" fill-rule="evenodd" d="M6 28l31-16 27 13v7L33 48 6 35z M25 28l12-6 9 5-12 6z"/>'+
    '<path fill="#e2dff5" fill-rule="evenodd" d="M6 28l31-16 27 13-31 16z M25 28l12-6 9 5-12 6z"/><path d="M33 41v7"/>'
  return '<svg viewBox="0 0 70 56" stroke="#314d46" stroke-width="1.45" stroke-linejoin="round" aria-hidden="true">'+image+'</svg>'
}
function sku(k){
  const v=batch.stock[k]
  const step=(a,label)=>'<button aria-label="'+k+' '+label+'" data-qty="'+k+'" data-step="'+a+'">'+(a>0?'+':'−')+'</button>'
  return '<div class="sku">'+diagram(k)+'<label for="qty-'+k+'">'+k+'</label><div class="ctr">'+
    step(-1,t('decrease','减一'))+'<input id="qty-'+k+'" inputmode="numeric" maxlength="10" data-sku="'+k+
    '" value="'+esc(v)+'">'+step(1,t('increase','加一'))+'</div></div>'
}
function kits(list) {
  return '<div class="picks">'+list.map(p=>'<div class="pick"><b class="tag">'+p.id+'</b><div><strong>'+
    p.kit.join(' + ')+'</strong><small>'+ruleName(p.source)+(p.source==='direct'?'':' · '+condition(p.condition))+
    '</small></div></div>').join('')+'</div>'
}
function condition(s){
  return s.replace('serial ',t('Serial ','序列号 ')).replace('..','–')
    .replace('tray paper',t('Paper','纸质')).replace('tray film',t('Film','薄膜'))
}
function stockText(s){
  return parts.filter(k=>s[k]).map(k=>k+' × '+s[k]).join(' · ')||t('None','无')
}
function section(name,content){
  return '<section><h3>'+name+'</h3>'+content+'</section>'
}
function pickText(d){
  const baseline=JSON.stringify(batch)===JSON.stringify(examples[idx].batch)
  if(baseline&&examples[idx].id==='last-roll')return t('B would need a clip to use R20. The shelf has none. Reserve R10 for B and use R20 on A.','B 要用 R20 就得加卡扣，货架上却没有卡扣。把 R10 留给 B，让 A 使用 R20。')
  if(baseline&&examples[idx].id==='tie')return t('Either printer can take the substitute. The tie rule awards R10 to the lower ticket ID.','两台都能用替代品。按同分排序规则，编号靠前的工单优先拿到 R10。')
  return d.total===1?t('Each printer has an approved kit. No piece is used twice.','每台都有符合规则的组合，同一件库存只用一次。'):
    t('The same allocation works for every remaining possibility.','即使未确认的信息取不同的值，这份清单仍然适用。')
}
function renderDecision(d){
  const m = d.total === 1 ? t('Fully specified','相关条件已知'):
    t(d.feasible+' of '+d.total+' completions fit',d.total+' 种情况中 '+d.feasible+' 种可配齐')
  let html='<div class="row side"><span class="status">'+statusName(d.action)+'</span><span class="count">'+m+'</span></div>'
  if(d.action==='PICK'){
    html+='<h2>'+t('One list covers the batch','一份清单配齐整批')+'</h2><p>'+
      pickText(d)+'</p>'+
      section(t('Allocate together','同时预留以下耗材'),kits(d.picks))+
      section(t('Left on shelf','配货后剩余'),'<p class="remaining">'+stockText(d.remaining)+'</p>')
  } else if(d.action==='ASK') {
    const a=d.ask
    html+='<h2>'+t('Check '+a.id+'’s '+(a.field==='serial'?'serial number':'tray label'),
      '确认工单 '+a.id+' 的'+(a.field==='serial'?'序列号':'托盘标签'))+'</h2><p>'+
      (d.reason==='different-kits'?t('Each possibility can be filled. No single kit list works for all of them.',
        '每种情况都能配齐，但没有一份清单能同时适用于所有情况。'):
        t('Some answers leave a stock shortage. Confirm the missing fact before allocating.',
        '有些情况会缺货。请先确认这项信息。'))+'</p>'+
      section(t('Try an answer','试选一项'),'<div class="branches">'+a.branches.map((b,i)=>
        '<button class="row side" data-branch="'+i+'"><span>'+condition(b.when)+'</span><span>'+statusName(b.action)+' →</span></button>').join('')+'</div>')+
      '<p style="margin-top:15px">'+t('At most '+d.depth+' more question'+(d.depth===1?'':'s')+' needed.','最多还需确认 '+d.depth+' 项。')+'</p>'
    if(a.field==='serial')html+='<p style="margin-top:6px">'+t('Trying a band fills its lower endpoint as an example.',
      '选择区间后，输入框会用该区间的最小值演示。')+'</p>'
  } else {
    const ids=d.blocker.tickets.join(' + ')
    html+='<h2>'+t('Stock conflict for ','无法同时配齐 ')+ids+'</h2><p>'+
      t('This is a smallest group that cannot be filled under any completion.','即使缺失信息全部有利，这组工单也无法配齐。它是最小缺货组合之一。')+'</p>'+
      section(t('Minimum extra stock for the whole batch','保证整批配齐的最小补货示例'),
        '<p class="remaining">'+stockText(d.restock.add)+'</p>')+
      '<details><summary>'+t('Why this group?','如何复核冲突？')+'</summary><ul>'+
      d.blocker.deletions.map(e=>'<li>'+t('Remove ','移除 ')+e.remove+' → '+
        (e.possible.map(r=>r.id+' '+r.kit.join('+')).join(' · ')||t('empty group','空集合'))+'</li>').join('')+
      '</ul><p>'+t('Each example uses one favorable completion of this group only.','这些示例只考虑该组剩余工单，并选取有利条件。')+'</p></details>'+
      '<details><summary>'+t('After the example restock','模拟补货后的清单')+'</summary>'+kits(d.restock.after)+'</details>'
  }
  return html+'<div class="cites">'+d.cites.map(k=>'<button data-rule="'+k+'">'+ruleName(k)+' ↗</button>').join('')+'</div>'
}
function calculate(){
  heading()
  let invalid = false
  for(const el of document.querySelectorAll('.serial[data-id], [data-sku]')){
    const v=el.value
    const valid=el.dataset.sku!==undefined?/^\d{1,4}$/.test(v):v===''||(/^\d{4}$/.test(v)&&+v>=1000&&+v<=4999)
    el.setAttribute('aria-invalid',String(!valid))
    invalid ||= !valid
  }
  $('download').disabled=invalid
  if(invalid){
    $('answer').dataset.state='ERROR'
    $('answer').innerHTML='<h2>'+t('Check your entries','请检查输入')+'</h2><p>'+
      t('Serial numbers must be blank or 1000–4999. Stock must be a whole number from 0 to 9999.',
      '序列号请留空或填写 1000 至 4999。库存请填写 0 至 9999 的整数。')+'</p>'
    return
  }
  const d=decide(records,batch)
  $('answer').dataset.state=d.action
  $('answer').innerHTML=renderDecision(d)
}
function refresh(){
  help()
  $('cases').innerHTML=examples.map((v,i)=>option(i,idx,num(i+1)+' · '+t(...captions[i]))).join('')
  $('tickets').innerHTML=batch.tickets.map(ticket).join('')
  $('stock').innerHTML=parts.map(sku).join('')
  $('add').disabled=batch.tickets.length>=6
  calculate()
}
function choose(i) {
  idx=(i+examples.length)%examples.length
  batch=structuredClone(examples[idx].batch)
  refresh()
}
function record(key){
  const info=receipts[key]
  $('ruleSelect').innerHTML=Object.keys(names).map(k=>option(k,key,ruleName(k))).join('')
  set('ruleIntro',t('The original English record is shown below.',desc[key]))
  set('ruleBody',records[key].trim())
  $('ids').innerHTML=[['MCP · knolo_search',info.query],['Receipt ID',info.verify.receiptId],
    ['Object ID',info.objectId],['Bundle SHA-256',info.cite.bundleSha256],['State root',proofPin.stateRoot],
    [t('Recheck in the unpacked project','在解压后的项目中核验'),'npm run verify']]
    .map(([label,v])=>'<p class="small">'+label+'</p><code>'+esc(v)+'</code>').join('')
  set('local',t('These identifiers come from the bundled run. The receipt covers the source search, not your edited tickets.',
    '这些标识来自随包保存的实测记录。凭证只覆盖规则检索，未对你编辑的工单作认证。'))
  if(!$('drawer').open)$('drawer').showModal()
}
$('lang').onclick=()=>{zh=!zh;refresh()}
$('prev').onclick=()=>choose(idx-1)
$('next').onclick=()=>choose(idx+1)
$('cases').onchange=e=>choose(+e.target.value)
$('reset').onclick=()=>choose(idx)
$('add').onclick=()=>{
  const id=[...'ABCDEF'].find(k=>!batch.tickets.some(r=>r.id===k))
  if(!id)return
  batch.tickets.push({id,request:'R10',serial:null,tray:null})
  refresh()
}
$('tickets').oninput=e=>{
  const x=e.target, {id,edit}=x.dataset
  const row=batch.tickets.find(r=>r.id===id)
  if(!row||!edit)return
  if(edit==='serial')row.serial=x.value===''?null:/^\d{4}$/.test(x.value)?+x.value:x.value
  else if(edit==='tray')row.tray=x.value||null
  else {row.request=x.value;row.serial=null;row.tray=null;refresh();return}
  calculate()
}
$('tickets').onclick=e=>{
  const key=e.target.dataset.delete
  if(key && batch.tickets.length>1){batch.tickets=batch.tickets.filter(r=>r.id!==key);refresh()}
}
$('stock').oninput=e=>{
  const {sku}=e.target.dataset
  if(!sku)return
  const v=e.target.value
  batch.stock[sku]=/^\d{1,4}$/.test(v)?+v:v
  calculate()
}
$('stock').onclick=e=>{
  const {qty,step}=e.target.dataset
  if(!qty)return
  const n=Number.isInteger(batch.stock[qty])?batch.stock[qty]:0
  batch.stock[qty]=Math.min(9999,Math.max(0,n+Number(step)))
  $('qty-'+qty).value=batch.stock[qty]
  calculate()
}
$('answer').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.dataset.rule)record(btn.dataset.rule)
  if(btn.dataset.branch!==undefined){
    const {ask}=decide(records,batch)
    const row=batch.tickets.find(x=>x.id===ask.id)
    const when=ask.branches[Number(btn.dataset.branch)].when.split(' ')[1]
    row[ask.field]=ask.field==='serial'?Number(when.split('..')[0]):when
    refresh()
  }
}
$('rules').onclick=()=>record('direct')
$('example').onclick=()=>record('serial')
$('ruleSelect').onchange=e=>record(e.target.value)
$('close').onclick=()=>$('drawer').close()
$('download').onclick=()=>{
  decide(records,batch)
  const link=document.createElement('a')
  link.download='tickets.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(batch,null,2)+'\n'],{type:'application/json'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
choose(0)
