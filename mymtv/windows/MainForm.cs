using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace MyMtv
{
    /// <summary>
    /// A window around the browser version of MyMTV. The page does everything; it also keeps itself
    /// up to date and starts without internet once it has been open (its service worker).
    /// </summary>
    public sealed class MainForm : Form
    {
        private const string Home = "https://genestjanramirez.com/mymtv/watch/";
        private const string RuntimePage = "https://developer.microsoft.com/microsoft-edge/webview2/consumer/";

        private readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };
        private readonly Panel offline = new Panel { Dock = DockStyle.Fill, Visible = false };
        private bool isFull;
        private FormWindowState before;

        public MainForm()
        {
            Text = "MyMTV";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(1280, 760);
            MinimumSize = new Size(420, 560);
            BackColor = Color.Black;
            ForeColor = Color.White;
            StartPosition = FormStartPosition.CenterScreen;
            var room = Screen.PrimaryScreen?.WorkingArea.Size ?? Size;
            if (room.Width < Width || room.Height < Height) WindowState = FormWindowState.Maximized;
            BuildOffline();
            Controls.Add(web);
            Controls.Add(offline);
            Load += async (s, e) => await Start();
        }

        private async Task Start()
        {
            // Playlists, likes and the YouTube key are in here, on this computer only.
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MyMTV", "WebView2");
            try
            {
                await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, data));
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show(this, "MyMTV needs a free part of Windows called WebView2 Runtime.\n\nPress OK. A Microsoft page opens. Download and install it, then open MyMTV again.", "MyMTV");
                OpenOutside(RuntimePage);
                Close();
                return;
            }
            catch (Exception e) when (e is BadImageFormatException || e is DllNotFoundException || e is System.Runtime.InteropServices.COMException || e is UnauthorizedAccessException)
            {
                MessageBox.Show(this, "MyMTV could not start.\n\nRestart the computer and try again. If it still happens, download the newest MyMTV from the page that opens now.\n\nFor the maker: " + e.Message, "MyMTV");
                OpenOutside("https://genestjanramirez.com/mymtv/#windows");
                Close();
                return;
            }
            var core = web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.NavigationStarting += (s, e) =>
            {
                if (IsOurs(e.Uri)) return;
                e.Cancel = true;
                if (e.IsUserInitiated) OpenOutside(e.Uri);
            };
            core.NavigationCompleted += (s, e) =>
            {
                if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
                offline.Visible = !e.IsSuccess;
                web.Visible = e.IsSuccess && WindowState != FormWindowState.Minimized;
            };
            // "Open in YouTube", Find and links inside YouTube's player go to the normal browser.
            core.NewWindowRequested += (s, e) =>
            {
                e.Handled = true;
                OpenOutside(e.Uri);
            };
            core.ContainsFullScreenElementChanged += (s, e) => SetFull(core.ContainsFullScreenElement);
            core.ProcessFailed += (s, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
            };
            core.Navigate(Home);
        }

        private static bool IsOurs(string address) =>
            Uri.TryCreate(address, UriKind.Absolute, out var u) && u.Scheme == "https"
            && u.Host == "genestjanramirez.com" && u.IsDefaultPort && u.AbsolutePath.StartsWith("/mymtv/watch/", StringComparison.Ordinal);

        /// <summary>Only web pages: never a file or a program.</summary>
        private static void OpenOutside(string address)
        {
            if (!Uri.TryCreate(address, UriKind.Absolute, out var u) || u.Scheme != "https") return;
            try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); }
            catch (System.ComponentModel.Win32Exception) { /* no browser is set up */ }
        }

        private void SetFull(bool on)
        {
            if (on == isFull) return;
            isFull = on;
            if (on)
            {
                before = WindowState;
                // A maximised window keeps clear of the taskbar unless it is made normal first.
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = before;
            }
        }

        /// <summary>A minimised window hides the page, and the page then pauses: YouTube may not play out of sight.</summary>
        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            bool small = WindowState == FormWindowState.Minimized;
            if (web.CoreWebView2 == null || offline.Visible || web.Visible != small) return;
            web.Visible = !small;
            if (!small) web.Focus();
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == Program.ShowMessage)
            {
                if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9); // back to how it was
                Activate();
            }
            base.WndProc(ref m);
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int dark = 1;
            _ = DwmSetWindowAttribute(Handle, 20, ref dark, sizeof(int)); // dark title bar; older Windows ignores it
        }

        private void BuildOffline()
        {
            var text = new Label
            {
                Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter, Font = new Font("Segoe UI", 16),
                Text = "MyMTV cannot reach the internet.\nCheck your Wi-Fi, then press Try again."
            };
            var again = new Button
            {
                Dock = DockStyle.Bottom, Height = 72, Text = "Try again", Font = new Font("Segoe UI", 16, FontStyle.Bold),
                FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(0, 229, 255), ForeColor = Color.Black
            };
            again.Click += (s, e) => web.CoreWebView2?.Navigate(Home);
            offline.Controls.Add(text);
            offline.Controls.Add(again);
        }

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr window, int how);

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    }
}
