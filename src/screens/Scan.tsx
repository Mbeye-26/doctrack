import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, CameraOff } from 'lucide-react'
import { BAD_ID_MESSAGE, parseTrackingId } from '../lib/doctrack'
import { useApp } from '../state'
import { Page } from '../components/ui'

export function Scan() {
  const nav = useNavigate()
  const { docByTracking } = useApp()
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [camera, setCamera] = useState(false)
  const [cameraNote, setCameraNote] = useState<string | null>(null)
  const scanner = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null)

  function go(text: string) {
    const id = parseTrackingId(text)
    if (!id || !/^MCC-\d{6}$/i.test(id)) return setError(BAD_ID_MESSAGE)
    if (!docByTracking(id)) return setError(`${id} was not found. Check the number on the cover sheet.`)
    setError(null)
    nav(`/d/${id}`)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    go(typed)
  }

  useEffect(() => {
    if (!camera) return
    let cancelled = false
    ;(async () => {
      try {
        // Loaded only when the camera is opened.
        const { Html5Qrcode } = await import('html5-qrcode')
        if (cancelled) return
        const s = new Html5Qrcode('qr-reader')
        scanner.current = s
        await s.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (text) => {
            const id = parseTrackingId(text)
            if (id) {
              void s.stop().then(() => s.clear())
              setCamera(false)
              go(id)
            }
          },
          () => {},
        )
      } catch {
        setCameraNote('The camera could not be opened. Allow camera access in the browser, or type the ID below.')
        setCamera(false)
      }
    })()
    return () => {
      cancelled = true
      const s = scanner.current
      scanner.current = null
      if (s) void s.stop().then(() => s.clear()).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera])

  return (
    <Page title="Scan a document">
      <p className="mb-4 text-sm text-neutral-600">Scan the QR code on the cover sheet every time you send or receive a paper.</p>
      <button className="btn btn-primary w-full" onClick={() => { setCameraNote(null); setCamera((c) => !c) }}>
        {camera ? <CameraOff size={22} /> : <Camera size={22} />} {camera ? 'Close camera' : 'Open camera'}
      </button>
      {camera && <div id="qr-reader" className="mt-3 overflow-hidden rounded-[14px] border border-line" />}
      {cameraNote && <p className="mt-3 text-sm text-red-700">{cameraNote}</p>}

      <form onSubmit={submit} className="mt-6">
        <label className="label" htmlFor="tid">Or type the ID</label>
        <div className="flex gap-2">
          <input
            id="tid"
            className="field"
            placeholder="MCC-000123"
            value={typed}
            onChange={(e) => { setTyped(e.target.value); setError(null) }}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button className="btn btn-primary shrink-0">Open</button>
        </div>
        {error && <p className="mt-2 text-sm font-medium text-red-700">{error}</p>}
      </form>
    </Page>
  )
}
