import express from 'express'
import http from 'node:http'
import cors from 'cors'
import jwt from 'jsonwebtoken'
import { Server } from 'socket.io'
import { loadStore, mutate, resetStore, subscribeToStoreChanges } from './store.js'

const app = express()
const server = http.createServer(app)
const PORT = Number(process.env.PORT || 4000)
const isProduction = process.env.NODE_ENV === 'production'
const configuredOrigins = (process.env.CLIENT_ORIGIN || '').split(',').map(origin => origin.trim()).filter(Boolean)
const allowedOrigins = configuredOrigins.length ? configuredOrigins : ['http://localhost:5173', 'http://127.0.0.1:5173']
const SECRET = process.env.JWT_SECRET || 'prodji-demo-only-change-before-deploy'
if (isProduction && (!process.env.JWT_SECRET || SECRET.length < 32)) throw new Error('Production requires a JWT_SECRET with at least 32 characters.')
if (isProduction && !configuredOrigins.length) console.info('CLIENT_ORIGIN is unset; same-origin browser requests are allowed.')
const isVercelDemo = process.env.VERCEL === '1'
if (isProduction && !isVercelDemo && process.env.ALLOW_DEMO_AUTH !== 'true') console.warn('Demo role login is disabled in production. Set ALLOW_DEMO_AUTH=true for a controlled presentation.')
// This app is seeded with fictional data and exposes its role picker as a public demo.
const demoAuthAvailable = !isProduction || process.env.ALLOW_DEMO_AUTH === 'true' || isVercelDemo
const originAllowed = (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin))
const io = new Server(server, {
  path: isVercelDemo ? '/api/index/socket.io' : '/socket.io',
  cors: { origin: originAllowed },
})
let storeWatchStarted = false
const broadcastPlantChange = () => io.to('org:sh-industries').emit('plant:changed')
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  next()
})
app.use((req, res, next) => cors({ origin: (origin, callback) => {
  const host = req.headers.host
  callback(null, !origin || allowedOrigins.includes(origin) || origin === `https://${host}` || origin === `http://${host}`)
} })(req, res, next))
app.use(express.json({ limit: '1mb' }))
app.use((req, _res, next) => {
  if (isVercelDemo) {
    const url = new URL(req.url, 'http://localhost')
    const route = url.searchParams.get('__prodji_path')
    if (route) {
      url.searchParams.delete('__prodji_path')
      req.url = `/api/${route.replace(/^\/+/, '')}${url.search}`
    }
  }
  next()
})
if (isVercelDemo) {
  server.prependListener('upgrade', req => {
    const url = new URL(req.url, 'http://localhost')
    const route = url.searchParams.get('__prodji_path')
    if (route?.replace(/^\/+|\/+$/g, '') === 'index/socket.io') {
      url.searchParams.delete('__prodji_path')
      req.url = `/api/index/socket.io/${url.search}`
    }
  })
}
function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')
  try { req.user = jwt.verify(token, SECRET); next() }
  catch { res.status(401).json({ error: 'Please sign in to continue.' }) }
}
function allow(...allowed) { return (req, res, next) => allowed.includes(req.user.role) ? next() : res.status(403).json({ error: 'Your role cannot perform this action.' }) }
function scopedDepartment(user, departmentId) { return user.role === 'admin' || user.departmentId === departmentId }
async function event(type, message, departmentId) {
  const item = { id: `n-${Date.now()}`, title: type, detail: message, type: 'activity', read: false, createdAt: new Date().toISOString() }
  await mutate(s => { s.notifications.unshift(item); s.notifications = s.notifications.slice(0, 40); return item })
  io.to('org:sh-industries').emit('notification:created', item)
  if (departmentId) io.to(`department:${departmentId}`).emit('notification:created', item)
}
io.use((socket, next) => {
  try { socket.user = jwt.verify(socket.handshake.auth?.token, SECRET); next() }
  catch { next(new Error('unauthorized')) }
})
io.on('connection', socket => {
  socket.join('org:sh-industries')
  if (socket.user.departmentId) socket.join(`department:${socket.user.departmentId}`)
  socket.join(`role:${socket.user.role}`)
  if (isVercelDemo && !storeWatchStarted) {
    storeWatchStarted = true
    subscribeToStoreChanges(broadcastPlantChange)
      .catch(error => {
        storeWatchStarted = false
        console.error('MongoDB live updates unavailable:', error.message)
      })
  }
})
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'ProdJi API', time: new Date().toISOString() }))
app.get('/api/auth/demo-users', async (_req, res) => { if (!demoAuthAvailable) return res.status(404).json({ error: 'Demo sign-in is disabled.' }); const s = await loadStore(); res.json(s.users.filter(u => u.active).map(({ id, name, role, departmentId, title, initials }) => ({ id, name, role, departmentId, title, initials }))) })
app.post('/api/auth/login', async (req, res) => {
  if (!demoAuthAvailable) return res.status(404).json({ error: 'Demo sign-in is disabled.' })
  const s = await loadStore(); const user = s.users.find(u => u.id === req.body.userId && u.active)
  if (!user) return res.status(401).json({ error: 'Account not found or inactive.' })
  const token = jwt.sign({ id: user.id, role: user.role, departmentId: user.departmentId, organizationId: 'sh-industries' }, SECRET, { expiresIn: '12h' })
  res.json({ token, user: { id: user.id, name: user.name, role: user.role, departmentId: user.departmentId, title: user.title, initials: user.initials }, organization: s.organization })
})
app.get('/api/bootstrap', auth, async (req, res) => {
  const s = await loadStore(); const dept = req.user.role === 'admin' ? null : req.user.departmentId
  const visible = arr => dept ? arr.filter(x => x.departmentId === dept) : arr
  const visibleTasks = req.user.role === 'worker' ? s.tasks.filter(t => t.assigneeId === req.user.id) : visible(s.tasks)
  const visibleUpdates = req.user.role === 'worker' ? s.updates.filter(u => u.workerId === req.user.id) : visible(s.updates)
  const updates = visibleUpdates; const tasks = visibleTasks
  const canSeeInbound = req.user.role === 'admin' || req.user.role === 'guest' || req.user.role === 'manager' || req.user.departmentId === 'stores'
  res.json({ organization: s.organization, user: s.users.find(u => u.id === req.user.id), departments: dept ? s.departments.filter(d => d.id === dept) : s.departments,
    tasks, updates, materials: req.user.role === 'worker' ? [] : s.materials, inbound: canSeeInbound ? s.inbound : [], transactions: req.user.role === 'worker' ? [] : s.transactions.slice(0, 20), vehicles: req.user.role === 'worker' ? [] : s.vehicles, issues: visible(s.issues), notifications: s.notifications.slice(0, 12), users: s.users.filter(u => u.active && u.role !== 'guest' && (!dept || u.departmentId === dept)), weekly: s.weekly, quality: s.quality,
    metrics: { target: dept ? (s.departments.find(d => d.id === dept)?.target || 0) : s.departments.reduce((n,d)=>n+d.target,0), verified: updates.filter(u=>u.status==='Verified').reduce((n,u)=>n+u.quantity,0), submitted: updates.filter(u=>u.status==='Pending').reduce((n,u)=>n+u.quantity,0), tasksActive: tasks.filter(t=>['In Progress','Assigned','Under Review'].includes(t.status)).length, people: dept ? s.users.filter(u=>u.active&&u.departmentId===dept).length : s.users.filter(u=>u.active&&u.role!=='guest').length, pending: updates.filter(u=>u.status==='Pending').length } })
})
app.post('/api/production/updates', auth, allow('worker'), async (req, res) => {
  const { taskId, quantity, note } = req.body
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) return res.status(400).json({ error: 'Enter a whole number greater than zero.' })
  const outcome = await mutate(s => {
    const task = s.tasks.find(t=>t.id===taskId && t.assigneeId===req.user.id)
    if (!task) return { error: 'This task is not assigned to your account.', code: 404 }
    if (task.status === 'Completed') return { error: 'This task is already complete.', code: 409 }
    if (task.status === 'Under Review' || s.updates.some(update=>update.taskId===task.id&&update.workerId===req.user.id&&update.status==='Pending')) return { error: 'This task already has a report waiting for supervisor review.', code: 409 }
    const verifiedForTask=s.updates.filter(update=>update.taskId===task.id&&update.status==='Verified').reduce((total,update)=>total+update.quantity,0)
    if (quantity > task.target-verifiedForTask) return { error: `Report no more than the remaining ${task.target-verifiedForTask} units for this work order.`, code: 400 }
    const worker = s.users.find(u=>u.id===req.user.id)
    const update = { id: `p-${Date.now()}`, taskId, taskTitle: task.title, departmentId: task.departmentId, workerId: worker.id, worker: worker.name, quantity, note: String(note||'').trim().slice(0,240), status: 'Pending', createdAt: new Date().toISOString() }
    s.updates.unshift(update); task.status = 'Under Review'; return { update, departmentId: task.departmentId }
  })
  if (outcome.error) return res.status(outcome.code).json({error:outcome.error})
  try { await event('Production update submitted', `${outcome.update.worker} submitted ${outcome.update.quantity} units for review`, outcome.departmentId) }
  catch (err) { console.error('Could not persist notification',err); return res.status(500).json({error:'Update saved, but notification could not be stored. Refresh to check its status.'}) }
  io.to(`department:${outcome.departmentId}`).emit('production:update:submitted', outcome.update)
  res.status(201).json(outcome.update)
})
app.post('/api/production/updates/:id/review', auth, allow('supervisor','manager','admin'), async (req,res)=>{
  const decision=req.body.decision
  if (!['verify','reject'].includes(decision)) return res.status(400).json({error:'Choose verify or reject.'})
  const outcome=await mutate(s=>{
    const update=s.updates.find(u=>u.id===req.params.id)
    if(!update) return {error:'Production update not found.',code:404}
    if(!scopedDepartment(req.user,update.departmentId)) return {error:'This update is outside your department.',code:403}
    if(update.status!=='Pending') return {error:'This update has already been reviewed.',code:409}
    update.status=decision==='verify'?'Verified':'Rejected'; update.verifiedBy=req.user.id; update.reviewedAt=new Date().toISOString()
    const task=s.tasks.find(t=>t.id===update.taskId)
    if(task){const completed=s.updates.filter(u=>u.taskId===task.id&&u.status==='Verified').reduce((n,u)=>n+u.quantity,0); task.progress=Math.min(100,Math.round(completed/task.target*100)); task.status=decision==='verify'?(task.progress>=100?'Completed':'In Progress'):'In Progress'}
    return {update,departmentId:update.departmentId}
  })
  if(outcome.error)return res.status(outcome.code).json({error:outcome.error})
  await mutate(s=>{s.audit.unshift({id:`a-${Date.now()}`,actor:req.user.id,action:`production.${decision}`,entityId:outcome.update.id,createdAt:new Date().toISOString()})})
  try { await event(`Production update ${decision==='verify'?'verified':'rejected'}`,`${outcome.update.quantity} units · ${outcome.update.worker}`,outcome.departmentId) }
  catch (err) { console.error('Could not persist notification',err); return res.status(500).json({error:'Review was saved, but its notification could not be stored. Refresh to confirm the review status.'}) }
  io.to(`department:${outcome.departmentId}`).emit(`production:update:${decision==='verify'?'verified':'rejected'}`,outcome.update)
  res.json(outcome.update)
})
app.post('/api/tasks', auth, allow('supervisor','manager','admin'), async (req,res)=>{
  const {title,assigneeId,target,due,priority='Normal'}=req.body
  if(typeof title!=='string'||title.trim().length<3||!Number.isInteger(target)||target<1)return res.status(400).json({error:'Add a task name and a positive whole-number target.'})
  const outcome=await mutate(s=>{const assignee=s.users.find(u=>u.id===assigneeId&&u.role==='worker'&&u.active);if(!assignee)return {error:'Choose an active worker.',code:400};if(!scopedDepartment(req.user,assignee.departmentId))return {error:'Worker is outside your department.',code:403};const task={id:`t-${Date.now()}`,title:title.trim().slice(0,100),departmentId:assignee.departmentId,assigneeId,assignee:assignee.name,supervisorId:req.user.id,target,unit:'pcs',priority:['Urgent','High','Normal','Low'].includes(priority)?priority:'Normal',status:'Assigned',due:String(due||'Today').slice(0,60),progress:0};s.tasks.unshift(task);return {task,departmentId:task.departmentId}})
  if(outcome.error)return res.status(outcome.code).json({error:outcome.error})
  try { await event('New task assigned',`${outcome.task.title} · ${outcome.task.assignee}`,outcome.departmentId) }
  catch(err){console.error('Could not persist notification',err);return res.status(500).json({error:'Task saved, but notification could not be stored. Refresh to confirm assignment.'})}
  io.to(`department:${outcome.departmentId}`).emit('task:assigned',outcome.task);res.status(201).json(outcome.task)
})
app.post('/api/inbound', auth, allow('manager','admin'), async(req,res)=>{
  if(req.user.role==='manager'&&req.user.departmentId!=='stores')return res.status(403).json({error:'Only the supply chain manager can create inbound purchase orders.'})
  const {materialId,quantity,supplier,carrier,po,eta,destination,lot}=req.body
  if(typeof materialId!=='string'||!Number.isInteger(quantity)||quantity<1||quantity>1000000||typeof supplier!=='string'||supplier.trim().length<2||typeof po!=='string'||po.trim().length<3||typeof destination!=='string'||destination.trim().length<3)return res.status(400).json({error:'Choose a material and enter a valid quantity, supplier, PO, and destination.'})
  const result=await mutate(s=>{const material=s.materials.find(m=>m.id===materialId);if(!material)return {error:'Material was not found.',code:404};const shipment={id:`INB-${new Date().toISOString().slice(2,10).replaceAll('-','')}-${String(Date.now()).slice(-3)}`,po:po.trim().slice(0,40),materialId,material:material.name,code:material.code,quantity,unit:material.unit,supplier:supplier.trim().slice(0,100),carrier:String(carrier||'Carrier to be assigned').trim().slice(0,100),dock:'Gate assignment pending',departmentId:'stores',destination:destination.trim().slice(0,100),status:'ordered',eta:eta?new Date(eta).toISOString():new Date(Date.now()+4*60*60*1000).toISOString(),createdAt:new Date().toISOString(),dispatchedAt:null,arrivedAt:null,receivedAt:null,receivedBy:null,lot:String(lot||'Lot pending').trim().slice(0,60),quality:'Documents pending'};s.inbound.unshift(shipment);const notification={id:`n-${Date.now()}`,title:'Inbound purchase order created',detail:`${shipment.id} · ${shipment.material} · ${shipment.quantity} ${shipment.unit}`,type:'inbound',read:false,createdAt:new Date().toISOString()};s.notifications.unshift(notification);s.audit.unshift({id:`a-${Date.now()}`,actor:req.user.id,action:'inbound.created',entityId:shipment.id,createdAt:new Date().toISOString()});s.notifications=s.notifications.slice(0,40);return {shipment,notification}})
  if(result.error)return res.status(result.code).json({error:result.error})
  io.to('org:sh-industries').emit('notification:created',result.notification);io.to('org:sh-industries').emit('inbound:created',result.shipment);res.status(201).json(result.shipment)
})
app.post('/api/inbound/:id/advance', auth, allow('admin','manager','supervisor'), async(req,res)=>{
  if(req.user.role==='manager'&&req.user.departmentId!=='stores')return res.status(403).json({error:'Only the supply chain manager can update inbound shipment status.'})
  if(req.user.role==='supervisor'&&req.user.departmentId!=='stores')return res.status(403).json({error:'Only the stores team can update inbound gate status.'})
  const action=req.body.action;if(!['dispatch','arrive'].includes(action))return res.status(400).json({error:'Choose dispatch or arrive.'})
  const result=await mutate(s=>{const shipment=s.inbound.find(x=>x.id===req.params.id);if(!shipment)return {error:'Inbound shipment was not found.',code:404};if(action==='dispatch'&&shipment.status!=='ordered')return {error:'Only an ordered shipment can be dispatched.',code:409};if(action==='arrive'&&!['in_transit','ordered'].includes(shipment.status))return {error:'Only a dispatched or in-transit shipment can be marked at the gate.',code:409};shipment.status=action==='dispatch'?'in_transit':'arrived';if(action==='dispatch')shipment.dispatchedAt=new Date().toISOString();else shipment.arrivedAt=new Date().toISOString();if(shipment.dock==='Gate assignment pending')shipment.dock='Gate 3 → Dock R-02';const title=action==='dispatch'?'Shipment dispatched':'Inbound material has reached the plant';const notification={id:`n-${Date.now()}`,title,detail:`${shipment.id} · ${shipment.material} · ${shipment.quantity} ${shipment.unit} · ${shipment.dock}`,type:'inbound',read:false,createdAt:new Date().toISOString()};s.notifications.unshift(notification);s.notifications=s.notifications.slice(0,40);s.audit.unshift({id:`a-${Date.now()}`,actor:req.user.id,action:`inbound.${action}`,entityId:shipment.id,createdAt:new Date().toISOString()});return {shipment,notification}})
  if(result.error)return res.status(result.code).json({error:result.error})
  io.to('org:sh-industries').emit('notification:created',result.notification);io.to('org:sh-industries').emit(action==='arrive'?'inbound:arrived':'inbound:updated',result.shipment);res.json(result.shipment)
})
app.post('/api/inbound/:id/receive', auth, allow('admin','manager','supervisor'), async(req,res)=>{
  if(req.user.role==='manager'&&req.user.departmentId!=='stores')return res.status(403).json({error:'Only the supply chain manager can confirm an inbound receipt.'})
  if(req.user.role==='supervisor'&&req.user.departmentId!=='stores')return res.status(403).json({error:'Only the stores team can confirm an inbound receipt.'})
  const result=await mutate(s=>{const shipment=s.inbound.find(x=>x.id===req.params.id);if(!shipment)return {error:'Inbound shipment was not found.',code:404};if(shipment.status!=='arrived')return {error:'The load must be checked in at the gate before it can be received.',code:409};const material=s.materials.find(m=>m.id===shipment.materialId);if(!material)return {error:'The linked material record was not found.',code:409};const actor=s.users.find(u=>u.id===req.user.id);shipment.status='received';shipment.receivedAt=new Date().toISOString();shipment.receivedBy=actor?.name||'Stores operator';shipment.quality='Receipt recorded · incoming QA pending';material.stock+=shipment.quantity;material.movement=`+${new Intl.NumberFormat('en-IN').format(shipment.quantity)} ${shipment.unit}`;const transaction={id:`TX-${Date.now()}`,materialId:material.id,material:material.name,type:'receipt',quantity:shipment.quantity,unit:shipment.unit,reference:shipment.id,note:`${shipment.dock} · lot ${shipment.lot}`,actor:shipment.receivedBy,createdAt:shipment.receivedAt};s.transactions.unshift(transaction);const notification={id:`n-${Date.now()}`,title:'Material received · stock updated',detail:`${shipment.quantity.toLocaleString('en-IN')} ${shipment.unit} of ${material.name} received at ${shipment.dock}. Available stock: ${material.stock.toLocaleString('en-IN')} ${material.unit}.`,type:'inbound',read:false,createdAt:shipment.receivedAt};s.notifications.unshift(notification);s.notifications=s.notifications.slice(0,40);s.audit.unshift({id:`a-${Date.now()}`,actor:req.user.id,action:'inbound.received',entityId:shipment.id,createdAt:shipment.receivedAt});return {shipment,material,transaction,notification}})
  if(result.error)return res.status(result.code).json({error:result.error})
  io.to('org:sh-industries').emit('notification:created',result.notification);io.to('org:sh-industries').emit('material:received',{shipment:result.shipment,material:result.material,transaction:result.transaction});io.to('department:stores').emit('inbound:received',result.shipment);res.json({shipment:result.shipment,material:result.material,transaction:result.transaction})
})
app.post('/api/issues', auth, allow('worker','supervisor','manager','admin'), async(req,res)=>{
  const {title,severity='Medium'}=req.body;if(typeof title!=='string'||title.trim().length<5)return res.status(400).json({error:'Describe the issue in at least 5 characters.'})
  const item=await mutate(s=>{const user=s.users.find(u=>u.id===req.user.id);const issue={id:`i-${Date.now()}`,title:title.trim().slice(0,160),departmentId:user.departmentId,severity:['Low','Medium','High','Critical'].includes(severity)?severity:'Medium',status:'Open',createdAt:new Date().toISOString(),reportedBy:user.name};s.issues.unshift(issue);return issue})
  try { await event('Operational issue reported',item.title,item.departmentId) }
  catch(err){console.error('Could not persist notification',err);return res.status(500).json({error:'Issue saved, but notification could not be stored. Refresh to confirm it.'})}
  io.to('org:sh-industries').emit('issue:reported',item);res.status(201).json(item)
})
app.post('/api/notifications/:id/read',auth,async(req,res)=>{const item=await mutate(s=>{const n=s.notifications.find(x=>x.id===req.params.id);if(n)n.read=true;return n});if(!item)return res.status(404).json({error:'Notification not found.'});res.json(item)})
app.post('/api/demo/reset',auth,allow('admin'),async(_req,res)=>{await resetStore();io.to('org:sh-industries').emit('demo:reset');res.json({ok:true})})
app.use((err,_req,res,_next)=>{console.error(err);res.status(500).json({error:'Something went wrong. Please try again.'})})
export { app, io, server }
export default app

if (process.env.VERCEL !== '1') {
  loadStore().then(()=>server.listen(PORT,()=>console.log(`ProdJi API listening on http://localhost:${PORT}`))).catch(err=>{console.error('Could not initialize data store',err);process.exitCode=1})
}
