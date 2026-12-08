import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MongoClient } from 'mongodb'

const defaultDir = process.env.VERCEL === '1' ? path.join('/tmp', 'prodji-demo') : path.join(path.dirname(fileURLToPath(import.meta.url)), 'data')
const dir = process.env.PRODJI_DATA_DIR ? path.resolve(process.env.PRODJI_DATA_DIR) : defaultDir
const file = path.join(dir, 'demo.json')
const iso = minutes => new Date(Date.now() - minutes * 60_000).toISOString()

const initial = () => ({
  organization: { id: 'sh-industries', name: 'S&H Industries', legalName: 'S&H Industries Automotive Pvt. Ltd.', location: 'Pune Manufacturing Campus · Maharashtra', plant: 'Pune Vehicle Plant' },
  departments: [
    { id: 'press', name: 'Press Shop', lead: 'Karan Deshmukh', target: 90, completed: 82, color: '#67a9ff' },
    { id: 'body', name: 'Body Shop', lead: 'Rohit Bansal', target: 90, completed: 76, color: '#9b8cff' },
    { id: 'paint', name: 'Paint Shop', lead: 'Mahesh Patil', target: 90, completed: 71, color: '#f2a65a' },
    { id: 'powertrain', name: 'Powertrain', lead: 'Sameer Kulkarni', target: 90, completed: 68, color: '#35b8a0' },
    { id: 'final-assembly', name: 'Final Assembly', lead: 'Deepak Nair', target: 90, completed: 56, color: '#ed7d8d' },
    { id: 'quality', name: 'Quality & Testing', lead: 'Ishaan Rao', target: 90, completed: 36, color: '#e5be51' },
    { id: 'stores', name: 'Supply Chain & Stores', lead: 'Farhan Shaikh', target: 0, color: '#86a1b8' },
  ],
  users: [
    { id: 'u-admin', name: 'Arjun Shah', role: 'admin', departmentId: null, title: 'Plant operations director', initials: 'AS', active: true },
    { id: 'u-manager', name: 'Farhan Shaikh', role: 'manager', departmentId: 'stores', title: 'Supply chain manager', initials: 'FS', active: true },
    { id: 'u-manager2', name: 'Deepak Nair', role: 'manager', departmentId: 'final-assembly', title: 'Production manager', initials: 'DN', active: true },
    { id: 'u-supervisor', name: 'Nilesh Jadhav', role: 'supervisor', departmentId: 'stores', title: 'Inbound stores supervisor', initials: 'NJ', active: true },
    { id: 'u-supervisor2', name: 'Karan Deshmukh', role: 'supervisor', departmentId: 'press', title: 'Press shop supervisor', initials: 'KD', active: true },
    { id: 'u-worker', name: 'Akash Pawar', role: 'worker', departmentId: 'press', title: 'Press line operator · P2', initials: 'AP', active: true },
    { id: 'u-worker2', name: 'Zubin Merchant', role: 'worker', departmentId: 'final-assembly', title: 'Final assembly technician · A4', initials: 'ZM', active: true },
    { id: 'u-quality', name: 'Ritesh Sane', role: 'supervisor', departmentId: 'quality', title: 'Quality assurance lead', initials: 'RS', active: true },
    { id: 'u-guest', name: 'Gaurav Vaidya', role: 'guest', departmentId: null, title: 'Read-only guided demo', initials: 'GV', active: true },
  ],
  vehicles: [
    { id: 'v-01', name: 'S&H Aster EV', line: 'Final Assembly A4', build: 'SH-AE-26-04182', stage: 'Final inspection', progress: 86, color: '#43b49c' },
    { id: 'v-02', name: 'S&H Summit', line: 'Final Assembly A2', build: 'SH-SU-26-04176', stage: 'Powertrain fitment', progress: 64, color: '#768cf4' },
    { id: 'v-03', name: 'S&H Aster EV', line: 'Final Assembly A4', build: 'SH-AE-26-04189', stage: 'Body-in-white', progress: 38, color: '#eba65f' },
    { id: 'v-04', name: 'S&H Trail', line: 'Final Assembly A1', build: 'SH-TR-26-04193', stage: 'Paint curing', progress: 52, color: '#df7f91' },
  ],
  tasks: [
    { id: 't-1001', title: 'Aster EV · floor-pan stamping', departmentId: 'press', assigneeId: 'u-worker', assignee: 'Akash Pawar', supervisorId: 'u-supervisor2', target: 90, unit: 'sets', priority: 'High', status: 'In Progress', due: 'Today · 14:30', progress: 0 },
    { id: 't-1002', title: 'Summit · battery tray weld', departmentId: 'body', assigneeId: 'u-worker', assignee: 'Akash Pawar', supervisorId: 'u-supervisor2', target: 90, unit: 'assemblies', priority: 'Normal', status: 'Assigned', due: 'Today · 15:15', progress: 0 },
    { id: 't-1003', title: 'Aster EV · end-of-line inspection', departmentId: 'quality', assigneeId: 'u-quality', assignee: 'Ritesh Sane', supervisorId: 'u-quality', target: 32, unit: 'vehicles', priority: 'High', status: 'In Progress', due: 'Today · 16:00', progress: 62 },
    { id: 't-1004', title: 'Summit · front axle fitment', departmentId: 'final-assembly', assigneeId: 'u-worker2', assignee: 'Zubin Merchant', supervisorId: 'u-manager2', target: 90, unit: 'vehicles', priority: 'Urgent', status: 'In Progress', due: 'Today · 14:00', progress: 41 },
  ],
  updates: [],
  materials: [
    { id: 'm-01', name: 'CR4 automotive steel coil', code: 'MAT-ST-CR4-2408', stock: 18600, unit: 'kg', min: 12000, movement: '+3,200 kg', area: 'Press Shop' },
    { id: 'm-02', name: 'High-strength steel coil · DP780', code: 'MAT-ST-DP7-1182', stock: 7400, unit: 'kg', min: 9000, movement: '−1,400 kg', area: 'Press Shop' },
    { id: 'm-03', name: 'Lithium-ion battery modules', code: 'MAT-BT-LI-4820', stock: 320, unit: 'modules', min: 240, movement: '+96 modules', area: 'EV Assembly' },
    { id: 'm-04', name: 'Automotive glass · Aster', code: 'MAT-GL-AE-0820', stock: 88, unit: 'sets', min: 120, movement: '−24 sets', area: 'Final Assembly' },
    { id: 'm-05', name: 'E-coat primer · graphite', code: 'MAT-PT-EC-0321', stock: 2480, unit: 'litres', min: 1200, movement: '+600 L', area: 'Paint Shop' },
    { id: 'm-06', name: 'ABS control modules', code: 'MAT-EL-ABS-4102', stock: 540, unit: 'units', min: 300, movement: '−60 units', area: 'Powertrain' },
  ],
  inbound: [
    { id: 'INB-2608-047', po: 'PO-4800271', materialId: 'm-02', material: 'High-strength steel coil · DP780', code: 'MAT-ST-DP7-1182', quantity: 4800, unit: 'kg', supplier: 'Western Alloy & Metals', carrier: 'MH 12 QX 4821 · TransAxis Logistics', dock: 'Gate 3 → Dock R-02', departmentId: 'stores', destination: 'Press Shop · Coil bay P2', status: 'in_transit', eta: iso(-22), createdAt: iso(185), dispatchedAt: iso(126), arrivedAt: null, receivedAt: null, receivedBy: null, lot: 'DP7-26-0814-B', quality: 'Mill certificate attached' },
    { id: 'INB-2608-051', po: 'PO-4800284', materialId: 'm-03', material: 'Lithium-ion battery modules', code: 'MAT-BT-LI-4820', quantity: 96, unit: 'modules', supplier: 'Apex Energy Components', carrier: 'KA 03 MJ 2910 · BlueRoute Freight', dock: 'Gate 2 → Dock R-01', departmentId: 'stores', destination: 'EV Assembly · Secure cage B1', status: 'ordered', eta: iso(-145), createdAt: iso(72), dispatchedAt: null, arrivedAt: null, receivedAt: null, receivedBy: null, lot: 'BAT-26-8A-104', quality: 'UN38.3 documents pending' },
    { id: 'INB-2608-044', po: 'PO-4800259', materialId: 'm-04', material: 'Automotive glass · Aster', code: 'MAT-GL-AE-0820', quantity: 120, unit: 'sets', supplier: 'Clearview Auto Glass', carrier: 'MH 14 LT 8812 · S&H Inbound', dock: 'Gate 1 → Dock R-03', departmentId: 'stores', destination: 'Final Assembly · Glass line A4', status: 'arrived', eta: iso(26), createdAt: iso(212), dispatchedAt: iso(150), arrivedAt: iso(26), receivedAt: null, receivedBy: null, lot: 'CV-AE-260808', quality: 'Awaiting incoming inspection' },
    { id: 'INB-2608-039', po: 'PO-4800210', materialId: 'm-01', material: 'CR4 automotive steel coil', code: 'MAT-ST-CR4-2408', quantity: 3200, unit: 'kg', supplier: 'Western Alloy & Metals', carrier: 'MH 12 QX 4821 · TransAxis Logistics', dock: 'Gate 3 → Dock R-02', departmentId: 'stores', destination: 'Press Shop · Coil bay P2', status: 'received', eta: iso(300), createdAt: iso(540), dispatchedAt: iso(438), arrivedAt: iso(362), receivedAt: iso(332), receivedBy: 'u-supervisor', lot: 'CR4-26-0809-A', quality: 'Incoming QA passed' },
  ],
  transactions: [
    { id: 'TX-8811', materialId: 'm-01', material: 'CR4 automotive steel coil', type: 'receipt', quantity: 3200, unit: 'kg', reference: 'INB-2608-039', note: 'Dock R-02 · QA passed', actor: 'Nilesh Jadhav', createdAt: iso(332) },
    { id: 'TX-8802', materialId: 'm-05', material: 'E-coat primer · graphite', type: 'issue', quantity: 600, unit: 'litres', reference: 'ISS-PA-882', note: 'Paint shift B replenishment', actor: 'Mahesh Patil', createdAt: iso(68) },
    { id: 'TX-8799', materialId: 'm-03', material: 'Lithium-ion battery modules', type: 'receipt', quantity: 96, unit: 'modules', reference: 'INB-2608-031', note: 'Secure cage B1 · QA passed', actor: 'Nilesh Jadhav', createdAt: iso(95) },
    { id: 'TX-8791', materialId: 'm-02', material: 'High-strength steel coil · DP780', type: 'issue', quantity: 1400, unit: 'kg', reference: 'ISS-PR-439', note: 'Press line P2 · Job AEV-128', actor: 'Karan Deshmukh', createdAt: iso(142) },
  ],
  issues: [ { id: 'i-01', title: 'DP780 coil stock is below the line-side replenishment threshold', departmentId: 'press', severity: 'High', status: 'Open', createdAt: iso(38) }, { id: 'i-02', title: 'Aster windscreen delivery requires incoming QA release', departmentId: 'stores', severity: 'Medium', status: 'Open', createdAt: iso(24) } ],
  notifications: [
    { id: 'n-01', title: 'Inbound load approaching', detail: 'INB-2608-047 · DP780 steel coil · ETA in 22 minutes', type: 'inbound', read: false, createdAt: iso(4) },
    { id: 'n-02', title: 'Incoming load at Gate 1', detail: 'INB-2608-044 · Aster automotive glass · inspection required', type: 'inbound', read: false, createdAt: iso(26) },
    { id: 'n-03', title: 'DP780 steel below reorder point', detail: '7,400 kg on hand · 9,000 kg line-side threshold', type: 'inventory', read: false, createdAt: iso(38) },
    { id: 'n-04', title: 'End-of-line checks ready', detail: 'Ritesh Sane · Quality & Testing', type: 'quality', read: true, createdAt: iso(64) },
  ],
  audit: [],
  weekly: [ { day: 'Mon', planned: 486, actual: 462 }, { day: 'Tue', planned: 500, actual: 478 }, { day: 'Wed', planned: 510, actual: 489 }, { day: 'Thu', planned: 510, actual: 501 }, { day: 'Fri', planned: 520, actual: 493 }, { day: 'Sat', planned: 360, actual: 347 }, { day: 'Today', planned: 540, actual: 389 } ],
  quality: { firstPassYield: 86 },
})

let state
let queue = Promise.resolve()
let mongoClientPromise
let mongoChangeStream
let mongoChangeStreamPromise
const changeListeners = new Set()
const mongoCollectionName = 'plantState'
const mongoDocumentId = 'sh-industries-pune'

function normalize(data) {
  if (data.organization?.id !== 'sh-industries' || !Array.isArray(data.inbound)) data = initial()
  if (Array.isArray(data.users) && !data.users.some(user => user.id === 'u-guest')) data.users.push({ id: 'u-guest', name: 'Gaurav Vaidya', role: 'guest', departmentId: null, title: 'Read-only guided demo', initials: 'GV', active: true })
  return data
}

async function getMongoCollection() {
  const uri = process.env.MONGODB_URI
  if (!uri) return null
  if (!mongoClientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 10000 })
    mongoClientPromise = client.connect().catch(error => { mongoClientPromise = null; throw error })
  }
  const client = await mongoClientPromise
  return client.db(process.env.MONGODB_DB || 'prodji').collection(mongoCollectionName)
}

async function ensureMongoChangeStream() {
  if (mongoChangeStream || !process.env.MONGODB_URI) return
  if (!mongoChangeStreamPromise) {
    mongoChangeStreamPromise = getMongoCollection().then(collection => {
      const stream = collection.watch([
        { $match: { 'documentKey._id': mongoDocumentId } },
      ])
      stream.on('change', change => {
        if (change.operationType === 'update' || change.operationType === 'insert' || change.operationType === 'replace') {
          for (const listener of changeListeners) listener()
        }
      })
      stream.on('error', error => {
        mongoChangeStream = null
        mongoChangeStreamPromise = null
        console.error('MongoDB change stream stopped:', error.message)
        setTimeout(() => ensureMongoChangeStream().catch(() => {}), 2000).unref?.()
      })
      mongoChangeStream = stream
    }).catch(error => {
      mongoChangeStreamPromise = null
      throw error
    })
  }
  await mongoChangeStreamPromise
}

export async function subscribeToStoreChanges(listener) {
  changeListeners.add(listener)
  try {
    await ensureMongoChangeStream()
  } catch (error) {
    changeListeners.delete(listener)
    throw error
  }
  return () => changeListeners.delete(listener)
}

async function loadMongoData(collection) {
  let document = await collection.findOne({ _id: mongoDocumentId })
  if (!document) {
    const data = normalize(initial())
    try { await collection.insertOne({ _id: mongoDocumentId, version: 0, data, updatedAt: new Date() }) }
    catch (error) { if (error?.code !== 11000) throw error }
    document = await collection.findOne({ _id: mongoDocumentId })
  }
  return normalize(document.data)
}

export async function loadStore() {
  const collection = await getMongoCollection()
  if (collection) return loadMongoData(collection)
  if (state) return state
  await fs.mkdir(dir, { recursive: true })
  try { state = normalize(JSON.parse(await fs.readFile(file, 'utf8'))) }
  catch { state = normalize(initial()) }
  await persist()
  return state
}

async function persist() {
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify(state, null, 2))
  await fs.rename(tmp, file)
}

async function mutateMongo(collection, fn) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const document = await collection.findOne({ _id: mongoDocumentId })
    const working = normalize(structuredClone(document.data))
    const result = await fn(working)
    if (result?.noPersist) return result
    const saved = await collection.updateOne(
      { _id: mongoDocumentId, version: document.version },
      { $set: { data: working, updatedAt: new Date() }, $inc: { version: 1 } },
    )
    if (saved.matchedCount === 1) return result
  }
  throw new Error('The plant data changed repeatedly. Please retry your update.')
}

export async function mutate(fn) {
  const job = queue.then(async () => {
    const collection = await getMongoCollection()
    if (collection) {
      await loadMongoData(collection)
      return mutateMongo(collection, fn)
    }
    await loadStore()
    const result = await fn(state)
    if (!result?.noPersist) await persist()
    return result
  })
  queue = job.catch(() => {})
  return job
}

export async function resetStore() {
  const collection = await getMongoCollection()
  if (collection) {
    const data = normalize(initial())
    await collection.updateOne({ _id: mongoDocumentId }, { $set: { data, updatedAt: new Date() }, $inc: { version: 1 } }, { upsert: true })
    return data
  }
  state = normalize(initial())
  await fs.mkdir(dir, { recursive: true })
  await persist()
  return state
}
