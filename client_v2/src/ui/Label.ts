// Текстовая метка — обёртка над Text с удобным API
// Поддерживает перенос строк и выравнивание

import { Container, Text, TextStyle } from 'pixi.js'
import { Colors, Fonts } from './Theme'

export interface LabelOptions {
  fontSize?: number
  color?: number
  align?: 'left' | 'center' | 'right'
  wordWrap?: boolean
  maxWidth?: number
}

export class Label extends Container {
  private textNode: Text

  constructor(text: string, options?: LabelOptions) {
    super()

    const fontSize = options?.fontSize ?? Fonts.size.md
    const color = options?.color ?? Colors.textWhite
    const align = options?.align ?? 'left'
    const wordWrap = options?.wordWrap ?? false
    const maxWidth = options?.maxWidth ?? 0

    this.textNode = new Text({
      text,
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize,
        fill: color,
        align,
        wordWrap,
        wordWrapWidth: maxWidth > 0 ? maxWidth : undefined,
      }),
    })

    this.addChild(this.textNode)
  }

  /** Обновить текст */
  setText(text: string): void {
    this.textNode.text = text
  }
}
