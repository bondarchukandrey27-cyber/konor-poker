export type AvatarAccessory = 'none' | 'glasses' | 'earring' | 'cap' | 'scarf'
export type AvatarFace = 'round' | 'oval' | 'angular'

export interface AvatarTraits {
  skin: string
  eye: string
  shirt: string
  hair: string
  face: AvatarFace
  hairStyle: 0 | 1 | 2 | 3
  accessory: AvatarAccessory
  beard: boolean
  age: 'young' | 'adult' | 'mature'
}

const SKIN = ['#f2c7a5', '#d99b72', '#b87552', '#f0b58e', '#8f5f48', '#e3ad89']
const EYES = ['#243b53', '#3b2f2f', '#176b87', '#4f5d2f', '#6b3f2e']
const HAIR = ['#34251f', '#6f4328', '#b99045', '#252936', '#5b3030', '#d0c2a4']
const FACES: AvatarFace[] = ['round', 'oval', 'angular']
const ACCESSORIES: AvatarAccessory[] = ['none', 'glasses', 'earring', 'cap', 'scarf']

/** Stable portrait traits: no hidden gameplay data is encoded in the avatar. */
export function avatarTraitsFor(name: string): AvatarTraits {
  const seed = [...name].reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 1), 0)
  return {
    skin: SKIN[seed % SKIN.length],
    eye: EYES[(seed * 5) % EYES.length],
    // Include a second stable name signal so the 30-character pool does not
    // collapse two portraits into the same complete trait tuple.
    shirt: `hsl(${(seed * 19 + name.length * 7 + name.charCodeAt(0)) % 360} 42% 42%)`,
    hair: HAIR[(seed * 3) % HAIR.length],
    face: FACES[(seed >> 2) % FACES.length],
    hairStyle: ((seed >> 3) % 4) as AvatarTraits['hairStyle'],
    accessory: ACCESSORIES[(seed >> 4) % ACCESSORIES.length],
    beard: seed % 4 === 0,
    age: seed % 3 === 0 ? 'mature' : seed % 2 === 0 ? 'adult' : 'young',
  }
}
