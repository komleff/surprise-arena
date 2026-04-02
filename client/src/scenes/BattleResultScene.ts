// Экран результата боя — по макету Figma (1080×1920)
// Фон арены → затенение → яйцо → хедер → выбор соперника → масса → награды → кнопка

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'
import { navigateTo, profileData } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { BattleOutcome } from '@surprise-arena/shared'
import { metaClient } from '../api/metaClient'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const E = '/end/'

// Исходы, считающиеся победой для нападающего
const ATTACKER_WIN = new Set([
  BattleOutcome.AttackerWin, BattleOutcome.DefenderLose,
  BattleOutcome.DefenderBreak, BattleOutcome.DefendLose,
])
// Исходы, считающиеся победой для защитника
const DEFENDER_WIN = new Set([
  BattleOutcome.DefenderWin, BattleOutcome.AttackerLose,
  BattleOutcome.AttackerBreak, BattleOutcome.DefendHold,
  BattleOutcome.FleeIntercept,
])
const BREAK_OUTCOMES = new Set([BattleOutcome.AttackerBreak, BattleOutcome.DefenderBreak])
const FLEE_OUTCOMES = new Set([BattleOutcome.FleeSuccess, BattleOutcome.FleeIntercept])

// Перевод действий на русский
const ACTION_NAMES: Record<string, string> = {
  attack: 'атаку', defend: 'защиту', flee: 'побег',
}

export class BattleResultScene extends BaseScene {
  override onEnter(): void {
    this.removeChildren()

    // Заглушка если нет результата
    const result = DuelClient.duelResult.value
    if (!result) {
      this.showError()
      return
    }

    this.loadAssets()
  }

  override onExit(): void {}

  private async loadAssets(): Promise<void> {
    try {
      const textures = await Assets.load([
        E + 'arena.png',
        E + 'win_sh.png',
        E + 'win_bottom_shading.png',
        E + 'egg_vfx.png',
        E + 'egg.png',
        E + 'egg_fragments_sketch.png',
        E + 'header_win.png',
        E + 'header_defeat.png',
        E + 'choice_opponent.png',
        E + 'weight.png',
        E + 'main_award.png',
        E + 'prem_award.png',
        E + 'green_button 1.png',
      ]) as Record<string, Texture>

      const t = (name: string) => textures[E + name] as Texture
      this.buildScene(t)
    } catch (err) {
      console.warn('[BattleResultScene] Ошибка загрузки ассетов:', err)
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

  private createText(str: string, opts: {
    fontSize: number
    fill: number
    stroke?: { color: number; width: number }
    dropShadow?: { color: number; alpha?: number; angle: number; distance: number; blur: number }
  }): Text {
    const style: Partial<TextStyle> = {
      fontFamily: FONT,
      fontSize: opts.fontSize,
      fill: opts.fill,
      fontWeight: 'bold',
      letterSpacing: 2,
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

  // =========================================================================
  // Построение сцены
  // =========================================================================

  private buildScene(t: (n: string) => Texture): void {
    const result = DuelClient.duelResult.value!
    const myId = profileData.value?.profile?.id
    const isAttacker = result.attacker.id === myId
    const me = isAttacker ? result.attacker : result.defender
    const opponent = isAttacker ? result.defender : result.attacker
    const { title, subtitle, isWin } = this.getOutcomeText(result.outcomeType, isAttacker, opponent.displayName, opponent.action)

    // === Фон арены (cover) ===
    const bgTex = t('arena.png')
    const coverScale = Math.max(DESIGN_WIDTH / bgTex.width, DESIGN_HEIGHT / bgTex.height)
    const bgSprite = new Sprite(bgTex)
    bgSprite.scale.set(coverScale)
    bgSprite.x = (DESIGN_WIDTH - bgTex.width * coverScale) / 2
    bgSprite.y = (DESIGN_HEIGHT - bgTex.height * coverScale) / 2
    this.addChild(bgSprite)

    // === Затенение: Figma (0, 0) ===
    this.addChild(this.spr(t('win_sh.png'), 0, 0, DESIGN_WIDTH))

    // === Нижний градиент: Figma (0, 1152, w=1080, h=768) ===
    this.addChild(this.spr(t('win_bottom_shading.png'), 0, 1152, DESIGN_WIDTH))

    if (isWin) {
      // === Свечение яйца: Figma (269, 597, w=552), opacity=0.27, additive blend ===
      const eggVfx = this.spr(t('egg_vfx.png'), 269, 597, 552)
      eggVfx.alpha = 0.27
      eggVfx.blendMode = 'add'
      this.addChild(eggVfx)

      // === Яйцо: Figma (205, 512, w=679) ===
      this.addChild(this.spr(t('egg.png'), 205, 512, 679))
    } else {
      // === Осколки яйца (поражение): Figma (150, 960, w=841) ===
      this.addChild(this.spr(t('egg_fragments_sketch.png'), 150, 960, 841))
    }

    // === Хедер: Figma (13, 91, w=1127) ===
    const headerTex = isWin ? t('header_win.png') : t('header_defeat.png')
    this.addChild(this.spr(headerTex, 13, 91, 1127))

    // === Заголовок (на ленте хедера) ===
    // "Победа!" / "Поражение!": Figma size=66, gradient gold-orange / red
    const titleText = this.createText(title, {
      fontSize: 66, fill: isWin ? 0xfdff43 : 0xff6b6b,
      dropShadow: { color: isWin ? 0x8b4513 : 0x4a0000, angle: Math.PI / 2, distance: 3, blur: 2 },
    })
    titleText.anchor.set(0.5, 0.5)
    titleText.position.set(540, 370)
    this.addChild(titleText)

    // Подзаголовок: Figma size=40
    const subtitleText = this.createText(subtitle, {
      fontSize: 40, fill: isWin ? 0xfcb758 : 0xffaaaa,
    })
    subtitleText.anchor.set(0.5, 0.5)
    subtitleText.position.set(540, 430)
    this.addChild(subtitleText)

    // === Выбор соперника: Figma (62, 536, w=966), opacity=0.8 ===
    const choiceBg = this.spr(t('choice_opponent.png'), 62, 536, 966)
    choiceBg.alpha = 0.8
    this.addChild(choiceBg)

    // Текст выбора: Figma center (540, 571), size=31, #86a4ca, alpha=0.5
    const actionName = ACTION_NAMES[opponent.action] ?? opponent.action
    const choiceText = this.createText(`Соперник: ${opponent.displayName} выбрал ${actionName}`, {
      fontSize: 31, fill: 0x86a4ca,
    })
    choiceText.anchor.set(0.5, 0.5)
    choiceText.position.set(540, 571)
    choiceText.alpha = 0.5
    this.addChild(choiceText)

    // === Масса: Figma (251, 1085, w=579), bg opacity=0.35 ===
    const weightBg = this.spr(t('weight.png'), 251, 1085, 579)
    weightBg.alpha = 0.35
    this.addChild(weightBg)

    // Текст массы: Figma center (540, 1131), size=82, #fcdf50
    const weightText = this.createText(`${Math.round(me.weight)}гр`, {
      fontSize: 82, fill: 0xfcdf50,
      dropShadow: { color: 0x234862, angle: Math.PI / 2, distance: 5, blur: 2 },
    })
    weightText.anchor.set(0.5, 0.5)
    weightText.position.set(540, 1131)
    this.addChild(weightText)

    // === Карточки наград ===
    this.buildAwardCards(t, me.weight, me.weightDelta)

    // === Кнопка "Продолжить": Figma (213, 1536, w=659) ===
    const btnContainer = new Container()
    btnContainer.eventMode = 'static'
    btnContainer.cursor = 'pointer'
    btnContainer.on('pointerdown', () => this.onContinue())

    btnContainer.addChild(this.spr(t('green_button 1.png'), 213, 1536, 659))

    // "Продолжить": Figma center (540, 1589), size=66, #e5f3eb
    const btnText = this.createText('Продолжить', {
      fontSize: 66, fill: 0xe5f3eb,
      stroke: { color: 0x2d5a1e, width: 5 },
    })
    btnText.anchor.set(0.5, 0.5)
    btnText.position.set(540, 1607)
    btnContainer.addChild(btnText)

    this.addChild(btnContainer)
  }

  // =========================================================================
  // Карточки наград — центрируются по горизонтали
  // =========================================================================

  private buildAwardCards(t: (n: string) => Texture, weight: number, weightDelta: number): void {
    const oldWeight = Math.round(weight - weightDelta)
    const newWeight = Math.round(weight)
    const deltaStr = `${weightDelta >= 0 ? '+' : ''}${Math.round(weightDelta)} гр`

    const CARD_W = 244
    const GAP = 13
    const premBonus = 0 // TODO: подставить реальный премиум бонус из результата боя
    const showPrem = premBonus > 0
    const totalW = showPrem ? CARD_W + GAP + CARD_W : CARD_W
    const startX = (DESIGN_WIDTH - totalW) / 2

    // === Основная награда ===
    const mainX = startX
    const mainY = 1205
    const mainCx = mainX + CARD_W / 2 // Центр карточки по X

    this.addChild(this.spr(t('main_award.png'), mainX, mainY, CARD_W))

    // Дельта: size=58, white, shadow=#142a4a — по центру карточки
    const mainDelta = this.createText(deltaStr, {
      fontSize: 58, fill: 0xffffff,
      dropShadow: { color: 0x142a4a, angle: Math.PI / 2, distance: 7, blur: 0 },
    })
    mainDelta.anchor.set(0.5, 0.5)
    mainDelta.position.set(mainCx, mainY + 100)
    this.addChild(mainDelta)

    // Масса до → после: size=28
    const fromTo = this.createText(`${oldWeight} г  »  ${newWeight}г`, {
      fontSize: 28, fill: 0x8fcaec,
    })
    fromTo.anchor.set(0.5, 0.5)
    fromTo.position.set(mainCx, mainY + 165)
    this.addChild(fromTo)

    // === Премиум бонус ===
    if (showPrem) {
      const premX = startX + CARD_W + GAP
      const premY = 1197
      const premCx = premX + CARD_W / 2

      this.addChild(this.spr(t('prem_award.png'), premX, premY, CARD_W))

      // Дельта: size=58, #fff558
      const premDelta = this.createText(`+${premBonus} гр`, {
        fontSize: 58, fill: 0xfff558,
        dropShadow: { color: 0x682500, angle: Math.PI / 2, distance: 7, blur: 3 },
      })
      premDelta.anchor.set(0.5, 0.5)
      premDelta.position.set(premCx, premY + 118)
      this.addChild(premDelta)
    }
  }

  // =========================================================================
  // Логика исходов
  // =========================================================================

  private getOutcomeText(outcome: BattleOutcome, isAttacker: boolean, opponentName: string, opponentAction: string): {
    title: string; subtitle: string; isWin: boolean
  } {
    const isWin = isAttacker ? ATTACKER_WIN.has(outcome) : DEFENDER_WIN.has(outcome)
    const isBreak = BREAK_OUTCOMES.has(outcome)
    const isFlee = FLEE_OUTCOMES.has(outcome)

    const actionName = ACTION_NAMES[opponentAction] ?? opponentAction

    if (isFlee) {
      if (outcome === BattleOutcome.FleeSuccess) {
        return isAttacker
          ? { title: 'Побег!', subtitle: 'Вы сбежали с арены', isWin: false }
          : { title: 'Побег!', subtitle: `${opponentName} сбежал`, isWin: false }
      }
      return isAttacker
        ? { title: 'Поражение!', subtitle: 'Побег перехвачен', isWin: false }
        : { title: 'Победа!', subtitle: 'Вы перехватили побег', isWin: true }
    }

    if (isBreak) {
      const myBreak = (isAttacker && outcome === BattleOutcome.AttackerBreak) ||
        (!isAttacker && outcome === BattleOutcome.DefenderBreak)
      if (myBreak) {
        return { title: 'Разбит!', subtitle: 'Ваше яйцо разбито', isWin: false }
      }
      return { title: 'Победа!', subtitle: 'Вы разбили противника', isWin: true }
    }

    if (isWin) {
      return { title: 'Победа!', subtitle: `Вы пробили ${actionName}`, isWin: true }
    }
    return { title: 'Поражение!', subtitle: `${opponentName} пробил вашу ${actionName}`, isWin: false }
  }

  // =========================================================================
  // Действия
  // =========================================================================

  private async onContinue(): Promise<void> {
    DuelClient.disconnect()
    try {
      const data = await metaClient.bootstrap()
      profileData.value = data
    } catch {
      // Не блокируем навигацию
    }
    navigateTo('main')
  }

  // =========================================================================
  // Ошибка — нет результата
  // =========================================================================

  private showError(): void {
    const bg = new Graphics()
    bg.rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT)
    bg.fill({ color: 0x0a0e17 })
    this.addChild(bg)

    const errText = this.createText('Результат боя не найден', {
      fontSize: 48, fill: 0xef4444,
    })
    errText.anchor.set(0.5, 0.5)
    errText.position.set(540, 900)
    this.addChild(errText)

    const btn = new Container()
    btn.eventMode = 'static'
    btn.cursor = 'pointer'
    btn.on('pointerdown', () => {
      DuelClient.disconnect()
      navigateTo('main')
    })

    const btnBg = new Graphics()
    btnBg.roundRect(290, 1000, 500, 100, 20)
    btnBg.fill({ color: 0x22d3ee })
    btn.addChild(btnBg)

    const btnText = this.createText('На главную', { fontSize: 48, fill: 0xffffff })
    btnText.anchor.set(0.5, 0.5)
    btnText.position.set(540, 1050)
    btn.addChild(btnText)

    this.addChild(btn)
  }
}
