// Экран выбора нападающего — атака или побег (таймер 15 сек)
// Лайаут по макету Figma (1080×1920): split blue/red bg, два игрока, кнопки внизу

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { navigateTo, pushScreen, profileData } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { Action, DuelPhase } from '@surprise-arena/shared'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const F = '/find/'

export class BattleAttackerScene extends BaseScene {
  private unsubs: (() => void)[] = []
  private elapsed = 0
  private totalMs = 0

  // Динамические тексты
  private timerText!: Text
  private timerBar!: Graphics
  private myNameText!: Text
  private myWeightText!: Text
  private myRankText!: Text
  private oppNameText!: Text
  private oppWeightText!: Text
  private oppRankText!: Text
  private waitText!: Text

  override onEnter(): void {
    this.removeChildren()
    this.unsubs = []
    this.elapsed = 0
    this.totalMs = DuelClient.timeoutMs.value || 15_000

    this.loadAssets()
  }

  override onExit(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
  }

  override update(dt: number): void {
    if (this.totalMs <= 0 || !this.timerText) return

    this.elapsed += dt * 1000
    const remaining = Math.max(0, this.totalMs - this.elapsed)
    const sec = Math.ceil(remaining / 1000)

    this.timerText.text = `${sec} сек`

    // Обновляем прогресс-бар таймера
    const progress = remaining / this.totalMs
    const barW = 800
    this.timerBar.clear()
    this.timerBar.roundRect(0, 0, barW * progress, 12, 6)
    this.timerBar.fill({ color: 0xff4444 })
  }

  // =========================================================================

  private async loadAssets(): Promise<void> {
    try {
      const textures = await Assets.load([
        F + 'blue_bg.png',
        F + 'red_bg.png',
        F + 'lightning 1.png',
        F + 'egg_player_bg.png',
        F + 'egg.png',
        F + 'egg_opp.png',
        F + 'ava 1.png',
        F + 'cup.png',
        F + 'Group 2.png',
        F + 'green_button 2.png',
        F + 'retreat_button 1.png',
        F + 'icon_sword 1.png',
        F + 'icon_flag 1.png',
        F + 'Прямоугольник 772 копия.png',
        F + 'Прямоугольник 571.png',
      ]) as Record<string, Texture>

      const t = (name: string) => textures[F + name] as Texture
      this.buildScene(t)
    } catch (err) {
      console.warn('[BattleAttackerScene] Ошибка загрузки ассетов:', err)
    }
  }

  // =========================================================================
  // Утилиты
  // =========================================================================

  private spr(tex: Texture, x: number, y: number, w: number): Sprite {
    const s = new Sprite(tex)
    s.scale.set(w / tex.width)
    s.position.set(x, y)
    return s
  }

  private txt(str: string, opts: {
    fontSize: number; fill: number
    stroke?: { color: number; width: number }
    dropShadow?: { color: number; distance: number; blur: number }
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

  private buildScene(t: (n: string) => Texture): void {
    // === Фон: синий слева + красный справа ===
    this.addChild(this.spr(t('blue_bg.png'), 0, 0, 734))
    this.addChild(this.spr(t('red_bg.png'), 257, 0, 823))

    // === Молния по центру: Figma (304, 12, w=426) ===
    this.addChild(this.spr(t('lightning 1.png'), 304, 12, 426))

    // === Заголовок "Соперник найден!": center (540, 244), size=50, #f9fade ===
    const title = this.txt('Соперник найден!', {
      fontSize: 50, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    title.anchor.set(0.5, 0.5)
    title.position.set(540, 244)
    this.addChild(title)

    // === Таймер (под заголовком) ===
    this.timerText = this.txt(`${Math.ceil(this.totalMs / 1000)} сек`, {
      fontSize: 35, fill: 0xc0c6e9, align: 'center',
    })
    this.timerText.anchor.set(0.5, 0.5)
    this.timerText.position.set(540, 310)
    this.addChild(this.timerText)

    // Прогресс-бар таймера
    const barW = 800
    const barBg = new Graphics()
    barBg.roundRect(0, 0, barW, 12, 6)
    barBg.fill({ color: 0x1a2a4a, alpha: 0.6 })
    barBg.position.set(540 - barW / 2, 340)
    this.addChild(barBg)

    this.timerBar = new Graphics()
    this.timerBar.roundRect(0, 0, barW, 12, 6)
    this.timerBar.fill({ color: 0xff4444 })
    this.timerBar.position.set(540 - barW / 2, 340)
    this.addChild(this.timerBar)

    // =======================================================================
    // Левый игрок (я)
    // =======================================================================

    // Аватар: Figma (50, 414, w=98)
    this.addChild(this.spr(t('ava 1.png'), 50, 414, 98))

    // Имя: (157, 422), size=30, #f9fade
    this.myNameText = this.txt('—', {
      fontSize: 30, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    this.myNameText.position.set(157, 422)
    this.addChild(this.myNameText)

    // Место: (158, 463), size=37, #f9fade, uppercase
    this.myRankText = this.txt('', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    this.myRankText.position.set(158, 463)
    this.addChild(this.myRankText)

    // Кубок: Figma (383, 464, w=41)
    this.addChild(this.spr(t('cup.png'), 383, 464, 41))

    // Подложка яйца: Figma (51, 580, w=327)
    this.addChild(this.spr(t('egg_player_bg.png'), 51, 580, 327))

    // Яйцо: Figma (123, 626, w=181)
    this.addChild(this.spr(t('egg.png'), 123, 626, 181))

    // Масса: center (218, 889), size=82, #fcdf50
    this.myWeightText = this.txt('', {
      fontSize: 82, fill: 0xfcdf50,
      dropShadow: { color: 0x234862, distance: 5, blur: 2 },
    })
    this.myWeightText.anchor.set(0.5, 0.5)
    this.myWeightText.position.set(218, 889)
    this.addChild(this.myWeightText)

    // Роль "Атакует": Figma bg (100, 975, w=226, h=57)
    this.addChild(this.spr(t('Прямоугольник 571.png'), 100, 975, 226))
    // Иконка: Figma (115, 982, w=46)
    this.addChild(this.spr(t('Group 2.png'), 115, 982, 46))
    // Текст: Figma (173, 980), size=38, #ffc1ca
    const myRoleText = this.txt('Атакует', {
      fontSize: 38, fill: 0xffc1ca,
    })
    myRoleText.position.set(173, 980)
    this.addChild(myRoleText)

    // =======================================================================
    // Правый игрок (противник)
    // =======================================================================

    // Аватар соперника: Figma (930, 414, w=98)
    this.addChild(this.spr(t('ava 1.png'), 930, 414, 98))

    // Имя (right-aligned): Figma правый край bbox ~921, size=30, #f9fade
    this.oppNameText = this.txt('—', {
      fontSize: 30, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    this.oppNameText.anchor.set(1, 0)
    this.oppNameText.position.set(921, 422)
    this.addChild(this.oppNameText)

    // Место (right-aligned): Figma правый край bbox ~879, size=37
    this.oppRankText = this.txt('', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    this.oppRankText.anchor.set(1, 0)
    this.oppRankText.position.set(879, 463)
    this.addChild(this.oppRankText)

    // Кубок: Figma (885, 465, w=41)
    this.addChild(this.spr(t('cup.png'), 885, 465, 41))

    // Подложка яйца (отзеркалена): Figma (701, 579, w=321)
    const oppEggBg = this.spr(t('egg_player_bg.png'), 0, 579, 321)
    oppEggBg.anchor.set(0, 0)
    oppEggBg.scale.x = -321 / t('egg_player_bg.png').width
    oppEggBg.x = 701 + 321
    this.addChild(oppEggBg)

    // Яйцо соперника: Figma (773, 610, w=180)
    this.addChild(this.spr(t('egg_opp.png'), 773, 610, 180))

    // Масса: center (867, 881), size=82, #fcdf50
    this.oppWeightText = this.txt('', {
      fontSize: 82, fill: 0xfcdf50,
      dropShadow: { color: 0x234862, distance: 5, blur: 2 },
    })
    this.oppWeightText.anchor.set(0.5, 0.5)
    this.oppWeightText.position.set(867, 881)
    this.addChild(this.oppWeightText)

    // Роль "Атакует" (соперник): Figma bg (753, 975, w=226, h=57)
    this.addChild(this.spr(t('Прямоугольник 571.png'), 753, 975, 226))
    // Иконка: Figma (768, 982, w=46)
    this.addChild(this.spr(t('Group 2.png'), 768, 982, 46))
    // Текст: Figma (826, 980), size=38, #ffc1ca
    const oppRoleText = this.txt('Атакует', {
      fontSize: 38, fill: 0xffc1ca,
    })
    oppRoleText.position.set(826, 980)
    this.addChild(oppRoleText)

    // =======================================================================
    // Текст ожидания (скрыт, показывается после выбора)
    // =======================================================================
    this.waitText = this.txt('', {
      fontSize: 35, fill: 0xc0c6e9, align: 'center',
    })
    this.waitText.anchor.set(0.5, 0.5)
    this.waitText.position.set(540, 1186)
    this.addChild(this.waitText)

    // =======================================================================
    // Секция "АТАКОВАТЬ"
    // Инфо-полоска (за кнопкой): Figma (240, 1319, w=606, h=151)
    // Кнопка поверх: Figma (210, 1244, w=659, h=143), низ кнопки y=1387
    // Видимая часть инфо: y=1387..1470
    // =======================================================================

    // 1) Инфо-полоска (рисуем первой — за кнопкой)
    this.addChild(this.spr(t('Прямоугольник 772 копия.png'), 240, 1319, 606))

    // "Награда: +500гр": Figma (272, 1398), size=37
    const rewardLabel = this.txt('Награда:', { fontSize: 37, fill: 0xffd800 })
    rewardLabel.position.set(272, 1398)
    this.addChild(rewardLabel)

    const rewardVal = this.txt('+??гр', { fontSize: 37, fill: 0xffffff })
    rewardVal.position.set(440, 1398)
    this.addChild(rewardVal)

    // "Риск: высокий": Figma (582, 1398), size=37
    const riskLabel = this.txt('Риск:', { fontSize: 37, fill: 0xabb8e5 })
    riskLabel.position.set(582, 1398)
    this.addChild(riskLabel)

    const riskVal = this.txt('высокий', { fontSize: 37, fill: 0xffffff })
    riskVal.position.set(672, 1398)
    this.addChild(riskVal)

    // 2) Кнопка поверх: Figma (210, 1244, w=659, h=143)
    const attackBtn = new Container()
    attackBtn.eventMode = 'static'
    attackBtn.cursor = 'pointer'

    attackBtn.addChild(this.spr(t('green_button 2.png'), 210, 1244, 659))

    // Текст "АТАКОВАТЬ": center (504, 1322), size=56, white, uppercase
    const attackText = this.txt('АТАКОВАТЬ', {
      fontSize: 56, fill: 0xffffff, align: 'center',
    })
    attackText.anchor.set(0.5, 0.5)
    attackText.position.set(504, 1322)
    attackBtn.addChild(attackText)

    // Иконка меча: Figma (666, 1276, w=68)
    attackBtn.addChild(this.spr(t('icon_sword 1.png'), 666, 1276, 68))

    attackBtn.on('pointerdown', () => {
      DuelClient.sendAttackerChoice(Action.Attack)
      pushScreen('battle-wait')
    })
    this.addChild(attackBtn)

    // =======================================================================
    // Секция "ОТСТУПИТЬ"
    // Инфо-полоска (за кнопкой): Figma (237, 1605, w=606, h=151)
    // Кнопка поверх: Figma (210, 1532, w=659, h=142), низ кнопки y=1674
    // Видимая часть инфо: y=1674..1756
    // =======================================================================

    // 1) Инфо-полоска (рисуем первой — за кнопкой)
    this.addChild(this.spr(t('Прямоугольник 772 копия.png'), 237, 1605, 606))

    // "Награда: +0гр": Figma (277, 1684), size=37
    const retreatRewardLabel = this.txt('Награда:', { fontSize: 37, fill: 0xffd800 })
    retreatRewardLabel.position.set(277, 1684)
    this.addChild(retreatRewardLabel)

    const retreatRewardVal = this.txt('+0гр', { fontSize: 37, fill: 0xffffff })
    retreatRewardVal.position.set(445, 1684)
    this.addChild(retreatRewardVal)

    // "Риск: нет": Figma (587, 1684), size=37
    const retreatRiskLabel = this.txt('Риск:', { fontSize: 37, fill: 0xabb8e5 })
    retreatRiskLabel.position.set(587, 1684)
    this.addChild(retreatRiskLabel)

    const retreatRiskVal = this.txt('нет', { fontSize: 37, fill: 0xffffff })
    retreatRiskVal.position.set(677, 1684)
    this.addChild(retreatRiskVal)

    // 2) Кнопка поверх: Figma (210, 1532, w=659, h=142)
    const retreatBtn = new Container()
    retreatBtn.eventMode = 'static'
    retreatBtn.cursor = 'pointer'

    retreatBtn.addChild(this.spr(t('retreat_button 1.png'), 210, 1532, 659))

    // Текст "ОТСТУПИТЬ": center (519, 1590), size=56, white, uppercase
    const retreatText = this.txt('ОТСТУПИТЬ', {
      fontSize: 56, fill: 0xffffff, align: 'center',
    })
    retreatText.anchor.set(0.5, 0.5)
    retreatText.position.set(519, 1590)
    retreatBtn.addChild(retreatText)

    // Иконка флага: Figma (681, 1555, w=73)
    retreatBtn.addChild(this.spr(t('icon_flag 1.png'), 681, 1555, 73))

    retreatBtn.on('pointerdown', () => {
      DuelClient.sendAttackerChoice(Action.Flee)
      pushScreen('battle-wait')
    })
    this.addChild(retreatBtn)

    // "Билеты не вернутся": Figma center (519, 1646), size=30, white, opacity=0.6
    const retreatWarning = this.txt('Билеты не вернутся', {
      fontSize: 30, fill: 0xffffff, align: 'center',
    })
    retreatWarning.anchor.set(0.5, 0.5)
    retreatWarning.position.set(519, 1646)
    retreatWarning.alpha = 0.6
    this.addChild(retreatWarning)

    // === Заполняем данные ===
    this.updatePlayerInfo()
    this.updateOpponentInfo()

    // === Подписки на сигналы ===
    this.unsubs.push(
      DuelClient.targetInfo.subscribe(() => this.updateOpponentInfo()),
    )

    this.unsubs.push(
      DuelClient.duelPhase.subscribe(() => {
        const phase = DuelClient.duelPhase.value
        if (
          phase === DuelPhase.DefenderChoice ||
          phase === DuelPhase.Resolving ||
          phase === DuelPhase.Resolved
        ) {
          pushScreen('battle-wait')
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
        if (DuelClient.timeoutMs.value > 0) {
          this.totalMs = DuelClient.timeoutMs.value
          this.elapsed = 0
        }
      }),
    )
  }

  // =========================================================================
  // Обновление данных
  // =========================================================================

  /** Данные текущего игрока */
  private updatePlayerInfo(): void {
    const profile = profileData.value?.profile
    if (!profile) return

    this.myNameText.text = profile.displayName ?? '—'
    this.myWeightText.text = `${Math.round(profile.weight)}гр`
  }

  /** Данные противника */
  private updateOpponentInfo(): void {
    const info = DuelClient.targetInfo.value
    if (!info) return

    this.oppNameText.text = info.displayName
    this.oppWeightText.text = `${Math.round(info.weight)}гр`
  }
}
