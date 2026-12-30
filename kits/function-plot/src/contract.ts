import type { Shape } from '@intelligent-md/core'

export const parameterNames = [...'abcdefghijklmnopqrstuvwxyz'].filter(name => name !== 'e' && name !== 'x')
export const expressionSyntax = {
  variable: 'x',
  constants: ['pi', 'e'],
  operators: ['+', '-', '*', '/', '^'],
  unary: ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sqrt', 'cbrt', 'abs',
    'exp', 'ln', 'log', 'log10', 'log2', 'floor', 'ceil', 'round', 'sign'],
  binary: ['min', 'max', 'pow', 'atan2'],
  conditional: 'if(x<0,-x,x)',
  comparisons: ['<', '<=', '>', '>=', '==', '!=']
} as const

const text = { type: 'string', maxLength: 512 } as const
const title = { ...text, minLength: 1, required: true } as const
const coordinate = { type: 'number', min: -1e9, max: 1e9 } as const
const requiredNumber = { ...coordinate, required: true } as const
const array = (items: Shape, maxLength = 12): Shape => ({ type: 'array', minLength: 1, maxLength, items, required: true })
const object = (fields: Record<string, Shape>): Shape => ({ type: 'object', fields })

export const functionPlotPreview = { partial: true, atomic: ['curves.expression', 'parameters'] } as const

export type FunctionPlotLabels = {
  parameter?: (name: string) => string
  parameterInput?: (name: string) => string
}

export const functionPlotContract = {
  contract: {
    content: 'none',
    props: {
      title: text,
      xMin: { ...coordinate, default: -5 },
      xMax: { ...coordinate, default: 5 },
      yMin: coordinate,
      yMax: coordinate,
      cursor: coordinate,
      curves: array(object({ expression: { ...title, maxLength: 256 }, label: text }), 4),
      parameters: { ...array(object({
        name: { type: 'enum', values: parameterNames, required: true },
        min: requiredNumber,
        max: requiredNumber,
        value: requiredNumber,
        step: { ...coordinate, min: 1e-9 }
      }), 6), required: false }
    }
  }
} as const
