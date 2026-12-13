'use client'

export function BuildStamp() {
  const commit = process.env.NEXT_PUBLIC_SHARKY_BUILD_COMMIT ?? 'local'
  const date = process.env.NEXT_PUBLIC_SHARKY_BUILD_DATE ?? 'unknown'
  return <p className="build-stamp" aria-label={`SHARKY build ${commit}, ${date}`}>SHARKY · {commit} · {date}</p>
}
