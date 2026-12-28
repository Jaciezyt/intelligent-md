import { useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { Alert } from '@astrafoundry/design/ui'
import { IntelligentMarkdown } from '@intelligent-md/react'
import { createTextAnimation, type TextAnimation } from '../text-animation.ts'
import type { Turn } from './session.ts'

function AnimatedText({ value, update }: { value: string; update: TextAnimation['text'] }) {
  const element = useRef<HTMLSpanElement>(null)
  const previous = useRef('')
  useLayoutEffect(() => {
    update(element.current!, value, previous.current)
    previous.current = value
  }, [value, update])
  return <span ref={element} />
}

const blockStyle = { display: 'block', minWidth: 0, maxWidth: '100%' } as const

function AnimatedMath({ node, display, reveal }: {
  node: ReactNode
  display: boolean
  reveal: TextAnimation['reveal']
}) {
  const element = useRef<HTMLSpanElement>(null)
  const started = useRef<TextAnimation['reveal']>(null)
  useLayoutEffect(() => {
    if (started.current === reveal) return
    started.current = reveal
    reveal(element.current!)
  }, [reveal])
  return <span ref={element} style={display ? blockStyle : undefined}>{node}</span>
}

export function DocumentView({ turn }: { turn: Turn }) {
  const { session } = turn
  const frame = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const animate = useMemo(() => turn.animate ? createTextAnimation() : undefined, [turn])
  return <>
    <IntelligentMarkdown session={session}
      renderText={animate ? value => <AnimatedText value={value} update={animate.text} /> : undefined}
      renderMath={animate ? (node, { display }) => <AnimatedMath node={node} display={display} reveal={animate.reveal} /> : undefined} />
    {turn.error && <Alert className="mt-4">{turn.error}</Alert>}
    {frame.diagnostics.map((d, i) =>
      <Alert key={i} className="mt-4 break-words" tone="danger">{d.code} · {d.message}</Alert>)}
  </>
}
