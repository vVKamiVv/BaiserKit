// kit.exe: starts BaiserKit.exe without its window and hands on its command line unchanged.
// A batch file can't do that: there, cmd.exe acts on | > % and line breaks. npm run build compiles this with the C# compiler of Windows (build/licences.js).
using System;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;

static class Kit {
  static int Main() {
    // The command line without its first word, which is the name of this program.
    string rest = Regex.Replace(Environment.CommandLine, "^\\s*(\"[^\"]*\"|[^\\s\"]+)+", "");
    using (Process p = Process.Start(new ProcessStartInfo(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "BaiserKit.exe"), "-- " + rest) { UseShellExecute = false })) {
      Console.CancelKeyPress += delegate { try { p.Kill(); } catch (Exception) { /* it has just ended by itself */ } };
      p.WaitForExit();
      return p.ExitCode;
    }
  }
}
