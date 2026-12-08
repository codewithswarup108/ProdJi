import { server } from '../server/index.js'

// Vercel exports the HTTP server itself so its WebSocket upgrade reaches
// Socket.IO. Express rewrites the regular REST URLs back to their API paths.
export default server
