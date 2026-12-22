import tailwindcss from '@tailwindcss/postcss';
import cascadeLayers from '@csstools/postcss-cascade-layers';
import oklabFunction from '@csstools/postcss-oklab-function';
import legacyCompat from './postcss-legacy-compat.js';
import autoprefixer from 'autoprefixer';

export default {
  plugins: [
    tailwindcss(),
    cascadeLayers(),
    oklabFunction({ preserve: false }),
    legacyCompat(),
    autoprefixer(),
  ],
};
