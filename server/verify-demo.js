import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { io } from 'socket.io-client'

const port=Number(process.env.PRODJI_PORT||4127)
const base=process.env.PRODJI_API||`http://127.0.0.1:${port}`
const testDataDir=process.env.PRODJI_API?null:await fs.mkdtemp(path.join(os.tmpdir(),'prodji-verification-'))
const apiProcess=process.env.PRODJI_API?null:spawn(process.execPath,[fileURLToPath(new URL('./index.js',import.meta.url))],{env:{...process.env,NODE_ENV:'test',PORT:String(port),JWT_SECRET:'prodji-smoke-verifier-temporary-secret',PRODJI_DATA_DIR:testDataDir},stdio:'ignore'})
const sockets=[]
const tokens={}
const check=async(id)=>{const r=await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({userId:id})});assert.equal(r.status,200,`login ${id}`);return(await r.json()).token}
const call=async(t,path,method='GET',body)=>{const r=await fetch(`${base}/api${path}`,{method,headers:{authorization:`Bearer ${t}`,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return{status:r.status,data:await r.json()}}
const waitEvent=(socket,name)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error(`Timed out waiting for ${name}`)),5000);socket.once(name,data=>{clearTimeout(timer);resolve(data)})})
const connect=async t=>{const s=io(base,{auth:{token:t},timeout:5000,reconnection:false});await new Promise((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject)});sockets.push(s);return s}
try{
  let ready=false;let healthResponse;for(let i=0;i<60;i++){try{healthResponse=await fetch(`${base}/api/health`);if(healthResponse.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250))}assert.ok(ready,'S&H API health check');assert.equal(healthResponse.headers.get('x-content-type-options'),'nosniff','security headers are set');assert.equal(healthResponse.headers.get('x-powered-by'),null,'Express fingerprint is hidden');const corsProbe=await fetch(`${base}/api/health`,{headers:{origin:'https://untrusted.example'}});assert.equal(corsProbe.headers.get('access-control-allow-origin'),null,'untrusted browser origins do not receive CORS access')
  assert.equal((await call('', '/bootstrap')).status,401,'protected workspace data requires a valid token')
  const users=await(await fetch(`${base}/api/auth/demo-users`)).json();assert.deepEqual(new Set(users.map(u=>u.role)),new Set(['admin','manager','supervisor','worker','guest']),'four operating roles plus a read-only guest');assert.equal((await call((await check('u-admin')),'/bootstrap')).data.organization.name,'S&H Industries','automotive demo organization');tokens.guest=await check('u-guest');assert.equal((await call(tokens.guest,'/bootstrap')).data.inbound.length>0,true,'guest walkthrough can see the plant-wide inbound flow');assert.equal((await call(tokens.guest,'/inbound','POST',{materialId:'m-02',quantity:10,supplier:'Guest',po:'PO-GUEST'})).status,403,'guest walkthrough cannot change plant data')
  tokens.admin=await check('u-admin');tokens.supply=await check('u-manager');tokens.productionManager=await check('u-manager2');tokens.stores=await check('u-supervisor');tokens.press=await check('u-supervisor2');tokens.worker=await check('u-worker')
  const initial=(await call(tokens.admin,'/bootstrap')).data;assert.equal(initial.metrics.target,540,'six automotive production departments have 90-unit shift targets');assert.ok(initial.inbound.some(x=>x.id==='INB-2608-044'&&x.status==='arrived'),'seeded gate arrival awaits receipt')
  assert.ok((await call(tokens.worker,'/bootstrap')).data.tasks.every(t=>t.assigneeId==='u-worker'),'workers see only assigned work')
  assert.equal((await call(tokens.worker,'/inbound','POST',{materialId:'m-02',quantity:10,supplier:'Test Metals',po:'PO-X1',destination:'Press Shop'})).status,403,'workers cannot create purchase orders')
  assert.equal((await call(tokens.supply,'/inbound','POST',{materialId:'m-02',quantity:0,supplier:'Test Metals',po:'PO-X2',destination:'Press Shop'})).status,400,'purchase orders reject zero quantities')
  assert.equal((await call(tokens.supply,'/inbound','POST',{materialId:'missing-part',quantity:10,supplier:'Test Metals',po:'PO-X3',destination:'Press Shop'})).status,404,'purchase orders require a known material')
  const managerSocket=await connect(tokens.supply);const storesSocket=await connect(tokens.stores);const workerSocket=await connect(tokens.worker)

  const initialStock=(await call(tokens.supply,'/bootstrap')).data.materials.find(m=>m.id==='m-02').stock
  assert.equal((await call(tokens.supply,'/inbound/INB-2608-051/receive','POST',{})).status,409,'a load cannot be received before gate arrival')
  const created=await call(tokens.supply,'/inbound','POST',{materialId:'m-02',quantity:100,supplier:'Western Alloy & Metals',po:'PO-SH-SMOKE-01',carrier:'MH 12 ZZ 0011 · Demo Freight',destination:'Press Shop · Coil bay P2',lot:'DP7-SMOKE-01'})
  assert.equal(created.status,201,'supply chain manager creates a material PO');const id=created.data.id
  assert.equal((await call(tokens.supply,`/inbound/${id}/advance`,'POST',{action:'dispatch'})).data.status,'in_transit','load dispatch begins live transit')
  const arrivalEvent=waitEvent(managerSocket,'notification:created')
  assert.equal((await call(tokens.stores,`/inbound/${id}/advance`,'POST',{action:'arrive'})).data.status,'arrived','stores checks the load in at plant gate')
  assert.ok((await arrivalEvent).title==='Inbound material has reached the plant','gate arrival notifies plant teams over Socket.IO')
  assert.equal((await call(tokens.worker,`/inbound/${id}/receive`,'POST',{})).status,403,'production workers cannot post stock receipts')
  assert.equal((await call(tokens.productionManager,`/inbound/${id}/receive`,'POST',{})).status,403,'production managers cannot post supply-chain stock')
  const receivedEvent=waitEvent(managerSocket,'material:received');const notifEvent=waitEvent(managerSocket,'notification:created')
  const received=await call(tokens.stores,`/inbound/${id}/receive`,'POST',{})
  assert.equal(received.status,200,'stores posts the arrived delivery');await receivedEvent;assert.equal((await notifEvent).title,'Material received · stock updated','receipt produces a live stock notification')
  assert.equal(received.data.material.stock,initialStock+100,'received quantity increments on-hand stock')
  assert.equal(received.data.shipment.status,'received','PO advances to receipt complete')
  const afterReceipt=(await call(tokens.supply,'/bootstrap')).data
  assert.ok(afterReceipt.transactions.some(tx=>tx.reference===id&&tx.type==='receipt'&&tx.quantity===100),'receipt creates a traceable material ledger row')
  assert.ok(afterReceipt.notifications.some(n=>n.title==='Material received · stock updated'&&n.detail.includes('Available stock:')),'receipt notification persists with updated stock detail')
  assert.equal((await call(tokens.stores,`/inbound/${id}/receive`,'POST',{})).status,409,'duplicate receipt cannot double-count inventory')
  assert.equal((await call(tokens.productionManager,`/inbound/${id}/receive`,'POST',{})).status,403,'unassigned production manager cannot post supply-chain stock')

  const workOrder=await call(tokens.admin,'/tasks','POST',{title:'S&H Aster EV · 1,000-unit floor-pan run',assigneeId:'u-worker',target:1000,priority:'High'})
  assert.equal(workOrder.status,201,'admin creates the 1,000-unit production work order')
  const submittedEvent=waitEvent(storesSocket,'notification:created')
  assert.equal((await call(tokens.worker,'/production/updates','POST',{taskId:workOrder.data.id,quantity:1.5,note:'fractional report'})).status,400,'production reports require whole-number quantities')
  assert.equal((await call(tokens.worker,'/production/updates','POST',{taskId:'missing-work-order',quantity:1,note:'unknown task'})).status,404,'production reports must reference an assigned task')
  const submitted=await call(tokens.worker,'/production/updates','POST',{taskId:workOrder.data.id,quantity:1000,note:'Press line P2 · full 1,000-unit workflow verification'})
  assert.equal(submitted.status,201);await submittedEvent
  const pending=(await call(tokens.admin,'/bootstrap')).data;assert.equal(pending.metrics.submitted,1000);assert.equal(pending.metrics.verified,0,'unverified output stays out of verified production')
  assert.equal((await call(tokens.worker,'/production/updates','POST',{taskId:workOrder.data.id,quantity:1,note:'duplicate pending report'})).status,409,'worker cannot create a duplicate report while supervisor review is pending')
  assert.equal((await call(tokens.worker,`/production/updates/${submitted.data.id}/review`,'POST',{decision:'verify'})).status,403,'worker cannot approve own production')
  const verifiedEvent=waitEvent(workerSocket,'production:update:verified')
  assert.equal((await call(tokens.press,`/production/updates/${submitted.data.id}/review`,'POST',{decision:'verify'})).status,200,'press supervisor verifies worker quantity');await verifiedEvent
  const company=(await call(tokens.admin,'/bootstrap')).data;assert.equal(company.metrics.verified,1000,'the full 1,000-unit run is counted only after supervisor review');assert.equal(company.metrics.submitted,0)
  assert.equal((await call(tokens.productionManager,'/bootstrap')).data.metrics.verified,0,'other departments do not see press-shop production records')
  assert.equal((await call(tokens.productionManager,`/production/updates/${submitted.data.id}/review`,'POST',{decision:'verify'})).status,403,'department manager cannot review outside assigned scope')
  console.log('PASS: auth and role boundaries; department isolation; invalid-input handling; supplier PO creation; dispatch → transit → gate arrival; arrival alerts; receipt → stock ledger → persisted stock notification; production submission/review; Socket.IO refresh; duplicate-receipt protection.')
}catch(error){console.error('FAIL:',error);process.exitCode=1}
finally{for(const s of sockets)s.disconnect();if(tokens.admin&&!process.env.PRODJI_API){try{assert.equal((await call(tokens.admin,'/demo/reset','POST',{})).status,200);console.log('Temporary S&H verification data restored.')}catch(e){console.error('Could not reset temporary S&H verification data:',e);process.exitCode=1}}apiProcess?.kill();if(testDataDir){const tempRoot=path.resolve(os.tmpdir()),target=path.resolve(testDataDir);if(target.startsWith(`${tempRoot}${path.sep}`)&&path.basename(target).startsWith('prodji-verification-'))await fs.rm(target,{recursive:true,force:true});else{console.error('Skipped unsafe temporary-data cleanup:',target);process.exitCode=1}}}
