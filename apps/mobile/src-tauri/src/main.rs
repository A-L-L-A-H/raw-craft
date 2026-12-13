//! The mobile application of CRAFT 99 Bellum.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    craft_mobile_lib::run();
}
