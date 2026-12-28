export const names = {
  wing400: '747-400 翼梢小翼',
  wing8: '747-8 翼尖与机身',
  engine400: '747-400 发动机后缘',
  engine8: '747-8 锯齿形发动机后缘',
  terminal: 'T3 停机位示意',
  plan: 'T3 分区图',
  aerial: 'T3 航站楼航拍',
  riemann: '黎曼猜想主题插画'
}
export type ImageKey = keyof typeof names
export const assets = Object.fromEntries(Object.entries(names).map(([key, alt]) =>
  [key, { src: new URL(`./media/${key}.jpg`, import.meta.url).href, alt }]))
