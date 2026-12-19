// Passport pictograms share a 24-unit grid and rounded engraved strokes.
const paths={
 all:'<path d="M6 3h12a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 3v18M11 17h5"/><circle cx="13.5" cy="10" r="4"/><path d="M9.5 10h8M13.5 6q-3 4 0 8 3-4 0-8"/>',
 fav:'<path d="M12 20S2 14 2 8.4C2 3 9 1.5 12 7c3-5.5 10-4 10 1.4C22 14 12 20 12 20Z"/><path d="M5.5 9q0-2 2-2"/>',
 fit:'<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M3 12Q12 1 21 12 12 23 3 12Z"/><circle cx="12" cy="12" r="3"/>',
 lens:'<circle cx="6.4" cy="14.5" r="4.5"/><circle cx="17.6" cy="14.5" r="4.5"/><path d="M2 14 5 6l2-.5M22 14l-3-8-2-.5M11 14q1-2 2 0M13 3v5m-2.5-2.5h5"/>',
 stack:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
 export:'<path d="M3 13v7h18v-7M12 3v12m-5-5 5 5 5-5"/>',
 arrow:'<path d="M3 12h17m-7-7 7 7-7 7"/>',
 camera:'<rect x="2" y="6" width="20" height="14" rx="3"/><circle cx="12" cy="13" r="4"/><path d="m7 6 2-3h6l2 3M18 9h1"/>'
}
export const glyph=(key,size=20)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">${paths[key]}</svg>`
export const flight=`<svg class="journey" viewBox="0 0 190 124" aria-hidden="true"><path class="routeLine" d="M6 107C54 122 102 78 88 56C68 26 34 74 84 80C114 84 144 52 154 33" stroke="currentColor" stroke-dasharray="4 6" stroke-linecap="round" stroke-width="1.7" fill="none"/><circle cx="6" cy="107" r="3.4" fill="currentColor"/><g class="airplane" fill="currentColor"><path d="M179 6q3 2-2 9l-7 9 4 19-4 4-8-16-8 8-1 6-3 3-2-9-9-3 3-3 6 1 8-9-15-9 4-4 18 6 9-9q5-5 7-3Z"/></g></svg>`
export const chip='<svg class="passChip" width="27" height="19" viewBox="0 0 27 19" fill="currentColor" aria-hidden="true"><path d="M0 2Q0 0 2 0H25q2 0 2 2v6H20a6.7 6.7 0 0 0-13 0H0ZM0 17q0 2 2 2h23q2 0 2-2v-6H20a6.7 6.7 0 0 1-13 0H0Z"/><circle cx="13.5" cy="9.5" r="4.4"/></svg>'
const star=(x,y,s=1)=>`<path transform="translate(${x} ${y}) scale(${s})" fill="currentColor" stroke="none" d="M0-8Q1-1 8 0 1 1 0 8-1 1-8 0-1-1 0-8Z"/>`
const eyewear='<path d="M54 82q12-5 40 1l-1 9Q91 108 74 108T56 92ZM146 82q-12-5-40 1l1 9q2 16 19 16t18-16ZM94 87q6-6 12 0M50 84h6m88 0h6M63 88l5-3M114 88l5-3"/>'
const rays=Array.from({length:48},(_,i)=>`<path transform="rotate(${i*7.5} 100 90)" d="M100 18v${i%3?3:6}"/>`).join('')
const designs=[
 `<circle cx="100" cy="90" r="81" stroke-width="4"/><circle cx="100" cy="90" r="76"/>${rays}<circle cx="100" cy="90" r="61"/>
 <text x="100" y="55">RE:FIT</text><path stroke-width="4" d="M100 119C87 109 68 96 68 81 68 64 90 59 100 75 110 59 132 64 132 81 132 96 113 109 100 119Z"/>
 <path d="M76 82q0-8 8-9"/>${star(51,88,.85)}${star(149,88,.85)}<text x="100" y="136" style="font-size:10px">FAVOURITE</text>`,
 `<path stroke-width="4" d="M32 20h136l21 23v94l-21 23H32l-21-23V43Z"/><path d="M35 27h130l17 19v88l-17 19H35l-17-19V46Z"/>
 <path d="M26 59h148M26 122h148M42 55h116M42 126h116"/><text x="100" y="47">FITCHECK</text><text x="100" y="144">RE:FIT</text>
 <path stroke-width="3.5" d="M57 91Q100 44 143 91 100 138 57 91Z"/><circle cx="100" cy="91" r="18"/><circle cx="100" cy="91" r="10" fill="currentColor"/><circle cx="105" cy="86" r="3" stroke="none" fill="#fcf8ed"/>
 ${star(37,90)}${star(163,90)}<path d="M48 80V69h12m80 0h12v11m0 21v11h-12m-80 0H48v-11"/>`,
 `<rect x="7" y="24" width="186" height="132" rx="40" stroke-width="4"/><rect x="14" y="31" width="172" height="118" rx="34"/>
 <text x="100" y="53">REFRAME</text><text x="100" y="137">RE:FIT</text><path d="M26 62h148M26 117h148M27 81h16m-16 9h12m-12 9h16m114-18h16m-12 9h12m-16 9h16"/>
 <g stroke-width="3.5">${eyewear}</g>${star(100,73,.85)}${star(52,48,.65)}${star(148,48,.65)}${star(52,132,.65)}${star(148,132,.65)}`
]
export function stamp(i){
 return `<svg aria-hidden="true" class="inkStamp stamp${i}" viewBox="0 0 200 180" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" text-anchor="middle">${designs[i]}</svg>`
}
export const securityLines='<svg class="engraving" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 420 220" fill="none" stroke="currentColor" stroke-width=".65">'+Array.from({length:41},(_,n)=>'<path d="M-3 '+(n*5+5)+' C100 '+(n*9-105)+' 280 '+(325-n*10)+' 423 '+(n*5+8)+'"/>').join('')+'</svg>'
