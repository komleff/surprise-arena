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

    it('GH#26: broadcast сообщения содержат правильные действия обеих сторон', () => {
        // Баг GH#26: когда защитник выбирал действие, DEFENDER_CHOSEN broadcast
        // содержал неправильное значение или отправлялся в неправильный момент.
        // Тест проверяет, что обе стороны получают корректные сообщения.

        const room = new DuelRoom() as any

        // Инициализируем состояние комнаты
        room.duelState = {
            phase: DuelPhase.DefenderChoice,
            attackerAction: Action.Attack,  // Атакующий уже выбрал
            defenderAction: null,
        }

        // Лог всех broadcast сообщений
        const broadcastMessages: Array<{ type: string, data: any }> = []
        room.broadcast = vi.fn((type: string, data: any) => {
            broadcastMessages.push({ type, data })
        })
        room.setPhase = vi.fn()

        // Защитник выбирает Defend
        room.handleDefenderChoice(Action.Defend)

        // Проверяем: в логе есть DEFENDER_CHOSEN
        const defenderMsg = broadcastMessages.find(m => m.type === DUEL_MSG.DEFENDER_CHOSEN)
        expect(defenderMsg).toBeDefined()
        expect(defenderMsg?.data.action).toBe(Action.Defend)

        // Проверяем: состояние обновлено
        expect(room.duelState.defenderAction).toBe(Action.Defend)

        // Проверяем: комната перешла в Resolving
        expect(room.setPhase).toHaveBeenCalledWith(DuelPhase.Resolving)
    })
})
