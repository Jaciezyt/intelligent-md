import type { ImageKey } from './media.ts'

export type Format = 'mdx' | 'mdc'
export const feedbackDevice = {
  label: '使用设备',
  placeholder: '请选择使用设备',
  bind: 'device',
  options: [
    { label: '电脑', value: 'desktop' },
    { label: '手机', value: 'phone' },
    { label: '平板', value: 'tablet' }
  ]
}

export const topics = [
  ['中值定理', '用可拖动的函数图解释拉格朗日中值定理。', 'mean-value'],
  ['柱状图', '用分组柱状图对比 1、2、4、8 线程的 Python 耗时，用示例数据。', 'bars'],
  ['指标卡', '用一张指标卡和红色流程图解释房企的现金流压力，用示例数据。', 'metrics'],
  ['飞机对比', '用图片对比 747-400 和 747-8 的翼尖和发动机。', 'aircraft'],
  ['航站楼', '用拼图相册介绍机场 T3 航站楼的布局。', 'terminal'],
  ['数学证明', '用徽标、图文卡和流程图说明数学难题和 Lean 验证过程。', 'proof'],
  ['地图', '用可调缩放的杭州地图和定位按钮带我去西湖。', 'map'],
  ['二次函数', '讲讲二次函数', 'quadratic'],
  ['函数对比', '把正弦和余弦画在同一张图上，比较它们的周期和相位。', 'functions']
] as const

type Step = { title: string; detail?: string; badge?: string; tone?: string }
type Photo = { image: ImageKey; title: string; caption?: string }
export type Bars = { title: string; unit: string; labels: string[]; series: { name: string; values: number[] }[] }

// Shared rich topic text and datasets. Each UI library provides its own Markup adapter.
export type Markup = {
  stack: (items: string[]) => string
  grid: (items: string[]) => string
  card: (title: string, body: string) => string
  interval: (a: number, b: number) => string
  flow: (data: { steps: Step[]; tone?: string }) => string
  bars: (data: Bars) => string
  metrics: (data: { title: string; note: string; source: string; metrics: { label: string; value: number; tone?: string }[] }) => string
  gallery: (data: { items: Photo[]; layout?: string }) => string
  badge: (label: string, body: string) => string
  feature: (data: { image: ImageKey; title: string; description: string; value: number; note: string }) => string
  quadratic: (title: string) => string
  trig: (title: string) => string
  map: () => string
}

export function renderExample(index: number, ui: Markup) {
  switch (index) {
    case 0: return meanValue(ui)
    case 1: return [
      '## 多线程能节省多少时间？',
      '下图使用演示数据，耗时越低越好。点按柱子查看数值，点图例切换系列。',
      ui.bars({ title: '同一任务的执行耗时', unit: '秒', labels: ['1 线程', '2 线程', '4 线程', '8 线程'], series: [{ name: '普通 Python', values: [1.91, 1.89, 1.86, 1.9] }, { name: 'Free-threaded', values: [1.9, 0.92, 0.54, 0.48] }] })
    ].join('\n\n')
    case 2: return [
      ui.metrics({ title: '第三季度财务情况 · 示例', metrics: [
        { label: '有息负债', value: 3488.3, tone: 'red' }, { label: '货币资金', value: 524.5 },
        { label: '前三季度净亏损', value: 239.4, tone: 'red' }, { label: '经营现金净流出', value: 22.2, tone: 'red' }
      ], note: '仅用于演示指标排版和因果关系。', source: '截图示例数据' }),
      '### 压力如何传导？',
      ui.flow({ tone: 'red', steps: [
        { title: '市场需求下降', detail: '销售放缓，去化周期延长' }, { title: '高杠杆扩张遇阻', detail: '存量项目仍需投入' },
        { title: '回款减少，资产减值', detail: '经营现金流恶化' }, { title: '偿债能力下降' }, { title: '贷款展期、资产处置、债务重组' }
      ] })
    ].join('\n\n')
    case 3: return [
      '### 1. 看翼尖',
      ui.gallery({ items: [
        { image: 'wing400', title: '747-400（744）', caption: '翼尖有向上翘起的垂直小翼。' },
        { image: 'wing8', title: '747-8（748）', caption: '翼尖向后延伸，没有垂直小翼。' }
      ] }),
      '### 2. 看发动机尾部',
      ui.gallery({ items: [
        { image: 'engine400', title: '744', caption: '发动机短舱尾缘比较平滑。' },
        { image: 'engine8', title: '748', caption: '短舱后缘有明显的锯齿形结构。' }
      ] })
    ].join('\n\n')
    case 4: return ['## 从空中看 T3 航站楼', ui.gallery({ layout: 'mosaic', items: [
      { image: 'terminal', title: '停机位与滑行道' }, { image: 'plan', title: '航站楼分区' }, { image: 'aerial', title: '航站楼俯视图' }
    ] }), '点开图片，可用左右方向键切换视角。'].join('\n\n')
    case 5: return [
      '## 数学证明如何由机器检查？',
      ui.badge('形式化验证', '把论证写成可逐步检查的证明。'),
      ui.feature({ image: 'riemann', title: '千禧年大奖难题', description: '黎曼猜想是其中一项。', value: 1000000, note: '示例奖金额。下图说明一般验证流程。' }),
      ui.flow({ steps: [{ title: '数学问题', detail: '选定要证明的命题' }, { title: 'LLM / AI Agent', detail: '生成 Lean 定义和证明代码' },
        { title: 'Lean Kernel', detail: '独立检查证明项的类型' }, { title: '获得机器可检查的形式化证明', tone: 'green', badge: '验证通过' }] })
    ].join('\n\n')
    case 7: return [
      '## 二次函数',
      '形如 $y=ax^2+bx+c$ 且 $a\\ne 0$ 的函数叫作二次函数。它的图像是一条**抛物线**。',
      ui.quadratic('改变开口方向和宽度'),
      '在图上移动或点按取值。拖动 $a$，正值时开口向上，负值时开口向下。$|a|$ 越大，开口越窄。调到 $0$ 时，图像变成直线 $y=-1$，不再是二次函数。',
      '### 从式子读出图像',
      '取初始值 $a=1$，同一个函数可以写成三种形式。',
      '$$\ny=x^2-4x+3=(x-2)^2-1=(x-1)(x-3)\n$$',
      '- **顶点**为 $(2,-1)$。因为 $(x-2)^2\\ge 0$，所以最小值为 $-1$。\n- **对称轴**为 $x=2$。离它一样远的两个点，函数值相等。\n- **零点**是 $x_1=1$ 和 $x_2=3$。它们正好在对称轴的两侧。'
    ].join('\n\n')
    case 8: return [
      '## 正弦与余弦',
      '两条曲线的振幅均为 $1$，周期均为 $2\\pi$。沿着横轴移动取值，在同一个 $x$ 处比较两个函数。',
      ui.trig('同一坐标系中的两条曲线'),
      '把正弦曲线向左平移 $\\frac{\\pi}{2}$ 就得到余弦曲线，因为 $\\cos x=\\sin(x+\\frac{\\pi}{2})$。'
    ].join('\n\n')
    default: return ['## 杭州 · 西湖漫游', '离线示意图，支持拖动、缩放与定位。', ui.map()].join('\n\n')
  }
}

function meanValue(ui: Markup) {
  return ui.stack([
    ui.card('一句话理解', [
      '若 $f(x)$ 在闭区间 $[a,b]$ 上连续，在开区间 $(a,b)$ 内可导，则至少存在一点 $c\\in(a,b)$，使得',
      "$$\nf'(c)=\\frac{f(b)-f(a)}{b-a}\n$$",
      '也就是说，曲线上至少有一处切线与连接两端点的割线平行。'
    ].join('\n\n')),
    ui.card('几何示意图', [
      ui.interval(4, 6),
      '以 $f(x)=6-0.17x^2$ 为例。拖动端点，观察绿色切线与灰色割线。'
    ].join('\n')),
    ui.grid([
      ui.card('定理条件', '- $a < b$\n- $f$ 在 $[a,b]$ 上连续\n- $f$ 在 $(a,b)$ 内可导'),
      ui.card('定理结论', "存在 $c\\in(a,b)$，使瞬时变化率 $f'(c)$ 等于整个区间的平均变化率。")
    ]),
    ui.card('证明思路', ui.flow({ steps: [
      { badge: '1', title: '减去割线', detail: '令 $k=\\frac{f(b)-f(a)}{b-a}$，构造 $g(x)=f(x)-f(a)-k(x-a)$。' },
      { badge: '2', title: '应用罗尔定理', detail: '因为 $g(a)=g(b)=0$，所以存在 $c\\in(a,b)$ 使 $g^{\\prime}(c)=0$。' },
      { badge: '3', title: '得到结论', detail: '由 $g^{\\prime}(c)=f^{\\prime}(c)-k$ 得 $f^{\\prime}(c)=k$。', tone: 'green' }
    ] })),
    ui.card('为什么图中的切点在中间？',
      '对这个二次函数，取 $c=\\frac{a+b}{2}$ 就能满足中值定理。换成一般函数，$c$ 未必是中点，也未必唯一。')
  ])
}
