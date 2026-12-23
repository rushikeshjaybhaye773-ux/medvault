import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  Download,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { ContentItem } from '@/types';
import { formatBytes, formatDate, formatDuration } from '@/utils/format';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VideoPlayerPage() {
  const { id } = useParams();
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [bookmarked, setBookmarked] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['video-detail', id],
    queryFn: async () => (await api.get(`/content/${id}`)).data,
  });

  const content: ContentItem | undefined = data?.content;
  const capabilities = data?.capabilities || {};
  const subjectId =
    typeof content?.subjectId === 'object' ? content.subjectId._id : content?.subjectId;

  const { data: relatedData } = useQuery({
    queryKey: ['related-videos', subjectId],
    enabled: Boolean(subjectId),
    queryFn: async () =>
      (await api.get('/content', { params: { mediaType: 'video', subjectId, limit: '10' } })).data,
  });

  const fetchSignedUrl = useCallback(
    async (renew = false) => {
      if (!id) return;
      try {
        const res = await api.get(`/content/${id}/playback-url`, {
          params: renew ? { renew: 'true' } : undefined,
        });
        setPlaybackUrl(res.data.url);
        setWatermark(res.data.watermark);
      } catch (err: any) {
        toast.error(err?.response?.data?.error || 'Unable to load video stream.');
      }
    },
    [id]
  );

  useEffect(() => {
    fetchSignedUrl(false);
    const interval = setInterval(() => fetchSignedUrl(true), 4 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchSignedUrl]);

  useEffect(() => {
    if (data?.capabilities?.isBookmarked !== undefined) {
      setBookmarked(data.capabilities.isBookmarked);
    }
  }, [data]);

  // Resume from last watched position
  useEffect(() => {
    const vid = videoRef.current;
    const savedPos = data?.watchProgress?.positionSeconds;
    if (vid && savedPos && savedPos > 5 && !data?.watchProgress?.completed) {
      const onLoaded = () => {
        if (savedPos < vid.duration - 5) {
          vid.currentTime = savedPos;
        }
      };
      vid.addEventListener('loadedmetadata', onLoaded, { once: true });
      return () => vid.removeEventListener('loadedmetadata', onLoaded);
    }
  }, [data, playbackUrl]);

  // Save watch progress every 10s
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => {
      const vid = videoRef.current;
      if (vid && !vid.paused && vid.duration > 0) {
        api
          .post(`/content/${id}/watch-progress`, {
            positionSeconds: Math.floor(vid.currentTime),
            durationSeconds: Math.floor(vid.duration),
          })
          .catch(() => {});
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [id]);

  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play();
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  }, []);

  const seekBy = useCallback((delta: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = Math.max(0, Math.min(vid.duration || 0, vid.currentTime + delta));
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      containerRef.current.requestFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        seekBy(10);
      } else if (e.code === 'ArrowLeft') {
        seekBy(-10);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        if (videoRef.current) {
          videoRef.current.muted = !videoRef.current.muted;
          setMuted(videoRef.current.muted);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekBy, toggleFullscreen]);

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (videoRef.current) videoRef.current.playbackRate = nextSpeed;
  };

  const handlePiP = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (videoRef.current && document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      toast.error('Picture-in-Picture is not supported in this browser.');
    }
  };

  const handleDownload = async () => {
    try {
      const res = await api.get(`/content/${id}/download-url`);
      const a = document.createElement('a');
      a.href = res.data.url;
      a.download = res.data.fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Download failed.');
    }
  };

  const handleBookmark = async () => {
    const res = await api.post(`/content/${id}/bookmark`);
    setBookmarked(res.data.bookmarked);
    toast.success(res.data.bookmarked ? 'Bookmarked' : 'Removed from bookmarks');
  };

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">Loading video...</div>;
  if (!content) return <div className="p-8 text-sm text-destructive">Video not found.</div>;

  const relatedVideos: ContentItem[] = (relatedData?.items || []).filter(
    (v: ContentItem) => v._id !== content._id
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {!content.isCompatiblePlayback && content.conversionNote && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{content.conversionNote}</span>
          </div>
        )}

        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-2xl bg-black shadow-lg select-none"
        >
          {playbackUrl ? (
            <video
              ref={videoRef}
              src={playbackUrl}
              className="aspect-video w-full"
              onClick={togglePlay}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                api
                  .post(`/content/${id}/watch-progress`, {
                    positionSeconds: Math.floor(duration),
                    durationSeconds: Math.floor(duration),
                    completed: true,
                  })
                  .catch(() => {});
              }}
            />
          ) : (
            <div className="flex aspect-video items-center justify-center text-sm text-slate-400">
              Loading secure video stream...
            </div>
          )}

          {watermark && (
            <div className="pointer-events-none absolute right-4 top-4 rounded bg-black/40 px-2.5 py-1 text-xs font-medium text-white/70">
              @{watermark}
            </div>
          )}

          {/* Custom Control Bar */}
          <div className="bg-gradient-to-t from-black/90 via-black/70 to-transparent px-4 pb-3 pt-6 text-white">
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => {
                const val = Number(e.target.value);
                setCurrentTime(val);
                if (videoRef.current) videoRef.current.currentTime = val;
              }}
              className="mb-2 h-1.5 w-full cursor-pointer accent-blue-500"
              aria-label="Seek video"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <button onClick={togglePlay} className="rounded p-1.5 hover:bg-white/15" aria-label="Play/Pause">
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button onClick={() => seekBy(-10)} className="rounded p-1.5 hover:bg-white/15" title="-10s">
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button onClick={() => seekBy(10)} className="rounded p-1.5 hover:bg-white/15" title="+10s">
                  <RotateCw className="h-4 w-4" />
                </button>

                <button
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.muted = !muted;
                      setMuted(!muted);
                    }
                  }}
                  className="rounded p-1.5 hover:bg-white/15"
                  aria-label="Mute"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    if (videoRef.current) {
                      videoRef.current.volume = v;
                      videoRef.current.muted = v === 0;
                    }
                    setMuted(v === 0);
                  }}
                  className="hidden w-16 sm:block accent-blue-500"
                  aria-label="Volume"
                />

                <span className="ml-1 tabular-nums text-slate-300">
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={speed}
                  onChange={(e) => handleSpeedChange(Number(e.target.value))}
                  className="rounded bg-white/10 px-2 py-1 text-xs text-white outline-none"
                  aria-label="Playback speed"
                >
                  {SPEEDS.map((s) => (
                    <option key={s} value={s} className="text-black">
                      {s}x
                    </option>
                  ))}
                </select>
                <button onClick={handlePiP} className="rounded p-1.5 hover:bg-white/15" title="Picture-in-Picture">
                  <PictureInPicture2 className="h-4 w-4" />
                </button>
                <button onClick={toggleFullscreen} className="rounded p-1.5 hover:bg-white/15" title="Fullscreen">
                  <Maximize className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Metadata */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-xl font-bold">{content.title}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">
                  {typeof content.subjectId === 'object' ? content.subjectId.name : 'Subject'}
                </Badge>
                <span>Uploaded by @{content.uploaderUsername}</span>
                <span>•</span>
                <span>{formatDate(content.createdAt)}</span>
                <span>•</span>
                <span>{formatBytes(content.fileSizeBytes)}</span>
                <span>•</span>
                <span>{content.viewCount} views</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleBookmark}>
                <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-primary text-primary' : ''}`} />
                {bookmarked ? 'Saved' : 'Bookmark'}
              </Button>
              {capabilities.canDownload && (
                <Button size="sm" onClick={handleDownload}>
                  <Download className="h-4 w-4" />
                  Download
                </Button>
              )}
            </div>
          </div>

          {content.description && (
            <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
              {content.description}
            </p>
          )}
        </Card>
      </div>

      {/* Related Playlist */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold">Subject Playlist</h2>
        <div className="space-y-2.5">
          {relatedVideos.length === 0 ? (
            <Card className="p-5 text-sm text-muted-foreground">No other videos in this subject.</Card>
          ) : (
            relatedVideos.map((vid) => (
              <Link key={vid._id} to={`/videos/${vid._id}`}>
                <Card className="flex items-center gap-3 p-3 transition-colors hover:border-primary/40 hover:bg-accent/40">
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Play className="h-5 w-5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{vid.title}</p>
                    <p className="text-xs text-muted-foreground">
                      @{vid.uploaderUsername} • {formatBytes(vid.fileSizeBytes)}
                    </p>
                  </div>
                </Card>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
