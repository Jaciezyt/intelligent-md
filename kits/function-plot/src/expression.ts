import type { expressionSyntax } from './contract.ts'

// A bounded numeric grammar. Model text never becomes JavaScript, property
// access, or a callable supplied by the document.
type Values = ReadonlyMap<string, number>
type Formula = (x: number, values: Values) => number
// At exact multiples of the plot's π/2 constant, remove floating-point
// residue (e.g. cos(π/2) ≈ 6e-17). Preserve genuinely small nonzero inputs.
const sin = (n: number) => n % Math.PI === 0 ? 0 : Math.sin(n)
const cos = (n: number) => Math.abs(n % Math.PI) === Math.PI / 2 ? 0 : Math.cos(n)
function tan(n: number): number {
  if (Math.abs(cos(n)) < 1e-14) return NaN
  return n % Math.PI === 0 ? 0 : Math.tan(n)
}

type Syntax = typeof expressionSyntax
type Unary = (n: number) => number
type Binary = (a: number, b: number) => number
type Compare = (a: number, b: number) => boolean

// Type-check the evaluator against the function names published to providers.
const unary = new Map(Object.entries({
  sin,
  cos,
  tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign
} satisfies Record<Syntax['unary'][number], Unary>))

const binary = new Map(Object.entries({
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  atan2: Math.atan2
} satisfies Record<Syntax['binary'][number], Binary>))

const comparisons = new Map(Object.entries({
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '>': (a, b) => a > b,
  '>=': (a, b) => a >= b,
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b
} satisfies Record<Syntax['comparisons'][number], Compare>))

function invalid(): never {
  throw new SyntaxError('表达式不符合函数图语法')
}

function tokenize(input: string, parameters: readonly string[]): string[] {
  if (input.length > 256) invalid()
  const source = input.toLowerCase().replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/, '')
    .replaceAll('π', 'pi').replaceAll('−', '-').replace(/[×·]/g, '*').replaceAll('÷', '/')
  const token = /\s+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+(?:10|2)?|\*\*|[<>!=]=|[()+*/^,<>-]/gy
  const tokens: string[] = []
  while (token.lastIndex < source.length) {
    const part = token.exec(source)?.[0] ?? invalid()
    // Common coefficients, e.g. ax^2 + bx + c, are implicit products.
    // Never split a built-in name such as max into parameter letters.
    if (/^[a-z]x$/.test(part) && parameters.includes(part[0])) tokens.push(part[0], 'x')
    else if (part.trim()) tokens.push(part)
    if (tokens.length > 128) invalid()
  }
  return tokens
}

function parseCall(name: string, parseArg: () => Formula, expect: (symbol: string) => void): Formula {
  expect('(')
  const first = parseArg()
  const fn = unary.get(name)
  if (fn) {
    expect(')')
    return (x, values) => fn(first(x, values))
  }
  expect(',')
  const second = parseArg()
  if (name === 'if') {
    expect(',')
    const third = parseArg()
    expect(')')
    return (x, values) => first(x, values) ? second(x, values) : third(x, values)
  }
  const pair = binary.get(name) ?? invalid()
  expect(')')
  return (x, values) => pair(first(x, values), second(x, values))
}

export function compileExpression(input: string, parameters: readonly string[] = []): Formula {
  const tokens = tokenize(input, parameters)
  let pos = 0
  const take = (symbol: string) => {
    if (tokens[pos] !== symbol) return false
    pos++
    return true
  }
  const expect = (symbol: string) => {
    if (!take(symbol)) invalid()
  }

  function primary(): Formula {
    if (take('(')) {
      const inner = expression()
      expect(')')
      return inner
    }
    const name = tokens[pos++] ?? invalid()
    const number = Number(name)
    if (Number.isFinite(number)) return () => number
    if (name === 'x') return x => x
    if (name === 'pi') return () => Math.PI
    if (name === 'e') return () => Math.E
    if (parameters.includes(name)) return (_, values) => values.get(name) ?? NaN
    return parseCall(name, expression, expect)
  }

  // Exponentiation associates right and binds more tightly than unary minus.
  function signed(): Formula {
    if (take('+')) return signed()
    if (take('-')) {
      const operand = signed()
      return (x, values) => -operand(x, values)
    }
    const base = primary()
    if (!take('^') && !take('**')) return base
    const exponent = signed()
    return (x, values) => base(x, values) ** exponent(x, values)
  }

  function product(): Formula {
    let result = signed()
    while (pos < tokens.length) {
      const divide = take('/')
      // Juxtaposition supports 2x, 3sin(x), and (x+1)(x-1).
      if (!divide && !take('*') && !/^[a-z(]/.test(tokens[pos])) break
      const left = result
      const right = signed()
      result = divide ? (x, v) => left(x, v) / right(x, v) : (x, v) => left(x, v) * right(x, v)
    }
    return result
  }

  function sum(): Formula {
    let result = product()
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const add = tokens[pos++] === '+'
      const left = result
      const right = product()
      result = add ? (x, v) => left(x, v) + right(x, v) : (x, v) => left(x, v) - right(x, v)
    }
    return result
  }

  function expression(): Formula {
    const left = sum()
    const compare = comparisons.get(tokens[pos])
    if (!compare) return left
    pos++
    const right = sum()
    return (x, v) => Number(compare(left(x, v), right(x, v)))
  }

  const formula = expression()
  if (pos !== tokens.length) invalid()
  return formula
}
