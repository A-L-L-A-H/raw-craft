//! CRAFT Rust Core Server.
//!
//! A Loco.rs service that mirrors the contract of the TypeScript Data Plane:
//! the same routes, the same response shapes and the same embedded contracts.

// The Loco.rs error type carries the whole application context, so every
// handler returns a large error by construction.
#![allow(clippy::result_large_err)]
// The handlers answer with a formatted body, and the framework takes the
// answer of a handler as a result. The two are written the way the framework
// expects them, so the lint about the two together is turned off here rather
// than in every handler.
#![allow(clippy::needless_question_mark)]
#![allow(clippy::map_unwrap_or)]

pub mod app;
pub mod controllers;
pub mod db;
pub mod domain;
