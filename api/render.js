const backend = 'https://inventory-black.onrender.com'
const cookiePrefix = 'first_computer_api_'
const methods = ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE']
const resourcePattern = /^(?:auth|master|entries)\/[a-z0-9-]+(?:\/[a-z0-9-]+)?$/i

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const method = req.method
  if (!methods.includes(method)) {
    res.setHeader('Allow', methods.join(', '))
    return res.status(405).json({ message: 'Method not allowed.' })
  }

  const readOnly = method === 'GET' || method === 'HEAD'
  if (!readOnly && req.headers.origin !== 'https://' + req.headers.host) {
    return res.status(403).json({ message: 'Request origin is not allowed.' })
  }

  const resource = req.query.resource
  if (typeof resource !== 'string' || !resourcePattern.test(resource)) {
    return res.status(404).json({ message: 'API route not found.' })
  }

  const url = new URL('/api/' + resource, backend)
  for (const key of ['search', 'ordering', 'page', 'pageSize']) {
    if (typeof req.query[key] === 'string') url.searchParams.set(key, req.query[key])
  }

  const headers = new Headers({ Accept: 'application/json' })
  for (const key of ['authorization', 'x-csrftoken', 'content-type']) {
    if (typeof req.headers[key] === 'string') headers.set(key, req.headers[key])
  }
  const cookies = (req.headers.cookie ?? '').split(';').map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(cookiePrefix))
    .map((cookie) => cookie.slice(cookiePrefix.length))
  if (cookies.length) headers.set('Cookie', cookies.join('; '))
  if (!readOnly) headers.set('Origin', backend)

  let body
  if ((method === 'POST' || method === 'PATCH') && req.body != null) {
    body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
  }

  try {
    const upstream = await fetch(url, {
      method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(14000),
    })
    const responseCookies = upstream.headers.getSetCookie().map((cookie) =>
      cookiePrefix + cookie.replace(/;\s*Domain=[^;]*/gi, ''),
    )
    if (responseCookies.length) res.setHeader('Set-Cookie', responseCookies)
    const contentType = upstream.headers.get('Content-Type')
    if (contentType) res.setHeader('Content-Type', contentType)
    res.status(upstream.status)
    if (method === 'HEAD' || upstream.status === 204) return res.end()
    return res.end(Buffer.from(await upstream.arrayBuffer()))
  } catch {
    return res.status(502).json({ message: 'Could not reach the inventory API. Try again shortly.' })
  }
}
