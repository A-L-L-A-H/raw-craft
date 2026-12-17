//! The schema of the core server, created in a process of its own.
//!
//! The gate of the race runs several of these at the same time — all of
//! them opening the same workspace file — because that is what the core
//! server and the data plane do when the compose file brings the
//! workspace up.

use std::env;
use std::process::ExitCode;

use craft_server::db::schema_sync::sync_declarative_models;
use sea_orm::Database;

#[tokio::main]
async fn main() -> ExitCode {
    let Some(database_path) = env::args().nth(1) else {
        eprintln!("the address of the workspace is needed");
        return ExitCode::from(2);
    };

    let connection = match Database::connect(format!("sqlite://{database_path}?mode=rwc")).await {
        Ok(connection) => connection,
        Err(err) => {
            eprintln!("the workspace could not be opened: {err}");
            return ExitCode::from(1);
        }
    };

    if let Err(err) = sync_declarative_models(&connection).await {
        eprintln!("the schema could not be created: {err}");
        return ExitCode::from(1);
    }

    ExitCode::SUCCESS
}
