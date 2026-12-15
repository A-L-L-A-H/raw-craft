// The Loco.rs error type carries the whole application context, so the entry
// point returns a large error by construction.
#![allow(clippy::result_large_err)]

use craft_server::app::App;
use craft_server::db::migrator::Migrator;
use loco_rs::cli;

#[tokio::main]
async fn main() -> loco_rs::Result<()> {
    // The folder of the database is made before the framework opens the
    // database.
    //
    // The framework opens the database before any hook of the application
    // runs, so the folder has to be here — a fresh clone has no such
    // folder, and the server could not start at all.
    craft_server::app::ensure_database_folder_from_env();

    cli::main::<App, Migrator>().await
}
