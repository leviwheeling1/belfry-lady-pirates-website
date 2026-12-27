// Seven segments per digit, like the bulbs on an old gym scoreboard.
const segments = [
  'M4 1H21L18 4H7Z',
  'M22 2V19L20 21 18 19V6Z',
  'M20 23 22 25V42L18 38V25Z',
  'M21 43H4L7 40H18Z',
  'M3 42V25L5 23 7 25V38Z',
  'M3 2L7 6V19L5 21 3 19Z',
  'M6 22 8 20H17L19 22 17 24H8Z',
]
const digits: Record<string, string> = {
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
}

export function ScoreDigits({ text }: { text: string }) {
  if (!/^[0-9:]+$/.test(text)) return text
  let x = 0
  const glyphs = Array.from(text, (char, i) => {
    const offset = x
    x += char === ':' ? 10 : 27
    if (char === ':')
      return (
        <g key={i} fill="currentColor">
          <circle cx={offset + 4} cy="15" r="2.5" />
          <circle cx={offset + 4} cy="29" r="2.5" />
        </g>
      )
    return (
      <g key={i} transform={'translate(' + offset + ' 0)'} fill="currentColor">
        {segments.map((d, segment) => (
          <path key={d} opacity={digits[char].includes('abcdefg'[segment]) ? 1 : 0.09} d={d} />
        ))}
      </g>
    )
  })
  return (
    <>
      <span className="sr">{text}</span>
      <svg aria-hidden="true" className="digits" viewBox={'0 0 ' + (x - 2) + ' 44'}>
        {glyphs}
      </svg>
    </>
  )
}
