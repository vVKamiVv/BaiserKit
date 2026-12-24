// kit.exe: starts BaiserKit.exe without its window and hands on its command line unchanged.
// A batch file can't do that: there, cmd.exe acts on | > % and line breaks. npm run build compiles this with the C# compiler of Windows (build/licences.js).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading;

static class Kit {
  static int Main(string[] args) {
    string here = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
    if (args.Length == 2 && args[0] == "--swap" && Path.GetFileName(here) == ".baiserkit-update") { Swap(here, int.Parse(args[1])); return 0; }
    // The command line without its first word, which is the name of this program.
    string rest = Regex.Replace(Environment.CommandLine, "^\\s*(\"[^\"]*\"|[^\\s\"]+)+", "");
    using (Process p = Process.Start(new ProcessStartInfo(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "BaiserKit.exe"), "-- " + rest) { UseShellExecute = false })) {
      Console.CancelKeyPress += delegate { try { p.Kill(); } catch (Exception) { /* it has just ended by itself */ } };
      p.WaitForExit();
      return p.ExitCode;
    }
  }

  // updater.js starts a copy of this program in the folder .baiserkit-update. Once BaiserKit has ended, each file of the new version takes the place of the old one, and BaiserKit starts again.
  // Files change places by renaming, which is quick and needs no space. If one is in use, or Windows won't start the new version, all go back. Whatever else is in the folder of BaiserKit stays.
  // shortcut: a power cut in the split second of the renaming leaves half of each version, with the old files in "old". Worth a repair at the next start if it ever happens.
  static void Swap(string here, int id) {
    string app = Path.GetDirectoryName(here), fresh = Path.Combine(here, "new"), old = Path.Combine(here, "old"), ready = Path.Combine(here, "ready"), version = File.ReadAllText(ready);
    Stack<string[]> done = new Stack<string[]>();
    try {
      try { using (Process p = Process.GetProcessById(id)) if (!p.WaitForExit(60000)) throw new IOException("BaiserKit is still open."); } catch (ArgumentException) { /* it has ended */ }
      string[] names = Array.ConvertAll(Directory.GetFiles(fresh, "*", SearchOption.AllDirectories), f => f.Substring(fresh.Length + 1));
      foreach (string n in names) if (File.Exists(Path.Combine(app, n))) Move(Path.Combine(app, n), Path.Combine(old, n), done);
      foreach (string n in names) Move(Path.Combine(fresh, n), Path.Combine(app, n), done);
      File.Delete(ready);
      Start(app);
    } catch (Exception e) {
      while (done.Count > 0) { string[] m = done.Pop(); try { Move(m[1], m[0], null); } catch (Exception) { /* the others still have to go back */ } }
      File.WriteAllText(Path.Combine(here, "failed"), e.Message);
      File.WriteAllText(ready, version);
      Start(app);
    }
  }
  static void Start(string app) { Process.Start(new ProcessStartInfo(Path.Combine(app, "BaiserKit.exe")) { UseShellExecute = false, WorkingDirectory = app }); }

  // The last helpers of BaiserKit, or a virus scanner, may hold a file for some seconds.
  static void Move(string from, string to, Stack<string[]> done) {
    Directory.CreateDirectory(Path.GetDirectoryName(to));
    for (int i = 0; ; i++) {
      try { File.Move(from, to); break; } catch (Exception e) { if (i == 40) throw new IOException(Path.GetFileName(from) + ": " + e.Message); Thread.Sleep(250); }
    }
    if (done != null) done.Push(new string[] { from, to });
  }
}
