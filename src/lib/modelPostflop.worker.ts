import { continuationEv } from './continuationEv'

globalThis.onmessage = ({ data }: MessageEvent<{
  hand: Parameters<typeof continuationEv>[0]
  profiles: Parameters<typeof continuationEv>[1]
  samples: number
  seed: number
}>) => {
  try {
    const result = continuationEv(data.hand, data.profiles, data.samples, data.seed, 'sample')
    globalThis.postMessage({ result })
  } catch (error) {
    globalThis.postMessage({ error: error instanceof Error ? error.message : 'Postflop EV failed' })
  }
}
