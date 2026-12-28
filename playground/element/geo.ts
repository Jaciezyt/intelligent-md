import { registerMap, use } from 'echarts/core'
import { ScatterChart } from 'echarts/charts'
import { GeoComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { lake } from '../places.ts'

use([ScatterChart, GeoComponent, SVGRenderer])
registerMap('west-lake', {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature',
    properties: { name: '西湖' },
    geometry: { type: 'Polygon', coordinates: [[...lake, lake[0]].map(({ lat, lng }) => [lng, lat])] }
  }]
})

export { default } from 'vue-echarts'
