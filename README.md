<h1 align="center">ベーゼ BaiserKit</h1>

<p align="center"><b>585 tools for your files in one Windows app. None of them can go online.</b></p>

<p align="center">
  <img alt="Tools: 585" src="https://img.shields.io/badge/tools-585-e5c07b?style=flat-square&labelColor=0b0e1a">
  <img alt="System: Windows" src="https://img.shields.io/badge/system-Windows-d92b6b?style=flat-square&labelColor=0b0e1a">
  <img alt="Network: only for updates" src="https://img.shields.io/badge/network-only_for_updates-e5c07b?style=flat-square&labelColor=0b0e1a">
  <img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-d92b6b?style=flat-square&labelColor=0b0e1a">
</p>

<p align="center">
  <img src="docs/home.webp" alt="The home page of BaiserKit: a place to drop a file, tools to start with, and the list of categories" width="100%">
</p>

BaiserKit converts, edits, checks and repairs files: pictures, PDFs, tables, code, text, sound and video. Everything
runs on your own PC. There is no account and no advertising. The tools can't go online, so they can't send your files
anywhere. BaiserKit goes online only to look for a new version of itself and download it, and only if you tell it to. See
[Updating and moving](#updating-and-moving).

## What it does

- **Starts from your file.** Drop a file on the home page, and BaiserKit shows tools that can open it.
- **Finds the tool.** Press **Ctrl+K** and type what you want to do.
- **Passes results on.** Click **Use in…** under a result and choose another tool. The result opens there, and you don't
  have to save it first.
- **Repeats work for you.** In the tool **Recipes**, you put several tools in a row. BaiserKit then runs them over many
  files or a whole folder. The results are new files, and your own files stay as they are.
- **Opens from Windows.** Click **Add to the right-click menu** at the bottom of the home page. After that, you can
  right-click a file or folder in Windows, choose **Open in BaiserKit** and pick a tool. Windows 11 shows the entry under
  **Show more options**.
- **Runs typed commands.** Most tools also work without the window, for example in a script. See
  [Command line](#command-line).
- **Has two looks.** Nocturne is dark and Paper is light. The **THEME** button at the top switches between them.

## The tools

| Category | Tools | Some of them |
|---|---|---|
| **Images** | 102 | Photo Editor, Image Converter, Image Compressor, Remove Background, Text from Pictures, 3D Model Viewer |
| **PDF** | 64 | PDF Editor, Merge PDFs, Split PDF, Book Maker, Sign PDF, Redact PDF, Compress PDF, Word to PDF |
| **Data** | 38 | CSV Studio, JSON Studio, CSV Chart, CSV to JSON, YAML ⇄ JSON |
| **Developer** | 87 | Regex Tester, Hash Generator, SQL Formatter, Hex Viewer, Frame Time Report |
| **Text** | 63 | Word Counter, Case Converter, Markdown Editor, Text Diff, Translation Check |
| **Design** | 25 | Color Converter, Palette Generator, Contrast Checker, SVG Optimizer, Font Inspector |
| **Files** | 30 | Recipes, Archive Browser, Batch Rename, Duplicate Files, Folder Compare, Make Patch |
| **Utilities** | 78 | Unit Converter, Scientific Calculator, Time Zone Converter, QR Code Generator, Timer |
| **Business** | 23 | Invoice Generator, Expense Report, Profit Margin, Salary Calculator |
| **Social** | 17 | Social Image Maker, YouTube Thumbnail Image, Social Character Counter, Thread Splitter |
| **Security** | 19 | Password Generator, Encrypt File, TOTP Generator, EXIF Remover |
| **Media** | 39 | Video Editor, Audio Trimmer, Video Converter, Compress Video, Screen Recorder, Loop Finder, Burn In Subtitles |

**Video Editor** and **Book Maker** aren't in version 0.1.1, which has the other 583 tools.

**Book Maker** prepares a PDF, a story from the Archive of Our Own (AO3, saved as HTML) or an EPUB for printing, folding
and binding. It makes one stapled booklet, or a thick book in several sections that you sew or glue. If your printer
prints only one side at a time, two test sheets show how it turns the paper. Then every back lands on the right front.

Some tools are made for people who translate, mod or port games:

- **Text from Pictures** reads the words in pictures and scanned PDFs. **Read Screen Text** reads them in an open window
  or on the screen. Both can read English and Japanese.
- **Translation Check** finds missing lines, lost tags such as `{name}`, and leftover Japanese in a translation.
- **Texture Viewer** opens game textures and saves them as PNG: DDS and TGA files, and raw pixels, also from PSP and 3DS
  games.
- **Loop Finder** finds where game music starts over, and can save a copy of the file with those points in it.
- **Audio Inspector** shows the loop points of WAV, AT3 and VAG files, which say where the music jumps back to repeat.
  The sound tools also open VAG files, a format of PlayStation and PSP games, if they have one channel (mono).
- **Flicker Finder** looks through numbered pictures of a game, one for each frame, for things that change for a moment
  and then change back. If the camera moves, add the same moment from another run. What flickers there too is left out.
- **File Compare** shows what changed between two files. It can compare saves or memory dumps (copies of a program's
  memory) as 32-bit numbers.
- **Make Patch** saves only what changed between two files, as a small xdelta patch. **Apply Patch** uses such a patch to
  turn the original file into the changed one.

## Screenshots

| | |
|---|---|
| ![Text from Pictures, with three lines of Japanese read from a picture](docs/text-from-pictures.webp) | ![Loop Finder, with the loop marked in the sound wave](docs/loop-finder.webp) |
| ![3D Model Viewer, showing a box with a ball on top](docs/model-viewer.webp) | ![Frame Time Report in the light theme, comparing two runs](docs/frame-time-report.webp) |

## Get it

You need 64-bit Windows 10 or 11. The download is about 210 MB, and the unpacked app takes about 480 MB, because it
brings its own browser engine. There is no installer.

1. Open the page of the [latest release](https://github.com/vVKamiVv/BaiserKit/releases/latest). Under **Assets**, click
   the file that ends in `-windows-x64.zip`, for example `BaiserKit-0.1.1-windows-x64.zip`.
2. Right-click the downloaded ZIP in File Explorer, choose **Extract All…** and pick any folder. BaiserKit can't run from
   inside the ZIP.
3. In the folder you picked, open `BaiserKit-0.1.1` (the number is the version) and start **BaiserKit.exe**.

### If Windows shows a warning

On the first start, Windows may show the message "Windows protected your PC". `BaiserKit.exe` has no digital signature,
so Windows can't tell who made it. To start BaiserKit, click **More info**, then **Run anyway**.

Before that, you can check that your ZIP is the same file as the one on the release page:

1. Download `SHA256SUMS.txt` from the same page and open it. It holds a long number, the checksum, and the name of the
   ZIP.
2. In File Explorer, open the folder with the ZIP, click the address bar, type `cmd` and press Enter. A window for typing
   commands opens, the Command Prompt.
3. Type this command and press Enter. If your ZIP has another name, type that name instead:

   ```
   certutil -hashfile BaiserKit-0.1.1-windows-x64.zip SHA256
   ```

4. Compare the number that appears with the one in `SHA256SUMS.txt`. If they differ, delete the ZIP and download it again.

### Updating and moving

BaiserKit can look for a new version and install it. This isn't in version 0.1.1 or older. The first version that has it
isn't out yet, and you will have to download that one by hand.

To update by hand, follow the steps under [Get it](#get-it) again and use the new folder. You can then delete the old one.

To let BaiserKit do it:

1. Go to **Updates** at the bottom of the home page and click **Check now**. You can also tick **Look for a new version
   each time BaiserKit starts**. The box is empty at first, so BaiserKit doesn't look until you tell it to.
2. If there is a new version, it appears near the top of the home page, with a list of what changed. Click **Download**.
   Nothing is downloaded before that. **Not now** hides the new version, and **Check now** shows it again.
3. BaiserKit downloads the file, compares it with the checksum on GitHub and unpacks it. Then click **Restart and
   update**. BaiserKit closes and opens again as the new version.

The new files go into the same folder, so your shortcuts to BaiserKit keep working. Your own files in that folder stay.
The folder keeps its name too, so the number in it may be an older one.

If another program is using one of BaiserKit's files, the update can't be installed. BaiserKit then puts all the old files
back, opens the old version and tells you why on the home page. Close the other program and click **Restart and update**
again.

An update needs about 870 MB of free space for a short time, and BaiserKit must be allowed to save files in its own
folder. If either is missing, BaiserKit tells you. You can then free some space, or update by hand.

This is the only thing BaiserKit goes online for. It asks GitHub, the website where you downloaded it. GitHub sees your
IP address, as with any download, but nothing about you or your files.

Your favourites, recipes and settings stay when you update or move the app, and so does your last edit in the Video
Editor. BaiserKit keeps them all in another folder, `%APPDATA%\BaiserKit`.

If you use the entry in the right-click menu, add it again after you move the app or update by hand into a new folder,
because it points to the old place. The button is at the bottom of the home page. After **Restart and update**, the entry
still works.

## Command line

The file `kit.exe`, next to `BaiserKit.exe`, runs tools from typed commands. Open the folder with these files in File
Explorer, click the address bar, type `cmd` and press Enter. A window for typing commands opens. Type a command there and
press Enter, for example:

```
.\kit list subtitle
.\kit help jpg-to-webp
.\kit run jpg-to-webp C:\Photos -o C:\Small
```

The first command lists the tools for subtitles. The second shows the options of one tool. The third turns every JPG in
`C:\Photos` and its subfolders into a WebP file in `C:\Small`. `.\kit` alone explains all commands. Tools with their own
screen, such as the Photo Editor, have no command.

## Good to know

- **Word to PDF** comes close to the original, but isn't identical. It leaves out charts and SmartArt, and replaces fonts
  that your PC doesn't have.
- **PowerPoint to PDF** leaves out charts, SmartArt and animations. It draws less common shapes as rectangles.
- **Edit text** in the PDF Editor covers the old words and writes new ones on top, so the old words are still in the
  file. To really remove something, use **Redact PDF**. It turns each page with a black box into a picture, so you can no
  longer select the text on that page. The file it saves has no bookmarks or attached files any more, and its form fields
  can't be filled in.
- **Video Editor** keeps your last edit when you leave its page or close BaiserKit, until you click **New video** or open
  a project. For files on your PC, it remembers only where they are. If you move or delete one, BaiserKit names it the
  next time and asks before it opens your edit without it.
- **Save project** in the Video Editor saves one `.bkvideo` file. It holds your edit and copies of all its videos,
  pictures and sounds. When you open it, BaiserKit copies these files to its own folder, `%APPDATA%\BaiserKit`, where
  they take up the same space again. It removes them when you click **New video** or open another project.
- **Limits of the Video Editor:** the finished video can be up to one hour long, and a GIF can have up to 900 pictures.
  At the same time, up to 10 videos and pictures can be on top of the main video, and up to 30 added sounds can play.
  With videos larger than 4K, it can be fewer. One subtitle file can have up to 3,000 subtitles.
- **Making an MP4 video** needs an H.264 video encoder on your PC. Without one, BaiserKit saves a WebM video instead and
  tells you.
- **Book Maker** can't get pictures that a story only links to on the internet. They are missing, and it tells you how
  many. It can't open copy-protected EPUBs. Before you print a whole book, try a few sheets with **Only these sheets**.
- **Japanese text** in pictures is read in rows from left to right. Text in columns from top to bottom is left out.

## For developers

To build the app yourself, install [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.12 or newer. The build
also uses the C# compiler that is part of Windows. Then type these commands in a Command Prompt:

```
git clone https://github.com/vVKamiVv/BaiserKit.git
cd BaiserKit
npm ci
npm run build
```

The finished app is then in `dist\BaiserKit-win32-x64`. `npm run release` builds the app too, and also puts the ZIP and
`SHA256SUMS.txt` for a release in `dist`.

After `npm ci`, `npm start` runs the app without building it. `npm test` opens every tool with sample files and compares
results with known answers. It takes about a minute on a PC with many processor cores. On a smaller PC it takes longer,
because fewer parts of the test run at once. GitHub runs the same tests on Windows for every push that changes code.

<details>
<summary><b>Where things are</b></summary>

| Place | What it holds |
|---|---|
| `main.js`, `preload.cjs` | The window, and the rules that keep the tools offline |
| `updater.js` | Finds, downloads and unpacks a new version. This is the only part that goes online |
| `cli.js`, `disk.js` | The command line, and files handed to the app |
| `src/app.js`, `src/form.js` | Home page, search and favourites, and the form that most tools use |
| `src/tools/` | The tools, one file for each category or subject |
| `src/studios/` | Tools with a screen of their own |
| `test/` | The tests, and the list of all tools |
| `build/` | The icon and the licence texts that ship with the app, `kit.cs` (the source of `kit.exe`, which runs typed commands and puts the files of an update in place), and the scripts that finish a build and pack a release |
| `.github/workflows/windows.yml` | The tests that GitHub runs on Windows |

</details>

What changed is in the [changelog](CHANGELOG.md).

## Credits

The idea for the app, and much of its list of tools, comes from the website [Jellykit](https://jellykit.site/).
BaiserKit has its own code, texts and design, and isn't connected with Jellykit.

It is built with [Electron](https://www.electronjs.org), [PDF.js](https://mozilla.github.io/pdf.js/),
[pdf-lib](https://github.com/cantoo-scribe/pdf-lib), [Mediabunny](https://mediabunny.dev),
[three.js](https://threejs.org), [7-Zip](https://www.7-zip.org), [Tesseract](https://github.com/tesseract-ocr/tesseract),
the Meiki text models by [rtr46](https://huggingface.co/rtr46) and other open source work. The file
`THIRD-PARTY-LICENCES.txt`, next to `BaiserKit.exe`, lists the libraries, fonts and text models in the app with their
licences.

## Licence

BaiserKit's own code is under the [MIT licence](LICENSE). The libraries, fonts and text models in it keep their own
licences.
