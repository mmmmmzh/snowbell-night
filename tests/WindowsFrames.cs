// A test-only WebView2 host for inspecting the final composited game surface.
// The game, bundled assets and browser options are shared with the release.
// The application never captures the desktop or stores any screenshots.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Snowbell {
    sealed partial class GameWindow {
        readonly Timer deadline = new Timer();
        protected override bool ShowWithoutActivation { get { return true; } }

        void VerifyEmbeddedGame() {
            // WebView2 suspends rendering for a hidden host. Give the test an
            // active but fully transparent surface outside the virtual desktop.
            Opacity = 0;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            var desktop = SystemInformation.VirtualScreen;
            Location = new Point(desktop.Left - Width - 100, desktop.Top - Height - 100);
            deadline.Interval = 90000;
            deadline.Tick += (s,e) => {
                Console.Error.WriteLine("Timed out capturing the WebView2 game surface.");
                ExitTest(2);
            };
            deadline.Start();
            Application.Run(this);
        }
        void ExitTest(int code) {
            deadline.Stop();
            Environment.ExitCode = code;
            Application.ExitThread();
        }

        // Use the same 60 Hz callbacks as WindowsSmoke.cs. The first part of
        // the sequence sweeps across the board and tests small aim changes.
        // The second part hits the top star and continues through a bell.
        const string Prepare = @"(() => {
            const board = document.querySelector('#board');
            let t = 1000;
            function advance() {
                for (const cb of window.pendingGameFrames.splice(0)) cb(t);
                t += 1000 / 60;
            }
            advance();
            const r = board.getBoundingClientRect();
            window.verifyFrame = n => {
                if (n < 65) {
                    const x = n < 48 ? 400 + 320 * Math.sin(n * .55) : n < 64 ? (n % 2 ? 305 : 308) : 400;
                    board.dispatchEvent(new PointerEvent('pointermove', {
                        isPrimary: true, pointerType: 'mouse',
                        clientX: r.x + r.width * x / 800, clientY: r.y + r.height * 375 / 900
                    }));
                }
                if (n === 65) {
                    for (const kind of ['keydown', 'keyup'])
                        document.body.dispatchEvent(new KeyboardEvent(kind, {key:' ', bubbles:true}));
                }
                advance();
                return Number(document.querySelector('#combo').textContent);
            };
            return [r.x / innerWidth, r.y / innerHeight, r.width / innerWidth, r.height / innerHeight];
        })()";

        async void CheckLoadedDocument(bool success) {
            try {
                if (!success) throw new InvalidOperationException("Offline game failed to load.");
                var core = browser.CoreWebView2;
                core.IsMuted = true;
                for (int i = 0; i < 100; ++i) {
                    var ready = await core.ExecuteScriptAsync("!document.querySelector('#boot') && document.fonts.status === 'loaded'");
                    if (ready == "true") break;
                    if (i == 99) throw new TimeoutException("Game assets did not become ready.");
                    await Task.Delay(100);
                }
                string result = await core.ExecuteScriptAsync(Prepare);
                var r = Array.ConvertAll(result.Trim('[',']').Split(','), s => double.Parse(s, CultureInfo.InvariantCulture));
                if (r.Length != 4 || r[2] <= 0 || r[3] <= 0)
                    throw new InvalidOperationException("Invalid playfield bounds: " + result);
                var frames = new HashSet<long>();
                const int cols = 38, rows = 44, samples = cols * rows, count = 220;
                int peak = 0, maxDark = 0;
                double dimmest = 255;
                for (int n = 0; n < count; n++) {
                    string hits = await core.ExecuteScriptAsync("verifyFrame(" + n + ")");
                    peak = Math.Max(peak, int.Parse(hits, CultureInfo.InvariantCulture));
                    await Task.Delay(10);
                    using (var stream = new MemoryStream()) {
                        await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Jpeg, stream);
                        stream.Position = 0;
                        using (var frame = new Bitmap(stream)) {
                            // Sample the interior of the board, skipping the border and launcher.
                            int dark = 0;
                            double sum = 0;
                            long hash = 0;
                            for (int i = 0; i < cols; i++) {
                                int x = (int)((r[0] + r[2] * (.085 + .83 * i / (cols - 1))) * frame.Width);
                                for (int j = 0; j < rows; j++) {
                                    int y = (int)((r[1] + r[3] * (.15 + .74 * j / (rows - 1))) * frame.Height);
                                    var pixel = frame.GetPixel(x, y);
                                    int light = Math.Max(pixel.R, Math.Max(pixel.G, pixel.B));
                                    if (light < 22) dark++;
                                    sum += light;
                                    hash = unchecked(hash * 31 + pixel.ToArgb());
                                }
                            }
                            dimmest = Math.Min(dimmest, sum / samples);
                            maxDark = Math.Max(maxDark, dark);
                            frames.Add(hash);
                            if (sum / samples < 63 || dark > .035 * samples)
                                throw new Exception("Unexpected dark frame at sample " + n);
                        }
                    }
                }
                var errors = await core.ExecuteScriptAsync("window.integrationLog");
                if (errors != "[]" || peak < 6 || frames.Count < 85)
                    throw new Exception("Incomplete motion test. Frames " + frames.Count + ", hits " + peak + ", errors " + errors);
                Console.WriteLine("PASS. WebView2 captured {0} frames, {1} distinct. Peak combo {2}, minimum brightness {3:F2}, worst dark sample count {4}/{5}.",
                    count, frames.Count, peak, dimmest, maxDark, samples);
                ExitTest(0);
            } catch (Exception e) {
                Console.Error.WriteLine(e);
                ExitTest(1);
            }
        }
    }
}
