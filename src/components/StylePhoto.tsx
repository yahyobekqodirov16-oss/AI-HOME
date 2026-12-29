import type { StyleId } from '../../shared/domain.js';
import beton from '../assets/uslub-beton.webp';
import marmar from '../assets/uslub-marmar.webp';
import moviy from '../assets/uslub-moviy.webp';
import oq from '../assets/uslub-oq-minimal.webp';
import yashil from '../assets/uslub-yashil.webp';
import yogoch from '../assets/uslub-yogoch.webp';

const PHOTOS: Record<StyleId, string> = {
  'oq-minimal': oq,
  'tabiiy-yogoch': yogoch,
  'kulrang-beton': beton,
  'moviy-milliy': moviy,
  marmar,
  'yashil-sokin': yashil,
};
/** Drawn by AI: wherever these are shown large, the screen has to say so. */
export const StylePhoto = ({ style }: { style: StyleId }) => (
  <img className="photo" src={PHOTOS[style]} alt="" width={640} height={480} />
);
