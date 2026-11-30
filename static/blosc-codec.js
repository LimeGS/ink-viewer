/* Bundled by scripts/build_pages.py into blosc.js, a classic script the raster worker loads with importScripts.
   numcodecs (MIT) ships c-blosc with zstd compiled to WebAssembly; the ink-label CT layers use blosc + zstd + bitshuffle. */
import Blosc from 'numcodecs/blosc';

self.InkBlosc = Blosc;
