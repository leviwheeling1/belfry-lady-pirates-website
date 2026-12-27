import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Modal } from './common'

// A loop is one complete dribble, with a reversal at floor contact.
export function Pirate({ phase }: { phase: number }) {
  const u = Math.min(phase, 1 - phase) * 2
  const y = 139 + 117 * u * u
  const hand = 116 + 117 * (u < 0.47 ? u * u : 0.47 ** 2 + 0.15 * (1 - Math.exp(-6.25 * (u - 0.47))))
  const bob = 6 * Math.sin((phase - 0.14) * Math.PI * 2)
  const hip = 158 + bob * 0.5
  const elbow = 134 + (hand - 116) * 0.44 + bob * 0.58
  const paper = '#fff6e8',
    ink = '#121212',
    red = '#ee2031'
  return (
    <svg aria-hidden="true" viewBox="0 -10 330 310" xmlns="http://www.w3.org/2000/svg" fill={ink}>
      <ellipse cx="137" cy="282" rx="126" ry="2.2" opacity=".33" />
      <ellipse cx="270" cy="281" rx={12 + u * u * 13} ry="2.5" opacity={0.25 + u * 0.5} />
      <g transform={'translate(270 ' + y + ') rotate(' + (y - 138) * 0.9 + ')'}>
        <circle r="23" fill={paper} stroke={ink} strokeWidth="3" />
        <path
          fill="none"
          stroke={ink}
          strokeWidth="2"
          d="M-23 0H23M-2-22Q9 0-2 22M-14-18Q-3 0-14 18M17-16Q6 0 17 16"
        />
      </g>
      <path d={'M121 ' + hip + ' Q95 156 73 207L38 255 52 266 100 221 146 ' + (hip + 12)} />
      <path d="M63 231L40 254 50 261 74 236Z" fill={paper} />
      <path d="M39 241L21 251 34 278H78L75 271 54 261Z" />
      <path fill={paper} d="M20 249L37 239 39 245 23 253ZM31 273Q52 277 77 273L79 279H34Z" />
      <path
        d={'M123 ' + hip + ' L166 ' + (hip - 5) + ' 218 181Q227 186 220 204L198 261 181 258 190 204 129 191Z'}
      />
      <path d="M188 227L181 254 198 257 208 233Z" fill={paper} />
      <path d="M180 248L202 254Q209 265 233 269L236 278 174 279Z" />
      <path
        fill={paper}
        d="M174 274L237 272V279H173ZM184 256L194 259 194 262 183 260ZM211 267L201 265 195 269Z"
      />
      <g transform={'translate(0 ' + bob / 2 + ')'}>
        <path d="M110 133L157 138 194 167 170 206 136 193 110 219 70 199Z" />
        <path
          fill={paper}
          d="M78 196L113 210 110 214 76 198ZM169 200L187 169 182 166 164 198ZM101 159L114 144 140 153 112 149Z"
        />
      </g>
      <g transform={'translate(0 ' + bob + ')'}>
        <path d="M181 46Q163 20 136 37C115 53 102 20 67 54Q85 46 99 57L86 55Q109 77 144 53Q157 41 175 60Z" />
        <path d="M169 48Q146 55 116 81L141 70 135 78 175 58Z" fill={paper} />
        <path d="M160 37Q154 55 170 61L151 85 184 95 189 70Q207 80 205 65L211 61 206 53 206 40Z" />
        <path d="M189 43L203 48 196 52Z M189 65L179 59 186 72Z" fill={paper} />
        <path d="M149 43L130 20 157 24Q184-12 208 23L235 14 210 43Z" />
        <path
          fill={paper}
          d="M150 37L142 27 156 33 210 33 222 23 211 38Z M176 23Q171 13 183 12Q195 14 189 23L187 24 187 29 178 29 178 24Z"
        />
        <path d="M176 18L182 21 179 23ZM189 18L184 21 187 23Z" />
        <path d="M165 78Q149 73 106 95L72 108 44 135 21 146 14 159 30 151 24 163 44 149 50 141 88 120 150 108Z" />
        <path fill={paper} d="M66 113L93 104 63 120 49 133Z" />
        <path d="M156 68Q168 87 186 82L190 109 151 148 102 139 131 105 139 78Z" />
        <path
          fill={paper}
          d="M153 73Q169 94 184 85L185 97Q161 95 149 77ZM109 134L151 144 147 149 104 138ZM137 107L144 100 143 96 151 97 129 127 122 125Z"
        />
        <path
          d="M148 108L163 113 154 123 143 125 149 129 145 135 128 130 132 124 148 120 154 116 145 115Z"
          fill={paper}
        />
      </g>
      <path
        d={
          'M154 ' +
          (92 + bob) +
          ' Q170 ' +
          (79 + bob) +
          ' 181 ' +
          (94 + bob) +
          ' L203 ' +
          (elbow - 10) +
          ' 247 ' +
          (hand - 6) +
          ' 251 ' +
          (hand + 4) +
          ' 201 ' +
          (elbow + 8) +
          ' Q192 ' +
          (elbow + 10) +
          ' 185 ' +
          (elbow + 4) +
          ' L153 ' +
          (110 + bob) +
          'Z'
        }
      />
      <path
        fill={paper}
        d={
          'M159 ' +
          (88 + bob) +
          ' Q149 ' +
          (100 + bob) +
          ' 163 ' +
          (116 + bob) +
          ' Q139 ' +
          (98 + bob) +
          ' 159 ' +
          (88 + bob) +
          ' M166 ' +
          (106 + bob) +
          ' L191 ' +
          (elbow + 1) +
          ' 206 ' +
          (elbow + 4) +
          ' 191 ' +
          (elbow - 5) +
          'Z'
        }
      />
      <path
        transform={'translate(245 ' + hand + ')'}
        d="M-3-5L17-11 36-8 46-2 34-4 43 2 24 0 18 1 28 6 18 6 6 2 0 4Z"
      />
      <path fill={paper} transform={'translate(237 ' + hand + ')'} d="M-3-2L4-5 9 6 2 9Z" />
    </svg>
  )
}
export function Intro({ close }: { close: () => void }) {
  const [frame, tick] = useState(0)
  useEffect(() => {
    const start = performance.now(),
      staticArt = matchMedia('(prefers-reduced-motion: reduce)').matches
    let id = 0
    const loop = (t: number) => {
      const ms = Math.max(0, t - start)
      if (ms > 1640) {
        close()
        return
      }
      if (!staticArt) tick(ms)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [close])
  return (
    <Modal close={close} className="intro" label="Lady Pirate dribbling a basketball">
      <button onClick={close}>
        <Pirate phase={(frame / 570) % 1} />
        <span>
          Skip <ArrowRight />
        </span>
      </button>
    </Modal>
  )
}
