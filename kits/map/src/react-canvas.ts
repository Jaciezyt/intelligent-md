import { createElement as h, useEffect, useRef } from 'react'
import { mountMap, type MapCanvasProps, type MapFactory } from './adapter.ts'

export function createMapCanvas(create: MapFactory) {
  return function SdkMapCanvas(props: MapCanvasProps) {
    const root = useRef<HTMLDivElement | null>(null)
    const latest = useRef(props)
    latest.current = props
    useEffect(() => {
      if (root.current) return mountMap(root.current, create, () => latest.current)
    }, [props.signal])
    return h('div', { ref: root, style: { height: '260px', position: 'relative' }, 'aria-label': '行程地图' })
  }
}
