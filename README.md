# flappy-a64

Flappy Bird's gameplay, written in AArch64 assembly and played in a terminal. The physics, the
layout, the timing and the flow follow the original game. The art is mine. I drew the bird,
the pipes, the city, the font and the medals for this.

![The title, mid flight, and game over with a platinum medal](docs/screens.png)

[Play it in your browser](https://aarch64-playground.com/playground?example=flappy). Press run,
then space. It runs in an ARM emulator I wrote, one instruction at a time. If you already had a
program open there, it moves to the recent menu.

It draws with half blocks and 24-bit colour at up to 60 frames a second. Each terminal cell
holds two pixels, and each frame sends only the cells that changed since the one before.

## Run it

The window has to be at least 36 columns by 32 rows. In Windows Terminal, press Ctrl and minus
until the game appears.

On Windows, inside WSL (Ubuntu or Debian):

```
sudo apt install make m4 gcc-aarch64-linux-gnu libc6-dev-arm64-cross qemu-user
git clone https://github.com/Abdalla-Eldoumani/flappy-a64
cd flappy-a64
make play
```

`make play` builds a static aarch64 binary and runs it with `qemu-aarch64`. On an aarch64
Linux machine the same `make play` builds with the native `gcc` and runs the program directly.

If you don't want to build it, download
[flappy-linux-arm64](https://github.com/Abdalla-Eldoumani/flappy-a64/releases/latest/download/flappy-linux-arm64)
from the latest release. It needs no libraries.

```
chmod +x flappy-linux-arm64
./flappy-linux-arm64                 # on a 64-bit Raspberry Pi, or any aarch64 Linux
qemu-aarch64 ./flappy-linux-arm64    # on a PC with Linux or WSL, after sudo apt install qemu-user
```

## Controls

| Key | Does |
|---|---|
| Space, W, K, up arrow, Enter, left click | flap, start, play again |
| P | pause |
| D | debug numbers: frames a second, bytes per frame, scale |
| Q, Esc, Ctrl-C | quit |

The game keeps the best score in `.flappy_best`, in the folder it runs from. For `make play`
that is `build/`.

## Terminal size

The game is 144 by 256 pixels. At full size, s = 1, it needs a terminal 144 columns wide and
128 rows tall. A smaller window gets a smaller picture: s = 2 needs 72 by 64, s = 3 48 by 43,
and s = 4 36 by 32. Below that, the game shows the size it has and the size it needs, and
waits. At any s above 1 the title says ZOOM OUT, except at s = 3 in the lite profile, which
never draws larger.

In Windows Terminal:

- Ctrl and minus makes the font one point smaller, Ctrl and plus one point bigger, and Ctrl
  and 0 puts it back.
- F11, or Alt and Enter, switches full screen on and off.
- A maximised window on a 1080p screen at 100% display scaling reaches s = 1 with a font of
  about 4 to 5 points. That is my estimate, not a measurement.

## How it works

**The frame.** Every tick the game draws the whole scene into a byte buffer, one palette index
per pixel, at the scale the terminal allows. Shrinking keeps the most important colour in each
block, outlines first, so edges survive. The bird has its own small drawing for each smaller
size, and the words use a smaller pixel font.

**Half blocks.** A terminal cell shows two pixels, one above the other. When both match, the
cell is a space in that background colour or a full block in that foreground colour. Two
different pixels become an upper or a lower half block, whichever keeps the colours the
terminal already has set.

**The diff.** The presenter keeps the last frame and compares the new one eight cells at a
time, and it writes only the cells that changed. Where one to three unchanged cells sit in the
current background colour, writing them as spaces is shorter than moving the cursor, so it
does that. Synchronized output wraps each frame, so a terminal that supports it never shows
half of one. A frame where nothing changed writes nothing.

![A frame of play, and the same frame with everything but the pipe edges, the bird and the grass stripes dimmed](docs/sent.png)

One frame of play. On the right, the bright cells are the ones the game sent for it, 1,384 of
18,432. `make sent` draws this from the game's own output.

**Pacing.** Ticks run at exactly 60 a second from the monotonic clock. Two periods of
16,666,667 ns and one of 16,666,666 make 50 ms for every three ticks. A game that falls behind
runs up to five ticks to catch up and drops the rest.

Over a minute of autopilot at s = 1 the game writes 16.6 KB a frame on average, and three
quarters of that is colour codes.

The program calls no library functions, has no heap, keeps every section under 1 MiB, and
uses ten system calls, all of which the AArch64 Playground has. An eleventh, rt_sigaction, runs
everywhere else. It's there so that a kill or a hangup gives the terminal back as q does.

## In the AArch64 Playground

The playground's flappy example is this same program. `make bundle` writes it as one file,
`dist/flappy-bundle.asm`, that you can also paste in yourself.

A program there can print 4 MiB, plus 100,000 bytes for every second it sleeps. In 24-bit
colour the game would write more than that, so in the playground it takes a lite profile, which
still runs 60 ticks a second:

- It draws a frame every second tick.
- The game's 64 colours are palette indexes 16 to 79, set once with OSC 4. Day and night, the
  bird's colours, the fades and the flash change the palette, and no cell is sent again.
- The picture is never larger than s = 3, because the bigger ones take more steps a second than
  the playground gives back. A bigger pane shows it in the middle.

That comes to about 78,000 bytes a second, and `make envelope` ran it for fifteen minutes of game
time without reaching a limit. [docs/PERFORMANCE.md](docs/PERFORMANCE.md) has the measurements.

The game knows the playground by the control characters its terminal reports, which is none at
all. A real terminal has Ctrl-C, Ctrl-D and the others set.

`--lite` turns the same profile on in any terminal. The terminal has to understand OSC 4 and
OSC 104, or the colours come out wrong. On the way out, OSC 104 sets every palette index back
to the terminal's default, colours you set yourself included.

## What's missing

There's no sound. `kill -9` can't be caught, so after one the terminal stays in game mode until
you type `reset`. I haven't looked at `--lite` in Windows Terminal yet.

## Build and test

- `make` builds `build/flappy`. `make bundle` writes the whole program as one file,
  `dist/flappy-bundle.asm`.
- `make test` runs the checks below. It needs python3, and Node.js 24 for the terminal
  replays. The Makefile installs `@xterm/headless` with `npm ci`.
  - goldens: headless runs print the game state every 60 ticks, and ten recorded runs must
    match byte for byte, from the normal build and from the one-file bundle.
  - physics: an independent Python model of the game must print the same lines.
  - encoder: a headless terminal replays what the presenter wrote, and every cell must match
    the frame it should show: in 24-bit colour at s = 1 and s = 3, and in the lite profile's
    palette indexes at s = 3 and s = 4, through fades, a death and a medal.
  - smoke: the game plays on a pseudo-terminal with every flap key, pause, a resize, a window
    too small, quit, Ctrl-C and a kill. SIGTERM, SIGHUP and SIGINT must each give the terminal
    back as q does. With `--lite`, every way out and the too-small notice must also give the
    palette back with OSC 104. A terminal with no control
    characters, like the playground's, must get the lite profile at the size it reports, no
    larger than s = 3, and follow a resize; a normal one must get 24-bit colour, a frame every
    tick and s = 1 at 144x128, unless `--lite` is given.
  - best: the best score file is written, read back, and ignored when it is not a number.
  - harden: a slow terminal, a stalled one, one that closes, a closed pipe, no terminal at all,
    sizes far too small and too large, a best score file that cannot be written, and a
    folder for frame dumps too long for the file path. The stalled and the closed terminal
    run again in the lite profile, where the frame after a cut sends the whole palette first.
- `make frames` renders named moments to PNGs and a contact sheet, and `make sent` draws the
  picture under The diff. Both need netpbm.
- `make soak` plays on the autopilot for ten minutes. `make envelope` measures what a session
  costs in the playground.
- `make playground`, part of `make test`, and `make envelope` run the bundle in the AArch64
  Playground's emulator. `make playground` checks the ten recorded runs there, and that with
  nothing typed the game takes the lite profile, draws no larger than s = 3, and quits on q
  without a system call the playground lacks. That emulator is not in this repository: copy
  its wasm-node build to `build/playground-wasm`, or the two targets print that they were
  skipped.
- `./flappy --headless --ticks N --seed S` prints the game state without a terminal,
  `--autopilot` plays by itself, `--bench` prints the cost of every frame, `--size COLSxROWS`
  fixes the size the game draws for, and `--lite` turns on the lite profile, which draws no
  larger than s = 3.

## Credits

The gameplay is Dong Nguyen's Flappy Bird. The physics start from the classic constants of
FlapPyBird, which is MIT licensed. I made everything in this repository for it, the art and
the font included.

## License

MIT. See [LICENSE](LICENSE).
