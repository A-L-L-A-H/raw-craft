use crate::controllers::gate::refuse_unauthenticated;
use axum::http::HeaderMap;
use craft_contracts::load_addons_contract;
use loco_rs::prelude::*;
use serde_json::{json, Value};

/// The add-ons of the workspace, and the worlds they belong to.
///
/// The list comes from the contract, so the server and the data plane
/// describe the same catalogue.
pub async fn list_addons(_ctx: State<AppContext>) -> Result<Response> {
    match load_addons_contract() {
        Ok(contract) => {
            let addons: Vec<Value> = contract
                .addons
                .iter()
                .map(|addon| {
                    json!({
                        "id": addon.id,
                        "name": addon.name,
                        "version": addon.version,
                        "worldSlug": addon.world_slug,
                        "continent": addon.continent,
                        "depends": addon.depends,
                        "layoutPreset": addon.layout_preset,
                        "showWorldQueue": addon.show_world_queue,
                        "modelCount": addon.model_count,
                        "viewCount": addon.view_count,
                    })
                })
                .collect();
            Ok(format::json(json!({ "addons": addons }))?)
        }
        Err(err) => Ok(format::json(json!({
            "error": err.to_string(),
            "code": "ADDON_LIST_FAILED",
        }))?),
    }
}

/// Turns a world on or off in a workspace.
///
/// The setting of the workspace is what decides whether a world is on, so the
/// world is written to the settings of the workspace rather than to a list of
/// its own.
pub async fn toggle_addon(
    Path(slug): Path<String>,
    State(ctx): State<AppContext>,
    headers: HeaderMap,
    Json(body): Json<Value>,
) -> Result<Response> {
    if let Some(refused) = refuse_unauthenticated(&ctx.db, &headers).await {
        return Ok(refused);
    }
    let workspace_id = body
        .get("workspaceId")
        .and_then(Value::as_str)
        .unwrap_or("ws-studio-zero")
        .to_string();

    let contract = match load_addons_contract() {
        Ok(contract) => contract,
        Err(err) => {
            return format::json(json!({
                "error": err.to_string(),
                "code": "ADDON_TOGGLE_FAILED",
            }))
        }
    };

    // Only a world the workspace knows can be turned on or off.
    let known = contract
        .addons
        .iter()
        .any(|addon| addon.world_slug.as_deref() == Some(slug.as_str()));
    if !known {
        return format::json(json!({
            "error": format!("No world '{slug}' is known to this workspace."),
            "code": "ADDON_UNKNOWN_WORLD",
        }));
    }

    // The enabled worlds live in the settings of the workspace.
    let settings = match read_settings(&ctx, &workspace_id).await {
        Ok(settings) => settings,
        Err(err) => {
            return format::json(json!({
                "error": err.to_string(),
                "code": "ADDON_TOGGLE_FAILED",
            }))
        }
    };

    let enabled = body.get("enabled").and_then(Value::as_bool).unwrap_or(true);

    let mut worlds: Vec<String> = settings
        .get("enabled_worlds_json")
        .and_then(Value::as_str)
        .and_then(|text| serde_json::from_str::<Vec<String>>(text).ok())
        .unwrap_or_default();

    if enabled {
        if !worlds.contains(&slug) {
            worlds.push(slug.clone());
        }
    } else {
        worlds.retain(|w| w != &slug);
    }

    let mut values = serde_json::Map::new();
    values.insert(
        "enabled_worlds_json".to_string(),
        json!(serde_json::to_string(&worlds).unwrap_or_default()),
    );
    if let Some(sub_worlds) = settings
        .get("enabled_sub_worlds_json")
        .and_then(Value::as_str)
        .and_then(|text| serde_json::from_str::<Vec<String>>(text).ok())
    {
        values.insert(
            "enabled_sub_worlds_json".to_string(),
            json!(serde_json::to_string(&sub_worlds).unwrap_or_default()),
        );
    }

    let record_id = settings
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();

    if let Err(err) = crate::db::orm::OrmEngine::new(ctx.db.clone())
        .write(
            "craft.workspace_setting",
            &record_id,
            &json!(values),
            Some(&workspace_id),
        )
        .await
    {
        return format::json(json!({
            "error": err.to_string(),
            "code": "ADDON_TOGGLE_FAILED",
        }));
    }

    format::json(json!({ "slug": slug, "toggled": enabled }))
}

/// The settings of a workspace, as they are stored.
async fn read_settings(
    ctx: &AppContext,
    workspace_id: &str,
) -> Result<serde_json::Map<String, Value>, crate::db::orm::OrmError> {
    use crate::db::orm::{OrmEngine, OrmSearchOptions};

    let engine = OrmEngine::new(ctx.db.clone());
    let options = OrmSearchOptions {
        workspace_id: Some(workspace_id.to_string()),
        ..OrmSearchOptions::default()
    };
    let records = engine.search("craft.workspace_setting", &options).await?;
    Ok(records.into_iter().next().unwrap_or_default())
}

pub fn routes() -> Routes {
    Routes::new()
        .add("/addons", get(list_addons))
        .add("/addons/{slug}/toggle", post(toggle_addon))
}
