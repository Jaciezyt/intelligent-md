import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileExpression } from '@intelligent-md/function-plot/expression'
import { samplePlot, ticks } from '@intelligent-md/function-plot/plot'
import { astraTopic, elementTopic, rekaTopic, richTopic } from '../../playground/shared/fixture.ts'
import { topics as richTopics } from '../../playground/shared/topics.ts'
import { example as elementExample, topics as elementTopics } from '../../playground/element/examples.ts'
import { example as astraExample, topics as astraTopics } from '../../playground/astra/examples.ts'
import { example as rekaExample, topics as rekaTopics } from '../../playground/reka/examples.ts'

test('numeric plot expressions share a grammar and use standard precedence', () => {
  const values = new Map([['a', 2], ['b', -1]])
  for (const [expr, x, expected] of [
    ['-x^2+4x', 2, 4], ['x^2-4*x+3', 2, -1], ['y = (x-1)(x-3)', 3, 0], ['ax^2+bx', 3, 15],
    ['f(x) = a * (x-2)^2+b', 4, 7], ['2^3^2', 0, 512], ['-2^-2', 0, -0.25],
    ['sin(π/2) + cos(pi)', 4, 0], ['2abs(x) + 3sqrt(4)', -2, 10], ['ln(e)+log10(1e2)', 0, 3],
    ['max(x^3,min(1,2))', -2, 1], ['if(x<=0,cos(x),1/x)', 0, 1], ['if(x<0,-1,1)', 4, 1],
    ['atan2(0,1)', 2, 0], ['exp(-x**2)', 0, 1],
    ['cos(x)', Math.PI / 2, 0], ['cos(-3*pi/2)', 0, 0], ['sin(pi)', 0, 0], ['tan(-pi)', 0, 0],
    ['sin(x)', 1e-17, 1e-17], ['cos(x)', Math.PI / 2 + 1e-15, Math.cos(Math.PI / 2 + 1e-15)]
  ] as const) assert.equal(compileExpression(expr, [...values.keys()])(x, values), expected, expr)
  assert.ok(Number.isNaN(compileExpression('sqrt(x)')(-1, values)))
  assert.ok(Number.isNaN(compileExpression('tan(x)')(Math.PI / 2, values)))
})

test('expressions reject non-numeric syntax, unknown names, invalid arity and excess work', () => {
  for (const expr of ['', ' ', 'a*x', 'Math.sin(x)', 'x.f()', 'constructor(x)', 'this', 'x=42', 'x;1',
    'x[0]', 'x?1:0', 'x +', '(x', 'x)', '1.2.3', '1 2', '1e500', 'min(x)', 'sin(x,2)', 'if(x,1)',
    'x+'.repeat(64) + '1', '('.repeat(300) + '1' + ')'.repeat(300)]) {
    assert.throws(() => compileExpression(expr), SyntaxError, expr)
  }
})

test('plot sampling breaks at poles, jumps and domain gaps while retaining steep continuous lines', () => {
  const bounds = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 }
  const values = new Map<string, number>()
  const paths = (sources: string[]) => samplePlot(sources.map(s => {
    const f = compileExpression(s)
    return x => f(x, values)
  }), bounds, 641, 300)!.paths
  const curves = paths(['1/x', '1/(x-0.2137)', 'tan(x)', 'if(x<0,-1,1)', 'sqrt(x^2-1)', '1000*x', 'x^2', 'sqrt(-1)'])
  assert.deepEqual(curves.map(d => d.match(/M/g)?.length ?? 0), [2, 2, 5, 2, 2, 1, 1, 0])
  for (const d of curves) assert.doesNotMatch(d, /NaN|Infinity/)
  const horizontal = samplePlot([() => 2], { xMin: -2, xMax: 2 }, 300, 200)!
  assert.ok(horizontal.yMin < 2 && horizontal.yMax > 2)
  assert.equal(horizontal.X(0), 150)
  assert.equal(horizontal.Y(2), 100)
  assert.deepEqual(ticks(-1, 5, 6), [-1, 0, 1, 2, 3, 4, 5])
  assert.equal(samplePlot([], { ...bounds, xMin: 5 }, 300, 200), undefined)
  assert.equal(samplePlot([], { ...bounds, yMax: -7 }, 300, 200), undefined)
})

test('fixture routes rich, Element Plus, AstraFoundry and Reka UI topics accurately', () => {
  richTopics.forEach(([, prompt], index) => assert.equal(richTopic(prompt), index, prompt))
  assert.equal(richTopic('请用二次函数演示拉格朗日中值定理'), 0)
  assert.equal(richTopic('指数函数'), -1)

  for (const [index, [name, question]] of elementTopics.entries()) {
    assert.equal(elementTopic(name), index, name)
    assert.equal(elementTopic(question), index, question)
    assert.ok(elementExample(index, 'mdx').length > 0)
  }
  for (const [question, name] of [
    ['展示现金流指标', '指标卡'], ['项目周报里的指标', '项目周报'],
    ['杭州西湖地图', '地图'], ['杭州半日游时间线', '杭州行程'], ['滑块控制二次函数', '二次函数']
  ]) assert.equal(elementTopics[elementTopic(question)][0], name)
  assert.equal(elementTopic('其他'), -1)

  for (const [index, [name, question]] of astraTopics.entries()) {
    assert.equal(astraTopic(name), index, name)
    assert.equal(astraTopic(question), index, question)
    assert.ok(astraExample(index, 'mdx').length > 0)
  }
  assert.match(astraExample(astraTopic('讲讲二次函数'), 'mdx'), /<FunctionPlot /)

  for (const [index, [name, question]] of rekaTopics.entries()) {
    assert.equal(rekaTopic(name), index, name)
    assert.equal(rekaTopic(question), index, question)
    assert.ok(rekaExample(index, 'mdc').length > 0)
  }
  assert.match(rekaExample(rekaTopic('画二次函数'), 'mdx'), /<FunctionPlot /)
})
