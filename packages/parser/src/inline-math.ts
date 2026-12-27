import type { Options } from 'mdast-util-from-markdown'
import type { Literal } from 'mdast'
import type { State, Tokenizer } from 'micromark-util-types'

declare module 'micromark-util-types' {
  interface TokenTypeMap { inlineMath: 'inlineMath' }
}
declare module 'mdast' {
  interface RootContentMap { inlineMath: Literal & { type: 'inlineMath' } }
  interface PhrasingContentMap { inlineMath: RootContentMap['inlineMath'] }
}

// Consume TeX before Markdown can process its escapes, underscores or stars.
// Inline delimiters cannot span lines. A failed match falls back to Markdown.
const dollar = 36
const tokenize: Tokenizer = function (effects, ok, nok) {
  let escaped = false
  let length = 0
  let space = false
  const body: State = code => {
    if (code === null || code < 0) return nok(code)
    if (!escaped && code === dollar) {
      if (!length || space) return nok(code)
      effects.consume(code)
      effects.exit('inlineMath')
      return ok
    }
    space = code === 32
    if (!length && space) return nok(code)
    escaped = !escaped && code === 92
    length++
    effects.consume(code)
    return body
  }
  return code => {
    effects.enter('inlineMath')
    effects.consume(code)
    return body
  }
}

export const mathOptions: Options = {
  extensions: [{ text: { [dollar]: { tokenize, previous: code => code !== dollar } } }],
  mdastExtensions: [{
    enter: { inlineMath(token) {
      this.enter({ type: 'inlineMath', value: this.sliceSerialize(token).slice(1, -1) }, token)
    } },
    exit: { inlineMath(token) { this.exit(token) } }
  }]
}
