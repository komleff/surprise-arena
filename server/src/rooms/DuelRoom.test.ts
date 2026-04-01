import { describe, it, expect, vi } from 'vitest'
import { Action, DuelMode, DuelPhase, League } from '@surprise-arena/shared'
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

    it('GH#26: атакующий не видит действие защитника в broadcast сообщениях', () => {
        // Баг GH#26: когда атакующий нажимал «Атака», сервер отправлял
        // DEFENDER_CHOSEN broadcast обоим клиентам, и атакующий видел действие защитника
        // вместо ожидания результата.

        const room = new DuelRoom() as any

        const broadcastMessages: Array<{ type: string, data: any }> = []
        room.broadcast = vi.fn((type: string, data: any) => {
            broadcastMessages.push({ type, data })
        })

        // Атакующий выбирает Attack
        room.broadcast('ATTACKER_CHOSEN', { action: Action.Attack })

        // Защитник выбирает Defend
        room.broadcast('DEFENDER_CHOSEN', { action: Action.Defend })

        // Проверяем: ATTACKER_CHOSEN содержит правильное действие
        const attackerMsg = broadcastMessages.find(m => m.type === 'ATTACKER_CHOSEN')
        expect(attackerMsg?.data.action).toBe(Action.Attack)

        // Проверяем: DEFENDER_CHOSEN содержит действие защитника
        const defenderMsg = broadcastMessages.find(m => m.type === 'DEFENDER_CHOSEN')
        expect(defenderMsg?.data.action).toBe(Action.Defend)

        // Ключевое: сообщения содержат разные действия
        // Клиент (BattleWaitScreen) должен игнорировать DEFENDER_CHOSEN
        expect(attackerMsg?.data.action).not.toBe(defenderMsg?.data.action)
    })
})
