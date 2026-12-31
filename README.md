# Cool tools

Browser tools by Jon Stokes. Each one is a single web page: open it and it runs, nothing to install.
The site is https://jonnystokes.github.io/cooltools/ (the old https://jonnystokes.github.io/Cool-tools/ forwards here).

People keep their files in the **Cloud File Manager** on Jon's PC, reached through **PC Relay**. Every program opens
and saves through it, and keeps a copy in the browser when the PC is off. Signing in is optional: a first save makes a
guest, and **Set up user** turns a guest into a user. The Apps button at the top left of every program is the way to
the other programs and to the account.

| Program | Open it | What it is |
|---|---|---|
| Home Link | https://jonnystokes.github.io/cooltools/home-link/ | Live graphs of Jon's desktop (processor, memory, graphics, disks, network) and the local AI: its models, sessions, memory saves and a live chat. |
| Book reader | https://jonnystokes.github.io/cooltools/reader/ | Reads books and documents aloud with AI voices that run in your browser. Open from the Cloud File Manager or this device; several books, each with its own place. |
| Cloud File Manager | https://jonnystokes.github.io/cooltools/file-manager/ | Your files and the Shared Folder, from anywhere: open, download, upload, move, rename and delete (into a trash). |
| Text editor | https://jonnystokes.github.io/cooltools/text-editor/ | Opens, changes and saves any plain text file in the Cloud File Manager or on this device: notes, lists, subtitles, settings files. Search and replace across the whole file. |
| Table reader | https://jonnystokes.github.io/cooltools/table-reader/ | Opens CSV and spreadsheet files, shows them as tables you can sort, filter, tidy and calculate on, with formulas that find themselves as you type. Saves back as CSV, Excel or JSON. |
| Voice Manager | https://jonnystokes.github.io/cooltools/voice-manager/ | Make a voice from your own words, change it, hear it at once, and let several voices play a small scene. The people of your books get their voices here. |
| Screen Peek | https://jonnystokes.github.io/cooltools/screen-peek/ | The screen of Jon's PC, live: opens and watches by itself. For those allowed to use it. |
| Settings | https://jonnystokes.github.io/cooltools/settings/ | Your name, picture, password and devices; what this device keeps, and light or dark for all programs. For Jon also the PC, the people, the files and who did what. |
| NetPulse | https://jonnystokes.github.io/cooltools/netpulse/ | Downloads at full speed and watches a small signal beside it: how fast is this device's internet, and at what speed does it begin to lose pieces? For walking around with the phone. Works without the PC. |
| Music player | https://jonnystokes.github.io/cooltools/music-player/ | Plays the music in your cloud folder, folder by folder, on the PC and on the phone. A harp swings with every note, and one button switches between two pieces at the same loudness. |
| Model Constellations 2 | https://jonnystokes.github.io/cooltools/model-constellations-2/ | Every local AI model seen from many sides: the best ones for each job, bubble charts that move and play music, and the tests still worth running. |
| Benchmark Review | https://jonnystokes.github.io/cooltools/benchmark-review/ | Browse every local-model benchmark test: the questions, the answers, the grades and why, and add your own grades on Preliminary 2. |
| Thaw | https://jonnystokes.github.io/cooltools/thaw/ | A game with a real climate model. Wake a planet that is frozen solid or far too hot, then switch your machines off and see whether it stays alive on its own. |
| Woodhex | https://jonnystokes.github.io/cooltools/woodhex/ | Fit wooden pieces into a hexagon and other boards. Every level is solvable. Watch six solving methods race, and let local AIs play it with a command. |
| Mirror, Signal, Mayhem | https://jonnystokes.github.io/cooltools/mayhem/ | A 3D driving game that teaches the 2026-2027 Oregon Driver Manual: signs, lanes, turns, parking, weather and defensive driving, with cops when you speed. Silly, true and fun. Prototype: one town to drive freely for now; the roads, lessons and voices are still being built. |
| Plan Cutter | https://jonnystokes.github.io/cooltools/plan-cutter/ | Draw a crooked room, lay sheet material on a ceiling or wall, cut it along the walls and get the numbers to mark on the real board. |
| Feel-o-Meter | https://jonnystokes.github.io/cooltools/feel-o-meter/ | One slider from bad to good, and a face that fills the screen: from a skull, through every kind of sick, up to star-struck. |
| Simple Bench | https://jonnystokes.github.io/cooltools/simple-bench/ | A 10-second device test: processor and graphics card scores, and which voice and settings the Book reader would suggest on this device. |
| Who Broke 2026? | https://jonnystokes.github.io/cooltools/who-broke-2026/ | An investigator's desk with two case files, 2026 (closed) and 2027 (open): 197 facts, each one plain line, with story, numbers and sources behind one press. Cork board, calendar, line-up, lie detector, music, and a cat. |
| Motherboard Map | https://jonnystokes.github.io/cooltools/motherboard-map/ | A zoomable map of a motherboard: every PCIe lane from the processor to each slot, with a planner that calculates what new cards, splitters and risers would do. |
| Mayhem Lab | https://jonnystokes.github.io/cooltools/mayhem-lab/ | The test bench for Mirror, Signal, Mayhem: horns made in code next to recordings, voices through every kind of speaker, engines, sounds, music, signs and car physics. |
| Mayhem Key Tester | https://jonnystokes.github.io/cooltools/mayhem-keytest/ | Logs every key press and focus change through the driving game's own key handling, on a drawn keyboard, so you can see which keys a web page can catch and keep. |
| Gradient Banding Test | https://jonnystokes.github.io/cooltools/banding-test/ | A full-screen gradient from pitch black to deep shadow, to record and see how a video codec bands the dark. |
| HYPERWAVE Studio (archived) | https://jonnystokes.github.io/cooltools/hyperwave/ | Sound-reactive visuals: shapes, fractals and 4D forms that react to sound. Experimental and no longer worked on. |
| Model Constellations (archived) | https://jonnystokes.github.io/cooltools/model-constellations/ | Interactive bubble charts of Jon's local AI models: live speed, size, context and reading vs writing, to help pick the right model. |
| Apps (menu) | https://jonnystokes.github.io/cooltools/apps/ | Not on the front page: the menu every program's Apps button opens. |

## How this repository is made

- **It holds only finished pages.** Each folder is written by its program's build (`python build.py "what changed"
  --publish` in the program's own folder under Jon's `Projects`; Screen Peek uses
  `build_page.py` the same way); nothing here is edited by hand, only this page.
- **The list of programs is one file**, `Projects\app-kit\programs.json`. The Apps kit's build writes `apps/`, the
  whole front page (`index.html`) and the cloud's hidden copy.
- **`relay.json`** holds the PC's public address. Every page reads it from here, so a new address is one edit.
- **Each program has a `version.json`** beside its page (`{"app", "version", "built"}`); the front page and the Apps
  menu show it.
- **Every program also shows its own version, last-updated time and how long ago at the top of its page** (e.g. "V1.0.29 · updated Dec 11, 2026, 2:05 PM · 12 minutes ago"), visible on phone and desktop
  without a menu (Jon, 2026-12-11; WEB-APP-CONVENTIONS.md section 4).
- **Publishing:** a push to `main` is all it takes; `.github/workflows/pages.yml` puts the site online in about a minute. Commit only the folders of the programs you built. Before a commit, run
  `python C:\Users\jon\Projects\cool-tools-upgrade\switch\check_current.py --live`: it says for each program whether
  the page here is the newest build and carries the present shared scripts.
- The rules every program follows: `Projects\WEB-APP-CONVENTIONS.md`.

| Folder | Source |
|---|---|
| `home-link/` | `Projects\home-link-pc` |
| `reader/` | `Projects\Walker of Worlds` |
| `file-manager/` | `Projects\file-manager` |
| `text-editor/` | `Projects\text-editor` |
| `table-reader/` | `Projects\table-reader` |
| `voice-manager/` | `Projects\voice-manager` |
| `screen-peek/` | `Projects\screen-peek` |
| `settings/` | `Projects\settings` |
| `netpulse/` | `Projects\netpulse-web` |
| `music-player/` | `Projects\music-player` |
| `model-constellations-2/` | `Projects\model-constellations-2` |
| `benchmark-review/` | `Projects\benchmark-review` |
| `thaw/` | `Projects\thaw` |
| `woodhex/` | `Projects\woodhex` |
| `mayhem/` | `Projects\mayhem` |
| `plan-cutter/` | `Projects\plan-cutter` |
| `feel-o-meter/` | `Projects\feel-o-meter` |
| `simple-bench/` | `Projects\simple-bench` |
| `who-broke-2026/` | `Projects\who-broke-2026` |
| `motherboard-map/` | `Projects\motherboard-map` |
| `mayhem-lab/` | `Projects\mayhem` |
| `mayhem-keytest/` | `Projects\mayhem` |
| `banding-test/` | `Projects\banding-test` |
| `hyperwave/` | `Projects\hyperwave` |
| `model-constellations/` | `Projects\model-constellations` |
| `apps/`, `share/`, `index.html`, `404.html`, `sw.js`, `manifest.webmanifest` | `Projects\app-kit` |
| `voice-kit/` | `Projects\voice-kit` |
