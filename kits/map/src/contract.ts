import type { Json } from '@intelligent-md/core'

export type Point = { lat: number; lng: number }
export type Bounds = { southWest: Point; northEast: Point }

const text = { type: 'string', minLength: 1 } as const
const zoom = { type: 'integer', min: 0, max: 18 } as const
export const placeInput = { type: 'object', fields: { place: { ...text, required: true } } } as const
export const point = { type: 'object', fields: {
  lat: { type: 'number', min: -90, max: 90, required: true },
  lng: { type: 'number', min: -180, max: 180, required: true }
} } as const
export const mapContract = {
  contract: { content: 'none', props: { place: text, zoom: { ...zoom, default: 8 } }, model: { prop: 'zoom', event: 'zoomChange' }, events: { zoomChange: zoom } },
  actions: { flyTo: placeInput, fitBounds: { type: 'object', fields: {
    southWest: { ...point, required: true },
    northEast: { ...point, required: true }
  } } },
  services: ['geocode'],
  requires: { props: { place: ['geocode'] }, actions: { flyTo: ['geocode'] } }
} as const

export function mapFallback(props: Readonly<Record<string, Json>>): string {
  return typeof props.place === 'string' && props.place ? props.place : '地图不可用'
}
