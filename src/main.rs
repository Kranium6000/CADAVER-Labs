#![cfg_attr(windows, windows_subsystem = "windows")]
mod lab;
mod package;
mod capture;
use serde_json::{json, Value};
use std::{
    collections::hash_map::RandomState,
    fs,
    hash::{BuildHasher, Hasher},
    io::Read,
    path::PathBuf,
    process::Command,
    time::{Duration, Instant},
};
use tiny_http::{Header, Response, Server};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
fn command(p: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(p);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x08000000);
    }
    c
}
// The backend owns only its own helpers. Windows terminates every process
// in this job when the last handle closes (including a crash or forced exit).
// The native window, browser and external slicers explicitly break away.
#[cfg(windows)]
fn own_process_tree() -> Result<()> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::JobObjects::*;
    use windows_sys::Win32::System::Threading::GetCurrentProcess;
    unsafe {
        let job=CreateJobObjectW(std::ptr::null(),std::ptr::null());
        if job.is_null(){return Err(std::io::Error::last_os_error().into());}
        let mut limits:JOBOBJECT_EXTENDED_LIMIT_INFORMATION=std::mem::zeroed();
        limits.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE|JOB_OBJECT_LIMIT_BREAKAWAY_OK;
        if SetInformationJobObject(job,JobObjectExtendedLimitInformation,
                &limits as *const _ as *const _,std::mem::size_of_val(&limits) as u32)==0
            || AssignProcessToJobObject(job,GetCurrentProcess())==0 {
            let error=std::io::Error::last_os_error();
            CloseHandle(job);
            return Err(error.into());
        }
        // Keep this non-inheritable kernel handle for the life of the backend.
    }
    Ok(())
}
fn detached_command(p:impl AsRef<std::ffi::OsStr>)->Command{
    #[allow(unused_mut)]
    let mut c=Command::new(p);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x01000000); // CREATE_BREAKAWAY_FROM_JOB
    }
    c
}
fn stop_child(child:&mut std::process::Child){
    use std::process::Stdio;
    if !matches!(child.try_wait(),Ok(Some(_))){
        #[cfg(windows)]
        if let Some(root)=std::env::var_os("SystemRoot"){
            let _=command(PathBuf::from(root).join("System32/taskkill.exe"))
                .args(["/T","/F","/PID"]).arg(child.id().to_string())
                .stdout(Stdio::null()).stderr(Stdio::null()).status();
        }
        let _=child.kill();
    }
    let _=child.wait();
}
fn effects_path() -> PathBuf {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir).join("CADAVER").join("effects.json")
}
fn home() -> PathBuf {
    std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_owned()
}
fn nonce() -> String {
    format!(
        "{:016x}{:016x}",
        RandomState::new().build_hasher().finish(),
        RandomState::new().build_hasher().finish()
    )
}
#[cfg(windows)]
mod dialog;
#[cfg(windows)]
use dialog::pick;
#[cfg(not(windows))]
fn pick(_: &str, _: &str, _: &str, _: bool) -> Result<PathBuf> {
    Err("File picker requires Windows".into())
}
// A cancellation can arrive before its preview is dequeued. Keep only recent
// tickets and scope them to the window. Exports never consult this queue.
type Stops = std::sync::Arc<std::sync::Mutex<std::collections::VecDeque<(String, String)>>>;
fn take_stop(stops: &Stops, window: &str, ticket: &str) -> bool {
    let mut list = stops.lock().unwrap();
    if let Some(i) = list.iter().position(|(w,t)| w == window && t == ticket) {
        list.remove(i);
        return true;
    }
    false
}

fn preview_output(c: &mut Command, mut stop: impl FnMut() -> bool) -> Result<std::process::Output> {
    use std::process::Stdio;
    if stop() { return Err("Preview superseded".into()); }
    let mut child = c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn()?;
    // Drain diagnostics while polling so large OpenSCAD logs cannot block exit.
    let mut pipe = child.stderr.take().unwrap();
    let reader = std::thread::spawn(move || {
        let mut bytes = Vec::new();
        pipe.read_to_end(&mut bytes).map(|_| bytes)
    });
    let status = loop {
        if let Some(status) = child.try_wait()? { break status; }
        if stop() {
            // openscad.com can launch openscad.exe on Windows.
            #[cfg(windows)]
            if let Some(root) = std::env::var_os("SystemRoot") {
                let _ = command(PathBuf::from(root).join("System32/taskkill.exe"))
                    .args(["/T","/F","/PID"]).arg(child.id().to_string())
                    .stdout(Stdio::null()).stderr(Stdio::null()).status();
            }
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader.join();
            return Err("Preview superseded".into());
        }
        std::thread::sleep(Duration::from_millis(12));
    };
    let stderr = reader.join().map_err(|_| "Reading OpenSCAD diagnostics failed")??;
    Ok(std::process::Output { status, stderr, stdout: Vec::new() })
}

struct Project {
    native: Option<std::process::Child>,
    stops: Stops,
    window: String,
    path: PathBuf,
    last: Option<PathBuf>,
    resume: Option<Value>,
}
// Keep paths on this PC. Only entries from the saved list can be reopened.
fn recent_projects(current: Option<&PathBuf>) -> Vec<PathBuf> {
    let index = effects_path().with_file_name("labs-projects.json");
    let mut list: Vec<PathBuf> = fs::read(&index).ok()
        .and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    let sample = home().join("Tray.scad");
    list.retain(|p| p != &sample && p.is_absolute() &&
        p.extension().and_then(|e|e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("scad")));
    if let Some(path) = current.filter(|p| **p != sample) {
        list.retain(|p| p != path);
        list.insert(0,path.clone());
        let tmp = index.with_extension(format!("{}.tmp",nonce()));
        if let Ok(bytes) = serde_json::to_vec(&list) {
            let _ = fs::create_dir_all(index.parent().unwrap());
            if fs::write(&tmp,bytes).and_then(|_|fs::rename(&tmp,&index)).is_err(){
                let _ = fs::remove_file(tmp);
            }
        }
    }
    list
}
fn catalog_path() -> PathBuf { effects_path().with_file_name("labs-catalog.json") }
fn catalog() -> Result<Value> {
    let p=catalog_path();
    if !p.exists(){return Ok(json!({}));}
    let value:Value=serde_json::from_slice(&fs::read(p)?)?;
    if !value.is_object(){return Err("Invalid project catalog".into());}
    Ok(value)
}
fn write_catalog(value:&Value)->Result<()> {
    let p=catalog_path();
    fs::create_dir_all(p.parent().unwrap())?;
    let tmp=p.with_extension(format!("{}.tmp",nonce()));
    fs::write(&tmp,serde_json::to_vec(value)?)?;
    fs::rename(&tmp,&p).or_else(|e|{let _=fs::remove_file(&tmp);Err(e)})?;
    Ok(())
}
fn catalog_name(p:&PathBuf,meta:&Value)->String {
    meta["name"].as_str().filter(|s|!s.is_empty()).map(str::to_owned)
        .unwrap_or_else(||p.file_stem().unwrap_or_default().to_string_lossy().into_owned())
}
fn valid_alias(name:&str)->bool {
    !name.is_empty() && name.chars().count()<=80 && !name.ends_with('.') && !name.ends_with(' ') &&
        !name.chars().any(|c|c.is_control() || r#"<>:"/\|?*"#.contains(c)) &&
        !matches!(name.split('.').next().unwrap_or("").to_ascii_uppercase().as_str(),
          "CON"|"PRN"|"AUX"|"NUL"|"COM1"|"COM2"|"COM3"|"COM4"|"COM5"|"COM6"|"COM7"|"COM8"|"COM9"|"LPT1"|"LPT2"|"LPT3"|"LPT4"|"LPT5"|"LPT6"|"LPT7"|"LPT8"|"LPT9")
}
fn source_revision(path:&std::path::Path)->Result<String>{
    let m=fs::metadata(path)?;
    Ok(format!("{:?}-{}",m.modified()?,m.len()))
}
fn catalog_entry(p:&PathBuf)->Value {
    catalog().ok().and_then(|v|v.get(p.to_string_lossy().as_ref()).cloned()).unwrap_or_default()
}
fn project_labels(value:&Value)->Result<Vec<String>>{
    let arr=value.as_array().ok_or("Invalid project labels")?;
    if arr.len()>6{return Err("Use up to six project labels".into());}
    let mut labels:Vec<String>=Vec::new();
    for entry in arr{
        let text=entry.as_str().ok_or("Invalid project label")?.trim();
        if text.is_empty() || text.chars().count()>24 || text.chars().any(|c|c.is_control()) {
            return Err("Labels must contain 1–24 characters".into());
        }
        if labels.iter().any(|s|s.to_lowercase()==text.to_lowercase()){return Err("Duplicate project label".into());}
        labels.push(text.to_owned());
    }
    Ok(labels)
}
fn project_card(p:&PathBuf,meta:&Value) -> Value {
    let dir=lab::project_dir(p).ok();
    let mut files=vec![p.clone(),p.with_extension("cadaver.json")];
    let mut image=None;
    if let Some(dir)=dir {
        let thumb=dir.join("preview.jpg.txt");
        if let Ok(entries)=fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let file=entry.path();
                if matches!(file.extension().and_then(|e|e.to_str()),Some("json"|"photo"|"state")) {
                    files.push(file);
                }
            }
        }
        if fs::metadata(&thumb).is_ok_and(|m|m.len()<=80000) {
            image=fs::read_to_string(thumb).ok().filter(|s|s.starts_with("data:image/jpeg;base64,/9j/"));
        }
    }
    let edited=files.iter().filter_map(|f|fs::metadata(f).ok()?.modified().ok()).max()
        .and_then(|t|t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d|d.as_millis() as u64);
    json!({"id":p,"name":catalog_name(p,meta),"image":image,"edited":edited,
        "archived":meta["archived"]==true,"favorite":meta["favorite"]==true,
        "labels":project_labels(&meta["labels"]).unwrap_or_default(),"available":p.is_file()})
}
fn project_list(current: Option<&PathBuf>) -> Value {
    let data=catalog().unwrap_or_default();
    Value::Array(recent_projects(current).iter().map(|p|project_card(p,&data[p.to_string_lossy().as_ref()])).collect())
}
fn duplicate_project(src:&PathBuf,dest:&PathBuf)->Result<()> {
    use std::io::Write;
    if !src.is_file() || dest.extension().and_then(|e|e.to_str()).is_none_or(|e|!e.eq_ignore_ascii_case("scad")) ||
       src.parent().ok_or("Invalid source")?.canonicalize()?!=dest.parent().ok_or("Invalid destination")?.canonicalize()? {
        return Err("Choose a new SCAD filename in the same folder".into());
    }
    let side=dest.with_extension("cadaver.json");
    if side.exists(){return Err("A variant file already exists at that location".into());}
    let old_data=lab::project_dir(src)?;
    let mut created=fs::OpenOptions::new().write(true).create_new(true).open(dest)?;
    let mut new_data=None;
    let mut created_side=false;
    let result=(||->Result<()> {
        created.write_all(&fs::read(src)?)?;
        created.sync_all()?;
        let dir=lab::project_dir(dest)?;
        if dir.exists(){return Err("Project data already exists at that location".into());}
        fs::create_dir_all(dir.parent().unwrap())?;
        fs::create_dir(&dir)?;
        new_data=Some(dir.clone());
        let old_side=src.with_extension("cadaver.json");
        if old_side.exists(){
            let mut out=fs::OpenOptions::new().write(true).create_new(true).open(&side)?;
            created_side=true;out.write_all(&fs::read(old_side)?)?;
        }
        if old_data.exists(){
            for entry in fs::read_dir(old_data)?{
                let entry=entry?;
                if !entry.file_type()?.is_file(){continue;}
                let p=entry.path();let target=dir.join(entry.file_name());
                match p.extension().and_then(|e|e.to_str()){
                    Some("json")=>{
                        let mut row:Value=serde_json::from_slice(&fs::read(&p)?)?;
                        if let Some(obj)=row.as_object_mut(){obj.remove("thread");}
                        fs::write(target,serde_json::to_vec(&row)?)?;
                    }
                    Some("photo"|"wav"|"track"|"speech"|"review")=>{fs::copy(p,target)?;}
                    _ if entry.file_name()=="workflow.state" || entry.file_name()=="preview.jpg.txt"=>{fs::copy(p,target)?;}
                    _=>{},
                }
            }
        }
        Ok(())
    })();
    drop(created);
    if result.is_err(){
        if let Some(dir)=new_data{let _=fs::remove_dir_all(dir);}
        if created_side{let _=fs::remove_file(side);}
        let _=fs::remove_file(dest);
    }
    result
}
impl Project {
    fn side(&self) -> PathBuf {
        self.path.with_extension("cadaver.json")
    }
    fn revision(&self) -> Result<String> {
        source_revision(&self.path)
    }
    fn api(&mut self, route: &str, v: Value) -> Result<Vec<u8>> {
        let swedish=v["uiLanguage"]=="sv";
        match route {
            "project-manage" => {
                let wanted=PathBuf::from(v["id"].as_str().ok_or("Missing project")?);
                let path=recent_projects(None).into_iter().find(|p|*p==wanted).ok_or("Unknown project")?;
                match v["action"].as_str().unwrap_or("") {
                    "rename" | "archive" | "favorite" | "labels" => {
                        let key=path.to_str().ok_or("Invalid project path")?;
                        let mut data=catalog()?;
                        if !data[key].is_object(){data[key]=json!({});}
                        if v["action"]=="rename" {
                            let label=v["name"].as_str().unwrap_or("").trim();
                            if !valid_alias(label){return Err("Invalid project name".into());}
                            data[key]["name"]=json!(label);
                        }else if v["action"]=="archive"{
                            data[key]["archived"]=json!(v["archived"].as_bool().ok_or("Invalid archive state")?);
                        }else if v["action"]=="favorite"{
                            data[key]["favorite"]=json!(v["favorite"].as_bool().ok_or("Invalid favorite state")?);
                        }else{
                            data[key]["labels"]=json!(project_labels(&v["labels"])?);
                        }
                        write_catalog(&data)?;
                    }
                    "duplicate" => {
                        let suggested=path.with_file_name(format!("{} copy.scad",path.file_stem().unwrap_or_default().to_string_lossy()));
                        let dest=pick(&self.window,"new",&suggested.to_string_lossy(),swedish)?;
                        duplicate_project(&path,&dest)?;
                        recent_projects(Some(&dest));
                    }
                    _=>return Err("Unknown project action".into()),
                }
                Ok(serde_json::to_vec(&json!({"projects":project_list(None)}))?)
            }
            "thumbnail" => {
                if self.path.as_os_str().is_empty() || v["id"].as_str()!=self.path.to_str(){
                    return Err("Project changed".into());
                }
                let data=v["image"].as_str().ok_or("Missing preview")?;
                if data.len()>80000 || !data.starts_with("data:image/jpeg;base64,/9j/") ||
                    !data[23..].bytes().all(|c|c.is_ascii_alphanumeric() || b"+/=".contains(&c)){
                    return Err("Invalid preview".into());
                }
                let dir=lab::project_dir(&self.path)?;
                fs::create_dir_all(&dir)?;
                let tmp=dir.join(nonce());
                fs::write(&tmp,data)?;
                fs::rename(tmp,dir.join("preview.jpg.txt"))?;
                Ok(b"{}".to_vec())
            }
            "locale" => {
                let mode = v["mode"].as_str().unwrap_or("");
                if !matches!(mode, "system" | "en" | "sv") { return Err("Invalid language".into()); }
                let path = effects_path().with_file_name("language.txt");
                fs::create_dir_all(path.parent().unwrap())?;
                fs::write(path, mode)?;
                Ok(b"{}".to_vec())
            }
            "effects" => {
                let path = effects_path();
                let data = serde_json::to_vec(&v)?;
                if !v.is_object() || data.len() > 4096 { return Err("Invalid effects settings".into()); }
                fs::create_dir_all(path.parent().unwrap())?;
                fs::write(path, data)?;
                Ok(b"{}".to_vec())
            }
            "home" | "init" if route=="home" || self.path.as_os_str().is_empty() => {
                capture::close();
                self.path.clear();
                self.last=None;
                self.resume=None;
                let effects=fs::read(effects_path()).ok()
                    .and_then(|b|serde_json::from_slice::<Value>(&b).ok()).unwrap_or_default();
                Ok(serde_json::to_vec(&json!({"welcome":true,"name":"","variants":{},
                    "code":"// CADAVER LABS blank project","projects":project_list(None),
                    "locale":fs::read_to_string(effects_path().with_file_name("language.txt")).unwrap_or_default(),
                    "effects":effects}))?)
            }
            "pack-export" => {
                if !self.path.is_file(){return Err("Open a project first".into());}
                let name=self.path.with_extension("cadaverproject");
                let dest=pick(&self.window,"pack-save",&name.to_string_lossy(),swedish)?;
                package::export(&self.path,&dest)?;
                Ok(serde_json::to_vec(&json!({"saved":dest}))?)
            }
            "open" | "init" | "new" | "recent" | "pack-import" => {
                let p = if route=="pack-import" {
                    let source=pick(&self.window,"pack-open","",swedish)?;
                    let suggested=source.with_file_name(format!("{} restored.scad",source.file_stem().unwrap_or_default().to_string_lossy()));
                    let dest=pick(&self.window,"new",&suggested.to_string_lossy(),swedish)?;
                    package::import(&source,&dest)?;
                    dest
                } else if route=="new" {
                    let title=v["title"].as_str().unwrap_or("").trim();
                    let suggested=if title.is_empty() || title.len()>320 ||
                        title.chars().any(|c|c.is_control() || r#"<>:"/\|?*"#.contains(c)) {
                        String::new()
                    } else { format!("{title}.scad") };
                    let path=pick(&self.window,"new",&suggested,swedish)?;
                    if !path.to_string_lossy().to_lowercase().ends_with(".scad") || path.with_extension("cadaver.json").exists(){
                        return Err("Choose a new .scad filename".into());
                    }
                    let mut f=fs::File::create_new(&path).map_err(|_|"Choose a new writable filename")?;
                    std::io::Write::write_all(&mut f,b"// CADAVER LABS blank project")?;
                    path
                } else if route=="recent" {
                    let wanted=PathBuf::from(v["id"].as_str().ok_or("Missing project")?);
                    recent_projects(None).into_iter().find(|p|*p==wanted)
                        .filter(|p|p.is_file()).ok_or("Project unavailable. Locate the file using Import .scad.")?
                } else if route == "open" {
                    pick(&self.window, "open", "",swedish)?
                } else {
                    self.path.clone()
                };
                let code = fs::read_to_string(&p)?;
                let side = p.with_extension("cadaver.json");
                let presets: Value = if side.exists() {
                    serde_json::from_slice(&fs::read(side)?)?
                } else {
                    json!({})
                };
                if !presets.is_object() {
                    return Err("Invalid variant file".into());
                }
                let effects = fs::read(effects_path()).ok()
                    .and_then(|b| serde_json::from_slice::<Value>(&b).ok()).unwrap_or_default();
                capture::close();
                self.path = p;
                self.last = None;
                let (recovery,recovery_conflict)=lab::recover_session(&self.path);
                let resume=self.resume.take().or(recovery);
                let name=catalog_name(&self.path,&catalog_entry(&self.path));
                Ok(serde_json::to_vec(
                    &json!({"locale":fs::read_to_string(effects_path().with_file_name("language.txt")).unwrap_or_default(),"welcome":false,"id":self.path,"projects":project_list(Some(&self.path)),"effects":effects,"name":name,"code":code,"resume":resume,"recoveryConflict":recovery_conflict,"revision":self.revision()?,"variants":presets}),
                )?)
            }
            "first-source" => {
                if fs::read(&self.path)?!=b"// CADAVER LABS blank project"{return Err("Source changed on disk".into());}
                let source=v["code"].as_str().ok_or("Missing source")?;
                if source.is_empty() || source.len()>120000{return Err("Invalid source".into());}
                fs::write(&self.path,source)?;
                Ok(serde_json::to_vec(&self.revision()?)?)
            }
            "checkpoint" => {
                let id = nonce();
                let file = home().join(format!("resume-{id}.json"));
                let bytes = serde_json::to_vec(&json!({"path":self.path,"state":v}))?;
                fs::write(file, bytes)?;
                Ok(serde_json::to_vec(&id)?)
            }
            "revision" => Ok(serde_json::to_vec(&self.revision()?)?),
            "variants" => {
                let f = self.side();
                let tmp = f.with_extension(format!("{}.tmp", nonce()));
                fs::write(&tmp, serde_json::to_vec_pretty(&v)?)?;
                fs::rename(tmp, f)?;
                Ok(vec![])
            }
            "render" | "export" => {
                let dir = self.path.parent().ok_or("Open a project first")?;
                let id = nonce();
                let src = dir.join(format!(".cadaver-{id}.scad"));
                let target = std::env::temp_dir().join(format!("{id}.stl"));

                let mut c = command(if cfg!(windows) {
                    home().join("OpenSCAD-2026.12.14-x86-64/openscad.com")
                } else {
                    "openscad".into()
                });
                c.current_dir(dir)
                    .args(["--backend", "Manifold", "--export-format", "binstl", "-o"])
                    .arg(&target);
                for (k, val) in v["params"].as_object().ok_or("Missing parameters")? {
                    if !k.chars().all(|x| x.is_ascii_alphanumeric() || x == '_') {
                        return Err("Invalid name".into());
                    }
                    c.arg("-D").arg(format!("{k}={val}"));
                }
                fs::write(&src, v["code"].as_str().ok_or("Missing source")?)?;
                c.arg(&src);
                let output = if route == "render" {
                    let ticket = v["ticket"].as_str().unwrap_or("");
                    preview_output(&mut c, || {
                        take_stop(&self.stops, &self.window, ticket)
                            || self.native.as_mut().is_some_and(|host| matches!(host.try_wait(), Ok(Some(_))))
                    })
                } else {
                    c.output().map_err(Into::into)
                };
                let _source_guard = ExportSource(src.clone());
                if output.is_err() { let _ = fs::remove_file(&target); }
                let out = output?;
                let data = fs::read(&target);
                let _ = fs::remove_file(target);
                let log = String::from_utf8_lossy(&out.stderr);
                if !out.status.success() || data.is_err() || log.contains("ERROR:") {
                    return Err(log.into_owned().into());
                }
                let data = data?;
                if route == "render" {
                    return Ok(data);
                }
                let mut bounds=[250.0;3];
                if let Some(size)=v.get("buildVolume"){
                    for (axis,limit) in bounds.iter_mut().enumerate(){
                        *limit=size[axis].as_f64().filter(|x| (1.0..=10000.0).contains(x)).ok_or("Invalid build volume")? as f32;
                    }
                }
                // Only export meshes need repair. Never change the project or preview.
                let data = printable_mesh(data, swedish, || rerender_cgal(&c))?;
                let warnings = check_volume(&data,bounds,swedish)?;
                if !warnings.is_empty() && v["accept"] != true {
                    return Ok(json!({"warning":warnings}).to_string().into_bytes());
                }
                let dest = pick(
                    &self.window,
                    "save",
                    v["name"].as_str().unwrap_or("model.stl"),swedish,
                )?;
                if !dest
                    .extension()
                    .is_some_and(|x| x.eq_ignore_ascii_case("stl"))
                {
                    return Err("Select an STL file".into());
                }
                fs::write(&dest, data)?;
                self.last = Some(dest.clone());
                Ok(json!({"saved":dest}).to_string().into_bytes())
            }
            "slicer" => {
                let key=match v["app"].as_str().unwrap_or("any"){
                    x @ ("any"|"orca"|"bambu"|"prusa"|"cura"|"custom")=>x,
                    _=>return Err("Unknown slicer".into())
                };
                let f=effects_path().with_file_name(format!("labs-slicer-{key}.txt"));
                let mut exe = PathBuf::from(fs::read_to_string(&f).unwrap_or_default());
                if key=="any" && !f.exists(){
                    exe=PathBuf::from(fs::read_to_string(home().join("slicer.txt")).unwrap_or_default());
                }
                if v["inspect"]==true{return Ok(json!({"path":if exe.is_file(){exe.to_string_lossy().to_string()}else{String::new()}}).to_string().into_bytes());}
                if !exe.is_file() || v["change"] == true {
                    exe = pick(&self.window, "slicer", "",swedish)?;
                    if !exe.is_file() || !exe.extension().is_some_and(|x|x.eq_ignore_ascii_case("exe")){return Err("Select an executable (.exe)".into());}
                    fs::create_dir_all(f.parent().unwrap())?;
                    fs::write(f, exe.to_string_lossy().as_bytes())?
                }
                if v["configure"]==true{return Ok(json!({"path":exe}).to_string().into_bytes());}
                detached_command(exe)
                    .arg(self.last.as_ref().ok_or("Export first")?)
                    .spawn()?;
                Ok(vec![])
            }
            _ => Err("Unknown request".into()),
        }
    }
}
// Keep the temporary SCAD available for a second evaluation with exactly
// the same -D arguments, relative imports and working directory.
struct ExportSource(PathBuf);
impl Drop for ExportSource {
    fn drop(&mut self) { let _ = fs::remove_file(&self.0); }
}

fn rerender_cgal(original: &Command) -> Result<Vec<u8>> {
    let mut retry = command(original.get_program());
    if let Some(dir) = original.get_current_dir() { retry.current_dir(dir); }
    let file = std::env::temp_dir().join(format!("{}-retry.stl", nonce()));
    let _guard = ExportSource(file.clone());
    let mut args = original.get_args();
    while let Some(arg) = args.next() {
        if arg == "--backend" {
            args.next().ok_or("Missing backend")?;
            retry.args(["--backend", "CGAL"]);
        } else if arg == "-o" {
            args.next().ok_or("Missing output")?;
            retry.arg("-o").arg(&file);
        } else {
            retry.arg(arg);
        }
    }
    let out = retry.output()?;
    if !out.status.success() || String::from_utf8_lossy(&out.stderr).contains("ERROR:") {
        return Err("Alternate render failed".into());
    }
    Ok(fs::read(file)?)
}

fn vertices(t: &[u8]) -> [[f64;3];3] {
    std::array::from_fn(|i| std::array::from_fn(|j| {
        let k = 12 + i*12 + j*4;
        f32::from_le_bytes(t[k..k+4].try_into().unwrap()) as f64
    }))
}

// A repeated vertex cannot enclose any surface. Never round coordinates,
// weld nearby parts, bridge a hole or discard a small disconnected solid.
fn strip_collapsed(data: &mut Vec<u8>) {
    let mut to = 84;
    for from in (84..data.len()).step_by(50) {
        let [a,b,c] = vertices(&data[from..from+50]);
        if a==b || b==c || c==a { continue; }
        if to != from { data.copy_within(from..from+50, to); }
        to += 50;
    }
    data.truncate(to);
    data[80..84].copy_from_slice(&(((to-84)/50) as u32).to_le_bytes());
}

struct Shape {
    lo:[f64;3], hi:[f64;3], area:f64, volume:f64,
}
fn shape(data:&[u8])->Shape {
    let mut m=Shape{lo:[f64::INFINITY;3],hi:[f64::NEG_INFINITY;3],area:0.,volume:0.};
    let origin=vertices(&data[84..134])[0];
    for t in data[84..].chunks_exact(50) {
        let [a,b,c]=vertices(t);
        let mut squared=0.;
        for i in 0..3 {
            m.lo[i]=m.lo[i].min(a[i]).min(b[i]).min(c[i]);
            m.hi[i]=m.hi[i].max(a[i]).max(b[i]).max(c[i]);
            let (j,k)=((i+1)%3,(i+2)%3);
            let normal=(b[j]-a[j])*(c[k]-a[k])-(b[k]-a[k])*(c[j]-a[j]);
            squared+=normal*normal;
            m.volume+=(a[i]-origin[i])*normal/6.;
        }
        m.area+=squared.sqrt()/2.;
    }
    m
}
fn comparable(a:&Shape,b:&Shape)->bool {
    (0..3).all(|i| (a.lo[i]-b.lo[i]).abs()<=0.001 && (a.hi[i]-b.hi[i]).abs()<=0.001)
        && b.volume>0. && (a.volume-b.volume).abs()<=a.volume.abs()*0.0001
        && (a.area-b.area).abs()<=a.area*0.0001
}
fn printable_mesh(mut data:Vec<u8>,swedish:bool,retry:impl FnOnce()->Result<Vec<u8>>)->Result<Vec<u8>> {
    // This pass checks the edge graph separately from printer size.
    let closed=|bytes:&[u8]| -> Result<bool> {
        Ok(check_volume(bytes,[f32::INFINITY;3],false)?.is_empty())
    };
    if closed(&data)? {return Ok(data);}
    let before=shape(&data);
    strip_collapsed(&mut data);
    if data.len()>=134 && closed(&data)? && comparable(&before,&shape(&data)) {
        return Ok(data);
    }
    if let Ok(mut other)=retry() {
        if let Ok(valid)=closed(&other) {
            if !valid {strip_collapsed(&mut other);}
            if other.len()>=134 && (valid || closed(&other)?) && comparable(&before,&shape(&other)) {
                return Ok(other);
            }
        }
    }
    Err((if swedish {"Kunde inte reparera modellen utan risk för formändringar. Ingen STL sparades. Projektet är oförändrat."}
        else {"Could not verify a repair without changing the shape. No STL saved. Your project is unchanged."}).into())
}

fn check(data: &[u8]) -> Result<String> {check_volume(data,[250.0;3],false)}
fn check_volume(data:&[u8],bounds:[f32;3],swedish:bool)->Result<String>{
    use std::collections::HashMap;
    let mut edges = HashMap::new();
    let mut lo = [f32::INFINITY; 3];
    let mut hi = [f32::NEG_INFINITY; 3];
    if data.len() < 134
        || data.len() != 84 + 50 * u32::from_le_bytes(data[80..84].try_into()?) as usize
    {
        return Err("Invalid binary STL".into());
    }
    for tri in data[84..].chunks_exact(50) {
        let mut pts = [[0u32; 3]; 3];
        for (i, b) in tri[12..48].chunks_exact(4).enumerate() {
            let n = f32::from_le_bytes(b.try_into()?);
            if !n.is_finite() {
                return Err("Invalid coordinate".into());
            }
            let a = i % 3;
            lo[a] = lo[a].min(n);
            hi[a] = hi[a].max(n);
            pts[i / 3][a] = if n == 0. { 0 } else { n.to_bits() };
        }
        for i in 0..3 {
            let (a, b) = (pts[i], pts[(i + 1) % 3]);
            let e = edges.entry((a.min(b), a.max(b))).or_insert((0i32, 0i32));
            e.0 += 1;
            e.1 += if a < b { 1 } else { -1 };
        }
    }
    let mut msg = String::new();
    if edges.iter().any(|((a,b),e)| a==b || *e != (2, 0)) {
        msg.push_str("Open, non-manifold or inconsistently oriented edges. ")
    }
    for i in 0..3 {
        if hi[i]-lo[i] > bounds[i]+0.001 {
            let warning=if swedish {"Överskrider byggvolymen"} else {"Exceeds build volume"};
            msg.push_str(&format!("{} · {} {:.2} > {} mm. ",warning,["X","Y","Z"][i],hi[i]-lo[i],bounds[i]));
        }
    }
    Ok(msg)
}
// The first ICO entry is the 256px PNG used in the toolbar.
fn portrait() -> &'static [u8] {
    let ico = include_bytes!("../CADAVER.ico");
    let start = u32::from_le_bytes(ico[18..22].try_into().unwrap()) as usize;
    let size = u32::from_le_bytes(ico[14..18].try_into().unwrap()) as usize;
    &ico[start..start + size]
}

fn main() -> Result<()> {
    let path = std::env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_default();
    let mut project = Project {
        native: None,
        stops: Stops::default(),
        window: String::new(),
        path: if path.as_os_str().is_empty(){path}else{std::path::absolute(path)?},
        last: None,
        resume: None,
    };
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--self-test")) {
        project.path = home().join("Tray.scad");
        let init: Value = serde_json::from_slice(&project.api("init", Value::Null)?)?;
        for part in ["Tray", "Lid"] {
            let bytes = project.api(
                "render",
                json!({"code":init["code"],"params":{"part":part,"width":135}}),
            )?;
            if !check(&bytes)?.is_empty() {
                return Err("Sample mesh failed checks".into());
            }
            let mut min = f32::INFINITY;
            let mut max = f32::NEG_INFINITY;
            for t in bytes[84..].chunks_exact(50) {
                for v in t[12..48].chunks_exact(12) {
                    let x = f32::from_le_bytes(v[..4].try_into()?);
                    min = min.min(x);
                    max = max.max(x);
                }
            }
            if (max - min - 135.).abs() > 0.01 {
                return Err("Unexpected sample width".into());
            }
        }
        return Ok(());
    }
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--resume")) {
        let id = std::env::args().nth(2).ok_or("Missing session")?;
        if id.len() != 32 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("Invalid session".into());
        }
        let file = home().join(format!("resume-{id}.json"));
        let session: Value = serde_json::from_slice(&fs::read(&file)?)?;
        project.path = PathBuf::from(session["path"].as_str().ok_or("Missing path")?);
        project.resume = Some(session["state"].clone());
        if project.path.is_file() || project.path.as_os_str().is_empty() {
            let _ = fs::remove_file(file);
        }
    }
    if std::env::args_os().nth(1).as_deref()==Some(std::ffi::OsStr::new("--lab-test")){
        let sample=home().join("Tray.scad");
        let code=fs::read_to_string(&sample)?;
        let result=lab::run(sample.clone(),"lab-demo",json!({"code":code}))?;
        let row:Value=serde_json::from_slice(&result)?;
        assert!(row["code"].as_str().unwrap().contains("height = 50;"));
        assert_eq!(fs::read_to_string(&sample)?,code);
        assert!(lab::run(sample.clone(),"lab-history",Value::Null)?.len()>2);
        let status=lab::run(sample,"lab-status",Value::Null)?;
        assert_eq!(serde_json::from_slice::<Value>(&status)?["connected"],false);
        return Ok(());
    }
    #[cfg(windows)]
    own_process_tree()?;
    let server = Server::http("127.0.0.1:0").map_err(|e| e.to_string())?;
    let host = server.server_addr().to_string();
    let token = nonce();
    let url = format!("http://{host}/#{token}");
    project.native = if cfg!(windows) {
        detached_command(home().join("Window.exe"))
            .arg(&url)
            .arg(env!("CARGO_PKG_VERSION"))
            .arg(std::process::id().to_string())
            .spawn()
            .ok()
    } else {
        println!("{url}");
        None
    };
    // Receive cancellation even when the serial project loop is busy in OpenSCAD.
    let (send, incoming) = std::sync::mpsc::channel();
    let expected = token.clone();
    let address = host.clone();
    let stops = project.stops.clone();
    std::thread::spawn(move || {
        for req in server.incoming_requests() {
            if let Some(ticket) = req.url().strip_prefix("/cancel/") {
                let header = |key: &'static str| req.headers().iter()
                    .find(|h| h.field.equiv(key)).map(|h| h.value.as_str()).unwrap_or("");
                let window = header("X-Window");
                let valid = req.method().as_str() == "POST" && header("Host") == address
                    && header("X-Cadaver") == expected && !window.is_empty()
                    && window.len() <= 64 && ticket.len() == 36;
                if valid {
                    let mut list = stops.lock().unwrap();
                    if list.len() >= 128 { list.pop_front(); }
                    list.push_back((window.to_owned(),ticket.to_owned()));
                }
                let _ = req.respond(Response::empty(if valid { 204 } else { 403 }));
            } else if send.send(req).is_err() { break; }
        }
    });
    let mut fallback = cfg!(windows) && project.native.is_none();
    let mut last = Instant::now();
    let mut windows = std::collections::HashSet::<String>::new();
    let mut closing: Option<Instant> = None;
    let (closed, events) = std::sync::mpsc::channel::<String>();
    while !windows.is_empty() || last.elapsed().as_secs() < 180 {
        if let Some(window) = project.native.as_mut() {
            if let Some(status) = window.try_wait()? {
                if status.success() || !windows.is_empty() {
                    break;
                }
                project.native = None;
                fallback = true;
            }
        }
        if fallback {
            fallback = false;
            let edge = ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"]
                .iter()
                .filter_map(std::env::var_os)
                .map(|p| PathBuf::from(p).join("Microsoft/Edge/Application/msedge.exe"))
                .find(|p| p.exists());
            if let Some(e) = edge {
                detached_command(e).arg(format!("--app={url}")).spawn()?;
            } else {
                detached_command("rundll32.exe")
                    .args(["url.dll,FileProtocolHandler", &url])
                    .spawn()?;
            }
        }
        for id in events.try_iter() {
            if windows.remove(&id) && windows.is_empty() {
                closing = Some(Instant::now());
            }
        }
        if closing.is_some_and(|t| t.elapsed() >= Duration::from_secs(2)) {
            break;
        }
        let mut req = match incoming.recv_timeout(Duration::from_millis(250)) {
            Ok(req) => req,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => continue,
            Err(_) => break,
        };
        let header = |key: &'static str| {
            req.headers()
                .iter()
                .find(|h| h.field.equiv(key))
                .map(|h| h.value.as_str())
                .unwrap_or("")
        };
        let route = req.url().trim_start_matches('/').to_owned();
        let ok = header("Host") == host
            && header("X-Cadaver") == token
            && req.method().as_str() == "POST";
        let window = header("X-Window").to_owned();
        if ok && route == "watch" && !window.is_empty() {
            if windows.insert(window.clone()) {
                closing = None;
                let tx = closed.clone();
                std::thread::spawn(move || {
                    use std::io::Write;
                    let mut stream = req.into_writer();
                    let _=stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n");
                    while stream
                        .write_all(b": alive\n\n")
                        .and_then(|_| stream.flush())
                        .is_ok()
                    {
                        std::thread::sleep(Duration::from_millis(400));
                    }
                    let _ = tx.send(window);
                });
                continue;
            }
        }
        let mut status = 200;
        let (mime, bytes) = match route.as_str() {
            "" => (
                "text/html; charset=utf-8",
                include_bytes!("../ui/index.html").to_vec(),
            ),
            "capture.html" => ("text/html; charset=utf-8",include_bytes!("../ui/capture-local.html").to_vec()),
            "peerjs.min.js" => ("text/javascript",include_bytes!("../ui/peerjs.min.js").to_vec()),
            "direct.js" => ("text/javascript",include_bytes!("../ui/direct.js").to_vec()),
            "qr.js" => ("text/javascript",include_bytes!("../ui/qr.js").to_vec()),
            "flow.js" => ("text/javascript",include_bytes!("../ui/flow.js").to_vec()),
            "inspection-i18n.js" => ("text/javascript", include_bytes!("../ui/inspection-i18n.js").to_vec()),
            "views.js" => ("text/javascript", include_bytes!("../ui/views.js").to_vec()),
            "i18n.js" => ("text/javascript", include_bytes!("../ui/i18n.js").to_vec()),
            "app.js" => ("text/javascript", include_bytes!("../ui/app.js").to_vec()),
            "three.js" => (
                "text/javascript",
                include_bytes!("../ui/three.min.js").to_vec(),
            ),
            "portrait.png" => ("image/png", portrait().to_vec()),
            "favicon.ico" => ("image/x-icon", include_bytes!("../CADAVER.ico").to_vec()),
            _ if ok => {
                let mut buf = Vec::new();
                let _ = req.as_reader().take(if route=="lab-direct-clip"{40_000_001}else{16_777_216}).read_to_end(&mut buf);
                if route == "close" && windows.remove(&window) && windows.is_empty() {
                    closing = Some(Instant::now());
                }
                if route.starts_with("lab-") {
                    let path=project.path.clone();
                    std::thread::spawn(move || {
                        let result=if route=="lab-direct-clip"{lab::direct_clip(path,&buf)}else if route=="lab-audio"{lab::audio(path,&buf)}else{lab::tracked(path,&route,serde_json::from_slice(&buf).unwrap_or_default(),window)};
                        let (status,bytes)=match result{
                            Ok(data)=>(200,data),
                            Err(e)=>(400,e.to_string().into_bytes())
                        };
                        let _=req.respond(Response::from_data(bytes).with_status_code(status)
                            .with_header(Header::from_bytes("Cache-Control","no-store").unwrap()));
                    });
                    continue;
                }
                let result = if route == "ping" || route == "close" {
                    Ok(vec![])
                } else {
                    project.window = window;
                    project.api(&route, serde_json::from_slice(&buf).unwrap_or_default())
                };
                last = Instant::now();
                (
                    "application/octet-stream",
                    result.unwrap_or_else(|e| {
                        status = 400;
                        e.to_string().into_bytes()
                    }),
                )
            }
            _ => {
                status = 403;
                ("text/plain", vec![])
            }
        };
        let _ = req.respond(
            Response::from_data(bytes)
                // Mesh bytes already exist in memory. Keep Content-Length for client progress.
                .with_chunked_threshold(usize::MAX)
                .with_status_code(status)
                .with_header(Header::from_bytes("Content-Type", mime).unwrap())
                .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
                .with_header(Header::from_bytes("X-Frame-Options", "SAMEORIGIN").unwrap()),
        );
    }
    Ok(())
}
#[test]
fn project_label_validation(){
    assert_eq!(project_labels(&json!([" Home ","Repair"])).unwrap(),vec!["Home".to_owned(),"Repair".to_owned()]);
    assert!(project_labels(&json!(["Home","home"])).is_err());
    assert!(project_labels(&json!([""])).is_err());
    assert!(project_labels(&json!(["one","two","three","four","five","six","seven"])).is_err());
    assert!(project_labels(&json!(["abcdefghijklmnopqrstuvwxyz"])).is_err());
    assert!(project_labels(&json!([123])).is_err());
}
#[test]
fn duplicate_saved_project_is_independent(){
    let dir=std::env::temp_dir().join(format!("cadaver-copy-{}",nonce()));
    fs::create_dir(&dir).unwrap();
    let src=dir.join("holder.scad");let dest=dir.join("holder copy.scad");
    fs::write(&src,"cube(10);").unwrap();
    fs::write(src.with_extension("cadaver.json"),"{}").unwrap();
    let source_data=lab::project_dir(&src).unwrap();fs::create_dir_all(&source_data).unwrap();
    fs::write(source_data.join("000001.json"),r#"{"index":1,"thread":"original","code":"cube(20);"}"#).unwrap();
    fs::write(source_data.join("workflow.state"),"{}").unwrap();
    fs::write(source_data.join("session.state"),"{}").unwrap();
    duplicate_project(&src,&dest).unwrap();
    let target_data=lab::project_dir(&dest).unwrap();
    assert_eq!(fs::read_to_string(&dest).unwrap(),"cube(10);");
    assert_eq!(fs::read_to_string(dest.with_extension("cadaver.json")).unwrap(),"{}");
    let row:Value=serde_json::from_slice(&fs::read(target_data.join("000001.json")).unwrap()).unwrap();
    assert_eq!(row["code"],"cube(20);");assert!(row.get("thread").is_none());
    assert!(target_data.join("workflow.state").is_file());assert!(!target_data.join("session.state").exists());
    assert!(duplicate_project(&src,&dest).is_err());
    assert_eq!(fs::read_to_string(&dest).unwrap(),"cube(10);");
    assert!(valid_alias("Test piece"));assert!(!valid_alias("CON"));assert!(!valid_alias("../unsafe"));
    fs::remove_dir_all(source_data).unwrap();fs::remove_dir_all(target_data).unwrap();fs::remove_dir_all(dir).unwrap();
}
#[test]
fn mesh_checks() {
    assert!(check(&[]).is_err());
    let mut d = vec![0; 134];
    d[80] = 1;
    d[96..100].copy_from_slice(&251f32.to_le_bytes());
    let m = check(&d).unwrap();
    assert!(m.contains("build volume") && m.contains("edges"));
    assert!(!check_volume(&d,[10000.0;3],false).unwrap().contains("build volume"));
}

#[test]
fn toolbar_uses_full_size_png() {
    let png = portrait();
    assert!(png.starts_with(b"\x89PNG\r\n\x1a\n"));
    assert_eq!(&png[16..24], b"\0\0\x01\0\0\0\x01\0");
    assert_eq!(&png[png.len() - 8..png.len() - 4], b"IEND");
}

#[test]
fn stops_are_window_and_job_specific() {
    let stops = Stops::default();
    stops.lock().unwrap().push_back(("a".into(), "1".into()));
    assert!(!take_stop(&stops, "b", "1"));
    assert!(!take_stop(&stops, "a", "2"));
    assert!(take_stop(&stops, "a", "1"));
    assert!(!take_stop(&stops, "a", "1"));
}

#[test]
fn cancel_running_preview() {
    if std::env::var_os("CADAVER_TEST_CHILD").is_some() {
        std::thread::sleep(Duration::from_secs(12));
        return;
    }
    let mut c = command(std::env::current_exe().unwrap());
    c.arg("cancel_running_preview").env("CADAVER_TEST_CHILD", "yes");
    let start = Instant::now();
    let err = preview_output(&mut c, || start.elapsed() > Duration::from_millis(200)).unwrap_err();
    assert_eq!(err.to_string(), "Preview superseded");
    assert!(start.elapsed() < Duration::from_secs(8));
}

#[cfg(windows)]
#[test]
fn owned_process_tree_is_reaped_on_exit() {
    use windows_sys::Win32::Foundation::{CloseHandle,WAIT_OBJECT_0};
    use windows_sys::Win32::System::Threading::{OpenProcess,WaitForSingleObject};
    match std::env::var("CADAVER_TREE_PROBE").as_deref(){
        Ok("child")=>{std::thread::sleep(Duration::from_secs(30));return;}
        Ok("parent")=>{
            own_process_tree().unwrap();
            let child=command(std::env::current_exe().unwrap())
                .args(["--exact","owned_process_tree_is_reaped_on_exit"])
                .env("CADAVER_TREE_PROBE","child").spawn().unwrap();
            fs::write(std::env::var_os("CADAVER_TREE_MARKER").unwrap(),child.id().to_string()).unwrap();
            std::thread::sleep(Duration::from_secs(30));return;
        }
        _=>{}
    }
    let marker=std::env::temp_dir().join(format!("cadaver-tree-{}",nonce()));
    let mut parent=command(std::env::current_exe().unwrap())
        .args(["--exact","owned_process_tree_is_reaped_on_exit"])
        .env("CADAVER_TREE_PROBE","parent").env("CADAVER_TREE_MARKER",&marker).spawn().unwrap();
    let start=Instant::now();
    let pid=loop{
        if let Ok(s)=fs::read_to_string(&marker){
            if let Ok(pid)=s.parse::<u32>(){break Some(pid);}
        }
        if start.elapsed()>Duration::from_secs(8)||matches!(parent.try_wait(),Ok(Some(_))){break None;}
        std::thread::sleep(Duration::from_millis(40));
    };
    let handle=pid.map(|pid|unsafe{OpenProcess(0x00100000,0,pid)});
    let _=parent.kill();
    let _=parent.wait();
    let _=fs::remove_file(marker);
    let handle=handle.filter(|h|!h.is_null()).expect("Owned child never started");
    let result=unsafe{
        let result=WaitForSingleObject(handle,5000);
        CloseHandle(handle);
        result
    };
    assert_eq!(result,WAIT_OBJECT_0,"Owned child survived backend exit");
}

#[cfg(test)]
mod repair_tests {
    use super::*;
    fn tetra() -> Vec<u8> {
        let mut bytes=vec![0;84];
        bytes[80]=4;
        let o=[0f32;3];let x=[1.,0.,0.];let y=[0.,1.,0.];let z=[0.,0.,1.];
        for tri in [[o,y,x],[o,x,z],[o,z,y],[x,y,z]] {
            bytes.extend([0;12]);
            for n in tri.into_iter().flatten(){bytes.extend(n.to_le_bytes());}
            bytes.extend([0;2]);
        }
        bytes
    }
    #[test]
    fn unchanged_or_strip_collapsed() {
        let good=tetra();
        assert_eq!(printable_mesh(good.clone(),false,||panic!()).unwrap(),good);
        let mut bad=good.clone();bad.extend([0;50]);bad[80]=5;
        assert_eq!(printable_mesh(bad,false,||panic!()).unwrap(),good);
    }
    #[test]
    fn retry_revalidates_geometry() {
        let good=tetra();
        let mut bad=good.clone();
        bad[96..132].rotate_left(12);
        // Reverse one face through the origin without moving any vertices.
        bad[96..120].rotate_left(12);
        assert!(check(&bad).unwrap().contains("edges"));
        let repaired=printable_mesh(bad.clone(),false,||Ok(good.clone())).unwrap();
        assert_eq!(repaired,good);
        assert!(check_volume(&repaired,[0.5;3],false).unwrap().contains("build volume"));
        let mut moved=good.clone();
        for t in moved[84..].chunks_exact_mut(50){
            for pt in t[12..48].chunks_exact_mut(12){
                let x=f32::from_le_bytes(pt[..4].try_into().unwrap());
                pt[..4].copy_from_slice(&(x+1.).to_le_bytes());
            }
        }
        assert!(printable_mesh(bad.clone(),false,||Ok(moved)).is_err());
        assert!(printable_mesh(bad.clone(),false,||Ok(bad)).is_err());
        assert!(printable_mesh(vec![],false,||panic!()).is_err());
    }
    #[cfg(windows)]
    #[test]
    fn actual_alternate_backend_preserves_parameters() {
        let exe=PathBuf::from("OpenSCAD-2026.12.14-x86-64/openscad.com");
        if !exe.exists(){assert!(std::env::var_os("GITHUB_ACTIONS").is_none());return;}
        let src=std::env::temp_dir().join(format!("{}.scad",nonce()));
        let _guard=ExportSource(src.clone());
        fs::write(&src,"w=3; difference(){cube([w,10,5]);translate([3,5,-1]) cylinder(r=1,h=7,$fn=32);}").unwrap();
        let mut cmd=command(exe);
        cmd.args(["--backend","Manifold","--export-format","binstl","-o","ignored.stl","-D","w=12"]).arg(src);
        let data=rerender_cgal(&cmd).unwrap();
        assert!(check(&data).unwrap().is_empty());
        assert_eq!(shape(&data).hi,[12.,10.,5.]);
    }
}
