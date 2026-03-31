// Главный экран — по макету main.png
// Сверху вниз: хедер → лига+прогресс → камбэк → яйцо → масса → кнопки → билеты
// Дизайнерское разрешение: 923×2000 (19.5:9)

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'
import { ProgressBar } from '../ui/ProgressBar'
import { Colors, Fonts, Spacing, DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'
import { profileData, isLoading, pushScreen, showOverlay } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import * as DuelClient from '../services/DuelClient'

// Ширина контента с отступами
const PADDING = Spacing.md
const CONTENT_W = DESIGN_WIDTH - PADDING * 2

export class MainScene extends BaseScene {
  // --- Хедер ---
  private avatarCircle!: Graphics
  private nameLabel!: Label
  private ticketsIcon!: Text
  private shardsIcon!: Text

  // --- Лига + прогресс ---
  private leagueLabel!: Label
  private progressBar!: ProgressBar
  private progressText!: Text

  // --- Камбэк бафф ---
  private comebackContainer!: Container
  private comebackBadge!: Graphics
  private comebackBadgeText!: Text
  private comebackInfoLabel!: Label
  private comebackTimerLabel!: Label

  // --- Яйцо ---
  private eggContainer!: Container
  private eggSprite: Sprite | null = null
  private pedestalSprite: Sprite | null = null

  // --- Масса ---
  private weightLabel!: Label
  private hintText!: Text

  // --- Кнопки ---
  private shelterButton!: Button
  private huntButton!: Button
  private raidButton!: Button

  // --- Инфо билетов ---
  private ticketInfoLabel!: Label

  // Подписка
  private unsub: (() => void) | null = null
  private ticketRegenTarget: number | null = null

  override onEnter(): void {
    this.buildLayout()
    this.refreshFromProfile()

    this.unsub = profileData.subscribe(() => {
      this.refreshFromProfile()
    })
  }

  override onExit(): void {
    this.unsub?.()
    this.unsub = null
  }

  override resize(w: number, h: number): void {
    super.resize(w, h)
  }

  override update(_dt: number): void {
    this.updateTicketTimer()
  }

  // =========================================================================
  // Построение UI
  // =========================================================================

  private buildLayout(): void {
    this.removeChildren()
    const cx = DESIGN_WIDTH / 2

    // --- Фон (тёмная заливка + фоновая картинка) ---
    const bg = new Graphics()
    bg.rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT)
    bg.fill({ color: Colors.bgDark })
    this.addChild(bg)

    // Загружаем фоновое изображение
    this.loadBackground()

    // ===================== ХЕДЕР =====================
    // Аватар (кружок-заглушка)
    this.avatarCircle = new Graphics()
    this.avatarCircle.circle(0, 0, 41)
    this.avatarCircle.fill({ color: Colors.bgCard })
    this.avatarCircle.x = PADDING + 41
    this.avatarCircle.y = Spacing.safeTop - 20
    this.addChild(this.avatarCircle)

    // Имя игрока
    this.nameLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.textWhite,
    })
    this.nameLabel.x = PADDING + 98
    this.nameLabel.y = Spacing.safeTop - 38
    this.addChild(this.nameLabel)

    // Подложка билетов
    const ticketBg = new Graphics()
    ticketBg.roundRect(0, 0, 130, 46, 12)
    ticketBg.fill({ color: 0x1e4366 })
    ticketBg.stroke({ color: 0x16334e, width: 2 })
    ticketBg.x = DESIGN_WIDTH - 290
    ticketBg.y = Spacing.safeTop - 44
    this.addChild(ticketBg)

    // Билеты — белый текст с серой обводкой
    this.ticketsIcon = new Text({
      text: '🎟 0',
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.sm,
        fill: Colors.textWhite,
        stroke: { color: 0x6b7280, width: 4 },
      }),
    })
    this.ticketsIcon.x = ticketBg.x + 12
    this.ticketsIcon.y = Spacing.safeTop - 38
    this.addChild(this.ticketsIcon)

    // Подложка осколков
    const shardBg = new Graphics()
    shardBg.roundRect(0, 0, 130, 46, 12)
    shardBg.fill({ color: 0x1e4366 })
    shardBg.stroke({ color: 0x16334e, width: 2 })
    shardBg.x = DESIGN_WIDTH - 149
    shardBg.y = Spacing.safeTop - 44
    this.addChild(shardBg)

    // Осколки — белый текст с серой обводкой
    this.shardsIcon = new Text({
      text: '💎 0',
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.sm,
        fill: Colors.textWhite,
        stroke: { color: 0x6b7280, width: 4 },
      }),
    })
    this.shardsIcon.x = shardBg.x + 12
    this.shardsIcon.y = Spacing.safeTop - 38
    this.addChild(this.shardsIcon)

    let y = Spacing.safeTop + 41

    // ===================== ЛИГА =====================
    this.leagueLabel = new Label('Лига роста', {
      fontSize: Fonts.size.lg,
      color: Colors.textWhite,
      align: 'center',
    })
    this.addChild(this.leagueLabel)
    this.leagueLabel.x = cx - 128
    this.leagueLabel.y = y
    y += 77

    // Прогресс-бар лиги
    this.progressBar = new ProgressBar(CONTENT_W, 62, {
      bgColor: Colors.bgCard,
      fillColor: Colors.green,
      radius: 31,
    })
    this.progressBar.x = PADDING
    this.progressBar.y = y
    this.addChild(this.progressBar)

    // Текст на прогресс-баре
    this.progressText = new Text({
      text: '0гр/500гр',
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.sm,
        fill: Colors.textWhite,
        fontWeight: 'bold',
      }),
    })
    this.progressText.anchor.set(0.5)
    this.progressText.x = cx
    this.progressText.y = y + 31
    this.addChild(this.progressText)
    y += 87

    // ===================== КАМБЭК БАФФ =====================
    this.comebackContainer = new Container()
    this.comebackContainer.y = y
    this.comebackContainer.visible = false
    this.addChild(this.comebackContainer)

    // Жёлтый бейдж "x2"
    this.comebackBadge = new Graphics()
    this.comebackBadge.roundRect(0, 0, 103, 56, 15)
    this.comebackBadge.fill({ color: Colors.yellow })
    this.comebackBadge.x = PADDING
    this.comebackContainer.addChild(this.comebackBadge)

    this.comebackBadgeText = new Text({
      text: 'x2',
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.md,
        fill: Colors.bgDark,
        fontWeight: 'bold',
      }),
    })
    this.comebackBadgeText.anchor.set(0.5)
    this.comebackBadgeText.x = PADDING + 51
    this.comebackBadgeText.y = 28
    this.comebackContainer.addChild(this.comebackBadgeText)

    // "на 5 побед!"
    this.comebackInfoLabel = new Label('на 5 побед!', {
      fontSize: Fonts.size.xs,
      color: Colors.yellow,
    })
    this.comebackInfoLabel.x = PADDING + 123
    this.comebackInfoLabel.y = 5
    this.comebackContainer.addChild(this.comebackInfoLabel)

    // Таймер
    this.comebackTimerLabel = new Label('', {
      fontSize: Fonts.size.xs,
      color: Colors.yellow,
    })
    this.comebackTimerLabel.x = PADDING + 123
    this.comebackTimerLabel.y = 31
    this.comebackContainer.addChild(this.comebackTimerLabel)

    y += 77

    // ===================== ЯЙЦО НА ПЬЕДЕСТАЛЕ =====================
    // Позиция задаётся в layoutPositions()
    this.eggContainer = new Container()
    this.eggContainer.x = cx
    this.addChild(this.eggContainer)

    // Загружаем спрайты монумента и яйца
    this.loadEggAndPedestal()

    // ===================== МАССА =====================
    this.weightLabel = new Label('0гр', {
      fontSize: Fonts.size.title,
      color: Colors.cyan,
      align: 'center',
    })
    this.addChild(this.weightLabel)
    y += 128

    // Подсказка "Ещё X гр. до лиги сюрпризов!" — белый текст с серой обводкой
    this.hintText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.sm,
        fill: Colors.textWhite,
        stroke: { color: 0x6b7280, width: 4 },
        align: 'center',
      }),
    })
    this.addChild(this.hintText)
    y += 77

    // ===================== КНОПКИ (ряд из 3) =====================
    // Укрытие (маленькая, слева)
    this.shelterButton = new Button('🏠', {
      width: 144,
      height: 144,
      color: Colors.bgCard,
      fontSize: Fonts.size.xl,
    })
    this.shelterButton.onPress(() => pushScreen('hide'))
    this.addChild(this.shelterButton)

    // Охота (большая, центр)
    this.huntButton = new Button('Охота 🎟1', {
      width: 513,
      height: 144,
      color: Colors.btnSuccess,
      fontSize: Fonts.size.xl,
    })
    this.huntButton.onPress(() => this.startHunt())
    this.addChild(this.huntButton)

    // Рейд (маленькая, справа)
    this.raidButton = new Button('🏆', {
      width: 144,
      height: 144,
      color: Colors.bgCard,
      fontSize: Fonts.size.xl,
    })
    this.raidButton.onPress(() => showOverlay('leaderboard'))
    this.addChild(this.raidButton)

    y += 180

    // ===================== ИНФО БИЛЕТОВ =====================
    this.ticketInfoLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.textGray,
      align: 'center',
    })
    this.addChild(this.ticketInfoLabel)

    // Начальная расстановка
    this.layoutPositions()
  }

  /** Загрузить спрайты монумента и яйца */
  private async loadEggAndPedestal(): Promise<void> {
    try {
      const [pedestalTex, eggTex] = await Promise.all([
        Assets.load<Texture>('/manument.png'),
        Assets.load<Texture>('/egg.png'),
      ])

      // Монумент
      const pedestalW = 630
      this.pedestalSprite = new Sprite(pedestalTex)
      this.pedestalSprite.anchor.set(0.5, 1) // низ по центру
      const pScale = pedestalW / pedestalTex.width
      this.pedestalSprite.scale.set(pScale)
      this.pedestalSprite.y = 0 // низ монумента = y контейнера (задаётся в layoutPositions)
      this.eggContainer.addChild(this.pedestalSprite)

      // Яйцо — стоит на монументе, немного заходит на верхушку
      const baseEggH = 600
      this.eggSprite = new Sprite(eggTex)
      this.eggSprite.anchor.set(0.5, 1) // низ по центру
      const eScale = baseEggH / eggTex.height
      this.eggSprite.scale.set(eScale)
      // Верх монумента + смещение вниз чтобы яйцо «сидело» на плите
      const pedestalTop = -pedestalTex.height * pScale
      this.eggSprite.y = pedestalTop + 60
      this.eggContainer.addChild(this.eggSprite)

      // Обновляем масштаб яйца по текущей массе
      this.updateEggScale()
    } catch (err) {
      console.warn('[MainScene] Не удалось загрузить egg.png / manument.png:', err)
    }
  }

  /** Обновить масштаб яйца по текущей массе */
  private updateEggScale(): void {
    if (!this.eggSprite) return
    const weight = profileData.value?.profile.weight ?? 100
    const scaleFactor = Math.min(1.3, Math.max(0.7, weight / 500))
    const baseEggH = 600
    const eggTexH = this.eggSprite.texture.height
    const baseScale = baseEggH / eggTexH
    this.eggSprite.scale.set(baseScale * scaleFactor)
  }

  /** Загрузить фоновое изображение (cover) */
  private async loadBackground(): Promise<void> {
    try {
      const texture = await Assets.load<Texture>('/back.png')
      const sprite = new Sprite(texture)

      // Cover-масштабирование — заполняем весь экран, обрезая по краям
      const scaleX = DESIGN_WIDTH / texture.width
      const scaleY = DESIGN_HEIGHT / texture.height
      const coverScale = Math.max(scaleX, scaleY)
      sprite.scale.set(coverScale)
      sprite.x = (DESIGN_WIDTH - texture.width * coverScale) / 2
      sprite.y = (DESIGN_HEIGHT - texture.height * coverScale) / 2

      // Вставляем сразу после заливки (индекс 1)
      this.addChildAt(sprite, 1)
    } catch (err) {
      console.warn('[MainScene] Не удалось загрузить back.png:', err)
    }
  }

  // =========================================================================
  // Обновление данных
  // =========================================================================

  private refreshFromProfile(): void {
    const data = profileData.value
    if (!data) return

    const { profile, tickets, shards, comeback } = data
    const cx = DESIGN_WIDTH / 2

    // Хедер
    this.nameLabel.setText(profile.displayName)
    this.ticketsIcon.text = `🎟 ${tickets.count}`
    this.shardsIcon.text = `💎 ${shards.balance}`

    // Лига
    const isGrowth = profile.league === 'growth'
    const leagueText = isGrowth ? 'Лига роста' : 'Лига сюрпризов'
    this.leagueLabel.setText(leagueText)
    this.leagueLabel.x = cx - this.leagueLabel.width / 2

    // Прогресс-бар (до 500г — порог лиги сюрпризов)
    const threshold = data.balanceHints?.surpriseExitThreshold ?? 500
    const target = isGrowth ? threshold : 1000
    const progress = Math.min(1, profile.weight / target)
    this.progressBar.setProgress(progress)
    this.progressText.text = `${Math.round(profile.weight)}гр/${target}гр`

    // Камбэк бафф
    if (comeback?.active) {
      this.comebackContainer.visible = true
      this.comebackBadgeText.text = `x${comeback.multiplier ?? 2}`
      this.comebackInfoLabel.setText(`на ${comeback.winsLeft ?? 0} побед!`)
      if (comeback.expiresAt) {
        const remain = new Date(comeback.expiresAt).getTime() - Date.now()
        if (remain > 0) {
          const m = Math.floor(remain / 60_000)
          const s = Math.floor((remain % 60_000) / 1_000)
          this.comebackTimerLabel.setText(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`)
        }
      }
    } else {
      this.comebackContainer.visible = false
    }

    // Яйцо масштабируется по массе
    this.updateEggScale()

    // Масса (крупно)
    this.weightLabel.setText(`${Math.round(profile.weight)}гр`)
    this.weightLabel.x = cx - this.weightLabel.width / 2

    // Подсказка
    if (isGrowth) {
      const remaining = Math.max(0, threshold - profile.weight)
      this.hintText.text = `Ещё ${Math.round(remaining)} гр. до лиги сюрпризов!`
    } else {
      this.hintText.text = 'Лига сюрпризов — будьте осторожны!'
    }
    this.hintText.x = cx - this.hintText.width / 2

    // Билеты (под кнопками)
    let ticketText = `${tickets.count}/${tickets.maxTickets}`
    if (tickets.nextRegenAt) {
      this.ticketRegenTarget = new Date(tickets.nextRegenAt).getTime()
    } else {
      this.ticketRegenTarget = null
      ticketText += ' (полный запас)'
    }
    this.ticketInfoLabel.setText(ticketText)
    this.ticketInfoLabel.x = cx - this.ticketInfoLabel.width / 2

    // Кнопка охоты
    this.huntButton.setLabel('Охота 🎟1')
    this.huntButton.setDisabled(tickets.count < 1)
  }

  /** Обновить таймер билетов */
  private updateTicketTimer(): void {
    if (!this.ticketRegenTarget) return

    const remainMs = this.ticketRegenTarget - Date.now()
    if (remainMs <= 0) {
      this.ticketRegenTarget = null
      this.refreshBootstrap()
      return
    }

    const data = profileData.value
    if (!data) return

    const m = Math.floor(remainMs / 60_000)
    const s = Math.floor((remainMs % 60_000) / 1_000)
    const timerStr = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    this.ticketInfoLabel.setText(
      `${data.tickets.count}/${data.tickets.maxTickets} (+1 через ${timerStr})`
    )
    this.ticketInfoLabel.x = DESIGN_WIDTH / 2 - this.ticketInfoLabel.width / 2
  }

  private async refreshBootstrap(): Promise<void> {
    try {
      const data = await metaClient.bootstrap()
      profileData.value = data
    } catch (err) {
      console.error('[MainScene] Ошибка обновления:', err)
    }
  }

  private async startHunt(): Promise<void> {
    this.huntButton.setDisabled(true)
    isLoading.value = true
    try {
      const result = await metaClient.startHunt()
      await DuelClient.connect(result.duelId, result.joinToken)
      pushScreen('hunt-search')
    } catch (err) {
      console.error('[MainScene] Ошибка охоты:', err)
    } finally {
      this.huntButton.setDisabled(false)
      isLoading.value = false
    }
  }

  // =========================================================================
  // Позиционирование
  // =========================================================================

  private layoutPositions(): void {
    const cx = DESIGN_WIDTH / 2
    const bottomArea = this.screenHeight

    // Кнопки — привязаны к нижней части (над навбаром)
    const btnRowY = bottomArea - 231
    this.shelterButton.x = PADDING
    this.shelterButton.y = btnRowY
    this.huntButton.x = cx - 256
    this.huntButton.y = btnRowY
    this.raidButton.x = DESIGN_WIDTH - PADDING - 144
    this.raidButton.y = btnRowY

    // Монумент — низ чуть ниже верха кнопок (кнопки перекрывают основание)
    this.eggContainer.y = btnRowY + 60

    // Инфо билетов — под кнопками
    this.ticketInfoLabel.y = btnRowY + 159

    // Масса — над кнопками (с запасом, чтобы текст не наползал)
    this.weightLabel.y = btnRowY - 220
    this.hintText.y = btnRowY - 100
  }

  override dispose(): void {
    this.unsub?.()
    this.unsub = null
    super.dispose()
  }
}
