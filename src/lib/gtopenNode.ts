import { importGTOpenExport } from './gtopenAdapter'
import { makeTreeKey } from './mathEngineV1'

interface View {
  node_type: string
  board: string[]
  player: number
  pot: number
  put: number[]
  history: unknown[]
  actions: { kind: string; amount: number }[]
  players: { hands: {
    combo: string; reach: number; valid: number; ev: number
    strategy: number[]; evs: number[]
  }[] }[]
}

// GTOpen query.rs already adds node.put[player] to each child CFV divided
// by compatible reach mass. Do not add the Rust service's credit again.
export function importGTOpenNode(view: View, config: unknown, version: string, iterations: number) {
  const { board, player, pot, put, actions } = view
  const card = /^[2-9TJQKA][cdhs]$/
  if (view.node_type !== 'action' || ![0,1].includes(player) ||
      !Number.isSafeInteger(iterations) || iterations < 1 ||
      !Array.isArray(board) || board.length < 3 || board.length > 5 ||
      !board.every(c => card.test(c)) || new Set(board).size !== board.length ||
      !Number.isFinite(pot) || pot <= 0 || put.length !== 2 ||
      !put.every(v => Number.isFinite(v) && v >= 0) ||
      Math.abs(put[0]+put[1]-pot) > 1e-6 || !Array.isArray(view.history) ||
      actions.length < 2) throw Error('Invalid GTOpen decision')
  const keys = actions.map(({kind,amount}) => {
    if (!['fold','check','call','bet','raise'].includes(kind) ||
        !Number.isFinite(amount) || amount < 0 ||
        (['fold','check'].includes(kind) !== (amount === 0))) throw Error('Invalid GTOpen action')
    return amount ? kind + ':' + amount : kind
  })
  const nodes = view.players[player].hands.filter(h => h.reach > 0 && h.valid > 1e-9).map(h => {
    const cards = [h.combo.slice(0,2), h.combo.slice(2)]
    if (cards.some(c => !card.test(c)) || new Set([...cards,...board]).size !== board.length+2 ||
        !Number.isFinite(h.reach) || !Number.isFinite(h.valid) ||
        !Array.isArray(h.evs) || !Array.isArray(h.strategy) ||
        h.evs.length !== keys.length || h.strategy.length !== keys.length ||
        !h.strategy.every(Number.isFinite) || !h.evs.every(Number.isFinite) ||
        !Number.isFinite(h.ev) ||
        Math.abs(h.evs.reduce((s,v,i) => s+v*h.strategy[i],0)-h.ev) > 1e-5*Math.max(1,pot))
      throw Error('Inconsistent GTOpen combo')
    return { nodeKey: player + ':' + cards.sort().join(''), actions: keys.map((action,i) => {
      if (action === 'fold' && Math.abs(h.evs[i]) > 1e-5*pot) throw Error('Unexpected fold EV')
      return { action, ev: h.evs[i], frequency: h.strategy[i] }
    }) }
  })
  return importGTOpenExport({
    format: 'gtopen-normalized-v1', solverVersion: version, unit: 'chips', nodes,
    model: 'GTOpen HU average strategy, ' + iterations + ' iterations',
    assumptions: ['Decision-relative chip EV. Exploitability is not an action error bound.'],
  }, makeTreeKey({ config, version, iterations, board, player, pot, put, history: view.history, nodes }))
}
