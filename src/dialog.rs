// The renderer is hosted by Edge, so the owner HWND belongs to another process.
// Identify the requesting window rather than whichever app happens to be active
// when a long render finishes.
use super::{PathBuf, Result};
use std::os::windows::ffi::OsStringExt;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM},
    UI::{Controls::Dialogs::*, WindowsAndMessaging::*},
};

struct Owner<'a> {
    marker: &'a str,
    hwnd: HWND,
}

unsafe extern "system" fn find_owner(hwnd: HWND, data: LPARAM) -> i32 {
    // EnumWindows calls synchronously while the stack object is alive.
    let owner = &mut *(data as *mut Owner<'_>);
    if IsWindowVisible(hwnd) != 0 {
        let mut title = [0u16; 1024];
        let n = GetWindowTextW(hwnd, title.as_mut_ptr(), title.len() as i32);
        if String::from_utf16_lossy(&title[..n as usize]).contains(owner.marker) {
            owner.hwnd = hwnd;
            return 0;
        }
    }
    1
}

fn owner_marker(window: &str) -> Result<String> {
    Ok(format!("CADAVER LABS [{}]", window.get(..8).ok_or("Missing window ID")?))
}

pub fn pick(window: &str, kind: &str, name: &str, swedish: bool) -> Result<PathBuf> {
    let marker = owner_marker(window)?;
    let mut owner = Owner {
        marker: &marker,
        hwnd: std::ptr::null_mut(),
    };
    unsafe {
        EnumWindows(Some(find_owner), &mut owner as *mut _ as LPARAM);
    }
    if owner.hwnd.is_null() {
        return Err((if swedish {"Kunde inte hitta rätt CADAVER LABS-fönster. Öppna projektet igen."} else {"Could not find the matching CADAVER LABS window. Reopen the project."}).into());
    }
    let (label, filter, ext) = match kind {
        "pack-save" => ("Save project package", "CADAVER Project (*.cadaverproject)\0*.cadaverproject\0\0", "cadaverproject"),
        "pack-open" => ("Open project package", "CADAVER Project (*.cadaverproject)\0*.cadaverproject\0\0", "cadaverproject"),
        "new" => ("New project · Choose a new SCAD file", "OpenSCAD (*.scad)\0*.scad\0\0", "scad"),
        "save" => ("Save STL", "STL (*.stl)\0*.stl\0\0", "stl"),
        "slicer" => (
            "Choose slicer application (.exe)",
            "Application (*.exe)\0*.exe\0\0",
            "exe",
        ),
        _ => ("Import .scad", "OpenSCAD (*.scad)\0*.scad\0\0", "scad"),
    };
    let label = if swedish {
        match kind {
            "pack-save" => "Spara projektpaket",
            "pack-open" => "Öppna projektpaket",
            "new" => "Nytt projekt · Välj en ny SCAD-fil",
            "save" => "Spara STL",
            "slicer" => "Välj slicerprogram (.exe)",
            _ => "Importera .scad",
        }
    } else { label };
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<_>>();
    let (title, filter, ext) = (wide(label), wide(filter), wide(ext));
    let mut file = wide(name);
    if file.len() > 32768 {
        return Err("File name too long".into());
    }
    file.resize(32768, 0);
    let mut options = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: owner.hwnd,
        lpstrTitle: title.as_ptr(),
        lpstrFilter: filter.as_ptr(),
        nFilterIndex: 1,
        lpstrDefExt: ext.as_ptr(),
        lpstrFile: file.as_mut_ptr(),
        nMaxFile: file.len() as u32,
        Flags: OFN_EXPLORER
            | OFN_NOCHANGEDIR
            | OFN_PATHMUSTEXIST
            | OFN_HIDEREADONLY
            | if matches!(kind,"save"|"new"|"pack-save") {
                OFN_OVERWRITEPROMPT
            } else {
                OFN_FILEMUSTEXIST
            },
        ..Default::default()
    };
    // Buffers and their pointers stay valid throughout the synchronous call.
    let accepted = unsafe {
        if matches!(kind,"save"|"new"|"pack-save") {
            GetSaveFileNameW(&mut options)
        } else {
            GetOpenFileNameW(&mut options)
        }
    };
    if accepted == 0 {
        let error = unsafe { CommDlgExtendedError() };
        if error == 0 {
            return Err("Cancelled".into());
        }
        return Err(format!("Windows file dialog error 0x{error:X}").into());
    }
    let len = file
        .iter()
        .position(|&x| x == 0)
        .ok_or("Invalid selection")?;
    Ok(std::ffi::OsString::from_wide(&file[..len]).into())
}

#[test]
fn picker_matches_labs_document_title() {
    let ui = include_str!("../ui/app.js");
    assert!(ui.contains(r#"document.title = "CADAVER LABS [" + headers["X-Window"].slice(0, 8) + "]";"#));
    assert_eq!(owner_marker("12345678-abcdef").unwrap(), "CADAVER LABS [12345678]");
    assert!(owner_marker("").is_err());
}
