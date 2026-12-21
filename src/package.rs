use super::*;
use std::io::{Read,Write};
use std::path::Path;
const MAGIC:&[u8;12]=b"CADAVERPACK1";
const LIMIT:u64=512*1024*1024;
fn valid_record(name:&str)->bool{
    let stem=name.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved=matches!(stem.as_str(),"CON"|"PRN"|"AUX"|"NUL")||
      (stem.starts_with("COM")||stem.starts_with("LPT"))&&stem.len()==4&&stem.as_bytes()[3].is_ascii_digit();
    !reserved && name.len()<=150 && !name.starts_with('.') && name.bytes().all(|c|c.is_ascii_alphanumeric()||b"._-".contains(&c)) &&
    (matches!(name,"workflow.state"|"session.state"|"preview.jpg.txt"|"prints.state") ||
     name.starts_with("version-")&&name.ends_with(".state") ||
     matches!(Path::new(name).extension().and_then(|x|x.to_str()),Some("json"|"photo"|"wav"|"track"|"speech"|"review")))
}
fn write_item(out:&mut impl Write,name:&str,data:&[u8])->Result<()> {
    let n=name.len() as u16;
    out.write_all(&n.to_le_bytes())?;out.write_all(name.as_bytes())?;
    out.write_all(&(data.len() as u64).to_le_bytes())?;out.write_all(data)?;
    Ok(())
}
pub(super) fn export(source:&PathBuf,dest:&PathBuf)->Result<()>{
    if !dest.extension().is_some_and(|x|x.eq_ignore_ascii_case("cadaverproject")){return Err("Select a .cadaverproject file".into());}
    let mut files=vec![("source".to_string(),source.clone())];
    let variants=source.with_extension("cadaver.json");
    if variants.exists(){files.push(("variants".into(),variants));}
    let dir=lab::project_dir(source)?;
    if dir.exists(){
        for e in fs::read_dir(dir)?{
            let e=e?;let name=e.file_name().to_string_lossy().to_string();
            if e.file_type()?.is_file()&&valid_record(&name){files.push((name,e.path()));}
        }
    }
    if files.len()>4096 || files.iter().try_fold(0u64,|sum,(_,p)|fs::metadata(p).map(|m|sum.saturating_add(m.len()+256)))?>LIMIT {return Err("Project package exceeds 512 MB".into());}
    let mut out=fs::OpenOptions::new().create_new(true).write(true).open(dest)?;
    let result=(||->Result<()>{
        out.write_all(MAGIC)?;
        for (name,path) in files{write_item(&mut out,&name,&fs::read(path)?)?;}
        out.write_all(&0u16.to_le_bytes())?;out.sync_all()?;Ok(())
    })();
    drop(out);
    if result.is_err(){let _=fs::remove_file(dest);}
    result
}
fn decode(path:&Path)->Result<Vec<(String,Vec<u8>)>>{
    if fs::metadata(path)?.len()>LIMIT{return Err("Project package exceeds 512 MB".into());}
    let mut input=fs::File::open(path)?;
    let mut magic=[0;12];input.read_exact(&mut magic)?;
    if &magic!=MAGIC{return Err("Invalid CADAVER project package".into());}
    let mut files=vec![];let mut total=0u64;
    loop{
        let mut n=[0;2];input.read_exact(&mut n)?;
        let n=u16::from_le_bytes(n) as usize;
        if n==0{break;}
        if n>150||files.len()>=4096{return Err("Invalid package directory".into());}
        let mut name=vec![0;n];input.read_exact(&mut name)?;
        let name=String::from_utf8(name)?;
        if !(matches!(name.as_str(),"source"|"variants")||valid_record(&name))||
           files.iter().any(|(x,_) : &(String,Vec<u8>)|x.eq_ignore_ascii_case(&name)){
            return Err("Invalid or duplicate package record".into());
        }
        let mut len=[0;8];input.read_exact(&mut len)?;
        let len=u64::from_le_bytes(len);total=total.saturating_add(len);
        if total>LIMIT||len>fs::metadata(path)?.len(){return Err("Invalid package size".into());}
        let mut data=vec![0;len as usize];input.read_exact(&mut data)?;
        files.push((name,data));
    }
    let mut trailing=[0;1];if input.read(&mut trailing)?!=0{return Err("Invalid package trailer".into());}
    Ok(files)
}
pub(super) fn import(package:&PathBuf,dest:&PathBuf)->Result<()>{
    let files=decode(package)?;
    let data=files.iter().find(|(n,_)|n=="source").ok_or("Missing SCAD source")?;
    std::str::from_utf8(&data.1)?;
    if !dest.extension().is_some_and(|x|x.eq_ignore_ascii_case("scad")) || dest.with_extension("cadaver.json").exists(){return Err("Choose a new SCAD filename".into());}
    let mut f=fs::OpenOptions::new().create_new(true).write(true).open(dest)?;
    let mut data_dir=None;let mut side_created=false;
    let result=(||->Result<()>{
        f.write_all(&data.1)?;f.sync_all()?;
        let dir=lab::project_dir(dest)?;
        if dir.exists(){return Err("Project data already exists at that location".into());}
        fs::create_dir_all(dir.parent().unwrap())?;fs::create_dir(&dir)?;data_dir=Some(dir.clone());
        for (name,data) in &files{
            match name.as_str(){
                "source"=>{},
                "variants"=>{
                    let value:Value=serde_json::from_slice(data)?;
                    if !value.is_object(){return Err("Invalid variants".into());}
                    let mut out=fs::OpenOptions::new().create_new(true).write(true).open(dest.with_extension("cadaver.json"))?;
                    side_created=true;out.write_all(data)?;
                },
                "session.state"=>{
                    let mut session:Value=serde_json::from_slice(data)?;
                    session["id"]=json!(dest);session["revision"]=json!(source_revision(dest)?);
                    fs::write(dir.join(name),serde_json::to_vec(&session)?)?;
                },
                _ if name.ends_with(".json")=>{
                    let mut row:Value=serde_json::from_slice(data)?;
                    if let Some(v)=row.as_object_mut(){v.remove("thread");}
                    fs::write(dir.join(name),serde_json::to_vec(&row)?)?;
                },
                _=>{fs::write(dir.join(name),data)?;}
            }
        }
        Ok(())
    })();
    drop(f);
    if result.is_err(){
        let _=fs::remove_file(dest);
        if side_created{let _=fs::remove_file(dest.with_extension("cadaver.json"));}
        if let Some(dir)=data_dir{let _=fs::remove_dir_all(dir);}
    }
    result
}
#[test]
fn package_roundtrip_and_path_validation(){
    let root=std::env::temp_dir().join(format!("cadaver-pack-{}",nonce()));
    fs::create_dir(&root).unwrap();
    let src=root.join("tray.scad");let dst=root.join("new.scad");let pack=root.join("tray.cadaverproject");
    fs::write(&src,"cube(10);").unwrap();fs::write(src.with_extension("cadaver.json"),"{}").unwrap();
    export(&src,&pack).unwrap();import(&pack,&dst).unwrap();
    assert_eq!(fs::read(&src).unwrap(),fs::read(&dst).unwrap());
    assert!(import(&pack,&dst).is_err());assert!(export(&src,&pack).is_err());
    assert!(!valid_record("../outside.json"));assert!(!valid_record("CON"));assert!(!valid_record("C:/x.photo"));
    let _=fs::remove_dir_all(lab::project_dir(&dst).unwrap());fs::remove_dir_all(root).unwrap();
}
