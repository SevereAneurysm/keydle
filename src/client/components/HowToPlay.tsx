import { AboutLinks, type AboutPage } from './About';
import { Sheet } from './bits';

type HowToPlayProps = {
  onClose: () => void;
  onOpenAbout: (page: AboutPage) => void;
};

export const HowToPlay = ({ onClose, onOpenAbout }: HowToPlayProps) => (
  <Sheet title="How to play" onClose={onClose}>
    <div className="flex flex-col gap-3 text-[0.95rem] leading-relaxed">
      <p>
        Listen to a new 8 note melody up to three times each day. 
        Play it back on the keyboard from memory as best you can!
      </p>
      <div className="flex flex-col gap-1.5">
        <p>
          <Square color="var(--green)" /> The right key.
        </p>
        <p>
          <Square color="var(--yellow)" /> Close: one or two keys away, or the
          right note in another octave.
        </p>
        <p>
          <Square color="var(--red)" /> Wrong.
        </p>
      </div>
      <p>
        A perfect run is worth 1,000 points without multipliers. Each mistake costs more than the
        one before, so don't fret if you miss only a couple!
      </p>
      <p>
        <strong>Difficulty.</strong> In Settings you can switch off the aids which will
        raise your multiplier up to 2.0x. With all three off, the first note
        is marked for you (the guide note) unless you turn that off too.
      </p>
      <p>
        <strong>Zen mode</strong> is endless practice. Each short phrase plays
        once, then you get one bar of silence before you play it back. 
      </p>
      <p className="muted text-sm">
        On a computer you can also play with your keyboard: A S D F G H J K L ;
        for the white keys, W E T Y U O P for the black keys.
      </p>
      <AboutLinks onOpen={onOpenAbout} />
    </div>
  </Sheet>
);

const Square = ({ color }: { color: string }) => (
  <span
    aria-hidden="true"
    className="inline-block align-[-2px] mr-1.5"
    style={{ width: 14, height: 14, borderRadius: 3, background: color }}
  />
);
