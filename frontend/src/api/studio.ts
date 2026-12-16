import { request } from './client'

export type Location = {
  address: string | null
  address_note: string | null
  waze_url: string | null
  maps_url: string | null
  teacher_name?: string | null
}

export const studioApi = {
  location: () => request<Location>('/studio/location'),
  setLocation: (address: string, address_note: string) =>
    request<Location>('/studio/location', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address, address_note }) }),
}
