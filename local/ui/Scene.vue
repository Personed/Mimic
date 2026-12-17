<script setup>
// Deterministic scenery. Re-rendering the parent must never move the stars.
let seed = 284
function random() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const stars = Array.from({ length: 214 }, () => ({
  x: Math.floor(random() * 1600), y: Math.floor(random() * 710),
  radius: 0.4 + random() ** 3 * 1.65, opacity: 0.15 + random() * 0.75
}))
// Subdivide the mountain contours and place the foreground pines on the ridge.
function ridge(points, roughness, trees) {
  const line = [], forest = []
  function split(x, y, end, height, variance) {
    if (end - x < 6) {
      line.push(x + ',' + Math.round(y))
      if (trees && random() > 0.23) {
        const scale = Math.round(trees * (0.08 + random() ** 3) * (0.3 + Math.abs(800 - x) / 600)) / 100
        forest.push(`translate(${x} ${y + 5}) scale(${scale})`)
      }
      return
    }
    const mid = (x + end) / 2, h = (y + height) / 2 + (random() - .5) * variance
    split(x, y, mid, h, variance * .58)
    split(mid, h, end, height, variance * .58)
  }
  points.slice(1).forEach(([x, y], i) => split(...points[i], x, y, roughness))
  return { path: 'M0 1000L' + line.join(' ') + ' 1600,' + points.at(-1)[1] + 'V1000Z', forest }
}
const hills = [
  ridge([[0,440],[150,540],[320,480],[500,625],[584,532],[680,653],[742,602],[820,670],[932,555],[984,620],[1240,462],[1600,490]], 70),
  ridge([[0,410],[276,550],[385,520],[584,700],[636,646],[740,717],[832,672],[890,706],[1068,555],[1140,645],[1480,422],[1600,310]], 58, 16),
  ridge([[0,440],[140,622],[364,648],[535,724],[650,710],[780,754],[935,720],[1056,638],[1155,664],[1450,490],[1600,540]], 42, 36),
  ridge([[0,590],[123,630],[290,725],[430,710],[646,790],[821,813],[1088,727],[1233,720],[1484,550],[1600,504]], 25, 72),
  ridge([[0,565],[260,740],[450,791],[690,843],[876,850],[1116,802],[1400,733],[1600,570]], 24, 122)
]
const colors = ['#61539c','#42377c','#2e2862','#191938','#0c0d20']
</script>

<template>
  <svg aria-hidden="true" class="scene" viewBox="0 0 1600 960" preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id="night" cx=".515" cy=".73" r=".65">
        <stop stop-color="#fac0ea"/><stop offset=".11" stop-color="#ab85f4"/>
        <stop offset=".29" stop-color="#6144ba"/><stop offset=".57" stop-color="#272051"/>
        <stop offset="1" stop-color="#0b0c1b"/>
      </radialGradient>
      <radialGradient id="glow">
        <stop stop-color="#fff"/><stop offset=".24" stop-color="#e2ccff" stop-opacity=".8"/>
        <stop offset="1" stop-color="#a784ff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="haze" x2="0" y2="1">
        <stop stop-color="#090a18" stop-opacity="0"/><stop offset="1" stop-color="#090a16"/>
      </linearGradient>
      <linearGradient id="shard" x1="0" x2=".85" y2="1">
        <stop stop-color="#fff"/><stop offset=".35" stop-color="#c2abff"/><stop offset=".72" stop-color="#6433e7"/><stop offset="1" stop-color="#ffbaff"/>
      </linearGradient>
      <linearGradient id="core" x1="0" x2=".2" y2="1">
        <stop stop-color="#94aeff"/><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#f0a2ff"/>
      </linearGradient>
      <linearGradient id="ray" x2="0" y2="1">
        <stop stop-color="#eee0ff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#ffe4ff" stop-opacity="0"/>
      </linearGradient>
      <path id="pine" d="M0 -100L-6 -68 -3 -69 -10 -53 -6 -55 -14 -36 -8 -38 -18 -18 -11 -22 -22 0H21L12 -19 16 -17 8 -37 13 -33 6 -55 10 -53 3 -70 6 -68Z"/>
      <path id="star" d="M0 -14Q1 -1 10 0Q1 1 0 14Q-1 1 -10 0Q-1 -1 0 -14" fill="#fff"/>
      <path id="small" d="M0 -19L7 -3 0 18 -6 0Z" fill="url(#shard)" stroke="#dccbff" stroke-width=".6"/>
    </defs>
    <rect width="1600" height="960" fill="url(#night)"/>
    <g fill="#f3eaff">
      <circle v-for="s in stars" :key="s.x + '-' + s.y" :cx="s.x" :cy="s.y" :r="s.radius" :opacity="s.opacity"/>
    </g>
    <g transform="translate(820 448)">
      <ellipse rx="238" ry="314" fill="url(#glow)" opacity=".52"/>
      <ellipse rx="35" ry="430" fill="url(#glow)" opacity=".55"/>
      <path d="M0 -410V280" stroke="url(#ray)" stroke-width="1.5"/>
      <g fill="none" stroke="#e7dfff" stroke-width="1">
        <circle r="176" opacity=".24"/><circle r="184" opacity=".13" stroke-dasharray="1 7"/>
        <circle r="231" opacity=".14" stroke-dasharray="110 18 215 51"/>
        <path d="M0 -223L128 0 0 223 -128 0Z" opacity=".28"/>
        <ellipse rx="218" ry="54" transform="rotate(-27)" opacity=".38"/>
        <ellipse rx="227" ry="63" transform="rotate(-27)" opacity=".15"/>
        <path d="M-14 -222L0 -236 14 -222 0 -208Z M-14 222L0 236 14 222 0 208Z" opacity=".65"/>
        <circle r="134" stroke-dasharray="13 3 1 3" opacity=".25" class="orbit"/>
      </g>
      <use href="#star" y="-222"/><use href="#star" y="222"/>
      <use href="#star" x="166" y="-118" class="glint"/><use href="#star" x="-170" y="118" class="glint"/>
      <g class="chips">
        <use href="#small" transform="translate(-104 -63) rotate(-19) scale(.8)"/>
        <use href="#small" transform="translate(92 72) rotate(22) scale(.5)"/>
        <use href="#small" transform="translate(88 -95) rotate(32) scale(.7)"/>
        <use href="#small" transform="translate(-76 122) rotate(32) scale(.5)"/>
      </g>
      <g class="crystal">
        <ellipse rx="130" ry="182" fill="url(#glow)"/>
        <g stroke-linejoin="round" stroke="#eae6ff" stroke-width="1">
          <path d="M0 -154L63 -10 0 160 -63 -10Z" fill="url(#shard)" stroke-width="2"/>
          <path d="M0 -154L-15 -30 -63 -10Z" fill="#b69aff"/>
          <path d="M0 -154L38 15 -15 -30Z" fill="#ebe6ff" opacity=".83"/>
          <path d="M0 -154L63 -10 38 15Z" fill="#826bff"/>
          <path d="M-63 -10L-15 -30 -31 37Z" fill="#9573ff"/>
          <path d="M-63 -10L-31 37 0 160Z" fill="#c0b5ff"/>
          <path d="M-31 37L-15 -30 38 15 0 160Z" fill="#8253f5"/>
          <path d="M38 15L63 -10 0 160Z" fill="#4620ae"/>
          <path d="M-15 -30L14 48 0 160Z" fill="#e89eff"/>
          <path d="M-31 37L0 -72 16 16 0 102Z" fill="url(#core)" opacity=".94"/>
        </g>
        <use href="#star" transform="translate(4 -132) scale(2)" class="glint"/>
        <use href="#star" transform="translate(-29 32) scale(1.6)"/>
        <use href="#star" transform="translate(41 11) scale(1.3)" class="glint"/>
      </g>
      <ellipse rx="124" ry="18" cy="246" fill="url(#glow)"/>
    </g>
    <g v-for="(hill, i) in hills" :key="i" :fill="colors[i]">
      <path :d="hill.path"/>
      <use v-for="tree in hill.forest" :key="tree" href="#pine" :transform="tree"/>
      <ellipse v-if="i < 3" cx="820" :cy="695 + i * 39" rx="500" ry="63" fill="url(#glow)" opacity=".35"/>
    </g>
    <rect y="718" width="1600" height="242" fill="url(#haze)"/>
  </svg>
</template>

<style>
.scene { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
.crystal { animation: float 6s ease-in-out infinite; filter:drop-shadow(0 0 16px #c489ff) }
.chips { animation: float 5s ease-in-out -2s infinite reverse }
.glint { animation: glint 3.5s ease-in-out infinite }
.orbit { animation: turn 85s linear infinite }
@keyframes float { 0%,100% { transform:translateY(7px) } 50% { transform:translateY(-11px) } }
@keyframes glint { 0%,100% { opacity:.35 } 50% { opacity:1 } }
@keyframes turn { to { transform:rotate(1turn) } }
</style>
