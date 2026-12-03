import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import {
  getLastSecond,
  getRoute,
  openOnKhan,
  reportVideoProgress,
  type Lesson,
  type RoutedContent,
  type Video,
} from "@/api/khan";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { kindInfo } from "@/components/KindIcon";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { ContentLayout, ContentTitle, UpNextLink } from "@/pages/content/ContentLayout";
import { nextItemAfter, useLessonContext } from "@/pages/content/lessonContext";
import { learnLink } from "@/routes";

const REPORT_INTERVAL_MS = 15_000;
const TOAST_MS = 4_000;

export default function VideoPage({ path }: { path: string }) {
  const route = useAsync(() => getRoute(path), [path]);

  if (route.loading) return <Loading label="Loading video…" />;
  if (route.error) return <ErrorState error={route.error} onRetry={route.reload} />;
  const content = route.data?.content;
  if (!isVideo(content)) {
    return <EmptyState title="Video not found" body="Check the link or browse all subjects from Home." />;
  }

  return <VideoView key={path} path={path} video={content} lesson={route.data?.lesson ?? null} />;
}

function isVideo(content: RoutedContent | null | undefined): content is Video {
  return content?.__typename === "Video";
}

/** The MP4 Khan serves for this video: the full version, or the low-bitrate one if that's all there is. */
function playableUrl(video: Video): string | null {
  try {
    const urls = JSON.parse(video.downloadUrls) as Record<string, string | undefined>;
    return urls.mp4 ?? urls["mp4-low"] ?? null;
  } catch {
    return null;
  }
}

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

type ViewProps = { path: string; video: Video; lesson: Lesson | null };
type Tab = "about" | "transcript";

function VideoView({ path, video, lesson }: ViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [nowMs, setNowMs] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("about");
  // Before the first play the poster shows with a large play button and no native controls, as on Khan.
  const [started, setStarted] = useState(false);
  const ctx = useLessonContext(path, lesson);

  // Watch tracking. Only time that advances while the video is playing counts, so seeks and pauses add nothing.
  const lastTime = useRef(0);
  const pendingSeconds = useRef(0);
  const completedReported = useRef(false);

  const { contentId, duration } = video;
  const lessonId = lesson?.id;

  // Resume where the learner stopped: fetch the saved second, then seek once on the first play.
  const readableId = path.slice(path.lastIndexOf("/") + 1);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const resumed = useRef(false);
  useEffect(() => {
    let alive = true;
    getLastSecond(readableId)
      .then((s) => {
        if (alive) setResumeAt(s);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [readableId]);
  useEffect(() => {
    const el = videoRef.current;
    if (!started || resumed.current || !el || resumeAt === null) return;
    resumed.current = true;
    if (resumeAt > 0 && resumeAt < duration - 5) {
      el.currentTime = resumeAt;
      lastTime.current = resumeAt;
    }
  }, [started, resumeAt, duration]);

  // Reads only refs and props, never the element, so it still works from the unmount cleanup below.
  const flush = useRef(() => {});
  flush.current = () => {
    const secondsWatched = pendingSeconds.current;
    if (secondsWatched <= 0) return;
    pendingSeconds.current = 0;
    reportVideoProgress({
      contentId,
      lessonId,
      secondsWatched,
      lastSecondWatched: lastTime.current,
      durationSeconds: duration,
    })
      .then((result) => {
        if (result.completed && !completedReported.current) {
          completedReported.current = true;
          setToast(result.points > 0 ? `Completed ✓  +${result.points} points` : "Completed ✓");
        }
      })
      .catch(() => {
        // Guests and offline sessions can't record progress. Playback should keep working regardless.
      });
  };

  useEffect(() => {
    const id = window.setInterval(() => flush.current(), REPORT_INTERVAL_MS);
    return () => {
      window.clearInterval(id);
      flush.current();
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  const onTimeUpdate = (e: SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    const t = el.currentTime;
    const delta = t - lastTime.current;
    // Larger jumps are seeks; they are not watched time.
    if (!el.paused && delta > 0 && delta < 2) pendingSeconds.current += delta;
    lastTime.current = t;
    setNowMs(Math.round(t * 1000));
  };

  const source = playableUrl(video);
  const subtitles = video.subtitles ?? [];
  const activeIndex = subtitles.findLastIndex((line) => line.startTime <= nowMs);

  useEffect(() => {
    const container = transcriptRef.current;
    const line = container?.querySelector<HTMLElement>(".transcript-line.active");
    if (!container || !line) return;
    container.scrollTo({ top: line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2, behavior: "smooth" });
  }, [activeIndex, tab]);

  const startPlayback = () => {
    setStarted(true);
    void videoRef.current?.play().catch(() => undefined);
  };

  const seekTo = (ms: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = ms / 1000;
    void el.play().catch(() => undefined);
  };

  const next = lesson ? nextItemAfter(path, lesson, ctx) : null;

  return (
    <ContentLayout
      path={path}
      lesson={lesson}
      ctx={ctx}
      bar={
        next && (
          <div className="cl-bar-end">
            <UpNextLink kindLabel={kindInfo(next.contentKind).label} to={learnLink(next.canonicalUrl)} />
          </div>
        )
      }
    >
      <ContentTitle path={path} title={video.translatedTitle} />

      <div className="cl-page">
        <div className="video-frame">
          {source ? (
            <>
              <video
                ref={videoRef}
                className="video-player"
                src={source}
                poster={video.imageUrl || undefined}
                controls={started}
                playsInline
                preload="metadata"
                onPlay={() => setStarted(true)}
                onTimeUpdate={onTimeUpdate}
                onPause={() => flush.current()}
                onEnded={() => flush.current()}
              />
              {!started && (
                <button className="video-start" type="button" onClick={startPlayback} aria-label={`Play ${video.translatedTitle}`}>
                  <svg viewBox="0 0 40 44" width="40" height="44" aria-hidden="true">
                    <path d="M0 0L40 22L0 44z" fill="#ffffff" />
                  </svg>
                </button>
              )}
            </>
          ) : (
            <div className="video-unavailable">
              <p>This video has no playable file yet.</p>
              <button className="btn" type="button" onClick={() => void openOnKhan(`/${path}`)}>
                Open on Khan Academy
              </button>
            </div>
          )}
        </div>

        <div className="content-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            id="tab-about"
            aria-selected={tab === "about"}
            aria-controls="panel-about"
            className="content-tab"
            onClick={() => setTab("about")}
          >
            About
          </button>
          <button
            type="button"
            role="tab"
            id="tab-transcript"
            aria-selected={tab === "transcript"}
            aria-controls="panel-transcript"
            className="content-tab"
            onClick={() => setTab("transcript")}
          >
            Transcript
          </button>
        </div>

        {tab === "about" && (
          <div className="content-panel" role="tabpanel" id="panel-about" aria-labelledby="tab-about">
            {video.authorNames.length > 0 && <p>{video.authorNames.join(", ")}</p>}
            {video.translatedDescription ? <p>{video.translatedDescription}</p> : <p>No description.</p>}
          </div>
        )}

        {tab === "transcript" && (
          <div className="content-panel" role="tabpanel" id="panel-transcript" aria-labelledby="tab-transcript">
            {subtitles.length > 0 ? (
              <div className="transcript" ref={transcriptRef}>
                {subtitles.map((line, i) => (
                  <button
                    key={`${line.startTime}-${i}`}
                    type="button"
                    className={`transcript-line${i === activeIndex ? " active" : ""}`}
                    onClick={() => seekTo(line.startTime)}
                  >
                    <span className="transcript-time">{formatTime(line.startTime)}</span>
                    <span>{line.text}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p>Transcript unavailable</p>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </ContentLayout>
  );
}
