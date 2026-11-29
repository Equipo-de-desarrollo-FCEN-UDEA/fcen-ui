import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { CirclePlay } from "lucide-react";
import { Button } from "../atoms/Button";
import { Modal } from "../molecules/Modal";
import { VideoPlayer } from "./VideoPlayer";
import videoUrl from "./fixtures/video-muestra.mp4?url";
import subtitlesUrl from "./fixtures/subtitulos-muestra.vtt?url";
import posterUrl from "./fixtures/portada-muestra.jpg?url";

const meta = {
  title: "Video",
  component: VideoPlayer,
  args: { src: videoUrl, poster: posterUrl, subtitlesSrc: subtitlesUrl, subtitlesLanguage: "es" },
  decorators: [
    (Story) => (
      <div className="max-w-[624px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof VideoPlayer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutSubtitles: Story = {
  args: { subtitlesSrc: undefined },
};

export const WithoutPoster: Story = {
  args: { poster: undefined },
};

export const OtherSpeeds: Story = {
  args: { speeds: [0.75, 1, 1.25] },
};

function ModalDemo() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button label="Ver video" variant="outline" iconLeft={<CirclePlay size={16} aria-hidden />} onClick={() => setOpen(true)} />
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Video de muestra"
        icon={CirclePlay}
        size="lg"
        closeOnBackdropClick={false}
      >
        <VideoPlayer src={videoUrl} poster={posterUrl} subtitlesSrc={subtitlesUrl} />
      </Modal>
    </>
  );
}

export const InsideAModal: Story = {
  render: () => <ModalDemo />,
};
