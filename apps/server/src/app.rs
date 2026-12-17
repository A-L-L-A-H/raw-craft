use async_trait::async_trait;
use loco_rs::{
    app::{AppContext, Hooks, Initializer},
    bgworker::Queue,
    boot::{create_app, BootResult, StartMode},
    config::Config,
    controller::AppRoutes,
    environment::Environment,
    task::Tasks,
    Result,
};
use std::path::Path;

use crate::db::migrator::Migrator;

/// Makes the folder of the database, from the address in the
/// environment.
///
/// The framework opens the database before any hook of the application
/// runs, so this is called before the framework is started — otherwise a
/// fresh clone, which has no such folder, could not start the server at
/// all.
pub fn ensure_database_folder_from_env() {
    let database_url = std::env::var("DATABASE_URL").unwrap_or_default();
    ensure_database_folder(&database_url);
}

/// Makes the folder of the database.
///
/// The database lives in a folder of its own, and the folder is not part
/// of the workspace — a fresh clone has no such folder, and the server
/// could not start at all.
fn ensure_database_folder(database_uri: &str) {
    let Some(path) = database_uri
        .strip_prefix("sqlite://")
        .and_then(|rest| rest.split('?').next())
    else {
        return;
    };
    if path.is_empty() || path == ":memory:" {
        return;
    }
    if let Some(parent) = std::path::Path::new(path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = std::fs::create_dir_all(parent);
        }
    }
}

#[derive(Debug)]
pub struct App;

#[async_trait]
impl Hooks for App {
    fn app_name() -> &'static str {
        "craft-universe-kernel"
    }

    fn app_version() -> String {
        env!("CARGO_PKG_VERSION").to_string()
    }

    async fn boot(
        mode: StartMode,
        environment: &Environment,
        config: Config,
    ) -> Result<BootResult> {
        // The folder of the database is made before the database is
        // opened.
        //
        // The database lives in a folder of its own, and the folder is
        // not part of the workspace — a fresh clone has no such folder,
        // and the server could not start at all.
        ensure_database_folder(&config.database.uri);

        create_app::<Self, Migrator>(mode, environment, config).await
    }

    fn routes(_ctx: &AppContext) -> AppRoutes {
        AppRoutes::with_default_routes()
            // The routes of the core server live under a prefix of their
            // own, so the data plane can tell them from its own and route
            // them to the right server.
            .prefix("/api/core")
            .add_route(crate::controllers::health::routes())
            .add_route(crate::controllers::meta::routes())
            .add_route(crate::controllers::auth::routes())
            .add_route(crate::controllers::addons::routes())
            .add_route(crate::controllers::orm::routes())
            .add_route(crate::controllers::workspaces::routes())
    }

    async fn initializers(_ctx: &AppContext) -> Result<Vec<Box<dyn Initializer>>> {
        Ok(vec![])
    }

    /// Creates the schema of the workspace before the server serves anything.
    ///
    /// The schema comes from the contract of the models, so the server holds
    /// the same shape the data plane holds. It used to be created only by
    /// the `db seed` command, so a server that was started normally answered
    /// "no such table" for every route that reads the workspace — while
    /// reporting itself healthy.
    ///
    /// The records the workspace starts with are written here too, so a
    /// server that runs on its own has the same records the data plane
    /// writes. It used to write only the demo operators, so every list it
    /// served was empty while the data plane answered with the records of
    /// the workspace.
    async fn before_run(ctx: &AppContext) -> Result<()> {
        // The wait of the lock of the database.
        //
        // The core server and the data plane open the same workspace
        // file — the compose file gives them the same address — and they
        // start at the same time.
        //
        // So the lock of the write is held by one of them while the
        // other changes the shape of the database. And the wait was not
        // set — so the second one was told that the database was
        // locked, and the server refused to start.
        //
        // The wait is the same the data plane gives: ten seconds. So the
        // second one waits for the first one to finish, and starts.
        crate::db::schema_sync::set_busy_timeout(&ctx.db)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        crate::db::schema_sync::sync_declarative_models(&ctx.db)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        // The tables of the accounts are the server's own, so the server
        // creates them itself.
        //
        // They were only created by the command that seeds the demo
        // operators, so a server that was started normally had no table
        // of accounts at all — and every route of the accounts answered
        // with a server error.
        crate::db::seed::ensure_auth_tables(&ctx.db)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        let engine = crate::db::orm::OrmEngine::new(ctx.db.clone());
        crate::db::seed_models::seed_model_records(&engine)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        // The demo operators are written, so the routes that read them
        // have something to read. They used to be written only by the
        // command that seeds them, so a server that was started normally
        // offered a sign-in that could not succeed.
        crate::db::seed::seed_demo_operators(&ctx.db)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        // The contracts that are embedded here are the ones the manifest
        // describes.
        //
        // The check was never made on this side — the Go control plane
        // makes it, and the two planes read the same contracts. So a
        // contract that had drifted was noticed by one plane and not by
        // the other, and the core server went on answering from a
        // contract that was not the one of the workspace.
        craft_contracts::verify_bundle_integrity()
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        // The deadlines that were written in the old form are converted
        // here, when the server boots.
        //
        // It used to happen on every lookup of a session — so a check of
        // a session wrote to the table, and two readers of the same
        // session raced each other.
        crate::db::auth::normalize_session_deadlines(&ctx.db)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;

        Ok(())
    }

    async fn connect_workers(_ctx: &AppContext, _queue: &Queue) -> Result<()> {
        Ok(())
    }

    fn register_tasks(_tasks: &mut Tasks) {}

    async fn truncate(_ctx: &AppContext) -> Result<()> {
        Ok(())
    }

    /// Writes the data the server starts with.
    ///
    /// The routes that read the demo operators found nothing, because
    /// nothing ever wrote them. They are written now, so a server that runs
    /// on its own has the data its routes read.
    async fn seed(ctx: &AppContext, _base: &Path) -> Result<()> {
        crate::db::seed::seed_demo_operators(&ctx.db)
            .await
            .map_err(|err| Box::new(err) as Box<dyn std::error::Error + Send + Sync>)?;
        Ok(())
    }
}
