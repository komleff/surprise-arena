// Экран ожидания — ждём действие соперника с пульсирующей анимацией яйца
import { BaseScene } from './BaseScene'
import { Graphics } from 'pixi.js'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { navigateTo } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'

export class BattleWaitScene extends BaseScene {
  /** Отписки от сигналов */
  private unsubs: (() => void)[] = []

  /** Элементы UI */
  private statusLabel!: Label
  private errorLabel!: Label
  private eggGraphics!: Graphics

  /** Анимация пульса яйца */
  private pulseTime = 0

  /** Прошедшее время (секунды) */
  private waitElapsed = 0
  private waitLabel!: Label

  override onEnter(): void {
    this.removeChildren()
    this.unsubs = []
    this.pulseTime = 0
    this.waitElapsed = 0

    const cx = this.screenWidth / 2

    // --- Заголовок ---
    const title = new Label('Ожидание соперника...', {
      fontSize: Fonts.size.xl,
      color: Colors.textWhite,
      align: 'center',
    })
    title.x = cx - 410
    title.y = Spacing.safeTop + Spacing.lg
    this.addChild(title)

    // --- Пульсирующее яйцо ---
    this.eggGraphics = new Graphics()
    this.eggGraphics.x = cx
    this.eggGraphics.y = this.screenHeight / 2 - 103
    this.drawEgg(1)
    this.addChild(this.eggGraphics)

    // --- Счётчик времени ожидания ---
    this.waitLabel = new Label('0 сек', {
      fontSize: Fonts.size.md,
      color: Colors.textGray,
      align: 'center',
    })
    this.waitLabel.x = cx - 103
    this.waitLabel.y = this.eggGraphics.y + 205
    this.addChild(this.waitLabel)

    // --- Статус ---
    this.statusLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.textMuted,
      align: 'center',
      wordWrap: true,
      maxWidth: 769,
    })
    this.statusLabel.x = cx - 385
    this.statusLabel.y = this.eggGraphics.y + 282
    this.addChild(this.statusLabel)

    // --- Ошибка ---
    this.errorLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.red,
      align: 'center',
      wordWrap: true,
      maxWidth: 769,
    })
    this.errorLabel.x = cx - 385
    this.errorLabel.y = this.statusLabel.y + 77
    this.addChild(this.errorLabel)

    // --- Кнопка «Пропустить» ---
    const skipBtn = new Button('Пропустить', {
      width: 513,
      height: Spacing.buttonHeight,
      color: Colors.bgCard,
      fontSize: Fonts.size.md,
    })
    skipBtn.x = cx - 256
    skipBtn.y = this.screenHeight - Spacing.safeBottom - Spacing.buttonHeight - Spacing.xl
    skipBtn.onPress(() => {
      DuelClient.sendSkip()
    })
    this.addChild(skipBtn)

    // --- Подписки на сигналы ---

    // Смена фазы — переход на экран защитника, если игрок защищается
    this.unsubs.push(
      DuelClient.duelPhase.subscribe(() => this._checkPhase()),
    )

    // Получение результата — переход на экран результата
    this.unsubs.push(
      DuelClient.duelResult.subscribe(() => this._checkResult()),
    )

    // Проверяем текущее состояние сразу (race condition: сигнал мог быть установлен до входа)
    this._checkPhase()
    this._checkResult()

    // Ошибка боя
    this.unsubs.push(
      DuelClient.duelError.subscribe(() => {
        const err = DuelClient.duelError.value
        if (err) {
          this.errorLabel.setText(err)
        }
      }),
    )

    // Автоматическое действие (таймаут)
    this.unsubs.push(
      DuelClient.autoAction.subscribe(() => {
        const auto = DuelClient.autoAction.value
        if (auto) {
          this.statusLabel.setText(`Авто-действие: ${auto.action}`)
        }
      }),
    )
  }

  private _checkPhase(): void {
    // BattleWaitScene — экран нападающего после выбора.
    // DefenderChoice приходит broadcast-ом обоим клиентам,
    // но нападающий не должен переходить на экран защитника (NOT_DEFENDER).
    // Нападающий ждёт только результат.
  }

  private _checkResult(): void {
    if (DuelClient.duelResult.value) {
      navigateTo('battle-result')
    }
  }

  override onExit(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
  }

  override update(dt: number): void {
    // Пульсирующая анимация яйца
    this.pulseTime += dt * 2
    const scale = 1 + Math.sin(this.pulseTime) * 0.08
    this.eggGraphics.scale.set(scale)

    // Счётчик времени ожидания
    this.waitElapsed += dt
    const sec = Math.floor(this.waitElapsed)
    this.waitLabel.setText(`${sec} сек`)
  }

  /** Рисуем яйцо (эллипс) заданного масштаба */
  private drawEgg(scale: number): void {
    const g = this.eggGraphics
    g.clear()

    // Тень
    g.ellipse(0, 128, 92 * scale, 21 * scale)
    g.fill({ color: 0x000000, alpha: 0.3 })

    // Нижняя часть яйца (тёмный)
    g.ellipse(0, 26, 103 * scale, 141 * scale)
    g.fill({ color: Colors.orange })

    // Верхняя часть (светлый, создаёт форму яйца)
    g.ellipse(0, -13, 97 * scale, 123 * scale)
    g.fill({ color: Colors.yellow })

    // Блик
    g.ellipse(-31 * scale, -51 * scale, 21 * scale, 31 * scale)
    g.fill({ color: 0xffffff, alpha: 0.4 })

    // Зигзаг-линия трещины посередине
    g.moveTo(-77 * scale, 13)
    g.lineTo(-38 * scale, -13)
    g.lineTo(-13 * scale, 26)
    g.lineTo(26 * scale, -8)
    g.lineTo(56 * scale, 21)
    g.lineTo(90 * scale, 0)
    g.stroke({ color: Colors.bgDark, width: 5, alpha: 0.5 })
  }
}
