// Экран поиска соперника — анимация ожидания и таймер

import { Container, Graphics } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, pushScreen } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { DuelPhase } from '@surprise-arena/shared'

export class MatchSearchScene extends BaseScene {
  // Контейнер для всех элементов
  private content!: Container

  // UI элементы
  private titleLabel!: Label
  private timerLabel!: Label
  private targetLabel!: Label
  private errorLabel!: Label
  private cancelButton!: Button

  // Анимированное яйцо
  private eggContainer!: Container
  private eggGraphic!: Graphics

  // Время поиска (секунды)
  private searchTime = 0

  // Анимация пульсации
  private pulseTime = 0

  // Подписки на сигналы DuelClient
  private unsubPhase: (() => void) | null = null
  private unsubTarget: (() => void) | null = null
  private unsubError: (() => void) | null = null

  override onEnter(): void {
    // Сбрасываем таймеры при каждом входе
    this.searchTime = 0
    this.pulseTime = 0

    this.buildLayout()
    this.layoutElements()
    this.subscribeToSignals()
  }

  override onExit(): void {
    this.unsubscribeAll()
  }

  override resize(w: number, h: number): void {
    super.resize(w, h)
    if (this.content) {
      this.layoutElements()
    }
  }

  override update(dt: number): void {
    // Обновляем таймер поиска (dt в секундах, конвертируется в App.ts)
    this.searchTime += dt
    const totalSec = Math.floor(this.searchTime)
    const minutes = Math.floor(totalSec / 60)
    const seconds = totalSec % 60
    this.timerLabel.setText(
      `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    )

    // Пульсация яйца
    this.pulseTime += dt * 3
    const scale = 1 + Math.sin(this.pulseTime) * 0.15
    this.eggContainer.scale.set(scale)

    // Вращение яйца (медленное покачивание)
    this.eggContainer.rotation = Math.sin(this.pulseTime * 0.5) * 0.15
  }

  /** Построить дерево UI-элементов */
  private buildLayout(): void {
    this.removeChildren()

    this.content = new Container()
    this.addChild(this.content)

    // Заголовок
    this.titleLabel = new Label('Поиск соперника...', {
      fontSize: Fonts.size.xl,
      color: Colors.textWhite,
      align: 'center',
    })
    this.content.addChild(this.titleLabel)

    // Анимированное яйцо
    this.eggContainer = new Container()
    this.eggGraphic = new Graphics()
    this.drawEgg()
    this.eggContainer.addChild(this.eggGraphic)
    this.content.addChild(this.eggContainer)

    // Таймер
    this.timerLabel = new Label('00:00', {
      fontSize: Fonts.size.xxl,
      color: Colors.cyan,
      align: 'center',
    })
    this.content.addChild(this.timerLabel)

    // Информация о цели (скрыта до получения данных)
    this.targetLabel = new Label('', {
      fontSize: Fonts.size.md,
      color: Colors.yellow,
      align: 'center',
      wordWrap: true,
      maxWidth: 769,
    })
    this.targetLabel.visible = false
    this.content.addChild(this.targetLabel)

    // Ошибка
    this.errorLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.red,
      align: 'center',
      wordWrap: true,
      maxWidth: 769,
    })
    this.errorLabel.visible = false
    this.content.addChild(this.errorLabel)

    // Кнопка отмены
    this.cancelButton = new Button('Отмена', {
      width: 513,
      height: Spacing.buttonHeight,
      color: Colors.btnDanger,
      fontSize: Fonts.size.md,
    })
    this.cancelButton.onPress(() => this.cancelSearch())
    this.content.addChild(this.cancelButton)
  }

  /** Нарисовать яйцо (эллипс) */
  private drawEgg(): void {
    this.eggGraphic.clear()
    // Основное тело яйца
    this.eggGraphic.ellipse(0, 0, 128, 167)
    this.eggGraphic.fill({ color: Colors.textWhite, alpha: 0.9 })
    // Блик
    this.eggGraphic.ellipse(-38, -51, 31, 46)
    this.eggGraphic.fill({ color: Colors.cyan, alpha: 0.3 })
    // Вопросительный знак — символ поиска
    // (рисуем как декоративный элемент на яйце)
    this.eggGraphic.ellipse(0, 13, 21, 21)
    this.eggGraphic.fill({ color: Colors.yellow, alpha: 0.4 })
  }

  /** Подписаться на сигналы DuelClient */
  private subscribeToSignals(): void {
    // Фаза боя — при переходе к выбору нападающего, переключаем экран
    this.unsubPhase = DuelClient.duelPhase.subscribe(() => {
      this.checkPhase()
    })

    // Информация о цели
    this.unsubTarget = DuelClient.targetInfo.subscribe(() => {
      this.checkTarget()
    })

    // Ошибки
    this.unsubError = DuelClient.duelError.subscribe(() => {
      const error = DuelClient.duelError.value
      if (error) {
        this.errorLabel.setText(error)
        this.errorLabel.visible = true
        this.cancelButton.setLabel('Назад')
        this.layoutElements()
      }
    })

    // Проверяем текущее состояние сразу (race condition: сигнал мог быть установлен до входа)
    this.checkPhase()
    this.checkTarget()
  }

  private checkPhase(): void {
    const phase = DuelClient.duelPhase.value
    if (phase === DuelPhase.AttackerChoice) {
      pushScreen('battle-attacker')
    } else if (phase === DuelPhase.DefenderChoice) {
      pushScreen('battle-defender')
    }
  }

  private checkTarget(): void {
    const info = DuelClient.targetInfo.value
    if (info) {
      this.targetLabel.setText(
        `Соперник: ${info.displayName} (${info.weight} г)`
      )
      this.targetLabel.visible = true
      this.layoutElements()
    }
  }

  /** Отписаться от всех сигналов */
  private unsubscribeAll(): void {
    this.unsubPhase?.()
    this.unsubPhase = null
    this.unsubTarget?.()
    this.unsubTarget = null
    this.unsubError?.()
    this.unsubError = null
  }

  /** Отменить поиск — отключиться и вернуться назад */
  private cancelSearch(): void {
    DuelClient.disconnect()
    popScreen()
  }

  /** Расположить элементы по центру */
  private layoutElements(): void {
    const cx = this.screenWidth / 2
    const cy = this.screenHeight / 2

    // Заголовок
    this.titleLabel.x = cx - this.titleLabel.width / 2
    this.titleLabel.y = cy - 513

    // Яйцо (pivot — центр)
    this.eggContainer.x = cx
    this.eggContainer.y = cy - 154

    // Таймер
    this.timerLabel.x = cx - this.timerLabel.width / 2
    this.timerLabel.y = cy + 103

    // Информация о цели
    this.targetLabel.x = cx - this.targetLabel.width / 2
    this.targetLabel.y = cy + 231

    // Ошибка
    this.errorLabel.x = cx - 385
    this.errorLabel.y = cy + 333

    // Кнопка отмены
    this.cancelButton.x = cx - 256
    this.cancelButton.y = cy + 462
  }

  override dispose(): void {
    this.unsubscribeAll()
    super.dispose()
  }
}
