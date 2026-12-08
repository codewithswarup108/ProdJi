import { server } from '../server/index.js'

// Keep the Socket.IO upgrade on its own Vercel function route so the edge
// can bind the upgrade request to the function that owns the HTTP server.
export default server
