using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace YanluLauncher
{
    static class Program
    {
        static string logPath;

        static void Log(string msg)
        {
            try
            {
                File.AppendAllText(logPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + msg + "\r\n", new UTF8Encoding(false));
            }
            catch { }
        }

        static bool TryWritable(string dir)
        {
            try
            {
                Directory.CreateDirectory(dir);
                string p = Path.Combine(dir, ".yanlu-write-probe-" + Process.GetCurrentProcess().Id);
                File.WriteAllText(p, "ok");
                File.Delete(p);
                return true;
            }
            catch { return false; }
        }

        static string PickUserData(string exeDir)
        {
            string env = Environment.GetEnvironmentVariable("YANLU_USER_DATA_DIR");
            if (!string.IsNullOrEmpty(env) && TryWritable(env)) return env;
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string[] cands = new string[] {
                Path.Combine(appData, "言录"),
                Path.Combine(exeDir, "user-data"),
                Path.Combine(Path.GetTempPath(), "yanlu-user-data")
            };
            foreach (string c in cands) if (TryWritable(c)) return c;
            return null;
        }

        static string Quote(string s)
        {
            if (s.Length > 0 && s.IndexOfAny(new char[] { ' ', '\t', '"' }) < 0) return s;
            StringBuilder sb = new StringBuilder("\"");
            int bs = 0;
            foreach (char c in s)
            {
                if (c == '\\') { bs++; continue; }
                if (c == '"') { sb.Append('\\', bs * 2 + 1); sb.Append('"'); bs = 0; continue; }
                if (bs > 0) { sb.Append('\\', bs); bs = 0; }
                sb.Append(c);
            }
            sb.Append('\\', bs * 2); sb.Append('"');
            return sb.ToString();
        }

        [STAThread]
        static int Main(string[] args)
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            logPath = Path.Combine(exeDir, "yanlu-launcher.log");
            try
            {
                if (!TryWritable(exeDir)) logPath = Path.Combine(Path.GetTempPath(), "yanlu-launcher.log");
            }
            catch { }
            try
            {
                string runtime = Path.Combine(exeDir, "言录-runtime.exe");
                if (!File.Exists(runtime)) runtime = Path.Combine(exeDir, "electron.exe");
                if (!File.Exists(runtime))
                {
                    MessageBox.Show("未找到运行时文件：言录-runtime.exe\n请确认整个目录已完整解压。", "言录");
                    return 2;
                }
                string ud = PickUserData(exeDir);
                string readyMarker = ud != null ? Path.Combine(ud, ".yanlu-ready") : null;
                string extra = "";
                foreach (string a in args) extra += " " + Quote(a);
                string udArg = ud != null ? " --user-data-dir=" + Quote(ud) : "";
                Log("launcher start; exeDir=" + exeDir + "; userData=" + (ud ?? "(default)") + "; args=" + string.Join(" ", args));

                string[][] attempts = new string[][] {
                    new string[] { "" },
                    new string[] { " --no-sandbox" },
                    new string[] { " --no-sandbox --disable-gpu --disable-features=NetworkServiceSandbox" }
                };
                for (int i = 0; i < attempts.Length; i++)
                {
                    // v1.0.2: 每次尝试前清掉上一次运行残留的 .yanlu-ready。
                    // 否则第一次尝试失败（受限环境常见）后，会误把旧标记当成成功而直接退出。
                    if (readyMarker != null) { try { if (File.Exists(readyMarker)) { File.Delete(readyMarker); Log("cleared stale ready marker before attempt " + (i + 1)); } } catch { } }
                    DateTime attemptStart = DateTime.UtcNow;
                    string arguments = (udArg + attempts[i][0] + extra).Trim();
                    ProcessStartInfo psi = new ProcessStartInfo(runtime, arguments);
                    psi.UseShellExecute = false;
                    psi.WorkingDirectory = exeDir;
                    psi.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
                    Process p = Process.Start(psi);
                    Log("attempt " + (i + 1) + " started pid=" + p.Id + " args=" + arguments);
                    int waited = 0;
                    bool exited = false;
                    while (waited < 8000)
                    {
                        Thread.Sleep(250);
                        waited += 250;
                        if (p.HasExited) { exited = true; break; }
                    }
                    if (!exited)
                    {
                        Log("attempt " + (i + 1) + " alive after " + waited + "ms - treating as success");
                        return 0;
                    }
                    int code = p.ExitCode;
                    Log("attempt " + (i + 1) + " exited code=" + code + " after " + waited + "ms");
                    if (code == 42) { Log("another instance is already running - success"); return 0; }
                    if (code == 0) { Log("runtime exited cleanly - success"); return 0; }
                    Thread.Sleep(400);
                    if (readyMarker != null && File.Exists(readyMarker))
                    {
                        DateTime mt = File.GetLastWriteTimeUtc(readyMarker);
                        if (mt >= attemptStart.AddSeconds(-1))
                        {
                            Log("fresh ready marker present after exit - success");
                            return 0;
                        }
                        Log("ignore stale ready marker from " + mt.ToString("o"));
                    }
                }
                Log("all attempts failed");
                MessageBox.Show("言录启动失败：已尝试普通模式与兼容模式（--no-sandbox）。\n\n请把下面这个日志文件发给开发者：\n" + logPath, "言录 · 启动失败");
                return 1;
            }
            catch (Exception ex)
            {
                Log("FATAL " + ex);
                try { MessageBox.Show("言录启动失败：" + ex.Message + "\n日志：" + logPath, "言录"); } catch { }
                return 1;
            }
        }
    }
}
