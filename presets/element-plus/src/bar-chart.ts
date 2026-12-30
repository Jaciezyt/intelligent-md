import { use } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { defineComponent, h } from 'vue'
import VChart from 'vue-echarts'

use([BarChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer])

export default defineComponent({
  name: 'ElementBarChart',
  setup: () => () => h(VChart, { class: 'imd-el-chart' })
})
