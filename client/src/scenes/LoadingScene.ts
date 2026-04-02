// Загрузочный экран — фон + логотип + прогресс-бар с яйцом + текст «загрузка...»
// Дизайн из Figma: 1080×1920, масштабируется под DESIGN_WIDTH×DESIGN_HEIGHT

import { Graphics, Sprite, Texture, Assets, Text, TextStyle } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'

// Пропорции из Figma (1080×1920)
const FIG_W = 1080
const FIG_H = 1920

// Масштаб Figma → дизайнерское разрешение
const SX = DESIGN_WIDTH / FIG_W
const SY = DESIGN_HEIGHT / FIG_H

// Позиции элементов в координатах Figma (относительно фона)
const LOGO = { x: 287, y: 43, w: 506, h: 413 }
const BAR_BG = { x: 249, y: 1620, w: 584, h: 119 }
const BAR_FILL = { x: 269, y: 1631, w: 546, h: 80 }
const BAR_EGG = { w: 101, h: 106 }
const TEXT_Y = 1740

export class LoadingScene extends BaseScene {
  private bgSprite: Sprite | null = null
  private logoSprite: Sprite | null = null
  private barBgSprite: Sprite | null = null
  private barFillSprite: Sprite | null = null
  private barSparkleSprite: Sprite | null = null
  private barEggSprite: Sprite | null = null
  private barFillMask: Graphics | null = null
  private loadingText: Text | null = null
  private dotsText: Text | null = null
  private _progress = 0
  private _dotTimer = 0
  private _dotCount = 0

  // Координаты бара в дизайнерских единицах (для позиционирования яйца и маски)
  private fillX = 0
  private fillY = 0
  private fillW = 0
  private fillH = 0

  override onEnter(): void {
    this.removeChildren()

    // Ассеты уже предзагружены в main.ts — берём из кеша
    const bgTex = Assets.get<Texture>('/loading/loading-bg.png')
    const logoTex = Assets.get<Texture>('/loading/loading-logo.png')
    const barBgTex = Assets.get<Texture>('/loading/loading-bar-bg.png')
    const barFillTex = Assets.get<Texture>('/loading/loading-bar-fill.png')
    const sparkleTex = Assets.get<Texture>('/loading/loading-bar-sparkle.png')
    const eggTex = Assets.get<Texture>('/loading/loading-bar-egg.png')

    if (!bgTex || !logoTex || !barBgTex || !barFillTex || !sparkleTex || !eggTex) {
      console.warn('[LoadingScene] Ассеты не найдены в кеше')
      return
    }

    this.buildLayout(bgTex, logoTex, barBgTex, barFillTex, sparkleTex, eggTex)
  }

  private buildLayout(
    bgTex: Texture, logoTex: Texture, barBgTex: Texture,
    barFillTex: Texture, sparkleTex: Texture, eggTex: Texture,
  ): void {
    // --- Фон (cover) ---
    this.bgSprite = new Sprite(bgTex)
    const scaleX = DESIGN_WIDTH / bgTex.width
    const scaleY = DESIGN_HEIGHT / bgTex.height
    const coverScale = Math.max(scaleX, scaleY)
    this.bgSprite.scale.set(coverScale)
    this.bgSprite.x = (DESIGN_WIDTH - bgTex.width * coverScale) / 2
    this.bgSprite.y = (DESIGN_HEIGHT - bgTex.height * coverScale) / 2
    // Вставляем поверх заливки
    this.addChildAt(this.bgSprite, Math.min(1, this.children.length))

    // --- Логотип (по центру сверху) ---
    this.logoSprite = new Sprite(logoTex)
    const logoW = LOGO.w * SX
    const logoH = LOGO.h * SY
    this.logoSprite.width = logoW
    this.logoSprite.height = logoH
    this.logoSprite.x = (DESIGN_WIDTH - logoW) / 2
    this.logoSprite.y = LOGO.y * SY
    this.addChild(this.logoSprite)

    // --- Прогресс-бар: фон ---
    this.barBgSprite = new Sprite(barBgTex)
    this.barBgSprite.width = BAR_BG.w * SX
    this.barBgSprite.height = BAR_BG.h * SY
    this.barBgSprite.x = BAR_BG.x * SX
    this.barBgSprite.y = BAR_BG.y * SY
    this.addChild(this.barBgSprite)

    // --- Прогресс-бар: заполнение (с маской для прогресса) ---
    this.fillX = BAR_FILL.x * SX
    this.fillY = BAR_FILL.y * SY
    this.fillW = BAR_FILL.w * SX
    this.fillH = BAR_FILL.h * SY

    this.barFillSprite = new Sprite(barFillTex)
    this.barFillSprite.width = this.fillW
    this.barFillSprite.height = this.fillH
    this.barFillSprite.x = this.fillX
    this.barFillSprite.y = this.fillY
    this.addChild(this.barFillSprite)

    // Маска для прогресса
    this.barFillMask = new Graphics()
    this.addChild(this.barFillMask)
    this.barFillSprite.mask = this.barFillMask

    // --- Блик (overlay поверх заполнения) ---
    this.barSparkleSprite = new Sprite(sparkleTex)
    const sparkleH = this.fillH * 1.15
    const sparkleW = sparkleH * (sparkleTex.width / sparkleTex.height)
    this.barSparkleSprite.width = sparkleW
    this.barSparkleSprite.height = sparkleH
    this.barSparkleSprite.alpha = 0.82
    this.barSparkleSprite.blendMode = 'add'
    this.addChild(this.barSparkleSprite)

    // --- Яйцо (бежит по бару) ---
    this.barEggSprite = new Sprite(eggTex)
    const eggH = BAR_EGG.h * SY
    const eggW = BAR_EGG.w * SX
    this.barEggSprite.width = eggW
    this.barEggSprite.height = eggH
    this.barEggSprite.anchor.set(0.5, 0.5)
    this.addChild(this.barEggSprite)

    // --- Текст «загрузка...» ---
    const textStyle = new TextStyle({
      fontFamily: "'Lilita One Rus', 'Lilita One', Arial, sans-serif",
      fontSize: Math.round(46 * SX),
      fill: 0xffffff,
      letterSpacing: 2,
      align: 'center',
    })
    this.loadingText = new Text({ text: 'загрузка', style: textStyle })
    this.loadingText.alpha = 0.49
    this.addChild(this.loadingText)

    this.dotsText = new Text({ text: '', style: textStyle })
    this.dotsText.alpha = 0.49
    this.addChild(this.dotsText)

    // Центрируем «загрузка...» как единое целое относительно прогресс-бара
    // Замеряем по максимальной ширине (с «...»), чтобы текст не прыгал
    this.dotsText.text = '...'
    const barCenterX = BAR_BG.x * SX + (BAR_BG.w * SX) / 2
    const totalW = this.loadingText.width + this.dotsText.width
    const startX = barCenterX - totalW / 2
    this.dotsText.text = ''
    this.loadingText.x = startX
    this.loadingText.y = TEXT_Y * SY
    this.dotsText.x = startX + this.loadingText.width
    this.dotsText.y = TEXT_Y * SY

    // Применяем текущий прогресс
    this.updateProgressVisuals()
  }

  /** Установить прогресс загрузки (0..1) */
  setProgress(value: number): void {
    this._progress = Math.max(0, Math.min(1, value))
    this.updateProgressVisuals()
  }

  private updateProgressVisuals(): void {
    if (!this.barFillMask) return

    const progress = this._progress
    const maskW = this.fillW * progress

    // Обновляем маску заполнения
    this.barFillMask.clear()
    this.barFillMask.roundRect(this.fillX, this.fillY, maskW, this.fillH, 16)
    this.barFillMask.fill({ color: 0xffffff })

    // Позиция правого края заполнения
    const edgeX = this.fillX + maskW

    // Яйцо — на правом краю заполнения
    if (this.barEggSprite) {
      this.barEggSprite.x = edgeX
      this.barEggSprite.y = this.fillY + this.fillH / 2
    }

    // Блик — рядом с яйцом
    if (this.barSparkleSprite) {
      this.barSparkleSprite.x = edgeX - this.barSparkleSprite.width
      this.barSparkleSprite.y = this.fillY + (this.fillH - this.barSparkleSprite.height) / 2
    }
  }

  override update(dt: number): void {
    // Анимация точек: . → .. → ... → .
    this._dotTimer += dt
    if (this._dotTimer >= 0.2) {
      this._dotTimer = 0
      this._dotCount = (this._dotCount + 1) % 4
      if (this.dotsText) {
        this.dotsText.text = this._dotCount > 0 ? '.'.repeat(this._dotCount) : ''
      }
    }
  }
}
