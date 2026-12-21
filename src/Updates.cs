using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

class Updates {
    public class Asset { public string name; public string digest; public long size; }
    public class Release {
        public string tag_name, body;
        public bool prerelease, draft;
        public Asset[] assets;
    }
    public class Preferences {
        public bool automatic = true, download = false, experimental = false;
    }
    const string Repo = "Kranium6000/CADAVER-Labs";
    const string Setup = "CADAVER-Labs-Setup.exe";
    static readonly JavaScriptSerializer json = new JavaScriptSerializer {MaxJsonLength=8000000};
    static readonly string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"CADAVER","Lab");
    static readonly string prefsPath = Path.Combine(root,"updates.json");
    static readonly HttpClient http = new HttpClient {Timeout=TimeSpan.FromMinutes(5)};
    readonly string version, folder;
    readonly int parent;
    readonly Form form;
    readonly CoreWebView2 web;
    Preferences prefs = new Preferences();
    Release next;
    bool running, ready;
    string status = "";
    int percent=-1;
    public static long Rank(string tag) {
        var m=Regex.Match(tag??"", @"^v(\d{1,4})\.(\d{1,4})\.(\d{1,4})(?:-(alpha|beta|rc)\.(\d{1,3}))?$");
        if (!m.Success) return -1;
        long n=0;
        for(int i=1;i<=3;i++) n=n*10000+int.Parse(m.Groups[i].Value);
        int phase=Array.IndexOf(new[]{"alpha","beta","rc",""},m.Groups[4].Value);
        return n*10000+phase*1000+(phase==3?0:int.Parse(m.Groups[5].Value));
    }
    public static Release Choose(Release[] rows,string current,bool experimental) {
        return rows.Where(r=>!r.draft && (experimental || (!r.prerelease && !r.tag_name.Contains("-"))) &&
            Rank(r.tag_name)>Rank(current)).OrderByDescending(r=>Rank(r.tag_name)).FirstOrDefault();
    }
    public static string Digest(Release item) {
        var asset=item.assets.Single(a=>a.name==Setup);
        if(asset.size<=0 || asset.size>536870912 || !Regex.IsMatch(asset.digest??"", "^sha256:[0-9a-f]{64}$"))
            throw new InvalidDataException("Missing GitHub SHA-256 digest.");
        return asset.digest.Substring(7);
    }
    public static string Hash(Stream stream) {
        using(var sha=SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
    }
    public Updates(Form owner, CoreWebView2 browser, string url, string installed, int pid) {
        form=owner; web=browser; version="v"+installed; parent=pid;
        folder=Path.Combine(root,Guid.NewGuid().ToString("N"));
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        http.DefaultRequestHeaders.UserAgent.ParseAdd("CADAVER-Labs/"+installed);
        try { prefs=json.Deserialize<Preferences>(File.ReadAllText(prefsPath))??new Preferences(); } catch {}
        web.WebMessageReceived += async (sender,e)=>{
            if (e.Source!=url) return;
            try {
                string cmd=e.TryGetWebMessageAsString();
                if (cmd=="startup") { Send(); if(prefs.automatic) await Check(false); }
                else if (cmd=="check") await Check(true);
                else if (cmd=="install" && !running && next!=null) await Install();
                else if (!running && cmd.StartsWith("prefs:")) {
                    var updated=json.Deserialize<Preferences>(cmd.Substring(6));
                    Directory.CreateDirectory(root);
                    File.WriteAllText(prefsPath,json.Serialize(updated));
                    if (updated.experimental!=prefs.experimental) {next=null;ready=false;status="Check again for this channel.";}
                    prefs=updated; Send();
                }
            } catch(Exception ex) { running=false; status=ex.Message; Send(); }
        };
        form.FormClosed += delegate {
            if (!restarting) try { File.Delete(Path.Combine(folder,Setup)); Directory.Delete(folder); } catch {}
        };
    }
    bool restarting;
    void Send() {
        if(form.IsDisposed) return;
        web.PostWebMessageAsJson(json.Serialize(new {version,prefs,running,status,ready,percent,
            tag=next==null?"":next.tag_name,notes=next==null?"":next.body}));
    }
    async Task Check(bool manual) {
        if(running) return;
        running=true; percent=-1; status="Checking GitHub…"; Send();
        try {
            var raw=await http.GetStringAsync("https://api.github.com/repos/"+Repo+"/releases?per_page=100");
            var candidate=Choose(json.Deserialize<Release[]>(raw),version,prefs.experimental);
            if(candidate==null || next==null || Digest(candidate)!=Digest(next)) ready=false;
            next=candidate;
            status=next==null?"Up to date":ready?"Downloaded and verified":"Update available";
            if(next!=null && prefs.download && !ready) await Download();
        } catch(HttpRequestException) {
            status="Cannot reach public releases. Check network and GitHub access.";
        } catch(Exception ex) { status=ex.Message; }
        finally {running=false;Send();}
    }
    async Task Download() {
        ready=false; percent=-1;
        var expected=Digest(next);
        var url="https://github.com/"+Repo+"/releases/download/"+next.tag_name+"/";
        status="Checking checksum…"; Send();
        var sum=(await http.GetStringAsync(url+"SHA256SUMS.txt")).Trim();
        if(sum!=expected+"  "+Setup) throw new InvalidDataException("Release checksum mismatch.");
        Directory.CreateDirectory(folder);
        var file=Path.Combine(folder,Setup);
        status="Downloading…"; percent=0; Send();
        using(var response=await http.GetAsync(url+Setup,HttpCompletionOption.ResponseHeadersRead)) {
            response.EnsureSuccessStatusCode();
            var length=next.assets.Single(a=>a.name==Setup).size;
            using(var input=await response.Content.ReadAsStreamAsync())
            using(var output=File.Create(file)) {
                byte[] buf=new byte[131072]; int count,prev=-1;
                while((count=await input.ReadAsync(buf,0,buf.Length))>0) {
                    if(output.Position+count>length) throw new InvalidDataException("Unexpected file size.");
                    await output.WriteAsync(buf,0,count);
                    int pct=(int)(output.Position*100/length);
                    if(pct!=prev) {percent=pct; status="Downloading "+pct+"%"; Send(); prev=pct;}
                }
                if(output.Position!=length) throw new InvalidDataException("Incomplete download.");
            }
        }
        percent=-1; status="Verifying installer…"; Send();
        var actual=await Task.Run(()=>{using(var input=File.OpenRead(file)) return Hash(input);});
        if(actual!=expected) {File.Delete(file); throw new InvalidDataException("Installer checksum mismatch.");}
        ready=true; status="Downloaded and verified";
    }
    internal static bool SameInstallation(string path, string folder) {
        string exe=Path.GetFileName(path);
        if(!String.Equals(exe,"cadaver.exe",StringComparison.OrdinalIgnoreCase) &&
           !String.Equals(exe,"Window.exe",StringComparison.OrdinalIgnoreCase)) return false;
        return String.Equals(Path.GetFullPath(path),Path.GetFullPath(Path.Combine(folder,exe)),StringComparison.OrdinalIgnoreCase);
    }
    string OtherInstance() {
        int self=Process.GetCurrentProcess().Id;
        string found=null;
        foreach(string name in new[]{"cadaver","Window"}) {
            foreach(var p in Process.GetProcessesByName(name)) using(p) {
                if(p.Id==self || p.Id==parent || found!=null) continue;
                try {
                    string path=p.MainModule.FileName;
                    if(SameInstallation(path,AppDomain.CurrentDomain.BaseDirectory) && !p.HasExited)
                        found=(String.Equals(name,"Window",StringComparison.OrdinalIgnoreCase)?"CADAVER Labs window":"CADAVER Labs backend")+" (PID "+p.Id+")";
                } catch(InvalidOperationException) {
                    // Process exited while enumerating.
                } catch(System.ComponentModel.Win32Exception) {
                    // An inaccessible process cannot be attributed to this installation by name.
                }
            }
        }
        return found;
    }
    async Task Install() {
        running=true; percent=-1; status=ready?"Preparing restart…":"Preparing update…"; Send();
        try {
            if(!ready) await Download();
            if(form.IsDisposed) return;
            string other=OtherInstance();
            if(other!=null) {
                await Task.Delay(3000);
                if(form.IsDisposed)return;
                other=OtherInstance();
                if(other!=null)throw new Exception("Another CADAVER Labs instance is running · "+other+". Close that instance, keep this window open and retry.");
            }
            status="Restarting CADAVER Labs…"; Send();
            string helper=Path.Combine(folder,"Restart.exe");
            File.Copy(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Restart.exe"),helper,true);
            var result=await web.ExecuteScriptAsync("window.cadaverCheckpoint || ''");
            var id=json.Deserialize<string>(result);
            if(!Regex.IsMatch(id??"","^[0-9a-f]{32}$")) throw new Exception("Save session first. Please retry.");
            Process.Start(new ProcessStartInfo(helper, parent+" "+Process.GetCurrentProcess().Id+" "+Digest(next)+" "+id) {
                UseShellExecute=false, WorkingDirectory=folder
            });
            restarting=true;
            form.Close();
        } finally { running=false; if(!restarting) Send(); }
    }
}
