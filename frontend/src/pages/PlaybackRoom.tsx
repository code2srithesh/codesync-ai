import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Pause, FastForward, RotateCcw, ArrowLeft, Terminal, Cpu, Clock, Loader2, Code, Paintbrush } from 'lucide-react';
import Editor from '@monaco-editor/react';
import api from '../services/api';

interface Point {
  x: number;
  y: number;
}

interface DrawPayload {
  id?: string;
  type?: string;
  color?: string;
  strokeWidth?: number;
  points?: Point[];
}

interface PlaybackEvent {
  id: string;
  user: string;
  eventType: string;
  payload: {
    content?: string;
    language?: string;
    version?: number;
  } & DrawPayload;
  timestampOffsetMs: number;
  recordedAt: string;
}

const PlaybackRoom: React.FC = () => {
  const { roomCode } = useParams<{ roomCode: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');
  const [events, setEvents] = useState<PlaybackEvent[]>([]);
  const [roomDetails, setRoomDetails] = useState({ name: 'Playback Session', creator: 'Unknown' });
  const [viewMode, setViewMode] = useState<'code' | 'whiteboard' | 'split'>('code');
  const [hasDrawEvents, setHasDrawEvents] = useState<boolean>(false);

  // Playback States
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentOffset, setCurrentOffset] = useState<number>(0);
  const [maxOffset, setMaxOffset] = useState<number>(0);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [activeCode, setActiveCode] = useState<string>('# No operations recorded yet.');
  const [activeLanguage, setActiveLanguage] = useState<string>('python');
  const [activeUser, setActiveUser] = useState<string>('System');
  const [activeShapes, setActiveShapes] = useState<DrawPayload[]>([]);

  const editorRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intervalRef = useRef<any>(null);

  // Fetch session history playbacks
  const loadPlaybackHistory = async () => {
    if (!roomCode) return;
    setLoading(true);
    setLoadError('');
    try {
      const [roomRes, res] = await Promise.all([
        api.get(`/rooms/${roomCode}`),
        api.get(`/rooms/${roomCode}/playback`),
      ]);
      setRoomDetails({ name: roomRes.data.name, creator: roomRes.data.creatorName });

      const rawEvents = res.data ?? [];

      // Parse payload and keep code edits, whiteboard draws, and clears
      const parsedEvents: PlaybackEvent[] = rawEvents
        .map((evt: any) => {
          let parsedPayload = {};
          try {
            parsedPayload = JSON.parse(evt.payload);
          } catch (e) {
            parsedPayload = { content: evt.payload };
          }
          return {
            ...evt,
            payload: parsedPayload,
          };
        })
        .filter((evt: PlaybackEvent) =>
          evt.eventType === 'CODE_EDIT' || evt.eventType === 'DRAW' || evt.eventType === 'CLEAR'
        );

      setEvents(parsedEvents);
      const anyDraw = parsedEvents.some(e => e.eventType === 'DRAW' || e.eventType === 'CLEAR');
      setHasDrawEvents(anyDraw);
      if (anyDraw) {
        setViewMode('split');
      }

      if (parsedEvents.length > 0) {
        const maxTime = Math.max(...parsedEvents.map(e => e.timestampOffsetMs));
        setMaxOffset(maxTime || 1000);
        
        // Setup initial workspace state
        const firstCodeEvent = parsedEvents.find(e => e.eventType === 'CODE_EDIT' && e.payload.content !== undefined);
        if (firstCodeEvent) {
          setActiveCode(firstCodeEvent.payload.content || '');
          setActiveLanguage(firstCodeEvent.payload.language || 'python');
          setActiveUser(firstCodeEvent.user);
        }
        setActiveShapes([]);
      } else {
        setMaxOffset(1000);
        setActiveShapes([]);
      }
    } catch (err: any) {
      setLoadError(err?.response?.data?.message || 'Could not load playback history for this room. Make sure the backend is running.');
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlaybackHistory();
    return () => stopLoop();
  }, [roomCode]);

  // Apply state matching current timestamp offset
  const applyTimelineState = (timeOffset: number) => {
    if (events.length === 0) return;
    
    // Find the latest code edit event that happened at or before this timeOffset
    const pastCodeEvents = events.filter(
      e => e.timestampOffsetMs <= timeOffset && e.eventType === 'CODE_EDIT' && e.payload.content !== undefined
    );
    
    if (pastCodeEvents.length > 0) {
      const latest = pastCodeEvents[pastCodeEvents.length - 1];
      setActiveCode(latest.payload.content || '');
      setActiveLanguage(latest.payload.language || 'python');
      setActiveUser(latest.user);
    }

    // Reconstruct whiteboard canvas state up to timeOffset
    const shapes: DrawPayload[] = [];
    for (const evt of events) {
      if (evt.timestampOffsetMs > timeOffset) break;
      if (evt.eventType === 'CLEAR') {
        shapes.length = 0;
      } else if (evt.eventType === 'DRAW') {
        shapes.push(evt.payload);
      }
    }
    setActiveShapes(shapes);
  };

  // Render active whiteboard shapes onto the replay canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const width = canvas.parentElement?.clientWidth || 600;
    const height = canvas.parentElement?.clientHeight || 400;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineCap = 'round';
    context.lineJoin = 'round';

    for (const elem of activeShapes) {
      const pts = Array.isArray(elem.points) ? elem.points : [];
      if (pts.length < 2) continue;
      context.strokeStyle = elem.color || '#a855f7';
      context.lineWidth = elem.strokeWidth || 3;
      context.beginPath();

      if (elem.type === 'rect') {
        const start = pts[0];
        const end = pts[pts.length - 1];
        context.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
      } else if (elem.type === 'circle') {
        const start = pts[0];
        const end = pts[pts.length - 1];
        const radius = Math.sqrt(Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2));
        context.arc(start.x, start.y, radius, 0, 2 * Math.PI);
        context.stroke();
      } else {
        context.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          context.lineTo(pts[i].x, pts[i].y);
        }
        context.stroke();
      }
    }
  }, [activeShapes, viewMode]);

  const startLoop = () => {
    if (intervalRef.current) return;
    setIsPlaying(true);
    const stepMs = 100; // interval granularity

    intervalRef.current = setInterval(() => {
      setCurrentOffset(prev => {
        const next = prev + stepMs * speedMultiplier;
        if (next >= maxOffset) {
          stopLoop();
          return maxOffset;
        }
        applyTimelineState(next);
        return next;
      });
    }, stepMs);
  };

  const stopLoop = () => {
    setIsPlaying(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const togglePlayback = () => {
    if (isPlaying) {
      stopLoop();
    } else {
      if (currentOffset >= maxOffset) {
        // Reset slider to beginning if reached end
        setCurrentOffset(0);
        applyTimelineState(0);
      }
      startLoop();
    }
  };

  const handleScrubChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Number(e.target.value);
    setCurrentOffset(value);
    applyTimelineState(value);
  };

  const handleReset = () => {
    stopLoop();
    setCurrentOffset(0);
    applyTimelineState(0);
  };

  const changeSpeed = () => {
    const speeds = [1, 2, 4, 8];
    const currentIndex = speeds.indexOf(speedMultiplier);
    const nextSpeed = speeds[(currentIndex + 1) % speeds.length];
    setSpeedMultiplier(nextSpeed);

    // If currently running, restart timer to capture updated speed multiplier
    if (isPlaying) {
      stopLoop();
      setIsPlaying(true);
      const stepMs = 100;
      intervalRef.current = setInterval(() => {
        setCurrentOffset(prev => {
          const next = prev + stepMs * nextSpeed;
          if (next >= maxOffset) {
            stopLoop();
            return maxOffset;
          }
          applyTimelineState(next);
          return next;
        });
      }, stepMs);
    }
  };

  // Convert time durations to human readable formats
  const formatDuration = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSecs / 60);
    const seconds = totalSecs % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center h-screen bg-dark-900">
        <Loader2 className="w-12 h-12 text-brand-purple animate-spin" />
        <span className="text-zinc-500 font-mono text-sm mt-4">Parsing Audit Scrub logs...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex-1 flex items-center justify-center h-screen bg-dark-900 p-6">
        <div className="w-full max-w-md p-8 glass-card border border-red-500/20 space-y-4 text-center">
          <h3 className="text-xl font-mono font-black text-white">Playback Unavailable</h3>
          <p className="text-sm text-zinc-400 font-sans">{loadError}</p>
          <div className="flex gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="px-5 py-2.5 rounded-xl border border-white/10 text-zinc-300 hover:text-white text-sm"
            >
              Back to Dashboard
            </button>
            <button
              type="button"
              onClick={loadPlaybackHistory}
              className="bg-brand-purple hover:bg-brand-purple/90 text-white font-bold px-5 py-2.5 rounded-xl text-sm"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-dark-900 relative">
      {/* Background neon blurs */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-brand-purple/5 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-brand-magenta/5 rounded-full blur-[140px] pointer-events-none" />

      {/* Header navigations */}
      <header className="glass-panel border-b border-white/5 py-4 px-6 flex justify-between items-center z-40">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/dashboard')}
            className="p-2.5 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 text-zinc-400 hover:text-white transition-all active:scale-95"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-brand-magenta/25 text-brand-magenta border border-brand-magenta/30 tracking-wider">TIME-TRAVEL AUDIT</span>
              <h3 className="font-mono text-base font-black text-white">{roomDetails.name}</h3>
            </div>
            <span className="text-xs text-zinc-400 font-sans">Created by {roomDetails.creator} | Room Code: <span className="font-mono text-brand-purple">{roomCode}</span></span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {hasDrawEvents && (
            <div className="flex bg-white/5 p-1 rounded-xl border border-white/5 text-xs font-mono">
              <button
                onClick={() => setViewMode('code')}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all ${viewMode === 'code' ? 'bg-brand-purple text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                <Code className="w-3.5 h-3.5" /> Code
              </button>
              <button
                onClick={() => setViewMode('split')}
                className={`px-2.5 py-1 rounded-lg transition-all ${viewMode === 'split' ? 'bg-brand-purple text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Split
              </button>
              <button
                onClick={() => setViewMode('whiteboard')}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition-all ${viewMode === 'whiteboard' ? 'bg-brand-purple text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                <Paintbrush className="w-3.5 h-3.5" /> Board
              </button>
            </div>
          )}
          <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/5 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-brand-purple" />
            <span className="text-zinc-300 font-bold">{formatDuration(currentOffset)}</span>
            <span className="text-zinc-500">/</span>
            <span className="text-zinc-500">{formatDuration(maxOffset)}</span>
          </div>
        </div>
      </header>

      {/* Replay workspace body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left editor & whiteboard replay container */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          <div className="flex-1 flex relative min-h-0 bg-dark-900">
            {(viewMode === 'code' || viewMode === 'split') && (
              <div className="flex-1 relative min-h-0 border-r border-white/5">
                <Editor
                  height="100%"
                  language={activeLanguage}
                  theme="vs-dark"
                  value={activeCode}
                  onMount={(editor) => { editorRef.current = editor; }}
                  options={{
                    fontSize: 14,
                    readOnly: true,
                    minimap: { enabled: false },
                    scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
                    lineNumbersMinChars: 3,
                    padding: { top: 12 },
                    fontFamily: "Outfit, Fira Code, Courier New"
                  }}
                />
              </div>
            )}
            {(viewMode === 'whiteboard' || viewMode === 'split') && (
              <div className="flex-1 relative min-h-0 bg-dark-900 overflow-hidden">
                <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] font-mono text-zinc-400">
                  Whiteboard Replay ({activeShapes.length} shapes)
                </div>
                <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
              </div>
            )}
          </div>

          {/* Timeline media controllers footer */}
          <div className="glass-panel border-t border-white/5 p-6 flex flex-col gap-4 z-40 bg-dark-950/80 backdrop-blur-xl">
            {/* Seeking slider bar */}
            <div className="flex items-center gap-4 w-full">
              <span className="text-xs font-mono text-zinc-500">{formatDuration(currentOffset)}</span>
              <input 
                type="range"
                min="0"
                max={maxOffset}
                value={currentOffset}
                onChange={handleScrubChange}
                className="flex-1 h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-brand-magenta border border-white/5 focus:outline-none"
              />
              <span className="text-xs font-mono text-zinc-500">{formatDuration(maxOffset)}</span>
            </div>

            {/* Mechanics switches buttons */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button 
                  onClick={handleReset}
                  className="p-3 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 text-zinc-400 hover:text-white transition-all active:scale-95"
                  title="Rewind to start"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button 
                  onClick={togglePlayback}
                  className={`p-4.5 rounded-2xl transition-all active:scale-95 shadow-lg ${
                    isPlaying 
                      ? 'bg-brand-purple hover:bg-brand-purple/90 text-white shadow-brand-purple/15' 
                      : 'bg-brand-magenta hover:bg-brand-magenta/90 text-white shadow-brand-magenta/15'
                  }`}
                  title={isPlaying ? 'Pause Replay' : 'Play Replay'}
                >
                  {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white ml-0.5" />}
                </button>

                <button 
                  onClick={changeSpeed}
                  className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/5 hover:border-white/10 text-xs font-mono font-bold text-zinc-300 hover:text-white flex items-center gap-1.5 transition-all"
                  title="Cycle speeds"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  {speedMultiplier}x Speed
                </button>
              </div>

              {/* Operations indicator details */}
              <div className="flex items-center gap-4 text-xs font-mono">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                  <Terminal className="w-3.5 h-3.5 text-brand-blue" />
                  <span className="text-zinc-500">Active Typer:</span>
                  <span className="text-brand-blue font-bold">{activeUser}</span>
                </div>

                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                  <Cpu className="w-3.5 h-3.5 text-brand-emerald" />
                  <span className="text-zinc-500">Event records count:</span>
                  <span className="text-brand-emerald font-bold">{events.length} logs</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlaybackRoom;
