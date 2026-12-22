import { writeMov } from './mov'

const FPS = 60
const SCALE = 4
const LONGEST_ANIMATION_SECONDS = 1
const HOLD_SECONDS = 4

async function renderPng(svg: string, canvas: HTMLCanvasElement): Promise<Uint8Array> {
	const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
	try {
		const img = new Image()
		img.src = url
		await img.decode()
		const context = canvas.getContext('2d')!
		context.clearRect(0, 0, canvas.width, canvas.height)
		context.drawImage(img, 0, 0, canvas.width, canvas.height)
	} finally {
		URL.revokeObjectURL(url)
	}
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
	if (!blob) throw new Error('Could not encode frame')
	return new Uint8Array(await blob.arrayBuffer())
}

/** Records the CSS animations of an SVG card into a transparent QuickTime video. */
export async function exportCardVideo(cardUrl: string, signal: AbortSignal): Promise<Blob> {
	const response = await fetch(cardUrl, { signal })
	if (!response.ok || response.headers.has('X-Error-Status')) throw new Error('Card unavailable')

	const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
	const root = doc.documentElement
	const width = Number(root.getAttribute('width'))
	const height = Number(root.getAttribute('height'))
	if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${width} ${height}`)
	const canvas = document.createElement('canvas')
	canvas.width = width * SCALE
	canvas.height = height * SCALE
	root.setAttribute('width', String(canvas.width))
	root.setAttribute('height', String(canvas.height))

	const animated = Array.from(
		doc.querySelectorAll<SVGElement>('[class], [style*="animation"]'),
		(element) => ({
			element,
			delay: parseFloat(element.style.animationDelay) || 0,
		}),
	)
	const duration = Math.max(0, ...animated.map((a) => a.delay)) + LONGEST_ANIMATION_SECONDS

	const frames: Uint8Array[] = []
	const serializer = new XMLSerializer()
	for (let i = 0; i <= Math.ceil(duration * FPS); i++) {
		// A paused animation with a negative delay shows the state at that point in time.
		for (const { element, delay } of animated) {
			element.style.animationDelay = `${delay - i / FPS}s`
			element.style.animationPlayState = 'paused'
		}
		signal.throwIfAborted()
		frames.push(await renderPng(serializer.serializeToString(doc), canvas))
	}

	const last = frames[frames.length - 1]
	frames.push(...Array<Uint8Array>(HOLD_SECONDS * FPS).fill(last))

	return writeMov(frames, canvas.width, canvas.height, FPS)
}
