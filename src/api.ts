import type { Bootstrap, User } from './types'
const API = '/api'
export const token = { get: () => sessionStorage.getItem('prodji-token'), set: (v:string) => sessionStorage.setItem('prodji-token',v), clear: () => sessionStorage.removeItem('prodji-token') }
export async function request<T>(path:string, options:RequestInit={}):Promise<T> {
  const response=await fetch(`${API}${path}`,{...options,headers:{'Content-Type':'application/json',...(token.get()?{Authorization:`Bearer ${token.get()}`} : {}),...options.headers}})
  const data=await response.json().catch(()=>({error:'The server returned an unreadable response.'}))
  if(!response.ok)throw new Error(data.error||`Request failed (${response.status})`)
  return data as T
}
export const getDemoUsers=()=>request<User[]>('/auth/demo-users')
export const login=(userId:string)=>request<{token:string;user:User}>('/auth/login',{method:'POST',body:JSON.stringify({userId})})
export const getBootstrap=()=>request<Bootstrap>('/bootstrap')
export const postJson=<T,>(path:string,body:unknown)=>request<T>(path,{method:'POST',body:JSON.stringify(body)})
