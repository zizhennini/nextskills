// Decorative schematic only. The paths do not represent pin assignments.
export function circuit(){
  const parts=[]
  for(const turn of [0,90,180,270]){
    parts.push('<g transform="rotate('+turn+' 195 110)">')
    for(let i=0;i<12;i++){
      const x=151+i*8, rise=12+Math.abs(i-5.5)*5,off=(i-5.5)*7
      const end=9-((i*13)%35)
      parts.push('<path d="M'+x+' 61 V'+(61-rise)+' l'+off+' -'+Math.abs(off)+' V'+end+'" fill="none" stroke="'+(i%3?'#359484':'#59debe')+'" stroke-width=".9"/>')
      parts.push('<rect x="'+(x-2)+'" y="51" width="4" height="12" rx="1" fill="#93c9c5"/>')
    }
    parts.push('</g>')
  }
  return '<svg aria-hidden="true" viewBox="0 0 390 220" fill="none"><g transform="translate(45 0) rotate(-13 195 110)">'+parts.join('')+
    '<rect x="141" y="56" width="108" height="108" rx="6" fill="#0b222b" stroke="#61c2ab"/><rect x="148" y="63" width="94" height="94" rx="4" fill="#12363d" stroke="#346965"/><circle cx="158" cy="73" r="3" fill="#75c6bc"/><path d="M166 107h12l8-14 14 29 8-15h15" stroke="#82efd3" stroke-width="4" stroke-linejoin="round"/><text x="195" y="143" text-anchor="middle" letter-spacing="3" font-family="monospace" font-size="12" fill="#afdcd4">MCU</text></g></svg>'
}
