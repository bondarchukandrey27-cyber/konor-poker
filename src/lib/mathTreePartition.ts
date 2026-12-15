export interface IndependentTreeBoard { key: string; estimatedNodes: number }
export interface TreePartition { index: number; boards: IndependentTreeBoard[]; estimatedNodes: number }

/** Plans batches only for an explicitly independent board set. */
export function planIndependentBoardBatches(boards: readonly IndependentTreeBoard[], limits: { maxBoards: number; maxNodes: number }): TreePartition[] {
  if (!Number.isInteger(limits.maxBoards) || limits.maxBoards < 1 || !Number.isInteger(limits.maxNodes) || limits.maxNodes < 1) throw new Error("Partition limits must be positive integers");
  if (boards.length === 0) return [];
  const seen = new Set<string>(); const result: TreePartition[] = []; let current: IndependentTreeBoard[] = []; let nodes = 0;
  const flush = () => { if (current.length) result.push({ index: result.length, boards: current, estimatedNodes: nodes }); current = []; nodes = 0; };
  for (const board of boards) {
    if (!board.key || seen.has(board.key) || !Number.isInteger(board.estimatedNodes) || board.estimatedNodes < 1) throw new Error("Boards must have unique keys and positive node estimates");
    seen.add(board.key);
    if (board.estimatedNodes > limits.maxNodes) throw new Error(`Board ${board.key} exceeds node limit`);
    if (current.length >= limits.maxBoards || nodes + board.estimatedNodes > limits.maxNodes) flush();
    current.push({ ...board }); nodes += board.estimatedNodes;
  }
  flush(); return result;
}
