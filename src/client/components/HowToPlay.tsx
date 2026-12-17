import { Sheet } from './bits';

export const HowToPlay = ({ onClose }: { onClose: () => void }) => (
  <Sheet title="How to play" onClose={onClose}>
    <div className="flex flex-col gap-3 text-[0.95rem] leading-relaxed">
      <p>
        Every day there’s a new 8-note melody. Listen up to three times, then
        play it back on the keyboard from memory. Every key you press counts, so
        take your time.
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
        A perfect run is worth 1,000 points. Each mistake costs more than the
        one before, so one slip barely hurts, but several add up fast. Every
        note you get right still earns a few points.
      </p>
      <p>
        <strong>Difficulty.</strong> In Settings you can switch off the aids:
        key highlights, sheet music and note names. Each one you switch off
        raises your multiplier, up to 2.0x. With all three off, the first note
        is marked for you (the guide note) unless you turn that off too.
      </p>
      <p>
        <strong>Zen mode</strong> is endless practice. Each short phrase plays
        once, then you get one bar of silence before you play it back. Only your
        best Zen run is saved.
      </p>
      <p className="muted text-sm">
        On a computer you can also play with your keyboard: A S D F G H J K L ;
        for the white keys, W E T Y U O P for the black keys.
      </p>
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
