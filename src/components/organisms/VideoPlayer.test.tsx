import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { VideoPlayer } from "./VideoPlayer";

type FakeCue = { text?: string };
type FakeTrack = EventTarget & { mode: TextTrackMode; activeCues: FakeCue[] | null };

const tracks = new WeakMap<HTMLTrackElement, FakeTrack>();

function trackOf(element: HTMLTrackElement): FakeTrack {
  let track = tracks.get(element);
  if (!track) {
    track = Object.assign(new EventTarget(), { mode: "showing" as TextTrackMode, activeCues: [] as FakeCue[] });
    tracks.set(element, track);
  }
  return track;
}

function setReadOnly(target: object, name: string, value: unknown) {
  Object.defineProperty(target, name, { configurable: true, value });
}

function renderPlayer(props: Partial<Parameters<typeof VideoPlayer>[0]> = {}) {
  const view = render(<VideoPlayer src="/video.mp4" poster="/portada.jpg" subtitlesSrc="/subtitulos.vtt" {...props} />);
  const video = view.container.querySelector("video") as HTMLVideoElement;
  const trackElement = view.container.querySelector("track");
  return { ...view, video, track: trackElement ? trackOf(trackElement) : null };
}

beforeEach(() => {
  Object.defineProperty(HTMLTrackElement.prototype, "track", {
    configurable: true,
    get(this: HTMLTrackElement) {
      return trackOf(this);
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(HTMLTrackElement.prototype, "track");
  Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
  Reflect.deleteProperty(document, "fullscreenElement");
  Reflect.deleteProperty(document, "exitFullscreen");
  vi.restoreAllMocks();
});

describe("VideoPlayer", () => {
  it("starts paused, loads the subtitles track and shows them by default", () => {
    const { video, container, track } = renderPlayer();
    const element = container.querySelector("track") as HTMLTrackElement;

    expect(video).not.toHaveAttribute("autoplay");
    expect(video).toHaveAttribute("crossorigin", "anonymous");
    expect(video).toHaveAttribute("preload", "metadata");
    expect(video).toHaveAttribute("src", "/video.mp4");
    expect(video).toHaveAttribute("poster", "/portada.jpg");
    expect(element).toHaveAttribute("kind", "subtitles");
    expect(element).toHaveAttribute("srclang", "es");
    expect(element).toHaveAttribute("src", "/subtitulos.vtt");
    expect(element).toHaveAttribute("default");
    expect(screen.getAllByRole("button", { name: "Reproducir" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Subtítulos" })).toHaveAttribute("aria-pressed", "true");
    expect(track?.mode).toBe("hidden");
    expect(screen.getByText("0:00 / 0:00")).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Avance" })).toHaveAttribute("aria-valuetext", "0:00 / 0:00");
  });

  it("plays, pauses, shows the time and seeks", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    const { video } = renderPlayer();

    await userEvent.click(screen.getAllByRole("button", { name: "Reproducir" })[0]);
    expect(play).toHaveBeenCalledOnce();
    expect(screen.getAllByRole("button", { name: "Reproducir" })[1]).toHaveFocus();
    fireEvent.play(video);
    expect(screen.getAllByRole("button", { name: "Pausar" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Reproducir" })).not.toBeInTheDocument();

    setReadOnly(video, "paused", false);
    await userEvent.click(screen.getByRole("button", { name: "Pausar" }));
    expect(pause).toHaveBeenCalledOnce();
    fireEvent.pause(video);
    expect(screen.getAllByRole("button", { name: "Reproducir" })).toHaveLength(1);

    fireEvent.ended(video);
    expect(screen.getAllByRole("button", { name: "Reproducir" })).toHaveLength(2);
    fireEvent.play(video);
    fireEvent.pause(video);
    fireEvent.emptied(video);
    expect(screen.getAllByRole("button", { name: "Reproducir" })).toHaveLength(2);

    setReadOnly(video, "duration", 215);
    fireEvent.durationChange(video);
    video.currentTime = 72.4;
    fireEvent.timeUpdate(video);
    expect(screen.getByText("1:12 / 3:35")).toBeInTheDocument();
    const slider = screen.getByRole("slider", { name: "Avance" });
    expect(slider).toHaveAttribute("aria-valuetext", "1:12 / 3:35");

    fireEvent.change(slider, { target: { value: "100" } });
    expect(video.currentTime).toBe(100);
    expect(screen.getByText("1:40 / 3:35")).toBeInTheDocument();

    setReadOnly(video, "duration", 3725);
    fireEvent.durationChange(video);
    expect(screen.getByText("1:40 / 1:02:05")).toBeInTheDocument();
  });

  it("ignores a play request the browser refuses", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("NotAllowedError"));
    renderPlayer();

    await userEvent.click(screen.getAllByRole("button", { name: "Reproducir" })[1]);
    expect(screen.getAllByRole("button", { name: "Reproducir" })).toHaveLength(2);
  });

  it("shows the current cue and turns the subtitles off and on", async () => {
    const { track } = renderPlayer();
    const fake = track as FakeTrack;

    fake.activeCues = [{ text: "<v Ana>Hola</v>" }, {}];
    act(() => {
      fake.dispatchEvent(new Event("cuechange"));
    });
    expect(screen.getByText("Hola")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Subtítulos" }));
    expect(screen.getByRole("button", { name: "Subtítulos" })).toHaveAttribute("aria-pressed", "false");
    expect(fake.mode).toBe("disabled");
    expect(screen.queryByText("Hola")).not.toBeInTheDocument();

    fake.activeCues = null;
    await userEvent.click(screen.getByRole("button", { name: "Subtítulos" }));
    expect(fake.mode).toBe("hidden");
    expect(screen.queryByText("Hola")).not.toBeInTheDocument();
  });

  it("changes the speed with the mouse and the keyboard", async () => {
    const { video } = renderPlayer();
    const speed = () => screen.getByRole("button", { name: /^Velocidad/ });

    expect(speed()).toHaveAccessibleName("Velocidad 1×");
    await userEvent.click(speed());
    const menu = screen.getByRole("menu", { name: "Velocidad" });
    const options = within(menu).getAllByRole("menuitemradio");
    expect(options.map((option) => option.textContent)).toEqual(["0,5×", "1×", "1,5×", "2×"]);
    expect(within(menu).getByRole("menuitemradio", { name: "1×" })).toHaveAttribute("aria-checked", "true");
    expect(within(menu).getByRole("menuitemradio", { name: "1×" })).toHaveFocus();
    expect(speed()).toHaveAttribute("aria-expanded", "true");

    await userEvent.keyboard("{ArrowDown}");
    expect(options[2]).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(options[1]).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(options[3]).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(options[0]).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(options[3]).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(options[0]).toHaveFocus();
    await userEvent.keyboard("a");
    expect(options[0]).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{Enter}");

    expect(video.playbackRate).toBe(2);
    expect(video.defaultPlaybackRate).toBe(2);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(speed()).toHaveAccessibleName("Velocidad 2×");
    expect(speed()).toHaveFocus();

    video.playbackRate = 0.5;
    fireEvent.rateChange(video);
    expect(speed()).toHaveAccessibleName("Velocidad 0,5×");

    await userEvent.click(speed());
    await userEvent.click(screen.getByRole("menuitemradio", { name: "1,5×" }));
    expect(video.playbackRate).toBe(1.5);
  });

  it("closes the speed menu with Escape, Tab, a click outside or the same button", async () => {
    const outerKeys = vi.fn();
    render(
      <div onKeyDown={outerKeys}>
        <VideoPlayer src="/video.mp4" />
        <p>Fuera</p>
      </div>,
    );
    const speed = screen.getByRole("button", { name: "Velocidad 1×" });

    await userEvent.click(speed);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(speed).toHaveFocus();
    expect(outerKeys).not.toHaveBeenCalledWith(expect.objectContaining({ key: "Escape" }));

    await userEvent.click(speed);
    await userEvent.tab();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(speed);
    await userEvent.click(screen.getByRole("menu"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Fuera"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await userEvent.click(speed);
    await userEvent.click(speed);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("puts the player in full screen and back", async () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const exitFullscreen = vi.fn().mockRejectedValue(new Error("not allowed"));
    setReadOnly(HTMLElement.prototype, "requestFullscreen", requestFullscreen);
    setReadOnly(document, "exitFullscreen", exitFullscreen);
    const { container, track } = renderPlayer();
    const frame = container.firstElementChild as HTMLElement;
    const fake = track as FakeTrack;

    await userEvent.click(screen.getByRole("button", { name: "Pantalla completa" }));
    expect(requestFullscreen).toHaveBeenCalledOnce();
    expect(frame).toHaveClass("aspect-video", "rounded-xl");
    expect(container.querySelector("video")).toHaveClass("object-cover");

    setReadOnly(document, "fullscreenElement", frame);
    fake.activeCues = [{ text: "Hola" }];
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
      fake.dispatchEvent(new Event("cuechange"));
    });
    expect(frame).not.toHaveClass("aspect-video");
    expect(frame).toHaveClass("h-full");
    expect(container.querySelector("video")).toHaveClass("object-contain");
    expect(screen.getByText("Hola")).toHaveClass("text-2xl");

    await userEvent.click(screen.getByRole("button", { name: "Salir de pantalla completa" }));
    expect(exitFullscreen).toHaveBeenCalledOnce();

    setReadOnly(document, "fullscreenElement", null);
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(screen.getByRole("button", { name: "Pantalla completa" })).toBeInTheDocument();
  });

  it("ignores a full screen request the browser refuses", async () => {
    setReadOnly(HTMLElement.prototype, "requestFullscreen", vi.fn().mockRejectedValue(new Error("denied")));
    renderPlayer();

    await userEvent.click(screen.getByRole("button", { name: "Pantalla completa" }));
    expect(screen.getByRole("button", { name: "Pantalla completa" })).toBeInTheDocument();
  });

  it("falls back to the native full screen of the video on iPhone and keeps its subtitles", async () => {
    const { video, track } = renderPlayer();
    const enter = vi.fn();
    Object.assign(video, { webkitEnterFullscreen: enter });
    const fake = track as FakeTrack;

    await userEvent.click(screen.getByRole("button", { name: "Pantalla completa" }));
    expect(enter).toHaveBeenCalledOnce();

    act(() => {
      video.dispatchEvent(new Event("webkitbeginfullscreen"));
    });
    expect(fake.mode).toBe("showing");
    act(() => {
      video.dispatchEvent(new Event("webkitendfullscreen"));
    });
    expect(fake.mode).toBe("hidden");

    Reflect.deleteProperty(video, "webkitEnterFullscreen");
    await userEvent.click(screen.getByRole("button", { name: "Pantalla completa" }));
    expect(enter).toHaveBeenCalledOnce();
  });

  it("reports load errors, works without subtitles and takes other labels and speeds", async () => {
    const onError = vi.fn();
    const { video, container } = renderPlayer({
      poster: undefined,
      subtitlesSrc: undefined,
      onError,
      speeds: [0.75, 1.25],
      locale: "en-US",
      crossOrigin: "use-credentials",
      labels: { play: "Play", speed: "Speed" },
    });

    fireEvent.error(video);
    expect(onError).toHaveBeenCalledOnce();
    expect(container.querySelector("track")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Subtítulos" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Play" })).toHaveLength(2);
    expect(video).toHaveAttribute("crossorigin", "use-credentials");
    expect(video).not.toHaveAttribute("poster");

    await userEvent.click(screen.getByRole("button", { name: "Speed 1×" }));
    expect(screen.getAllByRole("menuitemradio").map((option) => option.textContent)).toEqual(["0.75×", "1.25×"]);
    expect(screen.getAllByRole("menuitemradio")[0]).toHaveFocus();
  });
});
