import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { Captions, Check, Maximize, Minimize, Pause, Play } from "lucide-react";
import clsx from "clsx";

export type VideoPlayerLabels = {
  play: string;
  pause: string;
  progress: string;
  subtitles: string;
  speed: string;
  fullscreen: string;
  exitFullscreen: string;
};

export type VideoPlayerProps = {
  src: string;
  poster?: string;
  subtitlesSrc?: string;
  subtitlesLanguage?: string;
  labels?: Partial<VideoPlayerLabels>;
  speeds?: number[];
  locale?: string;
  crossOrigin?: "anonymous" | "use-credentials";
  onError?: () => void;
  className?: string;
};

type AppleVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

const DEFAULT_LABELS: VideoPlayerLabels = {
  play: "Reproducir",
  pause: "Pausar",
  progress: "Avance",
  subtitles: "Subtítulos",
  speed: "Velocidad",
  fullscreen: "Pantalla completa",
  exitFullscreen: "Salir de pantalla completa",
};

const DEFAULT_SPEEDS = [0.5, 1, 1.5, 2];
const CUE_MARKUP = /<[^>]*>/g;

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

function clockOf(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = twoDigits(whole % 60);
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${rest}` : `${minutes}:${rest}`;
}

function cueTextOf(track: TextTrack): string {
  return Array.from(track.activeCues ?? [])
    .map((cue) => ("text" in cue ? String(cue.text) : ""))
    .join("\n")
    .replace(CUE_MARKUP, "");
}

type ControlButtonProps = {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
};

const ControlButton = ({ ref, label, onClick, pressed, children }: ControlButtonProps) => (
  <button
    ref={ref}
    type="button"
    aria-label={label}
    aria-pressed={pressed}
    onClick={onClick}
    className="group grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg focus:outline-none max-sm:size-11"
  >
    <span
      className={clsx(
        "grid size-8 place-items-center rounded-lg text-white transition-colors group-hover:bg-white/18 group-focus-visible:ring-2 group-focus-visible:ring-white max-sm:size-7",
        pressed && "bg-white/18",
      )}
    >
      {children}
    </span>
  </button>
);

export const VideoPlayer = ({
  src,
  poster,
  subtitlesSrc,
  subtitlesLanguage = "es",
  labels,
  speeds = DEFAULT_SPEEDS,
  locale = "es-CO",
  crossOrigin = "anonymous",
  onError,
  className,
}: VideoPlayerProps) => {
  const text = { ...DEFAULT_LABELS, ...labels };
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLTrackElement>(null);
  const speedRef = useRef<HTMLDivElement>(null);
  const speedButtonRef = useRef<HTMLButtonElement>(null);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [captions, setCaptions] = useState(true);
  const [cue, setCue] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);

  const speedText = (speed: number) => `${new Intl.NumberFormat(locale).format(speed)}×`;

  useEffect(() => {
    const track = trackRef.current?.track;
    if (!track) return;
    let mode: TextTrackMode = "disabled";
    if (captions) mode = nativeFullscreen ? "showing" : "hidden";
    track.mode = mode;
    const update = () => setCue(captions ? cueTextOf(track) : "");
    update();
    track.addEventListener("cuechange", update);
    return () => track.removeEventListener("cuechange", update);
  }, [captions, nativeFullscreen, subtitlesSrc]);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    const video = videoRef.current as HTMLVideoElement;
    const begin = () => setNativeFullscreen(true);
    const end = () => setNativeFullscreen(false);
    video.addEventListener("webkitbeginfullscreen", begin);
    video.addEventListener("webkitendfullscreen", end);
    return () => {
      video.removeEventListener("webkitbeginfullscreen", begin);
      video.removeEventListener("webkitendfullscreen", end);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const options = optionRefs.current.filter((option): option is HTMLButtonElement => option !== null);
    (options.find((option) => option.getAttribute("aria-checked") === "true") ?? options[0])?.focus();
    const handlePointer = (event: MouseEvent) => {
      if (!speedRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointer);
    return () => document.removeEventListener("mousedown", handlePointer);
  }, [menuOpen]);

  const togglePlay = () => {
    const video = videoRef.current as HTMLVideoElement;
    if (video.paused) {
      video.play().catch(() => undefined);
      return;
    }
    video.pause();
  };

  const playFromCenter = () => {
    togglePlay();
    playButtonRef.current?.focus();
  };

  const seek = (value: string) => {
    const video = videoRef.current as HTMLVideoElement;
    video.currentTime = Number(value);
    setCurrent(Number(value));
  };

  const closeMenu = () => {
    setMenuOpen(false);
    speedButtonRef.current?.focus();
  };

  const chooseSpeed = (speed: number) => {
    const video = videoRef.current as HTMLVideoElement;
    video.defaultPlaybackRate = speed;
    video.playbackRate = speed;
    setRate(speed);
    closeMenu();
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
      return;
    }
    const frame = frameRef.current as HTMLDivElement;
    if (typeof frame.requestFullscreen === "function") {
      frame.requestFullscreen().catch(() => undefined);
      return;
    }
    (videoRef.current as AppleVideo).webkitEnterFullscreen?.();
  };

  const handleMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const options = optionRefs.current.filter((option): option is HTMLButtonElement => option !== null);
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % options.length,
      ArrowUp: (index - 1 + options.length) % options.length,
      Home: 0,
      End: options.length - 1,
    };
    if (event.key === "Escape") {
      event.stopPropagation();
      closeMenu();
      return;
    }
    if (event.key === "Tab") {
      setMenuOpen(false);
      return;
    }
    if (!(event.key in moves)) return;
    event.preventDefault();
    options[moves[event.key]].focus();
  };

  const percent = duration > 0 ? Math.min((current / duration) * 100, 100) : 0;
  const clock = `${clockOf(current)} / ${clockOf(duration)}`;
  const iconSize = "max-sm:size-4";

  return (
    <div
      ref={frameRef}
      className={clsx(
        "relative grid w-full grid-cols-1 grid-rows-1 overflow-hidden bg-black text-white",
        fullscreen ? "h-full" : "aspect-video rounded-xl border border-gray-200 dark:border-slate-700",
        className,
      )}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        crossOrigin={crossOrigin}
        preload="metadata"
        playsInline
        onPlay={() => {
          setPlaying(true);
          setStarted(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setStarted(false)}
        onEmptied={() => setStarted(false)}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onRateChange={(event) => setRate(event.currentTarget.playbackRate)}
        onError={onError}
        className={clsx("col-start-1 row-start-1 block size-full", fullscreen ? "object-contain" : "object-cover")}
      >
        {subtitlesSrc && (
          <track ref={trackRef} kind="subtitles" src={subtitlesSrc} srcLang={subtitlesLanguage} label={text.subtitles} default />
        )}
      </video>
      {!playing && !started && (
        <button
          type="button"
          aria-label={text.play}
          onClick={playFromCenter}
          className="absolute top-1/2 left-1/2 z-20 grid size-18 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-brand-600 text-white shadow-lg transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-600 max-sm:top-[calc((100%-70px)/2)] max-sm:size-14 dark:bg-brand-500"
        >
          <Play size={32} fill="currentColor" aria-hidden className="max-sm:size-6" />
        </button>
      )}
      <div className="pointer-events-none col-start-1 row-start-1 flex flex-col self-end">
        {cue && (
          <p
            className={clsx(
              "mb-[7px] max-w-[calc(100%-1.5rem)] self-center rounded-md bg-black/75 text-center leading-[normal] font-medium break-words whitespace-pre-line text-white",
              fullscreen ? "px-3 py-1.5 text-2xl" : "px-2.5 py-1 text-[15px] max-sm:mb-[5px] max-sm:text-xs",
            )}
          >
            {cue}
          </p>
        )}
        <div className="pointer-events-auto flex flex-col gap-0.5 bg-gradient-to-b from-black/0 to-black/70 px-3 pt-3 pb-2 max-sm:px-0.5 max-sm:pt-2 max-sm:pb-0">
          <div className="relative h-4 max-sm:mx-2">
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={1}
              value={current}
              aria-label={text.progress}
              aria-valuetext={clock}
              onChange={(event) => seek(event.target.value)}
              className="peer absolute inset-x-0 bottom-0 z-10 h-4 w-full cursor-pointer appearance-none opacity-0 max-sm:h-11"
            />
            <span aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-[2px] bg-white/35" />
            <span
              aria-hidden
              style={{ width: `${percent}%` }}
              className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-[2px] bg-white"
            />
            <span
              aria-hidden
              style={{ left: `${percent}%` }}
              className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-white peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-black"
            />
          </div>
          <div className="flex items-center gap-1 max-sm:gap-0">
            <ControlButton ref={playButtonRef} label={playing ? text.pause : text.play} onClick={togglePlay}>
              {playing ? (
                <Pause size={18} fill="currentColor" aria-hidden className={iconSize} />
              ) : (
                <Play size={18} fill="currentColor" aria-hidden className={iconSize} />
              )}
            </ControlButton>
            <span className="shrink-0 text-[13px] leading-[normal] font-medium whitespace-nowrap max-sm:text-xs">{clock}</span>
            <span aria-hidden className="flex-1" />
            {subtitlesSrc && (
              <ControlButton label={text.subtitles} pressed={captions} onClick={() => setCaptions((value) => !value)}>
                <Captions size={18} aria-hidden className={iconSize} />
              </ControlButton>
            )}
            <div ref={speedRef} className="relative max-sm:static">
              <button
                ref={speedButtonRef}
                type="button"
                aria-label={`${text.speed} ${speedText(rate)}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? menuId : undefined}
                onClick={() => setMenuOpen((value) => !value)}
                className="group grid h-8 shrink-0 cursor-pointer place-items-center rounded-lg focus:outline-none max-sm:h-11 max-sm:min-w-11"
              >
                <span
                  className={clsx(
                    "grid h-8 place-items-center rounded-lg px-2 text-[13px] leading-[normal] font-semibold whitespace-nowrap transition-colors group-hover:bg-white/18 group-focus-visible:ring-2 group-focus-visible:ring-white max-sm:h-7 max-sm:px-1.5 max-sm:text-xs",
                    menuOpen && "bg-white/18",
                  )}
                >
                  {speedText(rate)}
                </span>
              </button>
              {menuOpen && (
                <div
                  id={menuId}
                  role="menu"
                  aria-label={text.speed}
                  onKeyDown={handleMenuKey}
                  className="absolute right-0 bottom-full z-20 mb-[39px] flex w-28 flex-col gap-0.5 overflow-y-auto rounded-xl border border-gray-300 bg-white p-1.5 shadow-lg motion-safe:animate-pop-in max-sm:right-1 max-sm:bottom-1 max-sm:mb-0 max-sm:max-h-[calc(100%-0.5rem)] dark:border-slate-700 dark:bg-slate-900"
                >
                  {speeds.map((speed, index) => {
                    const checked = speed === rate;
                    return (
                      <button
                        key={speed}
                        ref={(element) => {
                          optionRefs.current[index] = element;
                        }}
                        type="button"
                        role="menuitemradio"
                        aria-checked={checked}
                        tabIndex={-1}
                        onClick={() => chooseSpeed(speed)}
                        className="flex h-9 w-full shrink-0 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-sm text-gray-700 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:bg-brand-50 max-sm:h-8 dark:text-gray-200 dark:hover:bg-brand-500/15 dark:focus-visible:bg-brand-500/15"
                      >
                        <span className={clsx("flex-1", checked && "font-semibold")}>{speedText(speed)}</span>
                        {checked && <Check size={16} aria-hidden className="shrink-0 text-brand-600 dark:text-brand-300" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <ControlButton label={fullscreen ? text.exitFullscreen : text.fullscreen} onClick={toggleFullscreen}>
              {fullscreen ? (
                <Minimize size={18} aria-hidden className={iconSize} />
              ) : (
                <Maximize size={18} aria-hidden className={iconSize} />
              )}
            </ControlButton>
          </div>
        </div>
      </div>
    </div>
  );
};
