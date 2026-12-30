import { watch, type Ref } from 'vue'
import { addOpenStreetMap, createLeafletMap } from '@intelligent-md/map/leaflet'
import { lake } from './places.ts'

export function createTourMap(base?: { online: Ref<boolean>; failed: Ref<boolean> }) {
  return createLeafletMap({ lat: 30.26, lng: 120.16 }, (map, L) => {
    const outline = L.polygon(lake, { color: '#2185a0', fillOpacity: 0.5 }).addTo(map)
    if (!base) return
    const { online, failed } = base
    const stop = watch(online, (enabled, _, cleanup) => {
      failed.value = false
      if (!enabled) {
        outline.addTo(map)
        return
      }
      outline.remove()
      const tiles = addOpenStreetMap(map)
      let loaded = false
      const events = {
        tileload() { loaded = true },
        load() {
          failed.value = !loaded
          loaded = false
        }
      }
      tiles.on(events)
      cleanup(() => tiles.off(events).remove())
    }, { immediate: true })
    map.once('unload', stop)
  })
}

export const leafletMap = createTourMap()
