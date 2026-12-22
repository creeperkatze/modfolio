// Minimal QuickTime writer. PNG frames keep their transparency and need no video encoder.

type Part = number[] | Uint8Array

const u16 = (n: number) => [(n >>> 8) & 255, n & 255]
const u32 = (n: number) => [...u16(n >>> 16), ...u16(n)]
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0))
const zeros = (n: number) => Array<number>(n).fill(0)
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32)

function atom(type: string, ...parts: Part[]): Uint8Array<ArrayBuffer> {
	const size = parts.reduce((sum, part) => sum + part.length, 8)
	const out = new Uint8Array(size)
	out.set([...u32(size), ...ascii(type)])
	let offset = 8
	for (const part of parts) {
		out.set(part, offset)
		offset += part.length
	}
	return out
}

/** Frames may repeat the same array, which is then only stored once. */
export function writeMov(frames: Uint8Array[], width: number, height: number, fps: number): Blob {
	const count = frames.length
	const ftyp = atom('ftyp', ascii('qt  '), u32(0), ascii('qt  '))

	const stored = new Map<Uint8Array, number>()
	let offset = ftyp.length + 8
	const offsets = frames.map((frame) => {
		let at = stored.get(frame)
		if (at === undefined) {
			at = offset
			stored.set(frame, at)
			offset += frame.length
		}
		return at
	})
	const mdat = atom('mdat', ...stored.keys())

	const sampleEntry = atom(
		'png ',
		zeros(6),
		u16(1),
		zeros(4),
		zeros(4),
		u32(0),
		u32(512),
		u16(width),
		u16(height),
		u32(0x480000),
		u32(0x480000),
		u32(0),
		u16(1),
		zeros(32),
		u16(32),
		u16(0xffff),
	)
	const stbl = atom(
		'stbl',
		atom('stsd', u32(0), u32(1), sampleEntry),
		atom('stts', u32(0), u32(1), u32(count), u32(1)),
		atom('stsc', u32(0), u32(1), u32(1), u32(1), u32(1)),
		atom(
			'stsz',
			u32(0),
			u32(0),
			u32(count),
			frames.flatMap((f) => u32(f.length)),
		),
		atom('stco', u32(0), u32(count), offsets.flatMap(u32)),
	)
	const handler = (kind: string, type: string) =>
		atom('hdlr', u32(0), ascii(kind), ascii(type), zeros(13))
	const minf = atom(
		'minf',
		atom('vmhd', u32(1), zeros(8)),
		handler('dhlr', 'url '),
		atom('dinf', atom('dref', u32(0), u32(1), atom('url ', u32(1)))),
		stbl,
	)
	const mdia = atom(
		'mdia',
		atom('mdhd', u32(0), u32(0), u32(0), u32(fps), u32(count), u32(0)),
		handler('mhlr', 'vide'),
		minf,
	)
	const tkhd = atom(
		'tkhd',
		u32(7),
		u32(0),
		u32(0),
		u32(1),
		u32(0),
		u32(count),
		zeros(16),
		MATRIX,
		u32(width * 0x10000),
		u32(height * 0x10000),
	)
	const mvhd = atom(
		'mvhd',
		u32(0),
		u32(0),
		u32(0),
		u32(fps),
		u32(count),
		u32(0x10000),
		u16(0x100),
		zeros(10),
		MATRIX,
		zeros(24),
		u32(2),
	)
	const moov = atom('moov', mvhd, atom('trak', tkhd, mdia))

	return new Blob([ftyp, mdat, moov], { type: 'video/quicktime' })
}
