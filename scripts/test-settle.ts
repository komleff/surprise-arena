import { initializePostgres, closePostgres } from '../server/src/db/pool'
import { duelSettlementService } from '../server/src/meta/services/DuelSettlementService'

async function main() {
  process.env.DATABASE_URL = 'postgresql://surprise_test:test_password@localhost:5433/surprise_arena_test'
  initializePostgres()

  try {
    await duelSettlementService.settle({
      duelId: '00000000-0000-4000-8000-' + Date.now().toString().padStart(12, '0'),
      input: {
        attackerId: '650775f1-585e-4e5a-951e-2f4787cc2ca5',
        defenderId: null,
        attackerWeight: 100,
        defenderWeight: 130,
        attackerAction: 'attack' as any,
        defenderAction: 'defend' as any,
        attackerLeague: 'growth' as any,
        defenderLeague: 'growth' as any,
        isBotDefender: true,
        mode: 'hunt' as any,
        attackerComebackActive: false,
        attackerComebackMultiplier: 1,
        defenderComebackActive: false,
        defenderComebackMultiplier: 1,
      },
      outcome: {
        outcomeType: 'defend_hold' as any,
        winnerSide: 'defender' as any,
        attackerWeightDelta: 0,
        defenderWeightDelta: 0,
        isBreak: false,
        breakSide: null,
        figurineRarity: null,
        fleeSucceeded: null,
      },
      config: {
        minWeight: 100, surpriseEnterThreshold: 500, surpriseExitThreshold: 300,
        comebackFights: 5, comebackTimeoutMinutes: 30, comebackGainBonus: 2.0,
        newLeaderShieldMinutes: 60, battleLogMaxEntries: 50,
      },
    })
    console.log('Settlement OK')
  } catch (e: any) {
    console.error('ERROR:', e.message)
    if (e.detail) console.error('DETAIL:', e.detail)
    if (e.code) console.error('CODE:', e.code)
  }
  await closePostgres()
}
main()
