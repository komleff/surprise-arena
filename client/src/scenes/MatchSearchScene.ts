// Экран поиска + выбора действия — единый flow с анимацией шторок
//
// Фазы:
// 1) Searching   — тёмный фон, пульсация "?", ищем соперника
// 2) Closing     — синий/красный спрайты смыкаются к центру (шторки закрываются)
// 3) Lightning   — молния в месте стыка
// 4) FoundPause  — "Соперник найден!" — короткая пауза
// 5) ShowButtons — кнопки АТАКОВАТЬ / ОТСТУПИТЬ выезжают снизу
// 6) Ready       — таймер обратного отсчёта, ожидание выбора
// 7) Opening     — шторки размыкаются, переход на следующий экран

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { popScreen, pushScreen, navigateTo, profileData } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { Action, DuelPhase } from '@surprise-arena/shared'
import { metaClient } from '../api/metaClient'
import { DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const W = '/wait/'
const F = '/find/'

const enum AnimPhase {
  Searching,
  Closing,      // Шторки закрываются
  Lightning,    // Молния
  FoundPause,   // Пауза "Соперник найден!"
  ShowButtons,  // Кнопки выезжают снизу
  Ready,        // Ожидание выбора (таймер)
  Opening,      // Шторки открываются → переход
}

// Тайминги (секунды)
const CLOSE_DURATION = 0.6
const LIGHTNING_DURATION = 0.4
const FOUND_PAUSE = 0.8
const BUTTONS_DURATION = 0.4
const OPEN_DURATION = 0.5

export class MatchSearchScene extends BaseScene {
  private unsubs: (() => void)[] = []
  private pulseTime = 0

  // UI элементы
  private titleText!: Text
  private oppContainer!: Container
  private questionText!: Text
  private searchIcon!: Sprite

  // Шторки
  private blueBg!: Sprite
  private redBg!: Sprite
  private lightning!: Sprite
  // Начальные/конечные позиции шторок
  private blueOpenX = 0  // Позиция когда шторка открыта (за экраном)
  private blueClosedX = 0 // Позиция когда шторка закрыта
  private redOpenX = 0
  private redClosedX = 0

  // Кнопки
  private buttonsContainer!: Container

  // Таймер
  private timerText!: Text
  private timerBar!: Graphics
  private timerBarBg!: Graphics
  private elapsed = 0
  private totalMs = 0

  // Анимация
  private animPhase = AnimPhase.Searching
  private animTimer = 0
  private nextScreen: 'battle-wait' | 'battle-defender' = 'battle-wait'

  // Текстуры
  private textures!: Record<string, Texture>

  override onEnter(): void {
    this.removeChildren()
    this.unsubs = []
    this.pulseTime = 0
    this.animPhase = AnimPhase.Searching
    this.animTimer = 0

    this.elapsed = 0
    this.totalMs = 0
    this.loadAssets()
  }

  override onExit(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
  }

  override update(dt: number): void {
    if (!this.titleText) return

    switch (this.animPhase) {
      case AnimPhase.Searching: {
        this.pulseTime += dt * 3
        const scale = 1 + Math.sin(this.pulseTime) * 0.05
        this.oppContainer.scale.set(scale)
        this.oppContainer.pivot.set(862, 764)
        this.oppContainer.position.set(862, 764)
        break
      }
      case AnimPhase.Closing: {
        this.animTimer += dt
        const t = Math.min(this.animTimer / CLOSE_DURATION, 1)
        const ease = 1 - Math.pow(1 - t, 3) // ease-out cubic
        this.blueBg.x = this.blueOpenX + (this.blueClosedX - this.blueOpenX) * ease
        this.redBg.x = this.redOpenX + (this.redClosedX - this.redOpenX) * ease
        this.blueBg.alpha = ease
        this.redBg.alpha = ease
        if (t >= 1) {
          this.animPhase = AnimPhase.Lightning
          this.animTimer = 0
        }
        break
      }
      case AnimPhase.Lightning: {
        this.animTimer += dt
        const t = Math.min(this.animTimer / LIGHTNING_DURATION, 1)
        // Только fade-in, без масштабирования — молния появляется на месте
        this.lightning.alpha = t
        if (t >= 1) {
          this.animPhase = AnimPhase.FoundPause
          this.animTimer = 0
          this.titleText.text = 'Соперник найден!'
        }
        break
      }
      case AnimPhase.FoundPause: {
        this.animTimer += dt
        if (this.animTimer >= FOUND_PAUSE) {
          this.animPhase = AnimPhase.ShowButtons
          this.animTimer = 0
          this.buttonsContainer.visible = true
        }
        break
      }
      case AnimPhase.ShowButtons: {
        this.animTimer += dt
        const t = Math.min(this.animTimer / BUTTONS_DURATION, 1)
        const ease = 1 - Math.pow(1 - t, 3)
        this.buttonsContainer.y = DESIGN_HEIGHT + (0 - DESIGN_HEIGHT) * ease
        if (t >= 1) {
          this.buttonsContainer.y = 0
          this.animPhase = AnimPhase.Ready
          this.totalMs = DuelClient.timeoutMs.value || 15_000
          this.elapsed = 0
          this.timerText.visible = true
          this.timerBarBg.visible = true
          this.timerBar.visible = true
        }
        break
      }
      case AnimPhase.Ready: {
        if (this.totalMs > 0) {
          this.elapsed += dt * 1000
          const remaining = Math.max(0, this.totalMs - this.elapsed)
          this.timerText.text = `${Math.ceil(remaining / 1000)} сек`
          const progress = remaining / this.totalMs
          const barW = 800
          this.timerBar.clear()
          this.timerBar.roundRect(0, 0, barW * progress, 12, 6)
          this.timerBar.fill({ color: 0xff4444 })
        }
        break
      }
      case AnimPhase.Opening: {
        this.animTimer += dt
        const t = Math.min(this.animTimer / OPEN_DURATION, 1)
        const ease = t * t * t // ease-in cubic
        // Шторки расходятся
        this.blueBg.x = this.blueClosedX + (this.blueOpenX - this.blueClosedX) * ease
        this.redBg.x = this.redClosedX + (this.redOpenX - this.redClosedX) * ease
        this.lightning.alpha = 1 - ease
        // Кнопки уезжают вниз
        this.buttonsContainer.y = DESIGN_HEIGHT * ease
        if (t >= 1) {
          pushScreen(this.nextScreen)
        }
        break
      }
    }
  }

  // =========================================================================
  // Загрузка ассетов
  // =========================================================================

  private async loadAssets(): Promise<void> {
    try {
      this.textures = await Assets.load([
        W + 'search_opponent_bg.png',
        W + 'search_opponent_vfx.png',
        W + 'egg_player.png',
        W + 'egg.png',
        W + 'egg_opponent.png',
        W + 'back_button 1.png',
        W + 'search.png',
        F + 'ava 1.png',
        F + 'cup.png',
        F + 'blue_bg.png',
        F + 'red_bg.png',
        F + 'lightning 1.png',
        F + 'egg_player_bg.png',
        F + 'egg.png',
        F + 'egg_opp.png',
        F + 'green_button 2.png',
        F + 'retreat_button 1.png',
        F + 'icon_sword 1.png',
        F + 'icon_flag 1.png',
        F + 'Прямоугольник 772 копия.png',
        F + 'Прямоугольник 571.png',
        F + 'Group 2.png',
      ]) as Record<string, Texture>

      this.buildScene()
    } catch (err) {
      console.warn('[MatchSearchScene] Ошибка загрузки ассетов:', err)
    }
  }

  // =========================================================================
  // Утилиты
  // =========================================================================

  private t(path: string): Texture {
    return this.textures[path] as Texture
  }

  private spr(tex: Texture, x: number, y: number, w: number): Sprite {
    const s = new Sprite(tex)
    s.scale.set(w / tex.width)
    s.position.set(x, y)
    return s
  }

  private txt(str: string, opts: {
    fontSize: number; fill: number
    dropShadow?: { color: number; distance: number; blur: number }
    stroke?: { color: number; width: number }
    align?: 'left' | 'center' | 'right'
  }): Text {
    const style: Partial<TextStyle> = {
      fontFamily: FONT,
      fontSize: opts.fontSize,
      fill: opts.fill,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: opts.align ?? 'left',
    }
    if (opts.stroke) {
      style.stroke = { color: opts.stroke.color, width: opts.stroke.width }
    }
    if (opts.dropShadow) {
      (style as Record<string, unknown>).dropShadow = true;
      (style as Record<string, unknown>).dropShadowColor = opts.dropShadow.color;
      (style as Record<string, unknown>).dropShadowAngle = Math.PI / 2;
      (style as Record<string, unknown>).dropShadowDistance = opts.dropShadow.distance;
      (style as Record<string, unknown>).dropShadowBlur = opts.dropShadow.blur
    }
    return new Text({ text: str, style: new TextStyle(style) })
  }

  // =========================================================================
  // Построение сцены
  // =========================================================================

  private buildScene(): void {
    // === Тёмный фон поиска ===
    this.addChild(this.spr(this.t(W + 'search_opponent_bg.png'), 0, 0, 1080))
    this.addChild(this.spr(this.t(W + 'search_opponent_vfx.png'), 0, 0, 1080))

    // === Шторки (начинают за экраном) ===
    // Синий — уезжает влево
    this.blueClosedX = 0
    this.blueOpenX = -DESIGN_WIDTH
    this.blueBg = this.spr(this.t(F + 'blue_bg.png'), this.blueOpenX, 0, 734)
    this.blueBg.alpha = 0
    this.addChild(this.blueBg)

    // Красный — уезжает вправо
    this.redClosedX = 257
    this.redOpenX = 257 + DESIGN_WIDTH
    this.redBg = this.spr(this.t(F + 'red_bg.png'), this.redOpenX, 0, 823)
    this.redBg.alpha = 0
    this.addChild(this.redBg)

    // === Молния (скрыта) ===
    this.lightning = this.spr(this.t(F + 'lightning 1.png'), 304, 12, 426)
    this.lightning.alpha = 0
    this.addChild(this.lightning)

    // === Кнопка "Отмена" ===
    const cancelBtn = new Container()
    cancelBtn.eventMode = 'static'
    cancelBtn.cursor = 'pointer'
    cancelBtn.addChild(this.spr(this.t(W + 'back_button 1.png'), 44, 63, 200))

    const cancelText = this.txt('Отмена', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x841023, distance: 3, blur: 1 },
    })
    cancelText.anchor.set(0.5, 0.5)
    cancelText.position.set(144, 112)
    cancelBtn.addChild(cancelText)

    cancelBtn.on('pointerdown', () => {
      DuelClient.disconnect()
      popScreen()
    })
    this.addChild(cancelBtn)

    // === Заголовок ===
    this.titleText = this.txt('Ищем соперника...', {
      fontSize: 50, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    this.titleText.anchor.set(0.5, 0.5)
    this.titleText.position.set(540, 244)
    this.addChild(this.titleText)

    // === Таймер (скрыт) ===
    this.timerText = this.txt('', {
      fontSize: 35, fill: 0xc0c6e9, align: 'center',
    })
    this.timerText.anchor.set(0.5, 0.5)
    this.timerText.position.set(540, 310)
    this.timerText.visible = false
    this.addChild(this.timerText)

    const barW = 800
    this.timerBarBg = new Graphics()
    this.timerBarBg.roundRect(0, 0, barW, 12, 6)
    this.timerBarBg.fill({ color: 0x1a2a4a, alpha: 0.6 })
    this.timerBarBg.position.set(540 - barW / 2, 340)
    this.timerBarBg.visible = false
    this.addChild(this.timerBarBg)

    this.timerBar = new Graphics()
    this.timerBar.roundRect(0, 0, barW, 12, 6)
    this.timerBar.fill({ color: 0xff4444 })
    this.timerBar.position.set(540 - barW / 2, 340)
    this.timerBar.visible = false
    this.addChild(this.timerBar)

    // =======================================================================
    // Левый игрок (я)
    // =======================================================================
    this.addChild(this.spr(this.t(F + 'ava 1.png'), 52, 416, 94))

    const profile = profileData.value?.profile
    const nameText = this.txt(profile?.displayName ?? '—', {
      fontSize: 30, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    nameText.position.set(157, 422)
    this.addChild(nameText)

    // Место: пока недоступно из bootstrap — показываем "—"
    const rankText = this.txt('МЕСТО:', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    rankText.position.set(158, 463)
    this.addChild(rankText)

    // Значение места + кубок — после текста "МЕСТО:"
    const myRankVal = this.txt('—', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    myRankVal.position.set(340, 463)
    this.addChild(myRankVal)

    this.addChild(this.spr(this.t(F + 'cup.png'), 390, 464, 41))

    // Загрузим позицию из лидерборда
    this.loadMyPosition(myRankVal)
    this.addChild(this.spr(this.t(W + 'egg_player.png'), 60, 578, 327))
    this.addChild(this.spr(this.t(W + 'egg.png'), 132, 624, 181))

    const weightText = this.txt(`${Math.round(profile?.weight ?? 0)}гр`, {
      fontSize: 82, fill: 0xfcdf50,
      dropShadow: { color: 0x234862, distance: 5, blur: 2 },
    })
    weightText.anchor.set(0.5, 0.5)
    weightText.position.set(226, 887)
    this.addChild(weightText)

    // =======================================================================
    // Правый блок — "?" соперник
    // =======================================================================
    this.oppContainer = new Container()

    this.oppContainer.addChild(this.spr(this.t(W + 'egg_opponent.png'), 699, 575, 325))

    this.questionText = this.txt('?', {
      fontSize: 185, fill: 0x4732b7, align: 'center',
    })
    this.questionText.anchor.set(0.5, 0.5)
    this.questionText.position.set(867, 753)
    this.oppContainer.addChild(this.questionText)

    this.searchIcon = this.spr(this.t(W + 'search.png'), 932, 886, 83)
    this.oppContainer.addChild(this.searchIcon)

    this.addChild(this.oppContainer)

    // =======================================================================
    // Кнопки (скрыты, выезжают снизу)
    // =======================================================================
    this.buttonsContainer = new Container()
    this.buttonsContainer.visible = false
    this.buttonsContainer.y = DESIGN_HEIGHT
    this.buildButtons()
    this.addChild(this.buttonsContainer)

    // =======================================================================
    // Подписки
    // =======================================================================
    this.unsubs.push(
      DuelClient.duelPhase.subscribe(() => this.checkPhase()),
    )
    this.unsubs.push(
      DuelClient.targetInfo.subscribe(() => this.checkTarget()),
    )
    this.unsubs.push(
      DuelClient.duelError.subscribe(() => {
        const err = DuelClient.duelError.value
        if (err) {
          this.titleText.text = err
          this.titleText.style.fill = 0xff4444
        }
      }),
    )
    this.unsubs.push(
      DuelClient.duelResult.subscribe(() => {
        if (DuelClient.duelResult.value) {
          navigateTo('battle-result')
        }
      }),
    )
    this.unsubs.push(
      DuelClient.timeoutMs.subscribe(() => {
        if (DuelClient.timeoutMs.value > 0 && this.animPhase === AnimPhase.Ready) {
          this.totalMs = DuelClient.timeoutMs.value
          this.elapsed = 0
        }
      }),
    )

    this.checkPhase()
    this.checkTarget()
  }

  // =========================================================================
  // Кнопки АТАКОВАТЬ / ОТСТУПИТЬ
  // =========================================================================

  private buildButtons(): void {
    const tf = (name: string) => this.textures[F + name] as Texture

    // Роль "Атакует" — свой (подложка cx=215, cy=1003)
    this.buttonsContainer.addChild(this.spr(tf('Прямоугольник 571.png'), 70, 975, 290))
    this.buttonsContainer.addChild(this.spr(tf('Group 2.png'), 103, 986, 46))
    const myRole = this.txt('Атакует', { fontSize: 38, fill: 0xffc1ca })
    myRole.anchor.set(0, 0.5)
    myRole.position.set(157, 1007)
    this.buttonsContainer.addChild(myRole)

    // Роль "Атакует" — соперник (подложка cx=865, cy=1003)
    this.buttonsContainer.addChild(this.spr(tf('Прямоугольник 571.png'), 720, 975, 290))
    this.buttonsContainer.addChild(this.spr(tf('Group 2.png'), 753, 986, 46))
    const oppRole = this.txt('Атакует', { fontSize: 38, fill: 0xffc1ca })
    oppRole.anchor.set(0, 0.5)
    oppRole.position.set(807, 1007)
    this.buttonsContainer.addChild(oppRole)

    // --- АТАКОВАТЬ ---
    this.buttonsContainer.addChild(this.spr(tf('Прямоугольник 772 копия.png'), 240, 1319, 606))

    const rewardLabel = this.txt('Награда:', { fontSize: 37, fill: 0xffd800 })
    rewardLabel.position.set(272, 1398)
    this.buttonsContainer.addChild(rewardLabel)

    const rewardVal = this.txt('+??гр', { fontSize: 37, fill: 0xffffff })
    rewardVal.position.set(440, 1398)
    this.buttonsContainer.addChild(rewardVal)

    const riskLabel = this.txt('Риск:', { fontSize: 37, fill: 0xabb8e5 })
    riskLabel.position.set(582, 1398)
    this.buttonsContainer.addChild(riskLabel)

    const riskVal = this.txt('высокий', { fontSize: 37, fill: 0xffffff })
    riskVal.position.set(672, 1398)
    this.buttonsContainer.addChild(riskVal)

    const attackBtn = new Container()
    attackBtn.eventMode = 'static'
    attackBtn.cursor = 'pointer'
    attackBtn.addChild(this.spr(tf('green_button 2.png'), 210, 1244, 659))

    const attackText = this.txt('АТАКОВАТЬ', {
      fontSize: 56, fill: 0xffffff, align: 'center',
    })
    attackText.anchor.set(0.5, 0.5)
    attackText.position.set(520, 1316)
    attackBtn.addChild(attackText)
    // Иконка меча справа от текста
    attackBtn.addChild(this.spr(tf('icon_sword 1.png'), 700, 1282, 68))

    this.makePressable(attackBtn, () => this.onChooseAction(Action.Attack))
    this.buttonsContainer.addChild(attackBtn)

    // --- ОТСТУПИТЬ ---
    this.buttonsContainer.addChild(this.spr(tf('Прямоугольник 772 копия.png'), 237, 1605, 606))

    const retreatRewardLabel = this.txt('Награда:', { fontSize: 37, fill: 0xffd800 })
    retreatRewardLabel.position.set(277, 1684)
    this.buttonsContainer.addChild(retreatRewardLabel)

    const retreatRewardVal = this.txt('+0гр', { fontSize: 37, fill: 0xffffff })
    retreatRewardVal.position.set(445, 1684)
    this.buttonsContainer.addChild(retreatRewardVal)

    const retreatRiskLabel = this.txt('Риск:', { fontSize: 37, fill: 0xabb8e5 })
    retreatRiskLabel.position.set(587, 1684)
    this.buttonsContainer.addChild(retreatRiskLabel)

    const retreatRiskVal = this.txt('нет', { fontSize: 37, fill: 0xffffff })
    retreatRiskVal.position.set(677, 1684)
    this.buttonsContainer.addChild(retreatRiskVal)

    const retreatBtn = new Container()
    retreatBtn.eventMode = 'static'
    retreatBtn.cursor = 'pointer'
    retreatBtn.addChild(this.spr(tf('retreat_button 1.png'), 210, 1532, 659))

    // Два текста по центру кнопки: "ОТСТУПИТЬ" + "Билеты не вернутся"
    const retreatText = this.txt('ОТСТУПИТЬ', {
      fontSize: 56, fill: 0xffffff, align: 'center',
    })
    retreatText.anchor.set(0.5, 0.5)
    retreatText.position.set(500, 1588)
    retreatBtn.addChild(retreatText)

    const retreatWarning = this.txt('Билеты не вернутся', {
      fontSize: 26, fill: 0xffffff, align: 'center',
    })
    retreatWarning.anchor.set(0.5, 0.5)
    retreatWarning.position.set(500, 1626)
    retreatWarning.alpha = 0.6
    retreatBtn.addChild(retreatWarning)

    // Иконка флага справа от текста
    retreatBtn.addChild(this.spr(tf('icon_flag 1.png'), 690, 1565, 68))

    this.makePressable(retreatBtn, () => this.onChooseAction(Action.Flee))
    this.buttonsContainer.addChild(retreatBtn)
  }

  // =========================================================================
  // Логика
  // =========================================================================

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

  /** Выбор действия → отправка + анимация размыкания шторок */
  private onChooseAction(action: Action): void {
    if (this.animPhase !== AnimPhase.Ready) return
    DuelClient.sendAttackerChoice(action)
    this.nextScreen = 'battle-wait'
    this.animPhase = AnimPhase.Opening
    this.animTimer = 0
  }

  private checkPhase(): void {
    const phase = DuelClient.duelPhase.value

    if (phase === DuelPhase.AttackerChoice || phase === DuelPhase.DefenderChoice) {
      if (this.animPhase === AnimPhase.Searching) {
        // DEBUG: задержка 4 сек чтобы посмотреть анимацию поиска
        setTimeout(() => this.startFoundAnimation(), 4000)
      }
    }

    // Если защитник и кнопки уже показаны — переход на экран защиты
    if (phase === DuelPhase.DefenderChoice && this.animPhase === AnimPhase.Ready) {
      this.nextScreen = 'battle-defender'
      this.animPhase = AnimPhase.Opening
      this.animTimer = 0
    }
  }

  private checkTarget(): void {
    // Данные соперника обновятся при запуске анимации
  }

  /** Запуск анимации закрытия шторок */
  private startFoundAnimation(): void {
    this.animPhase = AnimPhase.Closing
    this.animTimer = 0

    // Сбрасываем пульсацию "?"
    this.oppContainer.scale.set(1)
    this.oppContainer.pivot.set(0, 0)
    this.oppContainer.position.set(0, 0)

    // Скрываем "?" и лупу
    this.questionText.visible = false
    this.searchIcon.visible = false

    // Показываем яйцо соперника
    const oppBg = this.oppContainer.getChildAt(0)
    if (oppBg) oppBg.visible = false

    const eggPlayerTex = this.t(W + 'egg_player.png')
    const eggTex = this.t(W + 'egg.png')

    if (eggPlayerTex && eggTex) {
      // Зеркалённая подложка
      const newBg = this.spr(eggPlayerTex, 0, 575, 327)
      newBg.anchor.set(0, 0)
      newBg.scale.x = -327 / eggPlayerTex.width
      newBg.x = 699 + 327
      this.oppContainer.addChild(newBg)

      // Яйцо соперника
      this.oppContainer.addChild(this.spr(eggTex, 773, 624, 181))

      // Данные соперника
      const info = DuelClient.targetInfo.value
      if (info) {
        const oppWeight = this.txt(`${Math.round(info.weight)}гр`, {
          fontSize: 82, fill: 0xfcdf50,
          dropShadow: { color: 0x234862, distance: 5, blur: 2 },
        })
        oppWeight.anchor.set(0.5, 0.5)
        oppWeight.position.set(862, 887)
        this.oppContainer.addChild(oppWeight)

        // Аватар соперника справа
        this.addChild(this.spr(this.t(F + 'ava 1.png'), 934, 416, 94))

        // Имя справа
        const oppName = this.txt(info.displayName, {
          fontSize: 30, fill: 0xf9fade,
          dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
        })
        oppName.anchor.set(1, 0)
        oppName.position.set(921, 422)
        this.addChild(oppName)

        // Место соперника (для ботов — рандомное)
        const oppPos = info.isBot
          ? Math.floor(Math.random() * 900) + 100
          : 0

        const oppRankLabel = this.txt('МЕСТО:', {
          fontSize: 37, fill: 0xf9fade,
          dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
        })
        oppRankLabel.anchor.set(1, 0)
        oppRankLabel.position.set(820, 463)
        this.addChild(oppRankLabel)

        const oppRankVal = this.txt(`${oppPos > 0 ? oppPos : '—'}`, {
          fontSize: 37, fill: 0xf9fade,
          dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
        })
        oppRankVal.anchor.set(1, 0)
        oppRankVal.position.set(920, 463)
        this.addChild(oppRankVal)

        // Кубок после значения
        this.addChild(this.spr(this.t(F + 'cup.png'), 925, 465, 41))
      }
    }
  }

  /** Загрузить свою позицию из лидерборда */
  private async loadMyPosition(label: Text): Promise<void> {
    try {
      const entries = await metaClient.getLeaderboard()
      const myId = profileData.value?.profile.id
      const me = entries.find(e => e.isSelf || e.profileId === myId)
      if (me) label.text = `${me.position}`
    } catch {
      // Не критично — оставляем "—"
    }
  }

  override dispose(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
    super.dispose()
  }
}
