// The Loco.rs error type carries the whole application context, so the entry
// point returns a large error by construction.
#![allow(clippy::result_large_err)]

use craft_server::app::App;
use craft_server::db::migrator::Migrator;
use loco_rs::cli;

#[tokio::main]
async fn main() -> loco_rs::Result<()> {
    cli::main::<App, Migrator>().await
}
