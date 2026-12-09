import { describe, expect, it } from 'vitest';
import { AICONS, FICONS, PICONS, arcPath } from './icons';

// The enums of AppIcons.kt, FilterIcons.kt and PlayerIcons.kt at f4a0360, in order.
describe('icon sets', () => {
  it('has every Android icon', () => {
    expect(AICONS).toEqual(
      (
        'Play Star StarOutline Check Close Plus Warning Bell BellOff Mic Phone Info ' +
        'Grid Categories Lists Refresh External Up Down Left Right Caret Dot Gear ' +
        'Sparkle Music Tag Live Download Person Lock Storage Pulse Backspace History ' +
        'Tomato Rewind FastForward Catchup Eye EyeOff Globe Edit Heart HeartFilled Sliders Layers'
      ).split(' '),
    );
    expect(FICONS).toEqual('Sort Rating Year Genre Country Language View Grid Reset'.split(' '));
    expect(PICONS).toEqual(
      (
        'Play Pause Replay Forward PrevEp NextEp AudioSubs Speed Episodes Settings ' +
        'Channels Guide StarOn StarOff Aspect External Check Chevron Close'
      ).split(' '),
    );
  });
});

describe('arcPath', () => {
  it('starts at 3 o’clock and sweeps clockwise on screen, like Compose drawArc', () => {
    // lower half of a circle of radius 6 around (12, 11): from the right through the bottom to the left
    expect(arcPath(12, 11, 6, 6, 0, 180)).toBe('M18 11 A6 6 0 0 1 6 11');
  });

  it('sets the large-arc flag for sweeps over 180 degrees', () => {
    expect(arcPath(12, 12, 8, 8, 270, 300)).toBe('M12 4 A8 8 0 1 1 5.072 8');
  });
});
