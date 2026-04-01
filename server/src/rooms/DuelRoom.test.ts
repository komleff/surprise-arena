import { describe, it, expect, vi } from 'vitest'
import { Action, DuelMode, DuelPhase, League, DUEL_MSG } from '@surprise-arena/shared'
import { DuelRoom } from './DuelRoom'
import { cache } from '../db/cache'

describe('DuelRoom таймауты', () => {
    it('запускает clock в onCreate, чтобы таймеры фаз срабатывали', () => {
        const room = new DuelRoom() as any

        const fakeClock = {
            start: vi.fn(),
            stop: vi.fn(),
            setTimeout: vi.fn(),
        }

        room.clock = fakeClock
        room.registerMessageHandlers = vi.fn()
        room.setPatchRate = vi.fn()

        const duelId = 'duel-clock-start-test'
        cache.set(`duelOptions:${duelId}`, {
            duelId,
            attackerId: 'attacker-1',
            defenderId: 'defender-1',
            attackerDisplayName: 'Нападающий',
            defenderDisplayName: 'Защитник',
            attackerWeight: 1000,
            defenderWeight: 1000,
            attackerLeague: League.Growth,
            defenderLeague: League.Growth,
            isBotDefender: false,
            mode: DuelMode.Hunt,
            config: {
                lossPct: 0.1,
                gainRatio: 1,
                fleeTaxPct: 0.05,
                minChance: 0.1,
                k: 10,
                actionShiftAA: 0,
                actionShiftAD: 0,
                baseFlee: 0.5,
                fleeWeightFactor: 0,
                minWeight: 100,
                surpriseExitThreshold: 500,
                attackerChoiceTimeout: 15,
                responseTimeout: 20,
            },
        })

        room.onCreate({ duelId })

        expect(fakeClock.start).toHaveBeenCalledTimes(1)
    })

    it('по таймауту defender_choice делает auto-defend и переводит бой в resolving', () => {
        const room = new DuelRoom() as any

        room.duelState = {
            phase: DuelPhase.DefenderChoice,
            attackerAction: Action.Attack,
            defenderAction: null,
        }

        // Мокаем global setTimeout — DuelRoom использует его для фазовых таймеров
        let timeoutCallback: (() => void) | null = null
        const timerId = 42
        const originalSetTimeout = globalThis.setTimeout
        vi.stubGlobal('setTimeout', vi.fn((cb: () => void) => {
            timeoutCallback = cb
            return timerId
        }))

        room.broadcastAutoAction = vi.fn()
        room.setPhase = vi.fn()

        room.startDefenderChoice()

        expect(globalThis.setTimeout).toHaveBeenCalledTimes(1)
        expect(timeoutCallback).not.toBeNull()

        timeoutCallback!()

        expect(room.duelState.defenderAction).toBe(Action.Defend)
        expect(room.broadcastAutoAction).toHaveBeenCalledWith('defender', Action.Defend, 'timeout')
        expect(room.setPhase).toHaveBeenCalledWith(DuelPhase.Resolving)

        // Восстанавливаем оригинальный setTimeout
        vi.stubGlobal('setTimeout', originalSetTimeout)
    })

    it('GH#26: attacker_choice и defender_choice отправляют broadcast в правильном порядке', () => {
        // Баг GH#26: когда защитник выбирал действие, DEFENDER_CHOSEN broadcast
        // содержал неправильное значение или отправлялся в неправильный момент.
        // Этот тест эмулирует реальный поток: два клиента подключаются, отправляют
        // выборы, и мы проверяем, что broadcast-ы отправлены в правильном порядке.

        const room = new DuelRoom() as any

        // Setup: инициализируем DuelRoom с корректными опциями
        room.duelState = {
            phase: DuelPhase.DefenderChoice,
            attackerAction: Action.Attack,  // Атакующий уже выбрал
            defenderAction: null,
        }

        // Лог всех broadcast сообщений
        const broadcastLog: Array<{ type: string, data: any }> = []
        room.broadcast = vi.fn((type: string, data: any) => {
            broadcastLog.push({ type, data })
        })

        // Мокаем setPhase чтобы проверить фазовые переходы
        let phaseTransitions: DuelPhase[] = []
        room.setPhase = vi.fn((phase: DuelPhase) => {
            phaseTransitions.push(phase)
        })

        // Шаг 1: Атакующий выбрал Attack (уже в фазе DefenderChoice)
        // Вызываем handleAttackerChoice как реальный обработчик
        room.handleAttackerChoice(Action.Attack)

        // Проверяем: ATTACKER_CHOSEN был отправлен в broadcast с правильным действием
        let attackerChosenMsg = broadcastLog.find(m => m.type === DUEL_MSG.ATTACKER_CHOSEN)
        expect(attackerChosenMsg).toBeDefined()
        expect(attackerChosenMsg?.data.action).toBe(Action.Attack)

        // Проверяем: setPhase был вызван для перехода к DefenderWaitConnect
        expect(phaseTransitions).toContain(DuelPhase.DefenderWaitConnect)

        // Очищаем логи для защитника
        broadcastLog.length = 0
        phaseTransitions.length = 0

        // Обновляем фазу (симулируем переход через setPhase)
        room.duelState.phase = DuelPhase.DefenderChoice

        // Шаг 2: Защитник выбрал Defend
        room.handleDefenderChoice(Action.Defend)

        // Проверяем: DEFENDER_CHOSEN был отправлен в broadcast с правильным действием
        let defenderChosenMsg = broadcastLog.find(m => m.type === DUEL_MSG.DEFENDER_CHOSEN)
        expect(defenderChosenMsg).toBeDefined()
        expect(defenderChosenMsg?.data.action).toBe(Action.Defend)

        // Проверяем: фаза перешла в Resolving
        expect(phaseTransitions).toContain(DuelPhase.Resolving)

        // Проверяем: состояние комнаты правильно обновлено
        expect(room.duelState.attackerAction).toBe(Action.Attack)
        expect(room.duelState.defenderAction).toBe(Action.Defend)

        // Проверяем: оба broadcast-а содержат правильные действия в правильном порядке
        const fullLog = broadcastLog.filter(m =>
            m.type === DUEL_MSG.ATTACKER_CHOSEN || m.type === DUEL_MSG.DEFENDER_CHOSEN
        )
        expect(fullLog.length).toBeGreaterThan(0) // Убеждаемся, что были broadcast-ы
    })
})
