//! The build script of the desktop application.
//!
//! Tauri reads the configuration of the application at build time and
//! generates the context the binary starts from, so the script has to run
//! before the crate is compiled.

fn main() {
    tauri_build::build();
}
