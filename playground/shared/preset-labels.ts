export const zhCodeLabels = {
  writing: '编写中',
  ready: '就绪',
  copy: '复制代码',
  copied: '已复制'
}

export const zhPlotLabels = {
  parameter: (name: string) => '系数 ' + name,
  parameterInput: (name: string) => '输入系数 ' + name
}

export const zhAstraLabels = {
  value: '数值',
  progress: '进度',
  meter: '用量',
  increment: '增加',
  decrement: '减少',
  ...zhPlotLabels
}
