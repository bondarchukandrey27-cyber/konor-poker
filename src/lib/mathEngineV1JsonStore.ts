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
        const statuses = new Set(["queued", "running", "completed", "failed"]);
        if (parsed.jobs.some((job) => !job || typeof job !== "object"
          || typeof job.id !== "string" || typeof job.treeKey !== "string"
          || !Number.isInteger(job.priority) || !statuses.has(job.status)
          || !Number.isInteger(job.attempts) || job.attempts < 0
          || typeof job.updatedAt !== "string")) return null;
        if (parsed.results.some((result) => !result || typeof result !== "object"
          || typeof result.treeKey !== "string" || !Array.isArray(result.actions))) return null;
        return structuredClone(parsed);
      } catch {
        return null;
      }
    },
    save: (state) => saveText(JSON.stringify(state)),
  };
}
