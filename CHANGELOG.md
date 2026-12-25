# Changelog

What changed in each release, grouped by type as in [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Version
numbers don't strictly follow [Semantic Versioning](https://semver.org): a patch release (the last number) can add small
features too.

## v0.1.3 — 2026-12-25

### Added

- **OG Image Maker:** you can choose which part of your picture stays, put the words at the top or bottom, and leave out
  the short line above the title. Before, wide pictures always lost their sides, and the words could cover a face.

### Fixed

- **Command line:** Find & Replace, Meme Generator and OG Image Maker put their sample text into the result when you left
  a text out. Find & Replace, for example, wrote "cat" for every word it found. Now the text stays empty, so Find &
  Replace without `--to` removes the words. `kit help <tool>` still shows the sample text.
- **OG Image Maker:** without a site, the code for your page says `YOUR-SITE` where your address belongs, and a message
  tells you to replace it. A site that starts with `https://` or ends with `/` works too. Before, both broke the address.

## v0.1.2 — 2026-12-24

### Added

- **Video Editor:** a new tool that joins videos and pictures into one video. On a timeline, you can cut, shorten, move,
  copy and delete them, and undo each change. Play the result first, then save it as MP4, WebM or GIF.
  - **Clips:** each video can have its own speed and volume. You can fade videos and pictures in and out, zoom in on a
    part, turn or mirror them, and change their brightness, contrast and saturation. One clip can crossfade, slide or
    wipe into the next.
  - **On top:** place videos and pictures anywhere on the main video, for example a facecam or a logo, and change their
    size. A green screen can be removed. Up to 10 can be on top at the same time.
  - **Text:** it can fade, slide or pop in and out. Subtitle files (SRT, VTT, ASS, SSA) become texts on the timeline.
  - **Sound:** one music file plays under the whole video. It can turn itself down while something else has sound. You
    can also place other sounds anywhere, up to 30 at the same time, and cut and fade each one. The timeline shows
    sound as waves.
  - **Projects:** your last edit is still there when you open the Video Editor again, even after you close BaiserKit.
    You can also save it as a project file (`.bkvideo`), which holds copies of all its videos, pictures and sounds.
- **Book Maker:** a new tool that prepares a PDF for printing, folding and binding: as one stapled booklet, or as a thick
  book in several folded sections that you sew or glue. You see the front and back of every sheet before you print. It
  adds marks for folding and binding, makes a template for the sewing holes, and evens out inner pages that would stick
  out after folding. Books that read from right to left work too.
  - **Printers that print one side at a time:** you print the fronts, turn the stack over and print the backs. Two test
    sheets show how your printer turns the paper, and BaiserKit remembers it. After that, every back is on the right
    front and the right way up.
  - **Stories:** besides PDFs, it opens the HTML files that you can download from the Archive of Our Own (AO3), and EPUBs
    without copy protection. It sets their text on book pages with page numbers, and you choose the font, letter size,
    line height and white edge.
- **GIF Maker:** single pictures can have their own time, for example to hold the last one longer. You can also put text
  on the GIF, and choose fewer colours for a smaller file.
- **Updates:** BaiserKit can now look for a new version and install it. At the bottom of the home page, click "Check now",
  or tick "Look for a new version each time BaiserKit starts", which is off at first. Nothing is downloaded before you
  click "Download". If the new version can't be put in place, you keep the old one. This is the only thing BaiserKit goes
  online for. It asks GitHub, which sees your IP address, but nothing about you or your files. Version 0.1.1 and older
  can't do this, so you have to download this version by hand.

### Fixed

- **Change Tempo, Change Pitch, Change Video Speed:** slowed sound starts closer to the right time. At a quarter of the
  speed, it could start about 0.1 seconds early.
- **Highlighting:** the selected search result, the open tab in CSV Studio, the chosen filter in the Photo Editor and the
  chosen colours in Screenshot Studio are now highlighted. Before, they looked like the others.
- **Files that can't be read:** the message now also names the file when it changes while BaiserKit reads it.
- **Subtitle files:** odd files, for example with many thousands of empty lines, no longer make BaiserKit hang.

## v0.1.1 — 2026-12-23

### Added

- **File Compare:** "32-bit numbers" compares two files, such as memory dumps or saves, number by number. It shows each
  changed one before and after, as a whole number and as a float. You can leave out values in a range, such as addresses.
- **Audio Inspector:** shows the loop points of WAV, AT3 and VAG files, which say where the music jumps back to repeat.
  For an AT3 file, it also shows what the file says about its sound, such as its length and bitrate. BaiserKit can't play
  or convert the ATRAC sound inside AT3 files.
- **VAG sounds:** the sound tools open VAG files, a format of PlayStation and PSP games, if they have one channel (mono).
  Audio Converter turns them into WAV, MP3, M4A or Opus.
- **Frame Compare:** "Ignore transparency" compares only the colours, those of see-through pixels too. The result also
  says when frames differ only in their transparency.
- **Translation Check:** for a table without column names, you can turn off "The first row has the column names". The
  first row is then checked too.
- **Log Compare:** "Ignore the folders in paths" compares logs of a program that ran from two different folders.
  `C:\Game\a.bin` then counts as `a.bin`.
- **Flicker Finder:** you can add the same moment from another run. What flickers there too is then left out, which
  helps when the camera moves. The tool also says when the scene itself is probably moving.
- **Command line:** `kit help <tool>` shows the hint of each option, and an example for options that take a long text.

### Changed

- **Command line:** `kit.exe` replaces `kit.cmd`. Commands that start with `kit` or `.\kit` work as before. Scripts that
  call `kit.cmd` by its full name have to use `kit.exe`.
- **Frame Compare:** on the command line, the exit code is now 1 when frames differ. Before, it was 0. A script that
  should go on then has to allow exit code 1, which the tool also gives when it can't compare the frames.
- **Number Bits:** the names in the result now include the number, for example `1.5 as a float` instead of `Float`. A
  script that reads them has to use the new names.
- **Command line:** if you forget `run` and type `kit <tool>`, the message now says how to write the command.
- **Make Patch:** patches are smaller, because new data that comes more than once is usually stored only once. The patch
  between two versions of a 20 MB program went from 16.4 to 10.2 MB.
- **Bit Fields:** takes values of up to 128 bits instead of 64. Zeros at the front of a hex value now count towards its
  size, so `0x0000000000000001` is a 64-bit value.

### Fixed

- **Command line:** a text with `|`, `>`, `%` or line breaks could arrive changed when PowerShell or another program
  started `kit`. It now arrives as it is. The Command Prompt itself still replaces names such as `%OS%`.
- **Long paths:** files with a path of 260 characters or more were read as empty or ended in "Error: undefined", on the
  command line and in folders opened from the right-click menu.
- **Command line:** a command that was ended while it saved left a file named `.baiserkit-…` behind. A command that saves
  to the same folder at least a day later now removes it.
- **Files that can't be read:** the message now names the file, for example when it was moved or changed after you chose
  it.
- **Tables:** a `.tsv` file with many commas in its texts was split at the commas instead of the tabs.
- **Frame Compare:** the average of a very small difference was shown as 0. When the second run starts early, the first
  run can begin with repeats of a picture from before that start. These no longer count as differences, and the result
  says how many were left out.
- **Tick boxes:** the hints under them were missing, for example in Watermark PDF.
- **Project Check:** some text with several @ signs was reported as an email address.
- **WAV files:** when Audio Trimmer and other sound tools saved a 16-bit sound as WAV, some of its values changed by the
  smallest possible step, even in parts that you didn't edit.

## v0.1.0 — 2026-12-23

### Added

- **Download:** BaiserKit is an app for 64-bit Windows 10 and 11. It comes as a ZIP, without an installer: unpack it, then
  start `BaiserKit.exe`. Windows may show a warning on the first start, because the app has no digital signature. The
  [README](https://github.com/vVKamiVv/BaiserKit#get-it) says what to do then.
- **Tools:** 583 tools for images, PDFs, data, code, text, design, files, sound and video, with calculators, invoices,
  social media pictures and security tools. They all work without the internet.
- **Home page:** drop a file to see tools that can open it. Search with Ctrl+K, and mark favourites with the star.
- **Themes:** Nocturne (dark) and Paper (light).
- **Use in…:** sends a result straight to another tool.
- **Recipes:** run several tools in a row over many files or a whole folder.
- **Open from Windows:** an optional "Open in BaiserKit" entry when you right-click a file or folder.
- **Command line:** `kit.cmd` runs most tools from a terminal or a script.
- **Text reading:** Text from Pictures and Read Screen Text read English and Japanese.
- **Game and translation tools:** Translation Check, Texture Viewer, Loop Finder, Subtitle Converter, Burn In Subtitles,
  Frame Time Report, Frame Compare, and xdelta patches with Make Patch and Apply Patch.
- **Files:** Archive Browser opens 7z, RAR, TAR and other archives, and Folder Compare shows what differs between two
  folders.
- **3D models:** a viewer for glTF, OBJ and STL that also saves pictures.
