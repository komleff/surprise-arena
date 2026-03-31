// Загрузочный экран — фон load.png + прогресс-бар
// Показывается при старте, пока идёт загрузка ассетов и bootstrap

import { Graphics, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Label } from '../ui/Label'
import { ProgressBar } from '../ui/ProgressBar'
import { Colors, Fonts, DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'

export class LoadingScene extends BaseScene {
  private bgSprite: Sprite | null = null
  private progressBar!: ProgressBar
  private percentLabel!: Label
  private _progress = 0

  override onEnter(): void {
    this.removeChildren()

    // Пока фон не загружен — заливка
    const bgFill = new Graphics()
    bgFill.rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT)
    bgFill.fill({ color: Colors.bgDark })
    this.addChild(bgFill)

    // Прогресс-бар (внизу по центру)
    const barW = DESIGN_WIDTH * 0.7
    const barH = 77
    this.progressBar = new ProgressBar(barW, barH, {
      bgColor: Colors.bgCard,
      fillColor: Colors.cyan,
      radius: barH / 2,
    })
    this.progressBar.x = (DESIGN_WIDTH - barW) / 2
    this.progressBar.y = DESIGN_HEIGHT * 0.82
    this.addChild(this.progressBar)

    // Процент
    this.percentLabel = new Label('0%', {
      fontSize: Fonts.size.sm,
      color: Colors.textGray,
      align: 'center',
    })
    this.percentLabel.x = DESIGN_WIDTH / 2 - 77
    this.percentLabel.y = DESIGN_HEIGHT * 0.82 + 100
    this.addChild(this.percentLabel)

    // Загружаем фон асинхронно
    this.loadBackground()
  }

  /** Загрузить фоновое изображение */
  private async loadBackground(): Promise<void> {
    try {
      const texture = await Assets.load<Texture>('/load.png')
      if (!texture || !texture.width) {
        console.warn('[LoadingScene] load.png загружен, но текстура пустая')
        return
      }
      this.bgSprite = new Sprite(texture)

      // Масштабируем cover (заполнить весь экран, обрезая по краям)
      const scaleX = DESIGN_WIDTH / texture.width
      const scaleY = DESIGN_HEIGHT / texture.height
      const coverScale = Math.max(scaleX, scaleY)
      this.bgSprite.scale.set(coverScale)
      this.bgSprite.x = (DESIGN_WIDTH - texture.width * coverScale) / 2
      this.bgSprite.y = (DESIGN_HEIGHT - texture.height * coverScale) / 2

      // Вставляем фон после заливки, но под прогресс-баром и текстом
      const idx = Math.min(1, this.children.length)
      this.addChildAt(this.bgSprite, idx)
    } catch (err) {
      console.warn('[LoadingScene] Не удалось загрузить load.png:', err)
    }
  }

  /** Установить прогресс загрузки (0..1) */
  setProgress(value: number): void {
    this._progress = Math.max(0, Math.min(1, value))
    if (this.progressBar) {
      this.progressBar.setProgress(this._progress)
    }
    if (this.percentLabel) {
      const pct = Math.round(this._progress * 100)
      this.percentLabel.setText(`${pct}%`)
      this.percentLabel.x = DESIGN_WIDTH / 2 - this.percentLabel.width / 2
    }
  }

  /** Плавное обновление прогресса к целевому значению */
  override update(dt: number): void {
    void dt
  }
}
