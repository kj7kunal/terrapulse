// Playback state (zustand). Deliberately not in the URL.
import { create } from 'zustand'
import { playStartPosition, stepPlayhead } from './lib/playback'

interface PlaybackState {
  playhead: number
  playing: boolean
  speed: number
  setPlayhead: (t: number) => void
  setPlaying: (p: boolean) => void
  setSpeed: (s: number) => void
}

export const usePlayback = create<PlaybackState>()((set) => ({
  playhead: 0,
  playing: false,
  speed: 1,
  setPlayhead: (playhead) => set({ playhead }),
  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
}))

export function togglePlay(start: number, end: number): void {
  const s = usePlayback.getState()
  if (s.playing) usePlayback.setState({ playing: false })
  else usePlayback.setState({ playhead: playStartPosition(s.playhead, start, end), playing: true })
}

export function stepPlayback(direction: -1 | 1, start: number, end: number): void {
  usePlayback.setState((s) => ({ playhead: stepPlayhead(s.playhead, direction, start, end), playing: false }))
}

export function restartPlayback(start: number): void {
  usePlayback.setState({ playhead: start, playing: true })
}
