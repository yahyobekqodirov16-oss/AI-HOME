Two small system libraries that the renderer (Mitsuba 3) needs and the Python image of Vercel does not have. They are
loaded only when the system has none.

- `libatomic.so.1`: GCC 14 runtime, GPL-3.0 with the GCC Runtime Library Exception. Source: https://gcc.gnu.org/
- `libz.so.1`: zlib, zlib licence. Source: https://zlib.net/
