// Сцена укрытия — управление режимом невидимости
import { Container } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, profileData, isLoading } from '../state/GameState'
import { metaClient } from '../api/metaClient'

/** Шаги длительности укрытия (часы) — синхронизировать с balance.json hide.maxHideDurationHours */
const HIDE_OPTIONS = [2, 4, 6, 8]

/** Блок укрытия и стоимость — синхронизировать с balance.json hide.hideStepHours/hideStepCost */
const HIDE_STEP_HOURS = 2
const HIDE_STEP_COST = 1

export class HideScene extends BaseScene {
  private contentContainer: Container | null = null
  private unsubscribes: (() => void)[] = []
  private timerInterval: ReturnType<typeof setInterval> | null = null

  onEnter(): void {
    this.removeChildren()
    this.unsubscribes = []

    // Заголовок
    const title = new Label('Укрытие', {
      fontSize: Fonts.size.xl,
      color: Colors.cyan,
      align: 'center',
    })
    title.x = (this.screenWidth - title.width) / 2
    title.y = Spacing.safeTop
    this.addChild(title)

    // Кнопка «Назад»
    const backBtn = new Button('Назад', {
      width: 256,
      height: Spacing.buttonHeight,
      color: Colors.btnDisabled,
    })
    backBtn.x = Spacing.md
    backBtn.y = Spacing.safeTop
    backBtn.onPress(() => popScreen())
    this.addChild(backBtn)

    // Контейнер для содержимого
    this.contentContainer = new Container()
    this.contentContainer.y = Spacing.safeTop + Spacing.xl + Spacing.lg
    this.addChild(this.contentContainer)

    // Подписка на изменения профиля
    const unsub = profileData.subscribe(() => this._renderContent())
    this.unsubscribes.push(unsub)

    // Первичная отрисовка
    this._renderContent()
  }

  /** Отрисовка содержимого в зависимости от статуса укрытия */
  private _renderContent(): void {
    if (!this.contentContainer) return
    this.contentContainer.removeChildren()

    // Останавливаем таймер, если был
    if (this.timerInterval) {
      clearInterval(this.timerInterval)
      this.timerInterval = null
    }

    const data = profileData.value
    const isHidden = data?.profile.isHidden ?? false
    const cardWidth = this.screenWidth - Spacing.md * 2
    const cardX = Spacing.md

    // Статус
    const statusPanel = new Panel(cardWidth, 205, { color: Colors.bgPanel })
    statusPanel.x = cardX
    statusPanel.y = 0
    this.contentContainer.addChild(statusPanel)

    const statusText = isHidden ? 'Вы в укрытии' : 'Укрытие неактивно'
    const statusColor = isHidden ? Colors.green : Colors.textGray
    const statusLabel = new Label(statusText, {
      fontSize: Fonts.size.lg,
      color: statusColor,
      align: 'center',
    })
    statusLabel.x = cardX + Spacing.lg
    statusLabel.y = Spacing.lg
    this.contentContainer.addChild(statusLabel)

    if (isHidden) {
      this._renderActiveHide(cardWidth, cardX)
    } else {
      this._renderBuyOptions(cardWidth, cardX)
    }
  }

  /** Отображение активного укрытия с таймером */
  private _renderActiveHide(cardWidth: number, cardX: number): void {
    if (!this.contentContainer) return

    let yPos = 256

    // Оставшееся время (ленивая проверка — используем hide_until из профиля)
    const timerLabel = new Label('', {
      fontSize: Fonts.size.lg,
      color: Colors.yellow,
      align: 'center',
    })
    timerLabel.x = cardX + Spacing.lg
    timerLabel.y = yPos
    this.contentContainer.addChild(timerLabel)

    // Обновляем таймер каждую секунду
    const updateTimer = () => {
      const data = profileData.value
      if (!data?.profile.isHidden) {
        timerLabel.setText('Укрытие истекло')
        return
      }
      // Если нет точного времени окончания, показываем статус
      timerLabel.setText('Укрытие активно')
    }
    updateTimer()
    this.timerInterval = setInterval(updateTimer, 1000)

    yPos += Spacing.xl + Spacing.lg

    // Кнопка «Выйти из укрытия»
    const exitBtn = new Button('Выйти из укрытия', {
      width: cardWidth - Spacing.lg * 2,
      height: Spacing.buttonHeight,
      color: Colors.btnDanger,
    })
    exitBtn.x = cardX + Spacing.lg
    exitBtn.y = yPos
    exitBtn.onPress(() => this._stopHide())
    this.contentContainer.addChild(exitBtn)
  }

  /** Отображение вариантов покупки укрытия */
  private _renderBuyOptions(cardWidth: number, cardX: number): void {
    if (!this.contentContainer) return

    let yPos = 256

    // Подсказка
    const hint = new Label('Укрытие защищает от рейдов других игроков', {
      fontSize: Fonts.size.sm,
      color: Colors.textGray,
      wordWrap: true,
      maxWidth: cardWidth - Spacing.lg * 2,
    })
    hint.x = cardX + Spacing.lg
    hint.y = yPos
    this.contentContainer.addChild(hint)

    yPos += Spacing.xl + Spacing.md

    // Варианты покупки
    for (const hours of HIDE_OPTIONS) {
      const cost = Math.ceil(hours / HIDE_STEP_HOURS) * HIDE_STEP_COST

      const optionPanel = new Panel(cardWidth, 144, { color: Colors.bgPanel })
      optionPanel.x = cardX
      optionPanel.y = yPos
      this.contentContainer.addChild(optionPanel)

      // Длительность
      const durationLabel = new Label(`${hours} ч.`, {
        fontSize: Fonts.size.md,
        color: Colors.textWhite,
      })
      durationLabel.x = cardX + Spacing.lg
      durationLabel.y = yPos + (144 - Fonts.size.md) / 2
      this.contentContainer.addChild(durationLabel)

      // Стоимость
      const costLabel = new Label(`${cost} билет.`, {
        fontSize: Fonts.size.sm,
        color: Colors.textGray,
      })
      costLabel.x = cardX + 308
      costLabel.y = yPos + (144 - Fonts.size.sm) / 2
      this.contentContainer.addChild(costLabel)

      // Кнопка покупки
      const buyBtn = new Button('Купить', {
        width: 231,
        height: 92,
        color: Colors.btnSuccess,
        fontSize: Fonts.size.sm,
      })
      buyBtn.x = cardX + cardWidth - 231 - Spacing.md
      buyBtn.y = yPos + (144 - 92) / 2
      buyBtn.onPress(() => this._buyHide(hours))
      this.contentContainer.addChild(buyBtn)

      yPos += 144 + Spacing.sm
    }
  }

  /** Покупка укрытия */
  private async _buyHide(hours: number): Promise<void> {
    isLoading.value = true
    try {
      await metaClient.buyHide(hours)
      // Обновляем bootstrap для актуализации профиля
      const updated = await metaClient.bootstrap()
      profileData.value = updated
    } catch (err) {
      console.error('[HideScene] Ошибка покупки укрытия:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Досрочный выход из укрытия */
  private async _stopHide(): Promise<void> {
    isLoading.value = true
    try {
      await metaClient.stopHide()
      // Обновляем bootstrap
      const updated = await metaClient.bootstrap()
      profileData.value = updated
    } catch (err) {
      console.error('[HideScene] Ошибка выхода из укрытия:', err)
    } finally {
      isLoading.value = false
    }
  }

  onExit(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval)
      this.timerInterval = null
    }
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
  }
}
