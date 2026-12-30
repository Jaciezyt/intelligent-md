import { withDrawing, type Pixel } from './overlay.ts'
import { googleProjection, appleProjection, type GoogleOverlay, type RegionEvents } from './projections.ts'
import type { MapAdapter } from './adapter.ts'
import type { Point } from './contract.ts'

export type { MapColor, MapDrawing, MapMarker, MapProps, MapRoute } from './contract.ts'
export type { MapAdapter, MapController, MapFactory } from './adapter.ts'

// Only the SDK surface used by the adapters is required. Loading, authorization
// and sharing an SDK between maps are owned by the host, outside the document.
type ProviderOptions<Sdk> = {
  center: Point
  load: (signal?: AbortSignal) => Sdk | Promise<Sdk>
}

type LngLat = [lng: number, lat: number]

function lngLat({ lat, lng }: Point): LngLat {
  return [lng, lat]
}

function zoomLevel(value: number) {
  return Math.max(0, Math.min(18, Math.round(value)))
}

function provider<Sdk>(
  { load }: ProviderOptions<Sdk>,
  mount: (sdk: Sdk, el: HTMLElement, zoom: number) => MapAdapter
) {
  return async (el: HTMLElement, zoom: number, signal?: AbortSignal): Promise<MapAdapter> => {
    signal?.throwIfAborted()
    const sdk = await load(signal)
    signal?.throwIfAborted()
    const adapter = mount(sdk, el, zoomLevel(zoom))
    const subscriptions = new Set<() => void>()
    let destroyed = false
    return {
      ...adapter,
      getZoom: () => zoomLevel(adapter.getZoom()),
      setZoom: value => adapter.setZoom(zoomLevel(value)),
      onZoomEnd(listener) {
        const stop = adapter.onZoomEnd(listener)
        subscriptions.add(stop)
        return () => {
          if (subscriptions.delete(stop)) stop()
        }
      },
      destroy() {
        if (destroyed) return
        destroyed = true
        try {
          for (const stop of subscriptions) stop()
        } finally {
          subscriptions.clear()
          adapter.destroy()
        }
      }
    }
  }
}

type GoogleMaps = {
  OverlayView?: new () => GoogleOverlay
  Map: new (el: HTMLElement, options: {
    center: Point
    zoom: number
    minZoom: number
    maxZoom: number
    mapId?: string
  }) => {
    getZoom(): number | undefined
    setZoom(value: number): void
    panTo(point: Point): void
    fitBounds(bounds: { south: number; west: number; north: number; east: number }): void
    addListener(event: 'idle', listener: () => void): { remove(): void }
    unbindAll(): void
  }
  event?: { trigger(instance: object, event: string): void }
}

export function createGoogleMap(options: ProviderOptions<GoogleMaps> & { mapId?: string }) {
  return provider(options, (maps, el, zoom) => {
    const map = new maps.Map(el, { center: options.center, zoom, minZoom: 0, maxZoom: 18, mapId: options.mapId })
    const adapter: MapAdapter = {
      getZoom: () => map.getZoom() ?? zoom,
      setZoom: value => map.setZoom(value),
      panTo: point => map.panTo(point),
      fitBounds({ southWest: sw, northEast: ne }) {
        map.fitBounds({ south: sw.lat, west: sw.lng, north: ne.lat, east: ne.lng })
      },
      onZoomEnd(listener) {
        const handle = map.addListener('idle', listener)
        return () => handle.remove()
      },
      resize: () => maps.event?.trigger(map, 'resize'),
      destroy() {
        map.unbindAll()
        el.replaceChildren()
      }
    }
    const { OverlayView } = maps
    if (!OverlayView) return adapter
    return withDrawing(el, adapter, refresh => googleProjection(new OverlayView(), map, refresh))
  })
}

type ZoomEvents<T extends string = never> = {
  on(event: 'zoomend' | T, listener: () => void): void
  off(event: 'zoomend' | T, listener: () => void): void
}

function subscribe(map: ZoomEvents, listener: () => void) {
  map.on('zoomend', listener)
  return () => map.off('zoomend', listener)
}

type MapboxGL = {
  Map: new (options: {
    container: HTMLElement
    accessToken: string
    style: string
    center: LngLat
    zoom: number
    minZoom: number
    maxZoom: number
    trackResize: boolean
  }) => ZoomEvents<'move'> & {
    project(point: LngLat): Pixel
    getZoom(): number
    setZoom(value: number): void
    setCenter(center: LngLat): void
    fitBounds(bounds: [LngLat, LngLat], options: { animate: boolean }): void
    resize(): void
    remove(): void
  }
}

export function createMapboxMap(options: ProviderOptions<MapboxGL> & { accessToken: string; style?: string }) {
  return provider(options, (sdk, el, zoom) => {
    if (!options.accessToken?.trim()) throw new Error('Mapbox access token is required')
    const map = new sdk.Map({
      container: el,
      accessToken: options.accessToken,
      style: options.style ?? 'mapbox://styles/mapbox/standard',
      center: lngLat(options.center),
      zoom,
      minZoom: 0,
      maxZoom: 18,
      trackResize: false
    })
    return withDrawing(el, {
      getZoom: () => map.getZoom(),
      setZoom: value => map.setZoom(value),
      panTo: point => map.setCenter(lngLat(point)),
      fitBounds({ southWest, northEast }) {
        map.fitBounds([lngLat(southWest), lngLat(northEast)], { animate: false })
      },
      onZoomEnd: listener => subscribe(map, listener),
      resize: () => map.resize(),
      destroy: () => map.remove()
    }, refresh => {
      map.on('move', refresh)
      return {
        project: point => map.project(lngLat(point)),
        disconnect: () => map.off('move', refresh)
      }
    })
  })
}

type AMapSDK = {
  Bounds: new (southWest: LngLat, northEast: LngLat) => object
  Map: new (el: HTMLDivElement, options: {
    center: LngLat
    zoom: number
    zooms: [number, number]
    resizeEnable: boolean
    mapStyle?: string
  }) => ZoomEvents<'mapmove' | 'zoomchange'> & {
    lngLatToContainer(point: LngLat): Pixel
    getZoom(): number
    setZoom(value: number, immediately: boolean): void
    setCenter(center: LngLat, immediately: boolean): void
    setBounds(bounds: object, immediately: boolean): void
    resize?(): void
    destroy(): void
  }
}

export function createAMap(options: ProviderOptions<AMapSDK> & { mapStyle?: string }) {
  return provider(options, (sdk, el, zoom) => {
    const map = new sdk.Map(el as HTMLDivElement, {
      center: lngLat(options.center),
      zoom: Math.max(2, zoom),
      zooms: [2, 18],
      resizeEnable: true,
      mapStyle: options.mapStyle
    })
    return withDrawing(el, {
      getZoom: () => map.getZoom(),
      setZoom: value => map.setZoom(Math.max(2, value), true),
      panTo: point => map.setCenter(lngLat(point), true),
      fitBounds({ southWest, northEast }) {
        map.setBounds(new sdk.Bounds(lngLat(southWest), lngLat(northEast)), true)
      },
      onZoomEnd: listener => subscribe(map, listener),
      resize: () => map.resize?.(),
      destroy: () => map.destroy()
    }, refresh => {
      map.on('mapmove', refresh)
      map.on('zoomchange', refresh)
      return {
        project: point => map.lngLatToContainer(lngLat(point)),
        disconnect() {
          map.off('mapmove', refresh)
          map.off('zoomchange', refresh)
        }
      }
    })
  })
}

type Coordinate = { latitude: number; longitude: number; toMapPoint(): Pixel }
type MapRect = { origin: { x: number; y: number }; size: { width: number; height: number } }
type MapKit = {
  Coordinate: new (latitude: number, longitude: number) => Coordinate
  MapRect: new (x: number, y: number, width: number, height: number) => MapRect
  Map: new (el: HTMLElement, options: { visibleMapRect: MapRect; isRotationEnabled: boolean }) => RegionEvents & {
    center: Coordinate
    visibleMapRect: MapRect
    convertCoordinateToPointOnPage(coordinate: Coordinate): Pixel
    destroy(): void
  }
}

export function createAppleMap(options: ProviderOptions<MapKit>) {
  return provider(options, (sdk, el, zoom) => {
    const coordinate = (point: Point) => new sdk.Coordinate(point.lat, point.lng)
    // MapKit's projected world is one unit wide. Match a 256px tile at zoom 0.
    function viewport(center: Coordinate, value: number) {
      const { x, y } = center.toMapPoint()
      const scale = 256 * 2 ** value
      const width = el.clientWidth / scale
      const height = el.clientHeight / scale
      return new sdk.MapRect(x - width / 2, y - height / 2, width, height)
    }
    const map = new sdk.Map(el, { visibleMapRect: viewport(coordinate(options.center), zoom), isRotationEnabled: false })
    return withDrawing(el, {
      getZoom: () => Math.log2(el.clientWidth / (256 * map.visibleMapRect.size.width)),
      setZoom(value) {
        map.visibleMapRect = viewport(map.center, value)
      },
      panTo(point) {
        map.center = coordinate(point)
      },
      fitBounds({ southWest, northEast }) {
        const sw = coordinate(southWest).toMapPoint()
        const ne = coordinate(northEast).toMapPoint()
        map.visibleMapRect = new sdk.MapRect(sw.x, ne.y, ne.x - sw.x, sw.y - ne.y)
      },
      onZoomEnd(listener) {
        map.addEventListener('region-change-end', listener)
        return () => map.removeEventListener('region-change-end', listener)
      },
      resize() { /* MapKit JS observes its container. */ },
      destroy: () => map.destroy()
    }, refresh => appleProjection(el, map, p => map.convertCoordinateToPointOnPage(coordinate(p)), refresh))
  })
}
