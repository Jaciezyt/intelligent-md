import type { Json } from '@intelligent-md/core'

export type Point = { lat: number; lng: number }
export type Bounds = { southWest: Point; northEast: Point }

const text = { type: 'string', minLength: 1 } as const
const color = { type: 'enum', values: ['blue', 'green', 'red', 'orange', 'purple'] } as const
export type MapColor = typeof color.values[number]
export type MapMarker = Point & { label?: string; color?: MapColor }
export type MapRoute = { points: readonly Point[]; color?: MapColor }
export type MapDrawing = { markers: readonly MapMarker[]; routes: readonly MapRoute[] }
export type MapProps = { place?: string; zoom: number } & Partial<MapDrawing>

const zoom = { type: 'integer', min: 0, max: 18 } as const
export const placeInput = { type: 'object', fields: { place: { ...text, required: true } } } as const
export const point = { type: 'object', fields: {
  lat: { type: 'number', min: -90, max: 90, required: true },
  lng: { type: 'number', min: -180, max: 180, required: true }
} } as const
const markers = {
  type: 'array',
  maxLength: 50,
  items: { type: 'object', fields: { ...point.fields, label: { ...text, maxLength: 80 }, color } }
} as const
const routes = {
  type: 'array',
  maxLength: 8,
  items: {
    type: 'object',
    fields: { points: { type: 'array', items: point, required: true, minLength: 2, maxLength: 128 }, color }
  }
} as const

export const mapContract = {
  contract: {
    content: 'none',
    props: { place: text, zoom: { ...zoom, default: 8 }, markers, routes },
    model: { prop: 'zoom', event: 'zoomChange' },
    events: { zoomChange: zoom }
  },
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
