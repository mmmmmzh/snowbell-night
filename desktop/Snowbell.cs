using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("圣诞弹珠夜")]
[assembly: AssemblyDescription("雪球大冒险 · 离线游戏")]
[assembly: AssemblyProduct("圣诞弹珠夜")]
[assembly: AssemblyVersion("1.0.2.0")]

namespace Snowbell {
    sealed partial class GameWindow : Form {
        // A stable, in-process document origin keeps the save slot independent
        // of the install location. No game requests are sent to the network.
        const string Origin = "https://snowbell.invalid/";
        readonly WebView2 browser = new WebView2();
        FormWindowState priorState;
        Rectangle priorBounds;
        bool inFullScreen;

        internal GameWindow() {
            Text = "圣诞弹珠夜";
            BackColor = Color.FromArgb(6, 24, 65);
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.CenterScreen;
            AutoScaleMode = AutoScaleMode.None;
            Size screen = Screen.PrimaryScreen.WorkingArea.Size;
            int w = (int)Math.Min(screen.Width * .89, (screen.Height - 58) * 1.64);
            ClientSize = new Size(w, w * 9 / 16);
            MinimumSize = new Size(520, 355);
            browser.DefaultBackgroundColor = BackColor;
            browser.Dock = DockStyle.Fill;
            browser.AllowExternalDrop = false;
            Controls.Add(browser);
            Shown += OnShownReady;
        }
        async void OnShownReady(object sender, EventArgs args) {
            try {
#if VERIFY
                string data = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "TemporaryProfile");
#else
                var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string data = Path.Combine(local, "SnowbellNight", "WebView");
#endif
                // Keep this game's WebView off the GPU swap chain on hybrid
                // graphics machines. No global browser or OS settings change.
                var options = new CoreWebView2EnvironmentOptions();
                options.AdditionalBrowserArguments = "--disable-gpu --disable-gpu-compositing";
                var env = await CoreWebView2Environment.CreateAsync(null, data, options);
                if (IsDisposed) return;
                await browser.EnsureCoreWebView2Async(env);
                if (IsDisposed || browser.CoreWebView2 == null) return;
                var core = browser.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.IsPinchZoomEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.IsSwipeNavigationEnabled = false;
                core.Settings.IsWebMessageEnabled = false;
                core.Settings.AreHostObjectsAllowed = false;
                core.NewWindowRequested += (s,e) => { e.Handled = true; };
                core.NavigationStarting += (s,e) => {
                    if (e.Uri != Origin && e.Uri != "about:blank") e.Cancel = true;
                };
                core.AddWebResourceRequestedFilter("https://*/*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (s,e) => {
                    if (e.Request.Uri == Origin) {
                        var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Game.html");
                        e.Response = env.CreateWebResourceResponse(stream, 200, "OK",
                            "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                    } else {
                        e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "");
                    }
                };
                core.ContainsFullScreenElementChanged += (s,e) => SetDisplay(core.ContainsFullScreenElement);
                core.NavigationCompleted += (s,e) => {
#if VERIFY
                    CheckLoadedDocument(e.IsSuccess);
#else
                    if (e.IsSuccess && !IsDisposed) browser.Focus();
#endif
                };
#if VERIFY
                await core.AddScriptToExecuteOnDocumentCreatedAsync(@"
                    window.integrationLog=[];
                    // The integration host never shows a window, so supply
                    // frames explicitly even if the runtime is occluded.
                    window.pendingGameFrames=[];
                    window.requestAnimationFrame=fn=>window.pendingGameFrames.push(fn);
                    window.addEventListener('error', e=>window.integrationLog.push(e.message));
                    window.addEventListener('unhandledrejection', e=>window.integrationLog.push(String(e.reason)));
                    console.error=(...args)=>window.integrationLog.push(args.map(String).join(' ').slice(0,350));");
#endif
                core.Navigate(Origin);
            } catch (Exception ex) {
#if VERIFY
                Console.Error.WriteLine(ex);
                ExitTest(1);
#else
                if (!IsDisposed) {
                    MessageBox.Show(this, "暂时无法启动游戏窗口。请直接用浏览器打开离线版「圣诞弹珠夜.html」。\r\n\r\n" + ex.Message,
                        Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
                    Close();
                }
#endif
            }
        }

        void SetDisplay(bool full) {
            if (inFullScreen == full || IsDisposed) return;
            inFullScreen = full;
            if (full) {
                priorState = WindowState;
                priorBounds = priorState == FormWindowState.Normal ? Bounds : RestoreBounds;
                var screen = Screen.FromControl(this);
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = screen.Bounds;
            } else {
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = priorBounds;
                WindowState = priorState;
            }
            browser.Focus();
        }

        [STAThread] static void Main() {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
#if VERIFY
            using (var test = new GameWindow()) test.VerifyEmbeddedGame();
#else
            Application.Run(new GameWindow());
#endif
        }
    }
}
