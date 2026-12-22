/**
 * Starting weights, set by hand: what a player at each level seems to care about. The fit to real
 * games pulls away from these wherever the games say otherwise, so they only decide what no game
 * in the sample shows.
 */
import { FEATURES, type Feature } from '../../src/lib/opponent/features'

/** The Lichess rapid ratings that get their own weights. */
export const LEVELS = [800, 1000, 1200, 1400, 1600, 1800, 2000]

/** The weight at 800 and at 2000. In between it's a straight line. */
const ENDS: Partial<Record<Feature, [number, number]>> = {
  lossDeep: [-1.5, -7],
  lossDeepCap: [-4, -14],
  lossGlance: [-3, -5],
  lossGlanceCap: [-5, -9],
  best: [0.3, 0.7],
  allowsMate1: [-1, -4],
  missesMate: [-0.3, -1.5],
  mates: [3.5, 7],
  check: [0.5, 0.2],
  checkSafe: [0.5, 0.2],
  capture: [0.3, 0.3],
  captureGain: [1, 1.2],
  captureFree: [0.8, 0.8],
  captureEven: [0.4, 0.4],
  captureLoses: [-1.2, -2.5],
  recapture: [2.2, 2.8],
  takesQueen: [0.8, 0.8],
  movedHangs: [-1.2, -2.5],
  movedHangsFar: [0.5, 0.3],
  othersHang: [-0.4, -1],
  othersHangNew: [-0.4, -1],
  ignoresAttack: [-0.6, -1],
  saves: [0.6, 1],
  attacksBigger: [0.3, 0.3],
  attacksLoose: [0.3, 0.3],
  castles: [1.6, 2.2],
  develops: [0.6, 0.9],
  developsEarly: [0.6, 0.9],
  sameAgain: [-0.3, -0.7],
  takesBackMove: [-0.8, -1.5],
  goesBack: [-0.4, -0.4],
  kingEarly: [-1.5, -2.5],
  queenEarly: [0, -0.7],
  rookEarly: [-1, -1.5],
  centerPawn: [0.6, 0.9],
  edgePawn: [-0.3, -0.6],
  twoSteps: [0.2, 0.2],
  far: [-0.2, -0.2],
  nearLast: [0.3, 0.2],
  towardKing: [0.3, 0.2],
  promotes: [3, 4],
  underpromotes: [-3, -5],
  passerPush: [0.8, 0.8],
  rook0: [-0.8, -0.8],
  queen0: [-0.4, -0.6],
  king0: [-0.5, -0.5],
}

export const PRIOR: number[][] = LEVELS.map((level) => {
  const at = (level - LEVELS[0]) / (LEVELS[LEVELS.length - 1] - LEVELS[0])
  return FEATURES.map((f) => {
    const [low, high] = ENDS[f] ?? [0, 0]
    return low + (high - low) * at
  })
})
