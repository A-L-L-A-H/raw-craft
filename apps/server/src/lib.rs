//! CRAFT Rust Core Server.
//!
//! A Loco.rs service that mirrors the contract of the TypeScript Data Plane:
//! the same routes, the same response shapes and the same embedded contracts.

// The Loco.rs error type carries the whole application context, so every
// handler returns a large error by construction.
#![allow(clippy::result_large_err)]

pub mod app;
pub mod controllers;
pub mod db;
pub mod domain;
