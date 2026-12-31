import { use } from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'
import { defineComponent, h, type PropType } from 'vue'
import VChart from 'vue-echarts'

use([BarChart, LineChart, PieChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer])

export default defineComponent({
  name: 'ElementChartCanvas',
  inheritAttrs: false,
  props: {
    option: { type: Object as PropType<EChartsOption>, required: true },
    height: { type: Number, default: 300 },
    autoresize: { type: Boolean, default: true }
  },
  setup: props => () => h(VChart, {
    class: 'imd-el-chart',
    option: props.option,
    autoresize: props.autoresize,
    style: { height: `${props.height}px` }
  })
})
