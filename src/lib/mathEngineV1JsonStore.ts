import type { CheckpointStore, MathJob, MathResult } from "./mathEngineV1";

export interface MathCheckpointState { jobs: MathJob[]; results: MathResult[] }

/** Platform-neutral durable store: callers provide localStorage/file/Supabase IO. */
export function createJsonCheckpointStore(loadText: () => string | null, saveText: (text: string) => void): CheckpointStore {
  return {
    load: () => {
      const text = loadText();
      if (!text) return null;
      try {
        const parsed = JSON.parse(text) as MathCheckpointState;
        if (!Array.isArray(parsed.jobs) || !Array.isArray(parsed.results)) return null;
        return structuredClone(parsed);
      } catch {
        return null;
      }
    },
    save: (state) => saveText(JSON.stringify(state)),
  };
}
