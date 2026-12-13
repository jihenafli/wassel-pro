import request from 'supertest'

/** Mini client HTTP avec cookie de session + en-tête CSRF, comme le navigateur. */
export class ApiClient {
  private cookies: Record<string, string> = {}
  constructor(private readonly server: any) {}

  private absorb(res: request.Response) {
    for (const c of (res.headers['set-cookie'] as unknown as string[]) ?? []) {
      const [pair] = c.split(';'); const i = pair.indexOf('=')
      this.cookies[pair.slice(0, i)] = pair.slice(i + 1)
    }
  }
  private apply(req: request.Test) {
    const cookie = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ')
    if (cookie) req.set('Cookie', cookie)
    if (this.cookies.csrf_token) req.set('x-csrf-token', this.cookies.csrf_token)
    return req
  }
  async call(method: 'get' | 'post' | 'patch' | 'delete', url: string, body?: any) {
    const req = this.apply((request(this.server) as any)[method](`/api${url}`))
    const res = await (body !== undefined ? req.send(body) : req)
    this.absorb(res)
    return res
  }
  get = (u: string) => this.call('get', u)
  post = (u: string, b: any = {}) => this.call('post', u, b)
  patch = (u: string, b: any = {}) => this.call('patch', u, b)
  del = (u: string) => this.call('delete', u)
  get csrf() { return this.cookies.csrf_token }
  logout() { this.cookies = {} }
}
