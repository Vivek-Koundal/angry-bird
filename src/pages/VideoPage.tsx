import { useState } from "react"
import { useNavigate } from "react-router-dom"
import "./VideoPage.css"

export default function VideoPage() {
  const navigate = useNavigate()
  const [videoError, setVideoError] = useState(false)

  return (
    <main className="video-page">
      <video
        className="video-page__background"
        src="/output_dots.mp4"
        autoPlay
        muted
        loop
        playsInline
        aria-hidden="true"
        onError={() => setVideoError(true)}
      />
      <div className="video-page__scrim" />
      <button className="video-page__back" type="button" onClick={() => navigate("/")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 12H5m6 7-7-7 7-7" />
        </svg>
        Back
      </button>
      {videoError && (
        <p className="video-page__error" role="status">
          This video format is not supported by the browser. Use an H.264-encoded MP4.
        </p>
      )}
    </main>
  )
}
