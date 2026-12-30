/** What the maker of the pictures and the page that prints them have to agree on. */
/** A number over a picture: places in shares of its width and height. */
export interface PictureMark {
  text: string;
  from: [number, number];
  to?: [number, number];
  /** What a size line measures: thin lines lead from there to its ends. */
  near?: [[number, number], [number, number]];
  /** Where the words stand, when not on the place itself. */
  at?: [number, number];
}
/** Letters of the labels, in points. */
export const LETTERS = 8.5;
/** How wide the page prints a stage at an angle, a stage from above, a place from near and the page about water, in points. */
export const [OVERVIEW, TOP, CELL, WATER_WIDE] = [500, 770, 380, 520] as const;
