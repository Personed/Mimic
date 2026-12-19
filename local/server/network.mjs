import { isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'

export function privateIP(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
}

export function candidates(interfaces) {
  const result = []
  for (const [name, entries] of Object.entries(interfaces)) {
    if (/virtual|^veth|^br-|bridge|^utun|docker|^tun|vmware|vbox|tailscale|vpn|^wg|wsl/i.test(name)) continue
    for (const { internal, address } of entries ?? []) {
      if (!internal && privateIP(address)) result.push({ name, address })
    }
  }
  return result.sort((a, b) => +/wi-?fi|^wl/i.test(b.name) - +/wi-?fi|^wl/i.test(a.name))
}

export function network(explicit) {
  if (explicit) {
    if (!privateIP(explicit)) throw Error('MIMIC_HOST deve ser um IPv4 privado do computador.')
    return explicit
  }
  return adapters()[0]?.address
}

export function adapters() {
  try { return candidates(networkInterfaces()) }
  catch { return [] }
}
