import app from '../server/index.js'

export default function handler(req, res) {
  // Vercel rewrites every API URL through this single function to stay within
  // the Hobby plan's function limit. Restore the original Express route path.
  const route = req.query?.__prodji_path
  if (typeof route === 'string') {
    const query = new URL(req.url, 'http://localhost').searchParams
    query.delete('__prodji_path')
    const suffix = query.size ? `?${query.toString()}` : ''
    req.url = `/api/${route.replace(/^\/+/, '')}${suffix}`
  }
  return app(req, res)
}
