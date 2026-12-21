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

    [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr handle,int attribute,ref int value,int size);
    static void ThemeCaption(Form form) {
        if(SystemInformation.HighContrast) return;
        // Unsupported DWM attributes leave the system caption unchanged.
        int dark=1, charcoal=ColorTranslator.ToWin32(form.BackColor);
        int ivory=ColorTranslator.ToWin32(Color.FromArgb(255,240,214));
        DwmSetWindowAttribute(form.Handle,20,ref dark,4);
        DwmSetWindowAttribute(form.Handle,35,ref charcoal,4);
        DwmSetWindowAttribute(form.Handle,36,ref ivory,4);
    }

    [STAThread]
    static int Main(string[] args) {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        var url = new Uri(args[0]);
        bool failed = false;
        using (var form = new Form {
            Text = "CADAVER LABS", BackColor = Color.FromArgb(26,26,28),
            Icon = new Icon(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"CADAVER.ico")),
            StartPosition = FormStartPosition.CenterScreen,
            Size = new Size(Math.Min(1440,Screen.PrimaryScreen.WorkingArea.Width),
                            Math.Min(960,Screen.PrimaryScreen.WorkingArea.Height)),
            MinimumSize = new Size(780,520)
        }) {
            form.HandleCreated += delegate { ThemeCaption(form); };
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
                    view.Dispose();
                    // pagehide normally closes the backend. A blocked file
                    // dialog or render may prevent its request loop from
                    // handling close, so bound the wait for this exact PID.
                    if(!failed && !backend.HasExited){
                        try { if(!backend.WaitForExit(2200)) backend.Kill(); }
                        catch(InvalidOperationException) {}
                        catch(System.ComponentModel.Win32Exception) {}
                    }
                }
        }
        return failed ? 1 : 0;
    }
}
