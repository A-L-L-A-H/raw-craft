//! The desktop application of CRAFT 99 Bellum.
//!
//! The window of the application is the web workbench, and the commands it
//! calls are the ones the harness exposes over the gateway.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    craft_desktop_lib::run();
}
