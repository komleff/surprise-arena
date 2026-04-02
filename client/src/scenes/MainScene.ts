// Главный экран — по макету из Figma (1080×1920)
// Разрешение дизайна совпадает с Figma, координаты 1:1

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'
import { profileData, isLoading, pushScreen, showOverlay } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import * as DuelClient from '../services/DuelClient'
import { showToast } from '../ui/Toast'

// Шрифт из Figma (пользователь подключит файл отдельно, фоллбэк на Arial)
const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"

// Путь к ассетам
const A = '/main-menu/'

export class MainScene extends BaseScene {
  // Динамические текстовые элементы
  private nameText!: Text
  private ticketsText!: Text
  private shardsText!: Text
  private leagueLabel!: Text
  private progressText!: Text
  private weightText!: Text
  private hintText!: Text
  private ticketInfoText!: Text
  private costText!: Text

  // Спрайты для динамического обновления
  private leagueBarFill: Sprite | null = null
  private leagueBarFillMaxW = 0
  private leagueBarMask: Graphics | null = null
  private eggSprite: Sprite | null = null

  // Кнопки
  private huntBtn!: Container
  private shelterBtn!: Container
  private raidBtn!: Container

  private unsub: (() => void) | null = null
  private ticketRegenTarget: number | null = null

  override onEnter(): void {
    this.removeChildren()

    const bg = new Graphics()
    bg.rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT)
    bg.fill({ color: 0x0a0e17 })
    this.addChild(bg)

    this.loadAssets()
  }

  override onExit(): void {
    this.unsub?.()
    this.unsub = null
  }

  override update(_dt: number): void {
    this.updateTicketTimer()
  }

  private async loadAssets(): Promise<void> {
    try {
      const textures = await Assets.load([
        A + 'main_bg_dark.png',
        A + 'Column.png',
        A + 'egg.png',
        A + 'ava_bg.png',
        A + 'ava.png',
        A + 'ticket_bg.png',
        A + 'ticket.png',
        A + 'crystal_bg.png',
        A + 'crystal.png',
        A + 'Growth_League_bar_bg.png',
        A + 'Growth_League_bar.png',
        A + 'green_button 1.png',
        A + 'shelter_button.png',
        A + 'shelter_icon.png',
        A + 'raid_button.png',
        A + 'Raid_icon.png',
        A + 'Прямоугольник 7.png',
        A + 'Прямоугольник 774.png',
        A + 'egg_sh.png',
        A + 'wt_bg.png',
      ]) as Record<string, Texture>

      const t = (name: string) => textures[A + name] as Texture

      this.buildScene(t)
      this.refreshFromProfile()
      this.unsub = profileData.subscribe(() => this.refreshFromProfile())
    } catch (err) {
      console.warn('[MainScene] Не удалось загрузить ассеты:', err)
    }
  }

  private buildScene(t: (n: string) => Texture): void {
    // === ФОН (cover) ===
    const bgTex = t('main_bg_dark.png')
    const bgSprite = new Sprite(bgTex)
    const coverScale = Math.max(DESIGN_WIDTH / bgTex.width, DESIGN_HEIGHT / bgTex.height)
    bgSprite.scale.set(coverScale)
    bgSprite.x = (DESIGN_WIDTH - bgTex.width * coverScale) / 2
    bgSprite.y = (DESIGN_HEIGHT - bgTex.height * coverScale) / 2
    this.addChild(bgSprite)

    // === КОЛОННА ===
    this.addChild(this.spr(t('Column.png'), 227, 1002, 635))

    // === ТЕНЬ ЯЙЦА ===
    // Figma: x=365 y=1020 w=332 h=66, opacity=0.7
    const eggShadow = this.spr(t('egg_sh.png'), 365, 1020, 332)
    eggShadow.alpha = 0.7
    this.addChild(eggShadow)

    // === ЯЙЦО ===
    // Figma: x=336 y=555 w=408 h=511 → центр-низ (540, 1066)
    this.eggSprite = new Sprite(t('egg.png'))
    this.eggSprite.anchor.set(0.5, 1)
    this.eggSprite.position.set(540, 1066)
    this.eggSprite.scale.set(408 / t('egg.png').width)
    this.addChild(this.eggSprite)

    // === ВЕРХНЕЕ МЕНЮ ===
    this.addChild(this.spr(t('ava_bg.png'), 39, 74, 408))
    this.addChild(this.spr(t('ava.png'), 36, 66, 79))

    // Имя: Figma cx=272, y=88.61, size=34.793, color=#e5f3eb, shadow=#084a5b
    this.nameText = this.createText('', {
      fontSize: 35, fill: 0xe5f3eb,
      dropShadow: { color: 0x084a5b, angle: Math.PI / 2, distance: 3, blur: 1 },
    })
    this.nameText.anchor.set(0.5, 0.5)
    this.nameText.position.set(272, 107)
    this.addChild(this.nameText)

    // Билеты
    this.addChild(this.spr(t('ticket_bg.png'), 602, 74, 176))
    this.addChild(this.spr(t('ticket.png'), 576, 41, 105))

    // Число билетов: Figma cx=686.57, y=79.18, size=47.938, shadow=#084a5b
    this.ticketsText = this.createText('0', {
      fontSize: 48, fill: 0xe5f3eb,
      dropShadow: { color: 0x084a5b, angle: Math.PI / 2, distance: 3, blur: 1 },
    })
    this.ticketsText.anchor.set(0.5, 0.5)
    this.ticketsText.position.set(687, 105)
    this.addChild(this.ticketsText)

    // Кристаллы
    this.addChild(this.spr(t('crystal_bg.png'), 822, 73, 176))
    this.addChild(this.spr(t('crystal.png'), 796, 68, 84))

    // Число кристаллов: Figma cx=923.25, y=79.18, size=47.938, shadow=black
    this.shardsText = this.createText('0', {
      fontSize: 48, fill: 0xe5f3eb,
      dropShadow: { color: 0x000000, angle: Math.PI / 2, distance: 4, blur: 1 },
    })
    this.shardsText.anchor.set(0.5, 0.5)
    this.shardsText.position.set(923, 105)
    this.addChild(this.shardsText)

    // === ЛИГА ===
    // "Лига роста": Figma cx=536.57, y=222.2, size=54.558, stroke=#375D3A w=3, letterSpacing=2
    this.leagueLabel = this.createText('Лига роста', {
      fontSize: 55, fill: 0xe5f3eb,
      letterSpacing: 2,
      stroke: { color: 0x375D3A, width: 3 },
    })
    this.leagueLabel.anchor.set(0.5, 0.5)
    this.leagueLabel.position.set(537, 252)
    this.addChild(this.leagueLabel)

    // Фон бара: Figma 668×81 at (203, 306). PNG 669×81 (stroke center w=2)
    // Рисуем натуральный PNG без сжатия
    this.addChild(this.spr(t('Growth_League_bar_bg.png'), 203, 306, 669))

    // Заполнение бара: Figma 457×75 at (204, 309). PNG 463×81 (stroke outside w=3)
    // Натуральный размер + маска для прогресса (скругления не деформируются)
    this.leagueBarFill = this.spr(t('Growth_League_bar.png'), 201, 306, 463)
    this.leagueBarFillMaxW = 463
    const barMask = new Graphics()
    barMask.rect(201, 306, 463, 81).fill(0xffffff)
    this.addChild(barMask)
    this.leagueBarFill.mask = barMask
    this.leagueBarMask = barMask
    this.addChild(this.leagueBarFill)

    // Текст прогресса: по центру бара (203+669/2=537, 306+81/2=346)
    this.progressText = this.createText('0/500', {
      fontSize: 55, fill: 0xe5f3eb,
      stroke: { color: 0x375D3A, width: 3 },
    })
    this.progressText.anchor.set(0.5, 0.5)
    this.progressText.position.set(537, 346)
    this.addChild(this.progressText)

    // === ФОН МАССЫ ===
    // Figma: x=250 y=1081 w=578 h=96, opacity=0.8
    const wtBg = this.spr(t('wt_bg.png'), 250, 1081, 578)
    wtBg.alpha = 0.8
    this.addChild(wtBg)

    // === МАССА ===
    // Figma: cx≈540, y=1070, size=95.029, color=#fcdf50, stroke=#333130 w=2, shadow=#333130
    this.weightText = this.createText('0гр', {
      fontSize: 95, fill: 0xfcdf50,
      stroke: { color: 0x333130, width: 2 },
      dropShadow: { color: 0x333130, angle: Math.PI / 2, distance: 4, blur: 2 },
    })
    this.weightText.anchor.set(0.5, 0.5)
    this.weightText.position.set(540, 1129)
    this.addChild(this.weightText)

    // Подсказка: Figma cx≈540, y=1193, size=37.913, stroke=#333130 w=2, shadow=#333130
    this.hintText = this.createText('', {
      fontSize: 38, fill: 0xe5f3eb,
      stroke: { color: 0x333130, width: 2 },
      dropShadow: { color: 0x333130, angle: Math.PI / 2, distance: 4, blur: 0 },
    })
    this.hintText.anchor.set(0.5, 0.5)
    this.hintText.position.set(540, 1213)
    this.addChild(this.hintText)

    // === ПОДЛОЖКИ ПОД КНОПКОЙ ===
    // Figma: Прямоугольник 7 (нижняя тень): x=236, y=1479, 605×140
    // PNG 623×158 (stroke добавляет отступ), компенсируем позицию
    this.addChild(this.spr(t('Прямоугольник 7.png'), 227, 1470, 623))
    // Figma: Прямоугольник 774 (бирюзовая подложка): x=218, y=1387, 645×123
    // PNG 664×141 (stroke weight=9 добавляет ~9px), компенсируем позицию
    this.addChild(this.spr(t('Прямоугольник 774.png'), 209, 1378, 664))

    // === ЗЕЛЁНАЯ КНОПКА ОХОТА ===
    this.huntBtn = new Container()
    this.huntBtn.eventMode = 'static'
    this.huntBtn.cursor = 'pointer'

    // Figma: green_button 1: x=210, y=1383, 659×143
    this.huntBtn.addChild(this.spr(t('green_button 1.png'), 210, 1383, 659))

    // Контейнер «Охота 🎫 1» — центрируется на кнопке
    const huntContent = new Container()

    const huntLabel = this.createText('Охота', {
      fontSize: 66, fill: 0xe5f3eb,
      stroke: { color: 0x375D3A, width: 3 },
    })
    huntContent.addChild(huntLabel)

    this.costText = this.createText('1', {
      fontSize: 66, fill: 0xe5f3eb,
      stroke: { color: 0x375D3A, width: 3 },
    })
    this.costText.x = huntLabel.width + 100

    const huntTicket = new Sprite(t('ticket.png'))
    huntTicket.scale.set(97 / t('ticket.png').width)
    huntTicket.anchor.set(1, 0.5)
    huntTicket.x = this.costText.x + 23
    huntTicket.y = huntLabel.height / 2 - 5
    huntContent.addChild(huntTicket)
    huntContent.addChild(this.costText)

    // Центр кнопки: x=210+659/2=540, y=1383+143/2=1455
    huntContent.pivot.set(huntContent.width / 2, huntContent.height / 2)
    huntContent.position.set(540, 1455)
    this.huntBtn.addChild(huntContent)
    this.makePressable(this.huntBtn, () => this.startHunt())

    this.addChild(this.huntBtn)

    // Инфо билетов: Figma cx=538, y=1544, size=42.634
    this.ticketInfoText = this.createText('', {
      fontSize: 43, fill: 0xe5f3eb,
    })
    this.ticketInfoText.anchor.set(0.5, 0.5)
    this.ticketInfoText.position.set(538, 1574)
    this.addChild(this.ticketInfoText)

    // === УКРЫТИЕ ===
    this.shelterBtn = new Container()
    this.shelterBtn.eventMode = 'static'
    this.shelterBtn.cursor = 'pointer'

    this.shelterBtn.addChild(this.spr(t('shelter_button.png'), 14, 1377, 174))
    this.shelterBtn.addChild(this.spr(t('shelter_icon.png'), 35, 1358, 133))

    // "УКРЫТИЕ": Figma cx=100.82, y=1487.67, size=30, uppercase, white, stroke=#2A5435 w=3
    const shelterLabel = this.createText('УКРЫТИЕ', {
      fontSize: 30, fill: 0xffffff,
      stroke: { color: 0x2A5435, width: 3 },
    })
    shelterLabel.anchor.set(0.5, 0.5)
    shelterLabel.position.set(101, 1504)
    this.shelterBtn.addChild(shelterLabel)
    this.makePressable(this.shelterBtn, () => showOverlay('shelter'))

    this.addChild(this.shelterBtn)

    // === РЕЙД ===
    this.raidBtn = new Container()
    this.raidBtn.eventMode = 'static'
    this.raidBtn.cursor = 'pointer'

    this.raidBtn.addChild(this.spr(t('raid_button.png'), 892, 1377, 174))
    this.raidBtn.addChild(this.spr(t('Raid_icon.png'), 918, 1361, 123))

    // "РЕЙД": Figma cx=979.6, y=1482.19, size=30, uppercase, white, stroke=#251F3F w=3
    const raidLabel = this.createText('РЕЙД', {
      fontSize: 30, fill: 0xffffff,
      stroke: { color: 0x251F3F, width: 3 },
    })
    raidLabel.anchor.set(0.5, 0.5)
    raidLabel.position.set(980, 1503)
    this.raidBtn.addChild(raidLabel)
    this.makePressable(this.raidBtn, () => showOverlay('leaderboard'))

    this.addChild(this.raidBtn)

  }

  // === Утилиты ===

  /** Эффект нажатия: уменьшение до 97%, действие при отпускании */
  private makePressable(btn: Container, action: () => void): void {
    const bounds = btn.getBounds()
    const cx = bounds.x + bounds.width / 2
    const cy = bounds.y + bounds.height / 2
    btn.pivot.set(cx, cy)
    btn.position.set(cx, cy)

    let pressed = false
    btn.on('pointerdown', () => {
      pressed = true
      btn.scale.set(0.97)
    })
    btn.on('pointerup', () => {
      if (!pressed) return
      pressed = false
      btn.scale.set(1)
      action()
    })
    btn.on('pointerupoutside', () => {
      pressed = false
      btn.scale.set(1)
    })
  }

  /** Создать спрайт по Figma-координатам (1:1 с дизайном) */
  private spr(tex: Texture, x: number, y: number, w: number): Sprite {
    const s = new Sprite(tex)
    s.scale.set(w / tex.width)
    s.position.set(x, y)
    return s
  }

  /** Создать текст с точными стилями из Figma */
  private createText(str: string, opts: {
    fontSize: number
    fill: number
    letterSpacing?: number
    stroke?: { color: number; width: number }
    dropShadow?: { color: number; alpha?: number; angle: number; distance: number; blur: number }
  }): Text {
    const style: Partial<TextStyle> = {
      fontFamily: FONT,
      fontSize: opts.fontSize,
      fill: opts.fill,
      letterSpacing: opts.letterSpacing ?? 0,
      align: 'center',
    }
    if (opts.stroke) {
      style.stroke = { color: opts.stroke.color, width: opts.stroke.width }
    }
    if (opts.dropShadow) {
      (style as Record<string, unknown>).dropShadow = true;
      (style as Record<string, unknown>).dropShadowColor = opts.dropShadow.color;
      (style as Record<string, unknown>).dropShadowAlpha = opts.dropShadow.alpha ?? 1;
      (style as Record<string, unknown>).dropShadowAngle = opts.dropShadow.angle;
      (style as Record<string, unknown>).dropShadowDistance = opts.dropShadow.distance;
      (style as Record<string, unknown>).dropShadowBlur = opts.dropShadow.blur
    }
    return new Text({ text: str, style: new TextStyle(style) })
  }

  // === Обновление данных ===

  private refreshFromProfile(): void {
    const data = profileData.value
    if (!data) return

    const { profile, tickets, shards } = data

    this.nameText.text = profile.displayName
    this.ticketsText.text = `${tickets.count}`
    this.shardsText.text = `${shards.balance}`

    const isGrowth = profile.league === 'growth'
    this.leagueLabel.text = isGrowth ? 'Лига роста' : 'Лига сюрпризов'
    // Figma: роста fill=#e5f3eb stroke=#375d3a, сюрпризов fill=#ecb8ff stroke=#65009a
    this.leagueLabel.style.fill = isGrowth ? 0xe5f3eb : 0xecb8ff
    this.leagueLabel.style.stroke = { color: isGrowth ? 0x375D3A : 0x65009A, width: 3 }
    this.progressText.style.stroke = { color: isGrowth ? 0x375D3A : 0x7837B4, width: 3 }

    const threshold = data.balanceHints?.surpriseExitThreshold ?? 500
    const target = isGrowth ? threshold : 1000
    const progress = Math.min(1, profile.weight / target)
    if (this.leagueBarMask) {
      this.leagueBarMask.clear()
      this.leagueBarMask.rect(201, 306, this.leagueBarFillMaxW * progress, 81).fill(0xffffff)
    }
    this.progressText.text = `${Math.round(profile.weight)}гр/${target}гр`

    this.weightText.text = `${Math.round(profile.weight)}гр`

    // Масштаб яйца по массе (anchor=center-bottom, растёт вверх)
    if (this.eggSprite) {
      const baseScale = 408 / this.eggSprite.texture.width
      const weightFactor = Math.min(1.3, Math.max(0.8, profile.weight / 500))
      this.eggSprite.scale.set(baseScale * weightFactor)
    }

    if (isGrowth) {
      const remaining = Math.max(0, threshold - profile.weight)
      this.hintText.text = `Ещё ${Math.round(remaining)} гр. до лиги сюрпризов!`
    } else {
      this.hintText.text = 'Лига сюрпризов — будьте осторожны!'
    }

    let ticketStr = `${tickets.count}/${tickets.maxTickets}`
    if (tickets.nextRegenAt) {
      this.ticketRegenTarget = new Date(tickets.nextRegenAt).getTime()
    } else {
      this.ticketRegenTarget = null
      ticketStr += ' (полный запас)'
    }
    this.ticketInfoText.text = ticketStr
  }

  private updateTicketTimer(): void {
    if (!this.ticketRegenTarget) return
    const remain = this.ticketRegenTarget - Date.now()
    if (remain <= 0) {
      this.ticketRegenTarget = null
      this.refreshBootstrap()
      return
    }
    const data = profileData.value
    if (!data) return
    const m = Math.floor(remain / 60_000)
    const s = Math.floor((remain % 60_000) / 1_000)
    this.ticketInfoText.text = `${data.tickets.count}/${data.tickets.maxTickets} (+1 через ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')})`
  }

  private async refreshBootstrap(): Promise<void> {
    try {
      profileData.value = await metaClient.bootstrap()
    } catch (err) {
      console.error('[MainScene] Ошибка обновления:', err)
    }
  }

  private async startHunt(): Promise<void> {
    isLoading.value = true
    try {
      const result = await metaClient.startHunt()
      await DuelClient.connect(result.duelId, result.joinToken)
      pushScreen('hunt-search')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      showToast(msg)
    } finally {
      isLoading.value = false
    }
  }

  override dispose(): void {
    this.unsub?.()
    this.unsub = null
    super.dispose()
  }
}
