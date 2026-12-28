import { placeInput, point, type Point } from '@intelligent-md/map/contract'
import type { Services } from '@intelligent-md/runtime'

export const places = new Map<string, Point>([['杭州', { lat: 30.27, lng: 120.15 }], ['西湖', { lat: 30.25, lng: 120.14 }]])

// Schematic shoreline shared by the two offline examples.
export const lake = [
  [30.266, 120.139], [30.264, 120.146], [30.259, 120.154], [30.248, 120.155],
  [30.243, 120.15], [30.235, 120.15], [30.232, 120.137], [30.237, 120.133],
  [30.241, 120.134], [30.242, 120.128], [30.24, 120.123], [30.25, 120.124],
  [30.258, 120.12], [30.26, 120.133], [30.256, 120.139], [30.257, 120.144],
  [30.26, 120.138]
].map(([lat, lng]) => ({ lat, lng }))

export const geocode = {
  input: placeInput,
  output: point,
  run(input) {
    const position = places.get((input as { place: string }).place)
    if (!position) throw new Error('PLACE_NOT_FOUND')
    return position
  }
} satisfies Services['geocode']
