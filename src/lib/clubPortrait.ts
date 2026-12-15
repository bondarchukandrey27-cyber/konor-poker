// Original compact vector portraits. All visual features are public cosmetic identity.
export type ClubMood = 'calm' | 'focused' | 'proud' | 'folded' | 'allin' | 'aggressive' | 'thinking' | 'happy' | 'impressed' | 'disappointed'
export const CLUB_NAMES = ["Atlas","Kite","Moss","Nova","Rook","Pixel","Cedar","Vega","Bolt","Echo","Lumen","Quartz","Drift","Mango","Orbit","Pico","Sable","Tango","Wisp","Zed","Raven","Comet","Flint","Juno","Nox","Cobalt","Iris","Gizmo","Panda","Sonic","Hero","KONOR"] as const
const traits = [[0,0,0,0,0,0],[2,1,1,1,4,2],[4,2,2,2,0,1],[1,3,3,3,2,0],[3,0,4,1,1,2],[0,4,5,0,1,0],[1,5,6,3,0,0],[2,2,7,0,1,0],[4,0,5,2,3,0],[3,3,6,1,2,0],[0,2,3,4,0,0],[1,5,4,2,1,1],[2,1,6,0,0,0],[3,4,7,4,2,0],[4,3,1,3,4,1],[0,1,2,1,0,0],[1,0,6,2,2,0],[2,4,0,4,3,1],[0,5,3,0,1,0],[4,0,4,4,0,2],[3,1,6,1,2,0],[1,2,5,3,3,0],[2,5,2,4,0,2],[3,3,3,0,1,0],[4,0,7,1,4,0],[0,1,1,2,0,1],[2,4,6,4,2,0],[1,2,4,0,1,0],[3,5,2,3,3,1],[4,3,5,4,0,0],[1,0,0,0,0,0],[2,1,1,0,1,2]]
const skins = ['#f2c8a7','#dfad88','#bb8566','#a76f58','#835744']
const hairs = ['#252d39','#49372f','#8b6745','#3c354c','#9b594e','#b8b6bd']
const coats = ['#507eab','#5b9088','#8279a3','#a1815d','#8f6b80']
const hairPaths = [
'M16 26Q13 9 29 8Q43 1 50 16L47 30 43 21Q30 24 22 17L19 29Z',
'M15 27Q12 10 24 7Q37 3 48 12L49 29 43 20 34 15 22 22 19 30Z',
'M15 27Q11 12 24 8Q28 1 35 7Q47 5 50 20L45 31 41 20 29 21 19 29Z',
'M12 32Q8 9 28 6Q54 2 53 34L48 45 44 23Q32 22 23 15L19 40Z',
'M14 27Q11 13 20 11Q32 2 46 10Q54 16 49 30L43 18Q28 12 19 24Z',
'M14 26Q12 12 25 11L32 4 37 10 43 5 49 14 49 27 42 20 31 18 19 27Z',
'M12 31Q10 8 29 7Q55 4 53 31L50 47 42 42 45 22Q30 23 22 16L19 43 12 47Z',
'M16 26Q10 12 24 8Q43 0 51 19L48 29 39 14Q29 26 20 19Z'
]
const cache = new Map<string,string>()
export function clubPortraitSvg(name: string, mood: ClubMood = 'calm'): string {
  const index = CLUB_NAMES.findIndex(n => n === name)
  const [s,h,style,c,accessory,beard] = traits[index < 0 ? 30 : index]
  const skin = skins[s], hair = hairs[h], coat = coats[c]
  const frown = mood === 'folded' || mood === 'disappointed'
  const smile = mood === 'proud' || mood === 'happy' || mood === 'impressed'
  const focus = mood === 'focused' || mood === 'allin' || mood === 'aggressive' || mood === 'thinking'
  const eye = frown ? 'M22 31l5 1M37 32l5-1' : focus ? 'M21 30l6 2M37 32l6-2' : 'M22 31h5M37 31h5'
  const mouth = smile ? 'M26 40Q32 46 38 40' : frown ? 'M26 43Q32 38 38 43' : focus ? 'M28 41h8' : 'M27 40Q32 43 37 40'
  const face = s === 2 || s === 4 ? 'M18 23Q17 13 32 13Q47 13 46 23L44 38 37 46H27L20 38Z' : 'M18 23Q17 13 32 13Q47 13 46 23L45 35Q43 46 32 48Q21 46 19 35Z'
  const extras = accessory === 1 ? '<g fill="none" stroke="#34455a" stroke-width="2"><rect x="18" y="28" width="12" height="9" rx="3"/><rect x="34" y="28" width="12" height="9" rx="3"/><path d="M30 32h4"/></g>' :
    accessory === 2 ? '<circle cx="47" cy="37" r="2.4" fill="#d9bd77"/>' :
    accessory === 3 ? '<path d="M13 19Q14 5 32 5Q48 5 50 19H13Z" fill="'+coat+'"/><path d="M12 19H55" stroke="#293e53" stroke-width="4" stroke-linecap="round"/>' :
    accessory === 4 ? '<path d="M14 23Q14 5 32 5Q50 5 50 23" fill="none" stroke="#52677d" stroke-width="3"/><rect x="10" y="25" width="7" height="14" rx="3" fill="#7b94aa"/><rect x="47" y="25" width="7" height="14" rx="3" fill="#7b94aa"/>' : ''
  const beardArt = beard === 2 ? '<path d="M19 36Q24 40 27 39H37Q40 40 45 36L43 44Q32 54 21 44Z" fill="'+hair+'" opacity=".9"/>' : beard === 1 ? '<path d="M22 39Q32 48 42 39L39 45Q32 49 25 45Z" fill="'+hair+'" opacity=".55"/>' : ''
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="13" fill="#304761"/><circle cx="32" cy="27" r="25" fill="'+coat+'" opacity=".17"/><path d="M4 64Q6 48 23 45H41Q58 48 60 64Z" fill="'+coat+'"/><path d="M22 45L32 58 42 45 38 42H26Z" fill="#d8e3ed"/><path d="M26 40v8l6 5 6-5v-8Z" fill="'+skin+'"/><path d="M21 47l11 11-8 5-8-13m27-3L32 58l8 5 8-13" fill="#243b53" opacity=".55"/><ellipse cx="17" cy="32" rx="3" ry="5" fill="'+skin+'"/><ellipse cx="47" cy="32" rx="3" ry="5" fill="'+skin+'"/><path d="'+face+'" fill="'+skin+'"/><path d="'+hairPaths[style]+'" fill="'+hair+'"/><path d="M21 26q3-2 7-1m8 0q4-1 7 1" fill="none" stroke="'+hair+'" stroke-width="1.6" stroke-linecap="round"/><path d="'+eye+'" fill="none" stroke="#273447" stroke-width="2.6" stroke-linecap="round"/><path d="M32 31l-2 5h4" fill="none" stroke="#704d45" stroke-width="1" stroke-linecap="round" opacity=".65"/>'+beardArt+'<path d="'+mouth+'" fill="none" stroke="'+(beard===2?'#f1cfb8':'#734c49')+'" stroke-width="1.6" stroke-linecap="round"/>'+extras+'<path d="M7 60h12m26 0h12" stroke="#c3d7e8" stroke-opacity=".4" stroke-width="1.5"/></svg>'
}
export function clubPortraitUri(name: string, mood: ClubMood = 'calm'): string {
  const key = name + ':' + mood
  const prior = cache.get(key)
  if (prior) return prior
  const uri = 'data:image/svg+xml,' + encodeURIComponent(clubPortraitSvg(name,mood))
  if (cache.size >= 512) cache.clear()
  cache.set(key,uri)
  return uri
}
