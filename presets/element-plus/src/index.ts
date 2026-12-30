import {
  definePreset,
  scopePreset,
  type DialectsConfig,
  type ExplicitRegistration,
  type MarkdownRoutes,
  type Preset,
  type PresetScopeOptions
} from '@intelligent-md/runtime'
import { buildDisplayComponents, buildInputComponents, type ElementImageOptions } from './components.ts'
import { createElementSkeletons, type ElementSkeletonLabels } from './skeletons.ts'
import { ElementMarkdownTable, ElementStyledTable } from './table.ts'
import { ElementTaskCheckbox } from './wrappers.ts'

export type ElementComponentName =
  | 'Row'
  | 'Col'
  | 'Divider'
  | 'Image'
  | 'Card'
  | 'Alert'
  | 'Tag'
  | 'Statistic'
  | 'Timeline'
  | 'TimelineItem'
  | 'ProgressBar'
  | 'Slider'
  | 'Checkbox'
  | 'Switch'
  | 'Rate'
  | 'TextField'
  | 'Button'

export type ElementPresetOptions = PresetScopeOptions<ElementComponentName> & {
  layouts?: boolean
  markdown?: boolean | MarkdownRoutes
  dialects?: DialectsConfig
  skeletons?: boolean
  table?: 'el-table' | 'styled' | false
  images?: ElementImageOptions
  labels?: Partial<ElementSkeletonLabels>
}

export function createElementMarkdownRoutes(tableMode: 'el-table' | 'styled' | false = 'el-table'): MarkdownRoutes {
  return {
    hr: 'Divider',
    img: 'Image',
    checkbox: ElementTaskCheckbox,
    ...(tableMode === 'el-table' ? { table: ElementMarkdownTable } : {}),
    ...(tableMode === 'styled' ? { table: ElementStyledTable } : {})
  }
}

export const presetElementPlus = definePreset((options: ElementPresetOptions = {}): Preset<Record<string, ExplicitRegistration>> => {
  const sk = (options.skeletons ?? true) ? createElementSkeletons(options.labels) : undefined
  const components: Record<string, ExplicitRegistration> = {
    ...buildDisplayComponents(options.images, sk),
    ...buildInputComponents(sk)
  }
  const baseMarkdown = options.markdown === false
    ? undefined
    : {
      ...createElementMarkdownRoutes(options.table ?? 'el-table'),
      ...(typeof options.markdown === 'object' ? options.markdown : {})
    }

  return scopePreset({
    name: '@intelligent-md/preset-element-plus',
    components,
    ...(baseMarkdown ? { markdown: baseMarkdown } : {}),
    ...(options.dialects !== undefined ? { dialects: options.dialects } : {}),
    ui: { Text: 'span' },
    layouts: options.layouts ?? false
  }, options)
})

export type { ElementImageOptions } from './components.ts'
export {
  AlertSkeleton,
  ButtonSkeleton,
  CheckboxSkeleton,
  createElementSkeletons,
  defaultElementLabels,
  defaultElementSkeletons,
  ImageSkeleton,
  InputSkeleton,
  ProgressSkeleton,
  RateSkeleton,
  SliderSkeleton,
  StatisticSkeleton,
  SwitchSkeleton,
  type ElementSkeletonLabels,
  type ElementSkeletonSet
} from './skeletons.ts'
export { ElementMarkdownTable, ElementStyledTable } from './table.ts'
export {
  ElementAlertView,
  ElementButtonView,
  ElementProgressBarView,
  ElementSwitchView,
  ElementTaskCheckbox,
  ElementTextFieldView
} from './wrappers.ts'
