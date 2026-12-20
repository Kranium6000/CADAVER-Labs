using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("CADAVER Labs Window")]
[assembly: System.Reflection.AssemblyProduct("CADAVER Labs")]
static class Window {
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [STAThread]
    static int Main(string[] args) {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        var url = new Uri(args[0]);
        bool failed = false;
        using (var form = new Form {
            Text = "CADAVER LABS", BackColor = Color.FromArgb(21,21,21),
            Icon = new Icon(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"CADAVER.ico")),
            StartPosition = FormStartPosition.CenterScreen,
            Size = new Size(Math.Min(1440,Screen.PrimaryScreen.WorkingArea.Width),
                            Math.Min(960,Screen.PrimaryScreen.WorkingArea.Height)),
            MinimumSize = new Size(780,520)
        }) {
            var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = form.BackColor };
            form.Controls.Add(view);
            form.Shown += async delegate {
                try {
                    await view.EnsureCoreWebView2Async(null);
                    if (form.IsDisposed) return;
                    var web = view.CoreWebView2;
                    web.Settings.IsStatusBarEnabled = false;
                    web.Settings.AreBrowserAcceleratorKeysEnabled = false;
                    web.Settings.AreDefaultContextMenusEnabled = false;
                    web.Settings.IsZoomControlEnabled = false;
                    web.DocumentTitleChanged += delegate { form.Text = web.DocumentTitle; };
                    web.NavigationStarting += (s,e) => e.Cancel = e.Uri != url.AbsoluteUri;
                    web.NewWindowRequested += (s,e) => e.Handled = true;
                    new Updates(form, web, url.AbsoluteUri, args[1], int.Parse(args[2]));
                    string language = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
                    await web.AddScriptToExecuteOnDocumentCreatedAsync("window.windowsLanguage='" + (language == "sv" ? "sv" : "en") + "';");
                    web.Navigate(url.AbsoluteUri);
                    view.Focus();
                } catch {
                    if (!form.IsDisposed) { failed = true; form.Close(); }
                }
            };
            // The UI cannot serve a project once its local backend exits.
            System.Diagnostics.Process backend;
            try { backend=System.Diagnostics.Process.GetProcessById(int.Parse(args[2])); }
            catch(ArgumentException) { return 1; }
            using(backend)
                using(var monitor=new Timer { Interval=1500 }) {
                    monitor.Tick+=delegate { if(backend.HasExited) { monitor.Stop(); form.Close(); } };
                    monitor.Start();
                    Application.Run(form);
                }
        }
        return failed ? 1 : 0;
    }
}
