import { readFileSync } from 'node:fs'
import { URL as FileURL } from 'node:url'

// Fixed test data. The published catalogue is edited by the owner.
export function readSampleStore() {
  return readFileSync(new FileURL('./sample-store.json', import.meta.url), 'utf8')
}
