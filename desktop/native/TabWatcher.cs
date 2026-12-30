using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace PrioTabWatcher
{
    internal static class Program
    {
        private const int VK_TAB = 0x09;
        private const int VK_MENU = 0x12; // Alt

        [DllImport("user32.dll")]
        private static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        private static bool IsLeagueForeground()
        {
            IntPtr hwnd = GetForegroundWindow();
            if (hwnd == IntPtr.Zero) return false;
            int len = GetWindowTextLength(hwnd);
            if (len <= 0) return false;
            StringBuilder sb = new StringBuilder(len + 1);
            GetWindowText(hwnd, sb, sb.Capacity);
            string title = sb.ToString();
            return title.IndexOf("League of Legends", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private static int Main(string[] args)
        {
            bool anyWindow = false;
            foreach (string arg in args)
            {
                if (string.Equals(arg, "--any-window", StringComparison.OrdinalIgnoreCase))
                {
                    anyWindow = true;
                }
            }

            bool running = true;
            Thread stdinWatcher = new Thread(() =>
            {
                try
                {
                    while (Console.In.ReadLine() != null)
                    {
                        // Esperar cierre de stdin del proceso padre
                    }
                }
                catch
                {
                    // Ignorar
                }
                running = false;
            });
            stdinWatcher.IsBackground = true;
            stdinWatcher.Start();

            bool lastActive = false;
            while (running)
            {
                bool tabDown = (GetAsyncKeyState(VK_TAB) & 0x8000) != 0;
                bool altDown = (GetAsyncKeyState(VK_MENU) & 0x8000) != 0;
                bool active = tabDown && !altDown && (anyWindow || IsLeagueForeground());

                if (active != lastActive)
                {
                    lastActive = active;
                    Console.WriteLine(active ? "1" : "0");
                    Console.Out.Flush();
                }

                Thread.Sleep(25);
            }

            return 0;
        }
    }
}
