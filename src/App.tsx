import { useEffect, useRef, useState } from "react"
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import MurmurationWordmark from "@/components/ui/murmuration-wordmark"
import VideoPage from "@/pages/VideoPage"
import "./App.css"

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

function AppRoutes() {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [audioReady, setAudioReady] = useState(false)
  const [audioMessage, setAudioMessage] = useState("Loading song…")
  const [formationComplete, setFormationComplete] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (location.pathname !== "/video") {
      audioRef.current?.pause()
    }
  }, [location.pathname])

  async function startSongAndOpenVideo() {
    const audio = audioRef.current
    if (!audio || !audioReady) return

    try {
      if (audio.paused) {
        if (audio.duration <= 27) {
          setAudioMessage("The song must be longer than 27 seconds.")
          return
        }
        audio.currentTime = 27
        await audio.play()
      }
      navigate("/video")
    } catch (error) {
      setAudioMessage("The song could not be played. Check public/song.mp3 and try again.")
      console.error("Song playback failed:", error)
    }
  }

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <main className="landing" aria-label="A murmuration of starlings">
              <MurmurationWordmark
                word="for my angry bird"
                birds={3600}
                preset="dusk"
                flyFor={3.5}
                holdFor={2.8}
                onFormationComplete={() => setFormationComplete(true)}
                reeds
              >
                <div
                  className={`song-player${formationComplete ? " song-player--visible" : ""}`}
                  data-interactive
                >
                  <button
                    className="song-player__button"
                    type="button"
                    aria-label="madam ji click to kro"
                    aria-describedby="song-status"
                    disabled={!audioReady}
                    onClick={startSongAndOpenVideo}
                  >
                    <span>madam ji click to kro</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h13m-5-5 5 5-5 5" />
                    </svg>
                  </button>
                  <span id="song-status" className="song-player__status" role="status" aria-live="polite">
                    {audioMessage}
                  </span>
                </div>
              </MurmurationWordmark>
            </main>
          }
        />
        <Route path="/video" element={<VideoPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <audio
        ref={audioRef}
        src="/song.mp3"
        preload="metadata"
        onCanPlay={() => {
          setAudioReady(true)
          setAudioMessage("")
        }}
        onError={() => {
          setAudioReady(false)
          setAudioMessage("The song could not be loaded from public/song.mp3.")
        }}
      />
    </>
  )
}
