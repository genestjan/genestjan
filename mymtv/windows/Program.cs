using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace MyMtv
{
    internal static class Program
    {
        /// <summary>Sent to every window by a second start: the running MyMTV comes to the front.</summary>
        internal static readonly int ShowMessage = RegisterWindowMessage("MyMTV.Show");

        [STAThread]
        private static void Main()
        {
            // The installer waits for this name too (AppMutex in installer.iss).
            using var one = new Mutex(true, "MyMTV.Running", out bool first);
            if (!first)
            {
                PostMessage((IntPtr)0xffff, ShowMessage, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int RegisterWindowMessage(string name);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);
    }
}
