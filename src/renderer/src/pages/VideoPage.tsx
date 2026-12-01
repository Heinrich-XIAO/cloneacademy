import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Link } from "react-router-dom";
import { getRoute, openOnKhan, reportVideoProgress, type Lesson, type RoutedContent, type Video } from "@/api/khan";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { KindIcon } from "@/components/KindIcon";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { learnLink, pathCrumbs, segmentsOf } from "@/routes";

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

function VideoView({ path, video, lesson }: ViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [nowMs, setNowMs] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Watch tracking. Only time that advances while the video is playing counts, so seeks and pauses add nothing.
  const lastTime = useRef(0);
  const pendingSeconds = useRef(0);
  const completedReported = useRef(false);

  const { contentId, duration } = video;
  const lessonId = lesson?.id;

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
  }, [activeIndex]);

  const seekTo = (ms: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = ms / 1000;
    void el.play().catch(() => undefined);
  };

  const items = lesson?.curatedChildren ?? [];
  const current = items.findIndex((item) => learnLink(item.canonicalUrl) === learnLink(path));
  const prev = current > 0 ? items[current - 1] : undefined;
  const next = current >= 0 && current < items.length - 1 ? items[current + 1] : undefined;
  const lessonPath = segmentsOf(path).slice(0, -2).join("/");

  const crumbs = [
    ...pathCrumbs(segmentsOf(path).slice(0, 2)),
    ...(lesson ? [{ label: lesson.translatedTitle, to: learnLink(lessonPath) }] : []),
    { label: video.translatedTitle },
  ];

  return (
    <>
      <Breadcrumbs items={crumbs} />

      <div className="video-layout">
        <div className="video-main">
          <div className="video-frame">
            {source ? (
              <video
                ref={videoRef}
                className="video-player"
                src={source}
                poster={video.imageUrl || undefined}
                controls
                preload="metadata"
                onTimeUpdate={onTimeUpdate}
                onPause={() => flush.current()}
                onEnded={() => flush.current()}
              />
            ) : (
              <div className="video-unavailable">
                <p>This video has no playable file yet.</p>
                <button className="btn" type="button" onClick={() => void openOnKhan(`/${path}`)}>
                  Open on Khan Academy
                </button>
              </div>
            )}
          </div>

          <h1>{video.translatedTitle}</h1>
          {video.authorNames.length > 0 && <p className="muted small">{video.authorNames.join(", ")}</p>}
          {video.translatedDescription && <p className="prose">{video.translatedDescription}</p>}

          {subtitles.length > 0 && (
            <section className="card transcript-card">
              <h2>Transcript</h2>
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
            </section>
          )}
        </div>

        {lesson && items.length > 0 && (
          <aside className="video-aside">
            <section className="card lesson-nav">
              <h2>{lesson.translatedTitle}</h2>
              <ol>
                {items.map((item, i) => (
                  <li key={item.id}>
                    <Link
                      to={learnLink(item.canonicalUrl)}
                      className="lesson-nav-item"
                      aria-current={i === current ? "page" : undefined}
                    >
                      <KindIcon contentKind={item.contentKind} />
                      <span>{item.translatedTitle}</span>
                    </Link>
                  </li>
                ))}
              </ol>
              {(prev || next) && (
                <div className="prev-next">
                  {prev ? (
                    <Link className="btn btn-ghost btn-sm" to={learnLink(prev.canonicalUrl)} title={prev.translatedTitle}>
                      ← {prev.translatedTitle}
                    </Link>
                  ) : (
                    <span />
                  )}
                  {next && (
                    <Link className="btn btn-ghost btn-sm" to={learnLink(next.canonicalUrl)} title={next.translatedTitle}>
                      {next.translatedTitle} →
                    </Link>
                  )}
                </div>
              )}
            </section>
          </aside>
        )}
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
