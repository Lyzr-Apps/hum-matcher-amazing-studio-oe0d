'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { HiMicrophone, HiStop, HiMusicalNote, HiHome, HiClock, HiChevronLeft, HiChevronRight, HiPlay, HiTrash, HiArrowPath, HiMagnifyingGlass } from 'react-icons/hi2'

// --- Constants ---
const AGENT_ID = '699319cc3f10687c1b73369d'
const HISTORY_KEY = 'songmatch_history'

// --- Interfaces ---
interface SongMatch {
  song_title: string
  artist: string
  album: string
  genre: string
  release_year: string
  confidence_percentage: number
  match_reason: string
}

interface HistoryItem {
  id: string
  timestamp: string
  description: string
  matches: SongMatch[]
  analysisSummary: string
  totalMatches: number
}

interface ResultsData {
  matches: SongMatch[]
  analysisSummary: string
  totalMatches: number
}

// --- Sample Data ---
const SAMPLE_RESULTS: ResultsData = {
  matches: [
    {
      song_title: 'Bohemian Rhapsody',
      artist: 'Queen',
      album: 'A Night at the Opera',
      genre: 'Progressive Rock',
      release_year: '1975',
      confidence_percentage: 92,
      match_reason: 'The melodic pattern closely matches the iconic piano intro and vocal melody of the verse section. The descending chromatic movement is a strong indicator.'
    },
    {
      song_title: 'Somebody to Love',
      artist: 'Queen',
      album: 'A Day at the Races',
      genre: 'Rock / Gospel',
      release_year: '1976',
      confidence_percentage: 64,
      match_reason: 'Similar vocal range and progression style. The hummed melody shares characteristics with the chorus vocal line, though the rhythm differs slightly.'
    },
    {
      song_title: 'Piano Man',
      artist: 'Billy Joel',
      album: 'Piano Man',
      genre: 'Soft Rock',
      release_year: '1973',
      confidence_percentage: 38,
      match_reason: 'The tempo and general melodic contour have some overlap with the verse melody, but the harmonic structure diverges significantly.'
    }
  ],
  analysisSummary: 'Based on the hummed melody, the strongest match is "Bohemian Rhapsody" by Queen with 92% confidence. The melodic contour, tempo (~72 BPM), and tonal characteristics strongly align with the classic 1975 track. Two additional possible matches were identified with lower confidence scores.',
  totalMatches: 3
}

const SAMPLE_HISTORY: HistoryItem[] = [
  {
    id: 'sample-1',
    timestamp: '2026-02-16T10:30:00.000Z',
    description: 'Hummed a classic rock melody with piano-like progression',
    matches: SAMPLE_RESULTS.matches,
    analysisSummary: SAMPLE_RESULTS.analysisSummary,
    totalMatches: 3
  },
  {
    id: 'sample-2',
    timestamp: '2026-02-15T18:15:00.000Z',
    description: 'Sang a pop chorus with upbeat tempo',
    matches: [
      {
        song_title: 'Shake It Off',
        artist: 'Taylor Swift',
        album: '1989',
        genre: 'Pop',
        release_year: '2014',
        confidence_percentage: 85,
        match_reason: 'The upbeat rhythm and melodic hook pattern strongly match the chorus section.'
      }
    ],
    analysisSummary: 'Strong match with "Shake It Off" by Taylor Swift.',
    totalMatches: 1
  }
]

// --- Markdown Renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- Confidence Badge ---
function ConfidenceBadge({ confidence }: { confidence: number }) {
  const safeConf = typeof confidence === 'number' ? confidence : 0
  let colorClasses = 'bg-red-500/20 text-red-400 border-red-500/30'
  if (safeConf >= 70) {
    colorClasses = 'bg-green-500/20 text-green-400 border-green-500/30'
  } else if (safeConf >= 40) {
    colorClasses = 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-bold ${colorClasses}`}>
      {safeConf}%
    </span>
  )
}

// --- Song Match Card ---
function SongMatchCard({ match, index, expanded, onToggle }: {
  match: SongMatch
  index: number
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <Card className="cursor-pointer transition-all duration-300 hover:shadow-lg hover:shadow-purple-500/10 border-border" onClick={onToggle}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs text-muted-foreground font-mono">#{index + 1}</span>
              <h3 className="font-bold text-foreground truncate tracking-tight">{match?.song_title ?? 'Unknown Title'}</h3>
            </div>
            <p className="text-sm text-muted-foreground truncate">{match?.artist ?? 'Unknown Artist'}</p>
          </div>
          <ConfidenceBadge confidence={match?.confidence_percentage ?? 0} />
        </div>
        {expanded && (
          <div className="mt-4 pt-3 border-t border-border space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">Album</span>
                <p className="text-sm text-foreground mt-0.5">{match?.album ?? 'N/A'}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">Genre</span>
                <p className="text-sm text-foreground mt-0.5">{match?.genre ?? 'N/A'}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">Year</span>
                <p className="text-sm text-foreground mt-0.5">{match?.release_year ?? 'N/A'}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">Confidence</span>
                <p className="text-sm text-foreground mt-0.5">{match?.confidence_percentage ?? 0}%</p>
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground uppercase tracking-wider">Match Reason</span>
              <div className="mt-1 text-sm text-muted-foreground leading-relaxed">
                {renderMarkdown(match?.match_reason ?? '')}
              </div>
            </div>
          </div>
        )}
        {!expanded && (
          <p className="text-xs text-muted-foreground mt-2">Click to expand details</p>
        )}
      </CardContent>
    </Card>
  )
}

// --- Loading Skeleton ---
function LoadingSkeleton() {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-3 mb-6">
        <div className="relative">
          <div className="w-10 h-10 rounded-full bg-secondary animate-pulse" />
          <div className="absolute inset-0 w-10 h-10 rounded-full border-2 border-muted border-t-purple-500 animate-spin" style={{ borderTopColor: 'hsl(262, 70%, 50%)' }} />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">Analyzing your melody...</p>
          <p className="text-xs text-muted-foreground">This may take a few moments</p>
        </div>
      </div>
      {[1, 2, 3].map((i) => (
        <Card key={i} className="border-border">
          <CardContent className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-8 w-16 rounded-full" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// --- Waveform Visualizer ---
function WaveformCanvas({ analyserRef, isRecording }: {
  analyserRef: React.RefObject<AnalyserNode | null>
  isRecording: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>(0)

  useEffect(() => {
    if (!isRecording || !analyserRef.current || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const analyser = analyserRef.current
    const bufferLength = analyser.frequencyBinCount
    const dataArray = new Uint8Array(bufferLength)

    const draw = () => {
      animationRef.current = requestAnimationFrame(draw)
      analyser.getByteFrequencyData(dataArray)

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const barWidth = (canvas.width / bufferLength) * 2.5
      let x = 0

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height * 0.8
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - barHeight)
        gradient.addColorStop(0, 'hsla(262, 70%, 50%, 0.3)')
        gradient.addColorStop(1, 'hsla(262, 70%, 60%, 0.9)')
        ctx.fillStyle = gradient
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 1, barHeight)
        x += barWidth + 1
      }
    }

    draw()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [isRecording, analyserRef])

  return (
    <canvas
      ref={canvasRef}
      width={400}
      height={100}
      className="w-full h-24 rounded-lg bg-secondary/50"
    />
  )
}

// --- Main Page ---
export default function Page() {
  // Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [activeTab, setActiveTab] = useState<'home' | 'history'>('home')

  // Recording state
  const [isRecording, setIsRecording] = useState(false)
  const [recordingDuration, setRecordingDuration] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [melodyDescription, setMelodyDescription] = useState('')

  // Agent state
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<ResultsData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedCards, setExpandedCards] = useState<Set<number>>(new Set())

  // History state
  const [history, setHistory] = useState<HistoryItem[]>([])

  // Sample data toggle
  const [showSampleData, setShowSampleData] = useState(false)

  // Agent status
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Audio refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Load history from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(HISTORY_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setHistory(parsed)
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, [])

  // Save history to localStorage
  const saveHistory = useCallback((items: HistoryItem[]) => {
    setHistory(items)
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items))
    } catch {
      // Ignore storage errors
    }
  }, [])

  // Format recording duration
  const formatDuration = useCallback((seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }, [])

  // Start recording
  const startRecording = useCallback(async () => {
    try {
      setError(null)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const audioContext = new AudioContext()
      audioContextRef.current = audioContext

      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      analyserRef.current = analyser

      const mediaRecorder = new MediaRecorder(stream)
      mediaRecorderRef.current = mediaRecorder
      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        const url = URL.createObjectURL(audioBlob)
        setAudioUrl(url)
      }

      mediaRecorder.start()
      setIsRecording(true)
      setRecordingDuration(0)
      setAudioUrl(null)
      setResults(null)

      timerRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1)
      }, 1000)
    } catch {
      setError('Could not access microphone. Please check your browser permissions and try again.')
    }
  }, [])

  // Stop recording
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setIsRecording(false)
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
      if (audioContextRef.current) {
        audioContextRef.current.close()
      }
    }
  }, [])

  // Identify song
  const handleIdentify = useCallback(async () => {
    if (!melodyDescription.trim() && !audioUrl) return

    setLoading(true)
    setResults(null)
    setError(null)
    setExpandedCards(new Set())
    setActiveAgentId(AGENT_ID)

    const descText = melodyDescription.trim() || 'a melody I hummed/sang (no text description provided)'
    const message = `I hummed/sang a melody and here is my description of it: ${descText}. Please analyze this and identify matching songs. Return all possible matches ranked by confidence percentage, including low-confidence matches.`

    try {
      const result = await callAIAgent(message, AGENT_ID)

      if (result.success) {
        const matches = Array.isArray(result.response?.result?.matches)
          ? result.response.result.matches
          : []
        const analysisSummary = result.response?.result?.analysis_summary ?? ''
        const totalMatches = result.response?.result?.total_matches ?? matches.length

        const data: ResultsData = { matches, analysisSummary, totalMatches }
        setResults(data)

        // Save to history
        const newItem: HistoryItem = {
          id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          timestamp: new Date().toISOString(),
          description: melodyDescription.trim() || 'Audio recording (no description)',
          matches,
          analysisSummary,
          totalMatches
        }
        const updatedHistory = [newItem, ...history].slice(0, 50)
        saveHistory(updatedHistory)
      } else {
        setError(result.error ?? result.response?.message ?? 'Failed to identify song. Please try again.')
      }
    } catch {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [melodyDescription, audioUrl, history, saveHistory])

  // Reset for new search
  const handleReset = useCallback(() => {
    setResults(null)
    setError(null)
    setAudioUrl(null)
    setMelodyDescription('')
    setRecordingDuration(0)
    setExpandedCards(new Set())
  }, [])

  // Load history item
  const loadHistoryItem = useCallback((item: HistoryItem) => {
    setResults({
      matches: Array.isArray(item.matches) ? item.matches : [],
      analysisSummary: item.analysisSummary ?? '',
      totalMatches: item.totalMatches ?? 0
    })
    setMelodyDescription(item.description ?? '')
    setActiveTab('home')
    setExpandedCards(new Set())
  }, [])

  // Delete history item
  const deleteHistoryItem = useCallback((id: string) => {
    const updated = history.filter((h) => h.id !== id)
    saveHistory(updated)
  }, [history, saveHistory])

  // Clear all history
  const clearHistory = useCallback(() => {
    saveHistory([])
  }, [saveHistory])

  // Toggle card expansion
  const toggleCard = useCallback((index: number) => {
    setExpandedCards((prev) => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }, [])

  // Format timestamp
  const formatTimestamp = useCallback((ts: string) => {
    try {
      const date = new Date(ts)
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return 'Unknown date'
    }
  }, [])

  // Effective data based on sample toggle
  const displayResults = showSampleData && !results ? SAMPLE_RESULTS : results
  const displayHistory = showSampleData && history.length === 0 ? SAMPLE_HISTORY : history

  const canIdentify = (melodyDescription.trim().length > 0 || !!audioUrl) && !isRecording

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <aside className={`flex flex-col border-r border-border bg-card transition-all duration-300 flex-shrink-0 ${sidebarOpen ? 'w-60' : 'w-16'}`}>
        {/* Sidebar Header */}
        <div className="flex items-center justify-between p-4 h-16 border-b border-border">
          {sidebarOpen && (
            <div className="flex items-center gap-2">
              <HiMusicalNote className="w-5 h-5 flex-shrink-0" style={{ color: 'hsl(262, 70%, 50%)' }} />
              <span className="font-bold text-foreground tracking-tight">SongMatch</span>
            </div>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
          >
            {sidebarOpen ? <HiChevronLeft className="w-4 h-4" /> : <HiChevronRight className="w-4 h-4" />}
          </button>
        </div>

        {/* Sidebar Navigation */}
        <nav className="flex-1 p-2 space-y-1">
          <button
            onClick={() => setActiveTab('home')}
            className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${activeTab === 'home' ? 'text-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
            style={activeTab === 'home' ? { backgroundColor: 'hsla(262, 70%, 50%, 0.15)' } : undefined}
          >
            <HiHome className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && <span>Home</span>}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${activeTab === 'history' ? 'text-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
            style={activeTab === 'history' ? { backgroundColor: 'hsla(262, 70%, 50%, 0.15)' } : undefined}
          >
            <HiClock className="w-5 h-5 flex-shrink-0" />
            {sidebarOpen && (
              <span className="flex items-center gap-2">
                History
                {displayHistory.length > 0 && (
                  <Badge variant="secondary" className="text-xs px-1.5 py-0 h-5">{displayHistory.length}</Badge>
                )}
              </span>
            )}
          </button>
        </nav>

        {/* Agent Status */}
        {sidebarOpen && (
          <div className="p-3 border-t border-border">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Agent</p>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeAgentId ? 'bg-green-400 animate-pulse' : 'bg-muted-foreground/40'}`} />
              <span className="text-xs text-muted-foreground truncate">Song Identification</span>
            </div>
            <p className="text-xs text-muted-foreground/60 mt-1 truncate font-mono">Perplexity sonar-pro</p>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Top Bar */}
        <header className="flex items-center justify-between px-6 h-16 border-b border-border bg-card/50 flex-shrink-0">
          <div className="flex items-center gap-3">
            <HiMusicalNote className="w-6 h-6 flex-shrink-0" style={{ color: 'hsl(262, 70%, 50%)' }} />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground">SongMatch</h1>
              <p className="text-xs text-muted-foreground">Hum & Identify</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">Sample Data</span>
            <Switch
              checked={showSampleData}
              onCheckedChange={setShowSampleData}
            />
          </div>
        </header>

        {/* Content Area */}
        <ScrollArea className="flex-1">
          <div className="max-w-3xl mx-auto w-full p-6 space-y-6">

            {activeTab === 'home' && (
              <>
                {/* Audio Recorder Card */}
                <Card className="border-border shadow-lg">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-xl tracking-tight flex items-center gap-2">
                      <HiMagnifyingGlass className="w-5 h-5 flex-shrink-0" style={{ color: 'hsl(262, 70%, 50%)' }} />
                      Identify a Song
                    </CardTitle>
                    <CardDescription>
                      Record yourself humming or singing, then describe the melody to help identify the song.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    {/* Microphone Button & Waveform */}
                    <div className="flex flex-col items-center gap-4">
                      <button
                        onClick={isRecording ? stopRecording : startRecording}
                        disabled={loading}
                        className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ${isRecording ? 'bg-red-500/20 hover:bg-red-500/30 shadow-lg shadow-red-500/20' : 'hover:shadow-xl'}`}
                        style={!isRecording ? { backgroundColor: 'hsla(262, 70%, 50%, 0.15)', boxShadow: '0 10px 15px -3px hsla(262, 70%, 50%, 0.2)' } : undefined}
                      >
                        {isRecording ? (
                          <HiStop className="w-8 h-8 text-red-400" />
                        ) : (
                          <HiMicrophone className="w-8 h-8" style={{ color: 'hsl(262, 70%, 60%)' }} />
                        )}
                        {isRecording && (
                          <span className="absolute inset-0 rounded-full border-2 border-red-400/40 animate-ping" />
                        )}
                      </button>
                      <div className="text-center">
                        {isRecording ? (
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-red-400">Recording...</p>
                            <p className="text-2xl font-mono font-bold text-foreground">{formatDuration(recordingDuration)}</p>
                          </div>
                        ) : audioUrl ? (
                          <p className="text-sm text-muted-foreground">Recording complete ({formatDuration(recordingDuration)})</p>
                        ) : (
                          <p className="text-sm text-muted-foreground">Tap the microphone to start recording</p>
                        )}
                      </div>
                    </div>

                    {/* Waveform Visualization */}
                    {isRecording && (
                      <WaveformCanvas analyserRef={analyserRef} isRecording={isRecording} />
                    )}

                    {/* Audio Playback */}
                    {audioUrl && !isRecording && (
                      <div className="rounded-lg bg-secondary/50 p-3">
                        <div className="flex items-center gap-2 mb-2">
                          <HiPlay className="w-4 h-4 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground uppercase tracking-wider">Playback Preview</span>
                        </div>
                        <audio controls src={audioUrl} className="w-full h-10" />
                      </div>
                    )}

                    <Separator />

                    {/* Text Description Input */}
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-foreground" htmlFor="melody-desc">
                        Describe your melody
                      </label>
                      <p className="text-xs text-muted-foreground">
                        Include any details: lyrics you remember, tempo (fast/slow), genre, mood, instruments, or how the melody goes.
                      </p>
                      <textarea
                        id="melody-desc"
                        value={melodyDescription}
                        onChange={(e) => setMelodyDescription(e.target.value)}
                        placeholder='e.g., "A slow piano ballad, the chorus goes something like da-da-daa-da, it has a dramatic buildup..."'
                        rows={3}
                        className="w-full rounded-lg border border-border bg-secondary/30 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring resize-none transition-all"
                        disabled={loading}
                      />
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-3">
                      <Button
                        onClick={handleIdentify}
                        disabled={!canIdentify || loading}
                        className="flex-1 h-11 font-semibold text-sm transition-all"
                        style={{ backgroundColor: 'hsl(262, 70%, 50%)', color: 'hsl(270, 20%, 98%)' }}
                      >
                        {loading ? (
                          <span className="flex items-center gap-2">
                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Identifying...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <HiMagnifyingGlass className="w-4 h-4" />
                            Identify Song
                          </span>
                        )}
                      </Button>
                      {(audioUrl || melodyDescription || results) && (
                        <Button
                          onClick={handleReset}
                          variant="outline"
                          className="h-11"
                          disabled={loading}
                        >
                          <HiArrowPath className="w-4 h-4 mr-1" />
                          Clear
                        </Button>
                      )}
                    </div>

                    {/* Error Display */}
                    {error && (
                      <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4">
                        <p className="text-sm text-red-400">{error}</p>
                        <button
                          onClick={() => setError(null)}
                          className="text-xs text-red-400/70 hover:text-red-400 mt-2 underline"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Loading State */}
                {loading && <LoadingSkeleton />}

                {/* Results */}
                {!loading && displayResults && (
                  <div className="space-y-4">
                    {/* Analysis Summary */}
                    {(displayResults.analysisSummary ?? '').length > 0 && (
                      <Card className="border-border shadow-md">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base tracking-tight">Analysis Summary</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-sm text-muted-foreground leading-relaxed">
                            {renderMarkdown(displayResults.analysisSummary ?? '')}
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <Badge variant="secondary" className="text-xs">
                              {displayResults.totalMatches ?? 0} {(displayResults.totalMatches ?? 0) === 1 ? 'match' : 'matches'} found
                            </Badge>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Match Cards */}
                    <div className="space-y-3">
                      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">
                        Song Matches
                      </h2>
                      {Array.isArray(displayResults?.matches) && displayResults.matches.length > 0 ? (
                        displayResults.matches.map((match, index) => (
                          <SongMatchCard
                            key={`${match?.song_title ?? 'unknown'}-${index}`}
                            match={match}
                            index={index}
                            expanded={expandedCards.has(index)}
                            onToggle={() => toggleCard(index)}
                          />
                        ))
                      ) : (
                        <Card className="border-border">
                          <CardContent className="p-6 text-center">
                            <p className="text-sm text-muted-foreground">No matches found. Try describing your melody differently.</p>
                          </CardContent>
                        </Card>
                      )}
                    </div>

                    {/* Try Again */}
                    <div className="flex justify-center pt-2 pb-4">
                      <Button
                        onClick={handleReset}
                        variant="outline"
                        className="gap-2"
                      >
                        <HiArrowPath className="w-4 h-4" />
                        Try Another Song
                      </Button>
                    </div>
                  </div>
                )}

                {/* Empty State */}
                {!loading && !displayResults && !isRecording && !audioUrl && (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-20 h-20 rounded-full flex items-center justify-center mb-6" style={{ backgroundColor: 'hsla(262, 70%, 50%, 0.1)' }}>
                      <HiMusicalNote className="w-10 h-10" style={{ color: 'hsl(262, 70%, 50%)' }} />
                    </div>
                    <h2 className="text-xl font-bold text-foreground tracking-tight mb-2">Hum or sing a tune</h2>
                    <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
                      Record yourself humming a melody and describe it. Our AI will analyze the pattern and find matching songs with confidence scores.
                    </p>
                    <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-lg">
                      <div className="flex flex-col items-center gap-2 p-4 rounded-lg bg-card border border-border">
                        <HiMicrophone className="w-6 h-6 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground text-center">Record your melody</span>
                      </div>
                      <div className="flex flex-col items-center gap-2 p-4 rounded-lg bg-card border border-border">
                        <HiMagnifyingGlass className="w-6 h-6 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground text-center">Describe the tune</span>
                      </div>
                      <div className="flex flex-col items-center gap-2 p-4 rounded-lg bg-card border border-border">
                        <HiMusicalNote className="w-6 h-6 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground text-center">Get matches</span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-foreground">Search History</h2>
                    <p className="text-sm text-muted-foreground mt-1">Your past song identification searches</p>
                  </div>
                  {displayHistory.length > 0 && (
                    <Button
                      onClick={clearHistory}
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs"
                    >
                      <HiTrash className="w-3.5 h-3.5" />
                      Clear All
                    </Button>
                  )}
                </div>

                {displayHistory.length > 0 ? (
                  <div className="space-y-3">
                    {displayHistory.map((item) => (
                      <Card
                        key={item.id}
                        className="border-border cursor-pointer transition-all duration-200 hover:shadow-md hover:shadow-purple-500/5"
                        onClick={() => loadHistoryItem(item)}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-muted-foreground mb-1">
                                {formatTimestamp(item.timestamp ?? '')}
                              </p>
                              <p className="text-sm text-foreground font-medium truncate">
                                {item.description ?? 'No description'}
                              </p>
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                <Badge variant="secondary" className="text-xs">
                                  {item.totalMatches ?? 0} {(item.totalMatches ?? 0) === 1 ? 'match' : 'matches'}
                                </Badge>
                                {Array.isArray(item.matches) && item.matches.length > 0 && (
                                  <span className="text-xs text-muted-foreground truncate">
                                    Top: {item.matches[0]?.song_title ?? 'Unknown'} - {item.matches[0]?.artist ?? 'Unknown'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                deleteHistoryItem(item.id)
                              }}
                              className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-red-400 flex-shrink-0"
                              aria-label="Delete history item"
                            >
                              <HiTrash className="w-4 h-4" />
                            </button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: 'hsla(262, 70%, 50%, 0.1)' }}>
                      <HiClock className="w-8 h-8" style={{ color: 'hsl(262, 70%, 50%)' }} />
                    </div>
                    <h3 className="text-lg font-semibold text-foreground tracking-tight mb-1">No searches yet</h3>
                    <p className="text-sm text-muted-foreground">Try humming a song to get started!</p>
                    <Button
                      onClick={() => setActiveTab('home')}
                      className="mt-4 gap-2"
                      variant="outline"
                    >
                      <HiHome className="w-4 h-4" />
                      Go to Home
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollArea>
      </main>
    </div>
  )
}
